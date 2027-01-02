"""可选的征信扩展。与 train.py 放在同一目录。仅处理你已获许可的本地文件。
python history.py --input application_train.csv --bureau bureau.csv
"""

import argparse
from pathlib import Path

import numpy as np
import pandas as pd
from train import (
    ID,
    LABEL,
    DEFAULT,
    SCHEMES,
    read_table,
    split,
    features,
    ratio,
    run_one,
)

COLUMNS = [
    ID,
    "SK_ID_BUREAU",
    "DAYS_CREDIT",
    "DAYS_CREDIT_UPDATE",
    "AMT_CREDIT_SUM",
    "AMT_CREDIT_SUM_DEBT",
]


def history(apps, bureau, days=None):
    if not apps[ID].is_unique or not bureau.SK_ID_BUREAU.is_unique:
        raise ValueError("申请或征信主键不唯一")
    # 采用严格的申请日前口径。窗口按授信起点，不能把最近更新误作最近借款。
    keep = (bureau.DAYS_CREDIT < 0) & (bureau.DAYS_CREDIT_UPDATE < 0)
    if days is not None:
        keep &= bureau.DAYS_CREDIT >= -days
    records = bureau.loc[keep]
    group = records.groupby(ID)
    amounts = group[["AMT_CREDIT_SUM", "AMT_CREDIT_SUM_DEBT"]].sum(min_count=1)
    summary = pd.DataFrame(
        {
            "count": group.size(),
            "age_mean": -group.DAYS_CREDIT.mean(),
            "latest_age": -group.DAYS_CREDIT.max(),
            "debt_mean": group.AMT_CREDIT_SUM_DEBT.mean(),
            "debt_share": ratio(amounts.AMT_CREDIT_SUM_DEBT, amounts.AMT_CREDIT_SUM),
        }
    )
    result = apps[[ID]].join(summary, on=ID, how="left", validate="one_to_one")
    assert result.index.equals(apps.index) and result[ID].equals(apps[ID])
    result["count"] = result["count"].fillna(0)
    return (
        result.drop(columns=ID).add_prefix(f"bureau_{days or 'all'}_").astype("float32")
    )


def evaluate_history(path, bureau_path, workers=4):
    df = read_table(path)
    ix, _, folds = split(df[LABEL].to_numpy())
    dev = df.iloc[ix].reset_index(drop=True)
    bureau = pd.read_csv(bureau_path, usecols=COLUMNS)
    blocks = features(dev)
    blocks["all"] = history(dev, bureau)
    blocks["recent"] = history(dev, bureau, 365)
    keys = ["scores", "with_history", "with_recent"]
    # 只增加新的组，不改变主表基线或最终留出集。
    results = {}
    for key, extras in zip(keys, [(), ("all",), ("all", "recent")]):
        if extras:
            SCHEMES[key] = (("ratio", "scores", *extras), DEFAULT)
        try:
            _, row = run_one(dev, folds, key, blocks, workers)
        finally:
            if extras:
                del SCHEMES[key]
        results[key] = row["folds"]
    scores = pd.DataFrame(results)
    scores["all_gain"] = scores.with_history - scores.scores
    scores["recent_gain"] = scores.with_recent - scores.with_history
    print("无征信覆盖占比", np.mean(blocks["all"]["bureau_all_count"] == 0))
    print(scores.round(6))
    print("折均值", scores.mean().round(6))
    return scores


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--bureau", type=Path, required=True)
    args = parser.parse_args()
    evaluate_history(args.input, args.bureau)
