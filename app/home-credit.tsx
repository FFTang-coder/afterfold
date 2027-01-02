import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookMarked,
  Check,
  ChevronDown,
  Download,
  FolderOpen,
  RotateCcw,
} from "lucide-react";
import { basePath, type View, type Visit } from "./catalog";
import type { Journal } from "./learning";
import { MethodTags } from "./lookup";
import { mean } from "./practice-metrics";
import { download } from "./journal";
import {
  source,
  course,
  competition,
  models,
  names,
  ids,
  chapters,
  keys,
  starts,
  best,
  type Chapter,
  type Model,
  type Pair,
  pct,
  num,
  val,
  signed,
  tint,
  params,
  runMean,
  contrast,
  blocks,
  tuning,
  removals,
} from "./home-credit-data";
import Diagnostics from "./home-credit-errors";

type Choose = (pair: Pair) => void;
type PanelProps = { pair: Pair; choose: Choose };
const reference: Record<Model, Model> = {
  base: "base",
  ratio: "base",
  scores: "ratio",
  full: "scores",
  leaves: "full",
  leaf_min: "full",
  rounds: "full",
  rate: "rounds",
  no_ratio: "full",
  no_scores: "full",
  clean: "scores",
  xgb_base: "base",
  xgb: "xgb_base",
  blend: "xgb",
};

function Ledger({ pair, choose }: PanelProps) {
  const [sort, order] = useState("实验顺序");
  const rows = ids.map((id) => ({
    id,
    from: reference[id],
    ...contrast([reference[id], id]),
  }));
  if (sort === "AUC 最高") rows.sort((a, b) => runMean(b.id) - runMean(a.id));
  if (sort === "提升最大") rows.sort((a, b) => b.gain - a.gain);
  if (sort === "退步最多") rows.sort((a, b) => a.gain - b.gain);
  function exportTable() {
    const table = [
      [
        "方案",
        "对照",
        "输入列数",
        "折均AUC",
        "AUC变化",
        "改善折数",
        "OOF AUC",
        "OOF Log Loss",
        "折1",
        "折2",
        "折3",
        "折4",
        "折5",
        "参数",
      ],
      ...rows.map(({ id, from, gain, wins }) => [
        names[id],
        names[from],
        models[id].features,
        runMean(id),
        gain,
        wins,
        models[id].overall.auc,
        models[id].overall.loss,
        ...models[id].folds,
        params(id),
      ]),
    ];
    download(
      "afterfold-home-credit-results.csv",
      "\uFEFF" +
        table
          .map((row) =>
            row
              .map((v) => '"' + String(v).replaceAll('"', '""') + '"')
              .join(","),
          )
          .join("\r\n"),
      "text/csv",
    );
  }
  return (
    <details className="hc-ledger">
      <summary>查看全部 {rows.length} 套实验</summary>
      <div className="between">
        <p>
          每行与标明的对照比较。去掉特征时，负值表示删列后退步。点击一行查看逐折结果。
        </p>
        <div className="work-actions">
          <select
            aria-label="实验排序"
            value={sort}
            onChange={(e) => order(e.target.value)}
          >
            {["实验顺序", "AUC 最高", "提升最大", "退步最多"].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <button onClick={exportTable}>
            <Download />
            汇总 CSV
          </button>
        </div>
      </div>
      <div className="hc-summary hc-caption">
        <span>方案与对照</span>
        <span>输入列</span>
        <span>折均 AUC</span>
        <span>Δ AUC</span>
        <span>改善折数</span>
        <span>Log Loss</span>
      </div>
      {rows.map(({ id, from, gain, wins }) => (
        <button
          className="hc-summary"
          key={id}
          aria-pressed={same(pair, [from, id])}
          onClick={() => {
            choose([from, id]);
            document.getElementById("hc-lesson")?.scrollIntoView();
          }}
        >
          <span>
            <b>{names[id]}</b>
            <span>{id === from ? "起点" : "对照 · " + names[from]}</span>
          </span>
          <span>{models[id].features}</span>
          <span>{val(runMean(id))}</span>
          <b className={tint(gain)}>{id === from ? "—" : signed(gain)}</b>
          <span>{id === from ? "—" : wins + "/5"}</span>
          <span>{val(models[id].overall.loss)}</span>
        </button>
      ))}
    </details>
  );
}
const same = ([a, b]: Pair, [c, d]: Pair) => a === c && b === d;
const files = [
  ["home-credit.ipynb", "分步 Notebook"],
  ["train.py", "训练脚本"],
  ["requirements.txt", "依赖清单"],
  ["history.py", "征信扩展"],
];
function Reference({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} className="text-link" target="_blank" rel="noreferrer">
      {label}
      <ArrowUpRight />
    </a>
  );
}

