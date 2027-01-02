"""AfterFold 多表实战 · 将本文件与 train.py 放在一起，传入本地 CSV 目录。
python3 -B multitable.py --main hcdr_main.pq --input tables --output output/hc6/run
"""

import argparse
from pathlib import Path
import json
import time
import sys

import duckdb
import lightgbm
import numpy as np
import pandas as pd

sys.dont_write_bytecode = True
import train as single

ID = single.ID
FILES = {
    "bureau": "bureau",
    "previous": "previous_application",
    "monthly": "bureau_balance",
    "pay": "installments_payments",
    "pos": "POS_CASH_balance",
    "card": "credit_card_balance",
}
TABLES = tuple(FILES)
# 只读取白名单字段。时间为相对申请日或申请月的偏移。
COLUMNS = {
    "bureau": "SK_ID_CURR SK_ID_BUREAU DAYS_CREDIT DAYS_CREDIT_UPDATE CREDIT_ACTIVE AMT_CREDIT_SUM AMT_CREDIT_SUM_DEBT CREDIT_DAY_OVERDUE",
    "previous": "SK_ID_CURR SK_ID_PREV DAYS_DECISION NAME_CONTRACT_STATUS AMT_APPLICATION AMT_CREDIT CNT_PAYMENT",
    "monthly": "SK_ID_BUREAU MONTHS_BALANCE STATUS",
    "pay": "SK_ID_CURR SK_ID_PREV NUM_INSTALMENT_VERSION NUM_INSTALMENT_NUMBER DAYS_INSTALMENT DAYS_ENTRY_PAYMENT",
    "pos": "SK_ID_CURR SK_ID_PREV MONTHS_BALANCE SK_DPD CNT_INSTALMENT_FUTURE",
    "card": "SK_ID_CURR SK_ID_PREV MONTHS_BALANCE SK_DPD AMT_BALANCE AMT_CREDIT_LIMIT_ACTUAL",
}
TIME = {
    "bureau": "DAYS_CREDIT < 0 AND DAYS_CREDIT_UPDATE < 0",
    "previous": "DAYS_DECISION < 0",
    "monthly": "MONTHS_BALANCE < 0",
    "pay": "DAYS_INSTALMENT < 0 AND DAYS_ENTRY_PAYMENT < 0",
    "pos": "MONTHS_BALANCE < 0",
    "card": "MONTHS_BALANCE < 0",
}
CLOCK = {"bureau": "DAYS_CREDIT", "previous": "DAYS_DECISION", "pay": "DAYS_INSTALMENT"}
YEARS = (1, 2, 3)
DAYS = (60, 90, 180, 365)
LAST = (3, 5)


# %% 1 · 只拿开发集的申请编号筛选历史
def locate(folder, name):
    for prefix in ("", "HC_"):
        path = Path(folder) / (prefix + name + ".csv")
        if path.is_file():
            return path
    raise FileNotFoundError(f"缺少 {name}.csv 或 HC_{name}.csv")


def select_columns(key):
    def kind(col):
        if col in ("CREDIT_ACTIVE", "NAME_CONTRACT_STATUS", "STATUS"):
            return "VARCHAR"
        return "DOUBLE" if col.startswith("AMT_") else "INTEGER"

    return ", ".join(f"{col}::{kind(col)} AS {col}" for col in COLUMNS[key].split())


def require_unique(con, table, col):
    n, distinct = con.sql(
        f"SELECT count(*), count(distinct {col}) FROM {table}"
    ).fetchone()
    if n != distinct:
        raise ValueError(f"{table}.{col} 有缺失或重复，已停止连接")


