"""AfterFold · 在冻结的 186 列上比较三种树模型与折内融合。
python3 -B ensemble.py --main hcdr_main.pq --input tables --output output/hc7/run
同目录需要 train.py 和 multitable.py。全部逐行数据只保存到本机。
"""

import argparse
import json
import sys
import time
from itertools import combinations
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.special import logit
from sklearn.ensemble import ExtraTreesClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score

sys.dont_write_bytecode = True
import train as base
import multitable as multi

SEED = base.SEED
N = base.FOLDS
FAMILIES = ("lgb", "xgb", "cat")
CHECKPOINTS = (80, 160, 320)
VARIANTS = ("standard", "capacity", "slow")
# 对比预算在训练之前固定。所有融合均使用 standard 的第 320 轮。
CAPACITY = {"lgb": (15, 31), "xgb": (5, 7), "cat": (6, 8)}
META = ("logistic", "income", "trees", "trees_income", "mixed")


# %% 1 · 锁定多表输入与折号，不使用独立留出集
def prepare(main, folder):
    multi.verify_main(main, folder)
    dev, folds, _ = multi.load_main(main)
    history, _ = multi.build(dev, folder)
    groups = multi.experiments()["years123"]
    x = pd.concat(
        [
            base.baseline(dev),
            dev[base.CATEGORICAL].astype("string"),
            *base.features(dev).values(),
            *[history[g] for g in groups],
        ],
        axis=1,
    )
    if (
        x.shape != (len(dev), 186)
        or not x.columns.is_unique
        or set(x.columns) & {base.ID, base.LABEL}
    ):
        raise ValueError("多表特征不符合 186 列协议")
    fold = np.full(len(x), -1, dtype=int)
    for i, (_, val) in enumerate(folds):
        fold[val] = i
    if (fold < 0).any():
        raise ValueError("有申请未分配到验证折")
    return x, dev[base.LABEL].to_numpy(), fold


def fit_rows(fold, excluded):
    if (
        len(set(excluded)) != len(excluded)
        or len(excluded) not in (1, 2)
        or not set(excluded) <= set(range(N))
    ):
        raise ValueError("排除折不合法")
    valid = np.isin(fold, excluded)
    return np.flatnonzero(~valid), np.flatnonzero(valid)


def settings(family, variant):
    cap = CAPACITY[family][int(variant == "capacity")]
    common = dict(learning_rate=0.03 if variant == "slow" else 0.06)
    if family == "lgb":
        return dict(**common, num_leaves=cap, min_data_in_leaf=100, max_bin=127)
    if family == "xgb":
        return dict(**common, max_depth=cap, min_child_weight=20)
    return dict(
        **common, depth=cap, one_hot_max_size=10, max_ctr_complexity=1, l2_leaf_reg=3
    )


