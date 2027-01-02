import { ArrowUpRight } from "lucide-react";
import { mean } from "./practice-metrics";
import { source, num } from "./credit-shared";
import {
  val,
  signed,
  tint,
  data,
  names,
  runs,
  families,
  variants,
  singles,
  stacks,
  blends,
  best,
  bestTuned,
  ids,
  avg,
  compare,
  title,
  spec,
  reference,
  type Panel,
  type Pair,
} from "./ensemble-data";

function Gain({ pair }: { pair: Pair }) {
  const d = compare(pair);
  return <b className={tint(d.gain)}>{signed(d.gain)}</b>;
}
function Choices({
  items,
  panel,
}: {
  items: [string, string, string?][];
  panel: Panel;
}) {
  const { pair, choose } = panel;
  return (
    <div className="mt-list en-list">
      {items.map(([a, b, hint]) => (
        <button
          key={a + "/" + b}
          aria-pressed={a === pair[0] && b === pair[1]}
          onClick={() => choose(b, a)}
        >
          <span>
            {title(b)}
            <small>{hint || "对比 " + title(a)}</small>
          </span>
          <span>
            {val(avg(b))}
            <small>折均 AUC</small>
          </span>
          <Gain pair={[a, b]} />
        </button>
      ))}
    </div>
  );
}
const hints: Record<string, string> = {
  lgb: "按叶子生长，先控制 num_leaves 和叶子最少样本数。这里固定每叶至少 100 笔，用 15 叶起步。",
  xgb: "用直方图分裂，通过 max_depth 限制树深，min_child_weight 固定为 20。它约束子节点的二阶梯度和，并不等于样本数。",
  cat: "采用对称树，同一层共享分裂条件。7 个类别列直接输入，低基数用独热编码，其余由模型在训练折内处理。",
};
const rounds = [80, 160, 320];
function Curves({ focus }: { focus: string }) {
  const ticks = families.flatMap((f) => rounds.map((n) => avg(f + "_" + n)));
  const min = Math.floor(Math.min(...ticks) * 1000) / 1000,
    max = Math.ceil(Math.max(...ticks) * 1000) / 1000;
  const x = (n: number) => 80 + ((n - 80) / 240) * 331,
    y = (s: number) => 20 + (145 * (max - s)) / (max - min);
  const colors = ["var(--green)", "var(--clay)", "var(--en-blue)"];
  return (
    <figure className="en-chart">
      <svg
        viewBox="0 0 440 205"
        role="img"
        aria-label="80、160、320 轮的五折平均验证 AUC，详细分数见图下表格"
      >
        {[0, 0.25, 0.5, 0.75, 1].map((p) => {
          const s = min + p * (max - min);
          return (
            <g key={p}>
              <line x1={65} x2={423} y1={y(s)} y2={y(s)} stroke="var(--line)" />
              <text x={0} y={y(s) + 4}>
                {s.toFixed(4)}
              </text>
            </g>
          );
        })}
        {rounds.map((n) => (
          <text key={n} textAnchor="middle" x={x(n)} y={193}>
            {n} 轮
          </text>
        ))}
        {families.map((f, i) => (
          <g
            key={f}
            stroke={colors[i]}
            fill="var(--card)"
            strokeWidth={focus === f ? 3.2 : 2}
          >
            <polyline
              points={rounds
                .map((n) => [x(n), y(avg(f + "_" + n))].join(","))
                .join(" ")}
              fill="none"
              strokeDasharray={["", "7 3", "3 4"][i]}
            />
            {rounds.map((n) => (
              <circle
                key={n}
                cx={x(n)}
                cy={y(avg(f + "_" + n))}
                r={focus === f ? 5 : 3.5}
              >
                <title>
                  {names[f]} · {n} 轮 · {val(avg(f + "_" + n))}
                </title>
              </circle>
            ))}
          </g>
        ))}
      </svg>
      {families.map((f, i) => (
        <div className="hc-line" key={f}>
          <b style={{ color: colors[i] }}>{names[f]}</b>
          {rounds.map((n) => (
            <span key={n}>{val(avg(f + "_" + n))}</span>
          ))}
        </div>
      ))}
      <figcaption>
        从左到右为 80、160、320 轮。纵轴截取观测范围，线段只连接三个实测点。
      </figcaption>
    </figure>
  );
}
export function Single(panel: Panel) {
  const f = runs[panel.pair[1]].family;
  return (
    <div className="work-columns mt-panes">
      <section className="worksheet">
        <div className="hc-kicker">01　/　固定输入与轮数</div>
        <h2>换一种树，排序能改善吗？</h2>
        <p>
          沿用上节的 42 列主表和 144 列历史特征。先给 LightGBM 加到 320
          轮，再用同样的轮数和学习率 0.06
          比较另外两种模型。点选一行查看逐折变化。
        </p>
        <Choices
          items={singles.map((k) => [reference(k, "single"), k])}
          panel={panel}
        />
        <div className="mt-hint">
          <b>
            {names[f]}　{spec(panel.pair[1])}
          </b>
          <p>{hints[f]}</p>
        </div>
        <p>
          三个模型共享样本和原始特征。类别处理、树结构与每轮计算量不同，分数反映这一整套设置的效果。
        </p>
      </section>
      <section className="worksheet">
        <div className="hc-kicker">验证 AUC　/　越高越好</div>
        <h2>多训练 160 轮，谁还在进步？</h2>
        <Curves focus={f} />
        <p>
          同一次训练读取三个前缀。{names[f]} 从 160 到 320 轮的增量为{" "}
          <Gain pair={[f + "_160", f + "_320"]} />
          。下一步把学习率和树的容量分开试。
        </p>
      </section>
    </div>
  );
}
const levers: Record<string, string> = {
  "80": "用相同的 80 轮比较三个起点。训练分和验证分都偏低时，先增加轮数。",
  "160": "保持学习率和树的容量不变，翻倍训练轮数，观察验证分有没有跟上。",
  "320":
    "再翻倍到 320 轮。如果新增的 160 轮仍有收益，可以试更长的轨迹，并在内层确定早停轮数。",
  capacity:
    "固定 320 轮和 0.06 的学习率，只加大单棵树的容量。若训练分增长、验证分回落，应优先排查过拟合。",
  slow: "固定 320 轮和原来的树容量，只把步长减半。固定轮数下可能还没学够，不能由此断言低学习率无效。",
};
export function Tuning(panel: Panel) {
  const { pair, choose } = panel,
    [a, b] = pair;
  const f = runs[b].family,
    v = b.split("_")[1],
    r = runs[b];
  const show = variants.map((k) => f + "_" + k);
  const tr = mean(r.train!),
    gain = compare(pair);
  return (
    <div className="work-columns mt-panes">
      <section className="worksheet">
        <div className="hc-kicker">02　/　15 组单模配置</div>
        <h2>一次只改一个参数</h2>
        <div className="work-actions mt-tabs">
          {families.map((k) => (
            <button
              key={k}
              aria-pressed={k === f}
              onClick={() => choose(k + "_" + v)}
            >
              {names[k]}
            </button>
          ))}
        </div>
        <p>
          标准组从 80 轮走到 320 轮。最后两组各自对比标准 320
          轮，分别测试更大的树和更小的步长。
        </p>
        <div className="mt-matrix en-matrix">
          <div>
            <span>配置</span>
            <span>训练 AUC</span>
            <span>验证 AUC</span>
            <span>变化</span>
          </div>
          {show.map((k, i) => {
            const base = reference(k);
            return (
              <button
                key={k}
                aria-pressed={k === b}
                onClick={() => choose(k, base)}
              >
                <span>
                  {["80 轮", "160 轮", "320 轮", "加大树", "步长减半"][i]}
                </span>
                <span>{val(mean(runs[k].train!))}</span>
                <span>{val(avg(k))}</span>
                {i === 0 ? <span>起点</span> : <Gain pair={[base, k]} />}
              </button>
            );
          })}
        </div>
        <p>
          点选 80 轮可对比同轮数的 LightGBM。LightGBM 自身则回看从 160
          轮减半的代价。
        </p>
      </section>
      <section className="worksheet">
        <div className="hc-kicker">过拟合检查　/　{names[f]}</div>
        <h2>{spec(b)}</h2>
        <p>{levers[v]}</p>
        <div className="hc-audit">
          <div>
            <b>{val(tr)}</b>训练 AUC
          </div>
          <div>
            <b>{val(avg(b))}</b>验证 AUC
          </div>
          <div>
            <b>{val(tr - avg(b))}</b>训练 − 验证
          </div>
        </div>
        <div className="mt-hint">
          相对 {title(a)}，
          {runs[a].train && <>训练 AUC {signed(tr - mean(runs[a].train!))}，</>}
          验证 AUC <Gain pair={pair} />
          ，Log Loss {signed(gain.loss)}。
          {a === b
            ? "两边是同一组配置。"
            : gain.gain < 0 && runs[a].train && tr > mean(runs[a].train!)
              ? "训练分更高，验证分却下降，这次加复杂度不划算。"
              : gain.wins === 5
                ? "五折都在改善，下一步可换种子复验。"
                : gain.wins === 0
                  ? "当前没有任何一折超过对照。"
                  : "折间方向不一致，先看下方最差一折。"}
        </div>
        <details className="mt-sql" open>
          <summary>本次训练参数</summary>
          <pre>
            {Object.entries(r.params!)
              .map(([k, x]) => k + " = " + x)
              .join("\n")}
          </pre>
        </details>
        <p>{hints[f]}</p>
      </section>
    </div>
  );
}

