import { useEffect, useMemo, useState, useRef } from "react";
import { ArrowRight, ChevronDown, Upload, X, Download } from "lucide-react";
import { type Visit } from "./catalog";
import { MethodTags } from "./lookup";
import { download } from "./journal";
import { Values } from "./practice-panels";
import { scenarios, fmt, signed, tone, type Change } from "./practice-shared";
import {
  type Snapshot,
  type Observation,
  pairedRows,
  groupEffects,
  slices,
  summary,
  secondary,
  importPairs,
  exportPairs,
} from "./practice-metrics";

type Imported = { name: string; rows: Observation[]; version: number };
type ErrorProps = {
  data: Snapshot;
  base: number;
  next: number;
  visit: Visit;
  change: Change;
  personal: Imported | null;
  setPersonal: (value: Imported | null) => void;
};
const percent = (value: number) => (100 * value).toFixed(1) + "%";
export default function Errors({
  data,
  base,
  next,
  visit,
  change,
  personal,
  setPersonal,
}: ErrorProps) {
  const meta = scenarios[data.task];
  const [group, chooseGroup] = useState(meta.slice);
  const [notice, tell] = useState("");
  const [busy, wait] = useState(false);
  const pending = useRef(0);
  useEffect(
    () => () => {
      pending.current++;
    },
    [],
  );
  const rows = useMemo(
    () => personal?.rows ?? pairedRows(data, base, next, group),
    [personal, data, base, next, group],
  );
  const own = !!personal;
  const names = own
    ? ["group", "fold"]
    : [...Object.keys(data.segments), "按验证折"];
  const [customField, field] = useState("group");
  const fieldName = own ? customField : group;
  const isFold = own ? customField === "fold" : fieldName === "按验证折";
  async function upload(file: File) {
    const request = ++pending.current;
    wait(true);
    tell("");
    try {
      if (file.size > 5 * 1024 * 1024) throw Error("请选择 5 MB 以内的 CSV。");
      const text = await file.text();
      if (request !== pending.current) return;
      const parsed = importPairs(text, data.task);
      field("group");
      setPersonal({ name: file.name, rows: parsed, version: request });
    } catch (error) {
      if (request === pending.current)
        tell(error instanceof Error ? error.message : "文件读取失败。");
    } finally {
      if (request === pending.current) wait(false);
    }
  }
  return (
    <section className="worksheet errors">
      <div className="between">
        <h2>{own ? "我的折外预测" : "定位误差来源"}</h2>
        <div className="work-actions">
          {!own && (
            <button
              onClick={() =>
                download(
                  "afterfold-" + data.task + "-oof.csv",
                  exportPairs(rows),
                  "text/csv",
                )
              }
            >
              <Download />
              下载示例 OOF
            </button>
          )}
          <label className="upload">
            <Upload />
            导入我的 CSV
            <input
              type="file"
              aria-label="导入我的 CSV"
              accept=".csv,text/csv"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) upload(file);
              }}
            />
          </label>
          {own && (
            <button
              onClick={() => {
                pending.current++;
                setPersonal(null);
                wait(false);
                tell("");
              }}
            >
              <X />
              回到教学数据
            </button>
          )}
        </div>
      </div>
      <details className="calculation">
        <summary>使用自己的预测 · CSV 格式</summary>
        <p>
          每行一个样本，两列预测必须来自相同的验证行。列名为{" "}
          <code>id,y_true,baseline,candidate,group,fold</code>
          ，最后两列可省略。使用 UTF-8，最多 50,000 行、5 MB。二分类填 0/1
          结果和正例概率，回归填实数。
        </p>
        <p>
          文件只在当前页的内存中计算。离开本页后需要重新选择文件。先选对应的分类或回归场景，下载教学
          OOF 可查看格式。
        </p>
      </details>
      {busy && <p role="status">读取中…</p>}
      {notice && (
        <p className="worse" role="alert">
          {notice}
        </p>
      )}
      <div className="between slice-controls">
        <p>
          {own
            ? personal.name +
              " · " +
              rows.length.toLocaleString() +
              " 条本机预测"
            : meta.tip}
        </p>
        <label>
          按
          <select
            value={fieldName}
            onChange={(e) =>
              own ? field(e.target.value) : chooseGroup(e.target.value)
            }
          >
            {names.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          分组
        </label>
      </div>
      <Diagnosis
        key={[fieldName, own, personal?.version].join("/")}
        data={data}
        base={base}
        next={next}
        change={change}
        rows={rows}
        isFold={isFold}
        own={own}
      />
      {!own && <MethodTags ids={["residual", "drift", "oof"]} visit={visit} />}
    </section>
  );
}

