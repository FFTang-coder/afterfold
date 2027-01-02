import numpy as np
from sklearn.model_selection import StratifiedKFold
from sklearn.preprocessing import TargetEncoder

rng = np.random.default_rng(42)
X = rng.integers(0, 60, size=(180, 1))
y = rng.integers(0, 2, size=180)
cv = StratifiedKFold(5, shuffle=True, random_state=42)

def encode(train, valid, labels):
    encoder = TargetEncoder(target_type="binary", smooth=3, cv=4, random_state=42)
    # fit_transform 在外层训练集内交叉拟合
    inner_oof = encoder.fit_transform(X[train], labels[train])
    return inner_oof, encoder.transform(X[valid])

for train, valid in cv.split(X, y):
    a, b = encode(train, valid, y)
    changed = y.copy()
    changed[valid] = 1 - changed[valid]
    c, d = encode(train, valid, changed)
    np.testing.assert_allclose(a, c)
    np.testing.assert_allclose(b, d)
    print("训练与验证的编码均值", a.mean(), b.mean())
