import snapshot from "../data/home-credit.json";
import { mean, spread } from "./practice-metrics";

export const course = snapshot;
export * from "./credit-shared";
export type Model = keyof typeof snapshot.models;
export type Run = (typeof snapshot.models)[Model];
export type Pair = [Model, Model];
export const models = snapshot.models;
export const best = snapshot.selected as Model;
export const names: Record<Model, string> = {
  base: "LightGBM 基线",
  ratio: "加入金额比率",
  scores: "加入评分组合",
  full: "加入 500 近邻",
  leaves: "31 叶",
  leaf_min: "叶节点最少 400 行",
  rounds: "320 轮",
  rate: "学习率 0.03 · 320 轮",
  no_ratio: "去掉金额组",
  no_scores: "去掉评分组合",
  clean: "320 轮 · 无近邻",
  xgb_base: "XGBoost 基线",
  xgb: "XGBoost · 42 列",
  blend: "两模型等权融合",
};
export const ids = Object.keys(names) as Model[];
export const chapters = {
  baseline: "基线",
  features: "特征工程",
  tuning: "模型调参",
  ablation: "消融实验",
  errors: "误差分析",
  top: "TOP 方案",
};
export type Chapter = keyof typeof chapters;
export const keys = Object.keys(chapters) as Chapter[];
export const starts: Record<Chapter, Pair> = {
  baseline: ["base", best],
  features: ["base", "ratio"],
  tuning: ["full", "rounds"],
  ablation: ["scores", "full"],
  errors: ["scores", "full"],
  top: ["xgb", "blend"],
};
export const runMean = (id: Model) => mean(models[id].folds);
export function contrast([a, b]: Pair) {
  const diffs = models[b].folds.map((value, i) => value - models[a].folds[i]);
  return {
    diffs,
    gain: mean(diffs),
    sd: spread(diffs),
    wins: diffs.filter((v) => v > 0).length,
  };
}
export function params(id: Model) {
  if (id === "blend")
    return "LightGBM 320 轮（无近邻）与 XGBoost 42 列的正例概率各占 50%。";
  const args = models[id].params;
  return (
    ("num_leaves" in args
      ? "LightGBM · " +
        args.num_leaves +
        " 叶 · 最少 " +
        args.min_data_in_leaf +
        " 行"
      : "XGBoost · 深度 " +
        args.max_depth +
        " · min_child_weight " +
        args.min_child_weight) +
    " · 学习率 " +
    args.learning_rate +
    " · " +
    args.rounds +
    " 轮"
  );
}
export const blocks = [
  {
    pair: ["base", "ratio"],
    title: "把绝对金额变成相对负担",
    short: "金额关系",
    why: "两笔同额贷款，年金不同，可能对应不同的还款安排。把金额关系直接交给树，减少用多次切分逼近比率的需要。",
    formula:
      "credit_annuity = AMT_CREDIT / AMT_ANNUITY\ncredit_goods = AMT_CREDIT / AMT_GOODS_PRICE\ncredit_income = AMT_CREDIT / AMT_INCOME_TOTAL",
    what: "另加年金 / 收入、人均收入和贷款额减商品价，共 6 列。非正分母转缺失。贷款 / 年金只能作为期限代理，利息和费用也会改变这个比值。",
    check:
      "保留原始金额再增添比率，才能检验它们是否在原始规模之外提供额外信息。",
  },
  {
    pair: ["ratio", "scores"],
    title: "区分评分水平和证据量",
    short: "外部评分",
    why: "一个人只有一项评分，另一个人有三项。即使均值相同，信息覆盖也不同。三项原值从基线就已存在。",
    formula:
      "ext_n    = count(EXT_SOURCE_1, 2, 3)\next_mean = mean(已知评分)\next_2x3  = EXT_SOURCE_2 × EXT_SOURCE_3",
    what: "新增有效个数、均值、最小值、最大值、总体标准差和两项乘积。全缺失时计数为 0，其余保留缺失。这是本站提出的对照。",
    check:
      "把 Log Loss 与 AUC 一起看。平均概率更接近真实发生率时，排序未必同步改善。",
  },
  {
    pair: ["scores", "full"],
    title: "用相似申请估计风险",
    short: "500 近邻",
    why: "冠军团队的 Phil 在复盘中把近邻标签均值列为重要特征。四维坐标使用三项外部评分和贷款 / 年金。本站自行选择填补、缩放和交叉拟合方式。",
    formula:
      "X = [EXT_SOURCE_1, 2, 3, credit_annuity]\nN = nearest(X_query, X_bank, k=500)\nneighbor_rate = mean(TARGET_bank[N])",
    what: "每个外层训练折再分三份。轮流用另外两份建库，查回训练行。验证行只查整个外层训练折。中位数填补和标准差缩放也只用该次建库行。",
    check:
      "观察它的训练增益排名，再比较移除它的折外结果。树频繁使用一列，不能证明这列能改善泛化。",
  },
] satisfies {
  pair: Pair;
  title: string;
  short: string;
  why: string;
  formula: string;
  what: string;
  check: string;
}[];
export const tuning = [
  {
    pair: ["full", "leaves"],
    label: "叶子数 15 → 31",
    target: "切分更细后，训练 AUC 和验证 AUC 是否一起上升？",
  },
  {
    pair: ["full", "leaf_min"],
    label: "叶节点最少行数 100 → 400",
    target: "限制小群体上的切分，观察收益方向在五折中是否一致。",
  },
  {
    pair: ["full", "rounds"],
    label: "迭代轮数 160 → 320",
    target: "学习率固定在 0.06，观察更多轮是否仍能改善排序。",
  },
  {
    pair: ["rounds", "rate"],
    label: "学习率 0.06 → 0.03",
    target: "两侧都训练 320 轮。相同训练预算下，较小步长也可能欠拟合。",
  },
  {
    pair: ["scores", "clean"],
    label: "去掉近邻后，再加 160 轮",
    target:
      "两侧都用 42 列。与 43 列的轮数实验对读，检查调参结论是否依赖近邻特征。",
  },
] satisfies { pair: Pair; label: string; target: string }[];
export const removals = [
  {
    pair: ["no_ratio", "full"],
    short: "金额关系",
    note: "移除 6 列金额特征，近邻仍用贷款 / 年金定义距离，因此只能解释这些输入列的贡献。",
  },
  {
    pair: ["no_scores", "full"],
    short: "外部评分组合",
    note: "移除 6 列评分组合，保留 3 项原始评分和近邻。要检验整个外部数据源，还需同时移除依赖列。",
  },
  {
    pair: ["scores", "full"],
    short: "500 近邻",
    note: "只移除近邻标签均值。对照另一档 320 轮，检查退步是否来自训练轮数不足。",
  },
  {
    pair: ["clean", "rounds"],
    short: "500 近邻 · 320 轮",
    note: "两边都训练 320 轮，其他输入、参数和切分一致。检查不同迭代预算下近邻增益的方向。",
  },
] satisfies { pair: Pair; short: string; note: string }[];
