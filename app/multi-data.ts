import result from "../data/home-credit-multi.json";
import { mean, spread } from "./practice-metrics";
import type { View } from "./catalog";

export const data = result;
export const work = "home-credit-multi";
export const tables = [
  "bureau",
  "previous",
  "monthly",
  "pay",
  "pos",
  "card",
] as const;
export type Table = (typeof tables)[number];
export type Model = keyof typeof result.models;
export type Pair = [Model, Model];
export const steps = {
  map: "关联地图",
  aggregate: "分层聚合",
  windows: "时间窗口",
  ablation: "消融实验",
};
export type Step = keyof typeof steps;
export const chapters = Object.keys(steps) as Step[];
export const meta = {
  bureau: {
    label: "外部征信",
    file: "bureau",
    unit: "一笔外部授信",
    key: "SK_ID_BUREAU",
    time: "授信日和最后更新日均早于申请日。窗口按授信日 DAYS_CREDIT 回看。",
    scope: "由当前申请编号找到外部征信。征信编号一笔一号，同时给月报提供归属。",
    formula:
      "授信笔数、最近授信距今天数、活跃占比、最长逾期天数、平均负债和负债总额 / 授信总额。",
    tip: "负债余额可能缺失或为负。分母不为正时保留缺失，不能把未知余额当成零。",
  },
  previous: {
    label: "历史申请",
    file: "previous_application",
    unit: "一次过去的申请",
    key: "SK_ID_PREV",
    time: "只保留 DAYS_DECISION < 0 的历史决定。最近 N 笔按决定日降序，同日用历史编号固定次序。",
    scope:
      "同一当前申请可能有多次历史申请。历史申请编号是分期、POS 和信用卡的归属依据。",
    formula:
      "申请笔数、最近决定距今天数、拒绝率、批准率、平均授信申请比和平均计划期数。",
    tip: "拒绝率分母包括取消等状态。批准率与拒绝率之和可能小于 1。最近三笔可能跨越多年。",
  },
  monthly: {
    label: "征信月报",
    file: "bureau_balance",
    unit: "一笔外部授信的一个月",
    key: "SK_ID_BUREAU",
    time: "父征信先过授信与更新时点检查。只取 MONTHS_BALANCE < 0 的完整历史月。",
    scope: "月报没有当前申请编号。先按征信编号找回归属，再按授信汇总每月状态。",
    formula:
      "授信笔数、月报条数、最近报告距今月数、合同平均逾期比例、最差数字状态和未知状态占比。",
    tip: "状态 1–5 视作逾期，0 视作正常。C 和 X 不进入逾期率分母。没有数字状态的合约不参加该均值。",
  },
  pay: {
    label: "分期还款",
    file: "installments_payments",
    unit: "一笔还款明细",
    key: "SK_ID_PREV",
    time: "应还日和实际入账日都须早于申请日。窗口按应还日 DAYS_INSTALMENT 划分，缺少入账日的记录剔除。",
    scope:
      "按当前申请和历史申请双键关联。同一合同的同一版本、期号和应还日合为一期，再算每份合同的逾期率。",
    formula:
      "合同数、还款期数、最近应还距今天数、合同平均逾期率、最大逾期天数和合同平均入账日差。",
    tip: "分笔付款取最后一次可见入账。日差为正才计逾期。这是已观察付款的统计，无法据此判断每期是否足额结清。",
  },
  pos: {
    label: "POS 贷款",
    file: "POS_CASH_balance",
    unit: "一笔消费或现金贷款的一个月",
    key: "SK_ID_PREV",
    time: "历史决定在申请日前。MONTHS_BALANCE 从 −1 向前取，近一年取 −12 到 −1。",
    scope:
      "按当前申请和历史申请双键核对，先在同一份贷款内汇总各月，再给每份贷款相同权重。",
    formula:
      "合同数、月记录数、最近记录距今月数、合同平均逾期比例、最长逾期天数和合同平均剩余期数。",
    tip: "SK_DPD > 0 表示该月发生逾期。观察月数多的合同若直接按月平均，会在结果中占更大权重。",
  },
  card: {
    label: "信用卡",
    file: "credit_card_balance",
    unit: "一份信用卡合约的一个月",
    key: "SK_ID_PREV",
    time: "核对历史决定日，只汇总申请月之前的月结单。额度须大于零才计算使用率。",
    scope:
      "按当前申请和历史申请双键关联，先对每份合约的账单做月均，再对当前申请做合同均值。",
    formula:
      "合同数、月记录数、最近记录距今月数、合同平均逾期比例、最长逾期天数和合同平均额度使用率。",
    tip: "使用率取余额 / 实际额度。还款溢缴、超限等情况可能让结果超出 0–1。这里保留原值，未作硬截断。",
  },
};

