---
title:
  zh: 换工具就失忆？我是这样把 Claude Code、Codex 和输入法连成同一份记忆的
  en: "Context Lost Between Tools? Connecting Claude Code, Codex, and My Input Method to One Shared Memory"
  ja: "ツールを切り替えると記憶が消える？Claude Code・Codex・入力メソッドを一つの記憶基盤につないだ話"
summary:
  zh: 整理自 12 月 12 日深圳 muShenzhen × AAIF 分享：当多款编程工具混用成为常态，长上下文窗口会被噪音淹没，信息也分散在各处应用里。通过开源记忆引擎 PowerContext 把项目约定抽离出单次对话，用图书馆式分层模型管理原始证据、原子记忆与 8,000 字节门禁注入，在 SWE-bench Pro 基准上省下 32.57% 总 Token，并与本地语音输入法 Arion、MiniMax Code 及模型网关 Magpie 串成完整日常闭环。
  en: "Adapted from a December 12 talk at muShenzhen × AAIF: when switching across multiple coding agents becomes daily routine, even 1M context windows suffer from context rot and scattered tool silos. Using the open-source PowerContext engine, project conventions move outside individual chat windows into a library-inspired memory pipeline that cuts total SWE-bench Pro tokens by 32.57%, wired into the local-first Arion IME, MiniMax Code, and the Magpie model gateway."
  ja: "12月12日の深セン muShenzhen × AAIF 登壇内容をもとに整理。複数のコーディングエージェントを使い分ける日常では、1M コンテキストでもノイズに埋もれやすく情報もツール間で分断されます。OSS の記憶エンジン PowerContext でプロジェクト規約を対話の外に切り出し、図書館モデルの階層化と 8,000 バイトゲートで SWE-bench Pro の総トークンを 32.57% 削減しつつ、Arion・MiniMax Code・Magpie とつなぐ実践をまとめました。"
date: 2026-12-12
tags: [AI, Agent, Coding, PowerContext]
topics: [agent, coding, tools]
icon: 🧠
cover: ./cover.png
lang: zh
aiAssisted: true
---