def prepare(con, folder, ids):
    # 子表只能使用同一申请的键。聚合过程不读取 TARGET。
    con.register("applications", pd.DataFrame({ID: ids}))
    require_unique(con, "applications", ID)
    audit = {}
    for key, name in FILES.items():
        path = locate(folder, name)
        con.execute(
            f"""CREATE OR REPLACE TEMP TABLE src AS SELECT {select_columns(key)}
            FROM read_csv(?, header=true, all_varchar=true)""",
            [str(path)],
        )
        if key in ("bureau", "previous"):
            require_unique(
                con, "src", "SK_ID_BUREAU" if key == "bureau" else "SK_ID_PREV"
            )
        if key == "previous":
            con.execute(
                "CREATE TEMP TABLE owners AS SELECT SK_ID_PREV, SK_ID_CURR FROM src"
            )
        total = con.sql("SELECT count(*) FROM src").fetchone()[0]
        if key == "monthly":
            # 征信月报没有申请编号，先通过征信编号取回归属和父记录的可用标记。
            join = "src s JOIN map_bureau b USING (SK_ID_BUREAU)"
            fields = "s.*, b.SK_ID_CURR, b.eligible AS linked"
        elif key in ("pay", "pos", "card"):
            con.execute(
                "INSERT INTO owners SELECT DISTINCT SK_ID_PREV, SK_ID_CURR FROM src"
            )
            join = """src s JOIN applications USING (SK_ID_CURR)
                    LEFT JOIN t_previous p USING (SK_ID_CURR, SK_ID_PREV)"""
            fields = "s.*, p.SK_ID_PREV IS NOT NULL AS linked"
        else:
            join = "src s JOIN applications USING (SK_ID_CURR)"
            fields = "s.*, true AS linked"
        con.execute(f"""CREATE OR REPLACE TEMP TABLE scoped AS
             SELECT {fields} FROM {join}""")
        if key == "bureau":
            con.execute(f"""CREATE TEMP TABLE map_bureau AS SELECT SK_ID_CURR, SK_ID_BUREAU,
                            ({TIME[key]}) AS eligible FROM scoped""")
        if key == "previous":
            con.execute("CREATE TEMP TABLE previous_ids AS SELECT SK_ID_PREV FROM src")
        if key in ("pay", "pos", "card"):
            # 只在独立的关联口径对照中，补回完全缺少父申请但明细自身有确定归属的记录。
            con.execute(f"""CREATE TEMP TABLE t_{key}_direct AS
                  SELECT * EXCLUDE (linked) FROM scoped WHERE {TIME[key]}
                  AND (linked OR SK_ID_PREV NOT IN (SELECT SK_ID_PREV FROM previous_ids))""")
        scoped, linked = con.sql(
            "SELECT count(*), count(*) FILTER (WHERE linked) FROM scoped"
        ).fetchone()
        con.execute(f"""CREATE TEMP TABLE t_{key} AS
               SELECT * EXCLUDE (linked) FROM scoped WHERE linked AND {TIME[key]}""")
        contract = "SK_ID_BUREAU" if key in ("bureau", "monthly") else "SK_ID_PREV"
        kept, contracts, people = (
            con.sql(f"""SELECT count(*), count(distinct {contract}), count(distinct SK_ID_CURR)
                FROM t_{key}""").fetchone()
        )
        if (
            not 0 < people <= len(ids)
            or not people <= contracts <= kept <= linked <= scoped <= total
        ):
            raise ValueError(f"{name} 关联覆盖异常，请复查主表版本、键与时间范围")
        audit[key] = dict(
            raw=total,
            scoped=scoped,
            linked=linked,
            kept=kept,
            contracts=contracts,
            covered=people,
        )
        if key in ("pay", "pos", "card"):
            audit[key]["direct"] = con.sql(
                f"SELECT count(*) FROM t_{key}_direct"
            ).fetchone()[0]
        print(name, audit[key], flush=True)
        con.execute("DROP TABLE scoped; DROP TABLE src")
    # 同一期可能拆成多笔付款。末次可见入账日晚于到期日才记逾期，不能重复计期。
    if con.sql("""SELECT count(*) FROM (SELECT SK_ID_PREV FROM owners GROUP BY SK_ID_PREV
                HAVING SK_ID_PREV IS NULL OR count(SK_ID_CURR)<>count(*) OR min(SK_ID_CURR)<>max(SK_ID_CURR))""").fetchone()[
        0
    ]:
        raise ValueError("历史合同编号缺失或对应多个申请编号")
    for suffix in ("", "_direct"):
        con.execute(f"""CREATE TEMP TABLE periods{suffix} AS
        SELECT SK_ID_CURR, SK_ID_PREV, DAYS_INSTALMENT,
               max(DAYS_ENTRY_PAYMENT) - DAYS_INSTALMENT AS delay
        FROM t_pay{suffix} GROUP BY SK_ID_CURR, SK_ID_PREV, NUM_INSTALMENT_VERSION,
                            NUM_INSTALMENT_NUMBER, DAYS_INSTALMENT""")
        con.execute(f"DROP TABLE t_pay{suffix}")
    audit["pay"]["periods"] = con.sql("SELECT count(*) FROM periods").fetchone()[0]
    return audit


