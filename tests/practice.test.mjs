import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  parseConfig,
  axisValue,
  withParams,
  withFeatures,
  ablations,
  allScores,
  compareScores,
  observation,
  loss,
  secondary,
  pairedRows,
  groupEffects,
  slices,
  summary,
  importPairs,
  exportPairs,
} from "../app/practice-metrics.ts";
const load = (name) =>
  JSON.parse(readFileSync("public/practice/" + name + ".json", "utf8"));
const credit = load("credit"),
  retail = load("retail");
function close(a, b, tolerance = 1e-9) {
  assert.ok(Math.abs(a - b) < tolerance, a + " vs " + b);
}

test("参数矩阵完全覆盖 128 组配置，切换一个维度不影响另一个", () => {
  const seen = new Set();
  for (let code = 0; code < 128; code++) {
    const mask = code & 7,
      params = code >> 3;
    assert.equal(withParams(mask, params), code);
    assert.equal(withFeatures(params * 8, mask), code);
    const values = [0, 1, 2, 3].map((i) => axisValue(credit, code, i));
    seen.add(JSON.stringify([mask, ...values]));
    for (const [i, pair] of ablations(code).entries()) {
      for (const [a, b] of [pair.alone, pair.conditional]) {
        assert.equal(a >> 3, params);
        assert.equal(b >> 3, params);
        assert.equal(a ^ b, 1 << i);
        assert.equal(a & (1 << i), 0);
      }
      assert.equal(pair.alone[0] & 7, 0);
      assert.equal(pair.conditional[1] & 7, 7);
    }
  }
  assert.equal(seen.size, 128);
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => axisValue(credit, 71, i)),
    [7, 60, 0.03, 140],
  );
  for (const x of ["-1", "0xff", "128", "2.7", "", "Infinity", undefined])
    assert.equal(parseConfig(x, 7), 7);
  assert.equal(parseConfig("0", 7), 0);
  assert.equal(parseConfig("127", 0), 127);
});

test("信贷折外损失、等权折均值和逐行差值一致", () => {
  const sc = allScores(credit),
    diff = compareScores(sc[0], sc[7]);
  assert.equal(diff.wins, 5);
  assert.equal(credit.y.length, 1500);
  assert.equal(credit.reserved, 300);
  close(sc[0].avg, 0.5621, 1e-5);
  close(sc[7].avg, 0.54315, 1e-5);
  const rows = pairedRows(credit, 0, 7, "按验证折");
  const folds = slices(rows, "fold");
  assert.deepEqual(
    folds.map((x) => x.count),
    [300, 300, 300, 300, 300],
  );
  folds.forEach((x, i) => close(x.gain, diff.deltas[i]));
  close(summary(rows).gain, diff.gain);
  assert.equal(compareScores(sc[7], sc[0]).wins, 0);
  assert.equal(compareScores(sc[7], sc[7]).sd, 0);
  assert.equal(loss("credit", 1, 1e-12), loss("credit", 1, 0));
  assert.ok(Number.isFinite(loss("credit", 0, 1)));
});

test("向前验证按周隔离，窗口均值和滞后销量只使用前一周及更早数据", () => {
  const n = 32 * 7;
  assert.equal(retail.reserved, n);
  assert.deepEqual(retail.trainSizes, [3136, 3360, 3584, 3808, 4032]);
  assert.equal(retail.y.length, n * 5);
  const { lag7, lag14, week, month, trend } = retail.features;
  retail.ids.forEach((id, i) => {
    assert.equal(id, 3136 + i);
    if (i >= n) assert.equal(lag7[i], retail.y[i - n]);
    if (i >= 2 * n) assert.equal(lag14[i], retail.y[i - 2 * n]);
    const origin = Math.floor(i / n) * n + (i % 32);
    assert.equal(week[i], week[origin]);
    assert.equal(month[i], month[origin]);
    close(week[i] - month[i], trend[i], 2e-5);
    if (i >= n) {
      const prior = Array.from(
        { length: 7 },
        (_, j) => retail.y[origin - n + j * 32],
      );
      close(week[i], prior.reduce((a, b) => a + b) / 7, 1e-5);
    }
  });
});

