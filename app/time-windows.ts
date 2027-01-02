// Ages are measured backwards from application time, excluding day/month zero.
export function intervals(monthly: boolean, split: boolean) {
  const unit = monthly ? 12 : 365;
  return [1, 2, 3].map((year) => ({
    recent: split ? (year - 1) * unit + 1 : 1,
    oldest: year * unit,
    name: split ? "第 " + year + " 年" : "近 " + year + " 年",
  }));
}
export function contains(
  age: number,
  range: { recent: number; oldest: number },
) {
  return age >= range.recent && age <= range.oldest;
}
