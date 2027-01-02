import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  FlaskConical,
  Search,
} from "lucide-react";
import {
  studies,
  methods,
  solutions,
  type Competition,
  type Visit,
  type Technique,
} from "./catalog";
import { ExampleLink, Hits } from "./lookup";
import snippets from "../data/examples.json";
import { practiceFor, stages, type Stage } from "./practice-shared";
import type { Journal } from "./learning";

function Quiz({ entry }: { entry: Technique }) {
  const [answer, choose] = useState<boolean>();
  return (
    <section className="quiz">
      <h3>判断题</h3>
      <p>{entry.quiz}</p>
      <div>
        {[true, false].map((x) => (
          <button
            key={String(x)}
            aria-pressed={answer === x}
            onClick={() => choose(x)}
          >
            {x ? "正确" : "错误"}
          </button>
        ))}
      </div>
      <p aria-live="polite">
        {answer !== undefined && (
          <>
            <b>{answer === entry.answer ? "答对了。" : "再想一步。"}</b>
            {entry.explain}
          </>
        )}
      </p>
    </section>
  );
}

export default function Guide({
  id,
  rows,
  visit,
  back,
  journal,
}: {
  id: string;
  rows: Competition[];
  visit: Visit;
  back: () => void;
  journal: Journal;
}) {
  const [group, changeGroup] = useState("全部");
  const [term, search] = useState("");
  const entry = Object.hasOwn(methods, id) ? methods[id] : null;
  const entries = Object.entries(methods);
  if (!entry) {
    const words = term.toLowerCase().trim().split(/\s+/);
    const items = entries.filter(
      ([, t]) =>
        (group === "全部" || t.group === group) &&
        words.every((w) =>
          [t.zh, t.en, ...t.aliases, t.question, t.why]
            .join(" ")
            .toLowerCase()
            .includes(w),
        ),
    );
    return (
      <section className="hub">
        <div className="between">
          <div>
            <h1>技术百科</h1>
            <p>从建模问题出发，找到可以对照阅读的比赛方案。</p>
          </div>
          <label className="search">
            <Search />
            <input
              placeholder="查术语、别名或问题"
              aria-label="搜索技术百科"
              value={term}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        </div>
        <div className="chips">
          {["全部", ...new Set(entries.map(([, t]) => t.group))].map((x) => (
            <button
              key={x}
              aria-pressed={group === x}
              onClick={() => changeGroup(x)}
            >
              {x}
            </button>
          ))}
        </div>
        <div className="tiles">
          {items.map(([key, t]) => {
            const uses = Object.values(solutions).filter((s) =>
              s.techniques.includes(key),
            ).length;
            return (
              <button
                className="tile"
                key={key}
                onClick={() => visit({ learn: key })}
              >
                <span className="overline">
                  {t.group} {uses > 0 && " · " + uses + " 份方案"}
                  {(t.lab || practiceFor(key)) && " · 可实验"}
                  {journal.data.done.includes(key) && " · 已学完"}
                </span>
                <strong>{t.zh}</strong>
                <span>{t.en !== t.zh ? t.en : t.aliases[0].toUpperCase()}</span>
                <span>
                  {t.question}
                  <ArrowRight />
                </span>
              </button>
            );
          })}
        </div>
        {!items.length && (
          <div className="empty">
            <h3>这个分类下暂无相关词条</h3>
            <button
              className="primary"
              onClick={() => {
                changeGroup("全部");
                search("");
              }}
            >
              查看全部技术
            </button>
          </div>
        )}
      </section>
    );
  }
  const used = rows.filter((c) =>
    c.note!.solutions.some((k) => solutions[k].techniques.includes(id)),
  );
  const examples = rows.filter((c) => studies[c.id]?.methods.includes(id));
  const exercises = snippets.filter((item) => item.methods.includes(id));
  const practice = practiceFor(id);
  const saved = journal.data.bookmarks.includes(id);
  return (
    <div className="reader guide">
      <div className="between">
        <button className="return" onClick={back}>
          <ArrowLeft />
          返回
        </button>
        <button className="text-link" onClick={() => visit({ learn: "all" })}>
          全部技术 <ArrowRight />
        </button>
      </div>
      <div className="intro">
        <div className="between">
          <div className="overline">
            {entry.group} · {entry.en}
          </div>
          <button
            className="bookmark"
            aria-label="收藏技术"
            aria-pressed={saved}
            onClick={() => journal.bookmark(id)}
          >
            <Bookmark fill={saved ? "currentColor" : "none"} />
          </button>
        </div>
        <h1>{entry.zh}</h1>
        <p>{entry.question}</p>
      </div>
      <div className="guide-body">
        <section className="steps">
          {[
            ["原理", entry.why],
            ["怎么做", entry.how],
            ["常见错误", entry.trap],
          ].map(([label, text]) => (
            <div key={label}>
              <b>{label}</b>
              <p>{text}</p>
            </div>
          ))}
          <div className="practice-links">
            {practice && (
              <button className="primary" onClick={() => visit(practice)}>
                表格实战 ·{" "}
                {practice.work === "home-credit-multi"
                  ? "多表聚合"
                  : practice.work === "home-credit-models" &&
                      practice.step !== "tuning"
                    ? practice.step === "blend"
                      ? "Blending"
                      : "Stacking"
                    : stages[practice.step as Stage]}{" "}
                <ArrowRight />
              </button>
            )}
            {entry.lab && (
              <button
                className="primary"
                onClick={() => visit({ lab: entry.lab })}
              >
                <FlaskConical />
                动手验证
              </button>
            )}
            {exercises.map((item) => (
              <ExampleLink key={item.id} id={item.id} visit={visit} />
            ))}
          </div>
        </section>
        <Quiz key={id} entry={entry} />
      </div>
      {examples.length > 0 && (
        <div className="actions">
          {examples.map((c) => (
            <button key={c.id} onClick={() => visit({ read: c.id })}>
              {c.note!.name} · {studies[c.id].question}
              <ArrowRight />
            </button>
          ))}
        </div>
      )}
      {used.length > 0 && (
        <>
          <h2>跨赛研读</h2>
          {used.map((c) => (
            <section className="related" key={c.id}>
              <h3>
                {c.note!.name} · {c.note!.zh}
              </h3>
              <Hits
                visit={visit}
                repos={c.note!.solutions.filter((k) =>
                  solutions[k].techniques.includes(id),
                )}
                c={c}
                topic={id}
              />
            </section>
          ))}
        </>
      )}
      {journal.data.done.includes(id) ? (
        <button className="primary" onClick={() => journal.complete(id)}>
          <Check />
          已学完 · 撤销
        </button>
      ) : (
        <button className="primary" onClick={() => journal.complete(id)}>
          标记学完
        </button>
      )}
    </div>
  );
}
