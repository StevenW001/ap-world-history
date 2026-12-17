# AP World History 学习台

一个可在线访问的 AP World History 学习网站：按 AMSCO 教材的**单元 / 小节**组织内容，用 **SPICE** 视角讲解每个小节，重要历史术语可点击查看词条；配套的选择题练习支持小节小测、单元测试、整体大考和自定义组卷，做错自动进入错题集并给出中英双语解析，另有 SAQ / DBQ 问答训练。

线上版使用免费账号登录后学习：进入网站先看到独立的深色星图**主页面**，向下滑动有「关于我们」「网站介绍」「更新日志」三个原地打开的小入口；未登录不能进入学习台。登录后，学习台右下角有一枚 📣 **公告按钮**，每次更新后首次进入会自动弹出本次更新说明；点公告按钮可随时回看所有历史更新。另提供免费账号注册 / 登录、协议阅读确认、GitHub Star / 反馈入口，并针对 iPhone、安卓手机、iPad 与安卓平板做了响应式适配。

## 在线访问

**网站地址：** <https://steven-ap-world-history.pages.dev>

- 网站托管在 **Cloudflare Pages**（Free 免费套餐），由 GitHub 仓库 `StevenW001/ap-world-history` 的 `main` 分支通过 Git 集成自动构建、部署。
- 学习页面和题库是静态前端；账号 API 由 **Cloudflare Pages Functions** 提供，账号数据存储在 **Cloudflare D1**（免费额度内）。不需要自己的服务器，也没有付费依赖。
- 学习进度、单词掌握情况、错题和测试记录仍只保存在**当前浏览器本地**（`localStorage`），不会跨设备同步，也不会上传到服务器。
- 账号只需用户名和密码（无邮箱、手机号）；数据库只保存用户名、口令校验值、协议同意记录与登录会话摘要。目前不提供邮箱找回密码或自助注销，如需注销账号请到 GitHub Issues 留言。
- 未登录时只能访问主页面及其「关于我们 / 网站介绍 / 更新日志」弹层；学习台、测试、错题集等页面全部受登录门禁保护。

## 本地打开