test("销量练习整体改善而小店退步，单组与完整组合结论不同", () => {
  const sc = allScores(retail),
    diff = compareScores(sc[0], sc[7]);
  const rows = pairedRows(retail, 0, 7, "门店体量");
  const small = slices(rows, "group").find((g) => g.name === "小店");
  assert.equal(diff.wins, 5);
  close(sc[0].avg, 16.08084, 1e-5);
  close(sc[7].avg, 14.35687, 1e-5);
  assert.equal(small.count, 280);
  close(small.gain, -0.15905, 1e-5);
  const subset = rows.filter((row) => row.group === "小店");
  const effects = groupEffects(retail, 7, subset);
  assert.deepEqual(
    effects.map((e) => [e.base, e.next, e.wins, e.folds]),
    [
      [6, 7, 0, 5],
      [5, 7, 4, 5],
      [3, 7, 1, 5],
    ],
  );
  close(effects[0].gain, -0.16958, 1e-5);
  assert.equal(
    groupEffects(
      retail,
      0,
      subset.filter((r) => r.fold === retail.folds[0]),
    )[0].folds,
    1,
  );
  close(
    slices(rows, "group").reduce(
      (sum, g) => sum + (g.gain * g.count) / rows.length,
      0,
    ),
    diff.gain,
  );
  assert.ok(compareScores(sc[0], sc[1]).gain > 0);
  assert.ok(compareScores(sc[6], sc[7]).gain < 0);
  close(summary(rows).gain, diff.gain);
  assert.deepEqual(importPairs(exportPairs(rows), "retail"), rows);
});

test("ROC AUC 并列计半分，单类和零分母显示未定义", () => {
  const rows = [0, 1, 0, 1].map((y, i) =>
    observation("credit", i, String(i), y, 0.5, y, "a", "1"),
  );
  assert.equal(secondary("credit", rows, "base"), 0.5);
  assert.equal(secondary("credit", rows, "next"), 1);
  assert.equal(secondary("credit", rows.slice(0, 1), "next"), null);
  assert.equal(secondary("retail", rows.slice(0, 1), "base"), null);
  assert.equal(secondary("retail", rows, "base"), 1);
  assert.equal(summary(rows).bias, 0);
});

const header = "id,y_true,baseline,candidate";
test("文件兼容 BOM、列换序、逗号、换行、双引号和科学计数", () => {
  const [r] = importPairs(
    '\uFEFFgroup,candidate,id,y_true,baseline,fold\r\n"新,店",.6,"A""1",1,2e-1,"第一\n折"\r\n',
    "credit",
  );
  assert.deepEqual(
    r,
    observation("credit", 0, 'A"1', 1, 0.2, 0.6, "新,店", "第一\n折"),
  );
  const [x] = importPairs(header + "\nx,-4,1,2", "retail");
  assert.equal(x.group, "未分组");
  assert.equal(x.fold, "未标折号");
  assert.equal(x.gain, -1);
});
test("缺列、空值、概率越界、重复行和超限文件被拒绝", () => {
  for (const raw of [
    "",
    header,
    "id,y_true,candidate\nx,1,1",
    header + ",id\nx,1,1,1,x",
    header + "\nx,1,1",
    header + "\nx,1,1,1\nx,0,1,1",
    ...[
      "x,1,,1",
      "x,1,1.1,1",
      "x,2,1,.5",
      "x,0,NaN,1",
      "x,1,1e999,1",
      "x,0,1,0,1",
      ",1,1,1",
      '"x,1,0,1',
      'x",0,1,0',
    ].map((r) => header + "\n" + r),
  ]) {
    assert.throws(() => importPairs(raw, "credit"));
  }
  assert.throws(
    () => importPairs(header + "\nx,0,0,0".repeat(50001), "credit"),
    /50,000/,
  );
});
