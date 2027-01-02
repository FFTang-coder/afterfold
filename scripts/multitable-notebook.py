"""Generate the offline multi-table lesson from the implementation used for the snapshot."""

from pathlib import Path
import json
import zipfile

root = Path(__file__).resolve().parents[1] / "public" / "home-credit"
source = (root / "multitable.py").read_text(encoding="utf8")
setup, *parts = source.split("# %% ")
cells = []


def cell(text, kind="markdown"):
    c = dict(cell_type=kind, id=f"multi-{len(cells)}", source=text.strip(), metadata={})
    if kind == "code":
        c.update(execution_count=None, outputs=[])
    cells.append(c)


def code(text):
    cell(text, "code")


cell("""# Home Credit · 六张历史表怎么变成一行特征

本机研习。请将 `train.py` 和本文件放在同一目录，并安装 `multitable-requirements.txt` 及其引用的 `requirements.txt`。公开的 [训练主表](https://www.openml.org/search?id=45567&type=data) 和 [社区关联表](https://www.kaggle.com/datasets/anggundwilestari/home-credit) 只在本机使用。目录兼容有无 HC_ 前缀的 CSV。使用已有授权数据，输出放在非公开目录。

固定种子 417、开发集与五折。训练对照为 v0.5 的 scores，22 个数值、7 个类别、1 个工作天数标记和 12 个主表衍生字段。全部实验都是开发集估计。""")
code(setup)
code("""MAIN = Path("hcdr_main.pq")
TABLE_DIR = Path("tables")
OUT = Path("output/hc6/notebook")
WORKERS = 4""")
notes = [
    "核对父表主键和时间。征信及更新须在申请日前。申请当月账单整月排除。还款需到期并且实际入账，两者都在申请日前。以当前申请编号、历史合同编号匹配内部分期与账单。留意有些明细缺少父申请。",
    "先算各合同的逾期率，再对合同取平均。若一笔只有一期且逾期，另一笔有四期且仅一期逾期，两种加权的结果相同吗？",
    "只把笔数和明细数的缺失值置零。比较各表在多个时窗的覆盖率，检查整表连接不会让样本变多。365 日和 12 个整月代表各自时间字段上的近一年。",
    "先观察主表、逐张加表和每次移除一张表。再把窗口作为附加信息。每个配置独立重训，不使用其他配置的验证标签。",
    "同包主表存在时，逐行核对申请键、标签、贷款金额、出生天数。训练前选好要检验的假设。五折差值用于判断方向，不代表五次完全独立的试验。",
]
for i, part in enumerate(parts[:-1]):
    title, body = part.split("\n", 1)
    cell("## " + title + "\n\n" + notes[i])
    code(body)
    if i == 1:
        code("""print(aggregate_sql("pay", horizon=90))
print("按还款期加权", 2 / 5, "按合同等权", (1 + 1 / 4) / 2)""")
    if i == 3:
        code("""print(len(experiments()), "套方案")
print(experiments()["drop_pay"], experiments()["pay90"])""")
code("""print("同包主表核验行数", verify_main(MAIN,TABLE_DIR))
dev,folds,holdout=load_main(MAIN)
print("开发集", len(dev), "隔离", holdout)
history,audit=build(dev,TABLE_DIR,WORKERS)
print(pd.DataFrame(audit).T.drop(columns="windows"))
print(pd.DataFrame({k:v["windows"] for k,v in audit.items()}).sum(axis=1).astype(int))""")
cell("""## 6 · 统一重训

这一步会计算 33 套配置 × 5 折，结果和每行的折外预测保存在 OUT 中。单独加入某组只测它在主表之上的增益。删除某组时保留其他五组以及它们需要的归属键。""")
code("""runs=score_all(dev,folds,history,OUT,WORKERS)
summary=export(dev,folds,holdout,audit,runs,OUT)
scores=pd.DataFrame({k:v["folds"] for k,v in runs.items()}).T
scores.columns=[f"fold{i}" for i in range(1,6)]
print(scores.assign(mean=scores.mean(axis=1)).round(6))""")
cell("""## 7 · 单独加入与移除重训

前一列比较“加这一组”与主表，后一列比较全历史与“删去这一组”。正值均表示保留它的方向更好。观察两列排序是否一致。""")
code("""def delta(a,b):
    d=scores.loc[b]-scores.loc[a]
    return [d.mean(),int((d>0).sum())]
table=pd.DataFrame([delta("scores","only_"+t)+delta("drop_"+t,"all") for t in TABLES],
                   index=TABLES,columns=["单加增益","改善折","删除损失","保留改善折"])
print(table.round(6))""")
cell("""## 8 · 检查最近几笔和多个时间窗

[冠军 Ryan](https://www.kaggle.com/competitions/home-credit-default-risk/discussion/64821)的短窗按应还日截取，还可以比较最近 3 / 5 次历史申请。[亚军 Onodera](https://github.com/KazukiOnodera/Home-Credit-Default-Risk)按距申请日第 1 / 2 / 3 年分别汇总。这里把相邻年度改为左闭右开，避免边界重复。作为对照，还测试嵌套累计的近一、两、三年。这里固定六张表全历史作为共同起点。""")
code("""for key in ("pay60","pay90","pay180","pay365","last3","last5","year1","year2","year3","years12","years123","band2","band3","bands12","bands123"):
    print(key,delta("all",key))
print("同为 186 列，三段替换三层累计",delta("years123","bands123"))
print("已有一年后增加两年",delta("year1","years12"))
print("已有一、两年后增加三年",delta("years12","years123"))""")
cell("""## 9 · 分组诊断与关联方式

用固定的全历史覆盖组比较两个配置，观察低覆盖群体是否也受影响。direct 仅改内部分期、POS、信用卡的关联条件，补回能明确归属到当前申请但无历史申请行的明细。""")
code("""before,after,table_name="all","direct","card"
for i,label in enumerate(["有历史","无历史"]):
    print(label, pd.DataFrame({key:runs[key]["slices"][table_name][i] for key in [before,after]}).T)
a,b=(np.load(OUT/(key+".npy")) for key in (before,after))
print("预测平均绝对变动", np.abs(a-b).mean())""")
(root / "multitable.ipynb").write_text(
    json.dumps(
        dict(
            cells=cells,
            nbformat=4,
            nbformat_minor=5,
            metadata={
                "kernelspec": {
                    "name": "python3",
                    "display_name": "Python 3",
                    "language": "python",
                }
            },
        ),
        ensure_ascii=False,
        indent=2,
    )
    + "\n",
    encoding="utf8",
)

# Package exactly the reproducible sources. Never walk the user's data directory.
with zipfile.ZipFile(root / "home-credit-multitable.zip", "w") as archive:
    for name in (
        "multitable.ipynb",
        "multitable.py",
        "train.py",
        "requirements.txt",
        "multitable-requirements.txt",
    ):
        entry = zipfile.ZipInfo(name)
        entry.compress_type = zipfile.ZIP_DEFLATED
        entry.external_attr = 0o100644 << 16
        archive.writestr(entry, (root / name).read_bytes())
