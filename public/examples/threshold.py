import numpy as np
from sklearn.datasets import make_classification
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import train_test_split

X, y = make_classification(n_samples=3000, weights=[0.95, 0.05], random_state=42)
dev, test = train_test_split(np.arange(len(y)), stratify=y, random_state=12)
train, valid = train_test_split(dev, stratify=y[dev], random_state=34)
model = LogisticRegression(max_iter=500).fit(X[train], y[train])

def cost(labels, scores, threshold):
    fp = ((labels == 0) & (scores >= threshold)).sum()
    fn = ((labels == 1) & (scores < threshold)).sum()
    return (fp + 10 * fn) / len(labels)

p = model.predict_proba(X[valid])[:, 1]
cut = min(np.linspace(0, 1, 101), key=lambda t: cost(y[valid], p, t))
final = model.predict_proba(X[test])[:, 1]
print("阈值", cut, "最终人均成本", cost(y[test], final, cut))