function Comparison({ pair, choose }: PanelProps) {
  const [open, set] = useState(false);
  const { diffs, gain, wins, sd } = contrast(pair);
  const max = Math.max(...diffs.map(Math.abs), 0.000001);
  return (
    <section className="hc-compare" aria-label="五折实验对照">
      <div className="hc-headline">
        {pair.map((id, i) => (
          <label key={i}>
            <span>{i ? "候选" : "对照"} · 五折 AUC</span>
            <strong>{val(runMean(id))}</strong>
            <select
              aria-label={i ? "候选模型" : "对照模型"}
              value={id}
              onChange={(e) => {
                const other = e.target.value as Model;
                choose(i ? [pair[0], other] : [other, pair[1]]);
              }}
            >
              {ids.map((k) => (
                <option value={k} key={k}>
                  {names[k]}
                </option>
              ))}
            </select>
          </label>
        ))}
        <div aria-live="polite">
          <span>平均提升</span>
          <strong className={tint(gain)}>{signed(gain)}</strong>
          <span>{wins} / 5 折改善</span>
        </div>
        <div className="hc-spark">
          <span>逐折 AUC 变化</span>
          <div>
            {diffs.map((d, i) => (
              <span
                key={i}
                className={tint(d)}
                title={"第 " + (i + 1) + " 折 " + signed(d)}
              >
                <i
                  style={{
                    height: (Math.abs(d) / max) * 48 + "%",
                    bottom: (d < 0 ? 50 + (d / max) * 48 : 50) + "%",
                  }}
                />
              </span>
            ))}
          </div>
          <button
            className="text-link"
            aria-expanded={open}
            onClick={() => set(!open)}
          >
            {open ? "收起" : "逐折明细"}
            <ChevronDown />
          </button>
        </div>
      </div>
      {open && (
        <div className="hc-breakdown">
          {pair.map((id, i) => (
            <p key={i}>
              <b>{i ? "候选" : "对照"}</b>　{names[id]} · {params(id)}
            </p>
          ))}
          <div className="hc-line hc-caption">
            <span>验证折</span>
            <span>对照 AUC</span>
            <span>候选 AUC</span>
            <span>差值</span>
          </div>
          {diffs.map((d, i) => (
            <div key={i} className="hc-line">
              <span>第 {i + 1} 折</span>
              <span>{val(models[pair[0]].folds[i])}</span>
              <span>{val(models[pair[1]].folds[i])}</span>
              <b className={tint(d)}>{signed(d)}</b>
            </div>
          ))}
          <p>
            配对差值标准差 {val(sd)}。训练集有重合，各折并非独立重复。上方是五折
            AUC 的算术平均，误差页另报合并折外 AUC。
          </p>
        </div>
      )}
    </section>
  );
}

function Options({
  rows,
  pair,
  choose,
}: { rows: { pair: Pair; label: string }[] } & PanelProps) {
  return (
    <div className="hc-options">
      {rows.map((row) => {
        const { gain, wins } = contrast(row.pair);
        return (
          <button
            key={row.pair.join("-")}
            aria-pressed={same(pair, row.pair)}
            onClick={() => choose(row.pair)}
          >
            <span>
              {row.label}
              <small>{wins}/5 折改善</small>
            </span>
            <b className={tint(gain)}>{signed(gain)}</b>
            <ArrowRight />
          </button>
        );
      })}
    </div>
  );
}

