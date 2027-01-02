"use client";
import { useState, useEffect } from "react";
import {
  ArrowRight,
  Bookmark,
  Download,
  FileText,
  Upload,
  Check,
  FlaskConical,
} from "lucide-react";
import paths from "../data/paths.json";
import notes from "../data/notes.json";
import { methods, studies, type Competition, type Visit } from "./catalog";
import {
  empty,
  parseJournal,
  mergeProgress,
  download,
  type Progress,
  type Trial,
} from "./journal";
import { ExampleLink, MethodTags } from "./lookup";
import {
  resumeTrial,
  startPractice,
  stages,
  type Stage,
} from "./practice-shared";

const storageKey = "afterfold.study.v1";
const parse = (raw: string) =>
  parseJournal(raw, Object.keys(methods), Object.keys(notes));
const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter((x) => x !== id) : [id, ...list];
export function useJournal() {
  const [data, set] = useState<Progress>(empty);
  const [unavailable, warn] = useState(false);
  useEffect(() => {
    function read(e?: StorageEvent) {
      if (e?.key && e.key !== storageKey) return;
      try {
        const raw = localStorage.getItem(storageKey);
        set(raw ? parse(raw) : empty);
      } catch {
        warn(true);
      }
    }
    read();
    window.addEventListener("storage", read);
    return () => window.removeEventListener("storage", read);
  }, []);
  function save(value: Progress) {
    set(value);
    try {
      localStorage.setItem(storageKey, JSON.stringify(value));
      warn(false);
    } catch {
      warn(true);
    }
  }
  const has = (key: string) => data.trials.some((t) => t.key === key);
  return {
    data,
    unavailable,
    has,
    bookmark: (key: string) =>
      save({ ...data, bookmarks: toggle(data.bookmarks, key) }),
    complete: (key: string) => save({ ...data, done: toggle(data.done, key) }),
    add: (
      key: string,
      competition: string,
      item: Pick<Trial, "title" | "change" | "measure"> &
        Partial<Pick<Trial, "baseline" | "result">>,
    ) => {
      if (!has(key))
        save({
          ...data,
          trials: [
            {
              ...item,
              key,
              competition,
              baseline: item.baseline ?? "",
              result: item.result ?? "",
              reflection: "",
              finished: false,
            },
            ...data.trials,
          ],
        });
    },
    edit: (key: string, patch: Partial<Trial>) =>
      save({
        ...data,
        trials: data.trials.map((t) =>
          t.key === key ? { ...t, ...patch } : t,
        ),
      }),
    remove: (key: string) =>
      save({ ...data, trials: data.trials.filter((t) => t.key !== key) }),
    restore: (raw: string) => save(mergeProgress(data, parse(raw))),
  };
}
export type Journal = ReturnType<typeof useJournal>;

function RecordForm({
  t,
  name,
  journal,
  visit,
}: {
  t: Trial;
  name: string;
  journal: Journal;
  visit: Visit;
}) {
  const [confirm, ask] = useState(false);
  const practice = resumeTrial(t.competition, t.key);
  const exercise = studies[t.competition]?.experiments.find(
    (item) => t.key === t.competition + "/" + item.id,
  );
  return (
    <section className="record" id={"trial-" + t.key}>
      <div className="between">
        <button
          className="text-link"
          onClick={() => visit({ read: t.competition })}
        >
          {name}
          <ArrowRight />
        </button>
        <label>
          <input
            type="checkbox"
            checked={t.finished}
            onChange={(e) =>
              journal.edit(t.key, { finished: e.target.checked })
            }
          />{" "}
          已完成
        </label>
      </div>
      <h3>{t.title}</h3>
      <p>{t.change}</p>
      {t.measure && (
        <p>
          <b>观察</b>　{t.measure}
        </p>
      )}
      {exercise && <ExampleLink id={exercise.example} visit={visit} />}
      {practice && (
        <button className="text-link" onClick={() => visit(practice)}>
          恢复这组实战对照 <ArrowRight />
        </button>
      )}
      <div className="fields">
        {(
          [
            ["baseline", "基线与切分", "数据版本、折号、种子、基线分数"],
            ["result", "改动与结果", "唯一改动、逐折差值、最差子集"],
            ["reflection", "复盘与下一步", "结论、适用边界、下一轮假设"],
          ] as const
        ).map(([k, label, hint]) => (
          <label key={k}>
            {label}
            <textarea
              rows={3}
              placeholder={hint}
              value={t[k]}
              onChange={(e) => journal.edit(t.key, { [k]: e.target.value })}
            />
          </label>
        ))}
      </div>
      <div className="actions">
        {confirm ? (
          <>
            <button onClick={() => journal.remove(t.key)}>
              确认移除并删除记录
            </button>
            <button onClick={() => ask(false)}>取消</button>
          </>
        ) : (
          <button onClick={() => ask(true)}>移除实验</button>
        )}
      </div>
    </section>
  );
}

