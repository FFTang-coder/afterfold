export type Task = "credit" | "retail";
export const parameters = [
  "num_leaves",
  "min_data_in_leaf",
  "learning_rate",
  "num_iterations",
] as const;
export type Snapshot = {
  task: Task;
  seed: number;
  lightgbm: string;
  axes: Record<(typeof parameters)[number], number[]>;
  blocks: string[][];
  folds: string[];
  trainSizes: number[];
  validationSizes: number[];
  reserved: number;
  ids: number[];
  y: number[];
  segments: Record<string, string[]>;
  features: Record<string, (number | null)[]>;
  grid: { train: number[]; predictions: number[] }[];
};

export const mean = (values: number[]) =>
  values.reduce((s, x) => s + x, 0) / values.length;
export const spread = (values: number[]) => {
  const avg = mean(values);
  return Math.sqrt(mean(values.map((x) => (x - avg) ** 2)));
};
export function parseConfig(raw: string | undefined, fallback: number) {
  return raw && /^\d{1,3}$/.test(raw) && Number(raw) < 128
    ? Number(raw)
    : fallback;
}
// The low three bits represent the feature groups. Each subsequent bit selects a parameter value.
export function axisValue(data: Snapshot, code: number, axis: number) {
  return data.axes[parameters[axis]][(code >> (3 + axis)) & 1];
}
export const withFeatures = (code: number, mask: number) => (code & ~7) | mask;
export const withParams = (code: number, params: number) =>
  (code & 7) | (params << 3);

export function loss(task: Task, y: number, p: number) {
  if (task === "retail") return Math.abs(y - p);
  const clipped = Math.max(1e-12, Math.min(1 - 1e-12, p));
  return y === 1 ? -Math.log(clipped) : -Math.log1p(-clipped);
}
export type Score = {
  code: number;
  avg: number;
  train: number;
  folds: number[];
  sd: number;
};
export function allScores(data: Snapshot): Score[] {
  return data.grid.map(({ train, predictions }, code) => {
    let index = 0,
      total = 0;
    const folds = data.validationSizes.map((size) => {
      let sum = 0;
      for (let j = 0; j < size; j++, index++)
        sum += loss(data.task, data.y[index], predictions[index]);
      total += sum;
      return sum / size;
    });
    return {
      code,
      avg: total / index,
      train: mean(train),
      folds,
      sd: spread(folds),
    };
  });
}
export function compareScores(base: Score, candidate: Score) {
  const deltas = base.folds.map((x, i) => x - candidate.folds[i]);
  return {
    gain: base.avg - candidate.avg,
    deltas,
    wins: deltas.filter((x) => x > 1e-10).length,
    sd: spread(deltas),
  };
}
export function ablations(code: number) {
  const empty = withFeatures(code, 0),
    full = withFeatures(code, 7);
  return [1, 2, 4].map((bit) => ({
    alone: [empty, empty | bit],
    conditional: [full ^ bit, full],
  }));
}

export type Observation = {
  id: string;
  group: string;
  fold: string;
  y: number;
  base: number;
  next: number;
  baseLoss: number;
  nextLoss: number;
  gain: number;
  index: number;
};
export function observation(
  task: Task,
  index: number,
  id: string,
  y: number,
  base: number,
  next: number,
  group: string,
  fold: string,
): Observation {
  const baseLoss = loss(task, y, base),
    nextLoss = loss(task, y, next);
  return {
    id,
    y,
    base,
    next,
    group,
    fold,
    baseLoss,
    nextLoss,
    gain: baseLoss - nextLoss,
    index,
  };
}
export function pairedRows(
  data: Snapshot,
  base: number,
  next: number,
  group: string,
) {
  const folds = data.folds.flatMap((name, i) =>
    Array<string>(data.validationSizes[i]).fill(name),
  );
  const labels = data.segments[group] ?? Object.values(data.segments)[0];
  return data.ids.map((id, i) =>
    observation(
      data.task,
      i,
      String(id),
      data.y[i],
      data.grid[base].predictions[i],
      data.grid[next].predictions[i],
      labels[i],
      folds[i],
    ),
  );
}

export function summary(rows: Observation[]) {
  if (!rows.length) throw new Error("当前分组没有样本");
  const base = mean(rows.map((r) => r.baseLoss)),
    next = mean(rows.map((r) => r.nextLoss));
  return {
    count: rows.length,
    base,
    next,
    gain: base - next,
    baseBias: mean(rows.map((r) => r.base - r.y)),
    bias: mean(rows.map((r) => r.next - r.y)),
    target: mean(rows.map((r) => r.y)),
  };
}

