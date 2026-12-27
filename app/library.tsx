"use client";
import { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  Bookmark,
  ArrowRight,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Compass,
  Search,
  SlidersHorizontal,
  X,
  Moon,
  Sun,
  LayoutGrid,
  List,
  Check,
  Sparkles,
} from "lucide-react";
import type { Competition } from "./page";
import Read from "./read";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
const savedKey = "afterfold.bookmarks.v1";
const initial = {
  q: "",
  task: "",
  year: "",
  sort: "推荐排序",
  scope: "精选研读",
  limit: 12,
  links: false,
  tabular: false,
};
type Filters = typeof initial;
const tasks = ["全部", "二分类", "多分类", "回归", "时间序列"];
const titles = [
  "m5-forecasting-accuracy",
  "home-credit-default-risk",
  "recruit-restaurant-visitor-forecasting",
];
function route() {
  const url = new URL(location.href);
  return {
    saved: url.searchParams.has("saved"),
    id: url.searchParams.get("read"),
  };
}
function readSaved(): string[] {
  try {
    const a = JSON.parse(localStorage.getItem(savedKey) || "[]");
    return Array.isArray(a) ? a.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function matches(c: Competition, q: string) {
  if (!q) return true;
  const text = [
    c.title,
    c.id,
    c.alias,
    c.tabular ? "表格 Tabular" : "",
    c.year,
    c.description,
    c.metric,
    c.kind,
    c.task,
    c.note && JSON.stringify(c.note),
  ]
    .join(" ")
    .toLowerCase();
  return q
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((token) => text.includes(token));
}
function Feature({
  c,
  slide,
  change,
  open,
}: {
  c: Competition;
  slide: number;
  change: (n: number) => void;
  open: () => void;
}) {
  const n = c.note!;
  return (
    <section
      className="hero"
      style={{ backgroundImage: `url(${basePath}/art/${n.art}.webp)` }}
      aria-label="精选推荐"
    >
      <div className="hero-copy" key={c.id}>
        <div className="kicker">
          <Sparkles size={16} /> 本期精选 <i /> VOL. 0{slide + 1}
        </div>
        <h1>{n.name}</h1>
        <p>
          {n.zh} <span>·</span>{" "}
          {
            [
              "学习多层级时间序列预测",
              "用多表特征刻画还款行为",
              "从预订信息中提取客流信号",
            ][slide]
          }
        </p>
        <button className="cta" onClick={open}>
          阅读方案 <ArrowRight size={17} />
        </button>
      </div>
      <div className="pager">
        <span className="serial">
          0{slide + 1} <i /> 03
        </span>
        <button aria-label="上一期" onClick={() => change((slide + 2) % 3)}>
          <ChevronLeft />
        </button>
        <button aria-label="下一期" onClick={() => change((slide + 1) % 3)}>
          <ChevronRight />
        </button>
      </div>
    </section>
  );
}

export default function Library({
  rows,
  order,
}: {
  rows: Competition[];
  order: string[];
}) {
  const [view, setView] = useState<{ id: string | null; saved: boolean }>({
    saved: false,
    id: null,
  });
  const [saved, setSaved] = useState<string[]>([]);
  const [dark, setDark] = useState(false);
  const [warn, setWarn] = useState(false);
  const [slide, setSlide] = useState(0);
  const [list, setList] = useState(false);
  const [f, setFilters] = useState<Filters>(initial);
  const [more, setMore] = useState(false);
  const search = useRef<HTMLInputElement>(null);

  const filtered = !!(f.q || f.year || f.task || f.links || f.tabular);
  const curated = order.map((id) => rows.find((r) => r.id === id)!);
  const current = rows.find((r) => r.id === view.id);
  const feature = curated.find((r) => r.id === titles[slide])!;
  const all = view.saved
    ? saved
        .map((id) => rows.find((r) => r.id === id))
        .filter((c): c is Competition => !!c)
    : f.scope === "全部比赛"
      ? rows
      : curated;
  const visible = all.filter(
    (c) =>
      (!f.tabular || c.tabular) &&
      (!f.task || c.task === f.task) &&
      (!f.year || c.year === Number(f.year)) &&
      (!f.links || c.count > 0 || c.note) &&
      matches(c, f.q),
  );
  if (f.sort === "最新比赛") visible.sort((a, b) => b.year - a.year);
  if (f.sort === "参赛最多")
    visible.sort((a, b) => Number(b.teams) - Number(a.teams));
  if (f.sort === "方案最多") visible.sort((a, b) => b.count - a.count);
  function patch(d: Partial<Filters>) {
    const next = { ...f, limit: 12, ...d };
    history.replaceState(
      { ...history.state, afFilters: next, afScroll: null },
      "",
    );
    setFilters(next);
  }
  useEffect(() => {
    const restore = () => {
      const state = history.state;
      setView(route());
      setFilters(state?.afFilters ?? initial);
      setSaved(readSaved());
      if (state?.afScroll != null)
        requestAnimationFrame(() =>
          requestAnimationFrame(() => window.scrollTo(0, state.afScroll)),
        );
    };
    restore();
    try {
      setDark(localStorage.getItem("afterfold.dark") === "1");
    } catch {}
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        search.current?.focus();
      }
      if (e.key === "Escape") {
        setMore(false);
        search.current?.blur();
      }
    };
    const update = () => setSaved(readSaved());
    window.addEventListener("popstate", restore);
    window.addEventListener("keydown", onKey);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener("popstate", restore);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("storage", update);
    };
  }, []);
  function go(shelf = false, id?: string, filters = initial) {
    const params = new URLSearchParams();
    if (shelf) params.set("saved", "1");
    if (id) params.set("read", id);
    history.replaceState(
      { ...history.state, afFilters: f, afScroll: window.scrollY },
      "",
    );
    history.pushState(
      { afFilters: filters, inside: !!id },
      "",
      basePath + "/" + (params.size ? "?" + params.toString() : ""),
    );
    setView({ saved: shelf, id: id || null });
    setFilters(filters);
    setMore(false);
    window.scrollTo(0, 0);
  }
  function open(id: string) {
    go(view.saved, id, f);
  }
  function back() {
    if (history.state?.inside) {
      history.back();
      return;
    }
    go(view.saved, undefined, f);
  }
  function toggle(id: string) {
    const next = saved.includes(id)
      ? saved.filter((x) => x !== id)
      : [id, ...saved];
    setSaved(next);
    try {
      localStorage.setItem(savedKey, JSON.stringify(next));
    } catch {
      setWarn(true);
    }
  }
  function mark(c: Competition) {
    const on = saved.includes(c.id);
    return (
      <button
        className="bookmark"
        aria-label={(on ? "取消收藏 " : "收藏 ") + (c.note?.name || c.title)}
        aria-pressed={on}
        onClick={() => toggle(c.id)}
      >
        <Bookmark size={18} fill={on ? "currentColor" : "none"} />
      </button>
    );
  }
  function reset() {
    patch({ ...initial, scope: f.scope });
  }
  const grid = !list && (view.saved || f.scope === "精选研读");
  return (
    <div className={"site" + (dark ? " night" : "")}>
      <header>
        <div className="wrap top">
          <button
            className="brand"
            onClick={() => go()}
            aria-label="AfterFold 首页"
          >
            <svg viewBox="0 0 38 32" aria-hidden="true">
              <path
                d="M0 30 16 2h7L7 30zm12 0 14-23 12 23Z"
                fill="currentColor"
              />
              <path d="M12 30 26 7l-1 23Z" fill="var(--brand2)" />
            </svg>
            AfterFold
          </button>
          <nav>
            <button aria-pressed={!view.saved} onClick={() => go()}>
              <Compass />
              比赛探索
            </button>
            <button aria-pressed={view.saved} onClick={() => go(true)}>
              <Bookmark />
              我的收藏{saved.length > 0 && <small>{saved.length}</small>}
            </button>
          </nav>
          <div className="tools">
            <label className="search">
              <Search />
              <input
                ref={search}
                aria-label="搜索比赛、模型或关键词"
                value={current ? "" : f.q}
                placeholder="搜索比赛、模型或关键词"
                onChange={(e) => {
                  const q = e.target.value;
                  if (current) go(false, undefined, { ...initial, q });
                  else patch({ q });
                }}
              />
              {!current && f.q ? (
                <button aria-label="清除搜索" onClick={() => patch({ q: "" })}>
                  <X />
                </button>
              ) : (
                <kbd>⌘ K</kbd>
              )}
            </label>
            <button
              className="theme"
              aria-label={dark ? "切换浅色" : "切换深色"}
              onClick={() => {
                setDark(!dark);
                try {
                  localStorage.setItem("afterfold.dark", dark ? "0" : "1");
                } catch {}
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </div>
        </div>
      </header>
      {warn && (
        <p role="alert" className="wrap">
          浏览器禁用了本地存储，收藏仅在当前页面有效。
        </p>
      )}
      <main className="wrap">
        {current ? (
          <Read key={current.id} c={current} mark={mark(current)} back={back} />
        ) : (
          <>
            {!view.saved && !filtered && f.scope === "精选研读" && (
              <Feature
                c={feature}
                slide={slide}
                change={setSlide}
                open={() => open(feature.id)}
              />
            )}
            <section className="collection" aria-label="比赛库">
              <div className="shelf">
                {view.saved ? (
                  <h2>
                    我的收藏 <small>{saved.length}</small>
                  </h2>
                ) : (
                  <div className="tabs">
                    {["精选研读", "全部比赛"].map((v, i) => (
                      <button
                        key={v}
                        aria-pressed={f.scope === v}
                        onClick={() => {
                          patch({ scope: v, tabular: false });
                          setList(false);
                        }}
                      >
                        {v}
                        <small>{i ? rows.length : curated.length}</small>
                      </button>
                    ))}
                  </div>
                )}
                <div className="sorting">
                  <button
                    className="filter"
                    aria-expanded={more}
                    onClick={() => setMore(!more)}
                  >
                    <SlidersHorizontal />
                    筛选{(f.year || f.links) && <b />}
                  </button>
                  <label className="sort">
                    <ArrowUpDown />
                    {f.sort}
                    <select
                      aria-label="排序"
                      value={f.sort}
                      onChange={(e) => patch({ sort: e.target.value })}
                    >
                      {["推荐排序", "最新比赛", "参赛最多", "方案最多"].map(
                        (x) => (
                          <option key={x}>{x}</option>
                        ),
                      )}
                    </select>
                  </label>
                  {(view.saved || f.scope === "精选研读") && (
                    <button
                      className="switch"
                      aria-label={list ? "网格视图" : "列表视图"}
                      onClick={() => setList(!list)}
                    >
                      {list ? <LayoutGrid /> : <List />}
                    </button>
                  )}
                </div>
              </div>
              <div className="chips">
                {tasks.map((v, i) => (
                  <button
                    key={v}
                    aria-pressed={f.task === (i ? v : "")}
                    onClick={() => patch({ task: i ? v : "" })}
                  >
                    {v}
                  </button>
                ))}
                {!view.saved && f.scope === "全部比赛" && (
                  <button
                    aria-pressed={f.tabular}
                    onClick={() => patch({ tabular: !f.tabular })}
                  >
                    {f.tabular && <Check size={14} />}只看表格赛
                  </button>
                )}
                {filtered && (
                  <button className="reset" onClick={reset}>
                    重置 <X size={13} />
                  </button>
                )}
              </div>
              {more && (
                <div className="filters">
                  <label>
                    比赛年份{" "}
                    <select
                      value={f.year}
                      onChange={(e) => patch({ year: e.target.value })}
                    >
                      <option value="">所有年份</option>
                      {Array.from(new Set(all.map((c) => c.year)))
                        .sort((a, b) => b - a)
                        .map((year) => (
                          <option key={year}>{year}</option>
                        ))}
                    </select>
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={f.links}
                      onChange={() => patch({ links: !f.links })}
                    />
                    仅看有方案的比赛
                  </label>
                  <button onClick={reset}>清空条件</button>
                </div>
              )}
              {(filtered || (!view.saved && f.scope === "全部比赛")) && (
                <div className="summary" aria-live="polite">
                  {visible.length} 场比赛
                  {!view.saved && f.scope === "全部比赛"
                    ? " · 未研读比赛的任务类别由标题和指标推测"
                    : ""}
                  {!view.saved && f.scope === "精选研读" && (
                    <button onClick={() => patch({ scope: "全部比赛" })}>
                      在全部比赛中查找 <ArrowRight size={14} />
                    </button>
                  )}
                </div>
              )}
              <div className={grid ? "grid" : "rows"}>
                {visible.slice(0, f.limit).map((c) => {
                  const n = c.note;
                  return (
                    <article className={"card" + (!n ? " raw" : "")} key={c.id}>
                      {grid && (
                        <div
                          className="thumb"
                          style={
                            n
                              ? {
                                  backgroundImage: `url(${basePath}/art/card-${n.art}.webp)`,
                                }
                              : {}
                          }
                        >
                          {!n && <span>{c.kind}</span>}
                        </div>
                      )}
                      <div className="info">
                        <div className="meta">
                          <span>{c.task || c.kind}</span>
                          {c.year}
                          <i />
                          {n?.metric || (c.metric === "-" ? c.kind : c.metric)}
                        </div>
                        <h3>
                          <button onClick={() => open(c.id)}>
                            {n?.name || c.title}
                          </button>
                        </h3>
                        <p>{n?.zh || c.alias || c.description}</p>
                        {n && (
                          <div className="tags">
                            {n.tags.slice(1).map((t) => (
                              <span key={t}>{t}</span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="count">
                        <BookOpen />
                        {n
                          ? n.solutions.length + " 篇研读"
                          : c.count
                            ? c.count + " 条原始链接"
                            : "暂缺方案"}
                        {grid && <ArrowRight />}
                      </div>
                      {mark(c)}
                    </article>
                  );
                })}
              </div>
              {!visible.length && (
                <div className="empty">
                  <Bookmark />
                  <h3>
                    {view.saved && !saved.length
                      ? "收藏喜欢的比赛，下次接着读"
                      : "没有找到匹配的比赛"}
                  </h3>
                  <button
                    className="primary"
                    onClick={() =>
                      view.saved && !saved.length ? go() : reset()
                    }
                  >
                    {view.saved && !saved.length ? "去探索比赛" : "重置筛选"}
                  </button>
                </div>
              )}
              {visible.length > f.limit && (
                <button
                  className="load"
                  onClick={() => patch({ limit: f.limit + 24 })}
                >
                  加载更多 · 还有 {visible.length - f.limit} 场
                </button>
              )}
            </section>
          </>
        )}
      </main>
      <footer className="wrap">
        <span>AfterFold · 表格机器学习研读</span>
        <a
          target="_blank"
          rel="noreferrer"
          href="https://github.com/faridrashidi/kaggle-solutions"
        >
          比赛索引来自 Kaggle Solutions ↗
        </a>
      </footer>
    </div>
  );
}