function Gains({ id }: { id: Model }) {
  const gain = Object.entries(models[id].importance).slice(0, 5);
  if (!gain.length)
    return <p>等权融合只组合两列预测，没有独立的树分裂增益。</p>;
  return (
    <>
      <h3>{names[id]} · 前五项分裂增益</h3>
      <div className="hc-gains">
        {gain.map(([key, v]) => (
          <div key={key}>
            <code>{key}</code>
            <span>
              <i style={{ width: (v / gain[0][1]) * 100 + "%" }} />
            </span>
            <b>{pct(v)}</b>
          </div>
        ))}
      </div>
      <p className="work-muted">
        按五折训练树的总增益归一化。条长相对第一项，百分比是全部特征中的份额。泛化贡献需要删列重训验证。
      </p>
    </>
  );
}

function Baseline({ pair, choose }: PanelProps) {
  const d = course.data;
  return (
    <div className="work-columns">
      <section className="worksheet">
        <div className="hc-kicker">01　/　数据检查</div>
        <h2>先定义一行和一次预测</h2>
        <p>
          每行一笔申请。在申请时预测未来出现还款困难的概率。TARGET = 1 共{" "}
          {num(d.positive)} 笔，占 {pct(d.positive / d.rows)}。申请号去重后仍为{" "}
          {num(d.unique)} 笔，只用于对齐行。
        </p>
        <div className="hc-audit">
          {Object.entries(d.missing)
            .slice(0, 3)
            .map(([k, v]) => (
              <div key={k}>
                <code>{k}</code>
                <b>{pct(v / d.rows)}</b>
                <span>缺失</span>
              </div>
            ))}
        </div>
        <p>
          22 个数值字段包含三个外部评分原值。7
          个类别字段在各训练折建立词典，未见类别保留缺失。另设一列标记工作天数异常。
        </p>
        <pre>DAYS_EMPLOYED == 365243 → NaN{"\n"}employment_unknown = 1</pre>
        <p>
          这个编码出现 {num(d.sentinel)}{" "}
          次。保留异常标记，避免把它当作真实工龄。
        </p>
        <details className="hc-detail">
          <summary>切分与指标如何定义</summary>
          <p>
            按申请号排序，种子 {course.seed}。分层保留 {num(course.holdout)}{" "}
            笔做一次检验，其余 {num(course.dev)}{" "}
            笔分层五折。每轮复用相同折号，验证规模分别是{" "}
            {course.validation.join("、")}。不对样本重采样。
          </p>
          <p>
            ROC AUC 衡量随机一对正负样本中正例排得更高的概率，并列计半。Log Loss
            越小，惩罚高置信错判后的概率表现越好。
          </p>
          <p>
            此处假设申请之间独立。缺少可靠的客户分组标识和绝对申请日期，无法验证跨客户隔离或时间外泛化。比赛测试集未参与任何计算。
          </p>
        </details>
      </section>
      <section className="worksheet">
        <div className="hc-kicker">02　/　模型起点</div>
        <h2>先用相同的 30 列建模</h2>
        <p>
          点击对照可替换上方两套配置。第一项同时改变算法和参数，用来比较两个可运行的起点。后两项固定模型，只加特征。
        </p>
        <Options
          rows={[
            { pair: ["base", "xgb_base"], label: "LightGBM → XGBoost" },
            { pair: ["base", "scores"], label: "LightGBM · 30 → 42 列" },
            { pair: ["xgb_base", "xgb"], label: "XGBoost · 30 → 42 列" },
          ]}
          pair={pair}
          choose={choose}
        />
        <Gains id="base" />
        <div className="hc-resources">
          <Reference href={source.data} label="OpenML #45567" />
          <Reference href={source.contest} label="原赛数据说明" />
        </div>
      </section>
    </div>
  );
}

