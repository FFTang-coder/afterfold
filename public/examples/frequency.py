import pandas as pd

train = pd.Series(["A", "A", "B", None])
valid = pd.Series(["C", "A", None])
missing = "__MISSING__"
assert missing not in set(train) | set(valid)
mapping = train.fillna(missing).value_counts(normalize=True)
freq = valid.fillna(missing).map(mapping).fillna(0)
assert freq.tolist() == [0, 0.5, 0.25]
print(pd.DataFrame({"category": valid, "frequency": freq}))
