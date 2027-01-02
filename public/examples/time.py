import numpy as np
from sklearn.model_selection import TimeSeriesSplit

day = np.repeat(np.arange(30), 4)
mature = day + 2
dates = np.unique(day)
cv = TimeSeriesSplit(n_splits=3, test_size=5, gap=2)
for a, b in cv.split(dates):
    train = np.flatnonzero(np.isin(day, dates[a]))
    valid = np.flatnonzero(np.isin(day, dates[b]))
    assert mature[train].max() < day[valid].min()
    print("训练截止日", day[train].max(), "验证起点", day[valid].min())
