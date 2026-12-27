import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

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
console.log("Export validated at " + base + "/");
