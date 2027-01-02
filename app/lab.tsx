"use client";
import { useState } from "react";
import { ArrowRight, ArrowUpRight, Code2 } from "lucide-react";
import { MethodTags } from "./lookup";
import { lessons, type Visit } from "./catalog";
import {
  categoryData,
  compareEncoding,
  dayExperiment,
  thresholdExperiment,
  type Split,
} from "./experiments";
import dynamic from "next/dynamic";
const Templates = dynamic(() => import("./templates"), {
  loading: () => <p>正在加载代码…</p>,
});
const tabs = Object.entries({ ...lessons, code: "Python 模板" });
const defaults = {
  mode: "random" as Split,
  drift: 2,
  categories: 60,
  alpha: 1,
  index: 0,
  cut: 50,
  prevalence: 5,
  miss: 20,
};
type Panel = {
  visit: Visit;
  values: typeof defaults;
  update: (patch: Partial<typeof defaults>) => void;
};
const fixed = (n: number) => n.toFixed(3);
const percent = (n: number | null) =>
  n === null ? "未定义" : (n * 100).toFixed(1) + "%";

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  set,
  format = String,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  set: (n: number) => void;
  format?: (n: number) => string;
}) {
  return (
    <label className="slider">
      <span>
        {label}
        <output>{format(value)}</output>
      </span>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={format(value)}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => set(+e.target.value)}
      />
    </label>
  );
}
function Metrics({ values }: { values: [string, string | number][] }) {
  return (
    <div className="metrics" aria-live="polite">
      {values.map(([label, x]) => (
        <div key={label}>
          {label}
          <strong>{x}</strong>
        </div>
      ))}
    </div>
  );
}
function Follow({
  ids,
  code,
  visit,
  link,
}: {
  ids: string[];
  code: string;
  visit: Visit;
  link: string;
}) {
  return (
    <div className="follow">
      <MethodTags ids={ids} visit={visit} />
      <div className="actions">
        <button onClick={() => visit({ lab: "code-" + code })}>
          <Code2 />
          相关 Python 练习
          <ArrowRight />
        </button>
        <a
          href={"https://scikit-learn.org/stable/" + link}
          target="_blank"
          rel="noopener noreferrer"
        >
          scikit-learn 文档
          <ArrowUpRight />
        </a>
      </div>
    </div>
  );
}

