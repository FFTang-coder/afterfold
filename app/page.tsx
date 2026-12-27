import index from "../data/index.json";
import aliases from "../data/aliases.json";
import notes from "../data/notes.json";
import Library from "./library";
export type Note = (typeof notes)[keyof typeof notes];
export type Competition = Omit<(typeof index)[number], "links"> & {
  count: number;
  task: string;
  tabular: boolean;
  alias: string;
  note?: Note;
};

function suggestTask(title: string, metric: string) {
  if (/multi.class|multiclass/i.test(title)) return "多分类";
  if (/binary (classification|prediction)/i.test(title)) return "二分类";
  if (/regression/i.test(title)) return "回归";
  if (/forecasting|time series|store sales|future sales/i.test(title))
    return "时间序列";
  if (/multiclass|multi-class/i.test(metric)) return "多分类";
  if (/roc auc|receiver operating|normalized gini/i.test(metric))
    return "二分类";
  if (/mean (squared|absolute|square)|rmse|rmsle/i.test(metric)) return "回归";
  return "";
}

export default function Page() {
  const rows: Competition[] = index.map(({ links, ...row }) => {
    const note = (notes as Record<string, Note>)[row.id];
    const alias = (aliases as Record<string, string>)[row.id] || "";
    const tabular = Boolean(
      note ||
      alias ||
      /^(tabular-playground-series-|playground-series-s[3456]e)/.test(row.id),
    );
    return {
      ...row,
      alias,
      tabular,
      count: links.length,
      task:
        note?.task ??
        suggestTask(row.title + " " + row.description, row.metric),
      note,
    };
  });
  return <Library rows={rows} order={Object.keys(notes)} />;
}
