# AP World History 学习台

一个可在线访问的 AP World History 学习网站：按 AMSCO 教材的**单元 / 小节**组织内容，用 **SPICE** 视角讲解每个小节，重要历史术语可点击查看词条；配套的选择题练习支持小节小测、单元测试、整体大考和自定义组卷，做错自动进入错题集并给出中英双语解析，另有 SAQ / DBQ 问答训练。线上版还提供新的学习首页、免费账号注册 / 登录、协议阅读确认与 GitHub Star / 反馈入口。

## 在线访问

**网站地址：** <https://steven-ap-world-history.pages.dev>

- 网站托管在 **Cloudflare Pages**（Free 免费套餐），由 GitHub 仓库 `StevenW001/ap-world-history` 的 `main` 分支通过 Git 集成自动构建、部署。
- 学习页面和题库是静态前端；账号 API 由 **Cloudflare Pages Functions** 提供，账号数据存储在 **Cloudflare D1**（免费额度内）。不需要自己的服务器，也没有付费依赖。
- 学习进度、单词掌握情况、错题和测试记录仍只保存在**当前浏览器本地**（`localStorage`），不会跨设备同步，也不会上传到服务器。
- 账号只需用户名和密码（无邮箱、手机号）；数据库只保存用户名、口令校验值、协议同意记录与登录会话摘要。目前不提供邮箱找回密码或自助注销，如需注销账号请到 GitHub Issues 留言。

## 本地打开

仍然可以像以前一样离线学习：双击根目录的 **`启动网站.bat`**（会用默认浏览器打开 `site\index.html`），或直接双击 `site\index.html`。离线模式下题库、词条、测试、错题、进度等功能照常，账号注册 / 登录不可用（需要线上 Pages Functions 与 D1）。

> 建议使用 Chrome / Edge 等现代浏览器。

## 功能一览

### 0. 新首页与账号系统
- 新版首页：深色沉浸式 Hero、动画与进度概览、SPICE 视角卡片、九大单元卡片与主题动效，桌面端和手机端自适应，支持暗色主题。
- 免费账号：用户名 3–24 位（中文、字母、数字、`_`、`-`）；密码至少 8 位且同时包含字母和数字。无需邮箱或手机号。
- 首次注册 / 首次登录（以及协议版本更新后）必须把《使用协议与隐私说明》**从开头滚动读完**、进度达到 100% 后，「我已读完，同意并继续」按钮才可点击；服务器会记录同意的协议版本与时间。只读模式下可随时重新查看完整协议。
- 每次登录（以及注册成功）后弹出 Star 提示：可直接前往 GitHub 仓库点 Star、打开 Issues 留言反馈，或选择「好的，先继续学习」。账户菜单也随时保留 Star 与仓库反馈入口。
- 账号菜单可查看用户名、加入日期、协议版本、已同意状态，并可退出登录；会话默认 30 天，刷新页面或重开浏览器后自动恢复。
- 账号仅用于保存学习者身份与协议同意记录，学习和进度数据仍留在当前浏览器；学习进度不会被上传到账号。

### 1. 学习页（按单元 / 小节）
- 9 个单元（Unit 1–9）+ Prologue 背景单元，与 AMSCO 教材的 Topic 一一对应。
- 每个小节：Essential Question（英/中）、本节速览、**SPICE 五段讲解**（Social 社会 / Political 政治 / Interaction 环境互动 / Cultural 文化 / Economic 经济）、考试要点、教材小节结构、本节词条。
- 讲解中的历史术语会**高亮并可点击**，点开是类似维基的词条卡片（可再打开完整词条页）。
- 「标记为已学」记录学习进度。

### 2. 词汇页
- 收录教材 KEY TERMS BY THEME 中的全部词条 + 关系网络节点补充词条：**英文 + 中文 + 一句话释义 + 背景详解 + 关联单元/小节 + SPICE 分类**。
- 顶部四大分类板块：**全部 / 术语 / 人物 / 事件 / 其他**（每个词条都有分类徽章），点开即维基式词条页。
- 支持搜索、按单元筛选、按类别筛选、只看未掌握。
- **背单词模式**：闪卡翻面、上一个/下一个、标记已掌握（支持空格、方向键、M 快捷键）。

### 3. 关系网络（思维导图）
- **每个小节**、**每个单元**和**学习页整体**都有一张网状关系图：
  - 节点 = 人物 / 事件 / 帝国 / 政权 / 地点 / 思想 / 组织 / 技术 / 宗教；
  - 连线标注关系：成因 → 影响 → 结果、贸易、冲突、结盟、传播等。
- 可**拖动节点**、拖动空白处平移、滚轮缩放、点「适配 / 重排」自动布局；点击节点弹出侧栏，看它和谁相关、涉及哪些小节，并可一键跳到对应词条。
- 已内置中文标签与图例；深色主题下自动换色。

### 4. 测试页
- 题目全部来自配套选择题练习（题目与选项为英文，页面支持中文 / English 界面切换）。
- 四种组卷方式：
  - **小节小测**：勾选一节或多节；
  - **单元测试**：勾选单元；
  - **整体大考**：全部单元混合；
  - **自定义**：自选单元 + 小节 + 题数。
- 答题卡可跳题，提交后显示得分与逐题解析。
- 解析为**中英双语**：为什么正确答案对、主要干扰项为什么错。图片/表格题会显示原图。

### 5. 问答训练（FRQ）
- 配套 **SAQ / DBQ** 写作训练：按题目组织参考要点，支持作答与基于关键词的参考反馈，帮助检查答题覆盖度。

### 6. 错题集
- 做错的题自动进入错题集，记录错误次数与时间。
- 可以勾选错题 **重做**，也可以展开看解析（此时术语词条同样可点击）。
- 支持移除单题、清空错题集。

