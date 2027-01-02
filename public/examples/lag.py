import pandas as pd

horizon = 14
df = pd.DataFrame({
    "store": [1] * 42 + [2] * 42,
    "day": list(range(42)) * 2, "sales": range(84)
}).sort_values(["store", "day"])
assert df.groupby("store").day.diff().dropna().eq(1).all()

def feature(data):
    # 目标日 35 对应预测日 21 收盘，允许读取第 15 至 21 天
    return data.groupby("store").sales.transform(
        lambda s: s.shift(horizon).rolling(7).mean()
    )

before = feature(df)
df.loc[df.day > 21, "sales"] = 99999
after = feature(df)
target = df.day == 35
pd.testing.assert_series_equal(before[target], after[target])
print(before[target])