function Days({ visit, values, update }: Panel) {
  const { mode, drift } = values;
  const result = dayExperiment(drift);
  const current = result[mode];
  const labels = {
    random: "按行随机",
    group: "按天分组",
    future: "按时间向前",
  };
  return (
    <section className="bench">
      <h2>为什么随机切分看起来更准？</h2>
      <p>
        每天 4 笔观测共享当天的冲击。用前 12 天里的 36 行训练，留出 12
        行验证。预测器优先取训练集中同日的均值，未见日期回退到训练总体均值。
      </p>
      <div className="bench-body">
        <div>
          <div className="choices">
            {(Object.keys(labels) as Split[]).map((key) => (
              <button
                key={key}
                aria-pressed={mode === key}
                onClick={() => update({ mode: key })}
              >
                {labels[key]}
                <b>{result[key].mae.toFixed(2)}</b>
              </button>
            ))}
          </div>
          <p className="hint">
            MAE 是 12 行验证样本的平均绝对误差，越低越好。点击切换划分。
          </p>
          <div
            className="days"
            role="img"
            aria-label={
              "按天展示训练与验证记录，" +
              current.seen +
              " 行验证样本在训练集中有同日记录"
            }
          >
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i}>
                {current.mask.slice(4 * i, 4 * i + 4).map((held, j) => (
                  <i key={j} className={held ? "held" : ""} />
                ))}
                {i + 1}
              </div>
            ))}
          </div>
          <div className="legend">
            <i />
            训练
            <i className="held" />
            验证<span>横轴为日期</span>
          </div>
        </div>
        <div className="controls">
          <Slider
            label="每天的增长量"
            min={0}
            max={5}
            step={0.5}
            set={(drift) => update({ drift })}
            value={drift}
          />
          <Metrics
            values={[
              ["最晚训练日", "D" + current.lastTrain],
              ["最早验证日", "D" + current.firstValidation],
              ["见过同日的验证行", current.seen + " / 12"],
              ["未来 3 天 MAE", result.next.mae.toFixed(2)],
            ]}
          />
          <p className="hint">
            参照值固定用第 1–12 天重训，预测第 13–15
            天。切换验证方式不会改变它。
          </p>
        </div>
      </div>
      <div className="takeaway">
        <b>
          {mode === "random"
            ? "先问上线时能否拿到当天标签。"
            : mode === "group"
              ? "隔离了日期，时间顺序依然颠倒。"
              : "训练日全部早于验证日。"}
        </b>
        <p>
          {mode === "random"
            ? "随机按行抽样允许借用当天其他观测的标签。这个设定适合补全同一天的缺失记录，直接用于预测未来会高估效果。"
            : mode === "group"
              ? "第 4、8、12 天全部留出。训练集含第 11 天，验证第 4 天时已经看过更晚的数据。试着把每日增长调大。"
              : "第 1–9 天预测第 10–12 天，时间方向符合部署条件。只有一个窗口仍会受局部冲击影响，建议追加多个预测起点。"}
        </p>
      </div>
      <Follow
        ids={["group", "time", "leakage"]}
        code="time"
        visit={visit}
        link="modules/generated/sklearn.model_selection.TimeSeriesSplit.html"
      />
    </section>
  );
}
function Encoding({ visit, values, update }: Panel) {
  const { categories, alpha, index } = values;
  const { train, test } = categoryData(categories);
  const scores = compareEncoding(train, test, alpha);
  const row = scores.oof.rows[index];
  const leaked = scores.leaked.rows[index];
  return (
    <section className="bench">
      <h2>如果一类只有一行，编码会记住答案吗？</h2>
      <p>
        生成 120 条训练样本和 120 条独立检验样本。偶数类别正例概率 30%，奇数类别
        70%。直接用类别编码预测概率，比较 Brier 分数，即概率与 0/1
        标签的均方误差。
      </p>
      <div className="bench-body">
        <div>
          <div className="formula">编码 = (s + α × μ) / (n + α)</div>
          <p>
            同类别有 n 行，其中 s 行是正例。平滑强度 α
            越高，编码越接近可用训练行的正例率 μ。类别未见时直接用 μ。
          </p>
          <table className="mini">
            <caption>
              样本 {index + 1} · 类别 {row.category} · 第 {row.fold + 1} 折 ·
              真实标签 {row.y}
            </caption>
            <thead>
              <tr>
                {["估计方式", "s", "n", "μ", "编码"].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[leaked, row].map((r, i) => (
                <tr key={i}>
                  <th>{i ? "五折折外" : "含自身"}</th>
                  <td>{r.sum}</td>
                  <td>{r.n}</td>
                  <td>{fixed(r.prior)}</td>
                  <td>{fixed(r.prediction)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hint">
            {row.n === 0
              ? "去掉本折后，这个类别没有可用样本，回退到其余四折的正例率 " +
                fixed(row.prior) +
                "。"
              : `折外编码 ≈ (${row.sum} + ${alpha} × ${fixed(row.prior)}) / (${row.n} + ${alpha}) ≈ ${fixed(row.prediction)}`}
          </p>
          <Slider
            label="查看样本"
            min={1}
            max={120}
            set={(v) => update({ index: v - 1 })}
            value={index + 1}
          />
        </div>
        <div className="controls">
          <Slider
            label="类别数"
            min={6}
            max={120}
            step={6}
            set={(categories) => update({ categories })}
            value={categories}
          />
          <Slider
            label="平滑强度 α"
            min={0}
            max={30}
            set={(alpha) => update({ alpha })}
            value={alpha}
          />
          <Metrics
            values={[
              ["含自身 · 训练误差", fixed(scores.leaked.brier)],
              ["五折 OOF 误差", fixed(scores.oof.brier)],
              ["独立检验误差", fixed(scores.holdout.brier)],
              [
                "折外未见类别",
                percent(scores.oof.rows.filter((r) => r.n === 0).length / 120),
              ],
            ]}
          />
        </div>
      </div>
      <div className="takeaway">
        <button
          className="text-link"
          onClick={() => update({ categories: 120, alpha: 0 })}
        >
          试试类别数 120、平滑强度 0 <ArrowRight />
        </button>
        <p>
          每行独占一类，含自身的误差会降到 0。折外估计连先验 μ
          也排除了整份验证折。独立检验使用全部训练行建立映射。正式实验应在外层训练折内部完成交叉编码，再映射到外层验证折。
        </p>
      </div>
      <Follow
        ids={["target", "oof", "frequency"]}
        code="target"
        visit={visit}
        link="modules/generated/sklearn.preprocessing.TargetEncoder.html"
      />
    </section>
  );
}

function Curve({
  result,
  pr,
}: {
  result: ReturnType<typeof thresholdExperiment>;
  pr: boolean;
}) {
  const xy = (p: typeof result.selected) => [
    25 + 216 * (pr ? p.recall : p.fpr),
    143 - 128 * (pr ? (p.precision ?? 1) : p.recall),
  ];
  const [x, y] = xy(result.selected);
  const title = pr ? "PR · 查准率与召回率" : "ROC · 真阳性率与假阳性率";
  return (
    <figure>
      <figcaption>{title}</figcaption>
      <svg
        viewBox="0 0 260 175"
        role="img"
        aria-label={title + "，大圆点表示当前阈值"}
      >
        <path
          d="M25 15V143H241"
          fill="none"
          stroke="currentColor"
          opacity=".45"
        />
        <path
          d="M25 79H241M133 15V143"
          fill="none"
          stroke="currentColor"
          opacity=".18"
          strokeDasharray="4 4"
        />
        <polyline
          points={result.points.map((p) => xy(p).join(",")).join(" ")}
          fill="none"
          stroke="var(--green)"
          strokeWidth="2.5"
        />
        {(!pr || result.selected.precision !== null) && (
          <circle
            cx={x}
            cy={y}
            r="5.5"
            fill="var(--clay)"
            stroke="var(--card)"
            strokeWidth="1.5"
          />
        )}
        <g fill="currentColor" stroke="none" fontSize="11">
          <text x="8" y="20">
            1
          </text>
          <text x="9" y="150">
            0
          </text>
          <text x="237" y="159">
            1
          </text>
          <text x="133" y="163" textAnchor="middle">
            {pr ? "Recall" : "FPR"}
          </text>
        </g>
      </svg>
    </figure>
  );
}
function Threshold({ visit, values, update }: Panel) {
  const { cut, prevalence, miss } = values;
  const result = thresholdExperiment(prevalence, cut, miss);
  const { selected: p, best } = result;
  return (
    <section className="bench">
      <h2>正例越稀少，阈值就应该越低吗？</h2>
      <p>
        模拟 1,000
        条验证样本，正负类的分数分布有重叠。分数达到阈值就判正，误报一次成本为
        1。保持分布形状，调整正例率和漏报代价。
      </p>
      <div className="bench-body">
        <div>
          <div className="plots">
            <Curve result={result} pr={false} />
            <Curve result={result} pr />
          </div>
          <p className="hint">
            按 0.01
            的步长扫描阈值，圆点标记当前选择。无预测正例时查准率未定义，PR
            曲线用 (0, 1) 作端点。
          </p>
          <table className="mini">
            <caption>混淆矩阵 · 真实类别在行，预测类别在列</caption>
            <thead>
              <tr>
                <th>样本数</th>
                <th>判正</th>
                <th>判负</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>实际正例</th>
                <td>TP · {p.tp}</td>
                <td>FN · {p.fn}</td>
              </tr>
              <tr>
                <th>实际负例</th>
                <td>FP · {p.fp}</td>
                <td>TN · {p.tn}</td>
              </tr>
            </tbody>
          </table>
          <details className="calculation">
            <summary>从混淆矩阵计算指标</summary>
            <p>
              查准率 = TP / (TP + FP) ={" "}
              {p.precision === null
                ? "未定义（没有判正样本）"
                : `${p.tp} / ${p.tp + p.fp} ≈ ${percent(p.precision)}`}
            </p>
            <p>
              召回率 = TP / (TP + FN) = {p.tp} / {p.tp + p.fn} ≈{" "}
              {percent(p.recall)}
            </p>
            <p>
              F1 = 2TP / (2TP + FP + FN) = {2 * p.tp} / {2 * p.tp + p.fp + p.fn}{" "}
              ≈ {fixed(p.f1)}
            </p>
          </details>
        </div>
        <div className="controls">
          <Slider
            label="正例率"
            min={1}
            max={50}
            value={prevalence}
            set={(prevalence) => update({ prevalence })}
            format={(n) => n + "%"}
          />
          <Slider
            label="决策阈值"
            min={0}
            max={100}
            value={cut}
            set={(cut) => update({ cut })}
            format={(n) => (n / 100).toFixed(2)}
          />
          <Slider
            label="漏报一次成本"
            min={1}
            max={50}
            value={miss}
            set={(miss) => update({ miss })}
          />
          <Metrics
            values={[
              ["查准率 Precision", percent(p.precision)],
              ["召回率 Recall", percent(p.recall)],
              ["F1", fixed(p.f1)],
              ["总成本", p.cost],
            ]}
          />
          <button
            className="text-link"
            onClick={() => update({ cut: Math.round(best.cut * 100) })}
          >
            试用最低成本阈值 {best.cut.toFixed(2)} · 成本 {best.cost}
            <ArrowRight />
          </button>
        </div>
      </div>
      <div className="takeaway">
        <b>
          总成本 = FP + {miss} × FN = {p.fp} + {miss} × {p.fn} = {p.cost}
        </b>
        <p>
          当前判正 {p.tp + p.fp} 条，其中 {p.fp} 条误报。把正例率从 50% 降到
          5%，观察相同阈值下的查准率。这里只在模拟验证集选点，实际部署前还要在独立样本上评估。
        </p>
      </div>
      <Follow
        ids={["imbalance", "stratified"]}
        code="threshold"
        visit={visit}
        link="modules/classification_threshold.html"
      />
    </section>
  );
}

export default function Lab({ id, visit }: { id: string; visit: Visit }) {
  const [values, setValues] = useState(defaults);
  const panel: Panel = {
    visit,
    values,
    update: (patch) => setValues((prev) => ({ ...prev, ...patch })),
  };
  const current =
    id === "code" || id.startsWith("code-")
      ? "code"
      : Object.hasOwn(lessons, id)
        ? id
        : "split";
  return (
    <section className="hub lab">
      <h1>建模实验室</h1>
      <p>
        用可重复的合成数据检验直觉。所有演示指标都在本机计算，与比赛成绩无关。
      </p>
      <div className="chips">
        {tabs.map(([key, name]) => (
          <button
            key={key}
            aria-pressed={current === key}
            onClick={() => visit({ lab: key })}
          >
            {name}
          </button>
        ))}
        {current !== "code" && values !== defaults && (
          <button className="reset" onClick={() => setValues(defaults)}>
            重置全部参数
          </button>
        )}
      </div>
      {current === "code" ? (
        <Templates id={id.slice(5)} visit={visit} />
      ) : id === "threshold" ? (
        <Threshold {...panel} />
      ) : id === "encoding" ? (
        <Encoding {...panel} />
      ) : (
        <Days {...panel} />
      )}
    </section>
  );
}
