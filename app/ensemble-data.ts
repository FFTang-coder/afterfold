import summary from "../data/home-credit-models.json";
import type { View } from "./catalog";
import { mean, spread } from "./practice-metrics";
import { download } from "./journal";

export const data = summary;
// Changes between the learned blends can be smaller than 0.000005.
export const val = (x: number) => x.toFixed(6);
export const signed = (x: number) =>
  (x > 0 ? "+" : "") +
  (x !== 0 && Math.abs(x) < 0.0000005 ? x.toPrecision(2) : val(x));
export const tint = (x: number) => (x === 0 ? "" : x > 0 ? "better" : "worse");
export const work = "home-credit-models";
export const steps = {
  single: "三模型对比",
  tuning: "模型调参",
  blend: "Blending",
  stack: "Stacking",
  top: "TOP 复盘",
};
export type Step = keyof typeof steps;
export const chapters = Object.keys(steps) as Step[];
export const families = ["lgb", "xgb", "cat"] as const;
export type Family = (typeof families)[number];
export const names: Record<string, string> = {
  lgb: "LightGBM",
  xgb: "XGBoost",
  cat: "CatBoost",
};
export const variants = ["80", "160", "320", "capacity", "slow"];
export const methods: Record<string, string> = {
  w_5_5: "LightGBM + XGBoost",
  w_5_0: "LightGBM + CatBoost",
  w_0_5: "XGBoost + CatBoost",
  equal: "三模型等权",
  weighted: "折内选权",
  logistic: "逻辑回归",
  income: "逻辑回归 + 收入",
  trees: "浅层 ExtraTrees",
  trees_income: "ExtraTrees + 收入",
  mixed: "三路再平均",
};
export const stacks = ["logistic", "income", "trees", "trees_income", "mixed"];
export const blends = ["w_5_5", "w_5_0", "w_0_5", "equal", "weighted"];
export const singles = families.map((f) => f + "_320");
type Run = {
  family: string;
  folds: number[];
  overall: {
    n: number;
    positive: number;
    auc: number;
    loss: number;
    brier: number;
    expected: number;
  };
  weights?: number[];
  train?: number[];
  params?: Record<string, number>;
};
export const runs: Record<string, Run> = data.models;
export const ids = Object.keys(runs);
export const avg = (id: string) => mean(runs[id].folds);
export const best = singles.reduce((a, b) => (avg(a) > avg(b) ? a : b));
export const bestTuned = ids
  .filter((k) => runs[k].params)
  .reduce((a, b) => (avg(a) > avg(b) ? a : b));
export function spec(id: string) {
  const p = runs[id].params;
  if (!p) return "";
  return [
    p.rounds + " 轮",
    p.num_leaves ? p.num_leaves + " 叶" : "深度 " + (p.max_depth ?? p.depth),
    "η " + p.learning_rate,
  ].join(" · ");
}
export function title(id: string) {
  if (Object.hasOwn(methods, id)) return methods[id];
  const r = runs[id];
  if (r.weights)
    return "配比 " + r.weights.map((x) => Math.round(x * 10)).join("∶");
  const p = r.params!;
  const label = id.endsWith("slow")
    ? "η 0.03"
    : id.endsWith("capacity")
      ? p.num_leaves
        ? p.num_leaves + " 叶"
        : "深度 " + (p.max_depth ?? p.depth)
      : p.rounds + " 轮";
  return names[r.family] + " · " + label;
}
export type Pair = [string, string];
export function compare([a, b]: Pair) {
  const diffs = runs[b].folds.map((x, i) => x - runs[a].folds[i]);
  return {
    diffs,
    gain: mean(diffs),
    wins: diffs.filter((x) => x > 0).length,
    sd: spread(diffs),
    loss: runs[b].overall.loss - runs[a].overall.loss,
  };
}
export function reference(id: string, step?: Step) {
  const r = runs[id];
  if (r.params) {
    if (step === "single") return id === "lgb_320" ? "lgb_160" : "lgb_320";
    const v = id.split("_")[1];
    if (v === "80") return id === "lgb_80" ? "lgb_160" : "lgb_80";
    return r.family + "_" + (v === "160" ? "80" : v === "320" ? "160" : "320");
  }
  if (id === "income") return "logistic";
  if (id === "trees_income") return "trees";
  if (id === "equal") return best;
  if (blends.includes(id) && r.weights) {
    const pair = singles.filter((_, i) => r.weights![i] > 0);
    return avg(pair[0]) > avg(pair[1]) ? pair[0] : pair[1];
  }
  return "equal";
}
const defaults: Record<Step, string> = {
  single: "xgb_320",
  tuning: "lgb_320",
  blend: "equal",
  stack: "logistic",
  top: "mixed",
};
export function accepts(step: Step, key?: string): key is string {
  if (!key || !Object.hasOwn(runs, key)) return false;
  if (step === "single") return singles.includes(key);
  if (step === "tuning") return !!runs[key].params;
  if (step === "blend") return !!runs[key].weights || key === "weighted";
  if (step === "stack") return stacks.includes(key);
  return true;
}
export function selection(view: View) {
  const step =
    view.step && Object.hasOwn(steps, view.step)
      ? (view.step as Step)
      : "single";
  const b = accepts(step, view.config) ? view.config : defaults[step];
  const a =
    view.against && Object.hasOwn(runs, view.against)
      ? view.against
      : reference(b, step);
  const fold =
    view.block && /^[1-5]$/.test(view.block) ? Number(view.block) : 1;
  return { step, pair: [a, b] as Pair, fold };
}
export type Panel = {
  pair: Pair;
  fold: number;
  choose: (candidate: string, base?: string) => void;
  setFold: (f: number) => void;
};
export function exportRuns() {
  const rows = [
    [
      "配置",
      "名称",
      "单模参数",
      "固定权重 L / X / C",
      "对照配置",
      "折均 AUC",
      "对照折均 AUC",
      "AUC 变化",
      "改善折数",
      "训练折均 AUC",
      "OOF AUC",
      "OOF Log Loss",
      "OOF Brier",
      "折 1",
      "折 2",
      "折 3",
      "折 4",
      "折 5",
      "折内选权 L / X / C（按外折）",
    ],
    ...ids.map((k) => {
      const r = runs[k],
        a = reference(k),
        d = compare([a, k]);
      return [
        k,
        title(k),
        r.params ? JSON.stringify(r.params) : "",
        r.weights?.join(" / ") ?? "",
        a,
        avg(k),
        avg(a),
        d.gain,
        d.wins,
        r.train ? mean(r.train) : "",
        r.overall.auc,
        r.overall.loss,
        r.overall.brier,
        ...r.folds,
        k === "weighted"
          ? data.meta.map((x) => x.weights.join(" / ")).join(" | ")
          : "",
      ];
    }),
  ];
  download(
    "afterfold-home-credit-models.csv",
    "\uFEFF" +
      rows
        .map((row) =>
          row.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(","),
        )
        .join("\r\n"),
    "text/csv",
  );
}
export function describe(pair: Pair) {
  const [a, b] = pair,
    d = compare(pair);
  return (
    title(a) +
    " → " +
    title(b) +
    "，五折平均 AUC 从 " +
    val(avg(a)) +
    " 到 " +
    val(avg(b)) +
    "（" +
    signed(d.gain) +
    "），" +
    d.wins +
    "/5 折改善。"
  );
}
