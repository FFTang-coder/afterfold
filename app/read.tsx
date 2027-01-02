"use client";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  Lightbulb,
  Plus,
  Check,
  FlaskConical,
  Code2,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  basePath,
  lessons,
  studies,
  solutions,
  type Competition,
  type Visit,
  type Evidence,
  type FileRef,
  type Study,
} from "./catalog";
import { ExampleLink, MethodTags } from "./lookup";
import {
  scenarios,
  startPractice,
  type Stage,
  stages,
} from "./practice-shared";
import type { Task } from "./practice-metrics";
import type { Journal } from "./learning";
const fields = [
  ["validation", "验证策略"],
  ["feature", "特征工程"],
  ["model", "模型与实现"],
  ["blend", "融合方式"],
] as const;

function RelatedPractice({
  task,
  id,
  visit,
}: {
  task: string;
  id: string;
  visit: Visit;
}) {
  if (task === "多分类") return null;
  const work: Task = task === "二分类" ? "credit" : "retail";
  const step: Stage =
    id === scenarios.credit.competition
      ? "features"
      : id === scenarios.retail.competition
        ? "ablation"
        : task === "二分类"
          ? "tuning"
          : task === "时间序列"
            ? "features"
            : "errors";
  return (
    <div className="actions">
      <button onClick={() => visit(startPractice(work, step))}>
        实战 · {scenarios[work].name}的{stages[step]}（合成数据）
        <ArrowRight />
      </button>
    </div>
  );
}

function Link({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <a className="source" href={url} target="_blank" rel="noopener noreferrer">
      {children}
      <ArrowUpRight size={15} />
    </a>
  );
}

function Source({ repo, proof }: { repo: string; proof: Evidence }) {
  function url({ file, lines }: FileRef) {
    const path = file.split("/").map(encodeURIComponent).join("/");
    return `https://github.com/${repo}/blob/${proof.revision}/${path}${lines ? "#" + lines : ""}`;
  }
  return (
    <section className="evidence">
      <strong>
        <Code2 /> 源码核对
      </strong>
      <p>{proof.observation}</p>
      <Link url={url(proof)}>{proof.file}</Link>
      <div className="locator">定位到 {proof.locator}</div>
      {proof.related && (
        <Link url={url(proof.related)}>{proof.related.file}</Link>
      )}
    </section>
  );
}

