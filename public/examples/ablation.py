import numpy as np
from sklearn.linear_model import Ridge
from sklearn.model_selection import KFold, cross_val_score

rng = np.random.default_rng(42)
X = rng.normal(size=(600, 4))
interaction = X[:, 0] * X[:, 1]
y = X[:, 0] + interaction + rng.normal(size=len(X))
folds = list(KFold(5, shuffle=True, random_state=42).split(X))

def mae(features):
    return -cross_val_score(Ridge(), features, y, cv=folds,
                            scoring="neg_mean_absolute_error")

gain = mae(X) - mae(np.column_stack([X, interaction]))
print("逐折 MAE 降幅", gain, "平均降幅", gain.mean())