const grid = ids.filter((k) => k.startsWith("w_"));
const maxGrid = grid.reduce((a, b) => (avg(a) > avg(b) ? a : b));
const low = Math.min(...grid.map(avg));
function Grid({ pair, choose }: Panel) {
  const active = pair[1].startsWith("w_") ? pair[1] : undefined;
  const key = active || "w_3_3";
  const [l, x, c] = runs[key].weights!.map((v) => Math.round(v * 10));
  function mix(a: number, b: number) {
    choose("w_" + a + "_" + Math.min(10 - a, b), "equal");
  }
  return (
    <section className="worksheet">
      <div className="hc-kicker">配比实验　/　66 组实测</div>
      <h2>给哪一个模型多一成？</h2>
      <p>
        向右增加 XGBoost，向上增加 LightGBM，剩下的给 CatBoost。色深表示折均 AUC
        较高。点击色块或移动滑块，与三等分比较。
      </p>
      <div className="en-mixer">
        <div className="en-grid">
          <small>LightGBM</small>
          {Array.from({ length: 11 }, (_, i) => (
            <div key={i}>
              {Array.from({ length: i + 1 }, (_, j) => {
                const id = "w_" + (10 - i) + "_" + j;
                const label = title(id) + " · AUC " + val(avg(id));
                const percent =
                  12 + (84 * (avg(id) - low)) / (avg(maxGrid) - low);
                return (
                  <button
                    key={j}
                    tabIndex={-1}
                    aria-pressed={active === id}
                    aria-label={label}
                    title={label}
                    style={{
                      background:
                        "color-mix(in srgb, var(--green) " +
                        percent +
                        "%, var(--card))",
                    }}
                    onClick={() => mix(10 - i, j)}
                  />
                );
              })}
            </div>
          ))}
          <div>
            <small>CatBoost</small>
            <small>XGBoost</small>
          </div>
        </div>
        <div className="en-sliders">
          <label>
            LightGBM <b>{l * 10}%</b>
            <input
              aria-label="LightGBM 权重"
              type="range"
              min={0}
              max={10}
              value={l}
              aria-valuetext={l * 10 + "%"}
              onChange={(e) => mix(Number(e.target.value), x)}
            />
          </label>
          <label>
            XGBoost <b>{x * 10}%</b>
            <input
              aria-label="XGBoost 权重"
              type="range"
              min={0}
              max={10 - l}
              disabled={l === 10}
              value={x}
              aria-valuetext={x * 10 + "%"}
              onChange={(e) => mix(l, Number(e.target.value))}
            />
          </label>
          <div>
            CatBoost <b>{c * 10}%</b>
          </div>
          <div className="en-ribbon" aria-hidden="true">
            {[l, x, c].map((v, i) => (
              <i key={i} style={{ width: v * 10 + "%" }} />
            ))}
          </div>
        </div>
      </div>
      <div className="en-preview" aria-live="polite">
        <span>
          {active ? "配比" : "试配预览"} {l} ∶ {x} ∶ {c}
        </span>
        <strong>{val(avg(key))}</strong>
        <span>
          比等权 <Gain pair={["equal", key]} />
        </span>
      </div>
      <div className="work-actions">
        {!active && <button onClick={() => mix(l, x)}>比较这组配比</button>}
        <button onClick={() => choose(maxGrid, "equal")}>看网格最高点</button>
        <button onClick={() => choose("equal", "w_5_5")}>双模 → 三模</button>
      </div>
      <p>
        在同一份开发集反复试配会高估最佳组合。评估选权流程，请看下方每折单独选权的结果。
      </p>
    </section>
  );
}
export function Blend(panel: Panel) {
  return (
    <>
      <div className="work-columns mt-panes">
        <section className="worksheet">
          <div className="hc-kicker">03　/　概率加权平均</div>
          <h2>先看分歧，再决定要不要融合</h2>
          <p>
            用固定的三组标准 320
            轮预测。双模各占一半，与其中较强的单模比。三模各占三分之一，与三者中最强的单模比。最后看折内选权能否超过等权。
          </p>
          <Choices panel={panel} items={blends.map((k) => [reference(k), k])} />
          <div className="mt-hint">
            <b>为什么不能只看相关系数？</b>
            {data.pairs.map((row) => (
              <p key={row.a + row.b}>
                {names[row.a]} × {names[row.b]}　{row.correlation.toFixed(4)}
                <br />
                预测概率平均相差 {(row.difference * 100).toFixed(2)} 个百分点
              </p>
            ))}
            <p>
              以上为折外概率的 Pearson
              相关系数。分歧既可能纠正排序，也可能带来噪声，最终看相同验证折上的增量。
            </p>
          </div>
        </section>
        <Grid {...panel} />
      </div>
      <section className="worksheet mt-extra">
        <div className="between">
          <h2>每次藏起一折，权重还稳定吗？</h2>
          <div className="work-actions">
            <button
              aria-pressed={panel.pair[1] === "weighted"}
              onClick={() => panel.choose("weighted", "equal")}
            >
              折内选权 vs 等权
            </button>
          </div>
        </div>
        <p>
          每个外折先在剩余四折的内层 OOF 上，从 66 个配比和三等分里选出 AUC
          最高的一组，再把它用在外折。点击一行查看这次外折表现。
        </p>
        <div className="mt-matrix en-weights">
          <div>
            <span>外折</span>
            <span>LightGBM / XGBoost / CatBoost</span>
            <span>外折 AUC</span>
            <span>比等权</span>
          </div>
          {data.meta.map((row, i) => {
            const delta = runs.weighted.folds[i] - runs.equal.folds[i];
            return (
              <button
                key={i}
                onClick={() => panel.setFold(i + 1)}
                aria-pressed={i + 1 === panel.fold}
              >
                <span>折 {i + 1}</span>
                <span>
                  {row.weights
                    .map((x) => (x === 1 / 3 ? "⅓" : Math.round(x * 100) + "%"))
                    .join(" / ")}
                </span>
                <span>{val(runs.weighted.folds[i])}</span>
                <b className={tint(delta)}>{signed(delta)}</b>
              </button>
            );
          })}
        </div>
        <p>
          折 {panel.fold} 的权重来自另外 {num(data.meta[panel.fold - 1].n)}{" "}
          笔申请，内层选权 AUC 为 {val(data.meta[panel.fold - 1].innerAuc)}
          。外层只用剩出的 {num(data.validation[panel.fold - 1])}{" "}
          笔打分。两个分数来自不同样本，不能直接相减计算增益。
        </p>
      </section>
    </>
  );
}
const explanations: Record<string, string> = {
  logistic:
    "将三列概率裁剪到安全范围，再转成 logit 交给带 L2 正则的逻辑回归。允许系数为负，也允许整体校准概率。",
  income:
    "先对收入做 log1p，再用本次内层训练数据算均值和标准差。保持逻辑回归不变，检查多给一列是否有价值。",
  trees:
    "让浅层树学习不同分数区间的交互。60 棵 ExtraTrees，深度上限 4，每片叶子至少 1,000 笔。过强的约束可能损失排序细节。",
  trees_income:
    "在浅层树的三列概率旁加入标准化对数收入。收入已经给过基模型，这一步检验二层直接读取它是否有帮助。",
  mixed:
    "把折内选权、三列逻辑回归和加收入的浅层树再次等权平均。检查一条偏弱的分支是否拖累整体。",
};
export function Stack(panel: Panel) {
  const {
    pair: [, k],
    fold,
    setFold,
  } = panel;
  const row = data.meta[fold - 1],
    others = [1, 2, 3, 4, 5].filter((i) => i !== fold);
  const model = k === "income" ? row.income : row.logistic;
  return (
    <div className="work-columns mt-panes">
      <section className="worksheet">
        <div className="hc-kicker">04　/　让模型学习如何组合</div>
        <h2>二层学习器能超过简单平均吗？</h2>
        <p>
          原始输入固定为三列折外概率。先换二层模型，再单独加回收入。每行标出了增益所用的对照。
        </p>
        <Choices
          panel={panel}
          items={stacks.map((id) => [reference(id), id])}
        />
        <div className="mt-hint">
          <b>{title(k)}</b>
          <p>{explanations[k]}</p>
        </div>
        {(k === "income" || k === "logistic") && (
          <div className="en-formula">
            <b>外折 {fold} 用的回归方程</b>
            <p>
              logit(p) = {model.intercept.toFixed(3)}{" "}
              {model.coefficients.map((w, i) => (
                <span key={i}>
                  {w >= 0 ? " + " : " − "}
                  {Math.abs(w).toFixed(3)} ×{" "}
                  {["logit(L)", "logit(X)", "logit(C)", "标准化对数收入"][i]}
                </span>
              ))}
            </p>
            <p>
              用 sigmoid 还原概率。L、X、C 顺序对应
              LightGBM、XGBoost、CatBoost。这里的系数无需相加为 1。
            </p>
          </div>
        )}
      </section>
      <section className="worksheet">
        <div className="hc-kicker">折外预测　/　跟着一折走</div>
        <h2>验证折的标签会流向哪里？</h2>
        <div
          className="work-actions mt-tabs"
          role="group"
          aria-label="选择外层验证折"
        >
          {data.validation.map((_, i) => (
            <button
              key={i}
              aria-pressed={i + 1 === fold}
              onClick={() => setFold(i + 1)}
            >
              折 {i + 1}
            </button>
          ))}
        </div>
        <div className="en-process">
          <div>
            <b>① 留出折 {fold}</b>
            <p>
              {num(data.validation[fold - 1])} 笔只用于最终验证。其余{" "}
              {num(row.n)} 笔生成二层训练集。
            </p>
          </div>
          <div>
            <b>② 拼出四块内层 OOF</b>
            <p>每行用三折训练三种模型，给另一折生成三列预测。</p>
            {others.map((j) => (
              <div className="en-fold" key={j}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <span
                    key={i}
                    data-status={
                      i === fold ? "hold" : i === j ? "predict" : "fit"
                    }
                  >
                    {i} {i === fold ? "隔离" : i === j ? "预测" : "训练"}
                  </span>
                ))}
              </div>
            ))}
          </div>
          <div>
            <b>③ 在四块预测上训练二层</b>
            <p>
              拼回原行顺序，用这四折的标签训练。三种基模型再用{" "}
              {others.join("、")} 折重训，预测折 {fold}，交给已固定的二层模型。
            </p>
          </div>
          <div>
            <b>④ 只在这里打开折 {fold} 的标签</b>
            <p>
              {title(k)} 的 AUC 为 {val(runs[k].folds[fold - 1])}，相对{" "}
              {title(panel.pair[0])} 变化{" "}
              {signed(compare(panel.pair).diffs[fold - 1])}。
            </p>
          </div>
        </div>
        <p>
          若直接切分一份全局 OOF
          再训练二层，产生二层训练行的模型可能见过当前验证折的标签。这里每次同时排除外折和被预测的内折。
        </p>
      </section>
    </div>
  );
}

