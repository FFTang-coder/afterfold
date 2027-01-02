"""AfterFold 表格实战。直接运行重训所选对照与候选，所有数据均在本地生成。
环境为 Python 3.13，numpy 2.3.5，pandas 2.3.3，scikit-learn 1.8.0，lightgbm 4.6.0。
先冻结方案，再考虑开启最后一次检验。
"""
from dataclasses import dataclass

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.model_selection import StratifiedKFold, train_test_split

TASK = "credit"
BASELINE = 0
CANDIDATE = 7
EVALUATE_HOLDOUT = False
SEED = 417
# 参数依次占第 4 至 7 位，前三位依次开关三组衍生列。下方用 variant 修改配置。
GRID = {"num_leaves": [7, 31], "min_data_in_leaf": [60, 12],
        "learning_rate": [0.03, 0.10], "num_iterations": [40, 140]}


@dataclass
class Dataset:
    x: pd.DataFrame
    y: np.ndarray
    segments: pd.DataFrame
    blocks: list
    folds: list
    final_split: tuple
    fold_names: list


# %% 生成样本，先确定预测时点
def credit():
    """按申请切分。每人一次申请，收入、贷款与历史还款均在申请时可见。"""
    rng = np.random.default_rng(SEED)
    n = 1800
    income = np.round(rng.lognormal(9.5, 0.48, n))
    amount = np.round(income * rng.uniform(2, 22, n))
    monthly = np.round(amount / rng.choice([18, 24, 36, 48], n) * 1.1)
    region = rng.integers(1, 9, n)
    pressure = rng.normal(size=n)
    recent_shock = rng.normal(size=n)
    # 先生成带入账时间的历史明细。0 表示申请日，包含一些之后才会入账的行。
    person = np.repeat(np.arange(n), rng.integers(0, 21, n))
    day = rng.integers(-540, 31, len(person))
    score = -1.7 + pressure[person] + recent_shock[person] * (day >= -90)
    days_late = np.where(rng.random(len(person)) < 1/(1+np.exp(-score)),
                         rng.integers(1, 45, len(person)), 0)
    events = pd.DataFrame({"app": person, "known_day": day, "late": days_late})
    past = events[events.known_day < 0]
    assert (past.known_day < 0).all()
    x = pd.DataFrame({"income": income, "loan": amount, "payment": monthly,
                      "region": region})
    x["debt_income"] = amount / (12 * income)
    x["burden"] = monthly / income
    by_id = past.groupby("app").late
    x["records"] = by_id.size().reindex(x.index, fill_value=0)
    x["max_late"] = by_id.max()
    x["mean_late"] = by_id.mean()
    last = past[past.known_day >= -90].groupby("app").late
    x["recent_n"] = last.size().reindex(x.index, fill_value=0)
    x["recent_mean"] = last.mean()
    x["change"] = x.recent_mean - x.mean_late
    assert len(x) == n and x.index.is_unique
    # 隐变量只用于模拟标签，训练特征只含可观察的字段。
    logit = (-2.65 + 2.9 * x.burden + 0.85 * pressure + 0.65 * recent_shock
             + 0.32 * (region == 2))
    y = (rng.random(n) < 1/(1+np.exp(-logit))).astype(int)
    segments = pd.DataFrame({
        "历史记录": np.select([x.records == 0, x.records < 8],
                          ["无历史", "1–7 笔"], default="8 笔以上"),
        "月供负担": np.select([x.burden < .25, x.burden < .5],
                          ["低于 25%", "25% 至 50% 以下"], default="50% 以上"),
        "近期覆盖": np.where(x.recent_n > 0, "90 天内有入账", "90 天内无入账"),
    })
    dev, hold = train_test_split(np.arange(n), test_size=300, stratify=y,
                                 random_state=SEED)
    cv = StratifiedKFold(5, shuffle=True, random_state=SEED)
    folds = [(dev[a], dev[b]) for a, b in cv.split(dev, y[dev])]
    return Dataset(x, y, segments, [list(x)[:4], list(x)[4:6],
                    list(x)[6:9], list(x)[9:]], folds, (dev, hold),
                   [f"第 {i+1} 折" for i in range(5)])


