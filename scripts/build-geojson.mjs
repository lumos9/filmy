// Generates the DERIVED map file `public/screens.geojson` from the raw source of
// truth `src/data/screens.json`. The map fetches this pre-built FeatureCollection
// so it never has to transform 1,600+ rows on the client.
//
//   node scripts/build-geojson.mjs
//
// Runs automatically before `next build` (see package.json "prebuild").
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { classifyType, describeFormats, isGiant, isValidCoord } from "./lib/screens-core.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(__dirname, "../src/data/screens.json");
const OUT = resolve(__dirname, "../public/screens.geojson");
const LAND = resolve(__dirname, "../src/data/land-dots.json");
const GLOBE_OUT = resolve(__dirname, "../public/globe.json");

function main() {
  const screens = JSON.parse(readFileSync(SRC, "utf8"));
  const features = [];
  let skipped = 0;

  for (const s of screens) {
    if (!isValidCoord(s.latitude, s.longitude)) {
      skipped++;
      continue;
    }
    const description = [s.city, s.state, s.country]
      .filter(Boolean)
      .join(", ");
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [s.longitude, s.latitude] },
      properties: {
        id: s.id,
        name: s.organization || "Unknown",
        description,
        category: classifyType(s.formats),
        giant: isGiant(s.screen_size_ft),
        screenType: s.screen_type || "",
        screenSizeFt: s.screen_size_ft || "",
        formats: describeFormats(s.formats),
        opened: s.opened_date || "",
        ...(s.approximate && { approximate: true }),
      },
    });
  }

  const fc = { type: "FeatureCollection", features };
  writeFileSync(OUT, JSON.stringify(fc) + "\n");
  console.log(
    `✅ Wrote ${features.length} features -> ${OUT}${
      skipped ? ` (${skipped} skipped for bad coords)` : ""
    }`
  );

  // Slim copy for the home-page globe: coordinates and category only, so the
  // landing page never downloads the full dataset.
  const globe = {
    land: JSON.parse(readFileSync(LAND, "utf8")),
    theaters: features.map((f) => [
      +f.geometry.coordinates[0].toFixed(2),
      +f.geometry.coordinates[1].toFixed(2),
      f.properties.category === "Film" ? 1 : 0,
    ]),
  };
  writeFileSync(GLOBE_OUT, JSON.stringify(globe) + "\n");
  console.log(`✅ Wrote ${globe.theaters.length} globe points -> ${GLOBE_OUT}`);
}

main();
