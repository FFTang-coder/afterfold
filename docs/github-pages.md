# AfterFold 上线手册

目标仓库为 `FFTang-coder/afterfold`，默认分支为 `main`。预计站点地址为 https://fftang-coder.github.io/afterfold/ 。仓库名不同或使用自定义域名时，以部署任务给出的地址为准。以下操作由仓库所有者执行。

## 1. 确认账号，创建空仓库

1. 打开 [GitHub 新建仓库](https://github.com/new)，核对右上角登录账号和 Owner。选择 **FFTang-coder** 作为 Owner，并确保当前账号有权限推送工作流文件。
2. Repository name 填 `afterfold`。个人免费账户使用 Public。公开前检查代码、笔记、提交邮箱等是否适合公开。不要勾选初始化 README、.gitignore 或 License。若仓库已存在且有提交，先核对其内容，不要强制覆盖。
3. 本地项目已有 Git 仓库，当前是尚无提交的 main 分支。执行以下检查。若从无 .git 的源码副本开始，才需要先运行 `git init -b main`。

```sh
cd ~/Documents/github/afterfold
git status --short --branch
git remote -v
git config user.name
git config user.email
```

如需隐藏个人邮箱，在 GitHub 的 Settings → Emails 找到自己的 noreply 地址，用 `git config --local user.email "你的 GitHub noreply 地址"` 设置。这个设置只影响当前仓库的后续提交。

## 2. 本地验收与首次推送

当前工作区已经安装依赖。若在新环境中操作，先按照 [README](../README.md) 安装 Node.js 24 和 Python 3.13 环境，执行 npm ci，并安装 requirements.txt 中的依赖。

```sh
npm test
npm run build
node scripts/check-export.mjs
git add .github .gitignore README.md app data docs next.config.ts package.json package-lock.json public requirements.txt scripts tests tsconfig.json
git diff --cached --stat
git status --short
```

确认两份工作流在清单内，且没有令牌、个人文件、.env、node_modules、out 或 .next，再执行以下命令。已有 origin 时，先用 `git remote get-url origin` 核对，地址正确则跳过添加远程仓库那行。

```sh
git commit -m "Launch AfterFold with GitHub Pages and weekly index sync"
git remote add origin https://github.com/FFTang-coder/afterfold.git
git push -u origin main
```

如提示认证，使用 GitHub 凭据管理器或已配置好的 SSH 密钥。不要把令牌写进远程地址、配置文件或工作流。推送提示 403 时，先检查系统储存的 GitHub 账号、仓库写入权限及修改工作流的权限。

## 3. 打开 Pages 并部署

1. 首次推送后打开 [Settings → Pages](https://github.com/FFTang-coder/afterfold/settings/pages)，在 Build and deployment → Source 选择 **GitHub Actions**。无需创建 gh-pages 分支。
2. 首次推送会立即触发构建。如果 Pages 尚未打开，Configure Pages 可能失败。设置好发布来源后，进入 [Actions → Deploy Pages](https://github.com/FFTang-coder/afterfold/actions/workflows/deploy.yml)，选择 Run workflow → main → Run workflow。
3. 等待 build、deploy 都显示成功。若环境要求审批，由有权限的人员在任务中批准。点击 github-pages 环境给出的地址。
4. 检查首页插画、搜索和原始链接。直接打开 [M5 详情](https://fftang-coder.github.io/afterfold/?read=m5-forecasting-accuracy)，刷新后应仍在详情页。收藏后进入 [我的收藏](https://fftang-coder.github.io/afterfold/?saved=1) 再刷新。线上与本机收藏互相独立。

以后每次推送 main 都会检查内容、运行测试、构建和验证静态资源路径。只有构建成功才发布 out 目录。本地开发走根路径，线上构建从 Pages 获取 base_path，不用手改仓库名。

## 4. 验证每周同步

进入 [Actions → Sync data](https://github.com/FFTang-coder/afterfold/actions/workflows/sync-data.yml)，点 Run workflow，选 main，运行一次。

- 计划时间为北京时间每周一 07:17，UTC 周日 23:17，队列繁忙时可能延迟。
- 无变化时，摘要显示 `No index changes.`，publish 跳过，属于正常结果。
- 有变化时，机器人只提交 data/index.json，然后在同一次运行中调用部署工作流，发布最新 main。机器人令牌推送通常不会再产生 push 工作流，所以这里显式调用。手写笔记、中文别名和封面不由同步任务更新。
- 下载、数据检查或推送失败时不会执行发布。构建失败时新快照可能已在 main 上，但线上仍保留上次成功版本。修复后手动运行 Deploy Pages，即使本周数据没有变化也能发布。
- 无需自建 Token 或添加 Secrets。若组织策略或分支保护禁止机器人直推 main，同步将报错。应按仓库规则改用 PR 审核流程，或在本地执行 npm run sync 后提交审核。
- 公开仓库连续 60 天没有活动时，GitHub 可能停用计划任务。可在 Actions → Sync data 中选择 Enable workflow。后续如果接入 AI，密钥只放在 Actions Secrets 并仅供离线处理步骤使用，避免使用 NEXT_PUBLIC_ 前缀。

## 5. 后续维护与恢复

开始本地开发前先执行 `git pull --ff-only` 接收机器人更新。遇到非快进错误先查看本地和远程差异，再决定如何合并。若需要撤销已发布的错误改动，使用 `git revert <错误提交的SHA>` 生成回退提交，检查后推送 main。若错误来自上游，先在 Actions 暂停 Sync data，修好导入器再恢复。

若页面缺少样式或图片，检查工作流中 Configure Pages 的输出和发布地址。用以下命令验证项目子路径。测试结束后再运行普通的 npm run build 恢复本地根路径版本。

```sh
NEXT_PUBLIC_BASE_PATH=/afterfold npm run build
NEXT_PUBLIC_BASE_PATH=/afterfold node scripts/check-export.mjs
npm run build
```

参考 [GitHub Pages 工作流](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)、[令牌触发限制](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)、[启用或停用工作流](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows) 和 [Next.js basePath](https://nextjs.org/docs/app/api-reference/config/next-config-js/basePath)。
