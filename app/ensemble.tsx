import {
  ArrowRight,
  ArrowUpRight,
  BookMarked,
  Check,
  ChevronDown,
  Download,
  FolderOpen,
} from "lucide-react";
import { basePath, type View, type Visit } from "./catalog";
import { competition, source, num, pct } from "./credit-shared";
import type { Journal } from "./learning";
import { Single, Tuning, Blend, Stack, Top } from "./ensemble-panels";
import Example from "./ensemble-example";
import {
  val,
  signed,
  tint,
  accepts,
  data,
  work,
  chapters,
  steps,
  runs,
  ids,
  title,
  selection,
  describe,
  reference,
  avg,
  compare,
  exportRuns,
  type Pair,
  type Step,
} from "./ensemble-data";

const mirror = "https://www.kaggle.com/datasets/anggundwilestari/home-credit";
const bundle = basePath + "/home-credit/";
const groups = [
  ["单模调参", ids.filter((k) => runs[k].params)],
  [
    "常用融合",
    ids.filter(
      (k) =>
        !runs[k].params &&
        (!k.startsWith("w_") || ["w_5_5", "w_5_0", "w_0_5"].includes(k)),
    ),
  ],
  [
    "手动权重 · L / X / C",
    ids.filter(
      (k) => k.startsWith("w_") && !["w_5_5", "w_5_0", "w_0_5"].includes(k),
    ),
  ],
] as const;
function Comparison({
  pair,
  change,
}: {
  pair: Pair;
  change: (p: Pair) => void;
}) {
  const [a, b] = pair,
    d = compare(pair);
  const left = runs[a],
    right = runs[b];
  const scale = Math.max(...d.diffs.map(Math.abs), 1e-9);
  return (
    <section className="worksheet mt-result" id="en-compare">
      <div className="between">
        <h2>逐折对照</h2>
        <span className="work-muted">
          同一批 {num(data.dev)} 笔申请 · 分层五折 · 种子 {data.seed}
        </span>
      </div>
      <div className="mt-summary" aria-live="polite">
        {pair.map((id, i) => (
          <div key={i}>
            <span>{i ? "候选" : "对照"} · 折均 AUC</span>
            <strong>{val(avg(id))}</strong>
            <label className="en-select">
              <select
                aria-label={i ? "选择候选" : "选择对照"}
                value={id}
                onChange={(e) =>
                  change(i ? [a, e.target.value] : [e.target.value, b])
                }
              >
                {groups.map(([label, items]) => (
                  <optgroup key={label} label={label}>
                    {items.map((k) => (
                      <option value={k} key={k}>
                        {title(k)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          </div>
        ))}
        <div>
          <span>折均 AUC 变化 ↑</span>
          <strong className={tint(d.gain)}>{signed(d.gain)}</strong>
          <b>{d.wins}/5 折改善</b>
        </div>
        <div>
          <span>OOF Log Loss 变化 ↓</span>
          <strong className={tint(-d.loss)}>{signed(d.loss)}</strong>
          <b>
            {val(left.overall.loss)} → {val(right.overall.loss)}
          </b>
        </div>
      </div>
      <div className="mt-folds" aria-label="各折 AUC 变化">
        {d.diffs.map((v, i) => (
          <div key={i}>
            <small>折 {i + 1}</small>
            <div title={val(left.folds[i]) + " → " + val(right.folds[i])}>
              <i
                className={tint(v)}
                style={{
                  width: pct(Math.abs(v) / scale / 2),
                  left: pct(0.5 + Math.min(0, v) / scale / 2),
                }}
              />
            </div>
            <b className={tint(v)}>{signed(v)}</b>
          </div>
        ))}
      </div>
      <p>
        五个差值的标准差为 {val(d.sd)}
        。折间训练行有重叠，微小增益不一定能重现。上方可任意改选两组，表内权重顺序是
        LightGBM、XGBoost、CatBoost。
      </p>
      <details className="mt-diagnostics">
        <summary>展开五折明细与概率误差</summary>
        <div className="work-columns">
          <div>
            <div className="hc-line hc-caption">
              <span>验证折</span>
              <span>对照</span>
              <span>候选</span>
              <span>变化</span>
            </div>
            {d.diffs.map((v, i) => (
              <div className="hc-line" key={i}>
                <span>折 {i + 1}</span>
                <span>{val(left.folds[i])}</span>
                <span>{val(right.folds[i])}</span>
                <b className={tint(v)}>{signed(v)}</b>
              </div>
            ))}
          </div>
          <div>
            <div className="hc-line hc-caption">
              <span>全体 OOF</span>
              <span>对照</span>
              <span>候选</span>
              <span>变化</span>
            </div>
            {(["auc", "loss", "brier", "expected"] as const).map((k, i) => {
              const diff = right.overall[k] - left.overall[k];
              return (
                <div className="hc-line" key={k}>
                  <span>{["AUC ↑", "Log Loss ↓", "Brier ↓", "均值"][i]}</span>
                  <span>{val(left.overall[k])}</span>
                  <span>{val(right.overall[k])}</span>
                  <b className={i === 3 ? "" : tint(i ? -diff : diff)}>
                    {signed(diff)}
                  </b>
                </div>
              );
            })}
            <p>
              实际正例率 {pct(right.overall.positive / data.dev)}
              。均值是预测概率的平均值。Brier 是概率和标签的均方差。全体 OOF
              会跨折比较正负样本，和先在折内算 AUC 再取平均略有不同。
            </p>
          </div>
        </div>
      </details>
    </section>
  );
}
function Resources() {
  return (
    <details className="worksheet hc-download">
      <summary>
        <FolderOpen /> 复现实验、数据来源与 TOP 原文 <ChevronDown />
      </summary>
      <p>
        公开主表来自 OpenML #45567，六张明细来自 Kaggle 社区 anggundwilestari
        数据集，许可栏为
        Other。请仅使用自己有权使用的文件。本站提供匿名汇总、代码与空输出
        Notebook，不分发原表或逐笔预测。
      </p>
      <div className="hc-resources">
        {[
          [source.data, "OpenML 主表"],
          [mirror, "社区关联表"],
          [source.contest, "原赛说明"],
          [source.rules, "原赛规则"],
          [source.first, "冠军复盘"],
          [source.second, "亚军复盘"],
        ].map(([url, label]) => (
          <a
            className="text-link"
            key={url}
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            {label}
            <ArrowUpRight />
          </a>
        ))}
      </div>
      <p>
        下载完整复现包并解压。主表命名为 hcdr_main.pq，六张明细放到 tables
        目录。使用 Python 3.13，运行 Notebook 或执行以下命令。
      </p>
      <pre>
        {
          "python3 -m pip install -r ensemble-requirements.txt\npython3 -B ensemble.py --main hcdr_main.pq --input tables --output output/hc7/run"
        }
      </pre>
      <div className="hc-resources">
        {[
          ["ensemble.ipynb", "分步 Notebook"],
          ["ensemble.py", "调参与融合脚本"],
          ["home-credit-models.zip", "完整复现包"],
        ].map(([file, label]) => (
          <a key={file} className="text-link" href={bundle + file} download>
            <Download />
            {label}
          </a>
        ))}
      </div>
      <p>
        {Object.entries(data.versions)
          .map(([name, v]) => name + " " + v)
          .join(" · ")}
        。共训练 45 份外层和 30
        份内层基模型，轮数对照复用同一次训练的前缀。留出集只在单表课程评估过，本节仅比较开发集，不对应
        Kaggle 排名。
      </p>
    </details>
  );
}
export default function Ensemble({
  view,
  visit,
  replace,
  journal,
}: {
  view: View;
  visit: Visit;
  replace: Visit;
  journal: Journal;
}) {
  const { step, pair, fold } = selection(view);
  const [a, b] = pair,
    d = compare(pair);
  const id = competition + "/hc7/" + [step, fold, a, b].join("/");
  const saved = journal.has(id);
  function jump(to: Step, p?: Pair, f = 1, focus = "en-route") {
    replace({
      work,
      step: to,
      block: String(f),
      ...(p ? { against: p[0], config: p[1] } : {}),
    });
    if (to !== step || focus === "en-compare")
      requestAnimationFrame(() =>
        document.getElementById(focus)?.scrollIntoView({ block: "start" }),
      );
  }
  const panel = {
    pair,
    fold,
    choose: (candidate: string, base?: string) =>
      jump(step, [base || reference(candidate, step), candidate], fold),
    setFold: (i: number) => jump(step, pair, i),
  };
  function save() {
    if (saved) return visit({ study: "trials", trial: id });
    journal.add(id, competition, {
      title:
        "模型与融合 · " + steps[step] + " · " + title(a) + " → " + title(b),
      change: "固定 186 列多表输入。" + describe(pair),
      measure:
        "五折差值为 " +
        d.diffs.map(signed).join("、") +
        "。折外 Log Loss 从 " +
        val(runs[a].overall.loss) +
        " 到 " +
        val(runs[b].overall.loss) +
        "。",
      baseline:
        "开发集 " +
        num(data.dev) +
        " 笔，分层五折，随机种子 " +
        data.seed +
        "。权重顺序为 LightGBM、XGBoost、CatBoost。",
      result:
        "折均 AUC 变化 " +
        signed(d.gain) +
        "，Log Loss 变化 " +
        signed(d.loss) +
        "。仅开发集探索。",
    });
  }
  const Selected = {
    single: Single,
    tuning: Tuning,
    blend: Blend,
    stack: Stack,
    top: Top,
  }[step];
  const next = chapters[chapters.indexOf(step) + 1] || "single";
  return (
    <div className="hc mt en">
      <section className="hc-cover">
        <div>
          <div className="hc-kicker">HOME CREDIT　/　模型与融合　·　2018</div>
          <h2>多训练一个模型，能多赢多少？</h2>
          <p>
            锁定 {data.features} 列多表特征，从 LightGBM 的{" "}
            {val(avg("lgb_160"))} 出发，逐折比较调参、加权和堆叠。
          </p>
          <div className="hc-resources">
            <button
              className="text-link"
              onClick={() =>
                visit({
                  work: "home-credit-multi",
                  step: "windows",
                  config: "years123",
                  against: "all",
                })
              }
            >
              回看 186 列特征 <ArrowUpRight />
            </button>
            <button
              className="text-link"
              onClick={() => visit({ read: competition })}
            >
              同场研读 <ArrowUpRight />
            </button>
            <button className="text-link" onClick={() => jump("top")}>
              看增益总表 <ArrowRight />
            </button>
          </div>
        </div>
        <div
          className="hc-art"
          style={{ backgroundImage: "url(" + basePath + "/art/card-1.webp)" }}
        />
      </section>
      <div
        className="hc-route"
        id="en-route"
        role="group"
        aria-label="调参与融合步骤"
      >
        {chapters.map((k, i) => (
          <button
            key={k}
            aria-pressed={step === k}
            onClick={() => {
              if (k !== step) jump(k);
            }}
          >
            <i>0{i + 1}</i>
            {steps[k]}
          </button>
        ))}
      </div>
      <Selected {...panel} />
      {(step === "blend" || step === "stack") && <Example {...panel} />}
      <Comparison
        pair={pair}
        change={(p) => {
          const chapter = accepts(step, p[1])
            ? step
            : chapters.find((k) => accepts(k, p[1])) || "top";
          jump(chapter, p, fold, "en-compare");
        }}
      />
      <div className="between hc-bottom">
        <div className="work-actions">
          <a
            className="upload"
            href={bundle + "home-credit-models.zip"}
            download
          >
            <Download /> 下载复现包
          </a>
          <button onClick={save} disabled={a === b && !saved}>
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
          <button onClick={exportRuns}>
            <Download />
            导出 {ids.length} 组结果 CSV
          </button>
        </div>
        <button className="text-link" onClick={() => jump(next)}>
          {next === "single" ? "回到三模型对比" : "下一步 · " + steps[next]}
          <ArrowRight />
        </button>
      </div>
      <Resources />
    </div>
  );
}
