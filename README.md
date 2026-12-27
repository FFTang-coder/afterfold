# AfterFold

中文 Kaggle 表格机器学习研读库。随项目提供 729 场比赛的离线索引、4,874 条原始链接、10 场精选比赛与 30 份中文笔记。精选数据含高分方案、公开基线和赛后实现，页面分别标明。点击方案对比的列标题可直接展开对应笔记。

[GitHub Pages 上线与每周同步手册](docs/github-pages.md) · [产品设计](docs/product.md) · [技术方案](docs/architecture.md)

## 启动

开发环境使用 Node.js 24 和 npm。项目自带数据和插画，浏览无需 Python、模型密钥或外网。访问作者原文需要网络。

```sh
npm ci
npm run dev
```

开发地址默认是 http://localhost:3000 。生产预览执行以下命令后访问 http://127.0.0.1:3417 。

```sh
npm run build
npm start
```

收藏与配色只存储在当前浏览器及站点来源中。不同域名或端口的收藏互相独立。

## 试读

- 搜索“销量 LightGBM”并进入 M5。点击对比表第二个作者的名字，查看按预测步长回移特征的做法。
- 在「全部比赛」打开「只看表格赛」，可按年份、任务、是否有方案组合过滤。搜索“房价”试读仅含索引的比赛。
- 搜索不区分大小写，多个词按空格拆分，要求同时出现。Cmd / Ctrl + K 聚焦搜索。
- 卡片书签可保存比赛，打开「我的收藏」继续阅读。

## 更新数据

只有同步与运行 Python 测试需要 Python 3 和 PyYAML。建议在项目虚拟环境中安装。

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
- `data/notes.json` 按比赛 slug 管理精选内容和顺序，方案的 repo 字段为作者仓库路径。缺少方法信息时留空，保留原始出处。
- `data/aliases.json` 补充精选之外的中文表格赛别名。当前表格赛过滤覆盖精选、别名及已识别的 Playground 系列，尚未穷尽所有比赛。任务推断仅供筛选。
- `node scripts/art.mjs` 重新生成本地原创封面。无需在普通构建前运行。
- `npm run check` 校验内容和 TypeScript，`npm test` 校验内容和导入器。

比赛索引改编自 [Farid Rashidi 的 Kaggle Solutions](https://github.com/faridrashidi/kaggle-solutions)，随附 [MIT 许可](data/LICENSE.md)。方案笔记基于各条所链接的公开资料，未复现模型成绩。原作者的代码、文章和 Kaggle 比赛数据遵循各自条款。