# %% 2 · 训练折决定类别编码。相同训练轨迹按前缀读取多个轮数
def fit_tree(x, y, tr, va, family, variant, workers, checkpoints):
    rate = settings(family, variant)
    rounds = max(checkpoints)
    if np.intersect1d(tr, va).size:
        raise ValueError("训练行和预测行有交集")
    if family == "cat":
        from catboost import CatBoostClassifier, Pool

        data = x.copy(deep=False)
        for name in base.CATEGORICAL:
            data[name] = x[name].astype("string").fillna("__MISSING__").astype(str)
        train = Pool(
            data.iloc[tr],
            label=y[tr],
            cat_features=base.CATEGORICAL,
            thread_count=workers,
        )
        valid = Pool(data.iloc[va], cat_features=base.CATEGORICAL, thread_count=workers)
        model = CatBoostClassifier(
            iterations=rounds,
            random_seed=SEED,
            thread_count=workers,
            loss_function="Logloss",
            verbose=False,
            allow_writing_files=False,
            **rate,
        )
        model.fit(train)

        def predict(rows, n):
            return model.predict_proba(rows, ntree_end=n, thread_count=workers)[:, 1]
    else:
        data = x.copy(deep=False)
        encoded = base.encode_categories(x, tr)
        for name in base.CATEGORICAL:
            data[name] = encoded[name]
        if family == "lgb":
            import lightgbm as lgb

            train, valid = data.iloc[tr], data.iloc[va]
            ds = lgb.Dataset(train, label=y[tr], categorical_feature=base.CATEGORICAL)
            model = lgb.train(
                dict(
                    objective="binary",
                    seed=SEED,
                    num_threads=workers,
                    force_col_wise=True,
                    deterministic=True,
                    verbosity=-1,
                    **rate,
                ),
                ds,
                num_boost_round=rounds,
            )

            def predict(rows, n):
                return model.predict(rows, num_iteration=n, num_threads=workers)
        elif family == "xgb":
            from xgboost import XGBClassifier

            for name in base.CATEGORICAL:
                codes = data[name].fillna(-1).to_numpy(dtype=int)
                data[name] = pd.Categorical.from_codes(
                    codes, categories=range(int(codes[tr].max()) + 1)
                )
            train, valid = data.iloc[tr], data.iloc[va]
            model = XGBClassifier(
                n_estimators=rounds,
                random_state=SEED,
                n_jobs=workers,
                enable_categorical=True,
                tree_method="hist",
                **rate,
            )
            model.fit(train, y[tr])

            def predict(rows, n):
                return model.predict_proba(rows, iteration_range=(0, n))[:, 1]
        else:
            raise ValueError("未知模型")
    probs = {n: np.asarray(predict(valid, n), dtype=float) for n in checkpoints}
    train_auc = (
        {n: float(roc_auc_score(y[tr], predict(train, n))) for n in checkpoints}
        if len(checkpoints) > 1 or variant != "standard"
        else {}
    )
    return probs, train_auc


def train_family(x, y, fold, family, output, workers=4):
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    stats = {}
    oof = {}
    inner = np.full((N, len(y)), np.nan)
    for variant in VARIANTS:
        points = CHECKPOINTS if variant == "standard" else (320,)
        for n in points:
            name = family + "_" + (str(n) if variant == "standard" else variant)
            stats[name] = dict(
                family=family,
                params=dict(**settings(family, variant), rounds=n),
                train=[],
            )
            oof[name] = np.full(len(y), np.nan)
        for i in range(N):
            t = time.perf_counter()
            tr, va = fit_rows(fold, (i,))
            predicted, auc = fit_tree(x, y, tr, va, family, variant, workers, points)
            for n in points:
                name = family + "_" + (str(n) if variant == "standard" else variant)
                oof[name][va] = predicted[n]
                stats[name]["train"].append(auc[n])
            print(
                family,
                variant,
                i + 1,
                "AUC",
                round(roc_auc_score(y[va], predicted[320]), 7),
                round(time.perf_counter() - t, 1),
                "s",
                flush=True,
            )
        if not all(np.isfinite(p).all() for p in oof.values()):
            raise ValueError("外层 OOF 不完整")
        np.savez(output / f"{family}_oof.npz", **oof)
        (output / f"{family}_params.json").write_text(json.dumps(stats, indent=2))
    # 同一次训练排除 i 和 j。对 j 的预测可用作外折 i 的元训练特征，反之亦然。
    for i, j in combinations(range(N), 2):
        t = time.perf_counter()
        tr, va = fit_rows(fold, (i, j))
        preds, _ = fit_tree(x, y, tr, va, family, "standard", workers, (320,))
        assign_pair(inner, fold, i, j, va, preds[320])
        print(
            family,
            "inner",
            i + 1,
            j + 1,
            round(time.perf_counter() - t, 1),
            "s",
            flush=True,
        )
    verify_inner(inner, fold)
    np.save(output / f"{family}_inner.npy", inner)


