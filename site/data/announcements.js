/* ==========================================================================
   AP History · 更新公告数据
   --------------------------------------------------------------------------
   怎么发新公告：
   1. 在数组最前面（index 0）新增一个对象，最新一条会自动显示为「最新公告」；
   2. date 用 YYYY-MM-DD，version 用 v主版本.次版本；
   3. 每条公告的 items 逐项写清「具体改了什么」，中英文各一份；
   4. 登录后的学习台右下角有 📣 公告入口；最新公告更新后，每个账号下一次
      进入学习台会自动弹出一次「本次更新」说明，点 📣 可回看全部历史公告。
   5. 落地页的「更新日志」也会直接读取这里的全部公告，无需另写一份。
   ========================================================================== */
window.APP = window.APP || {};
window.APP.announcements = [
  {
    id: "2026-12-17-landing-gate-notices",
    date: "2026-12-17",
    version: "v1.3",
    tag: { zh: "重要更新", en: "Major update" },
    title: {
      zh: "全新门面、登录门禁与公告系统上线",
      en: "A new front door, sign-in gating, and a proper notice system"
    },
    intro: {
      zh: "这一版重新设计了「进入网站的第一眼」，也让你的学习台更像一个只属于登录学习者的小空间。",
      en: "This release reimagines your first look at the site and turns the study desk into a space that belongs to signed-in learners."
    },
    items: [
      {
        zh: "全新主页面（登录前门面）：深色时间星图 Hero、八百年宣言、五卷时代卡片，以及「关于我们」「网站介绍」「更新日志」三个小入口——不用跳页，点开就能在原地阅读。支持中英文切换与手机、iPad、安卓平板。",
        en: "A new front page: a dark chronometer hero, an eight-century manifesto, five era cards, and three small entries — About us, About the site and Changelog — that open in place without leaving the page. Fully bilingual and laid out for phones, iPads and Android tablets."
      },
      {
        zh: "登录门禁：总览、学习、词汇、测试、问答、错题集现在都面向已登录用户开放。未登录时打开任意学习页面，会先回到全新主页面并弹出登录 / 注册窗口；登录并关闭 Star 提示后，会自动回到你原本想去的页面。退出登录会清掉会话并回到主页面。",
        en: "Sign-in is now required: Home, Study, Vocabulary, Practice, SAQ/DBQ and Mistake Bank are for signed-in learners. Opening any study page while signed out takes you to the new front page with the sign-in / register dialog; after signing in and closing the Star note you land on the page you originally asked for. Signing out clears the session and returns you to the front page."
      },
      {
        zh: "应用内公告：原首页的公告栏收起，改为登录后学习台右下角的 📣 悬浮公告按钮；有未读更新时会亮起小红点。点开可以看最新公告和全部历史更新，也可以从主页面「更新日志」或页脚入口查看。",
        en: "In-app notices: the old noticeboard on Home has been replaced by a floating 📣 button in the bottom-right corner of your signed-in study desk, with a red dot when there is something unread. Tap it to read the latest announcement and the full archive; the Changelog entry on the front page and the footer open the same archive."
      },
      {
        zh: "更新后首次进入弹窗：每次发布新版本，你的账号第一次进入学习台时会自动弹出 📣 更新说明，逐条列出这次具体改了什么；点「知道了，继续学习」即完成阅读。之后不会再重复打扰，直到下一次更新。已读状态按账号保存在当前浏览器。",
        en: "First-visit update popup: after each new release, your account sees a 📣 update note the first time you enter the study desk, listing exactly what changed. Choose “Got it, let’s study” to mark it read; it will not appear again until the next update. Read state is stored per account in this browser."
      },
      {
        zh: "原有内容与手机 / 平板适配全部保留：10 个单元与 74 节笔记、1,735 个词条、875 道选择题、28 道 SAQ 与 7 道 DBQ，以及学习进度、错题本和四套主题；词汇搜索、章节导航与弹窗也都适配小屏。",
        en: "Everything you already had stays: ten units and 74 topics, 1,735 terms, 875 multiple-choice questions, 28 SAQs and 7 DBQs, plus local progress, the Mistake Bank and four themes. Vocabulary search, chapter navigation and dialogs all remain phone- and tablet-friendly."
      }
    ]
  },
  {
    id: "2026-12-17-mobile-tablet-units",
    date: "2026-12-17",
    version: "v1.2",
    tag: { zh: "体验更新", en: "Experience update" },
    title: {
      zh: "手机 / 平板适配完成，单元入口焕新，公告栏上线",
      en: "Mobile & tablet upgrade, a bolder unit directory, and a new noticeboard"
    },
    intro: {
      zh: "这一版专门解决小屏与平板上「能看但不好用」的问题，同时让 10 个单元更容易被找到。",
      en: "This release makes phones and tablets comfortable to use, and makes all ten units much easier to find."
    },
    items: [
      {
        zh: "新增「更新公告」栏：放在首页首屏下方，最新公告直接展开，往期公告可折叠查看。从这次开始，每次网站更新都会在这里逐条写明具体改了什么。",
        en: "New noticeboard below the home hero: the latest update is open by default and earlier notices are collapsible. Every future release will list its exact changes here."
      },
      {
        zh: "手机与平板适配：重新整理 880px 以下的页头与导航，六个入口不再逐字换行；适配 iPhone 刘海与底部安全区，iOS 输入框不再触发自动放大；为 768–1024px 的 iPad 与安卓平板重新排布首页、学习、词汇、测试、问答和错题页。",
        en: "Phone & tablet layout: the header and navigation below 880px were rebuilt so the six entries no longer wrap character by character. Added iPhone notch and bottom safe-area support, stopped iOS inputs from auto-zooming, and reflowed Home, Study, Vocab, Practice, SAQ/DBQ and Mistake pages for 768–1024px iPads and Android tablets."
      },
      {
        zh: "单元展示升级：首页新增「单元速览」彩色编号目录，序章与 Unit 01–09 可一键直达；首页和「按单元学习」页的单元卡片加上醒目的大号编号徽章、粗色条与更清晰的中英文标题。",
        en: "Bolder units: a colour-coded Unit Directory on Home links straight to the Prologue and Units 01–09. Unit cards on Home and Study now have large number badges, thicker era bars and clearer bilingual titles."
      },
      {
        zh: "首页首屏更紧凑：手机端收紧 Hero 的留白与字级，把统计数据与学习进度重新排成紧凑网格；横屏平板（901px 以上）恢复左右分栏，竖屏平板把 Hero 收短并改用双列工具卡，让单元目录更早进入视野。",
        en: "A tighter Home hero: on phones the spacing and type scale were trimmed and the stats/progress area now forms a compact grid. Landscape tablets (901px+) use two columns again, while portrait tablets shorten the hero and use a two-column toolkit so the unit directory arrives sooner."
      },
      {
        zh: "触控与阅读细节：统一放大按钮、筛选器、目录与导航的可点击范围；手机端关系图标题与图例改为纵向排列并增高画布；补充站点图标、Apple Touch Icon 与 Web App 清单，支持把学习台添加到主屏幕。",
        en: "Touch and reading details: buttons, filters, contents and navigation now have larger hit areas. On phones the relationship-graph title and legend stack vertically and the canvas is taller. Added site icons, an Apple Touch Icon and a Web App Manifest so the study desk can be added to a home screen."
      }
    ]
  },
  {
    id: "2026-12-16-study-desk-accounts",
    date: "2026-12-16",
    version: "v1.1",
    tag: { zh: "重要更新", en: "Major update" },
    title: {
      zh: "典藏首页与免费学习账号上线",
      en: "New study-desk home and free accounts"
    },
    intro: {
      zh: "从这一版起，AP History 不再只是一个内容库，也有一套 Welcome Desk 式的学习入口与属于自己的学习身份。",
      en: "AP History gains a study-desk home and a lightweight learning identity of its own."
    },
    items: [
      {
        zh: "全新典藏首页：深色「时间星盘」Hero、五个时代、十个单元卡片、SPICE 五重视角与学习工具入口，支持手机和桌面，并适配四套主题。",
        en: "New home page: a dark chronometer hero, five eras, ten unit cards, the five SPICE lenses and a study toolkit, responsive on phones and desktop with four themes."
      },
      {
        zh: "免费账号系统：只需用户名和密码，不需要邮箱或手机号；密码先在浏览器做 PBKDF2 单向派生，服务器再加盐哈希后保存，不保存明文。",
        en: "Free accounts: just a username and password — no email or phone number. Passwords are derived with PBKDF2 in the browser and salted/hashed again on the server; plaintext is never stored."
      },
      {
        zh: "《使用协议与隐私说明》：首次注册或登录前，需要从头滚动读完协议并明确点击同意；服务器记录同意的协议版本与时间，之后可随时在账号菜单重读。",
        en: "Terms & Privacy: before first registration or sign-in, readers must scroll the whole agreement and explicitly agree. The server records the agreed version and time; the text can be reopened from the account menu."
      },
      {
        zh: "Star 提示与反馈入口：登录后显示温和的 GitHub Star 邀请，也可以直接去仓库 Issues 留言；页脚和账号菜单保留反馈入口。",
        en: "A gentle GitHub Star prompt after sign-in, plus an Issues feedback link; both stay available in the footer and account menu."
      },
      {
        zh: "学习进度仍只保存在当前浏览器：账号只保存学习者身份与协议同意记录，学习记录不会上传。",
        en: "Learning progress stays in the current browser only: accounts store identity and agreement records, not study history."
      }
    ]
  },
  {
    id: "2026-12-15-first-release",
    date: "2026-12-15",
    version: "v1.0",
    tag: { zh: "首次发布", en: "First release" },
    title: {
      zh: "AP History 学习台上线：十个单元、74 节笔记、1,735 个词条与 875 道题",
      en: "AP History goes live: ten units, 74 topics, 1,735 terms and 875 questions"
    },
    intro: {
      zh: "第一版把 AP World History: Modern 的核心学习材料按 AMSCO 单元与小节整理到同一个网站里。",
      en: "The first release brought the core AP World History: Modern materials together, organized by AMSCO units and topics."
    },
    items: [
      {
        zh: "学习：9 个单元 + Prologue，共 74 个小节；每一节包含 Essential Question、本节速览、SPICE 五段讲解、考试要点与本节词条，可标记已学。",
        en: "Study: 9 units + Prologue, 74 topics with Essential Questions, quick overviews, five-lens SPICE notes, exam points and topic terms; topics can be marked as read."
      },
      {
        zh: "词汇：收录 1,735 个词条，支持中英对照、搜索、按单元 / 类别筛选、只看未掌握以及闪卡自测。",
        en: "Vocabulary: 1,735 entries with bilingual definitions, search, unit and type filters, an unmastered-only view and flashcards."
      },
      {
        zh: "测试：875 道选择题，支持小节小测、单元测试、整体大考与自定义组卷；错题自动进入错题集，附中英双语解析。",
        en: "Practice: 875 multiple-choice questions with topic, unit, full and custom sets; mistakes are collected automatically with bilingual explanations."
      },
      {
        zh: "问答：28 道 SAQ 与 7 道 DBQ，提交英文作答后按参考要点与关键词给出反馈。",
        en: "SAQ / DBQ: 28 SAQs and 7 DBQs with reference-point and keyword feedback on your written response."
      },
      {
        zh: "关系网络与界面：每个小节、单元与学习总览都有关联图谱；支持纸张 / 暗夜 / 海蓝 / 青瓷四套主题、中英文切换，学习进度保存在本地浏览器。",
        en: "Relationship maps for every topic, unit and the study overview; four themes (Paper, Night, Ocean, Celadon), Chinese/English interface and local progress storage."
      }
    ]
  }
];
