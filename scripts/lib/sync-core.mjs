// Pure logic for scripts/sync-theaters.mjs: CSV parsing, mapping the community
// sheet to our row shape, and matching theaters to rows we already have so their
// id, coordinates and opening date carry over. No I/O.
import { createHash } from "node:crypto";
import { normalizeName } from "./screens-core.mjs";

export const COLUMNS = [
  "Name",
  "Country",
  "City",
  "State/Province/Region",
  "Theater Type",
  "Digital Projector",
  "Film Projector",
  "Screen Height in ft",
  "Screen Width in ft",
  "Screen Height in m",
  "Screen Width in m",
  "Screen Type",
];

/** Minimal RFC 4180 parser: quoted fields, doubled quotes, embedded newlines. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (src[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) rows.push([...row, field]);

  const [header, ...body] = rows;
  const missing = COLUMNS.filter((c) => !header?.includes(c));
  if (missing.length) throw new Error(`CSV is missing columns: ${missing.join(", ")}`);
  return body
    .filter((r) => r.some((v) => v.trim()))
    .map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()])));
}

// Digital projector -> format code. Codes starting with "D" classify as Digital.
const DIGITAL = {
  Xenon: "D",
  "Commercial Laser": "DL",
  "Unknown Laser": "DL",
  "XT Laser": "DLXT",
  "GT Laser": "DL2",
};

// The list ticks some projectors ("Commercial Laser ✔"). The tick is a note, not a
// different projector, so drop it before the lookup.
const withoutTick = (projector) => projector.replace(/\s*✔\uFE0F?$/, "");

const COUNTRY = {
  "UNITED KINGDOM": "UK",
  "UNITED STATES": "USA",
  CZECHIA: "CZECH REPUBLIC",
  "UNITED ARAB EMIRATES": "UAE",
  TURKIYE: "TURKEY",
  TRINIDAD: "TRINIDAD AND TOBAGO",
};

// Older rows file these under China; compare them as one when matching.
const matchCountry = (c) => {
  const k = countryKey(c);
  return k === "HONG KONG" || k === "MACAU" ? "CHINA" : k;
};

export function fold(s) {
  return (s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function countryKey(c) {
  const k = fold(c).toUpperCase().trim();
  return COUNTRY[k] ?? k;
}

/**
 * The list sometimes has a theater twice, under an old and a new name, with the same
 * imax.com page. Keep the row that says more. Rows that name an auditorium are
 * separate screens in one building, so they all stay.
 */
export function dropDuplicates(rows) {
  const detail = (r) =>
    (r["Screen Height in ft"] ? 2 : 0) + (/unknown/i.test(r["Digital Projector"]) ? 0 : 1);
  const best = new Map();
  for (const r of rows) {
    // Other links can be a chain's home page, shared by many theaters.
    const ownPage = /imax\.com\/theatre\/./.test(r.Website ?? "");
    const key = ownPage && !/auditorium/i.test(r.Name) ? r.Website : r;
    const other = best.get(key);
    if (!other || detail(r) > detail(other)) best.set(key, r);
  }
  return [...best.values()];
}

/** Map one sheet row to our screen shape, without id or coordinates. */
export function toScreen(r) {
  const formats = [];
  if (r["Film Projector"] && r["Film Projector"] !== "N/A") formats.push("1570");
  const digital = r["Digital Projector"];
  if (digital && digital !== "N/A") {
    const code = DIGITAL[withoutTick(digital)];
    if (!code) throw new Error(`Unknown digital projector "${digital}" (${r.Name})`);
    formats.push(code);
  }
  const size = (h, w, unit) => (h && w ? `${h} x ${w} ${unit}.` : h || w ? `${h || w} ${unit}.` : null);
  return {
    country: countryKey(r.Country),
    state: r["State/Province/Region"] || null,
    city: r.City || null,
    organization: r.Name,
    screen_type: r["Screen Type"] || null,
    seats: null,
    screen_size_ft: size(r["Screen Height in ft"], r["Screen Width in ft"], "ft"),
    screen_size_m: size(r["Screen Height in m"], r["Screen Width in m"], "m"),
    opened_date: null,
    formats,
    dimensions: [],
    projections: ["IMAX"],
  };
}

const tokens = (name) => new Set(normalizeName(fold(name)).split(" ").filter(Boolean));
const cityKey = (c) => fold(c).toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * Pair incoming theaters with known rows, best score first, each used once.
 * Names are compared by shared words weighted by rarity, so a shared "Regal" or
 * "16" counts for little. A different city needs a near-identical name.
 * Returns Map(incoming index -> known row).
 */
export function matchKnown(incoming, known) {
  const freq = new Map();
  const tok = (rows) =>
    rows.map((r) => {
      const t = tokens(r.organization);
      for (const w of t) freq.set(w, (freq.get(w) ?? 0) + 1);
      return t;
    });
  const a = tok(incoming);
  const b = tok(known);
  const total = incoming.length + known.length;
  const weight = (w) => Math.log(1 + total / freq.get(w));
  const sum = (words) => words.reduce((s, w) => s + weight(w), 0);

  const byCountry = Map.groupBy(known.keys(), (j) => matchCountry(known[j].country));
  const pairs = [];
  incoming.forEach((row, i) => {
    for (const j of byCountry.get(matchCountry(row.country)) ?? []) {
      const shared = [...a[i]].filter((w) => b[j].has(w));
      if (!shared.length) continue;
      const score = sum(shared) / sum([...new Set([...a[i], ...b[j]])]);
      const sameCity = cityKey(row.city) !== "" && cityKey(row.city) === cityKey(known[j].city);
      if (score >= (sameCity ? 0.5 : 0.8)) pairs.push({ i, j, score: score + (sameCity ? 1 : 0) });
    }
  });
  pairs.sort((x, y) => y.score - x.score);

  const matched = new Map();
  const used = new Set();
  for (const { i, j } of pairs) {
    if (matched.has(i) || used.has(j)) continue;
    matched.set(i, known[j]);
    used.add(j);
  }
  return matched;
}

/** Stable id for a theater we have not seen before. */
export function stableId(row) {
  return createHash("sha256")
    .update([row.organization, row.city, row.country].join("|"))
    .digest("hex")
    .slice(0, 32);
}