# %% 2 · 每张表按相同口径生成全历史和各个窗口的特征
def aggregate_sql(key, horizon=None, last=None, direct=False, skip=0):
    clock = CLOCK.get(key, "MONTHS_BALANCE")
    origin = "periods" if key == "pay" else "t_" + key
    if direct:
        origin += "_direct"
    if last is not None:
        if key != "previous" or horizon is not None or last not in LAST:
            raise ValueError("最近 N 笔仅用于历史申请")
        # 同日没有更细的时刻，用合同编号固定并列次序，不赋予其时间含义。
        cut = f"QUALIFY row_number() OVER (PARTITION BY SK_ID_CURR ORDER BY DAYS_DECISION DESC, SK_ID_PREV) <= {last}"
    else:
        cut = "" if horizon is None else f"WHERE {clock} >= -{int(horizon)}"
    if skip:
        if horizon is None or not 0 < skip < horizon:
            raise ValueError("年度分段的上界需小于回看天数或月数")
        # 区间左闭右开。-365 属于最近一年，不能又算在第二年内。
        cut += f" AND {clock} < -{int(skip)}"
    src = f"WITH events AS (SELECT * FROM {origin} {cut})"
    if key == "bureau":
        return (
            src
            + """
        SELECT SK_ID_CURR, count(*) AS n, -max(DAYS_CREDIT) AS recency,
               avg((CREDIT_ACTIVE='Active')::int) AS active_share,
               max(CREDIT_DAY_OVERDUE) AS max_dpd,
               avg(AMT_CREDIT_SUM_DEBT) AS mean_debt,
               CASE WHEN sum(AMT_CREDIT_SUM)>0
                    THEN sum(AMT_CREDIT_SUM_DEBT)/sum(AMT_CREDIT_SUM) END AS debt_share
        FROM events GROUP BY SK_ID_CURR"""
        )
    if key == "previous":
        return (
            src
            + """
        SELECT SK_ID_CURR, count(*) AS n, -max(DAYS_DECISION) AS recency,
               avg((NAME_CONTRACT_STATUS='Refused')::int) AS refused_share,
               avg((NAME_CONTRACT_STATUS='Approved')::int) AS approved_share,
               avg(CASE WHEN AMT_APPLICATION>0 THEN AMT_CREDIT/AMT_APPLICATION END) AS credit_ratio,
               avg(CNT_PAYMENT) AS term_mean
        FROM events GROUP BY SK_ID_CURR"""
        )
    # 每个合同等权。缺失的状态/额度不参与比例均值。
    contract = "SK_ID_BUREAU" if key == "monthly" else "SK_ID_PREV"
    inner, outer = {
        "monthly": (
            """
             avg(CASE WHEN STATUS IN ('0','1','2','3','4','5')
                      THEN (STATUS<>'0')::int END) AS late,
             max(try_cast(STATUS as INTEGER)) AS worst,
             avg((STATUS='X')::int) AS unknown_share""",
            "avg(late) AS late_mean, max(worst) AS worst_status, avg(unknown_share) AS unknown_mean",
        ),
        "pay": (
            """avg((delay>0)::int) AS late, max(greatest(delay,0)) AS worst,
             avg(delay) AS lag_days""",
            # 正负日差抵消后，浮点加法顺序可能使 0 变为 ±1e-16，影响树的分箱。
            "avg(late) AS late_mean, max(worst) AS worst_delay, round(avg(lag_days), 9) AS mean_delay",
        ),
        "pos": (
            """avg((SK_DPD>0)::int) AS late, max(SK_DPD) AS worst,
             avg(CNT_INSTALMENT_FUTURE) AS remaining""",
            "avg(late) AS late_mean, max(worst) AS max_dpd, avg(remaining) AS mean_remaining",
        ),
        "card": (
            """avg((SK_DPD>0)::int) AS late, max(SK_DPD) AS worst,
             avg(CASE WHEN AMT_CREDIT_LIMIT_ACTUAL>0
                      THEN AMT_BALANCE/AMT_CREDIT_LIMIT_ACTUAL END) AS utilization""",
            "avg(late) AS late_mean, max(worst) AS max_dpd, avg(utilization) AS mean_utilization",
        ),
    }[key]
    return (
        src
        + f""", per_loan AS (
         SELECT SK_ID_CURR, {contract}, count(*) AS items, -max({clock}) AS age,
                {inner}
         FROM events GROUP BY SK_ID_CURR, {contract})
         SELECT SK_ID_CURR, count(*) AS n, sum(items)::bigint AS observations,
                min(age) AS recency, {outer} FROM per_loan GROUP BY SK_ID_CURR"""
    )


