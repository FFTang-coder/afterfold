import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseTerms, findMatches } from "../app/search.ts";
import {
  categoryData,
  compareEncoding,
  dayExperiment,
  thresholdExperiment,
  encode,
} from "../app/experiments.ts";
import { empty, parseJournal, mergeProgress } from "../app/journal.ts";

const read = (name) =>
  JSON.parse(readFileSync("data/" + name + ".json", "utf8"));
const methods = read("techniques"),
  solutions = read("solutions"),
  notes = read("notes");
const curated = read("index")
  .filter((c) => notes[c.id])
  .map((c) => ({ ...c, note: notes[c.id] }));
function hits(q, filters = []) {
  const terms = parseTerms(q, methods, filters);
  return curated.flatMap((c) => findMatches(c, terms, solutions).hits);
}

test("名称与别名都使用同一个技术 ID", () => {
  for (const [id, t] of Object.entries(methods)) {
    for (const text of [t.zh, t.en, ...t.aliases])
      assert.deepEqual(
        parseTerms(text, methods),
        { methods: [id], words: [] },
        text,
      );
  }
  assert.deepEqual(hits("分组验证"), hits("groupkfold"));
  assert.deepEqual(hits("目标编码"), hits("TARGET  Encoding"));
  assert.deepEqual(hits("目标编码"), hits("目标编码  Target Encoding"));
  assert.equal(hits("目标编码").length, 2);
  assert.deepEqual(hits("ＬＧＢＭ"), hits("LightGBM"));
});

test("交集必须发生在同一份作者方案中", () => {
  assert.ok(hits("Optiver LSTM").length);
  assert.equal(hits("LSTM GroupKFold").length, 0);
  assert.deepEqual(hits("分组验证"), [
    "moualexander23-eng/optiver-trading-at-the-close",
  ]);
  assert.deepEqual(
    hits("optiver", ["group", "lgb", "rolling"]),
    hits("分组验证"),
  );
  assert.equal(hits("optiver", ["group", "lstm"]).length, 0);
  assert.equal(hits("Home Credit GroupKFold").length, 0);
  assert.deepEqual(hits("Home Credit StratifiedKFold"), [
    "oskird/Kaggle-Home-Credit-Default-Risk-Solution",
  ]);
  assert.deepEqual(hits("Porto Seguro 目标编码 五折交叉验证"), [
    "yudong-94/Kaggle-Safe-Driver-Prediction",
  ]);
  assert.deepEqual(hits("Home Credit 目标编码"), hits("jamesdellinger"));
  assert.equal(hits("销量 LightGBM").length >= 3, true);
});
test("未研读比赛照常支持标题与中文别名检索", () => {
  const raw = { title: "House Prices", alias: "房价", year: 2016 };
  assert.deepEqual(
    findMatches(raw, parseTerms("房价 house 2016", methods), solutions),
    { matched: true, hits: [] },
  );
  assert.equal(
    findMatches(raw, parseTerms("房价 lgb", methods), solutions).matched,
    false,
  );
});
test("案例讲解能被搜到，不能拼接多种技术或生成作者命中", () => {
  const studies = read("cases");
  const m5 = curated.find((c) => c.id === "m5-forecasting-accuracy");
  const lookup = (q) =>
    findMatches(m5, parseTerms(q, methods), solutions, studies[m5.id]);
  assert.deepEqual(lookup("M5 泄漏"), { matched: true, hits: [] });
  assert.equal(lookup("层级对齐 促销周").matched, true);
  assert.deepEqual(lookup("数据泄漏 滚动窗口"), { matched: false, hits: [] });
  assert.deepEqual(lookup("valid_mask").hits, [
    "matthiasanderer/m5-accuracy-competition",
  ]);
});
test("时间向前切分隔离日期并保持样本数", () => {
  const result = dayExperiment(2);
  for (const mode of ["random", "group", "future"]) {
    assert.equal(result[mode].mask.filter(Boolean).length, 12);
    assert.equal(result[mode].mask.length, 48);
    assert.ok(Number.isFinite(result[mode].mae));
  }
  assert.equal(result.random.seen, 12);
  assert.equal(result.group.seen, 0);
  assert.ok(result.group.lastTrain > result.group.firstValidation);
  assert.ok(result.future.lastTrain < result.future.firstValidation);
  assert.equal(result.next.firstValidation, 13);
  assert.ok(result.random.mae < result.future.mae);
  assert.deepEqual(result.random.mask, dayExperiment(0).random.mask);
});
test("目标编码对整份验证折标签和检验标签都不敏感", () => {
  const { train, test } = categoryData(24);
  const base = compareEncoding(train, test, 5);
  const flipped = (rows) =>
    rows.map((x, i) => (i % 5 === 0 ? { ...x, y: 1 - x.y } : x));
  const update = compareEncoding(flipped(train), test, 5);
  for (let i = 0; i < train.length; i += 5) {
    assert.equal(base.oof.rows[i].prior, update.oof.rows[i].prior);
    assert.equal(base.oof.rows[i].prediction, update.oof.rows[i].prediction);
  }
  const changed = compareEncoding(train, flipped(test), 5);
  assert.deepEqual(changed.oof, base.oof);
  assert.deepEqual(
    changed.holdout.rows.map((x) => x.prediction),
    base.holdout.rows.map((x) => x.prediction),
  );
  const fallback = encode(train, -1, 0);
  assert.equal(fallback.prediction, fallback.prior);
});
test("单行类别含自身时完美拟合，折外回退到先验", () => {
  const { train, test } = categoryData(120);
  const { leaked, oof, holdout } = compareEncoding(train, test, 0);
  assert.equal(leaked.brier, 0);
  assert.ok(oof.rows.every((r) => !r.n && r.prediction === r.prior));
  assert.ok(oof.brier > 0 && holdout.brier > 0);
});
test("分类阈值端点、代价和混淆矩阵", () => {
  const { points, best } = thresholdExperiment(5, 50, 10);
  assert.equal(points[0].recall, 1);
  assert.equal(points.at(-1).precision, null);
  assert.equal(points.at(-1).f1, 0);
  for (const [i, p] of points.entries()) {
    assert.equal(p.tp + p.fn, 50);
    assert.equal(p.fp + p.tn, 950);
    assert.equal(p.cost, p.fp + 10 * p.fn);
    assert.ok(p.cost >= best.cost);
    if (i > 0) assert.ok(points[i - 1].recall >= p.recall);
  }
  assert.ok(
    thresholdExperiment(50, 50, 10).selected.precision > points[50].precision,
  );
});
test("导入要验证内容，保留本地实验，导入两次只合并一次", () => {
  const competition = curated[0].id;
  const item = {
    competition,
    key: competition + "/practice",
    title: "对照",
    change: "特征",
    measure: "MAE",
    finished: false,
    baseline: "0.81",
    result: "0.73",
    reflection: "保留",
  };
  const data = { done: ["group"], bookmarks: ["lag"], trials: [item] };
  const parse = (value) =>
    parseJournal(
      JSON.stringify(value),
      Object.keys(methods),
      Object.keys(notes),
    );
  assert.deepEqual(parse(data), data);
  assert.deepEqual(mergeProgress(empty, data), data);
  const incoming = { ...item, baseline: "0.51" };
  assert.deepEqual(
    mergeProgress(data, parse({ ...data, trials: [incoming] })),
    data,
  );
  for (const bad of [
    null,
    {},
    { ...data, bookmarks: ["unknown"] },
    { ...data, trials: [{ ...item, key: 3 }] },
    { ...data, trials: [{ ...item, finished: "true" }] },
  ])
    assert.throws(() => parse(bad));
});