def retail():
    """每个周末关账后同时预测未来七天。标签在每天关账后可用。"""
    rng = np.random.default_rng(SEED)
    shops, weeks = 32, 24
    size = rng.integers(15, 90, shops)
    level = rng.uniform(.75, 1.25, shops)
    weekend = rng.uniform(.85, 1.65, shops)
    price = rng.uniform(9, 49, shops)
    n_days = weeks * 7
    discount = rng.choice([0, .1, .2, .3], size=(n_days, shops),
                          p=[.68, .14, .12, .06])
    holiday = (np.arange(n_days) % 23 == 9)
    demand = np.zeros((n_days, shops))
    drift = np.zeros(shops)
    for d in range(n_days):
        drift = .91 * drift + rng.normal(0, .05, shops)
        factor = weekend if d % 7 >= 5 else 1
        mu = size * level * factor * np.exp(drift) * (1 + 2 * discount[d])
        demand[d] = rng.poisson(mu * (1 + .28 * holiday[d]))
    frames, labels = [], []
    for start in range(28, n_days, 7):
        # 只读预测起点之前的销量。在同一个七天窗口里冻结统计量。
        week = demand[start-7:start].mean(axis=0)
        month = demand[start-28:start].mean(axis=0)
        for h in range(7):
            d = start + h
            assert d - 7 < start
            frames.append(pd.DataFrame({
                "size": size, "price": price, "weekday": h + 1,
                "holiday": int(holiday[d]), "lag7": demand[d-7],
                "lag14": demand[d-14], "week": week, "month": month,
                "trend": week - month, "discount": discount[d],
                "planned_price": price * (1 - discount[d]),
                "promo_volume": discount[d] * week,
            }))
            labels.extend(demand[d])
    x = pd.concat(frames, ignore_index=True)
    y = np.asarray(labels)
    segments = pd.DataFrame({
        "促销状态": np.where(x.discount > 0, "计划促销", "原价"),
        "预测步长": np.where(x.weekday <= 3, "第 1–3 天", "第 4–7 天"),
        "门店体量": np.select([x["size"] < 35, x["size"] < 65],
                          ["小店", "中店"], default="大店"),
    })
    width = shops * 7
    starts = range(len(y) - 6 * width, len(y), width)
    splits = [(np.arange(s), np.arange(s, s + width)) for s in starts]
    assert all(a.max() < b.min() for a, b in splits)
    days = [28 + s // shops + 1 for s in starts]
    return Dataset(x, y, segments, [list(x)[:4], list(x)[4:6],
                    list(x)[6:9], list(x)[9:]], splits[:-1], splits[-1],
                   [f"D{d}–{d+6}" for d in days[:-1]])


# %% 选择特征和参数
def params(code):
    return {key: options[(code >> (bit + 3)) & 1]
            for bit, (key, options) in enumerate(GRID.items())}


def variant(code, groups=None, **changes):
    """沿用原配置，只修改指定项。groups 取 1、2、3 的子集，空列表只留基础列。"""
    if not isinstance(code, int) or not 0 <= code < 128:
        raise ValueError("配置编号应为 0 到 127 的整数")
    if groups is not None:
        chosen = set(groups)
        if not chosen.issubset({1, 2, 3}):
            raise ValueError("组号只能是 1、2、3")
        code = (code & ~7) | sum(1 << (i - 1) for i in chosen)
    for key, value in changes.items():
        if key not in GRID or value not in GRID[key]:
            raise ValueError(f"请从 GRID 中选择 {key} 的有效值")
        bit = 1 << (3 + list(GRID).index(key))
        code = code | bit if value == GRID[key][1] else code & ~bit
    return code


def columns(data, code):
    names = data.blocks[0].copy()
    for bit, block in enumerate(data.blocks[1:]):
        if code & (1 << bit):
            names.extend(block)
    return names


# %% 固定切分，定义训练和评分
def loss(task, y, p):
    if task == "retail":
        return np.abs(y - p)
    p = np.clip(p, 1e-12, 1 - 1e-12)
    return np.where(y == 1, -np.log(p), -np.log1p(-p))


def fit(task, data, train, valid, code):
    args = params(code)
    rounds = args.pop("num_iterations")
    features = data.x[columns(data, code)]
    config = dict(objective="binary" if task == "credit" else "regression_l1",
                  seed=SEED, num_threads=1, deterministic=True, force_col_wise=True,
                  max_bin=63, verbosity=-1, **args)
    model = lgb.train(config, lgb.Dataset(features.iloc[train], label=data.y[train]),
                      num_boost_round=rounds)
    return model, features.iloc[train], features.iloc[valid]


def predict(model, frame, trees):
    return model.predict(frame, num_iteration=trees, num_threads=1).round(7)


def validate_splits(data):
    dev, hold = data.final_split
    seen = np.concatenate([b for _, b in data.folds])
    assert len(seen) == len(np.unique(seen))
    assert not np.intersect1d(dev, hold).size
    for train, valid in data.folds:
        assert not np.intersect1d(train, valid).size
        assert np.isin(np.r_[train, valid], dev).all()


# %% 对齐两套折外预测，计算分组收益
def compare(task, baseline, candidate, final=False):
    if task not in ("credit", "retail"):
        raise ValueError("TASK 请选择 credit 或 retail")
    baseline, candidate = variant(baseline), variant(candidate)
    data = credit() if task == "credit" else retail()
    validate_splits(data)
    valid = np.concatenate([b for _, b in data.folds])
    result = data.segments.iloc[valid].copy()
    result["id"] = valid
    result["fold"] = np.repeat(data.fold_names, [len(b) for _, b in data.folds])
    result["y_true"] = data.y[valid]
    for label, code in [("baseline", baseline), ("candidate", candidate)]:
        print(label, columns(data, code), params(code))
        predictions = []
        for a, b in data.folds:
            model, _, frame = fit(task, data, a, b, code)
            predictions.extend(predict(model, frame, params(code)["num_iterations"]))
        result[label] = predictions
        result[label + "_loss"] = loss(task, data.y[valid], np.asarray(predictions))
    result["gain"] = result.baseline_loss - result.candidate_loss
    report = result[["baseline_loss", "candidate_loss", "gain"]]
    print("折外平均", report.mean().round(6))
    print(report.groupby(result.fold).mean().round(6))
    for group in data.segments.columns:
        grouped = report.groupby(result[group])
        print(grouped.mean().assign(n=grouped.size()).sort_values("gain").round(6))
    print("退步最多的 5 行", result.nsmallest(5, "gain").to_string(index=False))
    if final:
        # 只在锁定方案后执行一次。最终分数不得回流选参。
        a, b = data.final_split
        model, _, frame = fit(task, data, a, b, candidate)
        p = predict(model, frame, params(candidate)["num_iterations"])
        print("最终留出损失", loss(task, data.y[b], p).mean())
    return result


def paired_oof(result, group):
    """输出网页支持的六列格式。可用 to_csv(path, index=False) 另存。"""
    return result[["id", "y_true", "baseline", "candidate", group, "fold"]].rename(
        columns={group: "group"})


# %% 运行选定的对照实验
if __name__ == "__main__":
    oof = compare(TASK, BASELINE, CANDIDATE, EVALUATE_HOLDOUT)
