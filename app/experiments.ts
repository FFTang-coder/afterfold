// Small, deterministic teaching datasets. No Kaggle labels or leaderboard values.
function random(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
function shuffle<T>(list: T[], seed: number) {
  const draw = random(seed);
  for (let k = list.length - 1; k > 0; k--) {
    const j = Math.floor(draw() * (k + 1));
    [list[k], list[j]] = [list[j], list[k]];
  }
  return list;
}
const range = (n: number) => Array.from({ length: n }, (_, i) => i);
const mean = (a: number[]) => a.reduce((s, n) => s + n, 0) / a.length;

export type Split = "random" | "group" | "future";
export function dayExperiment(drift: number) {
  const draw = random(19);
  const rows = range(60).map((i) => {
    const day = Math.floor(i / 4) + 1;
    return {
      day,
      y: 30 + drift * day + 8 * Math.sin(day * 1.6) + (draw() - 0.5) * 3,
    };
  });
  const dev = rows.slice(0, 48);
  function evaluate(mask: boolean[], data: typeof rows) {
    const train = data.filter((_, i) => !mask[i]);
    const validation = data.filter((_, i) => mask[i]);
    const fallback = mean(train.map((x) => x.y));
    const predictions = validation.map(({ day, y }) => {
      const same = train.filter((x) => x.day === day).map((x) => x.y);
      return {
        error: Math.abs(y - (same.length ? mean(same) : fallback)),
        known: same.length > 0,
      };
    });
    return {
      mask,
      mae: mean(predictions.map((p) => p.error)),
      seen: predictions.filter((p) => p.known).length,
      lastTrain: train.at(-1)!.day,
      firstValidation: validation[0].day,
    };
  }
  const mixed = shuffle(range(48), 219).slice(0, 12);
  return {
    random: evaluate(
      dev.map((_, i) => mixed.includes(i)),
      dev,
    ),
    group: evaluate(
      dev.map((x) => x.day % 4 === 0),
      dev,
    ),
    future: evaluate(
      dev.map((x) => x.day > 9),
      dev,
    ),
    next: evaluate(
      rows.map((x) => x.day > 12),
      rows,
    ),
  };
}

type Binary = { category: number; y: number };
export function categoryData(categories: number) {
  const draw = random(73);
  const batch = (seed: number) =>
    shuffle(
      range(120).map((i) => i % categories),
      seed,
    ).map((category) => ({
      category,
      y: Number(draw() < (category % 2 === 0 ? 0.3 : 0.7)),
    }));
  return { train: batch(45), test: batch(46) };
}
export function encode(rows: Binary[], category: number, alpha: number) {
  const prior = mean(rows.map((r) => r.y));
  const local = rows.filter((r) => r.category === category);
  const sum = local.reduce((a, x) => a + x.y, 0);
  const prediction = local.length
    ? (sum + alpha * prior) / (local.length + alpha)
    : prior;
  return { sum, n: local.length, prior, prediction };
}
export function compareEncoding(
  train: Binary[],
  test: Binary[],
  alpha: number,
) {
  const score = (target: Binary[], oof: boolean) => {
    const rows = target.map(({ category, y }, index) => {
      const fold = index % 5;
      const fit = oof ? train.filter((_, i) => i % 5 !== fold) : train;
      const detail = encode(fit, category, alpha);
      return {
        category,
        y,
        fold,
        ...detail,
        error: (y - detail.prediction) ** 2,
      };
    });
    return { rows, brier: mean(rows.map((r) => r.error)) };
  };
  return {
    leaked: score(train, false),
    oof: score(train, true),
    holdout: score(test, false),
  };
}

export function scoreData(prevalence: number) {
  const positives = Math.round((1000 * prevalence) / 100);
  return range(1000).map((i) => {
    const y = i < positives;
    // Same quantiles within each class for every prevalence, with overlapping scores.
    const u = y
      ? (i + 0.5) / positives
      : (i - positives + 0.5) / (1000 - positives);
    const logit = Math.log(u / (1 - u)) * 0.75 + (y ? 1 : -1.5);
    return { y, score: 1 / (1 + Math.exp(-logit)) };
  });
}
export function confusion(
  rows: ReturnType<typeof scoreData>,
  cut: number,
  missCost: number,
) {
  let tp = 0,
    fp = 0,
    tn = 0,
    fn = 0;
  for (const r of rows) {
    if (r.score >= cut) {
      if (r.y) tp++;
      else fp++;
    } else if (r.y) fn++;
    else tn++;
  }
  return {
    tp,
    fp,
    tn,
    fn,
    cut,
    precision: tp + fp ? tp / (tp + fp) : null,
    recall: tp / (tp + fn),
    fpr: fp / (tn + fp),
    f1: (2 * tp) / (2 * tp + fp + fn),
    cost: fp + missCost * fn,
  };
}
export function thresholdExperiment(
  prevalence: number,
  threshold: number,
  missCost: number,
) {
  const data = scoreData(prevalence);
  const points = range(101).map((i) => confusion(data, i / 100, missCost));
  return {
    selected: points[threshold],
    points,
    best: points.reduce((a, b) => (b.cost < a.cost ? b : a)),
  };
}
