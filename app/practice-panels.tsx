import { useRef, useState } from "react";
import { ArrowRight, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { type Visit } from "./catalog";
import {
  type Snapshot,
  type Score,
  type Task,
  parameters,
  axisValue,
  compareScores,
  ablations,
  withParams,
  withFeatures,
} from "./practice-metrics";
import { scenarios, fmt, signed, tone, type Change } from "./practice-shared";
import { MethodTags } from "./lookup";

export type Panels = {
  data: Snapshot;
  scores: Score[];
  base: number;
  next: number;
  change: Change;
  visit: Visit;
};

export function Values({
  data,
  index,
  columns,
}: {
  data: Snapshot;
  index: number;
  columns: string[];
}) {
  const names: Record<string, string> = scenarios[data.task].fields;
  return (
    <dl className="raw-values">
      {columns.map((name) => {
        const value = data.features[name][index];
        return (
          <div key={name}>
            <dt>
              {names[name]} <small>{name}</small>
            </dt>
            <dd>
              {value == null
                ? "缺失"
                : Number(value.toFixed(4)).toLocaleString("en-US", {
                    maximumFractionDigits: 4,
                  })}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
function WorkedExample({
  data,
  index,
  method,
}: {
  data: Snapshot;
  index: number;
  method: string;
}) {
  const n = (key: string) =>
    data.features[key][index]?.toLocaleString("zh-CN", {
      maximumFractionDigits: 4,
    }) ?? "缺失";
  const day = 29 + Math.floor(data.ids[index] / 32);
  const start = day - (data.features.weekday?.[index] ?? 1) + 1;
  const examples: Record<string, () => string> = {
    ratio: () =>
      "月供 " +
      n("payment") +
      " ÷ 月收入 " +
      n("income") +
      " ≈ " +
      n("burden") +
      "。贷款按年收入折算为 " +
      n("debt_income") +
      " 倍。",
    aggregate: () =>
      data.features.records[index] === 0
        ? "申请时还没有可用的还款记录。笔数为 0，逾期天数保留缺失。"
        : "已知还款记录 " +
          n("records") +
          " 笔。最长逾期 " +
          n("max_late") +
          " 天，平均 " +
          n("mean_late") +
          " 天。",
    trend: () =>
      data.features.recent_n[index] === 0
        ? "近 90 天没有已入账明细，近期均值和变化量都保留缺失。"
        : "近 90 天均值 " +
          n("recent_mean") +
          " − 全历史均值 " +
          n("mean_late") +
          " ≈ " +
          n("change") +
          " 天。",
    lag: () =>
      "预测 D" +
      day +
      "，从 D" +
      (day - 7) +
      " 和 D" +
      (day - 14) +
      " 取到 " +
      n("lag7") +
      " 和 " +
      n("lag14") +
      " 件。两天都早于本周起点 D" +
      start +
      "。",
    rolling: () =>
      "预测 D" +
      day +
      "，窗口止于 D" +
      (start - 1) +
      "。近 7 天均值 " +
      n("week") +
      " − 近 28 天均值 " +
      n("month") +
      " ≈ " +
      n("trend") +
      " 件。",
    interaction: () =>
      "计划折扣比例 " +
      n("discount") +
      " × 上周日均销量 " +
      n("week") +
      " ≈ " +
      n("promo_volume") +
      " 件。它表示规模相关的促销强度，实际增量仍由模型学习。",
  };
  return <p className="worked-example">{examples[method]?.()}</p>;
}

export function Features({
  data,
  scores,
  next,
  change,
  visit,
  initialBlock,
}: Panels & { initialBlock?: string }) {
  const [index, show] = useState(0);
  const meta = scenarios[data.task];
  const [chosen, choose] = useState(() =>
    Math.max(
      0,
      meta.groups.findIndex((g) => g.method === initialBlock),
    ),
  );
  const detail = useRef<HTMLElement>(null);
  function preview(i: number) {
    choose(i);
    if (window.matchMedia("(max-width:980px)").matches)
      detail.current?.scrollIntoView({ block: "start" });
  }
  const count = data.ids.length;
  const example = meta.groups[chosen];
  const offset = (delta: number) => show((index + delta + count) % count);
  return (
    <div className="work-columns">
      <section className="worksheet">
        <div className="between">
          <h2>从基础字段开始</h2>
          <button
            className="text-link"
            onClick={() =>
              change({ next: withFeatures(next, (next & 7) === 7 ? 0 : 7) })
            }
          >
            {(next & 7) === 7 ? "仅基础字段" : "加入全部特征"}
          </button>
        </div>
        <p>{meta.baseline}</p>
        <div className="block-list">
          {meta.groups.map((g, i) => {
            const on = !!(next & (1 << i));
            const delta = compareScores(
              scores[next & ~(1 << i)],
              scores[next | (1 << i)],
            );
            return (
              <div
                className={"feature-block" + (chosen === i ? " focused" : "")}
                key={g.title}
              >
                <div className="between">
                  <button
                    className="feature-title"
                    aria-pressed={i === chosen}
                    onClick={() => preview(i)}
                  >
                    {g.title}
                    <small>+{data.blocks[i + 1].length} 列</small>
                  </button>
                  <button
                    role="switch"
                    aria-checked={on}
                    aria-label={g.title}
                    className="toggle-block"
                    onClick={() => {
                      choose(i);
                      change({ next: next ^ (1 << i) });
                    }}
                  >
                    <span>{on && <Check />}</span>
                  </button>
                </div>
                <p>{g.why}</p>
                <div className="between effect-line">
                  <span>
                    加入该组收益{" "}
                    <b className={tone(delta.gain)}>
                      {signed(data.task, delta.gain)}
                    </b>
                  </span>
                  <button className="text-link" onClick={() => preview(i)}>
                    查看计算与样本 <ArrowRight />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        <p className="work-muted">
          每组收益只切换这一组，保留候选的其余设置。不同组的收益不能直接相加。
        </p>
      </section>
      <section className="worksheet derive" ref={detail}>
        <div className="between">
          <h2>{example.title}</h2>
          <div className="sample-arrows">
            <button aria-label="上条样本" onClick={() => offset(-1)}>
              <ChevronLeft />
            </button>
            <span>样本 {data.ids[index]}</span>
            <button aria-label="下条样本" onClick={() => offset(1)}>
              <ChevronRight />
            </button>
          </div>
        </div>
        <Values data={data} index={index} columns={data.blocks[0]} />
        <pre tabIndex={0}>{example.code}</pre>
        <WorkedExample data={data} index={index} method={example.method} />
        <Values data={data} index={index} columns={data.blocks[chosen + 1]} />
        <div className="lesson-tip">
          <b>可用时间与依赖</b>
          <p>{example.risk}</p>
        </div>
        <MethodTags ids={[example.method, "leakage"]} visit={visit} />
      </section>
    </div>
  );
}

const knobs = [
  [
    "叶子数上限",
    "控制单棵树的分区能力。叶子更多时，检查训练与验证损失的差距。",
  ],
  ["叶节点最小样本数", "较大的值能限制小群体上的切分，也可能抹去稀有信号。"],
  ["学习率", "控制每棵树的贡献。调低时，再看增加轮数能否弥补欠拟合。"],
  ["迭代轮数", "固定学习率比较两档轮数。训练继续变好而验证变差时，尝试早停。"],
];
export function Tuning({ data, scores, base, next, change, visit }: Panels) {
  const vals = Array.from(
    { length: 16 },
    (_, i) => scores[withParams(next, i)],
  );
  const min = Math.min(...vals.map((r) => r.avg)),
    max = Math.max(...vals.map((r) => r.avg));
  const point = scores[next],
    task = data.task;
  const best = vals.find((v) => v.avg === min)!;
  const leafValues = data.axes.num_leaves,
    rates = data.axes.learning_rate;
  const rows = [0, 1, 2, 3];
  return (
    <div className="work-columns tuning">
      <section className="worksheet">
        <h2>固定特征，调整树模型</h2>
        <p>
          每项都能单独比较两档取值。点选下方收益，将另一档设为对照，保持其他设置相同。
        </p>
        {knobs.map(([label, hint], i) => {
          const alternate = next ^ (1 << (i + 3));
          const diff = compareScores(scores[alternate], point);
          return (
            <div className="knob" key={label}>
              <div className="between">
                <strong>
                  {label}
                  <code>{parameters[i]}</code>
                </strong>
                <div className="work-toggle">
                  {data.axes[parameters[i]].map((value) => (
                    <button
                      key={value}
                      aria-pressed={axisValue(data, next, i) === value}
                      onClick={() => {
                        if (axisValue(data, next, i) !== value)
                          change({ next: next ^ (1 << (i + 3)) });
                      }}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              </div>
              <p>{hint}</p>
              <button
                className="effect-line"
                aria-pressed={base === alternate}
                onClick={() => change({ base: alternate })}
              >
                {axisValue(data, alternate, i)} → {axisValue(data, next, i)}{" "}
                收益
                <b className={tone(diff.gain)}>{signed(task, diff.gain)}</b>
                <span>{diff.wins}/5 折改善</span>
                <ArrowRight />
              </button>
            </div>
          );
        })}
        <MethodTags ids={["lgb", "tuning", "early-stop"]} visit={visit} />
      </section>
      <section className="worksheet">
        <h2>16 组参数的验证损失</h2>
        <p>每格为同一组特征的五折均值。绿色越浓，损失越低。点击选作候选。</p>
        <div className="surface-matrix">
          <div className="axes-label">叶子 / 最少样本</div>
          {rows.map((i) => (
            <div className="matrix-label" key={i}>
              {rates[i % 2]}
              <br />
              {data.axes.num_iterations[i >> 1]} 轮
            </div>
          ))}
          {rows.map((row) => (
            <div className="matrix-row" key={row}>
              <div className="matrix-label">
                {leafValues[row % 2]} / {data.axes.min_data_in_leaf[row >> 1]}
              </div>
              {rows.map((col) => {
                const option = vals[row + col * 4];
                const strength = Math.round(
                  9 + (53 * (max - option.avg)) / (max - min || 1),
                );
                return (
                  <button
                    key={option.code}
                    aria-pressed={option.code === next}
                    aria-label={
                      parameters
                        .map(
                          (p, i) => p + " " + axisValue(data, option.code, i),
                        )
                        .join(" ") +
                      " 验证损失 " +
                      fmt(task, option.avg)
                    }
                    style={{
                      background:
                        "color-mix(in srgb, var(--brand2) " +
                        strength +
                        "%,var(--card))",
                    }}
                    onClick={() => change({ next: option.code })}
                  >
                    {option.avg.toFixed(task === "credit" ? 4 : 2)}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
        <p className="work-muted">
          横向为学习率与轮数，纵向为叶子数上限与最小样本数。
        </p>
        <div className="lesson-tip">
          <b>候选模型的拟合差距</b>
          <p>
            训练 {fmt(task, point.train)} · 验证 {fmt(task, point.avg)} · 差距{" "}
            {fmt(task, point.avg - point.train)}。验证折间标准差{" "}
            {fmt(task, point.sd)}。
          </p>
          <p>
            这 16
            组共用同一批验证样本。多次挑选最低点会偏乐观，应留独立数据做最后检验。
          </p>
        </div>
        <button
          className="text-link"
          onClick={() => change({ next: best.code })}
        >
          选用当前特征下的最低点 {fmt(task, min)}
          <ArrowRight />
        </button>
        <a
          className="text-link"
          href="https://lightgbm.readthedocs.io/en/v4.6.0/Parameters-Tuning.html"
          target="_blank"
          rel="noreferrer"
        >
          LightGBM 参数指南 ↗
        </a>
      </section>
    </div>
  );
}
export function Folds({
  task,
  labels,
  a,
  b,
}: {
  task: Task;
  labels: string[];
  a: Score;
  b: Score;
}) {
  const delta = compareScores(a, b),
    max = Math.max(...delta.deltas.map(Math.abs), 1e-10);
  return (
    <div className="folds">
      <div className="fold-head">
        <span>验证折</span>
        <span>对照</span>
        <span>候选</span>
        <span>配对收益</span>
      </div>
      {delta.deltas.map((diff, i) => (
        <div key={labels[i]}>
          <span>{labels[i]}</span>
          <span>{fmt(task, a.folds[i])}</span>
          <span>{fmt(task, b.folds[i])}</span>
          <span className={tone(diff)}>{signed(task, diff)}</span>
          <span className="delta-scale">
            <i
              style={{
                width: (Math.abs(diff) / max) * 50 + "%",
                left: (diff < 0 ? 50 + (diff / max) * 50 : 50) + "%",
              }}
              className={tone(diff)}
            />
          </span>
        </div>
      ))}
      <p>
        逐折差值的标准差为 {fmt(task, delta.sd)}
        。五折共享部分训练样本，波动只作稳定性参考。
      </p>
    </div>
  );
}

export function Ablation({ data, scores, base, next, change, visit }: Panels) {
  const meta = scenarios[data.task];
  const options = ablations(next);
  function control(pair: number[], name: string, title: string) {
    const [a, b] = pair;
    const comparison = compareScores(scores[a], scores[b]);
    return (
      <button
        className="ablate"
        aria-pressed={base === a && next === b}
        aria-label={
          title +
          " " +
          name +
          " " +
          signed(data.task, comparison.gain) +
          " " +
          comparison.wins +
          "/5 折改善"
        }
        onClick={() => change({ base: a, next: b })}
      >
        <span>
          {name}
          <strong className={tone(comparison.gain)}>
            {signed(data.task, comparison.gain)}
          </strong>
        </span>
        <span>
          {comparison.wins}/5 折改善 <ArrowRight />
        </span>
      </button>
    );
  }
  return (
    <section className="worksheet">
      <div className="between">
        <h2>同一组特征，两种比较</h2>
        <button
          className="text-link"
          onClick={() =>
            change({ base: withFeatures(next, 0), next: withFeatures(next, 7) })
          }
        >
          基础字段对比全部特征
          <ArrowRight />
        </button>
      </div>
      <p>
        两种比较都固定当前候选参数。左侧从基础字段单独加入一组，右侧对比完整模型与去掉该组的模型。统一计算“无该组损失
        − 有该组损失”。点任意结果把这对模型放到上方，查看逐折差值。
      </p>
      <div className="ablate-list">
        {options.map((pair, i) => {
          const a = compareScores(scores[pair.alone[0]], scores[pair.alone[1]]);
          const b = compareScores(
            scores[pair.conditional[0]],
            scores[pair.conditional[1]],
          );
          return (
            <div key={i}>
              <div>
                <h3>{meta.groups[i].title}</h3>
                <p>
                  {a.gain * b.gain < 0
                    ? "两次比较的方向相反，检查信号重叠或交互作用。"
                    : b.wins < 3
                      ? "完整组合中，改善的折数不足一半。"
                      : "结合其他组时，多数折仍有改善。"}
                </p>
              </div>
              {control(pair.alone, "单独加入", meta.groups[i].title)}
              {control(
                pair.conditional,
                "移除后损失变化",
                meta.groups[i].title,
              )}
            </div>
          );
        })}
      </div>
      <div className="lesson-tip">
        <b>消融只改变输入列</b>
        <p>
          {meta.groups[2].risk}{" "}
          若想检验整个数据源的价值，还要移除所有依赖它的衍生列。
        </p>
      </div>
      <MethodTags
        ids={["ablation", "selection", "interaction"]}
        visit={visit}
      />
    </section>
  );
}
