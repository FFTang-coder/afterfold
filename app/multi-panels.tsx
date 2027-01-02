import { useState } from "react";
import { contains, intervals } from "./time-windows";
import {
  ArrowRight,
  ArrowUpRight,
  Database,
  Network,
  ScrollText,
} from "lucide-react";
import { num, pct, val, signed, tint, source } from "./credit-shared";
import {
  avg,
  compare,
  cumulative,
  data,
  drop,
  meta,
  only,
  tables,
  title,
  windows,
  type Model,
  type Pair,
  type Step,
  type Table,
} from "./multi-data";

export type Panel = {
  table: Table;
  pair: Pair;
  jump: (step: Step, table?: Table, pair?: Pair) => void;
};
const anchors = {
  bureau: "502_aggregate-1y.py#L26-L34",
  monthly: "602_aggregate-1y.py#L25-L36",
  previous: "102_aggregate-1y.py#L28-L39",
  pay: "302_aggregate-1y.py#L26-L44",
  pos: "202_aggregate-1y.py#L27-L35",
  card: "402_aggregate-1y.py#L26-L34",
};
function Repo({ table }: { table: Table }) {
  return (
    <a
      className="text-link"
      href={source.code.replace("/tree/", "/blob/") + "/py/" + anchors[table]}
      target="_blank"
      rel="noreferrer"
    >
      亚军源码 · {meta[table].label} <ArrowUpRight />
    </a>
  );
}
function Explain({ table }: { table: Table }) {
  const detail = meta[table];
  return (
    <>
      <p>{detail.formula}</p>
      <div className="mt-hint">{detail.tip}</div>
      <details className="mt-sql">
        <summary>查看实际聚合 SQL</summary>
        <p>
          本机脚本先用 prepare 筛选有效明细，再执行这段全历史查询。
          {table === "pay" ? "periods 已经将分笔付款合成还款期。" : ""}
        </p>
        <pre>{data.sql[table].trim()}</pre>
      </details>
      <Repo table={table} />
    </>
  );
}
export function MapPanel({ table, jump }: Panel) {
  const info = data.audit[table],
    detail = meta[table];
  function node(t: Table) {
    const coverage = data.audit[t].covered / data.dev;
    return (
      <button key={t} onClick={() => jump("map", t)} aria-pressed={table === t}>
        <span>
          {meta[t].label}
          <small>{meta[t].file}</small>
        </span>
        <b>{pct(coverage)}</b>
        <i style={{ width: coverage * 100 + "%" }} />
      </button>
    );
  }
  return (
    <>
      <div className="work-columns mt-panes">
        <section className="worksheet">
          <div className="hc-kicker">01　/　RELATIONS</div>
          <h2>一笔申请，沿两条路径找历史</h2>
          <p>点选任一张表。百分比表示开发集中至少有一条可用记录的申请占比。</p>
          <div className="mt-tree" role="group" aria-label="六表关联图">
            <div className="mt-root">
              <Database />
              <b>当前申请</b>
              <span>SK_ID_CURR</span>
            </div>
            <div className="mt-branches">
              <div>
                {node("bureau")}
                <code>SK_ID_BUREAU</code>
                {node("monthly")}
              </div>
              <div>
                {node("previous")}
                <code>SK_ID_PREV</code>
                <div className="mt-siblings">
                  {node("pay")}
                  {node("pos")}
                  {node("card")}
                </div>
              </div>
            </div>
          </div>
          <div className="mt-hint">
            <b>为什么不能直接拼表？</b> 同一笔申请有 3 条征信和 4
            条还款明细，直接按申请编号连接会变成 12
            行。各自先聚成一行，才不会把金额重复相加。
          </div>
        </section>
        <section className="worksheet" aria-live="polite">
          <div className="hc-kicker">{detail.file}.csv</div>
          <h2>
            {detail.label} · 一行代表{detail.unit}
          </h2>
          <p>{detail.scope}</p>
          <div className="mt-funnel">
            {(
              [
                ["原表全部记录", info.raw],
                ["归属开发集", info.scoped],
                ["父记录可用", info.linked],
                ["通过时间检查", info.kept],
                ["涉及合同或历史申请", info.contracts],
                ["覆盖当前申请", info.covered],
              ] as const
            ).map(([label, n]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{num(n)}</strong>
              </div>
            ))}
          </div>
          <h3>哪些记录能用？</h3>
          <p>{detail.time}</p>
          <p>
            父记录核验排除 {num(info.scoped - info.linked)} 行，时间检查再排除{" "}
            {num(info.linked - info.kept)} 行。
            {table === "pay" && (
              <>分笔付款合并后剩 {num(data.audit.pay.periods)} 期。</>
            )}
            没有可用记录的 {num(data.dev - info.covered)} 笔申请仍然保留。
          </p>
          <div className="hc-resources">
            <button
              className="text-link"
              onClick={() =>
                jump("aggregate", table, [
                  cumulative[tables.indexOf(table)],
                  cumulative[tables.indexOf(table) + 1],
                ])
              }
            >
              看这张表如何聚合 <ArrowRight />
            </button>
            <button
              className="text-link"
              onClick={() => jump("ablation", table, [drop(table), "all"])}
            >
              查看消融 <ArrowRight />
            </button>
            <Repo table={table} />
          </div>
        </section>
      </div>
      <section className="worksheet mt-extra">
        <div className="hc-kicker">JOIN　/　关联方式也值得做实验</div>
        <h2>有当前申请编号，找不到历史申请，该留吗？</h2>
        <p>
          分期、POS、信用卡分别有{" "}
          {num(data.audit.pay.scoped - data.audit.pay.linked)}、
          {num(data.audit.pos.scoped - data.audit.pos.linked)}、
          {num(data.audit.card.scoped - data.audit.card.linked)}{" "}
          条开发集明细缺少对应历史申请。默认用双键匹配，另做一次对照，确认历史编号没有跨申请冲突后，补回自身时间合格且有明确归属的明细。
        </p>
        <button
          className="text-link"
          onClick={() => jump("aggregate", "card", ["all", "direct"])}
        >
          查看补回明细的结果 <ArrowRight />
        </button>
      </section>
    </>
  );
}

