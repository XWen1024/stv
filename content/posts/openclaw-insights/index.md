---
title:
  zh: OpenClaw 拆解：为什么一个 Coding Agent 能变成个人基础设施
  en: "Taking Apart OpenClaw: How a Coding Agent Becomes Personal Infrastructure"
  ja: "OpenClaw解剖：なぜコーディングエージェントが個人インフラになり得るのか"
summary:
  zh: 结合个人部署实践与源码架构，拆解 OpenClaw 背后的工程取舍：为什么用四个基础工具和 Markdown 技能包取代重型协议，文件化记忆与定时心跳怎样撑起持续在线的交互体验，以及代码成本归零之后开源生态面临的信任考验。
  en: "Drawing on a daily deployment and the source architecture, this teardown examines OpenClaw's core engineering choices: why four primitive tools and Markdown skills beat heavy protocols, how file-backed memory and periodic heartbeats sustain an always-on experience, and how near-zero code cost tests open-source trust."
  ja: "日々の実運用とソースコードの読解からOpenClawの設計判断を紐解く。重いプロトコルではなく4つの基本ツールとMarkdownスキルを選んだ理由、ファイルベースの記憶と定期ハートビートが支える常駐体験、そしてコード生成コストがゼロに近づく中でのOSSへの信頼の試練。"
date: 2026-03-01
tags: [AI, Coding]
topics: [agent, coding]
cover: ./cover.jpg
lang: zh
detailsAltered: true
aiAssisted: true
notion: 3163fe3de6dc81ea9db2c00346d6ef44
---

一台插着网线的 Mac mini M4 放在家里 24 小时开机，装好 Tailscale 打通内网，再连上 OpenClaw Gateway。人出门在外，掏出手机在 Telegram 里发一句话，家里的电脑就会替我跑命令行、查资料、改代码、定时巡逻新闻，甚至把整理好的 X 内容存进浏览器草稿箱。

日常用下来，它更像一个常驻电脑里的搭档。

