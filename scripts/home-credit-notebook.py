"""Build the offline lesson from the same Python source as the published page."""

import json
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "public/home-credit"
cells = []


def cell(kind, src):
    x = dict(cell_type=kind, id=f"hc-{len(cells)}", metadata={}, source=src.strip())
    if kind == "code":
        x.update(execution_count=None, outputs=[])
    cells.append(x)


def md(src):
    cell("markdown", src)


def code(src):
    cell("code", src)


src = (root / "train.py").read_text()
setup, *parts = src.split("# %% ")
md("""# Home Credit · 从单表基线到 TOP 方法
使用获准使用的本地训练主表。页面实测采用 [OpenML 45567](https://www.openml.org/d/45567) 研究版。可在 Python 3.13 环境中安装同目录 requirements.txt。保留 TARGET，去除申请编号作为输入。逐行结果留在本地。

与 [冠军原文](https://www.kaggle.com/competitions/home-credit-default-risk/discussion/64821) 对照时，重点比较特征的定义和验证边界。本站只复现部分思路，不包含冠军全部历史表和多层融合集成。""")
code(setup)
instructions = [
    "先检查主键、异常值、正例率和缺失。只在开发集上迭代，独立留出检验最后才开启。",
    "阅读 22 个数值、7 个类别字段和 1 个异常标记。类别词典在每折训练行内建立。",
    "计算比率前检查单位与零分母。观察评分缺失个数是否比单独均值多提供信息。",
    "三项外部评分和贷款年金比共同定义相似申请。训练折内部再三分，查询申请不进入邻居库。",
    "先跑 30 列基线，再比较三组特征。每一行都只能作为外层验证样本被预测一次。",
    "先对齐样本，再看分组 AUC、预测均值、真实率和概率损失。比较十分位的风险集中度。",
    "始终先按折均 AUC 锁定方案。多次查看留出集会影响最终评估。",
]
for i, section in enumerate(parts[:-1]):
    title, body = section.split("\n", 1)
    md("## " + title + "\n\n" + instructions[i])
    code(body)
    if i == 0:
        code("""SOURCE = Path("hcdr_main.pq")  # 换成训练主表路径，也支持 application_train.csv
OUT = Path("output/home-credit/local")
OUT.mkdir(parents=True,exist_ok=True)
WORKERS = 4
df = read_table(SOURCE)
dev_ix, hold_ix, folds = split(df[LABEL].to_numpy())
dev = df.iloc[dev_ix].reset_index(drop=True)
print(audit(df))
print(dev[LABEL].value_counts(normalize=True))
print(dev[RAW].isna().mean().nlargest(10))""")
    elif i == 4:
        code("""preds, stats = {}, {}
preds["base"],stats["base"]=run_one(dev,folds,"base",{},WORKERS)
print("基线 AUC",np.mean(stats["base"]["folds"]))""")
        md(
            "### 逐步增加特征\n\n先猜哪一组在多数折有收益。保留明显退步的模型，留给消融检验。"
        )
        code("""blocks=features(dev)
blocks["neighbors"]={}
for name in ["ratio","scores","full"]:
    preds[name],stats[name]=run_one(dev,folds,name,blocks,WORKERS)""")
        md(
            "### 模型调参、逐组移除与异构融合\n\n先固定轮数和特征改变叶子数，再固定特征改变轮数。逐组移除后重新训练。最后比较第二类模型和固定等权平均。"
        )
        code("""for name in SCHEMES:
    if name not in preds:
        preds[name],stats[name]=run_one(dev,folds,name,blocks,WORKERS)
print(pd.DataFrame({key:row["folds"] for key,row in stats.items()}).mean().sort_values(ascending=False))""")
    elif i == 6:
        code("""RUN_FINAL = False
report=finish(df,dev_ix,hold_ix,folds,stats,preds,OUT,WORKERS,RUN_FINAL)
print(report.get("final", "留出集未打开"))""")
        md(
            "## 8 · 逐行复盘\n\n更换下面的两个配置名。正差表示候选的负对数损失更大。查看最差样本后，把猜测带回整组验证。每折的六列文件可在站内的信贷误差分析页导入。"
        )
        code("""before,after="scores","full"
def per_row(prob):
    p=np.clip(prob,1e-12,1-1e-12)
    return np.where(dev.TARGET==1,-np.log(p),-np.log1p(-p))
checks=pd.DataFrame({"actual":dev.TARGET,"a":preds[before],"b":preds[after],
                     "coverage":segments(dev)["coverage"],"extra_loss":per_row(preds[after])-per_row(preds[before])})
print(checks.groupby("coverage").extra_loss.agg(["mean","count"]))
print(checks.nlargest(12,"extra_loss"))
output_pairs(dev,folds,preds,before,after,OUT)""")
md(
    "## 9 · 可选的多表扩展\n\n若有获准使用的 bureau.csv、train.py 和 history.py，取消下面代码的注释。复查 [第 2 名的多窗口聚合](https://github.com/KazukiOnodera/Home-Credit-Default-Risk)，先加全历史，再加入近 365 天。将该结果作为新的开发实验。"
)
code(
    '# from history import evaluate_history\n# history_scores = evaluate_history(SOURCE, Path("bureau.csv"), WORKERS)'
)
notebook = dict(
    cells=cells,
    nbformat=4,
    nbformat_minor=5,
    metadata=dict(
        kernelspec=dict(name="python3", display_name="Python 3", language="python")
    ),
)
(root / "home-credit.ipynb").write_text(
    json.dumps(notebook, ensure_ascii=False, indent=2) + "\n", encoding="utf8"
)
