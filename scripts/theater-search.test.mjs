// Run with: npm test  (node --test)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { distanceMiles, formatMiles, searchTheaters, zoomForMiles } from "../src/lib/theater-search.ts";
import { project } from "../src/lib/globe.ts";

const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
const { features } = read("../public/screens.geojson");
const globe = read("../public/globe.json");
const DOWNTOWN_LA = { lat: 34.05, lng: -118.25 };

test("distanceMiles matches known distances", () => {
  assert.equal(distanceMiles(DOWNTOWN_LA, DOWNTOWN_LA), 0);
  // Los Angeles to New York is about 2,450 miles.
  const d = distanceMiles(DOWNTOWN_LA, { lat: 40.71, lng: -74.01 });
  assert.ok(d > 2430 && d < 2470, `got ${d}`);
  // Crossing the date line takes the short way round.
  assert.ok(distanceMiles({ lat: 0, lng: 179.5 }, { lat: 0, lng: -179.5 }) < 70);
});

test("formatMiles", () => {
  assert.equal(formatMiles(3.14), "3.1 mi");
  assert.equal(formatMiles(2446.2), "2,446 mi");
});

test("search sorts nearest first when location is known", () => {
  const r = searchTheaters(features, "", DOWNTOWN_LA).matches;
  assert.equal(r.length, features.length);
  assert.ok(r[0].miles < 10);
  for (let i = 1; i < r.length; i++) assert.ok(r[i].miles >= r[i - 1].miles);
});

test("search matches every word, ignoring case, commas and accents", () => {
  const names = (q) => searchTheaters(features, q, null).matches.map((r) => r.feature.properties.name);
  assert.ok(names("chinese HOLLYWOOD, ca").some((n) => n.startsWith("TCL Chinese Theatres")));
  assert.equal(names("zzzz nowhere").length, 0);
  const accented = [
    { geometry: { coordinates: [0, 0] }, properties: { name: "Cinéma", description: "Montréal" } },
  ];
  assert.equal(searchTheaters(accented, "cinema montreal", null).matches.length, 1);
});

test("globe projection centres, orients and hides points", () => {
  const c = project(-98, 39, -98, 39);
  assert.ok(Math.abs(c.x) < 1e-9 && Math.abs(c.y) < 1e-9 && Math.abs(c.depth - 1) < 1e-9);
  assert.ok(project(-70, 39, -98, 39).x > 0, "east is right");
  assert.ok(project(-98, 60, -98, 39).y < 0, "north is up");
  assert.ok(project(82, -39, -98, 39).depth < 0, "antipode is hidden");
});

test("globe.json stays in step with the full dataset", () => {
  assert.equal(globe.theaters.length, features.length);
  assert.equal(
    globe.theaters.filter((t) => t[2] === 1).length,
    features.filter((f) => f.properties.category === "Film").length
  );
  assert.equal(globe.land.length % 2, 0);
});

test("search understands states, short names and whole-word starts", () => {
  const places = (q) =>
    searchTheaters(features, q, null).matches.map((r) => r.feature.properties.description);
  const california = places("california");
  assert.ok(california.filter((d) => d.endsWith(", CA, USA")).length > 30);
  assert.ok(places("la").every((d) => !d.startsWith("Dallas")));
  assert.deepEqual(places("LA"), places("los angeles"));
  assert.ok(places("nyc")[0].startsWith("New York"));
});

test("a city search leads with that city and lists what is close by", () => {
  const { matches, nearby } = searchTheaters(features, "Los Angeles", null);
  assert.ok(matches[0].feature.properties.description.startsWith("Los Angeles, CA"));
  const near = nearby.map((r) => r.feature.properties.name).join("|");
  assert.match(near, /TCL Chinese/);
  assert.match(near, /CityWalk/);
  const ids = new Set(matches.map((r) => r.feature.properties.id));
  assert.ok(nearby.every((r) => !ids.has(r.feature.properties.id)), "no duplicates");
});

test("zoomForMiles widens with distance and stays in range", () => {
  assert.ok(zoomForMiles(5) > zoomForMiles(50));
  assert.ok(zoomForMiles(0) <= 10 && zoomForMiles(12000) >= 1);
});

test("a filtered city search still finds matching theaters close to that city", () => {
  const film = features.filter((f) => f.properties.category === "Film");
  const { matches, nearby } = searchTheaters(film, "hollywood", null, features);
  const names = [...matches, ...nearby].map((r) => r.feature.properties.name).join("|");
  assert.match(names, /CityWalk/);
  assert.ok([...matches, ...nearby].every((r) => r.feature.properties.category === "Film"));
});
