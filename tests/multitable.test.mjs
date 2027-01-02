import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contains, intervals } from "../app/time-windows.ts";

const json = (path) => JSON.parse(readFileSync(path, "utf8"));
const base = json("data/home-credit.json"),
  data = json("data/home-credit-multi.json");
const { models, audit } = data;
const tables = ["bureau", "previous", "monthly", "pay", "pos", "card"];
const sum = (xs) => xs.reduce((s, x) => s + x, 0);
const auc = (k) => sum(models[k].folds) / 5;
const close = (a, b, tolerance = 1e-8) =>
  assert.ok(Math.abs(a - b) < tolerance, a + " vs " + b);

test("多表的 33 个方案从同一套主表与开发折出发，不重新评估原留出集", () => {
  for (const key of ["seed", "dev", "holdout", "validation", "lightgbm"])
    assert.deepEqual(data[key], base[key]);
  assert.deepEqual(
    Object.keys(data).sort(),
    [
      "version",
      "dev",
      "holdout",
      "seed",
      "validation",
      "lightgbm",
      "duckdb",
      "audit",
      "sql",
      "models",
    ].sort(),
  );
  assert.equal(Object.keys(models).length, 33);
  assert.deepEqual(models.scores.folds, base.models.scores.folds);
  assert.deepEqual(models.scores.overall, base.models.scores.overall);
  const unique = new Set();
  for (const m of Object.values(models)) {
    assert.equal(m.overall.n, base.dev);
    assert.deepEqual(m.params, base.models.scores.params);
    assert.equal(m.folds.length, 5);
    assert.equal(m.train.length, 5);
    assert.ok(
      [...m.train, ...m.folds, m.overall.auc, m.overall.loss].every(
        (v) => v > 0 && v < 1,
      ),
    );
    assert.deepEqual(m.groups.slice(0, 2), ["ratio", "scores"]);
    assert.equal(m.features, 30 + 6 * m.groups.length);
    assert.equal(new Set(m.groups).size, m.groups.length);
    unique.add([...m.groups].sort().join("/"));
  }
  assert.equal(unique.size, 33);
});

test("来源、父键、时间和覆盖组的人数可以逐项对账", () => {
  assert.deepEqual(Object.keys(audit), tables);
  assert.equal(sum(tables.map((t) => audit[t].raw)), 58133638);
  for (const t of tables) {
    const r = audit[t];
    assert.ok(
      r.raw >= r.scoped &&
        r.scoped >= r.linked &&
        r.linked >= r.kept &&
        r.kept >= r.contracts &&
        r.contracts >= r.covered,
    );
    assert.equal(r.windows[t], r.covered);
    assert.ok(
      r.windows[t + "_y1"] <= r.windows[t + "_y2"] &&
        r.windows[t + "_y2"] <= r.windows[t + "_y3"] &&
        r.windows[t + "_y3"] <= r.covered,
    );
    for (let y = 2; y <= 3; y++) {
      const recent = r.windows[t + "_y" + (y - 1)],
        older = r.windows[t + "_b" + y],
        both = r.windows[t + "_y" + y];
      assert.ok(older <= both && both <= older + recent);
    }
    if (r.direct)
      assert.ok(
        r.direct >= r.kept &&
          r.direct <= r.scoped &&
          r.windows[t + "_direct"] >= r.covered,
      );
    for (const m of Object.values(models)) {
      const [has, none] = m.slices[t];
      assert.equal(has.n, r.covered);
      assert.equal(has.n + none.n, base.dev);
      assert.equal(has.positive + none.positive, m.overall.positive);
      assert.ok(has.n >= 100 && none.n >= 100);
      close((has.loss * has.n + none.loss * none.n) / base.dev, m.overall.loss);
    }
  }
  assert.equal(audit.pay.periods, 8036557);
  assert.ok(audit.pay.periods < audit.pay.kept);
});

test("单加和移除都只改变同一组六列，逐表加入顺序一致", () => {
  assert.deepEqual(models.all.groups, ["ratio", "scores", ...tables]);
  for (const t of tables) {
    assert.deepEqual(models["only_" + t].groups, ["ratio", "scores", t]);
    assert.deepEqual(
      models["drop_" + t].groups,
      models.all.groups.filter((v) => v !== t),
    );
    assert.equal(models.all.features - models["drop_" + t].features, 6);
  }
  for (const n of [2, 3, 4])
    assert.deepEqual(
      models["stage" + n].groups,
      models.all.groups.slice(0, n + 2),
    );
  assert.equal(models.direct.features, models.all.features);
  assert.deepEqual(models.direct.groups.slice(-3), [
    "pay_direct",
    "pos_direct",
    "card_direct",
  ]);
  close(auc("scores"), 0.7608316911);
  assert.ok(auc("all") > auc("scores"));
  assert.ok(auc("only_monthly") > auc("scores"));
  assert.ok(Math.abs(auc("all") - auc("drop_monthly")) < 0.0005);
});
test("短窗、最近 N 笔、累计和分年配置的列数与覆盖一致", () => {
  const expected = [
    ["pay60", "pay_d60"],
    ["pay90", "pay_d90"],
    ["pay180", "pay_d180"],
    ["pay365", "pay_y1"],
    ["last3", "previous_n3"],
    ["last5", "previous_n5"],
  ];
  for (const [key, column] of expected)
    assert.deepEqual(models[key].groups, [...models.all.groups, column]);
  for (const suffix of ["12", "123"]) {
    for (const prefix of ["years", "bands"]) {
      const columns = Array.from(suffix).flatMap((n) =>
        tables.map(
          (t) => t + "_" + (n === "1" || prefix === "years" ? "y" : "b") + n,
        ),
      );
      assert.deepEqual(models[prefix + suffix].groups, [
        ...models.all.groups,
        ...columns,
      ]);
    }
  }
  assert.equal(models.bands123.features, 186);
  assert.equal(models.years123.features, 186);
  assert.deepEqual(
    models.years123.groups.filter((g) => !models.bands123.groups.includes(g))
      .length,
    12,
  );
});
test("同一条记录在分年窗口至多出现一次，申请当期不进入任何窗口", () => {
  for (const isMonth of [true, false]) {
    const unit = isMonth ? 12 : 365;
    const split = intervals(isMonth, true),
      nested = intervals(isMonth, false);
    for (let age = -1; age <= unit * 3 + 2; age++) {
      assert.equal(
        split.filter((x) => contains(age, x)).length,
        +(age > 0 && age <= 3 * unit),
      );
      assert.equal(
        nested.filter((x) => contains(age, x)).length,
        age > 0 ? Math.max(0, 4 - Math.ceil(age / unit)) : 0,
      );
    }
    assert.ok(
      contains(unit, split[0]) &&
        !contains(unit, split[1]) &&
        contains(unit + 1, split[1]),
    );
  }
});

test("实际运行的 SQL 不含 ID 之外的连接捷径或标签", () => {
  for (const t of tables) {
    assert.match(data.sql[t], /GROUP BY SK_ID_CURR/);
    assert.doesNotMatch(data.sql[t], /TARGET|read_csv|\.parquet/i);
  }
  assert.match(data.sql.pay, /round\(avg\(lag_days\), 9\)/);
});
