import {
  ArrowUpRight,
  ChevronRight,
  BookOpen,
  Code2,
  Check,
} from "lucide-react";
import {
  methods,
  solutions,
  type Visit,
  type Competition,
  type Solution,
} from "./catalog";
import examples from "../data/examples.json";

export function ExampleLink({ id, visit }: { id: string; visit: Visit }) {
  const example = examples.find((item) => item.id === id);
  if (!example) return null;
  return (
    <button
      className="example-link"
      onClick={() => visit({ lab: "code-" + id })}
    >
      <Code2 />
      {example.name}
    </button>
  );
}

export function MethodTags({
  ids,
  visit,
  done = [],
}: {
  ids: string[];
  visit: Visit;
  done?: string[];
}) {
  return (
    <div className="method-tags">
      {ids.map((id) => (
        <button key={id} onClick={() => visit({ learn: id })}>
          {methods[id].zh}
          {done.includes(id) ? <Check aria-label="已学完" /> : <ArrowUpRight />}
        </button>
      ))}
    </div>
  );
}
export function MethodFilter({
  group,
  value,
  change,
}: {
  group: string;
  value: string;
  change: (v: string) => void;
}) {
  const options = Object.entries(methods).filter(
    ([id, t]) =>
      t.group === group &&
      Object.values(solutions).some((s) => s.techniques.includes(id)),
  );
  return (
    <label>
      {group}方法
      <select value={value} onChange={(e) => change(e.target.value)}>
        <option value="">全部</option>
        {options.map(([key, t]) => (
          <option key={key} value={key}>
            {t.zh}
          </option>
        ))}
      </select>
    </label>
  );
}
function excerpt(s: Solution, topic?: string) {
  if (!topic) return s.feature;
  switch (methods[topic].group) {
    case "验证":
      return s.validation || s.summary;
    case "模型":
      return s.model;
    case "融合":
      return s.blend || s.summary;
    case "诊断":
      return s.summary;
    default:
      return s.feature;
  }
}

export function Hits({
  repos,
  c,
  visit,
  terms = [],
  topic,
}: {
  repos: string[];
  c: Competition;
  visit: Visit;
  terms?: string[];
  topic?: string;
}) {
  return (
    <div className="hit-list">
      {repos.map((repo) => {
        const s = solutions[repo];
        const matches = terms.length
          ? terms.map((k) => methods[k].zh).join(" · ")
          : excerpt(s, topic);
        return (
          <button
            key={repo}
            onClick={() => visit({ read: c.id, solution: repo })}
          >
            <span>
              <strong>{s.title}</strong>
              <span>
                {repo.split("/")[0]} · {s.rank} · {matches}
              </span>
            </span>
            <ChevronRight />
          </button>
        );
      })}
    </div>
  );
}
export function JumpToMethod({ id, visit }: { id: string; visit: Visit }) {
  const t = methods[id];
  return (
    <button className="jump-method" onClick={() => visit({ learn: id })}>
      <BookOpen />
      <span>
        <strong>
          {t.zh} {t.en === t.zh ? "" : t.en}
        </strong>
        {t.question}
      </span>
      <ChevronRight />
    </button>
  );
}
