// One-off generator for src/data/land-dots.json: an evenly spaced dot grid over
// the world's land, used to draw the home-page globe without a map library.
//
//   node scripts/build-land-dots.mjs <path to ne_110m_land.geojson>
//
// Source: Natural Earth 1:110m land polygons (public domain, naturalearthdata.com).
// The output is committed, so this only needs to run to change the dot density.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const STEP = 2.2; // degrees between dots at the equator
const OUT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../src/data/land-dots.json"
);

const src = process.argv[2];
if (!src) {
  console.error("Usage: node scripts/build-land-dots.mjs <land.geojson>");
  process.exit(1);
}

const polygons = JSON.parse(readFileSync(src, "utf8")).features.flatMap((f) =>
  f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates
);

function inRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

const isLand = (p) =>
  polygons.some(([outer, ...holes]) => inRing(p, outer) && !holes.some((h) => inRing(p, h)));

// Fewer dots per row towards the poles keeps the spacing even on a sphere.
const dots = [];
for (let lat = -58; lat <= 84; lat += STEP) {
  const n = Math.max(1, Math.round((360 * Math.cos((lat * Math.PI) / 180)) / STEP));
  for (let i = 0; i < n; i++) {
    const lng = -180 + (360 * i) / n;
    if (isLand([lng, lat])) dots.push(+lng.toFixed(1), +lat.toFixed(1));
  }
}

writeFileSync(OUT, JSON.stringify(dots) + "\n");
console.log(`✅ Wrote ${dots.length / 2} land dots -> ${OUT}`);