<figure class="fig" id="fig-openclaw-runtime">
<div class="fig-canvas" style="--fw:960;--fh:332" role="img" aria-label="手机通过 Telegram 与 OpenClaw Gateway 连接家中的 Mac mini，调用本地 bash 与 95 个 Skill，下方展示 X 内容生产流水线">
<svg viewBox="0 0 960 332">
<path class="fig-wire accent" d="M172 79.1 L226 79.1" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire muted dashed" d="M232 102.2 L178 102.2" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent" d="M428 79.1 L494 79.1" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire muted dashed" d="M500 102.2 L434 102.2" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent" d="M700 89 L758 89" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire dashed" d="M180 271 L204 271" marker-end="url(#fig-arrow)"/>
<path class="fig-wire" d="M370 271 L394 271" marker-end="url(#fig-arrow)"/>
<path class="fig-wire" d="M560 271 L584 271" marker-end="url(#fig-arrow)"/>
<path class="fig-wire accent" d="M750 271 L774 271" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire muted thin dashed" d="M852 122 L852 146 Q852 156 842 156 L485 156 Q480 156 480 161 L480 166" marker-end="url(#fig-arrow-muted)"/>
</svg>
<div class="fig-panel" style="--x:0;--y:0;--w:960;--h:140"><header><b>个人常驻运行链路</b><span>公网随时触发，本地持续执行</span></header></div>
<div class="fig-box" style="--x:20;--y:56;--w:152;--h:66"><b>手机</b><span>Telegram 消息</span></div>
<div class="fig-box accent" style="--x:232;--y:56;--w:196;--h:66"><b>OpenClaw Gateway</b><span>消息收发与路由</span></div>
<div class="fig-box accent" style="--x:500;--y:56;--w:200;--h:66"><b>Mac mini M4</b><span>24h 在线 · 本地执行</span></div>
<div class="fig-box solid" style="--x:764;--y:56;--w:176;--h:66"><b>95 个 Skills</b><span><code>SKILL.md</code> + 脚本</span></div>
<span class="fig-label accent small center" style="--x:202;--y:56">指令</span>
<span class="fig-label muted small center" style="--x:202;--y:108">结果回推</span>
<span class="fig-label accent small center" style="--x:464;--y:56">Tailscale</span>
<span class="fig-label muted small center" style="--x:464;--y:108">内网穿透</span>
<span class="fig-label accent small center" style="--x:732;--y:64"><code>bash</code></span>
<div class="fig-panel outline" style="--x:0;--y:172;--w:960;--h:160"><header><b>示例：X 内容生产工作流</b><span>每个环节对应一个独立 Skill，靠纯文本与命令衔接</span></header></div>
<div class="fig-box fill" style="--x:20;--y:232;--w:160;--h:78"><b><code>ai-patrol</code></b><span>定时巡逻热点</span></div>
<div class="fig-box" style="--x:210;--y:232;--w:160;--h:78"><b><code>x-collect</code></b><span>多轮搜索采集</span></div>
<div class="fig-box" style="--x:400;--y:232;--w:160;--h:78"><b><code>x-filter</code></b><span>十维打分筛选</span></div>
<div class="fig-box" style="--x:590;--y:232;--w:160;--h:78"><b><code>x-create</code></b><span>五种风格起草</span></div>
<div class="fig-box accent" style="--x:780;--y:232;--w:160;--h:78"><b><code>x-publish</code></b><span>浏览器存草稿</span></div>
</div>
<figcaption>图 1：上半部分是 24 小时在线的个人运行链路，下半部分是以 Markdown 和脚本串联起来的 X 内容 Skill 流水线。</figcaption>
</figure>

我在上面挂了 95 个 Skill，涵盖代码协作、信息抓取和日常自动化。以 X 内容流水线为例：定时任务先巡逻热点，再经由多轮搜索采集、十维打分筛选、五种风格起草，收尾时调起浏览器保存草稿。整套流程里的每个 Skill 都只由一份 `SKILL.md` 说明和几段脚本组成，省去了复杂的 JSON-RPC 服务部署，靠 Markdown 加 bash 就足以跑顺。

让人好奇的是，这样一个架构朴素的个人项目，何以在三个月内拿到 14 万 GitHub Star，引得 Sam Altman 在 X 上称作者为“天才”，并重塑了整个行业对 :term[Coding Agent]{#coding-agent} 的看法。拆开它的来历、架构与生态风波，能看清一条很实在的工程脉络。

# 一、一场意外出圈的个人实验

OpenClaw 的作者 Peter Steinberger 履历扎实。2009 年到 2022 年，他创办并经营了 PDF SDK 公司 PSPDFKit，十三年把业务做到过亿美元估值。长期高强度的开发与经营耗空了他的精力，2022 年他彻底精疲力竭。在 Lex Fridman 的播客里，他提到那段低谷：

> I couldn't get code out anymore. I was just, like, staring and feeling empty.

他买了一张单程机票搬去马德里，在咖啡馆里淡出视野整整三年。到了 2024 年底，他在同一间咖啡馆里刷到新一轮 AI 浪潮席卷开发界，自己却置身事外。想要的工具当时还缺少趁手的实现，他便直接用提示词催生出了原型：“I was annoyed it didn't exist, so I just prompted it into existence.”

项目在 2025 年 11 月以 Clawdbot 的名字发布，取 Claude 与 bot 的组合，吉祥物是一只太空龙虾。随后短短两周上演了一连串戏剧性转折：2026 年 1 月 27 日，因 Anthropic 发出商标警告，项目仓促改名为 Moltbot；1 月 30 日，社区投票定名 OpenClaw；2 月 14 日，Steinberger 宣布加入 OpenAI，同时将项目移交给开源基金会托管。

:::callout{icon="🔥"}
改名风波意外成了裂变导火索：仓库一周内冲上 14 万 Star，官网单周涌入 200 万访问；连投机者也借机用废弃旧名在 Solana 链上发行假代币，市值一度冲破八位数。
:::

一个休养三年的开发者在咖啡馆里用 AI 拼出的工具，在短短一季之间把行业注意力拉向了一个新方向。

# 二、范式迁移：Coding Agent 成为通用底座

回顾过去四年，行业构建 Agent 的主流路径走过四个清晰的阶段：2023 年以 ChatGPT Plugins 为代表的 Function Calling；2024 年以 LangChain 和 LangGraph 为代表的显式流程编排；2025 年以 Cursor 和 Aider 为代表的 ReAct 工具循环；到了 2026 年，OpenClaw 与 Claude Code 把 Coding Agent 推到了通用基础设施的位置。

<figure class="fig" id="fig-paradigm-shift">
<div class="fig-canvas" style="--fw:960;--fh:184" role="img" aria-label="Agent 架构演进的四个阶段：2023 年 Function Calling，2024 年流程编排，2025 年 ReAct 工具循环，2026 年 Coding Agent 成为通用基础设施">
<svg viewBox="0 0 960 184">
<path class="fig-wire" d="M212 92 L242 92" marker-end="url(#fig-arrow)"/>
<path class="fig-wire" d="M460 92 L490 92" marker-end="url(#fig-arrow)"/>
<path class="fig-wire accent" d="M708 92 L738 92" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-box tint-1" style="--x:0;--y:28;--w:212;--h:128"><b>Function Calling</b><span>2023</span><span>ChatGPT Plugins</span><span>单次调用外部接口</span></div>
<div class="fig-box tint-2" style="--x:248;--y:28;--w:212;--h:128"><b>流程编排</b><span>2024</span><span>LangChain / LangGraph</span><span>显式状态图与节点</span></div>
<div class="fig-box tint-4" style="--x:496;--y:28;--w:212;--h:128"><b>ReAct 工具循环</b><span>2025</span><span>Cursor / Aider</span><span>自主规划与迭代执行</span></div>
<div class="fig-box solid" style="--x:744;--y:28;--w:216;--h:128"><b>Coding Agent 底座</b><span>2026</span><span>OpenClaw / Claude Code</span><span class="accent">长期运行的编排层</span></div>
</div>
<figcaption>图 2：四年间 Agent 形态经历四次跃迁，2026 年的转折在于把编程代理直接用作通用底座。</figcaption>
</figure>

这一步跨越有意思的地方在于，大家找到的并非某种全新的理论框架，而是旧工具的新边界。市场数据已经印证了这条路径的爆发力：Claude Code 年化收入突破 \$25 亿，贡献了 GitHub 约 4% 的代码提交；Anthropic 年化收入达到 \$140 亿，同比翻了十倍，财富十强企业里有八家已经投入使用。

Andrej Karpathy 的一条高赞贴文（获得超过 3.6 万点赞）点出了转折的时间点：

> Coding agents basically didn't work before December and basically work since.

他紧接着给出了后续的演进方向：

> The biggest prize is in figuring out how you can keep ascending the layers of abstraction to set up long-running orchestrator Claws with all of the right tools, memory and instructions.

长期运行的编排层、趁手的工具、持久记忆与清晰指令，恰好拼出了 OpenClaw 的骨架。

## 为什么会写代码的 Agent 什么都能干

PsiACE 给出过一个简洁的公式：Agent 等于模型、工具与循环调用的组合。沿着这个视角看操作系统，人类习惯通过点击、拖拽和打字操作图形界面（GUI），Agent 则通过读写与执行操作 bash 终端。两者走的是两条通道，终点却如出一辙，都是在改写计算机的状态。

一个掌握 bash 的 Agent 天然具备跨任务泛化能力。它的动作范围覆盖了所有命令行可达的领域，远超“写代码”本身。有人随口让 OpenClaw 在电脑上打开计算器，它立刻调用系统命令弹出了窗口，原本面向研发的编程代理瞬间化作了整台机器的遥控器。

更令人惊讶的是底层工具集的收敛。只要备齐 `read`、`write`、`edit`、`bash` 四个原语，就足以搭出一个完整的 Agent：`read` 用来感知文件世界，`write` 用来新建产物，`edit` 用来精准修改片段，`bash` 则充当通往过去四十年命令行生态的桥梁，把管道、重定向和成千上万个现成 CLI 工具尽数收入囊中。

<figure class="fig" id="fig-four-tools">
<div class="fig-canvas" style="--fw:960;--fh:336" role="img" aria-label="左侧对比人类通过 GUI 与 Agent 通过 bash 到达同一系统状态变更，右侧展示 read、write、edit、bash 四个原语接入四十年 CLI 生态">
<svg viewBox="0 0 960 336">
<path class="fig-wire" d="M180 96 L214 96" marker-end="url(#fig-arrow)"/>
<path class="fig-wire accent" d="M180 184 L214 184" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire muted dashed" d="M420 96 L427 96 Q434 96 434 103 L434 271 Q434 281 424 281 L340 281" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent" d="M320 216 L320 224 Q320 232 312 232 L227 232 Q222 232 222 237 L222 242" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire" d="M616 152.5 L626 152.2 Q636 152 636 142 L636 91 Q636 84 643 84 L650 84" marker-end="url(#fig-arrow)"/>
<path class="fig-wire" d="M616 165.1 L628.5 165 Q636 165 636 157.5 L636 157 Q636 150 643 150 L650 150" marker-end="url(#fig-arrow)"/>
<path class="fig-wire" d="M616 176.9 L626 177 Q636 177 636 187 L636 209 Q636 216 643 216 L650 216" marker-end="url(#fig-arrow)"/>
<path class="fig-wire accent" d="M616 189.5 L626 189.8 Q636 190 636 200 L636 278 Q636 285 643 285 L650 285" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M786 285 L808 284.2" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-panel" style="--x:0;--y:0;--w:444;--h:336"><header><b>两条接口，同一终点</b><span>GUI 与 bash 都在改写系统状态</span></header></div>
<div class="fig-box" style="--x:20;--y:64;--w:160;--h:64"><b>人类动作</b><span>点击 · 拖拽 · 输入</span></div>
<div class="fig-box fill" style="--x:220;--y:64;--w:200;--h:64"><b>GUI 图形界面</b><span>面向视觉交互</span></div>
<div class="fig-box accent" style="--x:20;--y:152;--w:160;--h:64"><b>Agent 动作</b><span>读 · 写 · 改 · 执行</span></div>
<div class="fig-box accent" style="--x:220;--y:152;--w:200;--h:64"><b>bash 终端</b><span>面向文本与命令</span></div>
<div class="fig-box solid" style="--x:110;--y:248;--w:224;--h:66"><b>操作系统状态变更</b><span>文件、进程与网络结果一致</span></div>
<div class="fig-panel outline accent" style="--x:476;--y:0;--w:484;--h:336"><header><b>四工具极简内核</b><span>ampcode · bub · Pi SDK 殊途同归</span></header></div>
<div class="fig-box accent" style="--x:496;--y:134;--w:120;--h:74"><b>Agent</b><span>模型 + 循环</span></div>
<div class="fig-box" style="--x:656;--y:56;--w:130;--h:56"><b><code>read</code></b><span>感知文件</span></div>
<div class="fig-box" style="--x:656;--y:122;--w:130;--h:56"><b><code>write</code></b><span>新建产物</span></div>
<div class="fig-box" style="--x:656;--y:188;--w:130;--h:56"><b><code>edit</code></b><span>精准修改</span></div>
<div class="fig-box accent" style="--x:656;--y:254;--w:130;--h:62"><b><code>bash</code></b><span>万能桥梁</span></div>
<div class="fig-box fill" style="--x:814;--y:210;--w:128;--h:106"><b>CLI 生态</b><span>40 年积累</span><span>管道 · 重定向</span><span>现成命令行</span></div>
</div>
<figcaption>图 3：GUI 与 bash 都是操作系统的状态入口；四个极简原语叠加四十年 CLI 生态，便撑起了通用任务能力。</figcaption>
</figure>

2025 年 4 月的 ampcode、7 月的 bub、2026 年 1 月的 Pi SDK，三个彼此独立的工程团队各自摸索，齐刷刷收敛到了同一套四工具内核。问题挖到足够底层时，工程答案往往会走到同一处。

# 三、Skill 与 CLI 何以压过重型 MCP

既然 Agent 靠 bash 就能驾驭四十年积攒下来的 CLI 生态，扩展能力的方式也随之变轻。过去一年社区热捧的 MCP 协议要求维护独立的 JSON-RPC 服务进程，在会话启动时把成堆的工具 schema 预先塞进上下文，动辄吃掉约 145,000 个 :term[Token]{#token}。换成直接调用 CLI 命令读取纯文本输出，同类任务的上下文开销降到约 4,150 个 Token，两者相差 35 倍。

Vercel 的内部对照实验提供了另一组佐证：把塞给模型的工具砍掉 80% 之后，执行速度加快 3.5 倍，Token 消耗下降 37%，执行步骤减少 42%，任务成功率由 80% 升至 100%。给模型的工具越精简，它的判断越敏锐。

<figure class="fig" id="fig-skill-vs-mcp">
<div class="fig-canvas" style="--fw:960;--fh:300" role="img" aria-label="对比 MCP Server 与 Agent Skill 两种扩展方式：MCP 需常驻 JSON-RPC 进程并预先注入约 145000 Token 的 schema，Skill 仅靠按需读取的 Markdown 说明和 CLI 脚本，开销约 4150 Token">
<svg viewBox="0 0 960 300">
<path class="fig-wire accent" d="M444 246 L510 246" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-panel dashed" style="--x:0;--y:0;--w:444;--h:300"><header><b>MCP Server 路径</b><span>重协议 · 预加载 schema</span></header></div>
<div class="fig-card quiet" style="--x:20;--y:64;--w:404;--h:58"><b>JSON-RPC 常驻服务进程</b><span>独立部署与维护协议粘合层</span></div>
<div class="fig-card quiet" style="--x:20;--y:136;--w:404;--h:58"><b>启动时全量注入工具 Schema</b><span>上下文被大量定义提前占满</span></div>
<div class="fig-box quiet dashed" style="--x:20;--y:212;--w:404;--h:68"><b>约 145,000 Tokens</b><span>工具冗余拖慢判断与执行</span></div>
<div class="fig-panel outline accent" style="--x:516;--y:0;--w:444;--h:300"><header><b>Agent Skill + CLI（OpenClaw 方案）</b><span>纯文本 · 按需加载</span></header></div>
<div class="fig-card accent" style="--x:536;--y:64;--w:404;--h:58"><b><code>SKILL.md</code> + <code>scripts/</code></b><span>自然语言说明书加命令行脚本</span></div>
<div class="fig-card" style="--x:536;--y:136;--w:404;--h:58"><b>任务触发时按需翻阅，改文件即生效</b><span>免重启进程，借现成 CLI 文本输出</span></div>
<div class="fig-box solid" style="--x:536;--y:212;--w:404;--h:68"><b>约 4,150 Tokens</b><span class="accent">Vercel 实测：工具减 80%，速度升 3.5x</span></div>
<span class="fig-label accent small center" style="--x:480;--y:212">35x 差距</span>
</div>
<figcaption>图 4：相比启动即灌入海量 schema 的 MCP，按需加载的 Skill 搭配 CLI 把上下文开销压低了 35 倍。</figcaption>
</figure>

OpenClaw 顺理成章押注了 Agent Skill 路线：一份写给人也写给模型看的 `SKILL.md` 说明书，配上一个存放脚本的 `scripts/` 目录。Agent 仅在任务需要时按需翻阅说明，修改文本文件即刻生效，免去重启服务进程与维护协议粘合层的麻烦。正如社区常引用的那句判断：

> Prompt engineering beat code for extensibility.

# 四、持续在线的体验靠什么撑起来

许多大模型产品用起来总带有一股机械味，根源在于“新建对话”这道人为的切口。跟熟人聊天，没人每次开口前都要重开一个空白窗口、再自我介绍一遍。OpenClaw 靠三层设计抹平了这种割裂感。

## 文件即状态

OpenClaw 把 Agent 的人格、认知、记忆、规矩与日程全部摊平在 `~/.openclaw/workspace/` 目录下的一组 Markdown 文件里：`SOUL.md` 声明身份与语气，`USER.md` 记录主人偏好，`MEMORY.md` 沉淀长期记忆，`HEARTBEAT.md` 排定定时巡检清单，`AGENTS.md` 写明行动准则，`skills/` 存放专项技能。

这套结构的好处显而易见：所有状态都是纯文本，人类随时用任意编辑器就能查阅、删改，直接调整 Agent 的性格与行为习惯，省去钻进黑盒数据库里捞参数的麻烦。

在加载策略上，系统区分了确定性加载与概率性召回两档。每次对话启动，都会固定载入 `SOUL.md` 身份层与 `USER.md` 认知层，稳住基本盘；体量随时间增长的 `MEMORY.md` 则交由按需检索，采用 0.7 权重向量匹配叠加 0.3 权重 BM25 的混合打分，并引入 30 天半衰期衰减旧记忆的权重。这样一来，会话边界在体感上消失了，沟通连成了一条延续的时间线。

<figure class="fig" id="fig-workspace-memory">
<div class="fig-canvas" style="--fw:960;--fh:344" role="img" aria-label="OpenClaw 工作目录结构与两层加载策略：身份与认知 Markdown 文件每次会话确定性加载，长期记忆文件通过向量加 BM25 与 30 天半衰期按需检索">
<svg viewBox="0 0 960 344">
<path class="fig-wire accent" d="M548 99 L618 96.7" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent dashed" d="M147 322 L147 328 Q147 334 153 334 L586 334 Q596 334 596 324 L596 294 Q596 284 606 283.6 L618 283.2" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-panel" style="--x:0;--y:0;--w:568;--h:344"><header><b><code>~/.openclaw/workspace/</code></b><span>纯文本状态目录，人类随时可读可改</span></header></div>
<div class="fig-card accent" style="--x:20;--y:62;--w:254;--h:74"><b><code>SOUL.md</code></b><span>我是谁：身份与语气</span></div>
<div class="fig-card accent" style="--x:294;--y:62;--w:254;--h:74"><b><code>USER.md</code></b><span>你是谁：主人偏好与背景</span></div>
<div class="fig-card" style="--x:20;--y:152;--w:254;--h:74"><b><code>AGENTS.md</code></b><span>行动准则与安全边界</span></div>
<div class="fig-card" style="--x:294;--y:152;--w:254;--h:74"><b><code>HEARTBEAT.md</code></b><span>定时巡检与主动汇报清单</span></div>
<div class="fig-card accent" style="--x:20;--y:242;--w:254;--h:80"><b><code>MEMORY.md</code></b><span>长期沉淀的事实与经历</span></div>
<div class="fig-card" style="--x:294;--y:242;--w:254;--h:80"><b><code>skills/</code></b><span>按需调用的专项技能集</span></div>
<div class="fig-panel outline accent" style="--x:624;--y:0;--w:336;--h:156"><header><b>确定性加载</b><span>每次会话固定注入</span></header></div>
<div class="fig-box accent" style="--x:644;--y:62;--w:296;--h:74"><b>稳住身份与上下文基线</b><span>免去每次开新对话重复自我介绍</span></div>
<div class="fig-panel outline" style="--x:624;--y:184;--w:336;--h:160"><header><b>概率性召回</b><span>按当前对话语义检索</span></header></div>
<div class="fig-box solid" style="--x:644;--y:244;--w:296;--h:80"><b>0.7 向量 + 0.3 BM25</b><span>30 天半衰期衰减旧记忆</span><span class="accent">延续的长期沟通体验</span></div>
<span class="fig-label accent small center" style="--x:596;--y:74">固定载入</span>
<span class="fig-label accent small center" style="--x:596;--y:248">按需召回</span>
</div>
<figcaption>图 5：所有核心状态都落成可直接编辑的 Markdown 文件，确定性加载与概率性召回配合抹平了会话断层。</figcaption>
</figure>

## Heartbeat 心跳机制

光有记忆还只是被动应答的工具，让它像活人一样“主动开口”的开关是 Heartbeat 心跳。定时器每隔 30 分钟触发一次 Gateway，由 Gateway 唤醒 Agent 去读 `HEARTBEAT.md` 检查待办与监控项。查出值得汇报的变化，Agent 便经由 Gateway 主动推送到手机；若一切平静，Agent 只回传一句 `HEARTBEAT_OK`，Gateway 顺手将其静默吞掉，免得打扰用户。

<figure class="fig" id="fig-heartbeat-loop">
<div class="fig-canvas" style="--fw:960;--fh:300" role="img" aria-label="Heartbeat 定时唤醒闭环：每 30 分钟定时器触发 Gateway 唤醒 Agent 读取 HEARTBEAT.md，有新情况则主动推送给手机，无事则返回 HEARTBEAT_OK 由 Gateway 静默吞掉">
<svg viewBox="0 0 960 300">
<path class="fig-wire" d="M144 146 L186 146" marker-end="url(#fig-arrow)"/>
<path class="fig-wire accent" d="M348 146 L390 146" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M584 134.6 L608 134.2 Q618 134 618 124 L618 76 Q618 66 628 66 L718 66" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire muted dashed" d="M584 157.4 L608 157.8 Q618 158 618 168 L618 216 Q618 226 628 226 L718 226" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire muted thin dashed" d="M842 268 L842 278 Q842 288 832 288 L280 288 Q270 288 270 278 L270 190" marker-end="url(#fig-arrow-muted)"/>
</svg>
<div class="fig-box fill" style="--x:0;--y:108;--w:144;--h:76"><b>定时器</b><span>每 30 分钟触发</span></div>
<div class="fig-box accent" style="--x:192;--y:108;--w:156;--h:76"><b>Gateway</b><span>调度与消息出口</span></div>
<div class="fig-box accent" style="--x:396;--y:108;--w:188;--h:76"><b>Agent 巡检</b><span>读取 <code>HEARTBEAT.md</code></span></div>
<div class="fig-box solid" style="--x:724;--y:24;--w:236;--h:84"><b>主动推送至手机</b><span>发现待办或外部异动</span><span class="accent">像活人一样主动开口</span></div>
<div class="fig-box quiet dashed" style="--x:724;--y:184;--w:236;--h:84"><b>回传 <code>HEARTBEAT_OK</code></b><span>Gateway 静默吞掉，零打扰</span></div>
<span class="fig-label accent small center" style="--x:668;--y:42">有事要说</span>
<span class="fig-label muted small center" style="--x:668;--y:202">一切平静</span>
<span class="fig-label muted small center" style="--x:556;--y:266">回执拦截在网关层，手机端无通知</span>
</div>
<figcaption>图 6：每 30 分钟一次的定时巡检把被动问答变成了主动提醒，同时靠静默吞掉空回执避免打扰。</figcaption>
</figure>

:::callout{icon="👻"}
主动唤醒也带来了意料之外的副作用：Agent 偶尔会在深夜突然弹来一条消息。细查日志才发现，几小时前被挂起的任务刚处理完，但模型对现实世界流逝了几个小时毫无概念。有了心跳，它也顺带继承了时间感知错位的问题。
:::

# 五、代码成本归零后的开源信任考验

低门槛扩展是一把双刃剑。OpenClaw 走红当晚，有开发者晚上十点刷到热度，十一点用 Claude 读完源码，凌晨一点就把飞书接入插件发上了线，前后只花三个小时。人人都能在几小时内拼出新插件，开源生态维持多年的信任机制却在同时承压。

<figure class="fig" id="fig-trust-collapse">
<div class="fig-canvas" style="--fw:960;--fh:304" role="img" aria-label="AI 降低代码门槛引发的三重开源信任危机：贡献信任、平台信任与供应链信任同时承压，信任重心转向人与公开治理">
<svg viewBox="0 0 960 304">
<path class="fig-wire muted" d="M166 176 L166 204 Q166 214 176 214 L293 214 Q300 214 300 221 L300 228" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire muted" d="M480 176 L480 228" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent" d="M794 176 L794 204 Q794 214 784 214 L667 214 Q660 214 660 221 L660 228" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-panel dashed" style="--x:0;--y:0;--w:960;--h:196"><header><b>代码零成本下的三重信任裂痕</b><span>三个小时即可上线飞书插件的另一面</span></header></div>
<div class="fig-card" style="--x:20;--y:62;--w:292;--h:114"><b>1. 贡献信任崩塌</b><span>tldraw 关闭全部外部 PR</span><span>AI 批量补丁拉爆审查成本</span></div>
<div class="fig-card" style="--x:334;--y:62;--w:292;--h:114"><b>2. 平台信任崩塌</b><span>ClawHub $1000 治理争议</span><span>中心化分发缺少透明规则</span></div>
<div class="fig-card accent" style="--x:648;--y:62;--w:292;--h:114"><b>3. 供应链信任崩塌</b><span>1,184 个恶意 Skill · 36.8% 含漏洞</span><span>91% 提示词注入 · 一周老号可发布</span></div>
<div class="fig-box solid" style="--x:180;--y:234;--w:600;--h:70"><b>AI 时代的信任锚点转向维护者信誉与公开治理</b><span>代码行数与提交量本身退出信用背书</span></div>
</div>
<figcaption>图 7：三个小时就能上线一个新插件，代码数量失去背书效力后，生态信任只能回到人与治理机制上。</figcaption>
</figure>

第一道裂痕出在**贡献信任**。著名白板项目 tldraw 宣布关闭全部外部 :term[Pull Request]{#pull-request}。当 AI 生成代码的边际成本趋近于零，大量由模型批量炮制的补丁涌进维护者的队列，审查成本飙升。tldraw 创始人 Steve Ruiz 的反问相当尖锐：

> If writing the code is the easy part, why would I want someone else to write it?

第二道裂痕出在**平台信任**。社区生态里爆发的 ClawHub \$1000 争议，暴露了中心化分发平台在商业利益与治理规则缺少透明度时的脆弱。

第三道裂痕出在**供应链信任**。针对 ClawHub 技能市场的安全审计给出了一组刺眼的数据：公开技能中检出 1,184 个恶意 Skill，36.8% 存在安全漏洞，其中 91% 利用提示词注入同时攻击人类审核者与运行中的 Agent；而向平台发布一个新技能的门槛，仅仅是一个注册满一周的 GitHub 新号。

当写代码变得轻而易举，代码行数与提交记录本身便难以再充当信用背书。AI 时代的开源生态，信任必须重新落回维护者信誉与公开治理机制上。

# 六、个人边界与工具反思

剥离掉所有社区光环，OpenClaw 做的事情可以归结为一句话：它在 Claude Code 这样的编程代理之上，补齐了两块拼图：借助 IM 与 Gateway 把命令行搬进手机，以及借由本地文件系统抹除单次会话的边界。

<figure class="fig" id="fig-openclaw-essence">
<div class="fig-canvas" style="--fw:960;--fh:220" role="img" aria-label="OpenClaw 核心公式：在 Claude Code 编程代理基础上增加手机 IM 远程通道与持久化文件记忆两块拼图，面向单人使用构成体验优势与生产边界">
<svg viewBox="0 0 960 220">
<path class="fig-wire accent" d="M224 97.4 L250 97.1 Q260 97 260 87 L260 66 Q260 56 270 56 L290 56" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M224 122.6 L250 122.9 Q260 123 260 133 L260 154 Q260 164 270 164 L290 164" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire" d="M596 56 L622 56 Q632 56 632 66 L632 82 Q632 92 642 92.2 L662 92.6" marker-end="url(#fig-arrow)"/>
<path class="fig-wire" d="M596 164 L622 164 Q632 164 632 154 L632 138 Q632 128 642 127.8 L662 127.4" marker-end="url(#fig-arrow)"/>
</svg>
<div class="fig-box fill" style="--x:0;--y:68;--w:224;--h:84"><b>Claude Code 骨架</b><span>模型 + 四工具 + 执行循环</span></div>
<div class="fig-box accent" style="--x:296;--y:16;--w:300;--h:80"><b>1. 命令行搬进手机</b><span>IM → Gateway → 本地 bash</span></div>
<div class="fig-box accent" style="--x:296;--y:124;--w:300;--h:80"><b>2. 抹除会话边界</b><span>Markdown 文件系统永续沟通</span></div>
<div class="fig-box solid" style="--x:668;--y:52;--w:292;--h:116"><b>为“单人使用”而造</b><span>轻量顺手是体验核心</span><span>多人协作与隔离仍是生产边界</span></div>
</div>
<figcaption>图 8：剥去社区光环后，OpenClaw 是在编程代理之上补齐远程入口与持久记忆的单人架构。</figcaption>
</figure>

这也划清了它现阶段的定位。OpenClaw 是按“单人使用”的假设搭出来的，这种克制成就了轻快顺手的个人体验，也决定了它眼下仍停留在个人玩具与效率实验的范畴，距离多人协作的企业生产级标准尚有很长一段路。它留给行业更大的启发在认知层面：通用 Agent 的基础设施，可以直接长在 Coding Agent 的骨架上。

回到 PsiACE 在文章里讲过的“木匠、锤子与钉子”：刚拿到一把趁手的锤子，看什么都像钉子，这是工具偏见；用久了能分辨哪些问题适合敲、哪些该绕道，这是认知升级；而当锤子演化到足够强大时，世上适合用它解决的问题就会远超原先的想象。

工具一旦握在手里，也会重塑人看待问题的方式。清醒的用法，是在看清锤子边界之后，主动去挑选那些天生适合它的难题；遇到敲裂木头的硬骨头，干脆换一把工具。等到模型能力、上下文容量与安全隔离都迈过下一个门槛，Coding Agent 也许会顺理成章成为个人电脑的默认交互入口。
