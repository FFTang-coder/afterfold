export const competition = "home-credit-default-risk";
export const source = {
  data: "https://www.openml.org/search?id=45567&type=data",
  contest: "https://www.kaggle.com/competitions/home-credit-default-risk/data",
  rules: "https://www.kaggle.com/competitions/home-credit-default-risk/rules",
  first:
    "https://www.kaggle.com/competitions/home-credit-default-risk/discussion/64821",
  second:
    "https://www.kaggle.com/competitions/home-credit-default-risk/discussion/64722",
  code: "https://github.com/KazukiOnodera/Home-Credit-Default-Risk/tree/41eb0c0679dbf6cc156f8d3e699b40be731d6e9a",
};
export const num = (n: number) => n.toLocaleString("en-US");
export const pct = (n: number) => (n * 100).toFixed(2) + "%";
export const val = (n: number) => n.toFixed(5);
export const signed = (n: number) => (n > 0 ? "+" : "") + val(n);
export const tint = (n: number) =>
  Math.abs(n) < 0.000005 ? "" : n > 0 ? "better" : "worse";