export const cumulative: Model[] = [
  "scores",
  "only_bureau",
  "stage2",
  "stage3",
  "stage4",
  "drop_card",
  "all",
];
export const windows: Model[] = [
  "pay60",
  "pay90",
  "pay180",
  "pay365",
  "last3",
  "last5",
  "year1",
  "year2",
  "year3",
  "years12",
  "years123",
  "band2",
  "band3",
  "bands12",
  "bands123",
];
export const only = (t: Table): Model => ("only_" + t) as Model;
export const drop = (t: Table): Model => ("drop_" + t) as Model;
const otherNames: Partial<Record<Model, string>> = {
  scores: "主表 · 42 列",
  all: "六表全历史",
  direct: "补回可归属明细",
  stage2: "征信＋历史申请",
  stage3: "前三表",
  stage4: "前四表",
  pay60: "分期 · 60 天",
  pay90: "分期 · 90 天",
  pay180: "分期 · 180 天",
  pay365: "分期 · 365 天",
  last3: "申请 · 最近 3 笔",
  last5: "申请 · 最近 5 笔",
  year1: "六表 · 近 1 年",
  year2: "六表 · 近 2 年",
  year3: "六表 · 近 3 年",
  years12: "累计 · 两层",
  years123: "累计 · 三层",
  band2: "六表 · 第 2 年",
  band3: "六表 · 第 3 年",
  bands12: "分年 · 两段",
  bands123: "分年 · 三段",
};
export function title(m: Model) {
  for (const t of tables) {
    if (m === only(t)) return "主表＋" + meta[t].label;
    if (m === drop(t)) return "移除" + meta[t].label;
  }
  return otherNames[m] || m;
}
export const models = Object.keys(data.models) as Model[];
export const avg = (m: Model) => mean(data.models[m].folds);
export function compare([a, b]: Pair) {
  const diffs = data.models[b].folds.map((v, i) => v - data.models[a].folds[i]);
  return {
    diffs,
    gain: mean(diffs),
    sd: spread(diffs),
    wins: diffs.filter((x) => x > 0).length,
  };
}
export const reference = (k: Model): Model =>
  k === "scores" || k === "all" || k.startsWith("only_")
    ? "scores"
    : k.startsWith("stage")
      ? cumulative[cumulative.indexOf(k) - 1]
      : "all";
export function selection(view: View): {
  step: Step;
  table: Table;
  pair: Pair;
} {
  const step =
    view.step && Object.hasOwn(steps, view.step) ? (view.step as Step) : "map";
  const t = tables.find((x) => x === view.block);
  const candidate = models.find((k) => k === view.config);
  const base = models.find((k) => k === view.against);
  if (step === "aggregate") {
    const i = Math.max(1, cumulative.indexOf(candidate || "scores"));
    return candidate === "direct"
      ? { step, table: t || "card", pair: ["all", "direct"] }
      : {
          step,
          table: tables[i - 1],
          pair: [cumulative[i - 1], cumulative[i]],
        };
  }
  if (step === "windows") {
    const k = candidate && windows.includes(candidate) ? candidate : "pay90";
    return {
      step,
      table: k.startsWith("pay")
        ? "pay"
        : k.startsWith("last")
          ? "previous"
          : t || "bureau",
      pair: [
        (k === "years12" && base === "year1") ||
        (k === "years123" && base === "years12") ||
        (k === "bands12" && (base === "year1" || base === "years12")) ||
        (k === "bands123" && (base === "bands12" || base === "years123"))
          ? base
          : "all",
        k,
      ],
    };
  }
  if (step === "ablation") {
    const table = t || "monthly";
    return {
      step,
      table,
      pair: base && candidate ? [base, candidate] : [drop(table), "all"],
    };
  }
  return { step, table: t || "pay", pair: ["scores", "all"] };
}
