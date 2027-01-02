import pandas as pd

df = pd.DataFrame({
    "group": ["常规", "常规", "长尾", "长尾", "零销量"],
    "y": [100, 120, 5, 1, 0],
    "a": [92, 107, 4, 2, 0], "b": [99, 116, 8, 4, 1]
})
for group, part in [("总体", df), *df.groupby("group")]:
    for model in ["a", "b"]:
        diff = (part[model] - part.y).abs()
        scale = part.y.abs().sum()
        wape = diff.sum() / scale if scale else None
        print(group, model, len(part), "MAE", diff.mean(), "WAPE", wape)
