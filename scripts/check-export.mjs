import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
const html = readFileSync("out/index.html", "utf8");
const assets = [...html.matchAll(/(?:src="|href="|url\()([^"')?#]+)\b/g)]
  .map((match) => match[1])
  .filter((path) => path.startsWith("/"));

assert.ok(
  assets.some((path) => path.includes("/_next/")),
  "Missing Next.js assets",
);
assert.ok(
  assets.some((path) => path.includes("/art/card-")),
  "Missing card covers",
);
for (const path of assets) {
  assert.ok(path.startsWith(base + "/"), "Wrong path prefix: " + path);
  assert.ok(
    existsSync("out" + path.slice(base.length)),
    "Missing asset: " + path,
  );
}
const examples = JSON.parse(readFileSync("data/examples.json", "utf8"));
for (const example of examples) {
  const file = "/examples/" + example.id + ".py";
  assert.ok(
    readFileSync("public" + file).equals(readFileSync("out" + file)),
    "Missing or changed Python example: " + base + file,
  );
}
for (const name of [
  "tabular.py",
  "requirements.txt",
  "credit.json",
  "retail.json",
]) {
  const file = "/practice/" + name;
  assert.ok(
    readFileSync("public" + file).equals(readFileSync("out" + file)),
    "Missing or changed practice file: " + base + file,
  );
}
const hcFiles = [
  "ensemble-requirements.txt",
  "ensemble.ipynb",
  "ensemble.py",
  "history.py",
  "home-credit-models.zip",
  "home-credit-multitable.zip",
  "home-credit.ipynb",
  "multitable-requirements.txt",
  "multitable.ipynb",
  "multitable.py",
  "requirements.txt",
  "train.py",
];
assert.deepEqual(readdirSync("out/home-credit").sort(), hcFiles);
for (const file of hcFiles) {
  assert.ok(
    readFileSync("public/home-credit/" + file).equals(
      readFileSync("out/home-credit/" + file),
    ),
    file,
  );
}
console.log("Export validated at " + base + "/");
