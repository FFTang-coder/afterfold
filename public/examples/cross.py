import pandas as pd

df = pd.DataFrame({
    "time": [1, 1, 1, 2, 2, 2], "stock": list("ABCABC"),
    "spread": [4, 2, 9, 7, 1, 2]
})
assert not df.duplicated(["time", "stock"]).any()

def relative(frame):
    avg = frame.groupby("time").spread.transform("mean")
    return frame.spread - avg

# 时间 1，股票 C 的快照迟到。只比较可观测的相同目标行
available = df.drop(index=2)
out = pd.DataFrame({
    "full": relative(df).loc[available.index], "late": relative(available)
})
assert out.loc[3:, "full"].equals(out.loc[3:, "late"])
print(out)
