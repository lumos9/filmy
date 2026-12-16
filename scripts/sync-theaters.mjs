// Refreshes src/data/screens.json from the community-maintained list of open IMAX
// theaters (github.com/r-imax/imaxguide, MIT), then rebuilds the map files.
//
//   npm run data:sync              # dry run: report what would change
//   npm run data:sync -- --write   # geocode new theaters, save, rebuild
//
// The list has no coordinates. Theaters we already know keep theirs; the rest are
// looked up once on OpenStreetMap's Nominatim (one request per second, as its
// usage policy asks) and cached in src/data/geocodes.json. When only the city can
// be found the row is marked `approximate` and the site says so.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fold, matchKnown, dropDuplicates, parseCsv, stableId, toScreen } from "./lib/sync-core.mjs";
import { isValidCoord } from "./lib/screens-core.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const DATA = resolve(here, "../src/data/screens.json");
const CACHE = resolve(here, "../src/data/geocodes.json");
const HINTS = resolve(here, "../src/data/location-hints.json");
const META = resolve(here, "../src/data/screens.meta.json");
const SOURCE = "https://raw.githubusercontent.com/r-imax/imaxguide/HEAD/data/theatres.csv";
const WRITE = process.argv.includes("--write");
const MAX_KM_FROM_CITY = 60;
const MAX_KM_KNOWN = 80;

const readJson = (path, fallback) =>
  existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback;
const writeJson = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + "\n");

const cache = readJson(CACHE, {});
// Checked by hand, and always wins: `at` fixes a position, `query` is better search
// text for a venue OpenStreetMap does not know by its listed name.
const hints = readJson(HINTS, {});
let lastRequest = 0;

/** Cached Nominatim search. Returns [lat, lng] or null when nothing is found. */
async function geocode(query) {
  if (query in cache) return cache[query];
  await sleep(Math.max(0, lastRequest + 1100 - Date.now()));
  lastRequest = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "1",
  })}`;
  const ask = () =>
    fetch(url, {
      headers: { "User-Agent": "imax-map-sync/1.0", "Accept-Language": "en" },
      signal: AbortSignal.timeout(30_000),
    });
  let res = await ask();
  if (res.status >= 500) {
    // A short outage on their side: wait a minute and try once more.
    await sleep(60_000);
    res = await ask();
  }
  // Stop instead of retrying further: a refusal means we should back off, and the cache
  // lets the next run pick up from here.
  if (!res.ok) throw new Error(`Nominatim ${res.status} for "${query}"`);
  const [hit] = await res.json();
  cache[query] = hit ? [+(+hit.lat).toFixed(6), +(+hit.lon).toFixed(6)] : null;
  writeJson(CACHE, cache);
  return cache[query];
}

function km([lat1, lng1], [lat2, lng2]) {
  const r = Math.PI / 180;
  const h =
    Math.sin(((lat2 - lat1) * r) / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(((lng2 - lng1) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

async function locateCity(row) {
  const place = [row.city, row.state, row.country].filter(Boolean).join(", ");
  return (
    (await geocode(place)) ??
    (await geocode([row.city, row.country].filter(Boolean).join(", ")))
  );
}

async function locateByHint(row) {
  const hint = hints[row.organization];
  if (!hint) return null;
  const at = hint.at ?? (await geocode(hint.query));
  return at && { at, approximate: Boolean(hint.cityOnly) };
}

async function locateVenue(row, city) {
  const near = (hit) => hit && (!city || km(hit, city) <= MAX_KM_FROM_CITY);
  const name = row.organization
    .replace(/\(.*?\)/g, " ")
    .replace(/\s*(&|\+|and)\s*IMAX\b/gi, " ")
    .replace(/\bIMAX\b[,:]?/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  // "AMC Topanga 12" is often mapped as "AMC Topanga".
  const short = name.replace(/\s+\d+$/, "").replace(/\b(Stadium|Showplace)\b\s*/gi, "").trim();
  // Chinese venues are mapped under Chinese names, so a second try never helps.
  const tries = row.country === "CHINA" ? [name] : [...new Set([name, short])];
  for (const n of tries.filter(Boolean)) {
    const hit = await geocode([n, row.city, row.country].filter(Boolean).join(", "));
    // A hit far from the city is a namesake somewhere else.
    if (near(hit)) return { at: hit, approximate: false };
  }
  return city ? { at: city, approximate: true } : null;
}

async function main() {
  const res = await fetch(SOURCE);
  if (!res.ok) throw new Error(`Could not download the theater list: ${res.status}`);
  const incoming = dropDuplicates(parseCsv(await res.text())).map(toScreen);
  const known = readJson(DATA, []);
  if (incoming.length < known.length * 0.9) {
    throw new Error(`List shrank from ${known.length} to ${incoming.length}; not touching the data.`);
  }

  const matched = matchKnown(incoming, known);
  const kept = new Set(matched.values());
  console.log(`📥 ${incoming.length} open theaters in the list, ${known.length} in our data`);
  console.log(`   ${matched.size} matched, ${incoming.length - matched.size} new or renamed`);
  console.log(`   ${known.filter((k) => !kept.has(k)).length} of ours are no longer listed and will be dropped`);
  if (!WRITE) {
    console.log("\n💡 Dry run. Re-run with --write to save.");
    return;
  }

  const rows = [];
  const unplaced = [];
  const moved = [];
  let done = 0;
  for (const [i, row] of incoming.entries()) {
    const old = matched.get(i);
    const pinned = await locateByHint(row);
    const city = pinned ? null : await locateCity(row);
    const placed = !pinned && old && isValidCoord(old.latitude, old.longitude) && !old.approximate;
    const gap = placed && city ? km([old.latitude, old.longitude], city) : 0;
    // Trust a known position only if it is in the right part of the world.
    if (placed && gap <= MAX_KM_KNOWN) {
      rows.push({
        ...row,
        id: old.id,
        seats: old.seats,
        screen_size_ft: row.screen_size_ft ?? old.screen_size_ft,
        screen_size_m: row.screen_size_m ?? old.screen_size_m,
        opened_date: old.opened_date,
        dimensions: old.dimensions ?? [],
        latitude: old.latitude,
        longitude: old.longitude,
      });
      continue;
    }
    const found = pinned ?? (await locateVenue(row, city));
    if (placed) {
      moved.push(`${row.organization} (${row.city}): was ${Math.round(gap)} km from its city`);
    }
    if (++done % 50 === 0) console.log(`   …located ${done}`);
    if (!found) {
      unplaced.push(`${row.organization} (${fold(row.city)}, ${row.country})`);
      continue;
    }
    rows.push({
      ...row,
      id: old?.id ?? stableId(row),
      latitude: found.at[0],
      longitude: found.at[1],
      ...(found.approximate && { approximate: true }),
    });
  }

  writeJson(DATA, rows);
  writeJson(META, { updated: new Date().toISOString().slice(0, 10) });
  console.log(`\n✅ Saved ${rows.length} theaters (${rows.filter((r) => r.approximate).length} placed by city only)`);
  if (moved.length) console.log(`📍 Corrected positions:\n   ${moved.join("\n   ")}`);
  if (unplaced.length) console.log(`⚠️  Not placed, left out:\n   ${unplaced.join("\n   ")}`);
  execFileSync("node", [resolve(here, "build-geojson.mjs")], { stdio: "inherit" });
}

main().catch((err) => {
  console.error(`❌ ${err.message}`);
  process.exit(1);
});
