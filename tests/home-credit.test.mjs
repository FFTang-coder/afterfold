import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
const report = JSON.parse(readFileSync("data/home-credit.json", "utf8"));
const models = report.models;
const total = (values) => values.reduce((s, x) => s + x, 0);
const mean = (key) => total(models[key].folds) / 5;
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-7, a + " vs " + b);
const valid = (x) => Number.isFinite(x) && x >= 0 && x <= 1;

test("每个真实配置共用相同的 246,008 个开发样本和五个验证折", () => {
  assert.equal(report.data.positive, 24825);
  assert.equal(report.seed, 417);
  assert.deepEqual(report.validation, [49202, 49202, 49202, 49201, 49201]);
  assert.equal(total(report.validation), report.dev);
  for (const r of Object.values(models)) {
    assert.ok(r.folds.length === 5 && r.folds.every(valid));
    assert.equal(r.overall.n, report.dev);
    assert.equal(
      r.overall.positive + report.final.candidate.positive,
      report.data.positive,
    );
    assert.equal(r.bins.length, 10);
    assert.equal(total(r.bins.map((v) => v.n)), report.dev);
    assert.equal(total(r.bins.map((v) => v.positive)), r.overall.positive);
    assert.ok(
      r.bins.every((v, i) => !i || r.bins[i - 1].expected >= v.expected),
    );
  }
});

test("误差分组完整覆盖开发集，可重算 Log Loss 与 Brier", () => {
  for (const r of Object.values(models)) {
    for (const [key, groups] of Object.entries(r.slices)) {
      assert.deepEqual(
        groups.map((v) => v.name),
        models.base.slices[key].map((v) => v.name),
      );
      assert.equal(total(groups.map((g) => g.n)), report.dev);
      assert.ok(
        groups.every(
          (x) =>
            x.n >= 100 && x.positive > 0 && x.positive < x.n && valid(x.auc),
        ),
      );
      for (const field of ["loss", "brier", "expected"]) {
        close(
          total(groups.map((g) => g.n * g[field])) / report.dev,
          r.overall[field],
        );
      }
    }
  }
});

test("消融与单参数调优只改变目标因素", () => {
  for (const [from, col] of [
    ["no_ratio", "ratio"],
    ["no_scores", "scores"],
    ["scores", "neighbors"],
  ]) {
    assert.deepEqual(models[from].params, models.full.params);
    assert.deepEqual(
      models[from].groups,
      models.full.groups.filter((x) => x !== col),
    );
  }
  for (const [a, b, p] of [
    ["full", "leaves", "num_leaves"],
    ["full", "rounds", "rounds"],
    ["full", "leaf_min", "min_data_in_leaf"],
    ["rounds", "rate", "learning_rate"],
    ["scores", "clean", "rounds"],
  ]) {
    assert.deepEqual(models[a].groups, models[b].groups);
    assert.deepEqual(
      Object.keys(models[a].params).filter(
        (k) => models[a].params[k] !== models[b].params[k],
      ),
      [p],
    );
  }
  assert.equal(
    models.full.folds.filter((x, i) => x > models.scores.folds[i]).length,
    1,
  );
  assert.equal(Object.keys(models.full.importance)[0], "neighbor_rate");
});

test("独立检验只对照基线和开发集选中的候选，不与榜单混用", () => {
  assert.equal(
    report.selected,
    Object.keys(models).sort((a, b) => mean(b) - mean(a))[0],
  );
  assert.deepEqual(models.blend.groups, ["clean", "xgb"]);
  close(mean("base"), 0.7536511);
  close(mean("blend"), 0.7643791);
  assert.deepEqual(Object.keys(report.final), ["baseline", "candidate"]);
  assert.equal(report.final.baseline.n, 61503);
  assert.equal(report.final.candidate.n, 61503);
  close(report.final.baseline.auc, 0.75219248);
  close(report.final.candidate.auc, 0.7615075);
});
