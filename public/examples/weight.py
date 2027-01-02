from sklearn.datasets import make_classification
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score, brier_score_loss
from sklearn.model_selection import StratifiedKFold

X, y = make_classification(n_samples=1500, weights=[0.94, 0.06], random_state=42)
cv = StratifiedKFold(4, shuffle=True, random_state=42)
for fold, (train, valid) in enumerate(cv.split(X, y)):
    for weight in [None, "balanced"]:
        model = LogisticRegression(class_weight=weight, max_iter=500)
        model.fit(X[train], y[train])
        p = model.predict_proba(X[valid])[:, 1]
        print(fold, weight, "AP", average_precision_score(y[valid], p),
              "Brier", brier_score_loss(y[valid], p))