function Diagnosis({
  data,
  base,
  next,
  change,
  rows,
  isFold,
  own,
}: {
  data: Snapshot;
  base: number;
  next: number;
  change: Change;
  rows: Observation[];
  isFold: boolean;
  own: boolean;
}) {
  const task = data.task;
  const [filter, select] = useState<string | null>(null);
  const [limit, more] = useState(10);
  const [order, sort] = useState("退步最多");
  const [open, inspect] = useState<string | null>(null);
  const axis = isFold ? "fold" : "group";
  const all = useMemo(() => summary(rows), [rows]);
  const groups = useMemo(
    () => slices(rows, axis).sort((a, b) => a.gain - b.gain),
    [rows, axis],
  );
  const selected =
    filter !== null && groups.some((g) => g.name === filter) ? filter : null;
  const filtered = useMemo(
    () => (selected === null ? rows : rows.filter((r) => r[axis] === selected)),
    [rows, selected, axis],
  );
  const worst = groups[0];
  const effects = useMemo(
    () => (!own && selected !== null ? groupEffects(data, next, filtered) : []),
    [data, next, filtered, own, selected],
  );
  const sorted = useMemo(
    () =>
      [...filtered].sort((a, b) =>
        order === "退步最多"
          ? a.gain - b.gain
          : order === "改善最多"
            ? b.gain - a.gain
            : b.nextLoss - a.nextLoss,
      ),
    [filtered, order],
  );
  const display = (v: number) => fmt(task, v);
  function detail(key: "base" | "next") {
    const value = secondary(task, filtered, key);
    return value === null
      ? "未定义"
      : task === "credit"
        ? value.toFixed(4)
        : percent(value);
  }
  const top = selected === null ? all : summary(filtered);
  const max = Math.max(...groups.map((g) => Math.abs(g.gain)), 1e-9);
  function groupRow(name: string | null, g: typeof all) {
    return (
      <button
        key={name === null ? "all" : "g" + name}
        className="segment"
        aria-pressed={name === selected}
        onClick={() => {
          select(name);
          inspect(null);
        }}
      >
        <strong>{name ?? "全部样本"}</strong>
        <span>{g.count}</span>
        <span>{display(g.base)}</span>
        <span>{display(g.next)}</span>
        <b className={tone(g.gain)}>{signed(task, g.gain)}</b>
        <span className="delta-scale">
          <i
            className={tone(g.gain)}
            style={{
              width: (Math.abs(g.gain) / max) * 50 + "%",
              left: (g.gain < 0 ? 50 + (g.gain / max) * 50 : 50) + "%",
            }}
          />
        </span>
      </button>
    );
  }
  return (
    <>
      <div className="segment-list">
        <div className="segment legend-row">
          <span>分组</span>
          <span>样本</span>
          <span>对照</span>
          <span>候选</span>
          <span>收益</span>
          <span>← 退步　改善 →</span>
        </div>
        {groupRow(null, all)}
        {groups.slice(0, limit).map((g) => groupRow(g.name, g))}
        {groups.length > limit && (
          <button className="text-link" onClick={() => more(limit + 25)}>
            再看 {Math.min(25, groups.length - limit)} 组
          </button>
        )}
      </div>
      <p className="work-muted">
        {scenarios[task].metric}{" "}
        越低越好。点击分组筛选样本。分组已按收益从低到高排列，小样本分组的结果更易波动。
      </p>
      <section className="lesson-tip">
        <strong>
          {selected ?? "全部样本"} · {top.count} 行
        </strong>
        <p>
          {task === "credit"
            ? "正例率 " + percent(top.target)
            : (own ? "目标均值 " : "平均销量 ") + top.target.toFixed(2)}
          ，平均偏差从 {signed(task, top.baseBias)} 到 {signed(task, top.bias)}
          （预测减真实）。
          {task === "credit" ? " ROC AUC" : " WAPE"} 从 {detail("base")} 到{" "}
          {detail("next")}。
        </p>
        {selected !== null && (
          <p>
            该组占样本的 {percent(top.count / all.count)}，对整体
            {scenarios[task].metric}收益的贡献为{" "}
            {signed(task, (top.gain * top.count) / all.count)}。
          </p>
        )}
        {groups.length > 1 && selected === null && (
          <button className="text-link" onClick={() => select(worst.name)}>
            查看{worst.gain < 0 ? "退步最大" : "收益最低"}的「{worst.name}」
            <ArrowRight />
          </button>
        )}
        {selected !== null && (
          <button className="text-link" onClick={() => select(null)}>
            查看全部样本
          </button>
        )}
      </section>
      {effects.length > 0 && (
        <section className="subset-effects">
          <h3>在「{selected}」内做消融</h3>
          <p>
            保持候选的其他特征和参数不变，分别计算加入每组特征后的收益。点选一组，用同一对模型复查全部分组和下方错例。
          </p>
          <div>
            {effects.map((e, i) => (
              <button
                key={i}
                aria-pressed={e.base === base && e.next === next}
                onClick={() => {
                  inspect(null);
                  change({ base: e.base, next: e.next });
                }}
              >
                <span>{scenarios[task].groups[i].title}</span>
                <strong className={tone(e.gain)}>{signed(task, e.gain)}</strong>
                <span>
                  {e.wins}/{e.folds} 折改善 <ArrowRight />
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
      <div className="between slice-controls">
        <h3>逐行检查</h3>
        <label>
          排序
          <select
            value={order}
            onChange={(e) => {
              sort(e.target.value);
              inspect(null);
            }}
          >
            {["退步最多", "候选误差最大", "改善最多"].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <div className="sample-list">
        <div className="sample-row legend-row">
          <span>样本 ID</span>
          <span>真实值</span>
          <span>对照预测</span>
          <span>候选预测</span>
          <span>损失收益</span>
        </div>
        {sorted.slice(0, 12).map((row) => (
          <div key={row.id}>
            <button
              className="sample-row"
              aria-expanded={open === row.id}
              onClick={() => inspect(open === row.id ? null : row.id)}
            >
              <strong>{row.id}</strong>
              <span>{row.y}</span>
              <span>{row.base.toFixed(task === "credit" ? 4 : 2)}</span>
              <span>{row.next.toFixed(task === "credit" ? 4 : 2)}</span>
              <b className={tone(row.gain)}>{signed(task, row.gain)}</b>
              <ChevronDown />
            </button>
            {open === row.id && (
              <div className="row-proof">
                <p>
                  {row.fold} · {row.group}　
                  {task === "credit" ? "真实类别的负对数概率" : "绝对误差"}由{" "}
                  {display(row.baseLoss)} 变为 {display(row.nextLoss)}。
                </p>
                {!own && (
                  <Values
                    data={data}
                    index={row.index}
                    columns={data.blocks.flat()}
                  />
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <p className="work-muted">
        展示前 {Math.min(12, sorted.length)} 行。
        {own ? "点击查看该行损失。" : "点击查看原始字段和全部衍生特征。"}{" "}
        单个错例可用于提出假设，请回到整组样本验证。
      </p>
    </>
  );
}