### 7. 主题与界面
- 右上角可切换 **纸张 / 暗夜 / 海蓝 / 青瓷** 四套配色，选择会保存在本地；也支持在地址栏用 `?theme=dark` 这类参数直接指定。
- 支持中英文界面切换，内置数字滚动、阅读进度、目录 scrollspy 等阅读增强。

## 目录结构

```text
History/
├─ .gitignore            # 不把本地素材、开发工具、浏览器资料提交到仓库
├─ README.md
├─ wrangler.toml         # Cloudflare Pages / D1 绑定配置
├─ 启动网站.bat          # 本地离线启动
├─ site/                 # 网站本体（Cloudflare Pages 的构建输出目录）
│  ├─ index.html
│  ├─ _headers           # Cloudflare Pages 响应头（安全头）
│  ├─ css/               # style.css / atlas.css / home.css / auth.css
│  ├─ js/                # core / pages / graph / frq / i18n / atlas / boot
│  │                     # home.js / auth.js / agreement.js
│  ├─ data/              # units / topics / terms / questions / graphs / frq（JS 数据）
│  └─ assets/quiz/       # 题目配图
├─ functions/            # Cloudflare Pages Functions（账号 API）
│  ├─ api/[[path]].js    # /api/health、/api/auth/me|register|login|logout
│  └─ _lib/crypto.js     # PBKDF2、随机会话、安全比较等
├─ migrations/           # D1 SQL migrations
│  └─ 0001_init.sql      # users / sessions / auth_attempts
└─ work/                 # 本地内容生成、抽取与 QA 工具（仅本地保留，不纳入 Git）
```

## 部署与更新

本项目采用 **GitHub → Cloudflare Pages Git 集成**，后端能力由 **Cloudflare Pages Functions + D1** 提供，全部在免费套餐额度内。

- **GitHub 仓库：** <https://github.com/StevenW001/ap-world-history>（公开仓库，含完整可部署源码）
- **Cloudflare Pages 项目：** `steven-ap-world-history`
- **生产分支：** `main`
- **框架预设：** None / 无
- **构建命令：** 留空（静态站点无需构建；Functions 会在部署时自动编译）
- **构建输出目录：** `site`
- **D1 数据库：** `ap-history-db`，绑定名 `DB`（production 与 preview 均已绑定）；初始迁移 `migrations/0001_init.sql`
- **线上地址：** <https://steven-ap-world-history.pages.dev>

以后更新网站只需在此项目目录提交并推送：

```powershell
git add .
git commit -m "更新学习内容"
git push
```

每次推送后，Cloudflare Pages 会自动检测到 `main` 分支的新提交、构建 Pages Functions 并重新部署；也可以在 Cloudflare 控制台的 **Workers & Pages → steven-ap-world-history → Deployments** 查看每次部署的状态和地址。

### 本地开发账号功能（可选）

本地运行账号 API 需要 Node.js 以及 Wrangler，并在项目根目录执行（Wrangler 会读取 `wrangler.toml` 的 Pages/D1 配置）：

```powershell
npx wrangler@4 d1 migrations apply ap-history-db --local
npx wrangler@4 pages dev site
```

打开命令输出的本地地址即可。若要对线上数据库执行尚未应用的迁移：

```powershell
$env:CLOUDFLARE_API_TOKEN = "<你的 Cloudflare API Token>"
npx wrangler@4 d1 migrations apply ap-history-db --remote
```

API Token 只在本地环境变量中设置，**不要写入仓库或提交到 Git**。建议仅授予 `Cloudflare Pages: Edit` 与 `D1: Edit` 权限；自动化部署本身由 GitHub → Cloudflare Pages 集成完成，不需要把 Token 放进 GitHub Secrets。

### 账号安全与数据说明

- 密码不会以明文离开浏览器：浏览器先做 PBKDF2-SHA256（210,000 次），服务器再对派生值用随机盐做一次 PBKDF2-SHA256（12,000 次）后存入 D1。
- 登录会话是随机、不可猜测的令牌；D1 只保存其 SHA-256 摘要，浏览器通过 `HttpOnly`、`SameSite=Lax`、HTTPS 下 `Secure` 的 Cookie 持有。
- 注册 / 登录带有按 IP 与按用户名的频率限制；错误响应不区分「用户不存在」与「密码错误」；写操作校验同源 `Origin`。
- 账号表只含用户名、口令校验值、协议同意版本/时间、创建/最近登录时间；不保存邮箱、手机号、真实姓名或学习进度。
- `work/` 中混有大量教材抽取中间文件、生成脚本和浏览器测试资料，体积大且含本地环境信息，已通过 `.gitignore` 排除；`site/_*.html` 是本地 QA 页面，`work/`、`.wrangler/`、`.dev.vars` 等也不会进入仓库或线上站点。

## 内容来源与说明

- 教材：AMSCO *AP World History: Modern*（Complete Textbook）。
- 题目：配套《所有选择题练习》PDF 中的全部选择题；原文件不含答案，**答案与解析由 AI 结合教材内容生成**，用于学习参考；遇到疑问请以教材和老师讲解为准。
- SAQ / DBQ 参考要点及关键词反馈同样仅供练习参考，不代表官方评分。
- 教材个别页面文字在 PDF 抽取时存在字体映射偏差，内容整理时已尽量依据历史常识校正。

## 数据重建（仅本地开发，可选）

如果本地 `work/gen/` 下的内容有更新，可重新生成网站数据：

```bat
python work\tools\build_site_data.py
```

（需要 Python，仅开发时使用；平时浏览网站不需要。）

祝你学习顺利，AP 5 分！📚
