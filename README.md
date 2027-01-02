# AfterFold

中文 Kaggle 表格机器学习研读库。当前快照含 729 场比赛和 4,874 条原始链接。10 场精选比赛收录 30 份中文笔记，其中 4 场有建模拆解、固定版本的源码定位和对照实验。Home Credit 真题从单表基线、六表聚合走到调参与融合，两个模拟练习仍可独立使用。

[GitHub Pages 上线与每周同步手册](docs/github-pages.md) · [产品设计](docs/product.md) · [技术方案](docs/architecture.md)

## 启动

开发环境使用 Node.js 24 和 npm。项目自带数据和插画，浏览无需 Python、模型密钥或外网。访问作者原文需要网络。

```sh
npm ci
npm run dev
```

默认开发地址为 [localhost:3000](http://localhost:3000)。生产预览执行以下命令后访问 [127.0.0.1:3417](http://127.0.0.1:3417)。

```sh
npm run build
npm start
```

比赛收藏、配色和学习记录保存在浏览器本地。不同站点或端口的记录相互独立。「我的学习」支持导出 Markdown，使用 JSON 备份或迁移技术收藏、学习进度和实验清单。导入会保留本机已有的同一项实验。比赛书签与配色单独保存。

## v0.7 · Home Credit 模型调参与融合

从[三模型对比](http://127.0.0.1:3417/?work=home-credit-models)开始。固定多表课的 186 列和 246,008 笔开发申请，比较 LightGBM、XGBoost、CatBoost 的 15 组设置。XGBoost 320 轮的折均 AUC 为 0.783913。三模型等权为 0.784341，折内选权为 0.784634，逻辑回归堆叠为 0.784636。

- 在[模型调参](http://127.0.0.1:3417/?work=home-credit-models&step=tuning&config=xgb_capacity)里看一次过拟合，训练分明显提高，验证分五折全降。
- 在[Blending](http://127.0.0.1:3417/?work=home-credit-models&step=blend&config=weighted)拖动权重，比较固定配比与折内选权。用[Stacking](http://127.0.0.1:3417/?work=home-credit-models&step=stack)的折号图检查二层输入，或展开「动手算一笔」。
- 在[TOP 复盘](http://127.0.0.1:3417/?work=home-credit-models&step=top)区分原队做法与本站实验，任意选择两组对照，保存到「我的学习」或导出 88 组结果。

详见[实测结果、验证边界和复现手册](docs/home-credit-models.md)。所有数字仅用于开发集探索。静态站与每周同步只使用汇总，不训练模型。

## v0.6 · Home Credit 多表特征工程

打开[六表关联地图](http://127.0.0.1:3417/?work=home-credit-multi)，查看每张表怎样回到一笔申请。从 42 列主表、六表全历史走到累计与分段窗口。总计 33 套 LightGBM 配置，固定 246,008 笔开发申请和五折，未再次使用单表课的留出样本。

- [分层聚合](http://127.0.0.1:3417/?work=home-credit-multi&step=aggregate&config=stage4)中可以手算分笔还款，查看真实聚合 SQL。
- [同为 186 列的时间窗对照](http://127.0.0.1:3417/?work=home-credit-multi&step=windows&config=bands123&against=years123&block=pay)展示累计近三年和按年分段的区别。拖动记录检查边界日。
- [消融实验](http://127.0.0.1:3417/?work=home-credit-multi&step=ablation&block=monthly)可比较单表增量和移除重训的损失、检查不同覆盖组的误差、导出结果并保存实验。

参阅[多表研习和复现手册](docs/home-credit-multi.md)。原始文件只在本机使用，网站和每周同步不下载历史明细。

## v0.5 · Home Credit 真实主表

从[基线](http://127.0.0.1:3417/?work=home-credit)开始，按特征工程、模型调参、消融实验、误差分析、TOP 方案逐节阅读。实验总表能切换 14 套配置，逐折对比任意一对结果。可把当前对照保存到「我的学习」，或导出汇总 CSV。详见[真题研习与复现手册](docs/home-credit.md)。

数据来自 [OpenML #45567](https://www.openml.org/search?id=45567&type=data)，包含 307,511 笔真实训练申请。本站从开发集分层五折中选出的融合模型，独立留出 AUC 为 0.76151，基线为 0.75219。未使用原赛测试集或提交预测。仅与同一留出集的方案比较，和多表课程的开发集 AUC 分开阅读。

## v0.4 表格实战

从两种合成任务入手。每种任务提供 8 种特征组合 × 16 组 LightGBM 参数，固定样本和折号。网页按需读取预训练的折外预测（OOF），直接重算分数。以下均为开发集教学结果，不能当作原赛榜单成绩。正收益表示损失下降。

| 练习 | 验证与评分 | 基础字段 → 三组特征 |
| --- | --- | --- |
| [信贷违约](http://127.0.0.1:3417/?work=credit) | 1,500 笔申请，分层五折，Log Loss | 0.56210 → 0.54315 |
| [门店销量](http://127.0.0.1:3417/?work=retail&step=errors) | 32 家门店，连续五周向前验证，MAE | 16.081 → 14.357 |

**第一轮练习可以从一个反例开始。**

1. 在门店销量的「误差分析」点小店。整体五折都有改善，小店的 280 条预测 MAE 却从 10.448 升到 10.607。先看两边的平均偏差，再按退步幅度检查错例。
2. 在小店的组内消融中选「同星期滞后」。固定滚动和促销组，只加入滞后组，小店五周都退步。到「消融实验」检查单独加入该组和在完整模型里保留该组的差异。注意促销交互仍会使用历史均值。
3. 打开[信贷调参练习](http://127.0.0.1:3417/?work=credit&step=tuning&against=7&config=71)，在固定特征下比较 40 和 140 轮。点选某项参数下的收益，可以只对照这一项。观察训练与验证的差距以及逐折方向。网格最低点经过多次挑选，预留的独立检验集应在冻结方案后使用。
4. 保存到实验清单，写下下一步假设。在「我的学习」可以恢复这对配置。下载 Python 或 Notebook 可重训当前两套方案，并查看每一行的预测。

**用自己的预测复盘。** 选择匹配的二分类或回归场景，在「误差分析」下载示例 OOF 或导入 UTF-8 CSV。每行对应两套模型在同一条验证样本上的预测。必需列为 `id,y_true,baseline,candidate`，可选 `group,fold`。ID 唯一，分类用 0/1 标签和正例概率。文件上限 5 MB、50,000 行。文件仅在当前页面内存中分析，离开后需重新选择。个人文件没有 128 套配套预测，分组消融仅对教学数据开放。

**本地复现。** 常规浏览、构建、部署和每周同步使用已提交的预测文件。需要重训时，建议在 Python 3.13 虚拟环境中执行以下命令。

```sh
python3 -m pip install -r public/practice/requirements.txt
python3 public/practice/tabular.py   # 默认训练信贷的基础模型与完整模型
npm run practice                     # 重新生成两个场景的全部预测文件
npm test
```

下载的脚本提供 `variant(CANDIDATE, groups=[2, 3], num_iterations=140)` 等单因素配置方法。`EVALUATE_HOLDOUT` 默认为 `False`。最终检验只用于锁定后的候选。若在 macOS 遇到 LightGBM 缺少 `libomp.dylib`，请先安装匹配的 OpenMP 运行库。

## 试读与练习

- 用 Cmd / Ctrl + K 搜索“销量 LightGBM”，点击 M5 下 btrotta 的方案，查看按预测步长回移特征的做法。也可点击对比表的列标题，直接定位作者笔记。
- 搜索“分组验证”或“GroupKFold”，读 Optiver 的交易日切分。组合检索“LSTM GroupKFold”会得到零条方案，因为这两项技术来自不同作者。方法筛选只覆盖已研读的笔记。
- 在「技术百科」打开“目标编码”，进入实验室，把类别数设为 120、平滑设为 0，比较含自身的训练误差、五折折外误差和独立检验误差。再读 Home Credit 和 Porto Seguro 的相关源码。
- 在 Porto Seguro 的「对照实验」打开“验证排名融合的两路输入”，下载 Notebook。按注释故意重复使用一列，观察断言。将练习加入实验清单，在「我的学习」记录结果。
- 在「全部比赛」打开「只看表格赛」，可按年份、任务、是否有方案组合过滤。搜索“房价”试读仅含索引的比赛。
- 打开「我的学习」按 10 个主题选择 33 个技术词条，阅读、答题并标记完成。比赛书签可从「收藏比赛」进入。

## 运行示例

实验室有 3 个浏览器互动演示和 16 个可独立执行的 Python 示例。演示与脚本使用各自的合成数据，关注实验设计和检查方法。下载的 Notebook 与页面展示共用同一份 Python 源文件。建议在虚拟环境中安装练习依赖。

```sh
python3 -m pip install numpy pandas "scikit-learn>=1.4"
python3 public/examples/blend.py
npm run examples
```

## 更新数据

同步与导入器测试需要 Python 3 和 PyYAML。建议在项目虚拟环境中安装。每周同步与部署流程无需安装建模示例的依赖。

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
npm run sync
npm test
npm run build
```

也支持本地 YAML 文件。运行 `npm run sync -- --file /path/to/competitions.yml`。同步不会更新已构建的 out 目录，需要重新构建。上游不可用时沿用已有快照。

- `data/index.json` 是生成的元数据，不要手工编辑。
- `data/notes.json` 按比赛 slug 管理精选内容和顺序，按仓库路径引用 `data/solutions.json` 里的方案。验证方式缺乏依据时留空。深读案例和实验保存在 `data/cases.json`。
- `data/techniques.json` 管理中英文别名、方法和自测。`data/paths.json` 管理学习路线。`data/examples.json` 引用 `public/examples/` 中的脚本。
- `data/practice.json` 维护实战解读。`scripts/build-practice.py` 使用 `public/practice/tabular.py` 生成 `credit.json` 和 `retail.json`，与比赛索引独立更新。
- `data/aliases.json` 补充精选之外的中文表格赛别名。当前表格赛过滤覆盖精选、别名及已识别的 Playground 系列，尚未穷尽所有比赛。任务推断仅供筛选。
- `node scripts/art.mjs` 重新生成本地原创封面。无需在普通构建前运行。
- `npm run check` 校验内容和 TypeScript。`npm test` 还覆盖检索、互动实验、学习记录和数据导入器。`node scripts/check-export.mjs` 核对导出资源路径和 Python 文件。构建与检查导出时请使用相同的 `NEXT_PUBLIC_BASE_PATH`。

比赛索引改编自 [Farid Rashidi 的 Kaggle Solutions](https://github.com/faridrashidi/kaggle-solutions)，随附 [MIT 许可](data/LICENSE.md)。方案笔记基于各条所链接的公开资料，未复现模型成绩。原作者的代码、文章和 Kaggle 比赛数据遵循各自条款。