function Overview({ guide, visit }: { guide: Study; visit: Visit }) {
  return (
    <section id="overview" className="overview">
      <h2>{guide.question}</h2>
      <div className="steps">
        {[
          ["预测边界", guide.target],
          ["如何评分", guide.metric],
          ["基线模型", guide.baseline],
          ["验证设计", guide.split],
          ["容易出错", guide.pitfall],
          ["迁移到演出预测", guide.transfer],
        ].map(([label, text]) => (
          <div key={label}>
            <b>{label}</b>
            <p>{text}</p>
          </div>
        ))}
      </div>
      <MethodTags ids={guide.methods} visit={visit} />
      <button className="text-link" onClick={() => visit({ lab: guide.lab })}>
        <FlaskConical />
        去实验室试试{lessons[guide.lab]}
        <ArrowRight />
      </button>
    </section>
  );
}
function Notes({
  repos,
  focus,
  visit,
}: {
  repos: string[];
  focus?: string;
  visit: Visit;
}) {
  const selected = focus && repos.includes(focus) ? focus : repos[0];
  function reveal(repo: string) {
    const el = document.getElementById(
      "solution-" + repos.indexOf(repo),
    ) as HTMLDetailsElement;
    el.open = true;
    el.scrollIntoView({ block: "start" });
    el.querySelector("summary")?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (focus && repos.includes(focus)) {
      const frame = requestAnimationFrame(() => reveal(focus));
      return () => cancelAnimationFrame(frame);
    }
  }, [focus, repos]);
  return (
    <>
      <h2 id="compare">方案对比</h2>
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
              {repos.map((repo) => (
                <th key={repo}>
                  <button onClick={() => reveal(repo)}>
                    {solutions[repo].rank} · {repo.split("/")[0]}
                    <br />
                    {solutions[repo].title}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {fields.map(([k, label]) => (
              <tr key={k}>
                <th>{label}</th>
                {repos.map((repo) => (
                  <td key={repo}>
                    {solutions[repo][k] || <span>未披露</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="caption">
        点击表头查看作者方案。未披露表示现有资料未说明，榜单成绩来自公开资料，未经本站复现。
      </p>
      <h2>方案研读</h2>
      {repos.map((repo, i) => {
        const s = solutions[repo];
        return (
          <details
            key={repo}
            open={selected === repo}
            id={"solution-" + i}
            className="note"
          >
            <summary>
              <span>{s.rank}</span>
              <b>{s.title}</b>
              <ChevronDown />
            </summary>
            <div className="note-body">
              <div>
                <Link url={"https://github.com/" + repo}>
                  {repo.split("/")[0]} · 原文与代码
                </Link>
                <p>{s.summary}</p>
                <MethodTags ids={s.techniques} visit={visit} />
              </div>
              {s.evidence && <Source repo={repo} proof={s.evidence} />}
            </div>
            {s.why && (
              <div className="insight">
                <p>
                  <b>方法解读</b>　{s.why}
                </p>
                <p>
                  <b>迁移限制</b>　{s.risk}
                </p>
              </div>
            )}
          </details>
        );
      })}
    </>
  );
}

function RawSources({ c }: { c: Competition }) {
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
        .catch(() => {
          if (active) setFailed(true);
        });
    return () => {
      active = false;
    };
  }, [c.id, c.count]);
  return (
    <>
      <h2 id="sources">
        原始方案索引 <small>{c.count}</small>
      </h2>
      {!c.note && (
        <p className="caption">本场暂未收录中文研读，以下为原始索引。</p>
      )}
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
    </>
  );
}

export default function Read({
  c,
  mark,
  back,
  focus,
  visit,
  journal,
}: {
  c: Competition;
  mark: React.ReactNode;
  back: () => void;
  focus?: string;
  visit: Visit;
  journal: Journal;
}) {
  const n = c.note,
    guide = studies[c.id];
  const items =
    guide?.experiments ??
    (n
      ? [
          {
            id: "practice",
            title: n.zh,
            change: n.experiment,
            measure: "",
            example: "",
          },
        ]
      : []);
  return (
    <div className="reader">
      <div className="between">
        <button className="return" onClick={back}>
          <ArrowLeft />
          返回
        </button>
        {mark}
      </div>
      <div className={"intro" + (guide ? " deep-intro" : "")}>
        <div>
          <div className="overline">
            {guide && "深度研读 · "}
            {c.year} · {c.kind}
            {c.teams &&
              " · " + Number(c.teams).toLocaleString("en-US") + " 支队伍"}
          </div>
          <h1>{n?.zh || c.alias || c.title}</h1>
          {(n || c.alias) && <div className="english">{c.title}</div>}
          <div className="tags">
            {[
              n?.task,
              n?.metric || c.metric,
              ...((guide ? [guide.unit, guide.cutoff] : n?.tags) || []),
            ]
              .filter((x) => x && x !== "-")
              .map((t) => (
                <span key={t}>{t}</span>
              ))}
          </div>
          <p>{n?.brief || c.description}</p>
          {n && !guide && (
            <p>
              <strong>难点　</strong>
              {n.issue}
            </p>
          )}
          <Link url={c.url}>Kaggle 赛题</Link>
        </div>
        {guide && n && (
          <div
            className="intro-art"
            style={{
              backgroundImage: `url(${basePath}/art/card-${n.art}.webp)`,
            }}
          />
        )}
      </div>
      {n && (
        <>
          <div className="reader-links">
            {c.id === scenarios.credit.competition && (
              <button onClick={() => visit({ work: "home-credit-multi" })}>
                多表特征实战 <ArrowRight />
              </button>
            )}
            {c.id === scenarios.credit.competition && (
              <button onClick={() => visit({ work: "home-credit-models" })}>
                调参与融合 <ArrowRight />
              </button>
            )}
            {c.id === scenarios.credit.competition && (
              <button onClick={() => visit({ work: "home-credit" })}>
                主表基线 <ArrowRight />
              </button>
            )}
            {guide && (
              <button
                onClick={() =>
                  document.getElementById("overview")?.scrollIntoView()
                }
              >
                建模拆解
              </button>
            )}
            <button
              onClick={() =>
                document.getElementById("compare")?.scrollIntoView()
              }
            >
              方案对比
            </button>
            <button
              onClick={() =>
                document.getElementById("practice")?.scrollIntoView()
              }
            >
              对照实验
            </button>
            <button
              onClick={() =>
                document.getElementById("sources")?.scrollIntoView()
              }
            >
              原始链接 · {c.count}
            </button>
          </div>
          {guide && <Overview guide={guide} visit={visit} />}
          <Notes repos={n.solutions} focus={focus} visit={visit} />
          <h2 id="practice">对照实验</h2>
          <p className="caption">
            AfterFold
            练习建议。每轮只改变一个因素，记录数据版本、切分和随机种子。
          </p>
          <RelatedPractice task={n.task} id={c.id} visit={visit} />
          <div className="trials">
            {items.map((item) => {
              const key = c.id + "/" + item.id,
                added = journal.has(key);
              return (
                <section key={key}>
                  <h3>
                    <Lightbulb />
                    {item.title}
                  </h3>
                  <p>{item.change}</p>
                  {item.measure && (
                    <p>
                      <b>观察</b>　{item.measure}
                    </p>
                  )}
                  {item.example && (
                    <ExampleLink id={item.example} visit={visit} />
                  )}
                  <button
                    className="text-link"
                    onClick={() =>
                      added
                        ? visit({ study: "trials", trial: key })
                        : journal.add(key, c.id, item)
                    }
                  >
                    {added ? (
                      <>
                        <Check />
                        已加入 · 查看记录
                      </>
                    ) : (
                      <>
                        <Plus />
                        加入实验清单
                      </>
                    )}
                  </button>
                </section>
              );
            })}
          </div>
        </>
      )}
      <RawSources c={c} />
    </div>
  );
}