function Features({ pair, choose }: PanelProps) {
  const row = blocks.find((b) => same(b.pair, pair));
  return (
    <div className="work-columns">
      <section className="worksheet">
        <h2>三次加法，哪一步最有用？</h2>
        <p>
          固定 LightGBM 为 15 叶、每叶最少 100 行、学习率 0.06、160
          轮。每次只增加一组输入。点击一行查看定义和训练结果。
        </p>
        <Options
          rows={blocks.map((b, i) => ({
            pair: b.pair,
            label:
              "0" +
              (i + 1) +
              "　" +
              b.short +
              " · " +
              models[b.pair[0]].features +
              " → " +
              models[b.pair[1]].features +
              " 列",
          }))}
          pair={pair}
          choose={choose}
        />
        <Gains id={pair[1]} />
      </section>
      <section className="worksheet">
        {row ? (
          <>
            <div className="hc-kicker">
              {row.short}　/　{row === blocks[1] ? "本站实验" : "冠军思路改写"}
            </div>
            <h2>{row.title}</h2>
            <p>{row.why}</p>
            <pre>{row.formula}</pre>
            <p>{row.what}</p>
            <div className="lesson-tip">
              <b>怎么解释结果</b>
              <p>{row.check}</p>
              <p>
                合并折外 Log Loss 从 {val(models[pair[0]].overall.loss)} 到{" "}
                {val(models[pair[1]].overall.loss)}。
              </p>
            </div>
            {row !== blocks[1] && (
              <Reference
                href={source.first}
                label="冠军复盘 · Phil 的特征清单"
              />
            )}
          </>
        ) : (
          <Custom pair={pair} />
        )}
      </section>
    </div>
  );
}

function Custom({ pair }: Pick<PanelProps, "pair">) {
  return (
    <>
      <h2>自选对照</h2>
      <p>当前组合由上方选择。点击实验列表中的一项，可回到单因素对照。</p>
      {pair.map((id, i) => (
        <div className="lesson-tip" key={i}>
          <b>{names[id]}</b>
          <p>{params(id)}</p>
        </div>
      ))}
    </>
  );
}

function Tuning({ pair, choose }: PanelProps) {
  const row = tuning.find((r) => same(pair, r.pair));
  return (
    <div className="work-columns">
      <section className="worksheet">
        <h2>一次改变一个参数</h2>
        <p>
          下列试验复用同一批折外样本。固定轮数训练，不用外层验证折做早停。比较时同时检查训练和验证的变化。
        </p>
        <Options rows={tuning} pair={pair} choose={choose} />
        <p>
          想尝试早停时，应在外层训练折内另留监控集。外层验证行只用来评估最终选择。
        </p>
      </section>
      <section className="worksheet">
        <h2>{row?.label ?? "自选配置"}</h2>
        <p>
          {row?.target ??
            "任意组合可能同时改变特征和参数。选择单项实验可隔离因素。"}
        </p>
        {pair.map((id, i) => {
          const run = models[id],
            train = run.train.length ? mean(run.train) : null;
          return (
            <div key={i} className="hc-fit">
              <h3>
                {i ? "候选" : "对照"} · {names[id]}
              </h3>
              <p>{params(id)}</p>
              <div className="hc-audit">
                <div>
                  <span>训练 AUC</span>
                  <b>{train ? val(train) : "—"}</b>
                </div>
                <div>
                  <span>验证 AUC</span>
                  <b>{val(runMean(id))}</b>
                </div>
                <div>
                  <span>拟合差距</span>
                  <b>{train ? val(train - runMean(id)) : "—"}</b>
                </div>
              </div>
            </div>
          );
        })}
        <p className="work-muted">
          差距为训练折平均 AUC 减验证折平均
          AUC。差距变大时，结合验证分数、最差折与模型开销一起判断。融合未单独计算训练
          AUC。
        </p>
      </section>
    </div>
  );
}

