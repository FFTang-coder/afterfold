# Home Credit · 一笔申请怎样用好六张历史表

从[关联地图](http://127.0.0.1:3417/?work=home-credit-multi)开始。网页可以离线阅读所有实验，复现时才需要准备原始数据。站点启动命令见 [README](../README.md)。

完成本节后可继续[用同一套 186 列比较三种模型、Blending 与 Stacking](home-credit-models.md)。

## 先给自己三个问题

1. **只能接一张表，选哪张？** 在[消融实验](http://127.0.0.1:3417/?work=home-credit-multi&step=ablation&block=pos&against=scores&config=only_pos)选 POS 贷款，看它单独加到主表的增量。再切换到分期还款，比较从完整六表中删除时的损失。这两列回答不同的决策问题。
2. **三年历史如何切？** 打开[等列数对照](http://127.0.0.1:3417/?work=home-credit-multi&step=windows&block=pay&against=years123&config=bands123)。让一条记录从申请前 365 天移动到 366 天。在分年汇总中它从第 1 年移到第 2 年，在累计汇总中它从三个窗口变为两个窗口。两套配置都保留全历史，每个时间窗口新增 36 列。
3. **明细能找到当前申请，找不到历史申请，还能用吗？** 查看[关联方式对照](http://127.0.0.1:3417/?work=home-credit-multi&step=aggregate&config=direct)。先读覆盖率，再读五折差值，最后展开「逐折明细和覆盖人群的误差」。两组使用相同的分组边界，避免补回记录后把不同人混在一起比较。

## 01　先验证数据

主表沿用 [v0.5 课程](home-credit.md) 的 [OpenML #45567](https://www.openml.org/search?id=45567&type=data)。历史表来自 Kaggle 社区的 [anggundwilestari/home-credit](https://www.kaggle.com/datasets/anggundwilestari/home-credit)，发布者注明来源为 [2018 年 Home Credit Default Risk](https://www.kaggle.com/competitions/home-credit-default-risk/data)。该社区版本许可栏为 Other。公开可访问不代表拥有再分发许可，请确认自己的使用范围和[比赛规则](https://www.kaggle.com/competitions/home-credit-default-risk/rules)。站点只分发代码和汇总统计。

本次社区压缩包共 735,679,967 字节，SHA-256 为 `1e4f31d742fa87bafdc3710980de7596dc5bef64461fdc8775593ca0b7527a28`。没有执行其中的任何 Notebook。按编号排序后，对齐两份主表全部 307,511 行的 `SK_ID_CURR`、`TARGET`、`AMT_CREDIT` 和 `DAYS_BIRTH`，四列差异为零。模型始终使用 OpenML 主表。

| 表 | 一行代表 | 原表记录 | 可归到开发集 | 父记录可用 | 通过日期检查 | 覆盖申请 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| bureau | 外部授信 | 1,716,428 | 1,172,871 | 1,172,871 | 1,172,472 | 210,791 |
| previous_application | 历史申请 | 1,670,214 | 1,133,209 | 1,133,209 | 1,133,209 | 232,875 |
| bureau_balance | 征信月报 | 27,299,925 | 11,796,319 | 11,794,321 | 11,517,170 | 73,821 |
| installments_payments | 分笔还款 | 13,605,401 | 9,287,429 | 8,471,707 | 8,469,910 | 231,535 |
| POS_CASH_balance | 贷款月报 | 10,001,358 | 6,849,800 | 6,614,639 | 6,614,639 | 229,576 |
| credit_card_balance | 信用卡月报 | 3,840,312 | 2,583,658 | 1,885,317 | 1,885,317 | 62,411 |

原表合计 58,133,638 条明细，包含开发集以外的申请。表中各列依次缩小统计范围。覆盖申请数指至少有一条有效记录的不同当前申请数量。六表覆盖彼此重叠，不能相加。

**验证边界**　沿用 `train.py` 的分层切分，先按申请键排序，种子 417。246,008 笔开发申请含 19,860 个正例。五个验证折分别为 49,202、49,202、49,202、49,201、49,201 行。其余 61,503 行已在单表课用于独立检验，本次不再评估。这里只有相对时间和申请编号，不能用随机分层五折推断未来月份或新客户表现。

## 02　从明细到合同，再到当前申请

**先定粒度。** 外部征信和历史申请按 `SK_ID_CURR` 汇总。征信月报需要先经 `SK_ID_BUREAU` 找到申请归属。其他三张明细表按 `SK_ID_CURR + SK_ID_PREV` 与历史申请核对。若历史申请编号在表间对应不同的当前申请，脚本会中止。

**再定时间。** 授信日、更新日和历史申请决定日都须早于申请日。账单只取 `MONTHS_BALANCE < 0`。分期同时需要应还日和入账日早于申请日。只用当时能观察到的付款，不将没有入账日解释成按时还款。公开表没有完整的数据到达日志，这些检查仍不能证明每个历史字段都能在实际业务时点取得。

**以分期为例。** 将相同申请、历史合同、分期版本、期号和应还日的多笔付款合成一期。取末次可见入账日减去应还日，正值标记为逾期。8,469,910 笔明细得到 8,036,557 期，再聚成 657,662 份合同，最后回到 231,535 笔有历史的申请。这个口径衡量观察到的付款时间，不判断是否足额结清。

| 合同 | 已观察期数 | 逾期期数 | 合同逾期率 |
| --- | ---: | ---: | ---: |
| A | 1 | 1 | 100% |
| B | 4 | 1 | 25% |

这个手算例子按期加权为 2 / 5 = 40%，按合同等权为 (100% + 25%) / 2 = 62.5%。本站采用后者。到[分层聚合](http://127.0.0.1:3417/?work=home-credit-multi&step=aggregate&config=stage4)改变 B 的期数，再展开真实 SQL 对照。回填主表时只将计数类空值置零，其余未知值保留缺失。无历史的申请不会被删除。

## 03　把 TOP 方法变成可检验的假设

**冠军 Home Aloan**　在[冠军复盘](https://www.kaggle.com/competitions/home-credit-default-risk/discussion/64821)中，Ryan 描述了按日期和按最近几笔取子集的思路。本站只测试其中两类，分别给全历史增加一组分期的 60、90、180 或 365 天统计，以及最近 3 或 5 笔历史申请统计。每个配置只多 6 列。前者按应还日筛，后者按决定日倒排，同一天按历史编号固定次序。历史编号本身不作为时间或特征。

**亚军 ikiri_DS**　对照[亚军复盘](https://www.kaggle.com/competitions/home-credit-default-risk/discussion/64722)和 Onodera 的[第 1 年](https://github.com/KazukiOnodera/Home-Credit-Default-Risk/blob/41eb0c0679dbf6cc156f8d3e699b40be731d6e9a/py/302_aggregate-1y.py#L26-L44)、[第 2 年](https://github.com/KazukiOnodera/Home-Credit-Default-Risk/blob/41eb0c0679dbf6cc156f8d3e699b40be731d6e9a/py/303_aggregate-2y.py#L26-L44)与[第 3 年](https://github.com/KazukiOnodera/Home-Credit-Default-Risk/blob/41eb0c0679dbf6cc156f8d3e699b40be731d6e9a/py/304_aggregate-3y.py#L26-L44)分期脚本。作者通过年度上下界筛选，原脚本用 between。本站用左闭右开的负偏移区间，避免年度边界重复和使用当天记录。下表换成正数表示距申请日的时长。

| 切法 | 第一个窗口 | 第二个窗口 | 第三个窗口 |
| --- | --- | --- | --- |
| 分年 · 按天 | 1–365 | 366–730 | 731–1,095 |
| 累计 · 按天 | 1–365 | 1–730 | 1–1,095 |
| 分年 · 按月 | 1–12 | 13–24 | 25–36 |
| 累计 · 按月 | 1–12 | 1–24 | 1–36 |

授信用 `DAYS_CREDIT`，申请用 `DAYS_DECISION`，分期用 `DAYS_INSTALMENT`，三张月报用 `MONTHS_BALANCE`。对比累计和分年时，必须让窗口数量、列数、模型参数和折号都相同。训练脚本没有复刻原队全部字段、融合或私榜成绩。

## 04　实验判读

固定 v0.5 的 `scores`，包括三项外部评分、金额比率与评分组合。所有模型使用 15 叶、叶内至少 100 行、学习率 0.06、160 轮的 LightGBM。首要指标是各验证折的 ROC AUC 算术平均。全体折外预测的 Log Loss 衡量概率误差。折间训练行有重合，改善折数只描述方向。

| 对照方案 | 列数 | 五折平均 AUC ↑ | 折外 Log Loss ↓ |
| --- | ---: | ---: | ---: |
| 主表评分组合 | 42 | 0.760832 | 0.245522 |
| 加六表全历史 | 78 | 0.775657 | 0.240972 |
| 全历史＋分期近 365 天 | 84 | 0.776921 | 0.240619 |
| 全历史＋六表近 1 年 | 114 | 0.778607 | 0.240110 |
| 全历史＋累计近 1、2 年 | 150 | 0.779776 | 0.239728 |
| 全历史＋第 1、2、3 年分段 | 186 | 0.779438 | 0.239850 |
| 全历史＋累计近 1、2、3 年 | 186 | 0.780012 | 0.239669 |

同为 186 列，累计比按年分段平均高 0.000574，五折有四折改善。对比已有的一、两年累计窗口，第三层累计再带来 0.000236。可以据此讨论额外 36 列的计算代价。全部 33 套配置都用同一组开发折，最高分经过多次比较，不能当作独立检验或 Kaggle 榜单成绩。

| 来源 | 单加收益 | 移除损失 | 六表优于移除后的折数 |
| --- | ---: | ---: | ---: |
| 外部征信 | +0.002457 | +0.001317 | 5/5 |
| 历史申请 | +0.004334 | +0.001156 | 5/5 |
| 征信月报 | +0.000460 | −0.000029 | 3/5 |
| 分期还款 | +0.004418 | +0.002590 | 5/5 |
| POS 贷款 | +0.006514 | +0.001504 | 5/5 |
| 信用卡 | +0.003573 | +0.001616 | 5/5 |

代码里的 `only_*` 只给主表增加某一组。`drop_*` 只从 78 列配置删除该组六列，保留关联和时间检查。单加收益用单加模型减主表，移除损失用全历史减移除模型，正值均表示保留更好。逐表加入的结果依赖顺序，不能当作每张表的独立价值。

**三个容易误读的结果**

- POS 适合优先试接，分期在其余五组已存在时增量最大。征信月报单加时五折均改善，完整组合中移除后折均变化接近零。这里只检验了六个汇总字段，不能据此推断整张月报没有价值。
- 最近 3 笔、5 笔的折均变化分别为 +0.000044 和 +0.000009，均只有两折改善。后续可以在相同记录上单测最近一次拒绝和首末申请金额差，看均值是否掩盖了变化。
- 允许保留缺少父申请但明细归属明确的记录后，信用卡覆盖由 62,411 增至 69,582 笔。三张内部明细一起调整后折均 AUC 下降 0.000134，仅一折改善。无法把整组变化单独归给信用卡，下一轮应分别放宽三张表的连接条件。

## 05　本机复现

仅浏览网页无需模型依赖。可使用网页的「下载复现包」或[本地压缩包](../public/home-credit/home-credit-multitable.zip)。里面包含两个 Python 文件、空输出的 Notebook 和两份依赖清单，不含原表。请用自己的可用数据在本机操作。

1. 将 OpenML 版本保存为 `hcdr_main.pq`。把六张关联 CSV 放进 `tables/`，支持表格所列文件名和社区版本的 `HC_` 前缀。如果同目录有 `application_train.csv` 或 `HC_application_train.csv`，训练前会核对四个主表字段。
2. 解压后在该目录使用 Python 3.13，运行下列命令，或用同一环境依次执行 [Notebook](../public/home-credit/multitable.ipynb)。

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r multitable-requirements.txt
python3 -B multitable.py --main hcdr_main.pq --input tables --output output/hc6/run
```

已有项目和本地文件时，在仓库根目录使用已装依赖的环境即可。

```sh
npm run multi -- --main output/home-credit/input/hcdr_main.pq \
  --input output/hc6/input --output output/hc6/replay
```

脚本使用 DuckDB 单线程固定聚合顺序，合同平均入账日差取小数点后 9 位，避免正负日差抵消时的极小残值影响树分箱。`--workers` 只控制模型训练线程，默认 4。输出的 `scores.csv` 和 `report.json` 包含全部汇总。`local-folds.parquet` 和各配置的 `.npy` 是本地逐行文件，不得放进公开目录。

维护时在修改 [multitable.py](../public/home-credit/multitable.py) 后运行 `npm run multi:notebook` 更新 Notebook 和压缩包。运行 `npm run multi:test` 验证父键、边界、分笔付款和无历史样本。核验实验后仅将汇总报告同步到 [站点快照](../data/home-credit-multi.json)，更新本页结论。再执行 `npm test`、`npm run build` 和 `node scripts/check-export.mjs`。
