"""AfterFold · Home Credit 主表研习。Python 3.13，先安装同目录 requirements.txt。
python train.py --input hcdr_main.pq --output output/home-credit/run
只传入有权使用的本地文件。逐行结果保存在本机，不要提交到静态站。
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import time

import lightgbm as lgb
import numpy as np
import pandas as pd
from scipy.spatial import cKDTree
from sklearn.metrics import log_loss, roc_auc_score
from sklearn.model_selection import StratifiedKFold, train_test_split

SEED = 417
FOLDS = 5
EXT = ["EXT_SOURCE_1", "EXT_SOURCE_2", "EXT_SOURCE_3"]
ID = "SK_ID_CURR"
LABEL = "TARGET"
# 主表只保留预测时有意义的字段。外部评分原值从第一步就给模型。
RAW = [
    "AMT_CREDIT",
    "AMT_ANNUITY",
    "AMT_GOODS_PRICE",
    "AMT_INCOME_TOTAL",
    "CNT_CHILDREN",
    "CNT_FAM_MEMBERS",
    "REGION_POPULATION_RELATIVE",
    "DAYS_BIRTH",
    "DAYS_EMPLOYED",
    "DAYS_REGISTRATION",
    "DAYS_ID_PUBLISH",
    "OWN_CAR_AGE",
    "REGION_RATING_CLIENT_W_CITY",
    "HOUR_APPR_PROCESS_START",
    "DAYS_LAST_PHONE_CHANGE",
    "TOTALAREA_MODE",
    "OBS_30_CNT_SOCIAL_CIRCLE",
    "DEF_30_CNT_SOCIAL_CIRCLE",
    "AMT_REQ_CREDIT_BUREAU_YEAR",
    *EXT,
]
CATEGORICAL = [
    "NAME_CONTRACT_TYPE",
    "NAME_INCOME_TYPE",
    "NAME_EDUCATION_TYPE",
    "NAME_FAMILY_STATUS",
    "NAME_HOUSING_TYPE",
    "OCCUPATION_TYPE",
    "ORGANIZATION_TYPE",
]
# 风险评分越高表示模型预测 TARGET=1 的概率越高。样本不做重采样。
DEFAULT = dict(num_leaves=15, min_data_in_leaf=100, learning_rate=0.06, rounds=160)
XGB = dict(max_depth=5, min_child_weight=20, learning_rate=0.045, rounds=320)
FULL = ("ratio", "scores", "neighbors")
SCHEMES = {
    "base": ((), DEFAULT),
    "ratio": (("ratio",), DEFAULT),
    "scores": (("ratio", "scores"), DEFAULT),
    "full": (FULL, DEFAULT),
    "leaves": (FULL, dict(DEFAULT, num_leaves=31)),
    "leaf_min": (FULL, dict(DEFAULT, min_data_in_leaf=400)),
    "rounds": (FULL, dict(DEFAULT, rounds=320)),
    "rate": (FULL, dict(DEFAULT, learning_rate=0.03, rounds=320)),
    "no_ratio": (("scores", "neighbors"), DEFAULT),
    "no_scores": (("ratio", "neighbors"), DEFAULT),
    "clean": (("ratio", "scores"), dict(DEFAULT, rounds=320)),
    "xgb_base": ((), XGB),
    "xgb": (("ratio", "scores"), XGB),
}
BLEND = ("clean", "xgb")


# %% 1 · 核对原始数据，冻结分层五折
def read_table(path):
    df = pd.read_csv(path) if str(path).endswith(".csv") else pd.read_parquet(path)
    if df[ID].isna().any() or not df[ID].is_unique:
        raise ValueError("申请主键有空值或重复")
    if df[LABEL].isna().any() or set(df[LABEL].astype(float)) != {0, 1}:
        raise ValueError("TARGET 必须同时含有 0 和 1")
    df = df.sort_values(ID).reset_index(drop=True)
    df[LABEL] = df[LABEL].astype(int)
    return df


def split(y):
    dev, hold = train_test_split(
        np.arange(len(y)), test_size=0.2, stratify=y, random_state=SEED
    )
    folds = list(
        StratifiedKFold(FOLDS, shuffle=True, random_state=SEED).split(dev, y[dev])
    )
    assert not np.intersect1d(dev, hold).size
    assert np.array_equal(
        np.sort(np.concatenate([b for _, b in folds])), np.arange(len(dev))
    )
    return dev, hold, folds


def audit(df):
    return dict(
        rows=len(df),
        columns=len(df.columns),
        positive=int(df[LABEL].sum()),
        unique=int(df[ID].nunique()),
        sentinel=int((df.DAYS_EMPLOYED == 365243).sum()),
        missing={
            name: int(df[name].isna().sum())
            for name in [*EXT, "AMT_ANNUITY", "AMT_GOODS_PRICE"]
        },
    )


# %% 2 · 建立只使用申请时信息的基线
def baseline(df):
    x = df[RAW].astype("float32").copy()
    x["employment_unknown"] = x.DAYS_EMPLOYED.eq(365243).astype("float32")
    x.loc[x.DAYS_EMPLOYED.eq(365243), "DAYS_EMPLOYED"] = np.nan
    return x


def encode_categories(df, fit):
    out = {}
    for column in CATEGORICAL:
        values = df[column].astype("string")
        levels = sorted(values.iloc[fit].dropna().unique())
        codes = pd.Categorical(values, categories=levels).codes.astype("float32")
        codes[codes < 0] = np.nan
        out[column] = codes
    return pd.DataFrame(out)


def ratio(a, b):
    return a.div(b.where(b > 0))


# %% 3 · 按假设增加比率和外部评分组合
def features(df):
    ratios = pd.DataFrame(
        {
            "credit_annuity": ratio(df.AMT_CREDIT, df.AMT_ANNUITY),
            "credit_goods": ratio(df.AMT_CREDIT, df.AMT_GOODS_PRICE),
            "credit_income": ratio(df.AMT_CREDIT, df.AMT_INCOME_TOTAL),
            "annuity_income": ratio(df.AMT_ANNUITY, df.AMT_INCOME_TOTAL),
            "income_per_member": ratio(df.AMT_INCOME_TOTAL, df.CNT_FAM_MEMBERS),
            "credit_goods_delta": df.AMT_CREDIT - df.AMT_GOODS_PRICE,
        }
    )
    e = df[EXT]
    scores = pd.DataFrame(
        {
            "ext_n": e.count(axis=1),
            "ext_mean": e.mean(axis=1),
            "ext_min": e.min(axis=1),
            "ext_max": e.max(axis=1),
            "ext_std": e.std(axis=1, ddof=0),
            "ext_2x3": df.EXT_SOURCE_2 * df.EXT_SOURCE_3,
        }
    )
    return {"ratio": ratios.astype("float32"), "scores": scores.astype("float32")}


# %% 4 · 把冠军的近邻特征改成折内交叉拟合
def query_neighbors(x, y, train, query, k=500, workers=4):
    if np.intersect1d(train, query).size or len(train) < k:
        raise ValueError("邻居库与查询行必须互斥，且邻居库要足够大")
    reference = x[train]
    med = np.nanmedian(reference, axis=0)
    clean = np.where(np.isfinite(reference), reference, med)
    sd = clean.std(axis=0)
    sd[sd == 0] = 1
    tree = cKDTree((clean - med) / sd)
    labels = y[train]
    values = np.empty(len(query), dtype="float32")
    for start in range(0, len(query), 2048):
        batch = x[query[start : start + 2048]]
        pts = (np.where(np.isfinite(batch), batch, med) - med) / sd
        _, idx = tree.query(pts, k=k, workers=workers)
        values[start : start + len(pts)] = labels[idx.reshape(len(pts), k)].mean(axis=1)
    return values


def neighbor_block(x, y, train, valid, k=500, workers=4):
    # 内层划分只依赖随机数和行序，不能让自己的标签影响邻居库的组成。
    out = np.full(len(y), np.nan, dtype="float32")
    pieces = np.array_split(np.random.default_rng(SEED).permutation(train), 3)
    for i, part in enumerate(pieces):
        bank = np.concatenate([v for j, v in enumerate(pieces) if j != i])
        out[part] = query_neighbors(x, y, bank, part, k, workers)
    out[valid] = query_neighbors(x, y, train, valid, k, workers)
    return pd.DataFrame({"neighbor_rate": out})


def design(df, folds, step, blocks, workers):
    y = df[LABEL].to_numpy()
    main = baseline(df)
    coords = None
    if "neighbors" in blocks:
        coords = np.column_stack([df[EXT].to_numpy(), blocks["ratio"].credit_annuity])
    for f, (train, valid) in enumerate(folds):
        if np.intersect1d(train, valid).size:
            raise ValueError("训练行和验证行重叠")
        parts = [main, encode_categories(df, train)]
        additions, _ = SCHEMES[step]
        for name in additions:
            if name == "neighbors":
                cache = blocks[name]
                if f not in cache:
                    cache[f] = neighbor_block(coords, y, train, valid, workers=workers)
                parts.append(cache[f])
            else:
                parts.append(blocks[name])
        matrix = pd.concat(parts, axis=1)
        assert len(matrix) == len(df) and ID not in matrix and LABEL not in matrix
        yield train, valid, matrix


# %% 5 · 固定样本，分别训练并保留折外预测
def fit(x, y, train, valid, params, workers):
    if "max_depth" in params:
        from xgboost import XGBClassifier

        args = params.copy()
        data = x.copy()
        for name in CATEGORICAL:
            codes = data[name].fillna(-1).to_numpy(dtype=int)
            data[name] = pd.Categorical.from_codes(
                codes, categories=range(int(codes.max()) + 1)
            )
        model = XGBClassifier(
            tree_method="hist",
            enable_categorical=True,
            n_jobs=workers,
            n_estimators=args.pop("rounds"),
            importance_type="total_gain",
            random_state=SEED,
            **args,
        )
        model.fit(data.iloc[train], y[train])
        p = model.predict_proba(data.iloc[valid])[:, 1]
        score = roc_auc_score(y[train], model.predict_proba(data.iloc[train])[:, 1])
        return p, float(score), model.feature_importances_
    args = dict(
        objective="binary",
        seed=SEED,
        max_bin=127,
        num_threads=workers,
        force_col_wise=True,
        deterministic=True,
        verbosity=-1,
        **params,
    )
    n = args.pop("rounds")
    data = lgb.Dataset(x.iloc[train], label=y[train], categorical_feature=CATEGORICAL)
    model = lgb.train(args, data, num_boost_round=n)
    predict = lambda rows: model.predict(x.iloc[rows], num_threads=workers)
    p = predict(valid)
    return (
        p,
        float(roc_auc_score(y[train], predict(train))),
        model.feature_importance("gain"),
    )


def run_one(dev, folds, step, blocks, workers=4):
    y = dev[LABEL].to_numpy()
    fold_auc, train_auc, gains = [], [], []
    p = np.full(len(y), np.nan)
    t0 = time.monotonic()
    for train, valid, x in design(dev, folds, step, blocks, workers):
        pred, score, gain = fit(x, y, train, valid, SCHEMES[step][1], workers)
        assert np.isnan(p[valid]).all()
        p[valid] = pred
        fold_auc.append(float(roc_auc_score(y[valid], pred)))
        train_auc.append(score)
        gains.append(gain)
        print(
            step,
            len(fold_auc),
            round(fold_auc[-1], 6),
            round(time.monotonic() - t0, 1),
            flush=True,
        )
    assert np.isfinite(p).all()
    total_gain = np.sum(gains, axis=0)
    importance = {
        str(x.columns[i]): float(total_gain[i] / total_gain.sum())
        for i in np.argsort(-total_gain)[:8]
    }
    info = dict(
        folds=fold_auc,
        train=train_auc,
        importance=importance,
        features=x.shape[1],
        groups=list(SCHEMES[step][0]),
        params=SCHEMES[step][1],
    )
    return p, info


# %% 6 · 汇总同一批验证行的误差，只在本地保留逐行文件
def segments(df):
    known = df[EXT].notna().sum(axis=1)
    term = ratio(df.AMT_CREDIT, df.AMT_ANNUITY)
    return {
        "coverage": np.select(
            [known == 3, known == 2], ["3 项齐全", "已知 2 项"], default="已知 0–1 项"
        ),
        "employment": np.where(
            df.DAYS_EMPLOYED.eq(365243) | df.DAYS_EMPLOYED.isna(),
            "工作天数未知",
            "工作天数已知",
        ),
        "term": np.select(
            [term <= 15, term <= 30],
            ["贷款 / 年金 ≤ 15", "15 至 30"],
            default="大于 30 或缺失",
        ),
    }


def measures(y, p):
    return dict(
        n=len(y),
        positive=int(y.sum()),
        expected=float(p.mean()),
        auc=float(roc_auc_score(y, p)) if 0 < y.sum() < len(y) else None,
        loss=float(log_loss(y, p, labels=[0, 1])),
        brier=float(np.mean((p - y) ** 2)),
    )


def summarize(dev, folds, preds, stats):
    y = dev[LABEL].to_numpy()
    preds["blend"] = (preds[BLEND[0]] + preds[BLEND[1]]) / 2
    stats["blend"] = dict(
        folds=[float(roc_auc_score(y[v], preds["blend"][v])) for _, v in folds],
        train=[],
        importance={},
        features=2,
        groups=list(BLEND),
        params={},
    )
    groups = segments(dev)
    for name, p in preds.items():
        run = stats[name]
        if p.shape != y.shape or not np.isfinite(p).all() or p.min() < 0 or p.max() > 1:
            raise ValueError("折外概率非法")
        np.testing.assert_allclose(
            run["folds"], [roc_auc_score(y[v], p[v]) for _, v in folds], atol=1e-10
        )
        run["overall"] = measures(y, p)
        run["slices"] = {}
        for key, values in groups.items():
            cuts = []
            for value in np.unique(values):
                ix = values == value
                if ix.sum() < 100:
                    raise ValueError("分组过小，请在导出前合并")
                cuts.append(dict(name=str(value), **measures(y[ix], p[ix])))
            run["slices"][key] = cuts
        # 每折按预测概率从高到低排序，等量分十组。分数并列按固定行序切分。
        decile = np.empty(len(y), dtype=int)
        for _, valid in folds:
            order = valid[np.argsort(-p[valid], kind="stable")]
            for i, ind in enumerate(np.array_split(order, 10)):
                decile[ind] = i
        run["bins"] = [
            dict(
                n=int((decile == i).sum()),
                positive=int(y[decile == i].sum()),
                expected=float(p[decile == i].mean()),
            )
            for i in range(10)
        ]
    return max(stats, key=lambda key: np.mean(stats[key]["folds"]))


def output_pairs(dev, folds, predictions, base, candidate, folder):
    # 本地六列 CSV 直接兼容 AfterFold 的“信贷违约 → 误差分析”。使用无业务含义的行号。
    fold_id = np.zeros(len(dev), dtype=int)
    for i, (_, valid) in enumerate(folds):
        fold_id[valid] = i + 1
    assert (fold_id > 0).all()
    pairs = pd.DataFrame(
        dict(
            id=np.arange(len(dev)),
            y_true=dev[LABEL],
            baseline=predictions[base],
            candidate=predictions[candidate],
            group=segments(dev)["coverage"],
            fold=fold_id,
        )
    )
    for fold, rows in pairs.groupby("fold"):
        rows.to_csv(folder / f"comparison-{fold}.csv", index=False)
    np.savez_compressed(folder / "oof.npz", fold=fold_id, **predictions)


# %% 7 · 冻结候选后一次性检验
def evaluate_holdout(df, dev_ix, hold_ix, selected, workers):
    y = df[LABEL].to_numpy()
    blocks = features(df)
    blocks["neighbors"] = {}
    needed = BLEND if selected == "blend" else (selected,)
    predictions = {}
    for key in dict.fromkeys(("base", *needed)):
        _, _, x = next(design(df, [(dev_ix, hold_ix)], key, blocks, workers))
        predictions[key] = fit(x, y, dev_ix, hold_ix, SCHEMES[key][1], workers)[0]
    candidate = np.mean([predictions[k] for k in needed], axis=0)
    return dict(
        baseline=measures(y[hold_ix], predictions["base"]),
        candidate=measures(y[hold_ix], candidate),
    )


def finish(
    df, dev_ix, hold_ix, folds, stats, predictions, folder, workers, final=False
):
    import xgboost

    dev = df.iloc[dev_ix].reset_index(drop=True)
    best = summarize(dev, folds, predictions, stats)
    report = dict(
        version=1,
        seed=SEED,
        data=audit(df),
        dev=len(dev),
        holdout=len(hold_ix),
        lightgbm=lgb.__version__,
        xgboost=xgboost.__version__,
        validation=[len(v) for _, v in folds],
        models=stats,
        selected=best,
    )
    output_pairs(dev, folds, predictions, "base", best, folder)
    print("五折均值最高的方案", best, flush=True)
    if final:
        report["final"] = evaluate_holdout(df, dev_ix, hold_ix, best, workers)
    target = folder / "report.json"
    target.with_suffix(".tmp").write_text(
        json.dumps(report, ensure_ascii=False, allow_nan=False, indent=2) + "\n",
        encoding="utf8",
    )
    target.with_suffix(".tmp").replace(target)
    return report


def experiment(path, folder, workers=4, final=False):
    path, folder = Path(path), Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    df = read_table(path)
    print(audit(df))
    dev_ix, hold_ix, folds = split(df[LABEL].to_numpy())
    dev = df.iloc[dev_ix].reset_index(drop=True)
    stats, predicts, blocks = {}, {}, {}
    for key in SCHEMES:
        if key == "ratio":
            blocks = features(dev)
            blocks["neighbors"] = {}
        predicts[key], stats[key] = run_one(dev, folds, key, blocks, workers)
    return finish(df, dev_ix, hold_ix, folds, stats, predicts, folder, workers, final)


# %% 命令行入口
if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path("output/home-credit/run"))
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--final", action="store_true", help="冻结候选后才执行留出检验")
    args = parser.parse_args()
    experiment(args.input, args.output, args.workers, args.final)
