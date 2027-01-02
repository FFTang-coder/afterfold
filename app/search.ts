import type { Competition, Technique, Solution, Study } from "./catalog";

type Terms = { words: string[]; methods: string[] };
const normalize = (s: string) =>
  s.normalize("NFKC").toLowerCase().trim().replace(/\s+/g, " ");

// Prefer the longest alias, so “Target Encoding” stays a single constraint.
export function parseTerms(
  q: string,
  dictionary: Record<string, Technique>,
  filters: string[] = [],
): Terms {
  const aliases = new Map<string, string>();
  for (const [id, entry] of Object.entries(dictionary)) {
    for (const alias of [entry.zh, entry.en, ...entry.aliases])
      aliases.set(normalize(alias), id);
  }
  const tokens = normalize(q).split(" ").filter(Boolean);
  const words: string[] = [];
  const methods = new Set(filters.filter(Boolean));
  for (let start = 0; start < tokens.length;) {
    let end = Math.min(start + 4, tokens.length);
    while (end > start && !aliases.has(tokens.slice(start, end).join(" ")))
      end--;
    if (end === start) words.push(tokens[start++]);
    else {
      methods.add(aliases.get(tokens.slice(start, end).join(" "))!);
      start = end;
    }
  }
  return { words, methods: [...methods] };
}

export function findMatches(
  c: Competition,
  terms: Terms,
  solutions: Record<string, Solution>,
  study?: Study,
) {
  const n = c.note;
  const shared = normalize(
    [
      c.title,
      c.id,
      c.alias,
      c.tabular ? "表格 Tabular" : "",
      c.year,
      c.description,
      c.metric,
      c.kind,
      c.task,
      n?.zh,
      n?.name,
      n?.metric,
      n?.brief,
      n?.issue,
      n?.tags.join(" "),
    ].join(" "),
  );
  const remaining = terms.words.filter((w) => !shared.includes(w));
  if (!remaining.length && !terms.methods.length)
    return { matched: true, hits: [] };
  const hits = (n?.solutions || []).filter((repo) => {
    const s = solutions[repo];
    if (!terms.methods.every((m) => s.techniques.includes(m))) return false;
    const text = normalize(
      [
        repo,
        s.rank,
        s.title,
        s.feature,
        s.model,
        s.validation,
        s.blend,
        s.summary,
        s.why,
        s.risk,
        s.evidence?.observation,
        s.evidence?.locator,
      ].join(" "),
    );
    return remaining.every((w) => text.includes(w));
  });
  if (hits.length) return { matched: true, hits };
  // A case can discuss a risk without attributing it to a specific author.
  // Never assemble several method constraints from different entries.
  if (
    study &&
    (terms.methods.length === 0 ||
      (terms.methods.length === 1 && study.methods.includes(terms.methods[0])))
  ) {
    const text = normalize(
      [
        study.question,
        study.target,
        study.unit,
        study.cutoff,
        study.metric,
        study.baseline,
        study.split,
        study.pitfall,
        study.transfer,
        ...study.experiments.flatMap((e) => [e.title, e.change, e.measure]),
      ].join(" "),
    );
    return { matched: remaining.every((w) => text.includes(w)), hits };
  }
  const practice = normalize(n?.experiment || "");
  return {
    matched:
      !terms.methods.length && remaining.every((w) => practice.includes(w)),
    hits,
  };
}