现在学习台需要登录，而账号登录依赖 Cloudflare Pages Functions 与 D1：直接双击 `site\index.html` 或 `启动网站.bat` 只能查看主页面，无法注册 / 登录进入学习台。本地开发或离线调试请用「[本地开发账号功能](#本地开发账号功能可选)」里的 Wrangler 命令启动带 Functions 的本地预览。

> 建议使用 Chrome / Edge 等现代浏览器。

## 功能一览

### 0. 登录前主页面、登录门禁、公告中心与更新弹窗
- **独立主页面（登录前可见）**：深色星图 Hero、轨道星盘、800 年宣言与学习数据；向下滑动依次是「五卷时代」卡片、三个小入口和收尾 CTA。主页面在手机上单列、在 768–1180 平板与桌面使用双列 Hero，适配手机、iPad 与安卓平板，并支持中英文切换。
- **三个小入口**：`关于我们`、`网站介绍`、`更新日志` 做成低调的小卡片；点击后在原地打开纸质感的 Folio 弹层，无需跳页，可点右上角 ×、按 Esc 或点遮罩关闭。弹层里依次是项目声明与三张价值卡片、六个网站能力介绍卡片、以及全部历史更新。内容与对应链接来自 `site/js/landing.js`。
- **登录门禁**：未登录时只能使用主页面及其弹层。直接输入 `#/home`、`#/study`、`#/quiz` 等学习地址会被带回主页面并自动打开登录／注册窗；登录（并关掉 Star 提示）后会回到原本想去的页面。退出登录会清掉会话并回到主页面。
- **登录后公告按钮**：原首页的大块公告栏已移除。登录进入学习台后，右下角固定一枚圆形 📣 公告按钮；有未读更新时显示小红点。点开是公告中心：最新一条置顶展开，全部历史更新按时间倒序排列，可随时回看；点「知道了，继续学习」或关闭后，红点消失。落地页「更新日志」、页脚「更新日志」和这个按钮读取同一份数据。
- **更新后首次进入弹窗**：每次发布新版本时，每个账号在**当前浏览器**里第一次进入学习台会自动弹出最新更新说明（手机端是底部浮层卡片），逐条列出这一版具体改了什么；点击「知道了，继续学习」、关闭或按 Esc 即记为已读，同版本不再重复；下一次发新版会再次弹出。已读状态按账号保存在 `localStorage`，不写入服务器。
- **发布数据**：公告统一维护在 `site/data/announcements.js`（`window.APP.announcements`），第一条即最新版；每条含 `version / date / tag / title / summary / items` 及对应英文 `*En` 字段。英文界面自动取英文文案。
- **答题时让位**：测试组卷页底部有粘性操作条，公告按钮会上移避让；正在答题且屏幕窄于 1360px 时会暂时收起公告按钮，避免遮挡题号或误触。
- **原有能力与响应式全部保留**：首页与「按单元学习」页保留彩色编号「单元速览」目录（序 + 01–09）、大号单元徽章与进度；学习、词汇、测试、问答、错题集页面均保留原有响应式适配与四套主题。

### 0.1 账号系统
- 免费账号：用户名 3–24 位（中文、字母、数字、`_`、`-`）；密码至少 8 位且同时包含字母和数字。无需邮箱或手机号。
- 首次注册 / 首次登录（以及协议版本更新后）必须把《使用协议与隐私说明》**从开头滚动读完**、进度达到 100% 后，「我已读完，同意并继续」按钮才可点击；服务器会记录同意的协议版本与时间。只读模式下可随时重新查看完整协议。
- 注册成功或每次登录（完成协议确认后）会弹出 Star 提示：可直接前往 GitHub 仓库点 Star、打开 Issues 留言反馈，或选择「好的，先继续学习」。账户菜单也随时保留 Star 与仓库反馈入口。登录后如遇新版本首次进入，会在关闭 Star 提示后显示本次更新弹窗。
- 账号菜单可查看用户名、加入日期、协议版本、已同意状态，并可退出登录；会话默认 30 天，刷新页面或重开浏览器后自动恢复。
- 账号仅用于保存学习者身份与协议同意记录，学习和进度数据仍留在当前浏览器；学习进度不会被上传到账号。

### 1. 学习页（按单元 / 小节）
- 9 个单元（Unit 1–9）+ Prologue 背景单元，与 AMSCO 教材的 Topic 一一对应。
- 页面顶部提供 10 个单元的速览目录；每张单元卡片都有 01–09 大号彩色编号徽章与中文概览，单元辨识度更高。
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
- 手机与小尺寸平板支持两行顶栏（品牌与账号 / 语言 / 主题一行，六个主导航一行），语言与主题按钮保留文字标签；语言来回切换时会完整恢复中文界面。
- 已提供站点图标、`favicon`、Apple Touch Icon（180×180）和 Web App Manifest（192/512 PNG），可「添加到主屏幕」。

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
│  ├─ css/               # style.css / atlas.css / home.css / auth.css / responsive.css
│  │                     # landing.css（主页面与公告弹层）
│  ├─ js/                # core / pages / graph / frq / i18n / atlas / boot
│  │                     # home.js / auth.js / agreement.js
│  │                     # landing.js（主页面、登录守卫、公告中心与首次弹窗）
│  ├─ data/              # units / topics / terms / questions / graphs / frq（JS 数据）
│  │                     # announcements.js（更新日志 / 公告中心 / 首次弹窗共用）
│  ├─ site.webmanifest   # 添加到主屏幕的 Web App Manifest
│  └─ assets/            # favicon、apple-touch-icon、192/512 图标、quiz/ 题目配图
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

以后更新网站只需在此项目目录提交并推送（**每次更新请先在公告数据里发公告**，见下）：

```powershell
git add .
git commit -m "更新学习内容"
git push
```

每次推送后，Cloudflare Pages 会自动检测到 `main` 分支的新提交、构建 Pages Functions 并重新部署；也可以在 Cloudflare 控制台的 **Workers & Pages → steven-ap-world-history → Deployments** 查看每次部署的状态和地址。

### 更新公告发布约定（每次更新必做）

公告数据在 **`site/data/announcements.js`**（`window.APP.announcements`），同时驱动落地页「更新日志」、登录后 📣 公告中心和更新后的首次进入弹窗。每次改动网站后、提交推送前：

1. 在最前面（数组第一条）新增一条公告，版本号递增；`date` 写实际更新日期（`YYYY-MM-DD`）。
2. `title`、`summary`、`items` 用中文写清**具体做了什么**；`titleEn`、`summaryEn`、`itemsEn` 写对应英文（英文界面使用），旧公告原样保留。
3. 如果改了 CSS / JS，在 `site/index.html` 对应 `<link>` / `<script>` 上更新 `?v=` 版本号，避免老访客拿到旧缓存。
4. 第一条公告会自动成为新的「当前版本」：已读过旧版本的账号下次登录后会重新看到一次新版本弹窗；所有访客都能在落地页「更新日志」里看到这次更新。
5. 完成验证后再 `git add . && git commit && git push`，Cloudflare 会自动部署，新公告随该次部署上线。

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