function WeightExample() {
  const [n, set] = useState(4);
  return (
    <section className="worksheet mt-extra mt-demo">
      <div>
        <div className="hc-kicker">手算练习　/　示意数据</div>
        <h2>长合同该有更大的权重吗？</h2>
        <p>
          合同 A 只有一期且逾期，合同 B 共 {n}{" "}
          期，其中一期逾期。拖动期数，观察两种聚合的差别。
        </p>
        <label>
          合同 B 的期数　{n}
          <input
            aria-label="合同 B 的期数"
            type="range"
            min={1}
            max={12}
            value={n}
            onChange={(e) => set(Number(e.target.value))}
          />
        </label>
      </div>
      <div className="mt-weights" aria-live="polite">
        {(
          [
            ["按还款期加权", "2 / " + (1 + n), 2 / (1 + n)],
            ["按合同等权 · 本站", "(1 + 1/" + n + ") / 2", (1 + 1 / n) / 2],
          ] as const
        ).map(([label, formula, value]) => (
          <div key={label}>
            <span>
              {label} <small>{formula}</small>
            </span>
            <b>{pct(value)}</b>
            <i style={{ width: pct(value) }} />
          </div>
        ))}
      </div>
    </section>
  );
}
export function Aggregate({ table, pair, jump }: Panel) {
  const direct = pair[1] === "direct";
  return (
    <>
      <div className="work-columns mt-panes">
        <section className="worksheet">
          <div className="hc-kicker">02　/　AGGREGATION</div>
          <h2>从 42 列主表开始，逐表加入</h2>
          <p>每次加 6 列，按同一顺序重训。每行的变化都相对上一步。</p>
          <div className="mt-list">
            {tables.map((t, i) => {
              const step: Pair = [cumulative[i], cumulative[i + 1]],
                delta = compare(step);
              return (
                <button
                  key={t}
                  aria-pressed={pair[1] === step[1]}
                  onClick={() => jump("aggregate", t, step)}
                >
                  <span>
                    ＋ {meta[t].label}
                    <small>
                      {data.models[step[1]].features} 列 · {delta.wins}/5 折改善
                    </small>
                  </span>
                  <b>{val(avg(step[1]))}</b>
                  <strong className={tint(delta.gain)}>
                    {signed(delta.gain)}
                  </strong>
                </button>
              );
            })}
          </div>
          <button
            className="text-link"
            aria-pressed={direct}
            onClick={() => jump("aggregate", "card", ["all", "direct"])}
          >
            另测一组 · 补回缺少父记录的明细 <ArrowRight />
          </button>
        </section>
        <section className="worksheet" aria-live="polite">
          {direct ? (
            <>
              <div className="hc-kicker">双键核对　/　明细自身归属</div>
              <h2>补回明细，保持 78 列不变</h2>
              <p>
                仅调整分期、POS
                和信用卡。合同在历史申请表完全缺失时，改用明细本身的当前申请编号。若同一历史编号指向多个申请，脚本会中止。两组都排除未知时间、当期和未来记录。
              </p>
              <div className="mt-funnel">
                {(["pay", "pos", "card"] as const).map((t) => (
                  <div key={t}>
                    <span>{meta[t].label}覆盖</span>
                    <strong>
                      {num(data.audit[t].covered)} →{" "}
                      {num(
                        (data.audit[t].windows as Record<string, number>)[
                          t + "_direct"
                        ],
                      )}
                    </strong>
                  </div>
                ))}
              </div>
              <div className="mt-hint">
                额外记录可能改善覆盖，也可能改变原来就有历史的申请。下方分组始终按双键口径划分，避免比较时更换样本。
              </div>
            </>
          ) : (
            <>
              <div className="hc-kicker">{meta[table].file}　/　6 列</div>
              <h2>{meta[table].label}如何汇到申请？</h2>
              <p>{meta[table].scope}</p>
              <div className="mt-chain">
                <ScrollText />
                {num(data.audit[table].kept)} 行 <ArrowRight />
                {num(data.audit[table].covered)} 笔申请
              </div>
              <Explain table={table} />
            </>
          )}
        </section>
      </div>
      <WeightExample />
    </>
  );
}

