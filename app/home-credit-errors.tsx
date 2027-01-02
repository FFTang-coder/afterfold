import { useState } from "react";
import {
  models,
  names,
  type Pair,
  pct,
  num,
  val,
  signed,
  tint,
} from "./home-credit-data";
const axes = {
  coverage: "外部评分覆盖",
  employment: "工作天数",
  term: "贷款与年金比",
};
type Axis = keyof typeof axes;
const choices: [Pair, string][] = [
  [["scores", "full"], "检查近邻"],
  [["xgb", "blend"], "检查融合"],
  [["base", "blend"], "从基线到融合"],
];
export default function Diagnostics({
  pair,
  choose,
}: {
  pair: Pair;
  choose: (p: Pair) => void;
}) {
  const [a, b] = pair;
  const left = models[a],
    right = models[b];
  const [axis, setAxis] = useState<Axis>("coverage");
  const [selected, setSelected] = useState<string>();
  const [top, setTop] = useState(1);
  const rows = left.slices[axis]
    .map((x, i) => {
      const y = right.slices[axis][i];
      return { x, y, loss: x.loss - y.loss, gain: y.auc - x.auc };
    })
    .sort((p, q) => p.loss - q.loss);
  const active = rows.find((r) => r.x.name === selected) ?? rows[0];
  const { x, y } = active;
  const total = right.overall;
  const inTop = (run: typeof left) =>
    run.bins.slice(0, top).reduce((s, k) => s + k.positive, 0);
  const hits = inTop(right),
    count = right.bins.slice(0, top).reduce((s, k) => s + k.n, 0);
  const max = Math.max(
    ...right.bins.flatMap((k) => [k.expected, k.positive / k.n]),
  );
  return (
    <>
      <section className="worksheet">
        <div className="between">
          <h2>排序变好，概率也更准了吗？</h2>
          <div className="work-actions">
            {choices.map(([p, label]) => (
              <button
                key={label}
                aria-pressed={a === p[0] && b === p[1]}
                onClick={() => {
                  choose(p);
                  setSelected(undefined);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <p>
          合并五折预测后，AUC 从 {val(left.overall.auc)} 到 {val(total.auc)}
          ，Log Loss 从 {val(left.overall.loss)} 到 {val(total.loss)}，Brier 从{" "}
          {val(left.overall.brier)} 到 {val(total.brier)}。后两项越低越好。
        </p>
        <div className="between slice-controls">
          <h3>按预测前已知信息分组</h3>
          <select
            aria-label="误差分组"
            value={axis}
            onChange={(e) => {
              setAxis(e.target.value as Axis);
              setSelected(undefined);
            }}
          >
            {Object.entries(axes).map(([key, label]) => (
              <option value={key} key={key}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="hc-slice hc-caption">
          <span>分组</span>
          <span>样本量</span>
          <span>正例率</span>
          <span>Δ AUC</span>
          <span>损失降幅</span>
        </div>
        {rows.map((row) => (
          <button
            className="hc-slice"
            key={row.x.name}
            aria-pressed={x.name === row.x.name}
            onClick={() => setSelected(row.x.name)}
          >
            <b>{row.x.name}</b>
            <span>{num(row.x.n)}</span>
            <span>{pct(row.x.positive / row.x.n)}</span>
            <b className={tint(row.gain)}>{signed(row.gain)}</b>
            <b className={tint(row.loss)}>{signed(row.loss)}</b>
          </button>
        ))}
        <p className="work-muted">
          按 Log Loss 降幅从低到高排列。两列变化均为正时代表改善。AUC
          涉及跨组样本对，不能将分组 AUC 加权平均得到整体 AUC。
        </p>
        <div className="lesson-tip">
          <b>
            {x.name} · {num(x.positive)} 笔正例
          </b>
          <p>
            平均预测概率 {pct(x.expected)} → {pct(y.expected)}，真实正例率{" "}
            {pct(y.positive / y.n)}。候选在这一组平均
            {y.expected > y.positive / y.n ? "高估" : "低估"}{" "}
            {(100 * Math.abs(y.expected - y.positive / y.n)).toFixed(3)}{" "}
            个百分点。
          </p>
          <p>
            组内 AUC {val(x.auc)} → {val(y.auc)}，Log Loss {val(x.loss)} →{" "}
            {val(y.loss)}。乘以 {pct(x.n / total.n)}{" "}
            的样本占比，该组对整体损失下降的贡献为{" "}
            {signed(((x.loss - y.loss) * x.n) / total.n)}。
          </p>
        </div>
      </section>
      <div className="work-columns hc-diagnosis">
        <section className="worksheet">
          <h2>预测与实际的差距</h2>
          <p>
            在每个验证折内按候选预测概率从高到低分十组，再合并相同位置的样本。点击一列查看该组及累计覆盖。
          </p>
          <div className="hc-histogram" aria-label="候选预测概率和真实正例率">
            {right.bins.map((k, i) => (
              <button
                key={i}
                aria-label={
                  "第 " +
                  (i + 1) +
                  " 组，平均预测 " +
                  pct(k.expected) +
                  "，实际 " +
                  pct(k.positive / k.n)
                }
                aria-pressed={i === top - 1}
                onClick={() => setTop(i + 1)}
              >
                <i style={{ height: (k.expected / max) * 94 + "%" }} />
                <i style={{ height: (k.positive / k.n / max) * 94 + "%" }} />
                <span>{i + 1}</span>
              </button>
            ))}
          </div>
          <p className="hc-bin-legend">
            第 {top} 组　
            <span>平均预测 {pct(right.bins[top - 1].expected)}</span>
            <span>
              真实 {pct(right.bins[top - 1].positive / right.bins[top - 1].n)}
            </span>
          </p>
        </section>
        <section className="worksheet">
          <h2>只看分数最高的 {top * 10}%</h2>
          <label className="hc-slider">
            查看范围
            <input
              aria-label="前几个十分位"
              type="range"
              min={1}
              max={10}
              value={top}
              onChange={(e) => setTop(Number(e.target.value))}
            />
            {top * 10}%
          </label>
          <p>
            分别按两套模型排序，各取前 {num(count)} 笔。候选找到了 {num(hits)}{" "}
            笔正例，对照找到了 {num(inTop(left))} 笔。两边入选的人群可能不同。
          </p>
          <div className="hc-audit">
            <div>
              <span>精确率</span>
              <b>{pct(hits / count)}</b>
            </div>
            <div>
              <span>召回率</span>
              <b>{pct(hits / total.positive)}</b>
            </div>
            <div>
              <span>漏掉正例</span>
              <b>{num(total.positive - hits)}</b>
            </div>
          </div>
          <p className="work-muted">
            {names[b]} ·
            这里的分位只用于学习排序与覆盖的关系。若要分析单条错判，可在本机重跑
            Notebook 第 8 节，按该行 Log Loss 增量排序。
          </p>
        </section>
      </div>
    </>
  );
}
