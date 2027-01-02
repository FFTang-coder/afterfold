import numpy as np
from sklearn.model_selection import StratifiedKFold

y = np.array([1] * 13 + [0] * 187)
cv = StratifiedKFold(5, shuffle=True, random_state=42)
assert np.bincount(y).min() >= cv.n_splits
for train, valid in cv.split(y, y):
    assert len(np.unique(y[valid])) == 2
    print("正例数", y[valid].sum(), "占比", y[valid].mean())
