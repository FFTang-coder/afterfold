import numpy as np
import pandas as pd
from sklearn.metrics import roc_auc_score

# 同一批验证样本，第二份预测的顺序不同。
truth = pd.Series([0, 1, 0, 1, 1, 0], index=list("ABCDEF"))
first = pd.Series([0.05, 0.73, 0.28, 0.56, 0.46, 0.72], index=list("ABCDEF"))
second = pd.Series([0.63, 0.31, 0.71, 0.81, 0.23, 0.41], index=list("DEBFAC"))

for scores in (first, second):
    assert scores.index.is_unique and set(scores.index) == set(truth.index)
pred = pd.DataFrame({"A": first, "B": second}, index=truth.index)
assert np.isfinite(pred.to_numpy()).all()


def blend(frame):
    ranks = frame.rank(method="average", pct=True)
    return 0.5 * ranks["A"] + 0.5 * ranks["B"]


# 将上面第二个 B 改成 A 再运行，下面的检查会捕获未参与的输入。
combined = blend(pred)
for name in pred:
    changed = pred.copy()
    changed[name] = pred[name].to_numpy()[::-1]
    assert not np.allclose(blend(changed), combined), f"请检查 {name} 的接入"

for name, scores in [("A", pred.A), ("B", pred.B),
                     ("概率平均", pred.mean(axis=1)), ("排名平均", combined)]:
    print(name, "AUC", round(roc_auc_score(truth, scores), 4))