export default function Learning({
  tab,
  trial,
  rows,
  visit,
  journal,
  saved,
}: {
  tab: string;
  trial?: string;
  rows: Competition[];
  visit: Visit;
  journal: Journal;
  saved: number;
}) {
  const { done, bookmarks, trials } = journal.data;
  const hasTrial = !!trial && journal.has(trial);
  useEffect(() => {
    if (tab === "trials" && hasTrial) {
      document
        .getElementById("trial-" + trial)
        ?.scrollIntoView({ block: "start" });
    }
  }, [tab, trial, hasTrial]);
  const [message, report] = useState("");
  const name = (id: string) => rows.find((c) => c.id === id)!.note!.name;
  const labels = (ids: string[]) =>
    ids.map((id) => methods[id].zh).join("、") || "暂无";
  function markdown() {
    const lines = [
      "# AfterFold 学习笔记",
      "## 已学技术",
      labels(done),
      "## 收藏技术",
      labels(bookmarks),
      ...trials.flatMap((t) => [
        "## " + name(t.competition) + " · " + t.title,
        t.finished ? "已完成" : "进行中",
        t.change,
        t.measure,
        "### 基线与切分",
        t.baseline,
        "### 改动与结果",
        t.result,
        "### 复盘与下一步",
        t.reflection,
      ]),
    ];
    download("afterfold.md", lines.join("\n\n"), "text/markdown");
  }
  return (
    <section className="hub">
      <div className="between">
        <div>
          <h1>我的学习</h1>
          <p>
            已学 {done.length} / {Object.keys(methods).length} 项技术　·　已完成{" "}
            {trials.filter((t) => t.finished).length} / {trials.length} 项实验
          </p>
        </div>
        <button className="primary" onClick={() => visit({ saved: "1" })}>
          <Bookmark />
          收藏比赛 · {saved}
        </button>
      </div>
      <div className="chips">
        {[
          ["path", "学习路线"],
          ["bookmarks", "收藏技术 · " + bookmarks.length],
          ["trials", "实验清单 · " + trials.length],
        ].map(([id, label]) => (
          <button
            key={id}
            aria-pressed={id === tab}
            onClick={() => visit({ study: id })}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "trials" ? (
        trials.length ? (
          trials.map((t) => (
            <RecordForm
              key={t.key}
              name={name(t.competition)}
              t={t}
              journal={journal}
              visit={visit}
            />
          ))
        ) : (
          <div className="empty">
            <h3>去案例的「对照实验」挑一项练习</h3>
            <button
              className="primary"
              onClick={() => visit({ read: "m5-forecasting-accuracy" })}
            >
              从 M5 开始
              <ArrowRight />
            </button>
          </div>
        )
      ) : tab === "bookmarks" ? (
        bookmarks.length ? (
          <MethodTags ids={bookmarks} visit={visit} />
        ) : (
          <div className="empty">
            <h3>在词条右上角收藏你想重读的技术</h3>
            <button className="primary" onClick={() => visit({ learn: "all" })}>
              浏览技术百科
              <ArrowRight />
            </button>
          </div>
        )
      ) : (
        <div className="route">
          {paths.map((p, i) => {
            const count = p.methods.filter((id) => done.includes(id)).length;
            return (
              <section key={p.title}>
                <span>
                  {count === p.methods.length ? (
                    <Check />
                  ) : (
                    String(i + 1).padStart(2, "0")
                  )}
                </span>
                <div>
                  <h3>
                    {p.title}{" "}
                    <small>
                      {count} / {p.methods.length}
                    </small>
                  </h3>
                  <p>{p.goal}</p>
                  <MethodTags ids={p.methods} visit={visit} done={done} />
                  <div className="actions">
                    {(p.step === "tuning" || p.methods.includes("stack")) && (
                      <button
                        onClick={() =>
                          visit({
                            work: "home-credit-models",
                            step: p.step === "tuning" ? "tuning" : "blend",
                          })
                        }
                      >
                        Home Credit{" "}
                        {p.step === "tuning" ? "三模型调参" : "融合对照"}{" "}
                        <ArrowRight />
                      </button>
                    )}
                    {p.methods.includes("aggregate") && (
                      <button
                        onClick={() => visit({ work: "home-credit-multi" })}
                      >
                        Home Credit 多表 <ArrowRight />
                      </button>
                    )}
                    {p.work === "credit" && (
                      <button
                        onClick={() =>
                          visit({ work: "home-credit", step: p.step })
                        }
                      >
                        Home Credit 真题 <ArrowRight />
                      </button>
                    )}
                    {p.work && p.step && (
                      <button
                        onClick={() => visit(startPractice(p.work!, p.step!))}
                      >
                        实战 · {stages[p.step as Stage]} <ArrowRight />
                      </button>
                    )}
                    {p.cases.map((id) => (
                      <button key={id} onClick={() => visit({ read: id })}>
                        {name(id)} <ArrowRight />
                      </button>
                    ))}
                    <button onClick={() => visit({ lab: p.lab })}>
                      <FlaskConical />
                      {p.lab.startsWith("code") ? "代码示例" : "互动实验"}
                    </button>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      )}
      <div className="backup">
        <h3>本地学习记录</h3>
        <p>
          本浏览器自动保存技术收藏、学习进度和实验记录。换设备前可备份
          JSON，导入时保留已有的同名实验。比赛收藏单独保存。
        </p>
        <div className="actions">
          <button onClick={markdown}>
            <FileText />
            导出 Markdown
          </button>
          <button
            onClick={() =>
              download(
                "afterfold.json",
                JSON.stringify(journal.data, null, 2),
                "application/json",
              )
            }
          >
            <Download />
            备份 JSON
          </button>
          <label className="upload">
            <Upload />
            导入 JSON
            <input
              type="file"
              accept="application/json,.json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                try {
                  journal.restore(await file.text());
                  report("已合并学习记录。");
                } catch {
                  report("文件无法识别，请选择 AfterFold 导出的 JSON。");
                }
              }}
            />
          </label>
        </div>
        <p role="status">{message}</p>
      </div>
    </section>
  );
}
