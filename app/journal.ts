export type Trial = {
  key: string;
  competition: string;
  title: string;
  change: string;
  measure: string;
  baseline: string;
  result: string;
  reflection: string;
  finished: boolean;
};
export type Progress = { bookmarks: string[]; done: string[]; trials: Trial[] };
export const empty: Progress = { bookmarks: [], done: [], trials: [] };

export function parseJournal(
  raw: string,
  methods: string[],
  competitions: string[],
): Progress {
  const value = JSON.parse(raw);
  const validKeys = (ids: unknown): ids is string[] =>
    Array.isArray(ids) && ids.every((id) => methods.includes(id));
  if (
    !value ||
    !validKeys(value.done) ||
    !validKeys(value.bookmarks) ||
    !Array.isArray(value.trials) ||
    !value.trials.every(
      (x: Trial) =>
        x &&
        competitions.includes(x.competition) &&
        [
          x.key,
          x.title,
          x.change,
          x.measure,
          x.baseline,
          x.result,
          x.reflection,
        ].every((k) => typeof k === "string") &&
        x.key.startsWith(x.competition + "/") &&
        typeof x.finished === "boolean",
    )
  )
    throw Error("无法识别学习记录");
  return {
    done: [...new Set<string>(value.done)],
    bookmarks: [...new Set<string>(value.bookmarks)],
    trials: [
      ...new Map<string, Trial>(
        value.trials.map((t: Trial) => [t.key, t]),
      ).values(),
    ],
  };
}
export function mergeProgress(local: Progress, other: Progress): Progress {
  return {
    done: [...new Set([...local.done, ...other.done])],
    bookmarks: [...new Set([...local.bookmarks, ...other.bookmarks])],
    trials: [
      ...local.trials,
      ...other.trials.filter(
        (t) => !local.trials.some((item) => item.key === t.key),
      ),
    ],
  };
}
export function download(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(
    new Blob([content], { type: mime + ";charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
