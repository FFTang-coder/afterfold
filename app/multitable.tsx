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
import {
  source,
  competition,
  pct,
  val,
  signed,
  tint,
  num,
} from "./credit-shared";
import { download } from "./journal";
import type { Journal } from "./learning";
import {
  MapPanel,
  Aggregate,
  TimeWindows,
  Ablation,
  type Panel,
} from "./multi-panels";
import {
  data,
  meta,
  avg,
  chapters,
  compare,
  selection,
  title,
  reference,
  models,
  tables,
  steps,
  work,
  type Model,
  type Pair,
  type Step,
  type Table,
} from "./multi-data";

const files = [
  ["multitable.ipynb", "分步 Notebook"],
  ["multitable.py", "多表脚本"],
  ["train.py", "共用训练模块"],
  ["multitable-requirements.txt", "多表依赖"],
  ["requirements.txt", "主表依赖"],
];
const mirror = "https://www.kaggle.com/datasets/anggundwilestari/home-credit";
const total = tables.reduce((s, k) => s + data.audit[k].raw, 0);
function exportRuns() {
  const rows = [
    [
      "配置",
      "名称",
      "对照",
      "输入列数",
      "五折平均 AUC",
      "AUC 差值",
      "改善折数",
      "OOF AUC",
      "OOF Log Loss",
      "折1",
      "折2",
      "折3",
      "折4",
      "折5",
      "特征组",
    ],
    ...models.map((k) => {
      const run = data.models[k],
        ref = reference(k),
        change = compare([ref, k]);
      return [
        k,
        title(k),
        title(ref),
        run.features,
        avg(k),
        change.gain,
        change.wins,
        run.overall.auc,
        run.overall.loss,
        ...run.folds,
        run.groups.join(" / "),
      ];
    }),
  ];
  download(
    "afterfold-home-credit-multi.csv",
    "\uFEFF" +
      rows
        .map((row) =>
          row.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(","),
        )
        .join("\r\n"),
    "text/csv",
  );
}

