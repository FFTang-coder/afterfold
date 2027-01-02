import numpy as np
from sklearn.datasets import make_classification
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score
from sklearn.model_selection import StratifiedKFold, cross_val_predict

X, y = make_classification(n_samples=600, random_state=42)
outer = StratifiedKFold(4, shuffle=True, random_state=11)
inner = StratifiedKFold(3, shuffle=True, random_state=22)
for a, b in outer.split(X, y):
    train, valid = [], []
    for model in [LogisticRegression(max_iter=500),
                  RandomForestClassifier(n_estimators=40, random_state=42)]:
        # 二层训练只使用当前外折训练部分的折外概率
        oof = cross_val_predict(model, X[a], y[a], cv=inner, method="predict_proba")
        train.append(oof[:, 1])
        valid.append(model.fit(X[a], y[a]).predict_proba(X[b])[:, 1])
    meta = LogisticRegression().fit(np.column_stack(train), y[a])
    features = np.column_stack(valid)
    p = meta.predict_proba(features)[:, 1]
    print("等权", roc_auc_score(y[b], features.mean(axis=1)),
          "堆叠", roc_auc_score(y[b], p))
