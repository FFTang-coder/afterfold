import numpy as np
from sklearn.datasets import make_classification
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import StratifiedKFold, cross_val_score

X, y = make_classification(n_samples=600, random_state=42)
cv = StratifiedKFold(5, shuffle=True, random_state=42)
splits = list(cv.split(X, y))
baseline = LogisticRegression(max_iter=500)
model = RandomForestClassifier(n_estimators=60, min_samples_leaf=4, random_state=42)
a = cross_val_score(baseline, X, y, cv=splits, scoring="roc_auc")
b = cross_val_score(model, X, y, cv=splits, scoring="roc_auc")
print("逐折 AUC 差值", b - a)
print("最差折", np.argmin(b - a) + 1, "平均变化", (b - a).mean())