// Re-score the same rows under both models, keeping all other switches fixed.
export function groupEffects(
  data: Snapshot,
  candidate: number,
  rows: Observation[],
) {
  return [1, 2, 4].map((bit) => {
    const base = candidate & ~bit,
      next = candidate | bit;
    const scores = rows.map(({ index, id, fold, group, y }) =>
      observation(
        data.task,
        index,
        id,
        y,
        data.grid[base].predictions[index],
        data.grid[next].predictions[index],
        group,
        fold,
      ),
    );
    const folds = slices(scores, "fold");
    return {
      base,
      next,
      gain: summary(scores).gain,
      folds: folds.length,
      wins: folds.filter((f) => f.gain > 1e-10).length,
    };
  });
}
export function slices(rows: Observation[], field: "group" | "fold") {
  const groups = new Map<string, Observation[]>();
  for (const row of rows) {
    const name = row[field];
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name)!.push(row);
  }
  return Array.from(groups, ([name, items]) => ({ name, ...summary(items) }));
}

// AUC is the proportion of correctly ordered positive-negative pairs, with half credit for ties.
export function secondary(
  task: Task,
  rows: Observation[],
  key: "base" | "next",
) {
  if (task === "retail") {
    const scale = rows.reduce((n, r) => n + Math.abs(r.y), 0);
    return scale
      ? rows.reduce((s, r) => s + Math.abs(r[key] - r.y), 0) / scale
      : null;
  }
  const sorted = [...rows].sort((a, b) => a[key] - b[key]);
  let pos = 0,
    neg = 0,
    correct = 0;
  for (let start = 0; start < sorted.length;) {
    let end = start,
      positives = 0;
    while (end < sorted.length && sorted[end][key] === sorted[start][key]) {
      positives += sorted[end].y;
      end++;
    }
    const negatives = end - start - positives;
    correct += positives * (neg + negatives / 2);
    pos += positives;
    neg += negatives;
    start = end;
  }
  return pos && neg ? correct / (pos * neg) : null;
}

export function exportPairs(rows: Observation[]) {
  const quote = (x: string | number) =>
    '"' + String(x).replaceAll('"', '""') + '"';
  return (
    "\uFEFFid,y_true,baseline,candidate,group,fold\r\n" +
    rows
      .map((r) =>
        [r.id, r.y, r.base, r.next, r.group, r.fold].map(quote).join(","),
      )
      .join("\r\n")
  );
}

// Read at most six fields per row. Support BOM, CRLF, quoted delimiters and escaped quotes.
function readRecords(text: string) {
  const records: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false,
    afterQuote = false;
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n") + "\n";
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quoted) {
      if (ch !== '"') {
        value += ch;
        continue;
      }
      if (source[i + 1] === '"') {
        value += '"';
        i++;
        continue;
      }
      quoted = false;
      afterQuote = true;
      continue;
    }
    if (ch === "," || ch === "\n") {
      row.push(value.trim());
      value = "";
      afterQuote = false;
      if (row.length > 6)
        throw Error(
          "只接受 id、y_true、baseline、candidate、group 和 fold 列。",
        );
      if (ch === "\n") {
        if (row.length > 1 || row[0]) records.push(row);
        row = [];
        if (records.length > 50001) throw Error("文件最多支持 50,000 条预测。");
      }
    } else if (ch === '"' && !value && !afterQuote) {
      quoted = true;
    } else if (ch === '"' || afterQuote)
      throw Error("CSV 引号位置有误，请检查字段。");
    else value += ch;
  }
  if (quoted) throw Error("CSV 有未闭合的引号。");
  return records;
}
export function importPairs(raw: string, task: Task) {
  const [header, ...records] = readRecords(raw);
  const required = ["id", "y_true", "baseline", "candidate"];
  if (
    !header ||
    !required.every((x) => header.includes(x)) ||
    header.some((h) => ![...required, "group", "fold"].includes(h)) ||
    new Set(header).size !== header.length
  )
    throw Error("表头需要 id,y_true,baseline,candidate，可选 group,fold。");
  if (!records.length) throw Error("表头下至少需要一条预测。");
  const ids = new Set<string>();
  return records.map((r, i) => {
    const cell = (name: string) => r[header.indexOf(name)];
    const id = cell("id"),
      label = "第 " + (i + 1) + " 条记录";
    if (r.length !== header.length || !id)
      throw Error(label + " 缺少 ID 或列数不符。");
    if (ids.has(id))
      throw Error(label + " 的 ID 重复，请保证每个样本只有一条折外预测。");
    ids.add(id);
    function number(key: string) {
      const s = cell(key);
      if (
        !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s) ||
        !Number.isFinite(Number(s))
      )
        throw Error(label + " 的 " + key + " 需要有效数字。");
      return Number(s);
    }
    const y = number("y_true"),
      a = number("baseline"),
      b = number("candidate");
    if (
      task === "credit" &&
      (!(y === 0 || y === 1) || a < 0 || a > 1 || b < 0 || b > 1)
    )
      throw Error(
        label + " 需要 0/1 标签和 0 到 1 的概率。回归预测请切换到销量场景。",
      );
    return observation(
      task,
      i,
      id,
      y,
      a,
      b,
      cell("group") || "未分组",
      cell("fold") || "未标折号",
    );
  });
}