# %% 3 · 生成二层训练行，永远不包含当次外折
def assign_pair(matrix, fold, i, j, va, probs):
    if i == j or not np.array_equal(va, np.flatnonzero(np.isin(fold, [i, j]))):
        raise ValueError("预测行与排除折不符")
    for outer, other in ((i, j), (j, i)):
        mask = fold[va] == other
        rows = va[mask]
        if not np.isnan(matrix[outer, rows]).all():
            raise ValueError("内层预测重复")
        matrix[outer, rows] = probs[mask]


def verify_inner(matrix, fold):
    banned = np.arange(N)[:, None] == fold[None, :]
    if matrix.shape != banned.shape or not np.array_equal(np.isnan(matrix), banned):
        raise ValueError("二层输入没有严格排除外层验证折")
    check_prob(matrix[~banned])


def check_prob(p):
    if not np.isfinite(p).all() or (p < 0).any() or (p > 1).any():
        raise ValueError("概率缺失或越界")


def load_predictions(output, fold):
    output = Path(output)
    scores, stats, inner = {}, {}, []
    for family in FAMILIES:
        configs = json.loads((output / f"{family}_params.json").read_text())
        expected = {family + "_" + v for v in ("80", "160", "320", "capacity", "slow")}
        with np.load(output / f"{family}_oof.npz") as rows:
            if set(rows.files) != expected or set(configs) != expected:
                raise ValueError("单模实验不完整")
            for key in rows.files:
                p = rows[key]
                check_prob(p)
                if p.shape != fold.shape or len(configs[key]["train"]) != N:
                    raise ValueError("单模行数或折数不符")
                scores[key] = p
        stats.update(configs)
        matrix = np.load(output / f"{family}_inner.npy")
        verify_inner(matrix, fold)
        inner.append(matrix)
    P = np.column_stack([scores[k + "_320"] for k in FAMILIES])
    return scores, stats, P, np.stack(inner, axis=2)


# %% 4 · 固定权重与折内选权
def blend_grid():
    # 同分时优先三等分。两个整数依次表示 LightGBM、XGBoost 的份数。
    return {
        "equal": [1 / 3] * 3,
        **{
            f"w_{a}_{b}": [a / 10, b / 10, (10 - a - b) / 10]
            for a in range(11)
            for b in range(11 - a)
        },
    }


def choose_blend(T, labels):
    best = -np.inf
    for key, weights in blend_grid().items():
        score = float(roc_auc_score(labels, T @ weights))
        if score > best:
            choice, best = key, score
    return choice, best


# %% 5 · 只接收内层标签，二层训练和外层预测分开
def fit_meta(T, y_train, V, train_income, valid_income):
    check_prob(T)
    check_prob(V)
    choice, inner_auc = choose_blend(T, y_train)
    weights = blend_grid()[choice]
    result = {"weighted": V @ weights}
    details = dict(n=len(y_train), choice=choice, weights=weights, innerAuc=inner_auc)
    z = np.log1p(train_income)
    mu, sigma = z.mean(), z.std()
    z_train = (z - mu) / (sigma or 1)
    z_valid = (np.log1p(valid_income) - mu) / (sigma or 1)
    for add in (False, True):
        for linear in (True, False):
            if linear:
                name = "income" if add else "logistic"
                estimator = LogisticRegression(C=1.0, max_iter=500, tol=1e-8)
                a, b = logit(T.clip(1e-6, 1 - 1e-6)), logit(V.clip(1e-6, 1 - 1e-6))
            else:
                name = "trees_income" if add else "trees"
                estimator = ExtraTreesClassifier(
                    n_estimators=60,
                    max_depth=4,
                    min_samples_leaf=1000,
                    max_features=1.0,
                    random_state=SEED,
                    n_jobs=1,
                )
                a, b = T, V
            if add:
                a = np.column_stack([a, z_train])
                b = np.column_stack([b, z_valid])
            estimator.fit(a, y_train)
            result[name] = estimator.predict_proba(b)[:, 1]
            if linear:
                details[name] = dict(
                    intercept=float(estimator.intercept_[0]),
                    coefficients=estimator.coef_[0].tolist(),
                )
    result["mixed"] = (
        result["weighted"] + result["logistic"] + result["trees_income"]
    ) / 3
    return result, details


