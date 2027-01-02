import numpy as np
from sklearn.datasets import make_classification
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold

X, y = make_classification(n_samples=500, random_state=42)
p = np.full(len(y), np.nan)
scores = []
cv = StratifiedKFold(5, shuffle=True, random_state=42)
for train, valid in cv.split(X, y):
    model = LogisticRegression(max_iter=500).fit(X[train], y[train])
    assert np.isnan(p[valid]).all()
    p[valid] = model.predict_proba(X[valid])[:, 1]
    scores.append(roc_auc_score(y[valid], p[valid]))
assert np.isfinite(p).all()
print("折均 AUC", np.mean(scores), "汇总 AUC", roc_auc_score(y, p))