12 月 12 日，在深圳 **muShenzhen × AAIF**（AAIF 基金会一周年）分享会上，我围绕开源记忆引擎 **PowerContext**，拆解了自己日常写代码时一套跨 :term[Coding Agent]{#coding-agent} 共享上下文的做法。这篇文章把整场讲稿与演示整理成技术长文，演示过程中涉及的页面也可以直接在[原版双语交互幻灯片](/talks/mushenzhen-aaif-2026/)里翻看。

如果平时同时订阅着两三家 AI 编码服务，大概率会遇到同一个窘境：昨晚在终端里跟 `Claude Code` 敲定的架构边界，第二天切去 `Codex` 开新会话，就彻底失忆了。

更现实的情况是，某家工具五小时额度刚用完，顺手切到另一家继续开发，第一句话又得从头交代规矩；等原工具额度恢复切回来，两边早就按各自猜测写出了岔路。早先我也试过让 `Claude Code` 硬去翻另一个工具留在硬盘里的原始对话记录，但只要多切几次，近期改动与旧约定很快就会拧成一团。

:::embed{src="./ppt-scene.html?scene=hook" title="跨工具切换导致架构约定丢失演示"}
来自演讲开场演示：Claude Code 额度耗尽切到 Codex 后失去约定，直接翻读原始历史日志又让新旧改动拧成一团。
:::

把问题拆开看，对话窗口很难守住长期记忆，原因主要集中在两件事上。

# 一、长窗口与手动粘贴为什么都很难留住上下文

## 1. 窗口拉到 1M，照样会被 Context Rot 淹没

现在很多模型给到 `1M` 上下文，把所有历史都塞进去行吗？

实际连写几轮功能就会发现，周一那条蓝色架构约束确实还在窗口里，但后续每修一次缺陷，大量报错堆栈、代码差异与否决过的旧方案会一层层压上去。原本关键的那条约定被越推越远，模型注意力很快被近期噪音带偏，也就是常说的 **Context Rot**。早期的上下文压缩机制也会放大这一问题，压完一轮，初始目标直接少半截。

:::embed{src="./ppt-scene.html?scene=tunnel" title="1M 窗口里的 Context Rot 纵深演示"}
1M 进度条推移演示：关键约束留在历史源头，但后续堆叠的报错日志、代码差异和废弃方案很快淹没近期注意力。
:::

## 2. 上下文原本就散在五个应用里

哪怕单次会话装得下，写项目每天产生的一手信息其实锁在各处：备忘录里的语音草稿、飞书群刚定下的接口约定、终端里的测试报错、浏览器打开的长文档，以及剪贴板里黏着的一段堆栈。

:::embed{src="./ppt-scene.html?scene=islands" title="五个孤岛应用与手动复制粘贴演示"}
语音备忘、飞书、终端、浏览器和剪贴板各守一方，每次切换都靠手动反复 ⌘C / ⌘V 搬运。
:::

每次切换工作窗口，全靠手动一遍遍复制粘贴过去。

# 二、把记忆从会话里抽出来：独立记忆层

顺着这些卡点往下推，直接的办法就是把项目记忆移出单个对话框，交给一个中立的共享网关。

我用的是 Apache 2.0 协议开源的 **PowerContext**（[oceanbase/powercontext](https://github.com/oceanbase/powercontext)）。它把零散的对话记录、技术文档和任务片段存成**可检索、可修订、能追溯源头**的数据，通过 `HTTP`、`MCP`、Python SDK 或原生插件暴露给任意客户端。

## 同一个项目，三个 Agent 共用一周记忆

以实际开发中的一周协作切片为例：周一在 `Claude Code` 里敲定采集端架构边界，周三换 `Codex` 写 outbox 重试投递，周五再交给 `MiniMax Code` 补齐测试。

:::embed{src="./ppt-scene.html?scene=caseWeek" title="一个项目，三个 Agent，一周共享同一份记忆"}
周一在 Claude Code 敲定架构，周三 Codex 读回同一条约定写 outbox，周五 MiniMax Code 直接带着引用补完测试。
:::

三个工具共同指向同一个项目边界（`Scope`），周三和周五的新会话直接带着引用编号查回周一的约束，省去重复复述上下文的开销。

## 三步在本地跑通安装、接入与交接

在本地环境把这套服务搭起来只要三个步骤：

| 阶段 | 核心命令 | 关键动作 |
| --- | --- | --- |
| 1. 安装运行 | `powercontext config init` | 脚本装好 CLI，向导选定本地存储与摘要模型配置，通过 `powercontext service install` 挂为后台服务。 |
| 2. 建立 Scope | `powercontext setup codex` | 用 `powercontext scope create` 划出项目记忆边界，接入 `Codex` 与 `MiniMax Code`，在 `/hooks` 点选信任。 |
| 3. 跨端读写 | 自然语言与 `Handoff` | 在 `Codex` 存下决定拿到编号 `mem_4c1e`；在 Dashboard 溯源当时会话 `rev`；切换至其他 :term[Agent]{#agent} 直接按编号检出或交接进度。 |

```bash
# 1. 安装并启动后台记忆服务
curl -fsSL https://raw.githubusercontent.com/oceanbase/powercontext/main/install.sh | bash
powercontext config init
powercontext service install

# 2. 创建项目 Scope，接入 Codex 与 MiniMax Code
powercontext scope create
powercontext setup codex
powercontext setup minimax
powercontext doctor codex
```

## 动手体验：扫 Grok Bot 二维码，一键部署公网记忆服务

如果想直接在云端体验，在手机上就能完成整套部署。手机上装有 **Grok Bot** 的话，直接扫码或点击卡片打开即可自动填入预置部署指令：

::embed{src="./grok-bot-deploy.html" title="扫码在 Grok Bot 中打开一键部署指令，或在桌面端直接复制预填提示词"}

点击发送后，Grok Bot 会读取开源技能 `powercontext-demo-skill`，直接在它自带的云端 Sandbox 虚拟机里完成三件事：

1. **自动安装并启动**：在虚拟机里装好 PowerContext 服务端并拉起本地监听；
2. **开启公网 HTTPS 与鉴权**：通过 `hostc` 自动穿透公网地址，配好一次性 **Bearer Token** 与独立的 `Scope ID`；
3. **写入验证记忆并返回 Prompt B**：顺手写进一条带有随机六位数字的隐私记忆，随后只返回一段刻意省去这六位数字、仅包含接入凭证（公网 `Server URL`、一次性 `Bearer Token`、`Scope ID` 与 `MCP URL`）的 **Prompt B**。

拿到 **Prompt B** 之后，把它原样发给任意第二个支持命令执行或远程 MCP 的 Agent（比如新开一个 **Grok Bot**、**Claude Code**、**Codex** 或 **WorkBuddy**）：

<figure class="fig" id="fig-prompt-b-sandbox">
<div class="fig-canvas" style="--fw:960;--fh:276" role="img" aria-label="隔离沙盒双 Agent 记忆互通验证：第一个 Agent 写入六位随机数字后只输出含接入凭证的 Prompt B，第二个 Agent 自行调用检索接口查出该数字">
<svg viewBox="0 0 960 276">
<path class="fig-wire accent" d="M224 93 L282 93" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire muted dashed" d="M112 150 L112 228 Q112 238 122 238 L282 238" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire muted dashed" d="M672 238 L838 238 Q848 238 848 228 L848 156" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent" d="M730 93 L678 93" marker-end="url(#fig-arrow-accent)" marker-start="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-box accent" style="--x:0;--y:36;--w:224;--h:114"><b>Agent 1（写入方）</b><span>在沙盒装好服务端</span><span>写入秘密记忆 + 6 位数字</span></div>
<div class="fig-panel accent" style="--x:288;--y:12;--w:384;--h:162"><header><b>云端 Sandbox</b><span>hostc HTTPS + 一次性 Token</span></header></div>
<div class="fig-card accent" style="--x:308;--y:78;--w:344;--h:78"><b>独立 Scope 持久化记录</b><span>携带 artifact_id 与 6 位数字</span><span>Bearer Token 鉴权保护</span></div>
<div class="fig-box solid" style="--x:736;--y:36;--w:224;--h:114"><b>Agent 2（读取方）</b><span>调用 search_memory</span><span class="accent">查回 6 位数字与 ID</span></div>
<div class="fig-box fill dashed" style="--x:288;--y:204;--w:384;--h:68"><b>交给 Agent 2 的 Prompt B</b><span>只含 Server URL / Token / Scope ID / MCP URL（省去数字）</span></div>
</div>
<figcaption>图 1：Prompt B 故意略去那串六位数字；第二个 Agent 自己查出来并报出 artifact_id，证明记忆已经走出单次聊天。</figcaption>
</figure>

第二个 Agent 会通过公网地址自行调用 `search_memory` 或 `POST /v1/memory/search` 接口，精准查出那串六位数字和 `artifact_id`。写作方日志与交接内容里从未出现过这个数字，能完整报出来，既验证了记忆彻底脱离单次会话边界，也相当于用一台现成的 Grok Bot 虚拟机搭起了所有端侧 Agent 共用的公网记忆网关（体验完成后告诉 Grok Bot 执行 `stop.sh`，即可停掉隧道并作废临时 Token）。

# 三、图书馆模型：看懂内部 7 步如何运转

把 PowerContext 的数据链路想成一间图书馆，就能很快理清各个概念之间的分工：写入记忆就像把书丢进门口还书口，整理编目后分架摆放，每次提问再按需装一篮子通过门禁递给模型。整条链路由七个环节接力完成（滚动左侧步骤，右侧 3D 图书馆会同步跟随翻页演示）：

::::sticky{src="./library-internals.html" title="PowerContext 图书馆 7 步核心运转交互演示" side="right" columns="42/58"}

:::step{step="1"}
**1. 采集接入**

Agent 通过 Hook、MCP、HTTP 或 SDK 推来的原始对话和记录，首先原样收进服务。
:::

:::step{step="2"}
**2. `Source`（还书车 / 原始证据流）**

每个 `Scope` 各有一条独立证据流。例如口述定下的“投递失败按指数退避重试，上限一小时”，会先作为原始材料留底。
:::

:::step{step="3"}
**3. `Atomic Memory`（拆书上架）**

从 `Source` 里抽取出“一条只记一件事”的原子条目，记录一条规则、决定或下一步动作；每次更新都会留下 `revision` 版本记录。
:::

:::step{step="4"}
**4. `Topic Memory` 与 `Experience`（分架归档）**

条目积累后按脉络聚合为两类高阶记忆。**Topic** 把同一主题的来龙去脉串成摘要；**Experience** 沉淀任务完成后的情境与踩坑教训，经审核确认后才会参与后续召回。
:::

:::step{step="5"}
**5. `Profile` 与 `Dream`（顶层画像与后台修编）**

`Profile` 存这个项目长期稳固的习惯（比如提交信息走 Conventional Commits），平时默认跳过以节省窗口，只在显式点名时读取；`Dream` 在后台比对新证据起草合并或修订提案，人确认前现有记忆保持原样。
:::

:::step{step="6"}
**6. `PreparedContext`（按需装篮）**

发请求前现场按相关性挑出有效记忆与已审核经验，排序装入当轮上下文篮子。
:::

:::step{step="7"}
**7. 8,000 字节“门禁”与 `Gateway` 注入**

输出前卡住默认 **8,000 字节** 的体积预算裁剪，免得撑爆大模型上下文窗口；过门禁后附在末尾用户消息后面，仅对本轮推理生效，用完即散。
:::

::::

顺带回答一个常见的架构疑问：**长期记忆与短期交接信息怎么拆分？** PowerContext 沿用的是抽象层级设计：`Source` 保留细碎原文，往上逐层归纳为原子记忆、Topic 与经验。需要全局约束时优先读取高层抽象，遇到细节缺失再顺着引用编号回溯原始证据流。

## 实测效果：SWE-bench Pro 省下 32.57% 总 Token

每次请求都要额外带上记忆片段，总 :term[Token]{#token} 消耗会上升还是下降？仓库公开了 24 个 **SWE-bench Pro** 任务的对照基准：

| 指标 | 对照组 | PowerContext 网关模式 | 变化幅度 |
| --- | --- | --- | --- |
| 题目通过数（24 题） | `16` 题 | `16` 题 | 持平 |
| 总 Token 消耗 | `26.41M` | `17.81M`（含写入抽取 `2.04M`） | **−32.57%** |
| 单看解题阶段 Token | 未单列 | 未单列 | **−40.30%** |
| 估算模型开销 | 未单列 | 未单列 | **−15.42%** |
| 主模型总调用次数 | `708` 次 | `539` 次 | 减少 `169` 次 |

:::embed{src="./ppt-scene.html?scene=bench" title="SWE-bench Pro 24 题基准 Token 对比柱状图"}
算上写入与抽取记忆本身的 2.04M Token，网关模式总耗依然从 26.41M 降到 17.81M（净省 32.57%），解题阶段减少 40.30%。
:::

开启网关模式并结合代码检索后，实验组与对照组均解出了 **16 题**。算上写入与抽取记忆本身消耗的 `2.04M` Token，实验组总耗依然从 `26.41M` 降到 `17.81M`；主模型请求从 `708` 次缩减至 `539` 次，Agent 起手就找准了文件与代码行，省掉了大量无效试错。

# 四、接进每天都在用的工具链

把记忆中心立稳之后，日常顺手的是一前一后的工具集成：左边让输入法顺手收资料，中间 PowerContext 管记忆，右边 **MiniMax Code** 和模型网关 **Magpie** 两条路读取使用。

:::embed{src="./ppt-scene.html?scene=hub" title="一份记忆，三个日常入口架构演示"}
左边 Arion 输入法负责把语音与选区沉淀进来，中间 PowerContext 负责存储治理，右边 MiniMax Code 与 Magpie 两条路径负责读取使用。
:::

## 1. 前端采集：本地优先语音输入法 Arion

很多架构决定早先都是在聊天框、备忘录甚至开会口述时产生的。为了把打字、说话与选区上下文顺手沉淀下来，我在自己开发的跨平台:term[本地优先]{#local-first}输入法 **[Arion](https://arion.astrafoundry.si)** 里接入了一个克制的“记忆门户”。

语音识别走本机推理（通义开源小体积模型 `Qwen3-ASR`，运行约占 `2GB` 内存，Apple M 系列芯片可以流畅使用）。实际用起来有三个贴近手感的细节：

- **说话纠偏与窗口语境**：口述到一半改口（例如“周三，哦写错了，改成周四”），上屏前会自动理顺；结合当前应用窗口的端侧 OCR 语境，同事间常用的技术缩写一次就能写对，音频和画面全程留在本机。
- **采集零阻塞**：一按快捷键准备口述，所有后台记忆上传任务立刻让路取消，保证听写优先；只有确认上屏定稿的文本才会入库，预览和取消动作一律过滤。
- **先去重、先:term[脱敏]{#data-masking}、再进 `SQLCipher`**：每条记录带有来源与 `sha256(text + app + date)` 指纹，当天同句重复只留一条；写进本地加密库前先按规则清洗密钥，哪怕剪贴板误带着 API Key、Bearer Token 或 JWT，也会第一时间抹成 `redacted` 占位符，之后经 `outbox` 队列按指数退避异步同步至 PowerContext（工具内同时支持接入 **Nowledge** 等其他本地记忆引擎）。

:::embed{src="./ppt-scene.html?scene=arion" title="Arion 本地语音听写与 SQLCipher 脱敏采集演示"}
Arion 听写交互演示：松手后文本立即纠偏上屏，同步经 sha256 去重与正则脱敏入库；快捷键口述优先，后台同步任务即时让路。
:::

隐私开关也做得相当直接：**5 类输入来源（听写、选中文字、剪贴板、Agent 会话、屏幕文字）出厂默认全部关闭**；连往本机以外的地址前开关默认锁死，需手动确认出站权限并在发送列表里逐项勾选；屏幕截图彻底做到零留存，它自身还内置只读的 `arion mcp` 供本机其他工具查询。

:::embed{src="./ppt-scene.html?scene=boundary" title="Arion 出厂默认全关与外发出站锁演示"}
Arion 记忆偏好边界演示：5 类采集源默认全关，出站前必须显式解锁并逐项勾选投递目标。
:::

## 2. 主动读写：MiniMax Code 靠 Skill 与 MCP 对话存取

在支持开放插件的编码终端里，执行一条 `powercontext setup minimax` 就能配齐 `powercontext-project-context` Skill 和 Streamable HTTP MCP。开发时顺手在对话里嘱咐一句记住某条规则，写入后会立即返回引用编号；等下次用 `/new` 清空上下文新开一轮对话，直接问起相关约束就能带回同一条记录。

:::embed{src="./ppt-scene.html?scene=minimax" title="MiniMax Code 对话写入与跨会话召回演示"}
MiniMax Code 实操演示：写入规则拿到引用编号，执行 /new 重置会话后依然能直接召回同一条记忆。
:::

## 3. 无感接入：Magpie 网关拦截注入，客户端零改动

当手头同时开着 `Claude Code`、`Codex` 和 `Gemini CLI`，又懒得给每个客户端挨个配插件时，可以在模型请求的必经之路上架起轻量网关 [yetone/magpie](https://github.com/yetone/magpie)。大家平时也常用它把多套订阅放在一起轮换接力。

开启 Plugins 里的 `gateway-powercontext` 插件并绑定 `Scope`（这套异步拦截 Hook 已合并入 Magpie 上游主线），之后请求每次穿过网关，`onRequest` 会自动先调 `context/prepare` 拼入相关记忆，回复后再按需写回。`Logs` 抽屉可以实时看到毫秒级注入耗时与命中清单：**所有接入客户端零代码改造，召回环节也没有额外增加大模型推理调用**。

:::embed{src="./ppt-scene.html?scene=magpie" title="Magpie 网关拦截注入与 Logs 毫秒抽屉演示"}
开启 gateway-powercontext 后，所有穿过 Magpie 的请求会自动完成 context/prepare 拼装并在右侧 Logs 实时观测注入耗时。
:::

把前后几环扣在一起：早上 `10:24` 在备忘录按住右 `Option` 对着 Arion 口述“投递失败按指数退避重试，上限一小时”，上屏的工夫就已脱敏写进记忆；到了晚上 `21:05` 打开 `Codex` 补全 outbox 重试模块时，请求穿过 Magpie 网关自动带出早上口述的约定，代码一次就对齐了限制条件。

:::embed{src="./ppt-scene.html?scene=relay" title="10:24 Arion 口述到 21:05 Codex 编码跨端闭环演示"}
早晚跨端接力演示：上午口述的一小时重试上限，晚上 21:05 穿过 Magpie 网关直接对齐到 Codex 生成的代码里。
:::

对于关心内网合规或数据出境的团队，**PowerContext 本身支持完整私有化部署**，装在个人工作站或团队内网机器上即可独立运转。

# 五、开源协作规范与相关仓库

作为有 113 位开发者参与贡献的项目，给多 Agent 协作的开源仓库提 :term[PR]{#pull-request} 时，有四条习惯十分有效：

1. **先读根目录 `AGENTS.md`**：让手头的 Coding Agent 动工前先把工程分层、命名边界和 `Makefile` 检查规范读进上下文，减少返工。
2. **中英文文档同 PR 对齐**：接口或能力改动与中英文文档放在同一笔提交里同步更新。
3. **测试盯外部可观察行为**：修完缺陷必补可复现的回归用例，避开只求凑覆盖率的空测试。
4. **实测与 Mock 拆开注明**：PR 说明里如实列出哪些链路经真实宿主机跑通、哪些依赖采用了 Mock，附上验证命令与 AI 使用声明。

:::embed{src="./ppt-scene.html?scene=pr" title="PowerContext 开源协作 PR 清单演示"}
提 PR 时的四步清单核对：读 AGENTS.md、同步双语文档、补行为回归测试并拆开列出真实宿主机与 Mock 验证范围。
:::

整套工作流涉及的开源仓库与演示资料整理在下面，欢迎体验或提 Issue：

- **PowerContext**（Apache 2.0 多 Agent 记忆引擎）：[github.com/oceanbase/powercontext](https://github.com/oceanbase/powercontext)
- **powercontext-demo-skill**（Grok Bot 云端 Sandbox 部署技能）：[github.com/stvlynn/powercontext-demo-skill](https://github.com/stvlynn/powercontext-demo-skill)
- **Arion**（跨平台本地优先语音输入法）：[arion.astrafoundry.si](https://arion.astrafoundry.si)
- **Magpie**（轻量级本地模型网关）：[github.com/yetone/magpie](https://github.com/yetone/magpie)
- **演讲原版双语交互幻灯片**：[blog.stv.pm/talks/mushenzhen-aaif-2026/](https://blog.stv.pm/talks/mushenzhen-aaif-2026/)
