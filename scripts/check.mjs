import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
const load = (name) =>
  JSON.parse(readFileSync("data/" + name + ".json", "utf8"));
const rows = load("index"),
  notes = load("notes"),
  ids = new Set(rows.map((x) => x.id));
assert.equal(rows.length, ids.size);
assert.ok(rows.length >= 700);
for (const row of rows) {
  assert.equal(new URL(row.url).hostname, "www.kaggle.com");
  assert.ok(row.title && Number.isInteger(row.year) && row.links);
  for (const [, , link] of row.links)
    assert.ok(["https:", "http:"].includes(new URL(link).protocol));
}
for (const key of Object.keys(load("aliases"))) assert.ok(ids.has(key), key);
let count = 0;
for (const [id, n] of Object.entries(notes)) {
  assert.ok(ids.has(id), id);
  assert.ok(
    n.zh && n.issue && n.experiment && n.tags.length && n.solutions.length >= 3,
    id,
  );
  assert.ok(existsSync("public/art/card-" + n.art + ".webp"), n.name);
  assert.equal(
    new Set(n.solutions.map((x) => x.repo)).size,
    n.solutions.length,
  );
  for (const s of n.solutions) {
    assert.ok(
      s.title &&
        s.feature &&
        s.summary &&
        s.rank &&
        /^[\w.-]+\/[\w.-]+$/.test(s.repo),
      s.repo,
    );
    count++;
  }
}
assert.ok(Object.keys(notes).length >= 10);
console.log(
  rows.length,
  "competitions,",
  Object.keys(notes).length,
  "curated,",
  count,
  "notes",
);