def aligned(con, ids, key, prefix, **kwargs):
    merged = con.sql(aggregate_sql(key, **kwargs)).df()
    result = pd.DataFrame({ID: ids}).join(
        merged.set_index(ID), on=ID, how="left", validate="one_to_one"
    )
    if (
        not np.array_equal(result.pop(ID).to_numpy(), ids)
        or len(merged) != result.n.notna().sum()
    ):
        raise ValueError("申请顺序或归属不匹配")
    for col in ("n", "observations"):
        if col in result:
            result[col] = result[col].fillna(0)
    result = result.astype("float32").add_prefix(prefix + "_")
    if np.isinf(result.to_numpy()).any():
        raise ValueError("存在无穷值")
    return result


# %% 3 · 全历史、时间窗、最近 N 笔与独立的关联口径
def build_blocks(con, ids, audit):
    blocks = {}
    for key in TABLES:
        blocks[key] = aligned(con, ids, key, key)
        for y in YEARS:
            name = f"{key}_y{y}"
            unit = 365 if key in CLOCK else 12
            blocks[name] = aligned(con, ids, key, name, horizon=unit * y)
            if y > 1:
                name = f"{key}_b{y}"
                blocks[name] = aligned(
                    con, ids, key, name, horizon=unit * y, skip=unit * (y - 1)
                )
        if key in ("pay", "pos", "card"):
            name = key + "_direct"
            blocks[name] = aligned(con, ids, key, name, direct=True)
    for days in DAYS[:-1]:
        name = f"pay_d{days}"
        blocks[name] = aligned(con, ids, "pay", name, horizon=days)
    for n in LAST:
        name = f"previous_n{n}"
        blocks[name] = aligned(con, ids, "previous", name, last=n)
    for name, frame in blocks.items():
        key = name.split("_")[0]
        info = audit[key].setdefault("windows", {})
        info[name] = int((frame[name + "_n"] > 0).sum())
        if name == key and info[name] != audit[key]["covered"]:
            raise ValueError("左连接后覆盖发生变化")
    return blocks


def load_main(main):
    df = single.read_table(main)
    dev, hold, folds = single.split(df[single.LABEL].to_numpy())
    return df.iloc[dev].reset_index(drop=True), folds, len(hold)


def build(dev, folder, workers=4):
    ids = dev[ID].to_numpy(dtype="int64")
    if not np.array_equal(ids, dev[ID]):
        raise ValueError("需要整数申请编号")
    # 固定 SQL 归约顺序，workers 只控制 LightGBM 的训练线程。
    with duckdb.connect(config={"threads": 1, "memory_limit": "5GB"}) as con:
        audit = prepare(con, folder, ids)
        blocks = build_blocks(con, ids, audit)
    return blocks, audit


# %% 4 · 配置只定义历史字段组。42 列主表和模型设置始终不变
def experiments():
    plans = {"scores": (), "all": TABLES}
    for table in TABLES:
        plans["only_" + table] = (table,)
        plans["drop_" + table] = tuple(key for key in TABLES if key != table)
    for n in (2, 3, 4):
        plans["stage" + str(n)] = TABLES[:n]
    years = {y: tuple(f"{table}_y{y}" for table in TABLES) for y in YEARS}
    for y, group in years.items():
        plans[f"year{y}"] = TABLES + group
    plans["years12"] = plans["year1"] + years[2]
    plans["years123"] = plans["years12"] + years[3]
    for y in (2, 3):
        plans[f"band{y}"] = TABLES + tuple(f"{t}_b{y}" for t in TABLES)
    plans["bands12"] = plans["year1"] + tuple(t + "_b2" for t in TABLES)
    plans["bands123"] = plans["bands12"] + tuple(t + "_b3" for t in TABLES)
    for days in DAYS:
        plans[f"pay{days}"] = TABLES + (f"pay_d{days}" if days < 365 else "pay_y1",)
    for n in LAST:
        plans[f"last{n}"] = TABLES + (f"previous_n{n}",)
    plans["direct"] = tuple(
        t + "_direct" if t in ("pay", "pos", "card") else t for t in TABLES
    )
    return plans


