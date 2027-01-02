import content from "../data/practice.json";
import {
  axisValue,
  parameters,
  type Snapshot,
  type Task,
} from "./practice-metrics";
import { basePath, type View } from "./catalog";
import { download } from "./journal";

export const scenarios = content;
export const stages = {
  features: "特征工程",
  tuning: "模型调参",
  ablation: "消融实验",
  errors: "误差分析",
};
export type Stage = keyof typeof stages;
export type Scenario = (typeof scenarios)[Task];
export type Selection = { base: number; next: number; step: Stage };
export type Change = (changes: Partial<Selection>) => void;
// The tuning entry compares 40 and 140 rounds with identical full features.
export function startPractice(work: string, step: string): View {
  return step === "tuning"
    ? { work, step, against: "7", config: "71" }
    : { work, step };
}
export function practiceFor(id: string) {
  if (id === "aggregate") return { work: "home-credit-multi", step: "map" };
  if (id === "blend" || id === "stack")
    return { work: "home-credit-models", step: id };
  if (["lgb", "xgb", "tuning"].includes(id))
    return {
      work: "home-credit-models",
      step: "tuning",
      config: id === "xgb" ? "xgb_320" : "lgb_320",
    };
  for (const [work, scenario] of Object.entries(scenarios)) {
    if (scenario.groups.some((g) => g.method === id))
      return { work, step: "features", block: id };
  }
  if (id === "early-stop") return startPractice("credit", "tuning");
  if (["selection", "ablation"].includes(id))
    return { work: "retail", step: "ablation" };
  if (["residual", "drift", "oof"].includes(id))
    return { work: "retail", step: "errors" };
}
export const fmt = (task: Task, value: number) =>
  value.toFixed(task === "credit" ? 5 : 3);
export const signed = (task: Task, value: number) =>
  (value > 0 ? "+" : "") + fmt(task, value);
export const tone = (gain: number) =>
  Math.abs(gain) < 1e-10 ? "" : gain > 0 ? "better" : "worse";