function Ablation({ pair, choose }: PanelProps) {
  const row = removals.find((r) => same(pair, r.pair));
  return (
    <div className="work-columns">
      <section className="worksheet">
        <h2>删掉一组，重新训练</h2>
        <p>
          收益统一为「有该组 AUC − 无该组
          AUC」。负值表示去掉它反而更好。前三行都在完整的 43 列、160
          轮模型上做消融。
        </p>
        <Options
          pair={pair}
          choose={choose}
          rows={removals.map((r) => ({ pair: r.pair, label: r.short }))}
        />
        <div className="lesson-tip">
          <b>{row?.short ?? "自选对照"}</b>
          <p>{row?.note ?? "从列表选择一组，查看移除后仍然保留的依赖关系。"}</p>
        </div>
      </section>
      <section className="worksheet">
        <h2>重要性第一，为什么还会掉分？</h2>
        <p>
          500 近邻在完整模型中占 {pct(models.full.importance.neighbor_rate)}{" "}
          的分裂增益。移除它后，五折 AUC 从 {val(runMean("full"))} 变为{" "}
          {val(runMean("scores"))}。
        </p>
        <p>
          近邻均值会汇总已有的评分和金额信号。缺失填补、邻居数量和训练折内样本量都可能影响结果。当前消融能确认方向，不能区分这些原因。
        </p>
        <Gains id="full" />
        <button
          className="text-link"
          onClick={() => choose(["scores", "full"])}
        >
          查看近邻的逐折对照
          <ArrowRight />
        </button>
      </section>
    </div>
  );
}

function Top({ pair, choose, visit }: PanelProps & { visit: Visit }) {
  const hold = course.final;
  return (
    <>
      <div className="work-columns">
        <section className="worksheet">
          <div className="hc-kicker">01　/　冠军团队 Home Aloan</div>
          <h2>从相似申请到多层融合</h2>
          <p>
            团队使用分层五折，结合多张历史表、不同特征集合与多类模型。Phil
            使用三项外部评分和贷款年金比寻找 500
            个近邻。团队还使用了二层神经网络、ExtraTrees
            等模型，并尝试把少量原始特征带入更高层。
          </p>
          <p>
            本站用主表验证近邻思路，另取两套相同 42
            列的模型作固定等权融合。它们共享折号，直接平均正例概率，没有训练二层模型。
          </p>
          <Options
            pair={pair}
            choose={choose}
            rows={[
              { pair: ["scores", "full"], label: "在主表验证 500 近邻" },
              { pair: ["clean", "xgb"], label: "两种树模型 · 42 列" },
              { pair: ["xgb", "blend"], label: "单模到等权融合" },
            ]}
          />
          <Reference href={source.first} label="冠军原文 · 特征与模型分工" />
        </section>
        <section className="worksheet">
          <div className="hc-kicker">02　/　亚军团队 ikiri_DS</div>
          <h2>先对齐粒度，再尝试时间窗</h2>
          <p>
            Onodera
            负责特征工程。主表构造差值和比率，历史申请与征信等表按全量及近
            1、2、3 年聚合，并保留首末记录。成员 Maxwell
            在团队复盘中自述，主表和征信的元特征带来约 0.003
            的私榜增量。这个数字只对应作者自己的对照。
          </p>
          <ol className="hc-steps">
            <li>
              <b>限定可见历史</b>
              　示例只用申请日前已授信、已更新的征信记录，排除未知时间。
            </li>
            <li>
              <b>按申请聚合</b>
              　计算征信笔数、借款距今均值、最近借款距今、平均债务、负债余额占授信总额的比例。
            </li>
            <li>
              <b>左连接后重训</b>　断言主表行数不变，先加全历史，再加近 365
              天。无历史只将笔数填零。
            </li>
          </ol>
          <p className="work-muted">
            已用真实征信表重跑 history.py 的五列示例。主表折均 AUC 为
            0.76083，加全历史后为 0.76352，再加近一年为
            0.76501。多表课改用六列征信特征，单独列出消融结果。
          </p>
          <div className="hc-resources">
            <button
              className="text-link"
              onClick={() =>
                visit({
                  work: "home-credit-multi",
                  step: "windows",
                  config: "year1",
                })
              }
            >
              查看六表时间窗 <ArrowRight />
            </button>
            <Reference href={source.second} label="亚军复盘" />
            <Reference href={source.code} label="Onodera 源码" />
          </div>
        </section>
      </div>
      <section className="worksheet hc-final">
        <div>
          <div className="hc-kicker">独立检验　/　固定结果</div>
          <h2>{num(course.holdout)} 笔留出申请上的结果</h2>
          <p>
            从 {ids.length} 套配置中按五折平均 AUC
            取最高者，再用全部开发行重训它和基线。此处只检验了这两套方案，改变上方对照不会重新挑选。留出集来自训练表，与
            Kaggle 私榜不同。
          </p>
        </div>
        <div>
          <div className="hc-line hc-caption">
            <span>方案</span>
            <span>AUC ↑</span>
            <span>Log Loss ↓</span>
            <span>Brier ↓</span>
          </div>
          {[hold.baseline, hold.candidate].map((run, i) => (
            <div className="hc-line" key={i}>
              <b>{i ? names[best] : "基线"}</b>
              <span>{val(run.auc)}</span>
              <span>{val(run.loss)}</span>
              <span>{val(run.brier)}</span>
            </div>
          ))}
          <p>
            留出 AUC 提升{" "}
            <b className="better">
              {signed(hold.candidate.auc - hold.baseline.auc)}
            </b>
            。融合相对 XGBoost 的开发集提升只有{" "}
            {signed(contrast(["xgb", "blend"]).gain)}
            ，没有独立证据证明它优于该单模。
          </p>
        </div>
      </section>
    </>
  );
}