def compare_group(y, prob, mask):
    if mask.sum() < 100 or (~mask).sum() < 100:
        raise ValueError("分组过小，不得发布")
    return [single.measures(y[m], prob[m]) for m in (mask, ~mask)]


def run_model(dev, folds, blocks, name, groups, workers=4):
    start = time.perf_counter()
    # 复用主表课程同一份训练过程。只在本次调用中注册临时配置。
    key = "hc6_" + name
    if key in single.SCHEMES:
        raise ValueError("配置名冲突")
    single.SCHEMES[key] = (("ratio", "scores", *groups), single.DEFAULT)
    try:
        p, stats = single.run_one(dev, folds, key, blocks, workers)
    finally:
        del single.SCHEMES[key]
    y = dev[single.LABEL].to_numpy()
    stats["seconds"] = round(time.perf_counter() - start, 2)
    stats["overall"] = single.measures(y, p)
    stats["slices"] = {
        t: compare_group(y, p, blocks[t][t + "_n"].to_numpy() > 0) for t in TABLES
    }
    return p, stats


def score_all(dev, folds, history, output, workers=4):
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    blocks = {**single.features(dev), **history}
    runs = {}
    fold = np.zeros(len(dev), dtype="uint8")
    for i, (_, v) in enumerate(folds, 1):
        fold[v] = i
    if not fold.all():
        raise ValueError("存在未验证的行")
    pd.DataFrame({ID: dev[ID], "fold": fold}).to_parquet(
        output / "local-folds.parquet", index=False
    )
    for name, groups in experiments().items():
        pred, stats = run_model(dev, folds, blocks, name, groups, workers)
        runs[name] = stats
        np.save(output / (name + ".npy"), pred)
        print(name, "AUC", round(float(np.mean(stats["folds"])), 7), flush=True)
    return runs


# %% 5 · 仅输出聚合报告到网页，逐行预测留在本机
def verify_main(main, folder):
    try:
        reference = locate(folder, "application_train")
    except FileNotFoundError:
        return None
    cols = [ID, "TARGET", "AMT_CREDIT", "DAYS_BIRTH"]
    actual = single.read_table(main)[cols]
    expected = (
        pd.read_csv(reference, usecols=cols)[cols]
        .sort_values(ID)
        .reset_index(drop=True)
    )
    pd.testing.assert_frame_equal(actual, expected, check_dtype=False, check_exact=True)
    return len(actual)


def report(dev, folds, holdout, audit, runs):
    if set(runs) != set(experiments()):
        raise ValueError("配置未跑全")
    return dict(
        version=1,
        dev=len(dev),
        holdout=holdout,
        seed=single.SEED,
        validation=[len(v) for _, v in folds],
        lightgbm=lightgbm.__version__,
        duckdb=duckdb.__version__,
        audit=audit,
        sql={k: aggregate_sql(k) for k in TABLES},
        models=runs,
    )


def export(dev, folds, holdout, audit, runs, output):
    summary = report(dev, folds, holdout, audit, runs)
    rows = [
        dict(
            model=k,
            columns=r["features"],
            mean_auc=np.mean(r["folds"]),
            oof_loss=r["overall"]["loss"],
            **{f"fold{i}": v for i, v in enumerate(r["folds"], 1)},
        )
        for k, r in runs.items()
    ]
    pd.DataFrame(rows).to_csv(output / "scores.csv", index=False)
    (output / "report.json").write_text(
        json.dumps(summary, ensure_ascii=False, allow_nan=False, indent=2) + "\n",
        encoding="utf8",
    )
    return summary


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--main", type=Path, required=True)
    parser.add_argument("--input", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path("output/hc6/replay"))
    parser.add_argument("--workers", type=int, default=4)
    args = parser.parse_args()
    print("同包主表核验行数", verify_main(args.main, args.input))
    dev, folds, holdout = load_main(args.main)
    history, audit = build(dev, args.input, args.workers)
    runs = score_all(dev, folds, history, args.output, args.workers)
    export(dev, folds, holdout, audit, runs, args.output)


# %% 命令行入口
if __name__ == "__main__":
    main()
