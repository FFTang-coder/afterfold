import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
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
const methods = load("techniques"),
  solutions = load("solutions"),
  studies = load("cases");
const used = new Set(),
  glossary = new Map();
const interactive = new Set(["encoding", "threshold", "split"]);
const labs = new Set(interactive);
const examples = load("examples");
for (const e of examples) {
  assert.ok(e.name && e.input && e.check, e.id);
  verifyMethods(e.methods, e.id);
  assert.match(e.id, /^[a-z-]+$/);
  assert.ok(existsSync("public/examples/" + e.id + ".py"), e.id);
  assert.ok(!labs.has("code-" + e.id), e.id);
  labs.add("code-" + e.id);
}
assert.ok(examples.length >= 16);
for (const [id, t] of Object.entries(methods)) {
  assert.ok(
    t.zh &&
      t.en &&
      t.question &&
      t.why &&
      t.how &&
      t.trap &&
      t.quiz &&
      typeof t.answer === "boolean" &&
      t.explain,
    id,
  );
  assert.ok(["验证", "特征", "模型", "融合", "诊断"].includes(t.group), id);
  assert.ok(!t.lab || interactive.has(t.lab), id);
  for (const label of [t.zh, t.en, ...t.aliases]) {
    const key = label
      .normalize("NFKC")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
    assert.ok(key && (!glossary.has(key) || glossary.get(key) === id), label);
    glossary.set(key, id);
  }
}
function verifyMethods(array, id) {
  assert.ok(array.length && array.length === new Set(array).size, id);
  for (const method of array)
    assert.ok(Object.hasOwn(methods, method), id + " " + method);
}
for (const [id, n] of Object.entries(notes)) {
  assert.ok(ids.has(id), id);
  assert.ok(
    n.zh && n.issue && n.experiment && n.tags.length && n.solutions.length >= 3,
    id,
  );
  assert.ok(existsSync("public/art/card-" + n.art + ".webp"), n.name);
  for (const repo of n.solutions) {
    assert.match(repo, /^[\w.-]+\/[\w.-]+$/);
    assert.ok(!used.has(repo), "Duplicate " + repo);
    used.add(repo);
    const s = solutions[repo];
    assert.ok(s?.title && s.feature && s.summary && s.rank, repo);
    verifyMethods(s.techniques, repo);
    if (studies[id]) assert.ok(s.evidence && s.why && s.risk, repo);
    if (s.evidence) {
      const e = s.evidence;
      assert.match(e.revision, /^[a-f0-9]{40}$/);
      assert.ok(e.locator && e.observation, repo);
      for (const ref of [e, e.related].filter(Boolean)) {
        assert.match(ref.lines, /^(?:L\d+(?:-L\d+)?)?$/);
        assert.ok(ref.file && !ref.file.includes(".."), repo);
      }
    }
  }
}
assert.equal(used.size, Object.keys(solutions).length);
for (const [id, c] of Object.entries(studies)) {
  assert.ok(notes[id] && interactive.has(c.lab), id);
  for (const key of [
    "lesson",
    "question",
    "unit",
    "cutoff",
    "target",
    "metric",
    "baseline",
    "split",
    "pitfall",
    "transfer",
  ])
    assert.ok(c[key], id + " " + key);
  verifyMethods(c.methods, id);
  assert.ok(
    c.experiments.length >= 3 &&
      new Set(c.experiments.map((e) => e.id)).size === c.experiments.length,
    id,
  );
  for (const e of c.experiments) {
    assert.ok(e.title && e.change && e.measure && e.id, id);
    assert.ok(labs.has("code-" + e.example), id + "/" + e.id);
  }
}
const lessons = load("practice");
const hc = load("home-credit");
assert.equal(hc.dev + hc.holdout, hc.data.rows);
assert.equal(hc.data.rows, 307511);
assert.equal(hc.data.unique, hc.data.rows);
assert.equal(Object.keys(hc.models).length, 14);
assert.ok(Object.hasOwn(hc.models, hc.selected));
assert.ok(hc.final.candidate.n === hc.holdout);
assert.deepEqual(readdirSync("public/home-credit").sort(), [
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
]);
const notebook = JSON.parse(
  readFileSync("public/home-credit/home-credit.ipynb", "utf8"),
);
const source = readFileSync("public/home-credit/train.py", "utf8");
assert.ok(
  notebook.cells.every(
    (cell) =>
      cell.cell_type !== "code" ||
      (cell.execution_count === null && !cell.outputs.length),
  ),
);
for (const piece of source.split("# %% ").slice(1, -1)) {
  assert.ok(
    notebook.cells.some(
      (cell) => cell.source === piece.slice(piece.indexOf("\n") + 1).trim(),
    ),
    "Refresh notebook with npm run home-credit:notebook",
  );
}
const multi = load("home-credit-multi");
assert.equal(multi.dev, hc.dev);
assert.equal(Object.keys(multi.models).length, 33);
assert.deepEqual(multi.models.scores.folds, hc.models.scores.folds);
const lesson = JSON.parse(
  readFileSync("public/home-credit/multitable.ipynb", "utf8"),
);
const lessonsCode = lesson.cells.filter((c) => c.cell_type === "code");
assert.ok(
  lessonsCode.every(
    (c) =>
      c.execution_count === null &&
      c.outputs.length === 0 &&
      !c.source.includes("/Users/"),
  ),
);
const [init, ...sections] = readFileSync(
  "public/home-credit/multitable.py",
  "utf8",
).split("# %% ");
assert.equal(lessonsCode[0].source, init.trim());
for (const part of sections.slice(0, -1)) {
  assert.ok(
    lessonsCode.some(
      (c) => c.source === part.slice(part.indexOf("\n") + 1).trim(),
    ),
    "Refresh notebook with npm run multi:notebook",
  );
}
const ensemble = load("home-credit-models");
assert.equal(ensemble.dev, multi.dev);
assert.equal(ensemble.features, multi.models.years123.features);
assert.deepEqual(ensemble.models.lgb_160.folds, multi.models.years123.folds);
assert.equal(Object.keys(ensemble.models).length, 88);
const workbook = JSON.parse(
  readFileSync("public/home-credit/ensemble.ipynb", "utf8"),
);
const blocks = workbook.cells.filter((c) => c.cell_type === "code");
assert.ok(
  blocks.every(
    (c) =>
      c.execution_count === null &&
      c.outputs.length === 0 &&
      !c.source.includes("/Users/"),
  ),
);
const [modelSetup, ...modelParts] = readFileSync(
  "public/home-credit/ensemble.py",
  "utf8",
).split("# %% ");
assert.equal(blocks[0].source, modelSetup.trim());
for (const piece of modelParts.slice(0, -1)) {
  assert.ok(
    blocks.some(
      (c) => c.source === piece.slice(piece.indexOf("\n") + 1).trim(),
    ),
    "Refresh notebook with npm run models:notebook",
  );
}
const practiceSource = readFileSync("public/practice/tabular.py", "utf8");
assert.equal(practiceSource.split(/^# %% /m).length, 6);
assert.ok(
  practiceSource.includes(
    'TASK = "credit"\nBASELINE = 0\nCANDIDATE = 7\nEVALUATE_HOLDOUT = False',
  ),
);
assert.deepEqual(Object.keys(lessons).sort(), ["credit", "retail"]);
for (const [task, lesson] of Object.entries(lessons)) {
  const data = JSON.parse(
    readFileSync("public/practice/" + task + ".json", "utf8"),
  );
  assert.ok(notes[lesson.competition] && data.task === task);
  assert.equal(lesson.groups.length, 3);
  verifyMethods(
    lesson.groups.map((group) => group.method),
    task,
  );
  assert.ok(
    lesson.groups.every((group) => group.code && group.why && group.risk),
  );
  assert.equal(data.blocks.length, 4);
  assert.deepEqual(
    data.blocks.flat().sort(),
    Object.keys(lesson.fields).sort(),
  );
  assert.deepEqual(
    Object.keys(data.features).sort(),
    Object.keys(lesson.fields).sort(),
  );
  const n = data.ids.length;
  assert.equal(new Set(data.ids).size, n);
  assert.equal(data.folds.length, 5);
  assert.equal(data.trainSizes.length, 5);
  assert.equal(data.validationSizes.length, 5);
  assert.equal(
    data.validationSizes.reduce((total, size) => total + size, 0),
    n,
  );
  assert.ok(data.reserved > 0 && data.seed && data.lightgbm);
  assert.equal(data.y.length, n);
  assert.ok(
    data.y.every(
      (y) => Number.isFinite(y) && (task !== "credit" || y === 0 || y === 1),
    ),
  );
  assert.ok(data.segments[lesson.slice]);
  for (const labels of Object.values(data.segments))
    assert.ok(labels.length === n && labels.every(Boolean));
  for (const values of Object.values(data.features))
    assert.ok(
      values.length === n &&
        values.every((v) => v === null || Number.isFinite(v)),
    );
  for (const key of [
    "num_leaves",
    "min_data_in_leaf",
    "learning_rate",
    "num_iterations",
  ])
    assert.equal(data.axes[key].length, 2);
  assert.equal(data.grid.length, 128);
  for (const row of data.grid) {
    assert.ok(row.train.length === 5 && row.train.every(Number.isFinite));
    assert.equal(row.predictions.length, n);
    assert.ok(
      row.predictions.every(
        (p) => Number.isFinite(p) && (task !== "credit" || (p >= 0 && p <= 1)),
      ),
    );
  }
}
const covered = new Set();
for (const path of load("paths")) {
  if (path.work || path.step)
    assert.ok(
      Object.hasOwn(lessons, path.work) &&
        ["features", "tuning", "ablation", "errors"].includes(path.step),
    );
  assert.ok(
    path.goal && path.title && labs.has(path.lab) && path.cases.length,
    path.title,
  );
  verifyMethods(path.methods, path.title);
  for (const method of path.methods) covered.add(method);
  for (const id of path.cases) assert.ok(notes[id], id);
}
assert.equal(covered.size, Object.keys(methods).length);
assert.ok(
  Object.keys(notes).length >= 10 &&
    used.size >= 30 &&
    Object.keys(studies).length >= 4 &&
    covered.size >= 33,
);
console.log(
  rows.length,
  "competitions,",
  Object.keys(notes).length,
  "curated,",
  used.size,
  "solutions,",
  Object.keys(studies).length,
  "case studies,",
  covered.size,
  "techniques,",
  examples.length,
  "examples",
);