export function describe(data: Snapshot, code: number) {
  const groups = scenarios[data.task].groups
    .filter((_, i) => code & (1 << i))
    .map((g) => g.title);
  return (
    (groups.join("、") || "仅基础字段") +
    " · " +
    parameters
      .map((name, i) => name + "=" + axisValue(data, code, i))
      .join(" / ")
  );
}
export function resumeTrial(
  competition: string,
  key: string,
): View | undefined {
  const task = (Object.keys(scenarios) as Task[]).find(
    (id) => scenarios[id].competition === competition,
  );
  if (!task || !key.startsWith(competition + "/")) return;
  const models = key
    .slice(competition.length + 1)
    .match(
      /^hc7\/(single|tuning|blend|stack|top)\/([1-5])\/([a-z0-9_]+)\/([a-z0-9_]+)$/,
    );
  if (task === "credit" && models)
    return {
      work: "home-credit-models",
      step: models[1],
      block: models[2],
      against: models[3],
      config: models[4],
    };
  const multi = key
    .slice(competition.length + 1)
    .match(
      /^hc6\/(map|aggregate|windows|ablation)\/(bureau|previous|monthly|pay|pos|card)\/([a-z0-9_]+)\/([a-z0-9_]+)$/,
    );
  if (task === "credit" && multi)
    return {
      work: "home-credit-multi",
      step: multi[1],
      block: multi[2],
      against: multi[3],
      config: multi[4],
    };
  const actual = key
    .slice(competition.length + 1)
    .match(/^hc5\/([a-z]+)\/([a-z_]+)\/([a-z_]+)$/);
  if (task === "credit" && actual)
    return {
      work: "home-credit",
      step: actual[1],
      against: actual[2],
      config: actual[3],
    };
  const match = key
    .slice(competition.length + 1)
    .match(/^practice-v4-(\d{1,3})-(\d{1,3})$/);
  if (!match || Number(match[1]) > 127 || Number(match[2]) > 127) return;
  return { work: task, step: "errors", against: match[1], config: match[2] };
}
export async function downloadRun(
  data: Snapshot,
  base: number,
  next: number,
  format: "py" | "ipynb",
) {
  const response = await fetch(basePath + "/practice/tabular.py");
  if (!response.ok) throw Error();
  const template = await response.text();
  if (!template.includes('TASK = "credit"\nBASELINE = 0\nCANDIDATE = 7'))
    throw Error();
  const code = template
    .replace('TASK = "credit"', 'TASK = "' + data.task + '"')
    .replace("BASELINE = 0", "BASELINE = " + base)
    .replace("CANDIDATE = 7", "CANDIDATE = " + next);
  const name = "afterfold-" + data.task + "-" + base + "-vs-" + next;
  if (format === "py") {
    download(name + ".py", code, "text/x-python");
    return;
  }
  const meta = scenarios[data.task];
  const markdown = (id: string, source: string) => ({
    cell_type: "markdown",
    id,
    metadata: {},
    source,
  });
  const python = (id: string, source: string) => ({
    cell_type: "code",
    id,
    metadata: {},
    source,
    execution_count: null,
    outputs: [],
  });
  const [setup, ...sections] = code.split(/^# %% /m);
  const cells = [
    markdown(
      "contract",
      [
        "# " + meta.name + " · 配对实验",
        meta.unit + " " + meta.split,
        meta.measure,
        "**对照** " + describe(data, base),
        "**候选** " + describe(data, next),
        "合成数据。训练环境为 Python 3.13，numpy 2.3.5，pandas 2.3.3，scikit-learn 1.8.0，lightgbm 4.6.0。仅在锁定方案后开启最终检验。",
      ].join("\n\n"),
    ),
    python("setup", setup.trim()),
  ];
  const prompts = [
    "先判断每一列在预测时能否取得。" + meta.groups[2].risk,
    meta.groups
      .map((g, i) => "- 第 " + (i + 1) + " 组 · " + g.title + "。" + g.why)
      .join("\n") +
      "\n\n可用 `variant(CANDIDATE, groups=[2, 3])` 只保留第 2、3 组衍生特征。",
    "比较前先核对验证行没有重复，最终检验集没有进训练或选参。训练和预测使用同一列顺序。",
    "正收益代表损失下降。比较不同分组的收益方向和样本量，再看最差一折。",
    "先预测改动会改善哪一组，再核对结果。保留 oof 表用于后续检查。",
  ];
  sections.forEach((part, i) => {
    const pos = part.indexOf("\n");
    cells.push(
      markdown(
        "lesson-" + i,
        "## " + (i + 1) + " · " + part.slice(0, pos) + "\n\n" + prompts[i],
      ),
      python("step-" + i, part.slice(pos + 1).trim()),
    );
  });
  cells.push(
    markdown(
      "diagnosis",
      "## 6 · 检查错例\n\n" +
        meta.tip +
        " 找出退步最明显的样本，提出一个能够在新验证窗检验的解释。",
    ),
    python(
      "rows",
      "pairs = paired_oof(oof, '" +
        meta.slice +
        "')\n# pairs.to_csv('afterfold-oof.csv', index=False)\noof.nsmallest(12, 'gain')",
    ),
    markdown(
      "followup",
      "## 7 · 一次只改一项\n\n先在同一组特征下比较 40 和 140 轮，再固定参数比较有无第一组特征。取消最后两行的注释即可重训。",
    ),
    python(
      "variants",
      [
        "short = variant(CANDIDATE, num_iterations=40)",
        "long = variant(CANDIDATE, num_iterations=140)",
        "without_first = variant(CANDIDATE, groups=[2, 3])",
        "full = variant(CANDIDATE, groups=[1, 2, 3])",
        "print(params(short), params(long))",
        "# tuning = compare(TASK, short, long)",
        "# ablation = compare(TASK, without_first, full)",
      ].join("\n"),
    ),
  );
  const notebook = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      kernelspec: {
        name: "python3",
        display_name: "Python 3",
        language: "python",
      },
    },
    cells,
  };
  download(
    name + ".ipynb",
    JSON.stringify(notebook, null, 2),
    "application/x-ipynb+json",
  );
}
