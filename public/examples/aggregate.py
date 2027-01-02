import pandas as pd

apps = pd.DataFrame({"id": [1, 2, 3], "cut": [8, 6, 5]})
events = pd.DataFrame({
    "id": [1, 1, 1, 2], "known": [3, 6, 8, 7], "amount": [4, 8, 20, 9]
})
# 预测发生在当日开盘，只取前一日及更早已知的信息
history = events.merge(apps, on="id", validate="many_to_one")
past = history[history.known < history.cut]
stats = past.groupby("id").agg(n=("id", "size"), avg=("amount", "mean"))
out = apps.join(stats, on="id", validate="one_to_one")
out["n"] = out.n.fillna(0).astype(int)
assert out.id.is_unique and len(out) == len(apps)
assert out.n.tolist() == [2, 0, 0] and out.avg.iloc[0] == 6
print(out)
