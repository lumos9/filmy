// Run with: npm test  (node --test)
import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { COLUMNS, matchKnown, dropDuplicates, parseCsv, stableId, toScreen } from "./lib/sync-core.mjs";
import { classifyType, describeFormats, isGiant } from "./lib/screens-core.mjs";

const row = (over) => ({ ...Object.fromEntries(COLUMNS.map((c) => [c, ""])), ...over });
const at = (organization, city, country = "USA") => ({ organization, city, country });

test("parseCsv handles quotes, commas, newlines and a BOM", () => {
  const [r] = parseCsv(`﻿${COLUMNS.join(",")}\r\n"A ""B"", C\nD",USA,,,,,,,,,,\r\n`);
  assert.equal(r.Name, 'A "B", C\nD');
  assert.equal(r.Country, "USA");
});

test("parseCsv rejects a file with missing columns", () => {
  assert.throws(() => parseCsv("Name,Country\nA,B\n"), /missing columns/);
});

test("toScreen maps projectors and sizes", () => {
  const s = toScreen(
    row({
      Name: "X",
      Country: "United Kingdom",
      "Digital Projector": "GT Laser",
      "Film Projector": "SR",
      "Screen Height in ft": "66.0",
      "Screen Width in ft": "86.0",
    })
  );
  assert.equal(s.country, "UK");
  assert.equal(classifyType(s.formats), "Film");
  assert.equal(describeFormats(s.formats), "15/70mm film, GT Laser");
  assert.equal(isGiant(s.screen_size_ft), true);
  const digital = toScreen(row({ "Digital Projector": "Xenon", "Film Projector": "N/A" }));
  assert.equal(classifyType(digital.formats), "Digital");
  assert.throws(() => toScreen(row({ "Digital Projector": "Hologram" })), /Unknown digital/);
});

test("toScreen ignores the list's trailing tick but still rejects unknown projectors", () => {
  const formats = (p) => toScreen(row({ "Digital Projector": p })).formats;
  for (const p of ["Xenon", "Commercial Laser", "Unknown Laser", "XT Laser", "GT Laser"]) {
    for (const tick of [" ✔", "✔", " ✔\uFE0F"]) assert.deepEqual(formats(p + tick), formats(p), p + tick);
  }
  assert.throws(() => formats("Hologram ✔"), /Unknown digital projector "Hologram ✔"/);
  assert.throws(() => formats("Commercial Laser ?"), /Unknown digital/);
});

test("matchKnown follows renames but not chain-name lookalikes", () => {
  const known = [
    at("Regal Gateway Stadium 16 & IMAX", "Austin"),
    at("AMC Century City 15 & IMAX", "Los Angeles"),
    at("Cinema Gaumont Labege & IMAX", "Labege Innopole", "FRANCE"),
    // Chain and size words must be common for the weighting to mean anything.
    ...["Aa", "Bb", "Cc", "Dd", "Ee", "Ff"].flatMap((n) => [
      at(`Regal ${n} Stadium 16 & IMAX`, `${n}ville`),
      at(`Cinema Gaumont ${n} & IMAX`, `${n}bourg`, "FRANCE"),
    ]),
  ];
  const incoming = [
    at("Regal Gateway & IMAX", "Austin"),
    at("Regal LA Live & IMAX", "Los Angeles"),
    at("Cinema Gaumont Labège & IMAX", "Toulouse", "FRANCE"),
    at("Regal Gateway & IMAX", "Austin", "CANADA"),
  ];
  const m = matchKnown(incoming, known);
  assert.equal(m.get(0), known[0]);
  assert.equal(m.has(1), false);
  assert.equal(m.get(2), known[2]);
  assert.equal(m.has(3), false, "different country");
});

test("stableId is repeatable and distinct", () => {
  assert.equal(stableId(at("A", "B")), stableId(at("A", "B")));
  assert.notEqual(stableId(at("A", "B")), stableId(at("A", "C")));
});

test("every location hint names a listed theater and gives one kind of position", () => {
  const read = (p) => JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8"));
  const names = new Set(read("../src/data/screens.json").map((s) => s.organization));
  for (const [name, hint] of Object.entries(read("../src/data/location-hints.json"))) {
    assert.ok(names.has(name), `unknown theater: ${name}`);
    assert.notEqual(Boolean(hint.at), Boolean(hint.query), name);
  }
});

test("dropDuplicates merges one theater listed twice, not two auditoriums", () => {
  const at = (Name, Website, height = "") => ({ Name, Website, "Screen Height in ft": height, "Digital Projector": "Xenon" });
  const out = dropDuplicates([
    at("Old Name", "https://www.imax.com/theatre/one"), at("New Name", "https://www.imax.com/theatre/one", "42.5"),
    at("AMC (Auditorium 10)", "https://www.imax.com/theatre/two"), at("AMC (Auditorium 11)", "https://www.imax.com/theatre/two"),
    at("No page", ""), at("No page either", ""),
    at("Chain A", "https://chain.example"), at("Chain B", "https://chain.example"),
  ]);
  assert.deepEqual(out.map((r) => r.Name).sort(),
    ["AMC (Auditorium 10)", "AMC (Auditorium 11)", "Chain A", "Chain B", "New Name", "No page", "No page either"]);
});
