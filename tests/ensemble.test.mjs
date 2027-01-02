import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { combine } from "../app/ensemble-math.ts";

const load = (key) => JSON.parse(readFileSync("data/" + key + ".json", "utf8"));
const multi = load("home-credit-multi");
const study = load("home-credit-models");
const { models, meta, validation } = study;
const families = ["lgb", "xgb", "cat"];
const keys = Object.keys(models);
const sum = (values) => values.reduce((s, x) => s + x, 0);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-11, a + " vs " + b);
const validScore = (x) => Number.isFinite(x) && x > 0 && x < 1;

test("手算例子使用选中折的真实参数，逻辑回归先求 logit 再还原概率", () => {
  const probabilities = [0.08, 0.14, 0.05];
  const example = combine(probabilities, meta[0].weights, meta[0].logistic);
  close(example.equal, 0.09);
  close(example.weighted, 0.104);
  close(example.z, -2.2839974794289235);
  close(example.logistic, 0.09245698296127457);
  for (const row of meta) {
    const same = combine([0.5, 0.5, 0.5], row.weights, row.logistic);
    close(same.equal, 0.5);
    close(same.weighted, 0.5);
    close(same.z, row.logistic.intercept);
    assert.ok(
      combine([0, 1, 0.5], row.weights, row.logistic).logits.every(
        Number.isFinite,
      ),
    );
  }
});

test("融合沿用多表的 186 列与相同开发集，公开数据只有汇总", () => {
  assert.deepEqual(Object.keys(study).sort(), [
    "dev",
    "features",
    "meta",
    "models",
    "pairs",
    "seed",
    "source",
    "validation",
    "version",
    "versions",
  ]);
  for (const name of ["seed", "dev", "validation"])
    assert.deepEqual(study[name], multi[name]);
  assert.equal(study.features, 186);
  assert.equal(study.source, "years123");
  assert.equal(sum(validation), study.dev);
  for (const attr of ["folds", "overall", "train"])
    assert.deepEqual(models.lgb_160[attr], multi.models.years123[attr]);
  assert.equal(keys.length, 88);
  for (const [key, m] of Object.entries(models)) {
    const fields = [
      "family",
      "folds",
      "overall",
      ...(m.params ? ["train", "params"] : m.weights ? ["weights"] : []),
    ];
    assert.deepEqual(Object.keys(m).sort(), fields.sort(), key);
    assert.deepEqual(Object.keys(m.overall).sort(), [
      "auc",
      "brier",
      "expected",
      "loss",
      "n",
      "positive",
    ]);
    assert.equal(m.folds.length, 5);
    assert.equal(m.overall.n, study.dev);
    assert.equal(m.overall.positive, multi.models.years123.overall.positive);
    assert.ok(
      [
        ...m.folds,
        m.overall.loss,
        m.overall.auc,
        m.overall.brier,
        m.overall.expected,
      ].every(validScore),
      key,
    );
  }
  const check = (x) => {
    if (Array.isArray(x)) assert.ok(x.length <= 5);
    if (x && typeof x === "object") Object.values(x).forEach(check);
  };
  check(study);
});

test("三个模型各五个配置，每组调参只改变一个参数", () => {
  for (const [i, f] of families.entries()) {
    const ids = keys.filter((k) => models[k].family === f);
    assert.equal(ids.length, 5);
    const p = models[f + "_320"].params;
    assert.equal(p.learning_rate, 0.06);
    const name = ["num_leaves", "max_depth", "depth"][i];
    assert.equal(p[name], [15, 5, 6][i]);
    for (const k of ids) {
      assert.equal(models[k].train.length, 5);
      assert.ok(models[k].train.every(validScore));
    }
    for (const rounds of [80, 160, 320]) {
      assert.deepEqual(models[f + "_" + rounds].params, { ...p, rounds });
    }
    assert.deepEqual(models[f + "_capacity"].params, {
      ...p,
      [name]: [31, 7, 8][i],
    });
    assert.deepEqual(models[f + "_slow"].params, { ...p, learning_rate: 0.03 });
  }
  assert.equal(study.pairs.length, 3);
  for (const { a, b, correlation, difference } of study.pairs) {
    assert.ok(families.includes(a) && families.includes(b) && a !== b);
    assert.ok(correlation >= -1 && correlation <= 1 && validScore(difference));
  }
});

test("权重网格覆盖 66 种配比与等权，三角顶点精确复原标准 320 轮", () => {
  const fixed = keys.filter((k) => models[k].weights);
  assert.equal(fixed.length, 67);
  for (let a = 0; a <= 10; a++)
    for (let b = 0; b <= 10 - a; b++) {
      assert.deepEqual(models["w_" + a + "_" + b].weights, [
        a / 10,
        b / 10,
        (10 - a - b) / 10,
      ]);
    }
  assert.deepEqual(models.equal.weights, [1 / 3, 1 / 3, 1 / 3]);
  const basis = families.map((f) => models[f + "_320"]);
  for (const [i, k] of ["w_10_0", "w_0_10", "w_0_0"].entries()) {
    assert.deepEqual(models[k].folds, basis[i].folds);
    close(models[k].overall.loss, basis[i].overall.loss);
  }
  for (const k of fixed) {
    const m = models[k];
    close(
      m.overall.expected,
      sum(basis.map((b, i) => m.weights[i] * b.overall.expected)),
    );
  }
});

test("每折选权都能按当折的固定配比重建，二层只拟合外折以外的行", () => {
  assert.equal(meta.length, 5);
  for (const [i, row] of meta.entries()) {
    assert.equal(row.n, study.dev - validation[i]);
    assert.deepEqual(row.weights, models[row.choice].weights);
    assert.ok(validScore(row.innerAuc));
    close(models.weighted.folds[i], models[row.choice].folds[i]);
    for (const [key, count] of [
      ["logistic", 3],
      ["income", 4],
    ]) {
      assert.equal(row[key].coefficients.length, count);
      assert.ok(
        [...row[key].coefficients, row[key].intercept].every(Number.isFinite),
      );
    }
  }
  const trio = ["weighted", "logistic", "trees_income"];
  close(
    models.mixed.overall.expected,
    sum(trio.map((k) => models[k].overall.expected)) / 3,
  );
  assert.deepEqual(keys.filter((k) => models[k].family === "stack").sort(), [
    "income",
    "logistic",
    "mixed",
    "trees",
    "trees_income",
  ]);
});
