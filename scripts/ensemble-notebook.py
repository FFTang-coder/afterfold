"""Generate the notebook and a deterministic, source-only offline bundle."""

import json
from pathlib import Path
import zipfile

root = Path(__file__).resolve().parents[1] / "public" / "home-credit"
setup, *parts = (root / "ensemble.py").read_text(encoding="utf8").split("# %% ")
cells = []


def add(text, kind="markdown"):
    cell = dict(
        cell_type=kind, id=f"models-{len(cells)}", metadata={}, source=text.strip()
    )
    if kind == "code":
        cell.update(execution_count=None, outputs=[])
    cells.append(cell)


def code(text):
    add(text, "code")


add("""# Home Credit · 从 186 列多表输入走到模型融合

复用多表实验的累计窗口 years123。固定分层五折、种子 417 和开发集。先试调参，再看折外预测能否互补。所有增量只衡量开发样本，未重新评估留出集。

在本机解压复现包，安装 `ensemble-requirements.txt`，让 `train.py`、`multitable.py` 与本文件同目录。准备有权使用的 [OpenML 主表](https://www.openml.org/search?id=45567&type=data) 和 [六张社区明细](https://www.kaggle.com/datasets/anggundwilestari/home-credit)。把逐行文件留在非公开目录。全程会训练 75 份基模型，请预留时间与空间。""")
code(setup)
code("""MAIN = Path("hcdr_main.pq")
TABLE_DIR = Path("tables")
OUT = Path("output/hc7/notebook")
WORKERS = 6
RUN_TRAINING = True""")
notes = [
    "从 42 列主表和 144 列历史字段开始。先看列数和折分布，避免在不一致的申请上比较分数。设定三种树容量和两个学习率，在看分数前锁定后续融合只使用标准 320 轮。",
    "同一条训练轨迹截取 80、160、320 轮。单独再跑标准学习率加大树、标准树学习率减半两组。验证折不参与类别字典拟合或早停。CatBoost 使用原始类别，缺失填为固定字符串。",
    "二层要预测外折 i，训练它的每条内层预测都要同时排除 i 和这一行所属的 j。每一对折可以共享同一份三折训练模型。十对足以产生五份内层 OOF。训练标志仅在复用同一批同顺序、同折号、同模型设置的本机缓存时可关闭。",
    "等权平均和折内选权回答不同的问题。前者完全固定，后者在单个外折以外从 66 个非负步长 0.1 的组合和三等分中按内层 AUC 选权。对比[亚军 RK 的方法](https://www.kaggle.com/competitions/home-credit-default-risk/discussion/64722)，这里没有实现改进 Powell 搜索。",
    "用三列 logit 概率训练带 L2 正则的逻辑回归，用三列原概率训练浅层 ExtraTrees。分别加回收入。参照[冠军复盘](https://www.kaggle.com/competitions/home-credit-default-risk/discussion/64821)的浅层树与最终平均思路。原队有九十多路输入和多级堆叠，本实验只做三路预测的对照。",
    "配对看每折 AUC 的差值、改善折数和全体折外预测的 Log Loss。AUC 越高越好，Log Loss 越低越好。只把 report.json 中的汇总用于网站。",
]
for i, part in enumerate(parts[:-1]):
    title, body = part.split("\n", 1)
    add("## " + title + "\n\n" + notes[i])
    code(body)
    if i == 0:
        code("""x,y,fold=prepare(MAIN,TABLE_DIR)
print(x.shape, "正例", int(y.sum()), "各折", np.bincount(fold))
print(pd.DataFrame({f:settings(f,"standard") for f in FAMILIES}))""")
    if i == 2:
        for family in ("lgb", "xgb", "cat"):
            code(f"""if RUN_TRAINING:
    train_family(x,y,fold,"{family}",OUT,WORKERS)""")
        code("""preds,params,P,inner=load_predictions(OUT,fold)
single=pd.DataFrame({k:dict(train=np.mean(params[k]["train"]),
    valid=np.mean([roc_auc_score(y[fold==i],p[fold==i]) for i in range(N)]))
    for k,p in preds.items()}).T
print(single.assign(gap=single.train-single.valid).round(6))
print("三列概率的相关系数", np.corrcoef(P.T).round(4))""")
    if i == 3:
        code("""print("候选数",len(blend_grid()))
for key in ["w_5_5","w_5_0","w_0_5","equal"]:
    p=P@blend_grid()[key]
    print(key, "折均 AUC", np.mean([roc_auc_score(y[fold==i],p[fold==i]) for i in range(N)]))""")
    if i == 4:
        code("""outer=0
tr,va=fit_rows(fold,(outer,))
assert np.isnan(inner[outer,va]).all()
print("第一折二层训练、外层打分",inner[outer,tr].shape,P[va].shape)""")
code("""report=summarize(x,y,fold,OUT)
scores=pd.DataFrame({k:r["folds"] for k,r in report["models"].items()}).T
print(pd.DataFrame(report["meta"])[["n","choice","weights","innerAuc"]].to_string(index=False))""")
add("""## 7 · 增加一个模型，值得吗？

先写下预期，再对比逐折结果。想一想两两融合换成三模型后，AUC 和 Log Loss 是否指向同一个答案。调整 pairs 可复核其它组合。网格中的最高值属于事后探索。""")
code("""pairs=[("lgb_160","lgb_320"),("lgb_320","xgb_320"),("xgb_320","w_5_5"),
       ("w_5_5","equal"),("equal","weighted"),("equal","logistic"),
       ("logistic","income"),("equal","trees"),("trees","trees_income"),("equal","mixed")]
for a,b in pairs:
    diff=scores.loc[b]-scores.loc[a]
    loss=lambda k: report["models"][k]["overall"]["loss"]
    print(a,"→",b,"Δ AUC",round(diff.mean(),6),"改善折",int((diff>0).sum()),
          "Δ Loss",round(loss(b)-loss(a),6))
print("结果目录",OUT)""")
(root / "ensemble.ipynb").write_text(
    json.dumps(
        dict(
            cells=cells,
            nbformat=4,
            nbformat_minor=5,
            metadata=dict(
                kernelspec=dict(
                    name="python3", display_name="Python 3", language="python"
                )
            ),
        ),
        ensure_ascii=False,
        indent=2,
    )
    + "\n",
    encoding="utf8",
)

with zipfile.ZipFile(root / "home-credit-models.zip", "w") as bundle:
    for name in (
        "ensemble.ipynb",
        "ensemble.py",
        "multitable.py",
        "train.py",
        "requirements.txt",
        "multitable-requirements.txt",
        "ensemble-requirements.txt",
    ):
        entry = zipfile.ZipInfo(name)
        entry.compress_type = zipfile.ZIP_DEFLATED
        entry.external_attr = 0o100644 << 16
        bundle.writestr(entry, (root / name).read_bytes())
