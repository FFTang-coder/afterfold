"use client";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookMarked,
  Check,
  ChevronDown,
  Download,
  FileCode2,
  Pin,
  RotateCcw,
} from "lucide-react";
import { basePath, type View, type Visit } from "./catalog";
import type { Journal } from "./learning";
import {
  type Snapshot,
  type Task,
  type Observation,
  parseConfig,
  allScores,
  compareScores,
  parameters,
} from "./practice-metrics";
import {
  fmt,
  signed,
  tone,
  scenarios,
  stages,
  describe,
  downloadRun,
  type Selection,
  type Change,
  type Stage,
} from "./practice-shared";
import { Features, Tuning, Ablation, Folds } from "./practice-panels";
import Errors from "./error-analysis";
import dynamic from "next/dynamic";
const HomeCredit = dynamic(() => import("./home-credit"), {
  loading: () => (
    <div role="status" className="empty">
      正在读取真实实验…
    </div>
  ),
});
const MultiTable = dynamic(() => import("./multitable"), {
  loading: () => (
    <div role="status" className="empty">
      正在读取多表实验…
    </div>
  ),
});
const Models = dynamic(() => import("./ensemble"), {
  loading: () => (
    <div role="status" className="empty">
      正在读取模型与融合实验…
    </div>
  ),
});

type Props = { view: View; visit: Visit; replace: Visit; journal: Journal };
const tabs = Object.keys(stages) as Stage[];
const tasks = ["credit", "retail"] as const;

export default function Practice(props: Props) {
  const task = props.view.work === "retail" ? "retail" : "credit";
  const real = props.view.work === "home-credit";
  const multi = props.view.work === "home-credit-multi";
  const models = props.view.work === "home-credit-models";
  const simulated = !real && !multi && !models;
  return (
    <div className="practice">
      <div className="between work-heading">
        <h1>表格实战</h1>
        <div
          className="work-toggle task-toggle hc-switch"
          role="group"
          aria-label="任务"
        >
          <button
            aria-pressed={real}
            onClick={() => {
              if (!real) props.visit({ work: "home-credit" });
            }}
          >
            Home Credit · 主表
          </button>
          <button
            aria-pressed={multi}
            onClick={() => {
              if (!multi) props.visit({ work: "home-credit-multi" });
            }}
          >
            Home Credit · 多表
          </button>
          <button
            aria-pressed={models}
            onClick={() => {
              if (!models) props.visit({ work: "home-credit-models" });
            }}
          >
            模型与融合
          </button>
          {tasks.map((id) => (
            <button
              key={id}
              aria-pressed={simulated && id === task}
              onClick={() => {
                if (!simulated || id !== task)
                  props.visit({
                    work: id,
                    step: !simulated
                      ? "features"
                      : props.view.step || "features",
                  });
              }}
            >
              {scenarios[id].name} · 模拟
            </button>
          ))}
        </div>
      </div>
      {models ? (
        <Models {...props} />
      ) : multi ? (
        <MultiTable {...props} />
      ) : real ? (
        <HomeCredit {...props} />
      ) : (
        <Load key={task} task={task} {...props} />
      )}
    </div>
  );
}