def nested(P, inner, y, fold, income):
    if (
        set(np.unique(fold)) != set(range(N))
        or P.shape != (len(y), 3)
        or inner.shape != (N, len(y), 3)
    ):
        raise ValueError("折号或输入形状异常")
    for k in range(3):
        verify_inner(inner[:, :, k], fold)
    out = {key: np.full(len(y), np.nan) for key in ("weighted", *META)}
    audit = []
    for i in range(N):
        tr, va = fit_rows(fold, (i,))
        pred, details = fit_meta(inner[i, tr], y[tr], P[va], income[tr], income[va])
        for key in out:
            out[key][va] = pred[key]
        audit.append(details)
        print("外折", i + 1, "内层选权", details["weights"], flush=True)
    for p in out.values():
        check_prob(p)
    return out, audit


# %% 6 · 每折独立打分，再比较五折平均值与拼接 OOF
def evaluate(y, fold, p, **spec):
    check_prob(p)
    auc = []
    for i in range(N):
        valid = fold == i
        auc.append(float(roc_auc_score(y[valid], p[valid])))
    return dict(**spec, folds=auc, overall=base.measures(y, p))


def summarize(x, y, fold, output):
    from importlib.metadata import version

    output = Path(output)
    singles, params, P, inner = load_predictions(output, fold)
    stacked, audit = nested(
        P, inner, y, fold, x["AMT_INCOME_TOTAL"].to_numpy(dtype=float)
    )
    scores = {k: evaluate(y, fold, p, **params[k]) for k, p in singles.items()}
    for key, weights in blend_grid().items():
        scores[key] = evaluate(y, fold, P @ weights, family="fixed", weights=weights)
    for key, p in stacked.items():
        scores[key] = evaluate(
            y, fold, p, family="blend" if key == "weighted" else "stack"
        )
    pairs = [
        dict(
            a=FAMILIES[i],
            b=FAMILIES[j],
            correlation=float(np.corrcoef(P[:, i], P[:, j])[0, 1]),
            difference=float(np.abs(P[:, i] - P[:, j]).mean()),
        )
        for i, j in combinations(range(3), 2)
    ]
    results = dict(
        version=1,
        dev=len(y),
        seed=SEED,
        features=x.shape[1],
        source="years123",
        validation=np.bincount(fold).tolist(),
        versions={
            lib: version(lib)
            for lib in ("lightgbm", "xgboost", "catboost", "scikit-learn")
        },
        pairs=pairs,
        meta=audit,
        models=scores,
    )
    np.savez(output / "ensemble_oof.npz", **stacked, equal=P.mean(axis=1), fold=fold)
    pd.DataFrame(
        [
            dict(
                model=k,
                mean_auc=np.mean(r["folds"]),
                oof_auc=r["overall"]["auc"],
                log_loss=r["overall"]["loss"],
                brier=r["overall"]["brier"],
                **{f"fold{i + 1}": v for i, v in enumerate(r["folds"])},
            )
            for k, r in scores.items()
        ]
    ).to_csv(output / "scores.csv", index=False)
    (output / "report.json").write_text(
        json.dumps(results, indent=2, ensure_ascii=False, allow_nan=False) + "\n",
        encoding="utf8",
    )
    return results


# %% 命令行入口
def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--main", type=Path, required=True)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path("output/hc7/run"))
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()
    if args.workers < 1:
        parser.error("workers 须为正整数")
    x, y, fold = prepare(args.main, args.input)
    for family in FAMILIES:
        train_family(x, y, fold, family, args.output, args.workers)
    summarize(x, y, fold, args.output)
    print(args.output / "scores.csv")


if __name__ == "__main__":
    main()