export function Top(panel: Panel) {
  return (
    <div className="work-columns mt-panes">
      <section className="worksheet">
        <div className="hc-kicker">05　/　冠军 Home Aloan</div>
        <h2>从 90 多路预测到三路平均</h2>
        <p>
          原队每天合并成员的预测。学习时先把每一列当作一名独立参赛者交出的答案，逐层追问它能补谁的错。
        </p>
        <div className="en-process">
          <div>
            <b>基模型 → 第一批堆叠器</b>
            <p>
              90 多路预测交给神经网络、XGBoost、LightGBM
              和线性爬山搜索。团队提到，部分单模较弱的神经网络也有助于稳定交叉验证与榜单表现的关系。
            </p>
          </div>
          <div>
            <b>中间预测 → 再次堆叠</b>
            <p>
              下一层使用神经网络、ExtraTrees 和爬山搜索。Phil 的树只读入 7
              路中间预测和原始收入 AMT_INCOME_TOTAL，用深度 4、每叶至少 1,000
              笔限制复杂度。
            </p>
          </div>
          <div>
            <b>最后三路 → 等权平均</b>
            <p>
              本站把网络和爬山搜索替换成逻辑回归和网格选权，浅树直接读三列基模型预测与变换后的收入。三路等权仅检验这一思路。原队多层结构和榜单成绩没有在这里复现。
            </p>
          </div>
        </div>
        <a
          className="text-link"
          href={source.first}
          target="_blank"
          rel="noreferrer"
        >
          冠军原文 · Ensembling <ArrowUpRight />
        </a>
        <h3>亚军 ikiri_DS 怎样选权？</h3>
        <p>
          成员 RK 在 Blending 段落提到用改进的 Powell 方法直接优化二层
          AUC。本站只在内层搜索非负且和为 1 的 67
          组候选，便于手算和复核。两种方法的搜索范围和算法不同。
        </p>
        <a
          className="text-link"
          href={source.second}
          target="_blank"
          rel="noreferrer"
        >
          亚军原文 · RK <ArrowUpRight />
        </a>
      </section>
      <section className="worksheet">
        <div className="hc-kicker">本站复盘　/　五折实测</div>
        <h2>哪一步值回训练成本？</h2>
        <p>
          下表每一行都是一次独立对照。差值按各自的起点计算，不能把不同分支的增量相加。
        </p>
        <Choices
          panel={panel}
          items={[
            ["lgb_160", "lgb_320"],
            ["lgb_320", best],
            [best, "w_5_5"],
            ["w_5_5", "equal"],
            ["equal", "weighted"],
            ["weighted", "logistic"],
            ["trees", "trees_income"],
            ["equal", "mixed"],
          ]}
        />
        <div className="mt-hint">
          <b>两条值得复验的结论</b>
          <p>
            15 组单模里 {title(bestTuned)} 最高，AUC 为 {val(avg(bestTuned))}。
            加上 LightGBM，五折都改善。再加 CatBoost 只有 3 折改善，Log Loss
            还略有上升。算力有限时，先保留双模。
          </p>
          <p>
            逻辑回归比折内选权只多 <Gain pair={["weighted", "logistic"]} />
            ，仅 2 折更好。 三路再平均虽比等权提高了 AUC，Log Loss
            却变差。若关心概率质量，优先复验逻辑回归。
          </p>
        </div>
      </section>
    </div>
  );
}