function Compare({ pair, table, jump }: Panel) {
  const [a, b] = pair,
    d = compare(pair);
  const left = data.models[a],
    right = data.models[b];
  const limit = Math.max(...d.diffs.map(Math.abs), 0.000001);
  function change(i: number, k: Model) {
    jump("ablation", table, i ? [a, k] : [k, b]);
  }
  return (
    <section className="worksheet mt-result">
      <div className="between">
        <h2>同折对照</h2>
        <span className="work-muted">
          固定 {num(data.dev)} 笔开发申请 · LightGBM · 160 轮 · 种子 417
        </span>
      </div>
      <div className="mt-summary" aria-live="polite">
        {pair.map((id, i) => (
          <div key={i}>
            <span>
              {i ? "候选" : "对照"} · {data.models[id].features} 列
            </span>
            <strong>{val(avg(id))}</strong>
            <b>{title(id)}</b>
          </div>
        ))}
        <div>
          <span>折均 AUC 变化</span>
          <strong className={tint(d.gain)}>{signed(d.gain)}</strong>
          <b>{d.wins}/5 折改善</b>
        </div>
        <div>
          <span>OOF Log Loss ↓</span>
          <strong>{val(right.overall.loss)}</strong>
          <b>对照 {val(left.overall.loss)}</b>
        </div>
      </div>
      <div className="mt-folds" aria-label="逐折 AUC 差值">
        {d.diffs.map((v, i) => (
          <div key={i} title={val(left.folds[i]) + " → " + val(right.folds[i])}>
            <small>折 {i + 1}</small>
            <div>
              <i
                className={tint(v)}
                style={{
                  width: pct(Math.abs(v) / limit / 2),
                  left: pct(v < 0 ? 0.5 + v / limit / 2 : 0.5),
                }}
              />
            </div>
            <b className={tint(v)}>{signed(v)}</b>
          </div>
        ))}
      </div>
      <p>
        配对差值标准差 {val(d.sd)}
        。训练行有重叠，不能把五折当成五次独立试验。分数仅用于开发集比较。
      </p>
      <details className="mt-diagnostics">
        <summary>逐折明细和覆盖人群的误差</summary>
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
            <p>
              按全历史双键口径的「{meta[table].label}
              」覆盖固定分组，两边使用相同样本。下列 AUC
              在拼合后的折外预测上计算。
            </p>
            {left.slices[table].map((row, i) => {
              const r = right.slices[table][i];
              return (
                <div className="mt-segment" key={i}>
                  <b>
                    {i ? "无" : "有"}历史 · {num(r.n)} 笔 · 正例{" "}
                    {pct(r.positive / r.n)}
                  </b>
                  <span>
                    AUC　{val(row.auc)} → {val(r.auc)}
                  </span>
                  <span>
                    Log Loss　{val(row.loss)} → {val(r.loss)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </details>
      <details className="mt-diagnostics" id="mt-choose">
        <summary>自由对照 · 全部 {models.length} 套配置</summary>
        <div className="mt-custom">
          {pair.map((k, i) => (
            <label className="mt-selector" key={i}>
              {i ? "候选" : "对照"}
              <select
                aria-label={i ? "自选候选" : "自选对照"}
                value={k}
                onChange={(e) => change(i, e.target.value as Model)}
              >
                {models.map((id) => (
                  <option key={id} value={id}>
                    {title(id)} · {val(avg(id))}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <p>
          自选配置会切换至消融实验，保留覆盖分组。只比较一个变量时，先检查两侧使用的特征组。
        </p>
        {pair.map((k, i) => (
          <p key={i}>
            {title(k)}　<code>{data.models[k].groups.join(" / ")}</code>
          </p>
        ))}
      </details>
    </section>
  );
}

function Resources() {
  return (
    <details className="worksheet hc-download">
      <summary>
        <FolderOpen />
        本机复现、数据来源与 TOP 原文 <ChevronDown />
      </summary>
      <p>
        训练主表来自 OpenML #45567。六张历史表使用 Kaggle 社区用户
        anggundwilestari 的公开数据集，许可栏为
        Other。已对齐同包主表所有申请编号、标签、贷款金额和出生天数。本站仅提供汇总，不分发原始数据。请在本地使用有权使用的文件。
      </p>
      <div className="hc-resources">
        {[
          [source.data, "OpenML 主表"],
          [mirror, "Kaggle 社区关联表"],
          [source.contest, "原赛数据说明"],
          [source.rules, "原赛规则"],
          [source.first, "冠军复盘"],
          [source.second, "亚军复盘"],
          [source.code, "亚军代码"],
        ].map(([url, name]) => (
          <a
            key={url}
            className="text-link"
            target="_blank"
            href={url}
            rel="noreferrer"
          >
            {name}
            <ArrowUpRight />
          </a>
        ))}
      </div>
      <p>
        解压复现包后，在同一目录放入主表，命名为 hcdr_main.pq，六个 CSV 放进
        tables 目录，保留 HC_ 前缀也可以。使用 Python 3.13，可运行 Notebook
        或以下命令。
      </p>
      <div className="hc-resources">
        {files.map(([file, label]) => (
          <a
            className="text-link"
            key={file}
            href={basePath + "/home-credit/" + file}
            download
          >
            <Download />
            {label}
          </a>
        ))}
      </div>
      <pre>
        {
          "python3 -m pip install -r multitable-requirements.txt\npython3 -B multitable.py --main hcdr_main.pq --input tables --output output/hc6/run"
        }
      </pre>
      <p>
        全部训练使用 LightGBM {data.lightgbm} 和 DuckDB {data.duckdb}
        ，沿用单表课 scores 的特征与参数。保留 {num(data.holdout)}{" "}
        行，不用它们调整或评价多表方案。每份模型的逐笔折外预测仅保存在本机。
      </p>
    </details>
  );
}
export default function MultiTable({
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
  const { step, table, pair } = selection(view);
  const [a, b] = pair;
  const delta = compare(pair);
  const id = competition + "/hc6/" + [step, table, a, b].join("/");
  const saved = journal.has(id);
  const next = chapters[chapters.indexOf(step) + 1] || "map";
  function jump(to: Step, t?: Table, p?: Pair, focus = "mt-route") {
    replace({
      work,
      step: to,
      ...(t ? { block: t } : {}),
      ...(p ? { against: p[0], config: p[1] } : {}),
    });
    if (to !== step)
      requestAnimationFrame(() =>
        document.getElementById(focus)?.scrollIntoView({ block: "start" }),
      );
  }
  function save() {
    if (saved) {
      visit({ study: "trials", trial: id });
      return;
    }
    journal.add(id, competition, {
      title: "多表 · " + steps[step] + " · " + title(a) + " → " + title(b),
      change:
        "按" +
        meta[table].label +
        "覆盖分组，比较 " +
        data.models[a].features +
        " 和 " +
        data.models[b].features +
        " 列。固定 160 轮，15 叶，学习率 0.06。",
      baseline:
        "同一批 " +
        num(data.dev) +
        " 笔开发申请，分层五折，种子 417。对照 AUC " +
        val(avg(a)) +
        "。",
      measure: "逐折 AUC 变化为 " + delta.diffs.map(signed).join("、") + "。",
      result:
        "候选 " +
        val(avg(b)) +
        "，折均变化 " +
        signed(delta.gain) +
        "，" +
        delta.wins +
        "/5 折改善。折外 Log Loss 从 " +
        val(data.models[a].overall.loss) +
        " 到 " +
        val(data.models[b].overall.loss) +
        "。",
    });
  }
  const Selected = {
    map: MapPanel,
    aggregate: Aggregate,
    windows: TimeWindows,
    ablation: Ablation,
  }[step];
  const panel = { table, pair, jump };
  return (
    <div className="hc mt">
      <section className="hc-cover">
        <div>
          <div className="hc-kicker">HOME CREDIT　/　多表特征工程　·　2018</div>
          <h2>六张历史表，如何变成一行特征？</h2>
          <p>
            从 {num(total)} 条明细出发，用 {models.length}{" "}
            套真实实验拆解高分方案。
          </p>
          <div className="hc-resources">
            <button
              className="text-link"
              onClick={() =>
                visit({
                  work: "home-credit",
                  step: "features",
                  against: "ratio",
                  config: "scores",
                })
              }
            >
              回看 42 列起点 <ArrowUpRight />
            </button>
            <button
              className="text-link"
              onClick={() => visit({ work: "home-credit-models" })}
            >
              186 列调参与融合 <ArrowRight />
            </button>
            <button
              className="text-link"
              onClick={() => visit({ read: competition })}
            >
              同场方案研读 <ArrowUpRight />
            </button>
            <a
              className="text-link"
              target="_blank"
              rel="noreferrer"
              href={mirror}
            >
              关联表来源 <ArrowUpRight />
            </a>
          </div>
        </div>
        <div
          className="hc-art"
          style={{ backgroundImage: "url(" + basePath + "/art/card-1.webp)" }}
        />
      </section>
      <div
        className="hc-route"
        role="group"
        id="mt-route"
        aria-label="多表研习步骤"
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
      <Compare {...panel} jump={(to, t, p) => jump(to, t, p, "mt-choose")} />
      <div className="between hc-bottom">
        <div className="work-actions">
          <a
            className="upload"
            download
            href={basePath + "/home-credit/home-credit-multitable.zip"}
          >
            <Download />
            下载复现包
          </a>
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
          <button onClick={exportRuns}>
            <Download />
            导出 {models.length} 套实验 CSV
          </button>
        </div>
        <button className="text-link" onClick={() => jump(next)}>
          {next === "map" ? "回到关联地图" : "下一步 · " + steps[next]}
          <ArrowRight />
        </button>
      </div>
      <Resources />
    </div>
  );
}