const methods: Record<Chapter, string[]> = {
  baseline: ["stratified", "lgb", "xgb"],
  features: ["ratio", "target", "leakage"],
  tuning: ["tuning", "early-stop"],
  ablation: ["ablation", "selection"],
  errors: ["oof", "residual", "drift"],
  top: ["aggregate", "blend", "stack"],
};
export default function HomeCredit({
  view,
  replace,
  visit,
  journal,
}: {
  view: View;
  replace: Visit;
  visit: Visit;
  journal: Journal;
}) {
  const step: Chapter =
    view.step && Object.hasOwn(chapters, view.step)
      ? (view.step as Chapter)
      : "baseline";
  const pair: Pair =
    view.against &&
    view.config &&
    Object.hasOwn(names, view.against) &&
    Object.hasOwn(names, view.config)
      ? [view.against as Model, view.config as Model]
      : starts[step];
  const [a, b] = pair;
  const pos = keys.indexOf(step);
  const delta = contrast(pair);
  function jump(to: Chapter, values: Pair = starts[to]) {
    replace({
      work: "home-credit",
      step: to,
      against: values[0],
      config: values[1],
    });
    if (to !== step)
      document.getElementById("hc-lesson")?.scrollIntoView({ block: "start" });
  }
  const choose: Choose = (values) => jump(step, values);
  const key = competition + "/hc5/" + step + "/" + a + "/" + b;
  const saved = journal.has(key);
  function save() {
    if (saved) {
      visit({ study: "trials", trial: key });
      return;
    }
    journal.add(key, competition, {
      title:
        "Home Credit · " + chapters[step] + " · " + names[a] + " → " + names[b],
      change:
        "候选为 " +
        params(b) +
        "。使用 OpenML #45567 训练主表，随机种子 " +
        course.seed +
        "。",
      baseline: params(a) + "。分层五折平均 AUC " + val(runMean(a)) + "。",
      measure:
        "固定折号，逐折 AUC 差值为 " +
        delta.diffs.map(signed).join("、") +
        "。",
      result:
        "候选 AUC " +
        val(runMean(b)) +
        "，提升 " +
        signed(delta.gain) +
        "，" +
        delta.wins +
        "/5 折改善。合并折外 Log Loss 从 " +
        val(models[a].overall.loss) +
        " 到 " +
        val(models[b].overall.loss) +
        "。",
    });
  }
  const props = { pair, choose };
  return (
    <div className="hc">
      <section className="hc-cover">
        <div>
          <div className="hc-kicker">
            KAGGLE　/　HOME CREDIT DEFAULT RISK　·　2018
          </div>
          <h2>从申请主表到高分方案</h2>
          <p>
            用 {num(course.data.rows)}{" "}
            笔真实申请，检验一组特征能否改善还款风险排序。
          </p>
          <div className="hc-resources">
            <button
              className="text-link"
              onClick={() => visit({ work: "home-credit-multi" })}
            >
              继续多表实战 <ArrowRight />
            </button>
            <button
              className="text-link"
              onClick={() => visit({ read: competition })}
            >
              同场方案研读 <ArrowUpRight />
            </button>
            <Reference href={source.data} label="OpenML 研究主表" />
          </div>
        </div>
        <div
          className="hc-art"
          style={{ backgroundImage: "url(" + basePath + "/art/card-1.webp)" }}
        />
      </section>
      <div
        className="hc-route"
        id="hc-lesson"
        role="group"
        aria-label="研习步骤"
      >
        {keys.map((k, i) => (
          <button
            key={k}
            aria-pressed={step === k}
            onClick={() => {
              if (k !== step) jump(k, k === "errors" ? pair : starts[k]);
            }}
          >
            <i>0{i + 1}</i>
            {chapters[k]}
          </button>
        ))}
      </div>
      <Comparison {...props} />
      <div className="between hc-bar">
        <span>本站主表实测 · {num(course.dev)} 笔开发样本 · 固定分层五折</span>
        <div className="work-actions">
          {!same(pair, starts[step]) && (
            <button onClick={() => choose(starts[step])}>
              <RotateCcw />
              重置本节
            </button>
          )}
          {step !== "errors" && (
            <button onClick={() => jump("errors", pair)}>
              分析这组误差
              <ArrowRight />
            </button>
          )}
          <button disabled={a === b && !saved} onClick={save}>
            {saved ? (
              <>
                <Check />
                已保存 · 查看记录
              </>
            ) : (
              <>
                <BookMarked />
                保存对照
              </>
            )}
          </button>
        </div>
      </div>
      <Ledger {...props} />
      {step === "baseline" ? (
        <Baseline {...props} />
      ) : step === "features" ? (
        <Features {...props} />
      ) : step === "tuning" ? (
        <Tuning {...props} />
      ) : step === "ablation" ? (
        <Ablation {...props} />
      ) : step === "errors" ? (
        <Diagnostics {...props} />
      ) : (
        <Top {...props} visit={visit} />
      )}
      <div className="between hc-bottom">
        <MethodTags ids={methods[step]} visit={visit} />
        <button
          className="text-link"
          onClick={() =>
            jump(
              keys[(pos + 1) % keys.length],
              step === "ablation" ? pair : undefined,
            )
          }
        >
          {pos === keys.length - 1
            ? "回到基线"
            : "下一步 · " + chapters[keys[pos + 1]]}
          <ArrowRight />
        </button>
      </div>
      <details className="worksheet hc-download">
        <summary>
          <FolderOpen />
          本地复现与数据来源 <ChevronDown />
        </summary>
        <p>
          Python 3.13 · LightGBM {course.lightgbm} · XGBoost {course.xgboost} ·
          种子 {course.seed}。主表来自 OpenML
          #45567，网页只提供汇总结果。请准备有权使用的 hcdr_main.pq 或
          application_train.csv，并在本地运行。
        </p>
        <div className="hc-resources">
          {files.map(([file, name]) => (
            <a
              className="text-link"
              download
              key={file}
              href={basePath + "/home-credit/" + file}
            >
              <Download />
              {name}
            </a>
          ))}
        </div>
        <pre>
          {
            "python3 -m pip install -r requirements.txt\npython3 train.py --input hcdr_main.pq --output output/home-credit/run"
          }
        </pre>
        <p>
          生成的 comparison-1.csv 至 comparison-5.csv
          每份对应一折。可在合成信贷练习的误差页切换到自己的 CSV，或在 Notebook
          中查看全量错例。锁定配置后，脚本加 --final 才计算留出分数。
        </p>
        <div className="hc-resources">
          <button
            className="text-link"
            onClick={() => visit({ work: "credit", step: "errors" })}
          >
            打开本地 CSV 分析
            <ArrowRight />
          </button>
          <Reference href={source.rules} label="原赛规则" />
        </div>
      </details>
    </div>
  );
}
