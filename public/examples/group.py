import numpy as np
from sklearn.model_selection import GroupKFold

user = np.repeat(np.arange(12), [2, 3, 1, 4] * 3)
seen = np.zeros(len(user), dtype=int)
for train, valid in GroupKFold(n_splits=4).split(user, groups=user):
    assert not set(user[train]) & set(user[valid])
    seen[valid] += 1
    print("验证用户", np.unique(user[valid]), "记录数", len(valid))
assert (seen == 1).all()
