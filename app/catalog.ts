import dictionary from "../data/techniques.json";
import cases from "../data/cases.json";
import notebooks from "../data/solutions.json";
import type notes from "../data/notes.json";
import type index from "../data/index.json";

export type Technique = (typeof dictionary)[keyof typeof dictionary];
export type Study = (typeof cases)[keyof typeof cases];
export type FileRef = { file: string; lines: string };
export type Evidence = FileRef & {
  revision: string;
  locator: string;
  observation: string;
  related?: FileRef;
};
export type Solution = {
  rank: string;
  title: string;
  feature: string;
  model: string;
  validation: string;
  blend: string;
  summary: string;
  techniques: string[];
  evidence?: Evidence;
  why?: string;
  risk?: string;
};
export type Note = (typeof notes)[keyof typeof notes];
export type Competition = Omit<(typeof index)[number], "links"> & {
  count: number;
  task: string;
  tabular: boolean;
  alias: string;
  note?: Note;
};
export const methods: Record<string, Technique> = dictionary;
export const studies: Record<string, Study> = cases;
export const solutions: Record<string, Solution> = notebooks;
export const lessons: Record<string, string> = {
  split: "验证切分",
  encoding: "目标编码",
  threshold: "分类阈值",
};

export type View = {
  work?: string;
  block?: string;
  step?: string;
  against?: string;
  config?: string;
  read?: string;
  solution?: string;
  saved?: string;
  learn?: string;
  lab?: string;
  study?: string;
  trial?: string;
};
export type Visit = (view: View) => void;
export const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";
export function href(view: View) {
  const query = new URLSearchParams(view).toString();
  return basePath + "/" + (query ? "?" + query : "");
}