function Load({ task, ...props }: Props & { task: Task }) {
  const [data, load] = useState<Snapshot>();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch(basePath + "/practice/" + task + ".json", {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw Error();
        const payload: Snapshot = await response.json();
        if (
          payload.task !== task ||
          payload.grid.length !== 128 ||
          payload.grid.some((g) => g.predictions.length !== payload.y.length)
        )
          throw Error();
        if (!controller.signal.aborted) load(payload);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [task, attempt]);
  if (failed)
    return (
      <div className="empty">
        <p>实验数据加载失败。</p>
        <button
          className="primary"
          onClick={() => {
            fail(false);
            retry(attempt + 1);
          }}
        >
          重新加载
        </button>
      </div>
    );
  if (!data)
    return (
      <div className="empty" role="status">
        正在读取五折预测…
      </div>
    );
  return <Workspace data={data} {...props} />;
}

function Workspace({
  data,
  view,
  visit,
  replace,
  journal,
}: Props & { data: Snapshot }) {
  const task = data.task,
    meta = scenarios[task];
  const base = parseConfig(view.against, 0),
    next = parseConfig(view.config, 7);
  const step =
    view.step && Object.hasOwn(stages, view.step)
      ? (view.step as Stage)
      : "features";
  const [personal, setPersonal] = useState<{
    name: string;
    rows: Observation[];
    version: number;
  } | null>(null);
  const custom = !!personal && step === "errors";
  const [showFolds, expand] = useState(false);
  const [message, report] = useState("");
  const scores = useMemo(() => allScores(data), [data]);
  const a = scores[base],
    b = scores[next],
    paired = compareScores(a, b);
  function location(value: Selection): View {
    return {
      work: task,
      step: value.step,
      against: String(value.base),
      config: String(value.next),
    };
  }
  const change: Change = (patch) => {
    if (patch.step && patch.step !== step) setPersonal(null);
    report("");
    replace(location({ base, next, step, ...patch }));
  };
  const key = meta.competition + "/practice-v4-" + base + "-" + next;
  const saved = journal.has(key);
  function save() {
    if (saved) {
      visit({ study: "trials", trial: key });
      return;
    }
    journal.add(key, meta.competition, {
      title: meta.name + " · " + stages[step] + " · " + base + " → " + next,
      change:
        "LightGBM " +
        data.lightgbm +
        " · 合成样本 · 种子 " +
        data.seed +
        "。候选使用 " +
        describe(data, next),
      measure:
        meta.metric +
        " 越低越好。五折配对收益为 " +
        paired.deltas.map((x) => signed(task, x)).join("、") +
        "。",
      baseline:
        meta.split +
        "\n对照使用 " +
        describe(data, base) +
        "。损失 " +
        fmt(task, a.avg),
      result:
        "候选损失 " +
        fmt(task, b.avg) +
        "，收益 " +
        signed(task, paired.gain) +
        "，" +
        paired.wins +
        "/5 折改善。",
    });
  }
  async function get(format: "py" | "ipynb") {
    try {
      await downloadRun(data, base, next, format);
      report("");
    } catch {
      report("下载源文件失败，请重新加载后重试。");
    }
  }
  const active = data.blocks
    .filter((_, i) => !i || next & (1 << (i - 1)))
    .flat();
  const differences = [
    ...meta.groups.map((g) => g.title),
    ...parameters,
  ].filter((_, i) => (next ^ base) & (1 << i));
  const panel = { data, scores, base, next, change, visit };
  return (
    <>
      {!custom && (
        <>
          <section className="field-brief">
            <div>
              <div className="overline">
                合成数据 · LightGBM {data.lightgbm} ·{" "}
                {task === "credit" ? "分层五折" : "五次向前验证"} ·{" "}
                {data.y.length.toLocaleString("en-US")} 条折外预测
              </div>
              <h2>{meta.question}</h2>
              <p>{meta.unit}</p>
              <button
                className="text-link"
                onClick={() => visit({ read: meta.competition })}
              >
                {meta.case} 比赛研读
                <ArrowUpRight />
              </button>
            </div>
            <div
              className="field-art"
              style={{
                backgroundImage:
                  "url(" +
                  basePath +
                  "/art/card-" +
                  (task === "credit" ? 1 : 0) +
                  ".webp)",
              }}
            />
          </section>
          <details className="protocol">
            <summary>查看数据切分、评分与复现条件</summary>
            <p>{meta.split}</p>
            <p>{meta.measure}</p>
            <p>
              每个场景预先训练了 8 种特征组合与 16
              组参数，网页从逐行折外预测重算指标。固定种子 {data.seed}
              。开发集反复选参会产生偏差，独立检验集未参与网页比较。
            </p>
            <p>
              本地重跑需要 Python 3.13 和 LightGBM 环境，详见{" "}
              <a href={basePath + "/practice/requirements.txt"} download>
                依赖清单 <Download />
              </a>
              。不同平台的浮点计算可能略有差异。
            </p>
          </details>
          <section className="scoreboard" aria-label="实验对比">
            <div className="score-strip" aria-live="polite">
              <div>
                对照 {meta.metric}
                <strong>{fmt(task, a.avg)}</strong>
              </div>
              <div>
                候选 {meta.metric}
                <strong>{fmt(task, b.avg)}</strong>
              </div>
              <div>
                收益 · 越高越好
                <strong className={tone(paired.gain)}>
                  {signed(task, paired.gain)}
                </strong>
              </div>
              <div>
                改善折数
                <strong>
                  {paired.wins} <span>/ 5</span>
                </strong>
              </div>
              <button
                className="text-link"
                aria-expanded={showFolds}
                onClick={() => expand(!showFolds)}
              >
                逐折对比
                <ChevronDown />
              </button>
            </div>
            {showFolds && <Folds task={task} labels={data.folds} a={a} b={b} />}
            <div className="work-controls">
              <details>
                <summary>
                  {differences.length
                    ? "改动 · " + differences.join("、")
                    : "两套配置相同"}{" "}
                  <span> · 候选 {active.length} 列</span>
                </summary>
                <p>对照　{describe(data, base)}</p>
                <p>候选　{describe(data, next)}</p>
                <p>
                  收益 = 对照损失 −
                  候选损失。若想判断某个因素的贡献，先将当前候选设为对照，再修改一项。
                </p>
              </details>
              <div className="work-actions">
                <button
                  disabled={base === next}
                  onClick={() => change({ base: next })}
                >
                  <Pin />
                  候选设为对照
                </button>
                <button onClick={() => change({ base: 0, next: 7 })}>
                  <RotateCcw />
                  重置
                </button>
              </div>
            </div>
          </section>
        </>
      )}
      <div className="work-tabs">
        {tabs.map((id) => (
          <button
            key={id}
            aria-pressed={step === id}
            onClick={() => change({ step: id })}
          >
            {stages[id]}
          </button>
        ))}
      </div>
      {step === "features" ? (
        <Features {...panel} initialBlock={view.block} />
      ) : step === "tuning" ? (
        <Tuning {...panel} />
      ) : step === "ablation" ? (
        <Ablation {...panel} />
      ) : (
        <Errors {...panel} personal={personal} setPersonal={setPersonal} />
      )}
      {!custom && (
        <section className="work-footer">
          <div>
            <h3>复现这组对照</h3>
            <p>
              {meta.metric} 从 {fmt(task, a.avg)} 到 {fmt(task, b.avg)}，
              {paired.wins}/5 折改善。下载文件已填入两套配置和切分。
            </p>
            <div className="work-actions">
              <button onClick={() => get("ipynb")}>
                <Download />
                下载 Notebook
              </button>
              <button onClick={() => get("py")}>
                <FileCode2 />
                下载 Python
              </button>
            </div>
            {message && <p role="alert">{message}</p>}
          </div>
          <button
            className="primary"
            onClick={save}
            disabled={base === next && !saved}
          >
            {saved ? (
              <>
                <Check />
                已保存 · 查看记录
              </>
            ) : (
              <>
                <BookMarked />
                保存到实验清单
              </>
            )}
          </button>
        </section>
      )}
      {!custom && step !== "errors" && (
        <button
          className="text-link next-stage"
          onClick={() => {
            change({ step: tabs[tabs.indexOf(step) + 1] });
            window.scrollTo(0, 0);
          }}
        >
          下一步 · {stages[tabs[tabs.indexOf(step) + 1]]}
          <ArrowRight />
        </button>
      )}
    </>
  );
}
