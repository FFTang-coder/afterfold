# Home Credit 实战与复现手册

本页对应 v0.5 的单表课程。已经熟悉基线和评分组合后，继续阅读 [v0.6 多表特征工程](home-credit-multi.md)。

打开[基线](http://127.0.0.1:3417/?work=home-credit)可以直接查看实验。静态网页已包含结果，只有自己重训或更换特征时才需要 Python。站点启动方式见 [README](../README.md)。

## 先做一道判断题

有一个特征，在 LightGBM 的训练分裂增益中占 **36.66%**，排在第一。把它加入模型，验证集会更好吗？

1. 打开[特征工程](http://127.0.0.1:3417/?work=home-credit&step=features)。先看加入金额比率的效果，再看评分组合。三项外部评分原值从基线开始就已存在，因此第二步测到的是组合带来的增量。
2. 在[消融实验](http://127.0.0.1:3417/?work=home-credit&step=ablation)对比 `scores → full`。只多一列 500 近邻的正例率，五折有四折退步，平均 AUC 下降 0.00083。把轮数固定到 320，再对比 [clean → rounds](http://127.0.0.1:3417/?work=home-credit&step=ablation&against=clean&config=rounds)，方向依旧为负。重要性衡量模型训练时用了多少这个信号，消融衡量重新训练后它给验证集带来的增量。
3. 在[误差分析](http://127.0.0.1:3417/?work=home-credit&step=errors)检查退步集中在哪里。只有两项外部评分的 128,779 笔申请，AUC 从 0.75992 降到 0.75888，Log Loss 从 0.24761 上升到 0.24783。三项都齐全的组也退步了。仅用评分缺失解释退步，就会漏掉这组样本。
4. 保存这对实验，在「我的学习」记下下一步假设。例如固定邻居数量，在每个外层训练折内分别按评分缺失模式建库，样本量不足时回退到原方案。提前写下要检查的分组、整体指标和保留条件，别看过留出集再换规则。

## 数据与验证边界

本次使用 [OpenML #45567 · hcdr_main v1](https://www.openml.org/search?id=45567&type=data) 提供的 [Home Credit Default Risk](https://www.kaggle.com/competitions/home-credit-default-risk/data) 训练主表。数据页提示这个研究版本仅含主表。这里专门研究单表条件下哪些技巧有效，未使用原赛测试集或六张历史表。所有分数均为 AfterFold 本机实验值。

- 307,511 行、122 列，申请编号 `SK_ID_CURR` 唯一。24,825 笔 `TARGET=1`，占 8.07%。申请编号和标签均不作输入。
- 按申请编号排序，用随机种子 417 分层留出 61,503 行。只在其余 246,008 行上做分层五折，所有配置共用相同的训练和验证行。验证集每行恰好得到一个折外预测（OOF）。
- 用五个验证 AUC 的算术平均选方案，逐折做差。整列 OOF 拼起来算的 AUC 还包含跨折排序，数值可能稍有不同。分组指标使用 OOF。每个模型分别在每折内按风险从高到低等分为十组，相同分位中的申请人可能不同。
- 30 列基线含 22 个数值字段、7 个按训练折建字典的类别字段和 1 个工作天数异常标记。55,374 个 `DAYS_EMPLOYED=365243` 被置为缺失，同时保留标记。比率分母非正时也置为缺失。

## 14 套方案怎么读

表中每行的变化都相对指定对照计算。改善折数只描述方向，五折训练样本互相重叠，不能据此推断显著性。完整参数和每折结果可在页面展开「查看全部 14 套实验」导出。

| 配置 | 相对对照的改动 | 对照 | 折均 AUC | Δ AUC | 改善折数 |
| --- | --- | --- | ---: | ---: | ---: |
| base | LightGBM，15 叶，叶最少 100 行，学习率 0.06，160 轮 | — | 0.75365 | — | — |
| ratio | 增加 5 个比率和贷款与商品金额差 | base | 0.76065 | +0.006994 | 5 |
| scores | 增加评分数、均值、最小、最大、标准差和乘积 | ratio | 0.76083 | +0.000186 | 3 |
| full | 加入 500 近邻正例率 | scores | 0.76000 | −0.000828 | 1 |
| leaves | 叶子数上限改为 31 | full | 0.76115 | +0.001143 | 5 |
| leaf_min | 每叶最少 400 行 | full | 0.76018 | +0.000176 | 3 |
| rounds | 增至 320 轮 | full | 0.76170 | +0.001699 | 5 |
| rate | 学习率改为 0.03，保持 320 轮 | rounds | 0.76035 | −0.001350 | 1 |
| no_ratio | 删除金额组 6 个直接输入列 | full | 0.75363 | −0.006375 | 0 |
| no_scores | 删除评分组合 6 列，保留评分原值 | full | 0.75852 | −0.001483 | 0 |
| clean | 无近邻，增至 320 轮 | scores | 0.76233 | +0.001495 | 5 |
| xgb_base | 同 30 列，切换为 XGBoost 的整套配置 | base | 0.75660 | +0.002951 | 5 |
| xgb | 增加金额和评分组合共 12 列 | xgb_base | 0.76434 | +0.007735 | 5 |
| blend | 与 clean 的正例概率等权平均 | xgb | 0.76438 | +0.000042 | 3 |

[调参](http://127.0.0.1:3417/?work=home-credit&step=tuning)时先对比 `full → rounds`，再对比 `rounds → rate`，拆开训练轮数和学习率的影响。另一个容易误读的地方是 `no_ratio`，近邻仍使用贷款年金比作为坐标。该实验只衡量删除六列直接输入的效果。

融合比 XGBoost 单模的均值仅高约 0.00004，无法由此断言融合稳定胜出。按预设的折均 AUC 规则选中融合后，仅对基线和融合做了一次独立检验。61,503 笔申请含 4,965 个正例。

| 留出集指标 | 基线 | 等权融合 |
| --- | ---: | ---: |
| ROC AUC ↑ | 0.75219 | 0.76151 |
| Log Loss ↓ | 0.24757 | 0.24497 |
| Brier ↓ | 0.06803 | 0.06755 |

## 从公开 TOP 方案学什么

- [冠军复盘](https://www.kaggle.com/competitions/home-credit-default-risk/discussion/64821)中的近邻思路使用三项外部评分与贷款年金比，取 500 个近邻的标签均值。本站实现把外层训练行随机三分，每份只向其余两份查邻居。外层验证行只能查询外层训练行。填补中位数和缩放尺度均从当次邻居库计算。这是本站采用的防泄漏做法。原队的多表特征和多层融合不在本次实测范围。
- [亚军复盘](https://www.kaggle.com/competitions/home-credit-default-risk/discussion/64722)和[作者源码](https://github.com/KazukiOnodera/Home-Credit-Default-Risk/tree/41eb0c0679dbf6cc156f8d3e699b40be731d6e9a)可用来学习按时间窗口汇总历史记录。在 v0.6 中，使用[社区公开数据集](https://www.kaggle.com/datasets/anggundwilestari/home-credit)的征信表重跑了原有的五列扩展。相同五折中，主表评分组合 0.76083，加入全历史五列后 0.76352，再加最近 365 天五列后 0.76501。多表课每组改为六列，单独报告。

## 在本机重训

以下命令从项目根目录执行。建议用 Python 3.13。先在 [OpenML 数据页](https://www.openml.org/search?id=45567&type=data)确认用途和范围。已有主表时直接使用本地文件，也支持有权使用的 `application_train.csv`。

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r public/home-credit/requirements.txt
mkdir -p output/home-credit/input
curl --fail --location --no-clobber https://data.openml.org/datasets/0004/45567/dataset_45567.pq \
  --output output/home-credit/input/hcdr_main.pq
shasum -a 256 output/home-credit/input/hcdr_main.pq
```

本次 Parquet 文件的 SHA-256 为 `03994e1224642598aab37b8134576aa9fb1e69db420ddb71a2c8ad60b236f245`。如文件版本不同，先核对主键、样本量、正例数和缺失情况。

**逐节练习**可打开 [Notebook](../public/home-credit/home-credit.ipynb)，把第一节的 `SOURCE` 指向主表，`OUT` 指向本地实验目录。按顺序运行到第八节，保留 `RUN_FINAL = False`。第八节默认用 `scores` 和 `full` 找出损失增加最大的样本，改动 `before, after` 后可重新生成逐折对照文件。

**批量复现**可直接运行[训练脚本](../public/home-credit/train.py)。默认使用 4 个线程，按需设置 `--workers`。

```sh
python3 public/home-credit/train.py --input output/home-credit/input/hcdr_main.pq \
  --output output/home-credit/replay
```

- `report.json` 保存汇总、折分数和所选方案。只有锁定实验方案后才加 `--final` 生成留出集结果。网页快照已经展示过本轮留出结果，后续根据它作出的改动需要新的独立验证。
- `oof.npz` 保存折号和各方案的概率。`comparison-1.csv` 至 `comparison-5.csv` 保存同一批验证行的两套预测。命令行默认对比基线和所选方案，Notebook 第八节会按指定方案重写这五个文件。
- 在[信贷违约 · 误差分析](http://127.0.0.1:3417/?work=credit&step=errors)导入其中一折即可逐行复盘。单文件限制为 5 MB 和 50,000 行。文件仅在浏览器本地处理。原表、预测和已运行的 Notebook 都留在 Git 忽略的 `output/` 目录。

**可选征信实验**需要按[比赛规则](https://www.kaggle.com/competitions/home-credit-default-risk/rules)取得 `bureau.csv`。脚本只取授信日和更新日均早于申请日的记录，最近一年的窗口以授信日为准。未覆盖的申请保留，记录数填 0，余额等统计保留缺失。

```sh
python3 -B public/home-credit/history.py --input output/home-credit/input/hcdr_main.pq \
  --bureau output/home-credit/input/bureau.csv
```

## 更新或检查课程

训练逻辑以 [train.py](../public/home-credit/train.py) 为准。修改后用 `npm run home-credit:notebook` 同步生成公开的空输出 Notebook。复核新实验后只更新 [汇总快照](../data/home-credit.json)，同时更新网页解读和本页数字。周同步不会运行模型或改写实测值。

- `npm test` 检查方案、指标、数据范围和网页逻辑。另用安装了训练依赖的环境运行 `npm run home-credit:test`，检查训练折和查询行互斥、标签隔离、征信窗口和主键约束。
- `npm run build` 后执行 `node scripts/check-export.mjs`。公开的课程下载目录仅包含经检查的训练脚本、无输出 Notebook 和依赖清单。
