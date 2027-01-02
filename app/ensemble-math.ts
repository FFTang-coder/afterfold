// Probability operations used by the worked example. The fitted coefficients
// belong to one outer fold, in LGB / XGB / CatBoost order.
export function combine(
  scores: number[],
  weights: number[],
  model: { intercept: number; coefficients: number[] },
) {
  const dot = (a: number[], b: number[]) =>
    a.reduce((s, v, i) => s + v * b[i], 0);
  const logits = scores.map((x) => {
    const p = Math.min(1 - 1e-6, Math.max(1e-6, x));
    return Math.log(p / (1 - p));
  });
  const z = model.intercept + dot(model.coefficients, logits);
  return {
    equal: scores.reduce((a, b) => a + b, 0) / scores.length,
    weighted: dot(scores, weights),
    logits,
    z,
    logistic: 1 / (1 + Math.exp(-z)),
  };
}