const short = windows.slice(0, 6);
function WindowExample({ monthly }: { monthly: boolean }) {
  const unit = monthly ? 12 : 365;
  const [age, move] = useState(unit);
  const label = monthly ? "个月" : "天";
  return (
    <section className="worksheet mt-extra mt-time-example">
      <div className="hc-kicker">时间边界练习　/　示意记录</div>
      <h2>一条记录会被统计几次？</h2>
      <p>
        假设归属和其他时间检查均已通过，移动记录，观察它会落入哪些附加窗口。这里不计已经保留的全历史，移动滑块不会重训。
      </p>
      <label>
        距申请 {age} {label}
        <input
          type="range"
          aria-label="距申请时间"
          min={0}
          max={3 * unit + 1}
          value={age}
          onChange={(e) => move(Number(e.target.value))}
        />
      </label>
      <div className="work-actions mt-change">
        {[0, unit, unit + 1, unit * 2 + 1].map((x) => (
          <button key={x} aria-pressed={age === x} onClick={() => move(x)}>
            {x === 0 ? (monthly ? "当月" : "当天") : x + " " + label + "前"}
          </button>
        ))}
      </div>
      <div className="mt-time-demo" aria-live="polite">
        {[false, true].map((split) => {
          const periods = intervals(monthly, split);
          return (
            <div key={String(split)}>
              <b>
                {split ? "按年分段" : "累计窗口"} · 命中{" "}
                {periods.filter((v) => contains(age, v)).length} 次
              </b>
              {periods.map((v) => (
                <div key={v.name} className={contains(age, v) ? "hit" : ""}>
                  <span>{v.name}</span>
                  <div>
                    <i
                      style={{
                        left: pct((v.recent - 1) / (unit * 3)),
                        width: pct((v.oldest - v.recent + 1) / (unit * 3)),
                      }}
                    />
                    <em style={{ left: pct(age / (unit * 3 + 1)) }} />
                  </div>
                  <strong>{contains(age, v) ? "计入" : "排除"}</strong>
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <p>
        {age === 0
          ? "申请当期的信息可能还不可见，两种口径都排除。"
          : age > 3 * unit
            ? "记录比三年更早。只要其他条件合格，仍可进入全历史。"
            : "累计窗口允许重复利用近期信息。分年窗口把每条记录归到唯一的年份，便于观察变化。"}
      </p>
    </section>
  );
}
function years(k: Model): string[] {
  if (k === "bands12") return ["y1", "b2"];
  if (k === "bands123") return ["y1", "b2", "b3"];
  if (k === "years12") return ["y1", "y2"];
  if (k === "years123") return ["y1", "y2", "y3"];
  if (k.startsWith("band")) return ["b" + k.at(-1)];
  if (k.startsWith("year")) return ["y" + k.at(-1)];
  if (k.startsWith("pay")) return [k === "pay365" ? "y1" : "d" + k.slice(3)];
  return ["n" + k.at(-1)];
}
function period(id: string, monthly: boolean) {
  const n = Number(id.slice(1));
  if (id.startsWith("n")) return "按决定日倒排取前 " + n + " 笔";
  const scale = monthly ? 12 : 365;
  const oldest = id.startsWith("d") ? n : n * scale;
  const newest = id.startsWith("b") ? (n - 1) * scale + 1 : 1;
  return "−" + num(oldest) + " 至 −" + num(newest) + (monthly ? " 月" : " 天");
}
export function TimeWindows({ pair, table, jump }: Panel) {
  const [a, k] = pair;
  const year = !short.includes(k);
  const cover: Record<string, number> = data.audit[table].windows;
  const monthly = ["card", "pos", "monthly"].includes(table);
  const next = (id: Model, base: Model = "all") =>
    jump("windows", table, [base, id]);
  const sameSize: Partial<Record<Model, Model>> = {
    bands12: "years12",
    bands123: "years123",
  };
  const prior: Partial<Record<Model, Model>> = {
    years12: "year1",
    years123: "years12",
    bands12: "year1",
    bands123: "bands12",
  };
  const extra = sameSize[k],
    prev = prior[k];
  return (
    <>
      <div className="work-columns mt-panes">
        <section className="worksheet">
          <div className="hc-kicker">03　/　WINDOWS</div>
          <h2>保留全历史，再加时间窗口</h2>
          <p>
            列表统一对照 78 列全历史。点击一个窗口，查看边界、覆盖和逐折得分。
          </p>
          <div
            className="work-toggle mt-tabs"
            role="group"
            aria-label="窗口方法"
          >
            <button aria-pressed={!year} onClick={() => next("pay90")}>
              冠军 · 短窗
            </button>
            <button aria-pressed={year} onClick={() => next("bands123")}>
              亚军分年 · 对比累计
            </button>
          </div>
          <div className="mt-list">
            {(year ? windows.slice(6) : short).map((id) => {
              const comparison = compare(["all", id]);
              return (
                <button
                  key={id}
                  aria-pressed={id === k}
                  onClick={() => next(id)}
                >
                  <span>
                    {title(id)}
                    <small>
                      ＋{data.models[id].features - 78} 列 · {comparison.wins}/5
                      折改善
                    </small>
                  </span>
                  <b>{val(avg(id))}</b>
                  <strong className={tint(comparison.gain)}>
                    {signed(comparison.gain)}
                  </strong>
                </button>
              );
            })}
          </div>
        </section>
        <section className="worksheet" aria-live="polite">
          <div className="hc-kicker">
            {year ? "Onodera　/　ikiri_DS" : "Ryan　/　Home Aloan"}
          </div>
          <h2>{title(k)}</h2>
          {year ? (
            <>
              <p>
                亚军按第 1、2、3
                年分段统计。本站把边界日只归到较近的一段，另加累计窗口作对照。三段分别看每一年，三层则同时看近一年、近两年和近三年。
              </p>
              <label className="mt-selector">
                观察表
                <select
                  aria-label="窗口覆盖表"
                  value={table}
                  onChange={(e) =>
                    jump("windows", e.target.value as Table, pair)
                  }
                >
                  {tables.map((t) => (
                    <option key={t} value={t}>
                      {meta[t].label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <p>
              {table === "pay"
                ? "冠军成员 Ryan 按应还日切出短窗。本站在同一窗口里先合并分笔还款，再做合同级统计。"
                : "Ryan 比较最近几笔申请。按笔数截取会保留很久以前的申请，按天数截取才限定历史新旧。"}
            </p>
          )}
          <p>{meta[table].time}</p>
          <div className="mt-coverage">
            {["", ...years(k)].map((id) => {
              const count = cover[table + (id ? "_" + id : "")];
              return (
                <div key={id}>
                  <span>
                    {id ? period(id, monthly) : "全历史"}
                    <b>{pct(count / data.dev)}</b>
                  </span>
                  <div>
                    <i style={{ width: pct(count / data.dev) }} />
                  </div>
                  <small>
                    {num(count)} 笔有{meta[table].label}记录
                  </small>
                </div>
              );
            })}
          </div>
          <div className="mt-hint">
            {year
              ? "切换观察表只改变覆盖说明。模型同时增加六张表的特征，分日和分月的表分别按 365 天和 12 个整月回看。"
              : "只有这张表新增 6 列。窗口内空白的申请仍参与训练，计数填零，其他统计留空。"}
          </div>
          {(extra || prev) && (
            <>
              <h3>换一个对照</h3>
              <div className="work-actions mt-change">
                <button aria-pressed={a === "all"} onClick={() => next(k)}>
                  全历史
                </button>
                {prev && (
                  <button
                    aria-pressed={a === prev}
                    onClick={() => next(k, prev)}
                  >
                    少一组窗口
                  </button>
                )}
                {extra && (
                  <button
                    aria-pressed={a === extra}
                    onClick={() => next(k, extra)}
                  >
                    同列数的累计窗口
                  </button>
                )}
              </div>
              <p>
                与「{title(a)}」相比，折均 AUC 变化{" "}
                <b className={tint(compare(pair).gain)}>
                  {signed(compare(pair).gain)}
                </b>
                ，{compare(pair).wins}/5 折改善。
              </p>
            </>
          )}
          <div className="hc-resources">
            {year ? (
              <>
                <Repo table={table} />
                <a
                  href={
                    source.code.replace("/tree/", "/blob/") +
                    "/py/303_aggregate-2y.py#L26-L44"
                  }
                  target="_blank"
                  rel="noreferrer"
                  className="text-link"
                >
                  分期第 2 年 <ArrowUpRight />
                </a>
              </>
            ) : (
              <a
                href={source.first}
                target="_blank"
                rel="noreferrer"
                className="text-link"
              >
                冠军复盘 · Ryan <ArrowUpRight />
              </a>
            )}
          </div>
        </section>
      </div>
      {year && <WindowExample key={String(monthly)} monthly={monthly} />}
    </>
  );
}
export function Ablation({ table, pair, jump }: Panel) {
  const solo: Pair = ["scores", only(table)],
    remove: Pair = [drop(table), "all"];
  const included = compare(solo),
    marginal = compare(remove);
  return (
    <div className="mt-ablation">
      <section className="worksheet">
        <div className="hc-kicker">04　/　ABLATION</div>
        <h2>每张表，做两次对照</h2>
        <p>
          单加收益等于加表后的 AUC 减去主表 AUC。移除损失等于六表全历史 AUC
          减去移除该组后重训的 AUC。两列正值都表示保留更好。
        </p>
        <div className="mt-matrix">
          <div>
            <span>来源</span>
            <span>覆盖</span>
            <span>单加收益</span>
            <span>移除损失</span>
          </div>
          {tables.map((t) => {
            const gain = compare(["scores", only(t)]).gain,
              cost = compare([drop(t), "all"]).gain;
            return (
              <button
                key={t}
                aria-pressed={t === table}
                onClick={() => jump("ablation", t, [drop(t), "all"])}
              >
                <span>{meta[t].label}</span>
                <span>{pct(data.audit[t].covered / data.dev)}</span>
                {[gain, cost].map((x, i) => (
                  <strong className={tint(x)} key={i}>
                    <i
                      style={{
                        width: Math.min(100, Math.abs(x) * 14000) + "%",
                      }}
                    />
                    {signed(x)}
                  </strong>
                ))}
              </button>
            );
          })}
        </div>
        <div className="mt-hint">
          <b>第一张表怎么选？</b> 单独加入时 POS
          贷款增益最大。等其他五组都在时，移除分期还款损失最大。试着点这两行，比较它们能带来多少额外信息。
        </div>
      </section>
      <section className="worksheet" aria-live="polite">
        <div className="hc-kicker">
          <Network /> {meta[table].file}
        </div>
        <h2>{meta[table].label}还提供多少新信息？</h2>
        <div className="mt-list">
          {(
            [
              ["单独加入", solo],
              ["移除重训", remove],
            ] as [string, Pair][]
          ).map(([label, p]) => {
            const d = compare(p);
            return (
              <button
                aria-pressed={p[0] === pair[0] && p[1] === pair[1]}
                key={label}
                onClick={() => jump("ablation", table, p)}
              >
                <span>
                  {label}
                  <small>{d.wins}/5 折保留更好</small>
                </span>
                <strong className={tint(d.gain)}>{signed(d.gain)}</strong>
              </button>
            );
          })}
        </div>
        <p>
          {marginal.gain <= 0
            ? "其他五组已经在场时，这组的平均增益没有保持为正。先查看各折的波动，再决定是否为它承担计算成本。"
            : marginal.gain < included.gain
              ? "其他五组在场后，保留这一组的增量变小。它可能和别的表描述了相似行为，不能把六项单加收益直接相加。"
              : "其他表在场后，仍能看到这一组的增量。可以进一步检查它在不同覆盖人群上的表现。"}
        </p>
        <div className="mt-hint">
          每次只移除该表的 6
          个输入列。关联子表所需的键、归属检查与时间规则都保留，其他输入保持不变。
        </div>
        <button className="text-link" onClick={() => jump("map", table)}>
          追溯字段来源 <ArrowRight />
        </button>
      </section>
    </div>
  );
}
