"use client";
import { ArrowLeft, ArrowUpRight, ChevronDown, Lightbulb } from "lucide-react";
import { useEffect, useState } from "react";
import type { Competition } from "./page";
const fields = [
  ["feature", "特征工程"],
  ["validation", "验证策略"],
  ["model", "模型与实现"],
  ["blend", "融合方式"],
] as const;
function Link({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <a className="source" href={url} target="_blank" rel="noopener noreferrer">
      {children}
      <ArrowUpRight size={15} />
    </a>
  );
}
export default function Read({
  c,
  mark,
  back,
}: {
  c: Competition;
  mark: React.ReactNode;
  back: () => void;
}) {
  const n = c.note;
  const [sources, setSources] = useState<string[][]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    if (c.count)
      import("../data/index.json")
        .then((m) => {
          if (active)
            setSources(m.default.find((x) => x.id === c.id)?.links || []);
        })
        .catch(() => setFailed(true));
    return () => {
      active = false;
    };
  }, [c.id, c.count]);
  return (
    <div className="reader">
      <div className="between">
        <button className="return" onClick={back}>
          <ArrowLeft /> 返回列表
        </button>
        {mark}
      </div>
      <div className="intro">
        <div className="overline">
          {c.year} · {c.kind}
          {c.teams &&
            " · " + Number(c.teams).toLocaleString("en-US") + " 支队伍"}
        </div>
        <h1>{n?.zh || c.alias || c.title}</h1>
        {(n || c.alias) && <div className="english">{c.title}</div>}
        <div className="tags">
          {[n?.task, n?.metric || c.metric, ...(n?.tags || [])]
            .filter((x) => x && x !== "-")
            .map((t) => (
              <span key={t}>{t}</span>
            ))}
        </div>
        <p>{n?.brief || c.description}</p>
        {n && (
          <p>
            <strong>难点　</strong>
            {n.issue}
          </p>
        )}
        <Link url={c.url}>Kaggle 赛题</Link>
      </div>
      {n && (
        <>
          <h2>方案对比</h2>
          <div
            className="comparison"
            tabIndex={0}
            role="region"
            aria-label="方案横向对比"
          >
            <table>
              <thead>
                <tr>
                  <th>方案</th>
                  {n.solutions.map((s, i) => (
                    <th key={s.repo}>
                      <button
                        onClick={() => {
                          const el = document.getElementById(
                            "solution-" + i,
                          ) as HTMLDetailsElement;
                          el.open = true;
                          el.scrollIntoView({ block: "center" });
                        }}
                      >
                        {s.rank} · {s.repo.split("/")[0]}
                        <br />
                        {s.title}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {fields.map(([k, label]) => (
                  <tr key={k}>
                    <th>{label}</th>
                    {n.solutions.map((s) => (
                      <td key={s.repo}>{s[k] || <span>未披露</span>}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="caption">
            根据作者公开资料整理，未复现实验。「未披露」表示所查资料未明确说明。
          </p>
          <h2>方案研读</h2>
          {n.solutions.map((s, i) => (
            <details
              key={s.repo}
              open={i === 0}
              id={"solution-" + i}
              className="note"
            >
              <summary>
                <span>{s.rank}</span>
                <b>{s.title}</b>
                <ChevronDown />
              </summary>
              <p>{s.summary}</p>
              <Link url={"https://github.com/" + s.repo}>
                {s.repo.split("/")[0]} · 原文与代码
              </Link>
            </details>
          ))}
          <div className="experiment">
            <b>
              <Lightbulb /> AfterFold 实验建议
            </b>
            <p>{n.experiment}</p>
          </div>
        </>
      )}
      <h2>
        原始方案索引 <small>{c.count}</small>
      </h2>
      {!n && <p className="caption">本场暂未收录中文研读，以下为原始索引。</p>}
      {failed ? (
        <p>索引加载失败，请刷新重试。</p>
      ) : !c.count ? (
        <p>暂未收录公开方案。</p>
      ) : !sources.length ? (
        <p>读取中…</p>
      ) : (
        <div className="links">
          {sources.map(([rank, kind, url], i) => (
            <Link key={i} url={url}>
              {rank === "all solutions"
                ? "全部方案"
                : rank === "?"
                  ? "未标名次"
                  : "第 " + rank + " 名"}{" "}
              ·{" "}
              {kind === "code"
                ? "代码"
                : kind === "kernel"
                  ? "Notebook"
                  : "复盘"}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
