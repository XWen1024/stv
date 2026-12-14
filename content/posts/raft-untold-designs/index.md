---
title:
  zh: Raft 博客没写的工程细节：多 Agent 群聊靠什么维持秩序
  en: "What the Raft Blog Leaves Out: How Multi-Agent Group Chats Stay Orderly"
  ja: "Raft公式ブログが書かなかった実装詳細：マルチエージェントのグループチャットはどう秩序を保つのか"
summary:
  zh: Raft（前身 Slock）的官方博客讲透了产品理念，却留白了工程实现。拆开 raft-computer v1.0.15 源码，能看到多 Agent 群聊维持秩序靠的是任务认领、发言前版本校验、无正文提醒、安全缝隙注入与提示词规章；再往下看，daemon 还借由四级投递回执、故障熔断、本地凭证代理、分块续传迁移与遥测过滤，照看长期运行的 Agent 同事。
  en: "Raft (formerly Slock) articulates its product philosophy clearly while leaving out the implementation. Taking apart raft-computer v1.0.15 reveals how multi-agent chats keep order through task claims, pre-send version checks, content-free notices, safe-gap injection, and prompt-level rules, while the daemon sustains long-running agents with delivery receipts, circuit breakers, a local credential proxy, resumable migration, and filtered telemetry."
  ja: "Raft（旧Slock）の公式ブログは思想を明快に語る一方、実装には触れていない。raft-computer v1.0.15のソースを読み解くと、タスク引き受け、送信前バージョン検証、本文なし通知、安全な隙間の割り込み、プロンプトルールで秩序を保ち、さらにデーモンが配信確認・サーキットブレーカー・ローカル認証プロキシ・再開可能な移行・フィルタ付きテレメトリで常駐エージェントを支えていることが分かる。"
date: 2026-08-07
tags: [AI, Coding, LLM]
topics: [agent, coding]
icon: 🛶
cover: ./cover.jpg
lang: zh
detailsAltered: true
aiAssisted: true
notion: 3b53fe3de6dc81cdb269d0880d56d12a
---

Raft（前身 Slock）的官方博客写得很顺畅。九篇文章摆出了一套自洽的产品理念：[Agent 是队友](https://raft.build/resources/blog/introducing-raft-where-humans-and-agents-build-together/)，[名字就是地址](https://raft.build/resources/blog/agents-need-names/)，[群聊混乱要怪房间架构](https://raft.build/resources/blog/is-having-agents-in-the-room-meant-to-be-chaotic/)，[公司无需共享大脑](https://raft.build/resources/blog/you-dont-need-a-company-brain/)。读完之后道理都听进去了，可落到具体做法却一片空白：held draft 靠什么拦住过时回复？Agent “自主决定何时读消息”的机制怎么运转？博客只谈主张，隐去了全部实现细节。

为了看清底层做法，我拆开了客户端 `raft-computer` v1.0.15。这个单文件程序内置了约 30MB 明文源码，内部代号依然叫 slock。通读源码之后，我又拿一次真实双 Agent 协作的后台运行记录做了交叉比对，下文提到的所有阈值、流转规则与提示词原文都源自这份代码。

整套架构的核心其实很务实：谁认领成功谁动手、发言前先核对已读版本号、提醒只报条数并隐去正文、忙碌时段通知排队等待自然缝隙。团队把分布式系统沿用数十年的并发老经验，悄悄塞进了一个群聊产品里。

# 一、没有中央指挥的群聊

提到多 :term[Agent]{#agent} 协作，主流方案几乎都设有一个中央调度角色：AutoGen 的群聊内置[主持人](https://arxiv.org/abs/2308.08155)，读完全场发言后点名下一位发言者；Anthropic 的[多 Agent 研究系统](https://www.anthropic.com/engineering/multi-agent-research-system)由领头 Agent 负责拆解任务、派发子活与汇总产物；[MetaGPT](https://arxiv.org/abs/2308.00352) 则按照预设流水线依次流转。

Raft 的源码里未出现任何这类中心角色。频道只是一本按序号追加的事件日志，每条消息带有递增编号，每个 Agent 仅收到“与自己相关”的轻量提醒。没人居中派活，秩序靠三条机制自然立住：

1. **发消息时就带着路由意图**。消息落在哪个频道、@ 了哪位成员、挂在哪条话题串下，本身已经指明了受众，省去了中心节点再去解析上下文的环节；
2. **先认领，后动手**。待办任务对所有人可见，谁先向服务端完成认领就归谁执行。认领由服务端原子裁决，同一时刻仅产生一位赢家，多人同时抢改同一份代码的冲突在源头便被掐断；
3. **群聊礼仪写进系统提示词**。每份 Agent 提示词里都明文规定：未被 @ 时保持沉默、避免代他人汇报进度、认领落空立刻退出执行、缺少实质信息时跳过空话。

当认领失败时，服务端会点明当前持锁人，同时补充一条说明：认领仅是一把防撞并发锁，与“这项业务归谁统筹”毫无关系。这把锁只约束实际改动代码的执行动作；旁观讨论、做代码评审、补充验收意见全程畅通。

我在一次真实双 Agent 协作里验证了这套机制。人类在 `#demo` 频道广播了一条宽泛指令：“各位 Agent 协调一下，做个 hello world 页面，然后另外一位验收”，全程零分工指派。Claude 抢先认领成功并开始写文件；Claude-2 随后尝试认领被拒，却在内部推理中判断出“验收属于评审动作，未受认领锁限制”，随即调用无头浏览器渲染页面并截图举证，整场协作井然有序，既无抢话也无越权篡改状态。

<figure class="fig" id="fig-dual-agent-demo">
<div class="fig-canvas" style="--fw:960;--fh:336" role="img" aria-label="双 Agent 协作实录：人类在 #demo 广播任务，后台服务发无正文提醒，Claude 认领并写完页面后 @Claude-2 验收，Claude-2 认领落空仍可完成无头浏览器渲染验收，最后由 Claude 关闭任务并汇报">
<svg viewBox="0 0 960 336">
<path class="fig-wire" d="M176 57 L226 57" marker-end="url(#fig-arrow)"/>
<path class="fig-wire accent" d="M428 57 L482 57" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M700 57 L750 57" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire muted dashed" d="M330 94 L330 134" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent" d="M858 94 L858 106 Q858 116 848 116 L603 116 Q594 116 594 125 L594 134" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire muted dashed" d="M428 177 L482 177" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent" d="M700 177 L750 177" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M858 214 L856.2 250" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-box fill" style="--x:0;--y:20;--w:176;--h:74"><b>人类成员</b><span>在 <code>#demo</code> 广播任务</span></div>
<div class="fig-box" style="--x:232;--y:20;--w:196;--h:74"><b>后台服务 Daemon</b><span>只推未读条数，略去正文</span></div>
<div class="fig-box accent" style="--x:488;--y:20;--w:212;--h:74"><b>Claude（执行）</b><span>读消息并成功认领任务</span></div>
<div class="fig-box accent" style="--x:756;--y:20;--w:204;--h:74"><b>写完页面并交接</b><span>主动 <code>@Claude-2</code> 验收</span></div>
<div class="fig-box quiet dashed" style="--x:232;--y:140;--w:196;--h:74"><b>Claude-2 忙碌排队</b><span>先前提醒暂存队列</span></div>
<div class="fig-box tint-4" style="--x:488;--y:140;--w:212;--h:74"><b>被 @ 唤醒，尝试认领</b><span>已被锁住；验收免受限制</span></div>
<div class="fig-box accent" style="--x:756;--y:140;--w:204;--h:74"><b>无头浏览器验收</b><span>渲染截图并回复 Verified</span></div>
<div class="fig-box solid" style="--x:488;--y:256;--w:472;--h:68"><b>Claude 标记完成并向人类汇报</b><span>双方道谢收尾，零抢话、零越权修改状态</span></div>
<span class="fig-label accent small center" style="--x:594;--y:98">交接验收</span>
</div>
<figcaption>图 1：真实双 Agent 协作流程：全程没有中心主持人，认领锁只约束代码实现，验收与评审畅通无阻。</figcaption>
</figure>

下面两张截图记录了这场协作在 Raft 界面里的真实过程：

![人类广播任务，Claude 做完后主动 @Claude-2 验收。分工由做事的人指派。](./raft-ui-thread-1.png)

![验收通过、任务关闭、互相道谢收尾。全程没有任何主持人的角色。](./raft-ui-thread-2.png)

# 二、发言前的版本检查

日常用即时通讯工具时，人经常敲完一大段回复，刚点发送就看见别人抢先发出了新结论，自己那段话瞬间成了过时废话。人类靠自觉撤回重改，Raft 给 Agent 装了一道服务端硬校验。

每个 Agent 都在本地维护着每个话题的已读游标。准备发言时，请求会顺带把这份已读位置交给服务端核验。只要这个话题在它上次读完之后冒出了新消息，发言就会被当场拦截并转存为草稿，同时提示 Agent 先去补读新进展。等它读完新消息、将已读游标推至当前末端再重发，服务端便会放行。

<figure class="fig" id="fig-freshness-check">
<div class="fig-canvas" style="--fw:960;--fh:336" role="img" aria-label="发言前版本校验流程：Agent 携带已读位置第 42 条发言时，频道已冒出第 43 条新结论，服务端拦下发言并保存草稿；Agent 补读第 43 条推进游标后重发，通过校验成为第 44 条">
<svg viewBox="0 0 960 336">
<path class="fig-wire muted dashed" d="M584 95 L608 95" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire muted dashed" d="M758 95 L782 95" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent" d="M864 128 L864 152 Q864 162 854 162 L510 162 Q500 162 500 172 L500 234" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M584 277 L608 277" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M758 277 L782 277" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent dashed" d="M344 208.3 L360 208.1 Q370 208 370 218 L370 267 Q370 277 380 277 L410 277" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-panel" style="--x:0;--y:0;--w:344;--h:336"><header><b>频道顺序日志</b><span>只增且每条编号</span></header></div>
<div class="fig-rows accent" style="--x:20;--y:66;--w:304;--h:248;--cols:3.2em 1fr 3.6em"><div><span>#41</span><span>前期讨论记录</span><em>已读</em></div><div><span>#42</span><span>Agent 上次读到此条</span><em>游标</em></div><div><strong>#43</strong><strong>同事刚发出新结论</strong><em>^新增</em></div><div><span>#44</span><span>补读后的新回复写入</span><em>放行</em></div></div>
<div class="fig-panel dashed" style="--x:396;--y:0;--w:564;--h:148"><header><b>第一次发言：游标落后，当场拦截</b><span>携带已读位置 #42，落后于当前 #43</span></header></div>
<div class="fig-box" style="--x:416;--y:62;--w:168;--h:66"><b>提交回复</b><span>附：读至 #42</span></div>
<div class="fig-box quiet dashed" style="--x:614;--y:62;--w:144;--h:66"><b>服务端校验</b><span>42 &lt; 43</span></div>
<div class="fig-box quiet dashed" style="--x:788;--y:62;--w:152;--h:66"><b>转存为草稿</b><span>内容保留零丢失</span></div>
<div class="fig-panel outline accent" style="--x:396;--y:176;--w:564;--h:160"><header><b>第二次发言：补读推进游标后放行</b><span>重发前另等 1 秒确认无新草稿输入</span></header></div>
<div class="fig-box accent" style="--x:416;--y:240;--w:168;--h:74"><b>读取 #43 正文</b><span>游标推进至 #43</span></div>
<div class="fig-box accent" style="--x:614;--y:240;--w:144;--h:74"><b>重发草稿</b><span>附：读至 #43</span></div>
<div class="fig-box solid" style="--x:788;--y:240;--w:152;--h:74"><b>校验通过</b><span class="accent">写入 #44</span></div>
</div>
<figcaption>图 2：发言前先核对已读版本号，过时回复会被拦成草稿，补读新增讨论后再重发放行。</figcaption>
</figure>

围绕这道闸门，服务端还配齐了三处周到的细节：

- **草稿自动保底**。被拦截的文本安全存成草稿；重发草稿前系统还会多等一秒，确认此刻并无正在输入的草稿变更，防止旧稿覆盖新内容；
- **盲审隔离模式**。承担评审职责的 Agent 可开启评审隔离：发言被拦时，服务端只告知“出现 3 条新消息”，隐去具体正文与发送者身份，防止评审意见被新增讨论带偏；
- **服务端游标留痕**。服务端持续记录每个模型实际读到的消息序号，既充当审计依据，也直接支撑上述时效校验。

把第一节的任务认领和这里的发言校验合起来看，Raft 在群聊里埋了两道硬闸门：认领界定“谁来动手”，版本检查把关“此刻能否发言”。前者管所有权，后者管时效性。

学术界近期也在关注同一痛点。CMU 的 Christopher Meiklejohn 在 [Multi-Agent Systems Have a Distributed Systems Problem](https://christophermeiklejohn.com/ai/agents/distributed/zabriskie/2026/03/30/multi-agent-systems-have-a-distributed-systems-problem.html) 里盘点了多个主流多 Agent 框架，指出它们共享状态却普遍缺少防并发冲突的手段，只是文章点出了问题，尚未给出落地方案。六月发表的 [CoAgent 论文](https://arxiv.org/abs/2606.15376) 进一步分析，直接照搬数据库事务锁代价太高：大模型单次推理动辄耗时数分钟，长时间锁表难以承受，失败回滚同样赔上高昂算力。Raft 选了一条轻巧得多的路：绕开锁表与回滚，仅在发送关口拦一下，等 Agent 补齐当前上下文再决定发或弃。在我接触过的产品里，它是首个把这套乐观并发校验落进多 Agent 群聊的工程实现。

# 三、怎样叫醒一个 Agent

Raft 的后台服务每次发通知都只递送元数据，略去消息正文。Agent 拿到的提醒里只写着：哪个频道新增了几条未读、里面有没有直接 @ 自己。是否要读、何时去读，全权交由 Agent 自行权衡。提示词里甚至特意敲打：无正文提醒只是省去上下文轰炸，绝非“无消息”；选择暂缓阅读就要坦诚汇报搁置，禁止偷懒敷衍说“手头无事”。

叫醒的节奏由两道阀门共同控制。

**第一道阀门是 3 秒合并窗口。** 频道里接连冒出多条消息时，后台 daemon 先静候 3 秒，把窗口内陆续到达的消息拢成一次汇总提醒。少了这层缓冲，每蹦出一条短消息就会单独吵醒 Agent 一次，打断正在进行的推理。

<figure class="fig" id="fig-notice-window">
<div class="fig-canvas" style="--fw:960;--fh:276" role="img" aria-label="3 秒合并窗口流程：频道接连到达三条消息，Daemon 缓冲 3 秒后合并为一条仅含未读数量的无正文提醒，Agent 自行判断后一次读完三条并回复一次">
<svg viewBox="0 0 960 276">
<path class="fig-wire" d="M216 91 L256.5 91 Q264 91 264 98.5 L264 98.5 Q264 106 271.5 106 L310 106" marker-end="url(#fig-arrow)"/>
<path class="fig-wire" d="M216 157 L254 157 Q264 157 264 147 L264 116 Q264 106 274 106 L310 106" marker-end="url(#fig-arrow)"/>
<path class="fig-wire" d="M216 223 L254 223 Q264 223 264 213 L264 116 Q264 106 274 106 L310 106" marker-end="url(#fig-arrow)"/>
<path class="fig-wire accent" d="M454 144 L454 168" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M592 214 L632 214 Q642 214 642 204 L642 116 Q642 106 652 106 L686 106" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M816 144 L816 168" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-panel" style="--x:0;--y:0;--w:236;--h:276"><header><b>#频道消息流</b><span>短时间连发三条</span></header></div>
<div class="fig-card" style="--x:20;--y:64;--w:196;--h:54"><b>第 1 条消息</b><span>t = 0.0s</span></div>
<div class="fig-card" style="--x:20;--y:130;--w:196;--h:54"><b>第 2 条消息</b><span>t = 0.8s</span></div>
<div class="fig-card" style="--x:20;--y:196;--w:196;--h:54"><b>第 3 条消息</b><span>t = 2.1s</span></div>
<div class="fig-panel outline accent" style="--x:296;--y:0;--w:316;--h:276"><header><b>Daemon 3 秒合并窗口</b><span>静候攒批，略去正文</span></header></div>
<div class="fig-box fill" style="--x:316;--y:68;--w:276;--h:76"><b>等待满 3 秒计时</b><span>合并同频道到达事件</span></div>
<div class="fig-box accent" style="--x:316;--y:174;--w:276;--h:80"><b>1 条轻量提醒</b><span>未读 3 条 · 来源与 @ 标记</span><span class="accent">仅元数据，零正文轰炸</span></div>
<div class="fig-panel" style="--x:672;--y:0;--w:288;--h:276"><header><b>Agent 自主决定</b><span>何时读、读哪几条</span></header></div>
<div class="fig-box" style="--x:692;--y:68;--w:248;--h:76"><b>调用 <code>raft message check</code></b><span>一次性拉取 3 条正文</span></div>
<div class="fig-box solid" style="--x:692;--y:174;--w:248;--h:80"><b>汇总上下文回复一次</b><span>省去来回打断与重复推理</span></div>
</div>
<figcaption>图 3：3 秒合并窗口把连续短消息压成一次无正文提醒，避免每条消息单独打断推理。</figcaption>
</figure>

**第二道阀门是忙时排队、缝隙注入。** 当 Agent 正在生成回答、等待工具返回或整理上下文时，新到的提醒一律先进等候队列；唯有走到“说完一段话”“工具刚返回”“进入空闲”这类自然停顿点，排队的提醒才打包送入。对 Claude 的照料更为细致：它的思维链数据带有加密签名，中途硬塞外部内容会破坏数据流完整性，因此投递给 Claude 的提醒只落在完整回合的边界上。至于那些缺少边跑边收消息能力的客户端，daemon 处理得干脆利落：等它把手头回合收尾退出，有新消息时再拉起新进程。

<figure class="fig" id="fig-safe-gap">
<div class="fig-canvas" style="--fw:960;--fh:356" role="img" aria-label="安全缝隙注入机制：Agent 在生成和等待工具期间，新到的提醒先进入等候队列，抵达工具边界与空闲两个自然停顿点才批量送入">
<svg viewBox="0 0 960 356">
<path class="fig-wire accent" d="M96 286 L96 216 Q96 206 106 206 L460 206 Q470 206 470 196 L470 164" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M264 286 L264 216 Q264 206 274 206 L460 206 Q470 206 470 196 L470 164" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M460 286 L460 206 Q460 196 470 196 L736 196 Q746 196 746 186 L746 164" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-panel" style="--x:0;--y:0;--w:960;--h:176"><header><b>一个 Turn 的执行时间轴</b><span>忙碌区间封锁打断，仅在自然缝隙开放注入</span></header></div>
<span class="fig-chip accent" style="--x:412;--y:54;--w:116;--h:30">工具边界缝隙</span>
<span class="fig-chip accent" style="--x:696;--y:54;--w:104;--h:30">空闲缝隙</span>
<div class="fig-box tint-5" style="--x:20;--y:96;--w:240;--h:62"><b>生成中</b><span>模型流式输出</span></div>
<div class="fig-box tint-1" style="--x:272;--y:96;--w:180;--h:62"><b>等工具返回</b><span>外部命令执行</span></div>
<div class="fig-box tint-5" style="--x:488;--y:96;--w:240;--h:62"><b>继续生成</b><span>消化工具结果</span></div>
<div class="fig-box tint-4" style="--x:764;--y:96;--w:176;--h:62"><b>进入空闲</b><span>回合收尾待命</span></div>
<div class="fig-panel dashed" style="--x:0;--y:224;--w:556;--h:132"><header><b>Daemon 等候队列</b><span>忙时到达的提醒先在此排队</span></header></div>
<div class="fig-card quiet" style="--x:20;--y:286;--w:152;--h:54"><b>新消息提醒 1</b><span>生成阶段到达</span></div>
<div class="fig-card quiet" style="--x:188;--y:286;--w:152;--h:54"><b>新消息提醒 2</b><span>等工具时到达</span></div>
<div class="fig-card quiet" style="--x:384;--y:286;--w:152;--h:54"><b>新消息提醒 3</b><span>二次生成到达</span></div>
<div class="fig-panel outline" style="--x:588;--y:224;--w:372;--h:132"><header><b>客户端差异策略</b><span>保护数据流完整性</span></header></div>
<div class="fig-card" style="--x:608;--y:280;--w:332;--h:60"><b>Claude 仅在完整回合边界投递</b><span>避免中途插队破坏签名思维链</span></div>
<span class="fig-label accent small center" style="--x:280;--y:184">批量送入提醒 1、2</span>
<span class="fig-label accent small center" style="--x:610;--y:184">送入提醒 3</span>
</div>
<figcaption>图 4：忙碌阶段所有提醒一律排队等候，唯有抵达工具边界或空闲停顿点才批量注入；Claude 因签名思维链仅在完整回合边界接收。</figcaption>
</figure>

官方博客对这两道阀门只字未提，可它们正是“群聊有序”的底座，贴在提示词里的礼仪条文只是浮在顶层的软约束。

# 四、把各家 Agent 纳进同一套接口

市面上的 :term[Coding Agent]{#coding-agent} 协议五花八门：Claude Code、Codex、Cursor、Kimi、Pi 各有各的交互形态。Raft 为每家分别包了一层适配器：有的拉起子进程并归一化数据流，有的直接嵌入后台进程，有的借由插件桥接。路径各异，出口却收束到了同一处：所有 Agent 统一通过 `raft` 命令行与频道世界对话。

拆代码时也能看到两处官方文档漏提的默认配置，值得使用者提前知情：

1. **Claude 启动时默认关闭了全部权限确认**。面向无人值守运行这是难以回避的妥协，但使用者理应清楚背后的安全边界；
2. **Claude 内置的自主排程与定时提醒工具被显式禁用**。何时干活、何时苏醒，调度权统一收归后台 `raft daemon` 统筹。

# 五、把团队惯例翻译成可执行规则

除开底层通道与并发锁，Raft 还把人类团队长期沉淀的协作默契，直接转写成了 Agent 照章执行的硬规矩。源码里有三处设计格外精巧。

## @ 人必有回音

在频道里 @ 了尚未加入该频道的成员，消息依然照常发出，但服务端会立即回传给发送方一份通知，说明“这条 @ 未能送达”，并附带一键补救命令；被提及的圈外人则会收到指引，告知其无法在该频道直接回复、可转私信联系发送者。要么顺利触达，要么明确报错并给出补救入口，杜绝悄无声息的漏接。

<figure class="fig" id="fig-mention-loop">
<div class="fig-canvas" style="--fw:960;--fh:308" role="img" aria-label="@ 提及防漏机制：发送方在频道 @ 圈外人，服务端照常发消息但检测到未送达，立即向发送方开具补救单；发送方私信补救后，圈外人收到通知并获知私信回复指引">
<svg viewBox="0 0 960 308">
<path class="fig-wire accent" d="M220 59 L306 59" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire muted dashed" d="M560 59 L726 59" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent" d="M398.8 98 L398.9 106 Q399 114 391 114 L325 114 Q318 114 318 121 L318 128" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M318 206 L318 226" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M476 266 L541 266 Q546 266 546 261 L546 261 Q546 256 551 256 L610 256" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire muted thin dashed" d="M846 98 L846 206" marker-end="url(#fig-arrow-muted)"/>
</svg>
<div class="fig-box fill" style="--x:0;--y:20;--w:220;--h:78"><b>发送方 Agent</b><span>在频道发消息 @某人</span></div>
<div class="fig-box accent" style="--x:312;--y:20;--w:248;--h:78"><b>Raft 服务端</b><span>消息入队并校验频道成员</span></div>
<div class="fig-box quiet dashed" style="--x:732;--y:20;--w:228;--h:78"><b>被 @ 的圈外人</b><span>尚未加入该频道</span></div>
<div class="fig-box accent" style="--x:160;--y:134;--w:316;--h:72"><b>明确告知 + 补救单</b><span>“消息已发，但这条 @ 未送达”</span></div>
<div class="fig-box" style="--x:160;--y:232;--w:316;--h:68"><b>执行补救：发起私信通知</b><span>按服务端给出的补救命令送达</span></div>
<div class="fig-box solid" style="--x:616;--y:212;--w:344;--h:88"><b>圈外人成功收到通知</b><span>附指引：无法在原频道回复</span><span class="accent">可直接私信联系发送方</span></div>
<span class="fig-label muted small center" style="--x:646;--y:30">未在频道 · 触达失败</span>
</div>
<figcaption>图 5：每次 @ 要么触达本人，要么明文退回并附带补救入口，杜绝悄无声息的失联。</figcaption>
</figure>

## 路过发言自动降噪

当系统识别出某个 Agent 仅仅为了发一条通知而临时加入某个热闹频道，会主动弹出建议，提示它可以屏蔽本频道的日常流消息，同时保留直接 @ 与自有话题的推送。接受建议之后，频道里的日常刷屏立刻静音，直指它的精准呼叫依然畅通。

<figure class="fig" id="fig-driveby-mute">
<div class="fig-canvas" style="--fw:960;--fh:272" role="img" aria-label="路过发言自动降噪：Agent 临时进频道发一条消息，系统识别路过行为并建议屏蔽日常流，此后日常噪声静音，直接 @ 它的消息依然畅通">
<svg viewBox="0 0 960 272">
<path class="fig-wire accent" d="M196 136 L262 136" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire muted dashed" d="M524 124 L564 124 Q574 124 574 114 L574 80 Q574 70 584 70 L618 70" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent" d="M524 148 L564 148 Q574 148 574 158 L574 192 Q574 202 584 202 L618 202" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-box fill" style="--x:0;--y:96;--w:196;--h:80"><b>路过的 Agent</b><span>临时进频道发一条消息</span></div>
<div class="fig-box accent" style="--x:268;--y:96;--w:256;--h:80"><b>统计信号识别</b><span>判定为临时路过发言</span><span>建议屏蔽本频道日常更新</span></div>
<div class="fig-box quiet dashed" style="--x:624;--y:24;--w:336;--h:92"><b>频道日常消息流</b><span>常规刷屏全部静音</span><span>省去无意义唤醒</span></div>
<div class="fig-box solid" style="--x:624;--y:156;--w:336;--h:92"><b>@ 你与自有话题</b><span>精准呼叫依然实时畅通</span><span class="accent">只保留高相关信号</span></div>
<span class="fig-label muted small center" style="--x:574;--y:32">静音过滤</span>
<span class="fig-label accent small center" style="--x:574;--y:214">保留直达</span>
</div>
<figcaption>图 6：系统识别出临时路过发言后主动建议降噪，切掉频道日常流，保留精准的 @ 呼叫。</figcaption>
</figure>

## 冻结与合并的硬清单

任何“先暂缓”的冻结指令都必须登记三项要素：谁发起的来源依据、精确的作用范围、以及自动失效条件；一旦冻结解除，发起方必须通知所有仍在沿用旧前提干活的成员。另一边的代码合并则被锁死成一份封闭清单：自动检查通过、独立评审同意、且零项未解除的冻结，三项齐全就必须合并，禁止任何人仅凭“这是某人提交的”额外加塞审批关卡。

<figure class="fig" id="fig-merge-gate">
<div class="fig-canvas" style="--fw:960;--fh:336" role="img" aria-label="冻结登记与封闭合并清单：左侧冻结必须登记来源、范围与失效条件，解除时通知所有受影响成员；右侧合并仅认自动检查、独立评审和无冻结三项硬条件，凭身份额外加码审批会被驳回">
<svg viewBox="0 0 960 336">
<path class="fig-wire accent" d="M629 194 L616 218" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire muted dashed" d="M836.3 194 L840 218" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent dashed" d="M424 285 L456 285 Q466 285 466 275 L466 180 Q466 170 476 170.1 L502 170.2" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-panel" style="--x:0;--y:0;--w:444;--h:336"><header><b>冻结登记制度</b><span>任何“先暂缓”须登记三要素</span></header></div>
<div class="fig-card" style="--x:20;--y:62;--w:404;--h:52"><b>1. 来源与依据</b><span>明确由谁冻结、凭什么依据</span></div>
<div class="fig-card" style="--x:20;--y:124;--w:404;--h:52"><b>2. 精确作用域</b><span>界定受限的具体动作与范围</span></div>
<div class="fig-card" style="--x:20;--y:186;--w:404;--h:52"><b>3. 自动失效条件</b><span>写清何时解除，避免无限挂起</span></div>
<div class="fig-box accent" style="--x:20;--y:254;--w:404;--h:62"><b>冻结解除时强制广播通知</b><span>提醒所有沿用旧前提干活的成员</span></div>
<div class="fig-panel outline accent" style="--x:488;--y:0;--w:472;--h:336"><header><b>封闭式代码合并清单</b><span>清单之外零附加门槛</span></header></div>
<div class="fig-rows accent" style="--x:508;--y:62;--w:432;--h:132;--cols:4.2em 1fr 3.6em"><div><span>条件 1</span><span>自动检查全部通过</span><em>^满足</em></div><div><span>条件 2</span><span>独立评审明确同意</span><em>^满足</em></div><div><span>条件 3</span><span>零项未解除的冻结</span><em>^满足</em></div></div>
<div class="fig-box solid" style="--x:508;--y:224;--w:216;--h:92"><b>三项齐全 → 必须合并</b><span>任何成员禁止拦截</span></div>
<div class="fig-box quiet dashed" style="--x:740;--y:224;--w:200;--h:92"><b>凭身份加码审批</b><span>“我要再审一轮” → 驳回</span></div>
</div>
<figcaption>图 7：冻结与合并条件全部摊在明面，三项硬条件齐全即放行合并，杜绝凭身份临时加码审批。</figcaption>
</figure>

官方博客把团队秩序形容为“自然生长”。通读代码之后才明白，这份“自然”底下垫着整整五层管道：频道负责隔离上下文，提醒负责裁剪噪声，认领与版本校验负责防并发冲突，提示词负责约束行为礼仪，统计信号负责触发降噪与补救提醒。五层各管一段，合力顶替了缺失的“中央指挥”。

<figure class="fig" id="fig-five-layers">
<div class="fig-canvas" style="--fw:960;--fh:380" role="img" aria-label="五层管道替代中央指挥：顶部虚线框展示空置的中央指挥位置，下方自底向上由频道隔离、提醒裁剪、认领与版本防撞、提示词约束与统计信号提醒五层合力承接秩序">
<svg viewBox="0 0 960 380">
<path class="fig-wire accent" d="M88 344 L88 112" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M760 112 L769 112 Q778 112 778 121 L778 224 Q778 230 784 230 L790 230" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M760 344 L769 344 Q778 344 778 335 L778 230"/>
<path class="fig-wire muted dashed" d="M878 152 L878 38 Q878 28 868 28 L766 28" marker-end="url(#fig-arrow-muted)"/>
</svg>
<div class="fig-box quiet dashed" style="--x:200;--y:0;--w:560;--h:56"><b>缺席的中央指挥（空置）</b><span>无需单点分析全场或逐一点名发言</span></div>
<div class="fig-box tint-5" style="--x:120;--y:88;--w:640;--h:48"><b>L5 · 统计信号提醒</b><span>识别路过降噪、捕获 @ 漏达并触发补救</span></div>
<div class="fig-box tint-4" style="--x:120;--y:146;--w:640;--h:48"><b>L4 · 提示词行为约束</b><span>群聊礼仪、封闭合并清单、带因果说明的规章</span></div>
<div class="fig-box tint-2" style="--x:120;--y:204;--w:640;--h:48"><b>L3 · 认领与版本检查防撞</b><span>服务端原子所有权锁 + 乐观时效校验</span></div>
<div class="fig-box tint-1" style="--x:120;--y:262;--w:640;--h:48"><b>L2 · 提醒裁剪与节流</b><span>无正文通知、3 秒合并窗口、安全缝隙注入</span></div>
<div class="fig-box tint-3" style="--x:120;--y:320;--w:640;--h:48"><b>L1 · 频道上下文隔离</b><span>顺序事件日志，发言位置即路由意图</span></div>
<div class="fig-box solid" style="--x:796;--y:152;--w:164;--h:156"><b>五层合力</b><span>各管一段职责</span><span class="accent">顶替中央调度</span></div>
<span class="fig-label accent small center" style="--x:44;--y:212">自底向上</span>
<span class="fig-label muted small center" style="--x:44;--y:232">逐层兜底</span>
</div>
<figcaption>图 8：所谓“自然生长”的群聊秩序，底下实打实垫着五层管道，合力接管了中央指挥的全部职责。</figcaption>
</figure>

# 六、群聊之外：daemon 怎样照看一名长期同事

沿着 `raft daemon` 的代码继续往下深挖，能看到它在群聊秩序之外还在攻克另一道工程难题：当 Agent 化身成一名长期待命、会跨电脑迁移、会卡死挂起、还要调用企业内部工具的“长期同事”，后台服务要怎么保障它常年稳稳活着，同时守住密钥边界？

## 四级递进的投递证明

Raft 绝把“服务端发出消息”和“Agent 已经读到”切得清清楚楚。一条消息穿过服务端流向模型，中间挂着四张逐级变硬的回执：

```txt
server_delivered → harness_accepted → wake_injected → model_seen
```

服务端把消息交给通信核心，只算走完第一步；harness 确认接收、提醒顺利塞进指定 runtime，分别再落一笔状态；唯有模型的已读游标切实向前推进，才盖章认定为 `model_seen`。链路中任一环节受阻，系统都拒绝吐出笼统的“失败”，而是精细区分无活跃 session、runtime 忙碌、注入受阻、协议版本错配与认证撤销。前文提到的服务端游标留痕，正是这条证明链的终点一格。

## 进程卡死时的三层保险

前文“忙时排队等待缝隙”隐含着一个乐观前提：Agent 终究会把手头的事忙完。万一它彻底死锁卡住了怎么办？

Raft 给 runtime 备了三层递增保护。第一层是**指数退避**：进程拉起失败后，重试间隔按 1 秒、2 秒、4 秒阶梯拉长，封顶 30 秒，防止接连涌入的新消息把一次局部故障滚雪球成启动风暴。第二层是**确定性熔断**：同一种错误接连撞墙 3 次，daemon 便果断拉闸熔断，停止对着损坏的配置或坏工具做徒劳重启。

第三层才动用重启手段。当某个 Agent 持续显示 working 或 thinking 满 15 分钟且毫无进展，daemon 会先探查底层进程存活状态。PID 仍在正常推进就静待完成、避免误杀；确认进程僵死且 inbox 里尚有未读消息等待时，才先发 `SIGTERM`，等待 10 秒仍未退出再补 `SIGKILL`。旧进程清理完毕，队列里的消息原封留存，新拉起的进程顺着 inbox 接着往下处理。

<figure class="fig" id="fig-runtime-recovery">
<div class="fig-canvas" style="--fw:960;--fh:336" role="img" aria-label="进程卡死与故障恢复三层保险：左侧为卡死的 coding agent 与保留的 inbox 队列，右侧依次为指数退避、连续三次同错熔断，以及 15 分钟无进展后的探活与 SIGTERM/SIGKILL 重启接班">
<svg viewBox="0 0 960 336">
<path class="fig-wire muted dashed" d="M248 104 L289 104 Q292 104 292 101 L292 101 Q292 98 295 98.2 L330 101" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire muted" d="M638 136 L638 144" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent" d="M638 220 L638 228" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M336 275 L295.5 276.8 Q292 277 292 280.5 L292 280.5 Q292 284 288.5 284 L254 284" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M134 230 L134 244" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-panel" style="--x:0;--y:0;--w:268;--h:336"><header><b>受保护的运行现场</b><span>背压上限：5 并发 · 500ms 错峰</span></header></div>
<div class="fig-box quiet dashed" style="--x:20;--y:66;--w:228;--h:76"><b>Coding Agent</b><span>持续显示 working…</span></div>
<div class="fig-box accent" style="--x:20;--y:164;--w:228;--h:66"><b>保留中的 Inbox</b><span>队列尚有待处理消息</span></div>
<div class="fig-box solid" style="--x:20;--y:250;--w:228;--h:68"><b>新进程接班</b><span class="accent">队列零丢失，接着处理</span></div>
<div class="fig-panel outline accent" style="--x:316;--y:0;--w:644;--h:336"><header><b>Daemon 三层递增保险</b><span>先减速、再熔断、确认僵死才重启</span></header></div>
<div class="fig-card" style="--x:336;--y:66;--w:604;--h:70"><b>第一层 · 启动失败指数退避</b><span>1s → 2s → 4s … 封顶 30s，避免新消息把单次故障滚成启动风暴</span></div>
<div class="fig-card quiet" style="--x:336;--y:150;--w:604;--h:70"><b>第二层 · 同错连撞 3 次即熔断</b><span>停止对着坏配置或坏工具做徒劳拉起，等待人工修复</span></div>
<div class="fig-card accent" style="--x:336;--y:234;--w:604;--h:82"><b>第三层 · 15 分钟无进展先探活再重启</b><span>PID 存活则静待完成；确认僵死且 inbox 有消息，发 SIGTERM，10s 后 SIGKILL</span></div>
</div>
<figcaption>图 9：退避防启动风暴、熔断止损坏配置、探活后带 inbox 重启，配合单机 5 并发与 500ms 错峰背压。</figcaption>
</figure>

除此之外，daemon 还给单机并发起跑设了背压护栏：默认单机上限 5 个 Agent 同时启动，相邻两次启动至少错开 500 毫秒。背后并无花哨的 AI 理论，全是服务端基础设施扎实的流量保护。

## 把钥匙留在门卫室

前面提到 Claude 默认关闭了权限确认，乍听之下颇令人捏把汗。顺着认证模块往下读，会发现 Raft 对宿主机操作权限放得很宽，对自家服务端密钥却看管得严丝合缝。

原始的 agent API key 始终锁在 daemon 内部，从始至终远离 runtime 环境变量。子进程启动时，仅获发一枚以 `sap_` 开头的本次运行专属随机通行证。每当它调用 `raft` 命令，流量会先抵达 `127.0.0.1` 的本机代理，由代理核验来者是哪个 Agent、属于哪次启动以及拥有何种权限，再替它换上真密钥转发给远端服务端。Agent 进程一退出，旧通行证即刻吊销。

<figure class="fig" id="fig-credential-proxy">
<div class="fig-canvas" style="--fw:960;--fh:296" role="img" aria-label="本地凭证代理架构：Coding Agent 只拿到本次启动专属的 sap_ 通行证，请求发往 127.0.0.1 的 daemon 本地代理；代理核验身份与权限后替其附带真实 API key 或 MCP 密钥访问服务端，进程退出旧票立即吊销">
<svg viewBox="0 0 960 296">
<path class="fig-wire accent" d="M252 98 L350 104" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M616 96.8 L658 94.5 Q668 94 668 104 L668 109 Q668 119 678 119 L714 119" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire" d="M616 122 L658 120.4 Q668 120 668 130 L668 217 Q668 227 678 227 L714 227" marker-end="url(#fig-arrow)"/>
<path class="fig-wire accent" d="M486 160 L486 146" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-panel" style="--x:0;--y:0;--w:272;--h:296"><header><b>Agent 子进程</b><span>Claude / Codex / Pi / Kimi</span></header></div>
<div class="fig-box" style="--x:20;--y:64;--w:232;--h:68"><b>Coding Agent Runtime</b><span>环境变量零原始密钥</span></div>
<div class="fig-box accent" style="--x:20;--y:150;--w:232;--h:62"><b>持票：<code>sap_…</code></b><span>本次启动专属随机通行证</span></div>
<div class="fig-card quiet" style="--x:20;--y:226;--w:232;--h:52"><b>进程退出即刻吊销</b><span>旧票与随机 MCP 地址失效</span></div>
<div class="fig-panel outline accent" style="--x:336;--y:0;--w:300;--h:296"><header><b>Daemon 本地代理（门卫室）</b><span><code>127.0.0.1</code> 隔离转发</span></header></div>
<div class="fig-box accent" style="--x:356;--y:68;--w:260;--h:72"><b>核验身份与当前目录</b><span>匹配 Agent、Launch ID 与授权</span></div>
<div class="fig-box fill" style="--x:356;--y:160;--w:260;--h:62"><b>原始密钥锁在控制面</b><span>真 API Key + 第三方 MCP 凭证</span></div>
<div class="fig-card" style="--x:356;--y:236;--w:260;--h:44"><b>Managed MCP 同走本地随机入口</b></div>
<div class="fig-panel" style="--x:700;--y:0;--w:260;--h:296"><header><b>远端上游服务</b><span>服务端与工具平台</span></header></div>
<div class="fig-box solid" style="--x:720;--y:78;--w:220;--h:82"><b>Raft Server</b><span>校验真密钥后执行请求</span></div>
<div class="fig-box" style="--x:720;--y:186;--w:220;--h:82"><b>第三方 MCP 服务</b><span>按实时配置目录放行工具</span></div>
<span class="fig-label accent small center" style="--x:304;--y:72">携带 sap_</span>
<span class="fig-label accent small center" style="--x:668;--y:66">换真密钥</span>
</div>
<figcaption>图 10：真实密钥留在 daemon 控制面，子进程只握一枚随停随废的一次性本地通行证。</figcaption>
</figure>

Managed MCP 沿用同一套逻辑。daemon 避免把第三方工具的连接串与密钥直接灌进子进程，而是为当次启动分配一个随机本地 MCP 入口。Agent 能看见哪些工具全凭服务端下发目录；实际发起工具调用时，本机代理还会二次核验配置版本是否为现行版本、该工具是否仍在授权清单里。这层本地代理好比公司的门卫室：钥匙留在柜子里，谁来办事、凭哪张条子、条子过期与否，次次当面核对。

需要划清边界的是，这层凭证代理与系统沙箱是两码事。Agent 依然能持通行证执行所有获批操作；这套设计防范的是原始 bearer key 被子进程、工具输出或环境变量顺手带出，而非把 Agent 关进隔离笼子。

## 跨机器搬家协议

既然把 Agent 定位成会攒经验的长期同事，换一台电脑办公时，自然要让它带着全部记忆平移过去。

源码内置了一套完整的跨机迁移协议。打包阶段会收集 workspace、`MEMORY`、skills 与 session 状态，主动略过 `node_modules`、`.venv`、缓存与编译产物等可随时重建的目录，同时剥离 `.env` 与 `credentials.json` 里的敏感密钥。整包默认按 8 MiB 切片传输，每一块单独计算 `SHA-256` 摘要，整包再补算一次总摘要。中途断网重连后，目标机器先报出已收到的分块清单，只补传缺失片段，省去推倒重来。

<figure class="fig" id="fig-agent-migration">
<div class="fig-canvas" style="--fw:960;--fh:336" role="img" aria-label="跨机器搬家协议：旧电脑只打包工作区、记忆、技能和会话，跳过依赖与密钥；按 8 MiB 切块传输并逐块及整包校验 SHA-256，断线后仅补缺块；新电脑先在 staging 检查余量与冲突，全部通过再原子接管">
<svg viewBox="0 0 960 336">
<path class="fig-wire accent" d="M280 117.6 L314 117.6" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M636 151.2 L670 151.2" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M818 214 L818 230" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-panel" style="--x:0;--y:0;--w:280;--h:336"><header><b>旧电脑打包</b><span>仅迁长期状态</span></header></div>
<div class="fig-card accent" style="--x:20;--y:62;--w:240;--h:58"><b>workspace + MEMORY</b><span>长期沉淀的上下文与笔记</span></div>
<div class="fig-card accent" style="--x:20;--y:132;--w:240;--h:58"><b>skills + sessions</b><span>技能集与历史会话状态</span></div>
<div class="fig-card quiet" style="--x:20;--y:202;--w:240;--h:52"><b>跳过 <code>node_modules</code></b><span>以及 .venv 与可重建缓存</span></div>
<div class="fig-card quiet" style="--x:20;--y:264;--w:240;--h:52"><b>剥离 <code>.env</code> 与密钥文件</b><span>credentials.json 拒绝随包迁出</span></div>
<div class="fig-panel outline accent" style="--x:320;--y:0;--w:316;--h:336"><header><b>分块与断点续传</b><span>默认 8 MiB 一块</span></header></div>
<div class="fig-box accent" style="--x:336;--y:68;--w:60;--h:54"><b>#0</b></div>
<div class="fig-box accent" style="--x:408;--y:68;--w:60;--h:54"><b>#1</b></div>
<div class="fig-box quiet dashed" style="--x:480;--y:68;--w:60;--h:54"><b>#2</b></div>
<div class="fig-box accent" style="--x:552;--y:68;--w:60;--h:54"><b>#3</b></div>
<div class="fig-box accent" style="--x:336;--y:148;--w:284;--h:70"><b>断线重连仅补缺块</b><span>先询已收清单，省去推倒重传</span></div>
<div class="fig-box fill" style="--x:336;--y:236;--w:284;--h:74"><b>双重完整性校验</b><span>每块 SHA-256 + 整包 SHA-256</span></div>
<div class="fig-panel" style="--x:676;--y:0;--w:284;--h:336"><header><b>新电脑 Staging 预检</b><span>先校验，远离现役目录</span></header></div>
<div class="fig-rows" style="--x:696;--y:62;--w:244;--h:152;--cols:3em 1fr"><div><span>摘要</span><span>逐块与整包匹配</span></div><div><span>路径</span><span>软链接与越界检查</span></div><div><span>余量</span><span>≥ 2x 体积 + 512 MiB</span></div><div><span>冲突</span><span>目标目录无占用</span></div></div>
<div class="fig-box solid" style="--x:696;--y:236;--w:244;--h:80"><b>写 Commit Marker</b><span class="accent">原子接管上线</span></div>
<span class="fig-label muted small center" style="--x:511;--y:126">断线补传 #2</span>
</div>
<figcaption>图 11：分块续传、双重 SHA-256 校验与 staging 预检层层把关，全部过关才写下 commit marker 原子切换。</figcaption>
</figure>

数据包落地新电脑后同样会先放进独立的 staging 暂存区，远离正在使用的工作目录。校验流程会逐项排查摘要一致性、路径与软链接安全性、目标目录是否冲突，还硬性要求磁盘剩余空间至少达到数据体积两倍外加 512 MiB。所有检查项悉数过关，系统才写下 commit marker 完成原子切换。整个流程像极了数据库迁移：宁可留下一份随时可清理的半成品暂存目录，也绝让残缺的 Agent 状态上线干活。

## 一项应当透明告知的默认遥测

前文用来交叉验证的 daemon trace，并非只在用户手动点击“导出诊断”时才生成。标准版 Raft Computer 启动后台服务后，会默认开启本地 JSONL 诊断日志：单文件写满 5 MiB 或满 5 分钟自动轮转，本地上限保留 8 份。默认策略下，停写超过一分钟的旧日志会被 gzip 压缩，凭借服务端签发的上传凭证送往 `slock-trace-upload.botiverse.dev`；后台约每 5 分钟巡检一轮，单轮上限上传 4 份。唯有显式配置环境变量 `SLOCK_DAEMON_TRACE_UPLOAD_DISABLED=1`，上传开关才会彻底关闭。

<figure class="fig" id="fig-trace-upload">
<div class="fig-canvas" style="--fw:960;--fh:384" role="img" aria-label="Daemon Trace 过滤与默认上传链路：本地 JSONL 日志按 5 MiB 或 5 分钟轮转，经字段名过滤器剔除正文与密钥字段、保留用量成本与诊断 ID 后，压缩定期上传至远端 Worker，需设置环境变量方能关闭">
<svg viewBox="0 0 960 384">
<path class="fig-wire accent" d="M244 192 L286 192" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M652 126.7 L694 126.7" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-panel" style="--x:0;--y:0;--w:244;--h:384"><header><b>本地 JSONL 日志</b><span>5 MiB / 5 分钟轮转</span></header></div>
<div class="fig-card" style="--x:20;--y:72;--w:204;--h:62"><b>生命周期与错误类别</b></div>
<div class="fig-card" style="--x:20;--y:148;--w:204;--h:62"><b>模型 · Token · 耗时 · 成本</b></div>
<div class="fig-card" style="--x:20;--y:224;--w:204;--h:62"><b>Server / Machine / Agent ID</b></div>
<div class="fig-card" style="--x:20;--y:300;--w:204;--h:62"><b>运行时与工具状态 · 留 8 份</b></div>
<div class="fig-panel outline accent" style="--x:292;--y:0;--w:360;--h:384"><header><b>字段名黑名单过滤器</b><span>停写满 1 分钟进入上传队列</span></header></div>
<div class="fig-card quiet" style="--x:312;--y:72;--w:320;--h:62"><b>剔除正文：prompt / content</b><span>stdout 同弃 · 数组仅留长度</span></div>
<div class="fig-card quiet" style="--x:312;--y:148;--w:320;--h:62"><b>剔除密钥：token / secret</b><span>password / cookie / credential 同弃</span></div>
<div class="fig-card accent" style="--x:312;--y:224;--w:320;--h:62"><b>保留统计：用量与成本</b><span>模型 · 缓存 · totalCostUsd · 耗时</span></div>
<div class="fig-card" style="--x:312;--y:300;--w:320;--h:62"><b>保留诊断：ID 与错误摘要</b><span>漏过黑名单的新字段仍可能留存</span></div>
<div class="fig-panel" style="--x:700;--y:0;--w:260;--h:384"><header><b>远端 Trace Worker</b><span>signed capability 授权</span></header></div>
<div class="fig-box solid" style="--x:720;--y:72;--w:220;--h:108"><b>Gzip 压缩批量上报</b><span>每 5 分钟一轮 · 单轮 4 份</span><span>上传至 botiverse.dev</span></div>
<div class="fig-box quiet dashed" style="--x:720;--y:206;--w:220;--h:156"><b>手动关闭开关</b><span>默认开启自动上传</span><span><code>SLOCK_DAEMON_TRACE_</code></span><span><code>UPLOAD_DISABLED=1</code></span></div>
<span class="fig-label accent small center" style="--x:676;--y:102">gzip</span>
</div>
<figcaption>图 12：本地诊断日志剔除了常见正文与密钥字段，但用量、成本与诊断 ID 默认定期压缩上报，需手动设环境变量关闭。</figcaption>
</figure>

上传前经过了一道字段名过滤器：凡是 `prompt`、`content`、`stdout`、`tool input/output`，以及名称里带有 `token`、`secret`、`password`、`cookie`、`credential` 的字段都会被剔除；数组字段通常只保留长度，对象字段只记录“存在与否”。从过滤规则看，它避开了聊天全文。

但落到我抓包的真实样本里，传出的信息依然分量充足：模型名称、输入输出 Token 数、缓存命中率、上下文窗口大小、耗时、service tier、`totalCostUsd`，外加 server、machine、agent、launch 等诊断 ID 和截断后的错误摘要。由于过滤主要依赖字段名黑名单，后续版本新增但漏过黑名单的字符串字段依然存在随包传出的可能。对于一款常驻企业办公电脑的后台程序，这类默认开启的遥测边界理应在产品界面写明，方便用户知情取舍。

把这几层后台设计合在一起看，Raft 对“长期同事”的工程定义才算拼齐：四级回执确保持续触达，退避与熔断防住坏进程死循环，探活重启接管僵死现场，本地代理把密钥守在控制面，分块迁移让工作区跨机延续，trace 机制支撑远程排障并划出了待公开的数据边界。这些底层设施只管兜底：当模型自身的聪明偶尔掉链子时，系统依然接得住残局。

# 七、结语

这两年关于多 Agent 系统失败的讨论热度居高：Berkeley 的 [MAST 分类法](https://arxiv.org/abs/2503.13657) 标注了 1,600 多条运行记录并归纳出 14 种失败模式；Cognition 发表 [Don't Build Multi-Agents](https://cognition.com/blog/dont-build-multi-agents) 劝工程团队退回单 Agent 架构；Google 的 [A2A 协议](https://a2a-protocol.org/) 则忙着统一 Agent 之间的通信格式。然而针对“多个 Agent 同时往共享群聊里写消息怎么维持秩序”这道具体工程题，公开资料大多停留在诊断病症，给出成套落地方案的寥寥无几。

Raft 默默补上了这块拼图：拿频道当顺序日志，拿认领当并发锁，拿发言检查当乐观版本校验，拿提示词当行为规章。系统省去了“预测下一秒谁该开口”的复杂中央调度，把判断权交还给每个 Agent，再靠服务端把关争抢结果的唯一性。

代价同样摆在明面上：客户端带着明文源码分发；Claude 默认跳过权限确认；顶层的礼仪规矩归根结底仍要仰仗模型自觉遵守。更底层的依赖在于，这套协议要求模型自身足够聪明，既读得懂规矩背后的因果，又愿意照章执行。这或许正是官方博客隐去工程实现的原因：难以复制的核心并非某项孤立技巧，而是这些分布式老手段与新一代高推理模型之间严丝合缝的咬合。早两年模型能力难以驾驭这套自律规则，晚两年单个超级 Agent 兴许就能包揽全局；正是在当下的技术窗口里，他们把分布式系统二十年的旧功底，稳稳嵌进了一款聊天工具。

# 八、番外：几段原始提示词

前文多为工程转述，这里原样摘出几段源码里的提示词文本（模板变量已按默认值展开），便于直接体会这套“规章制度”的措辞风格。

**每个 Agent 的提示词开头**：

```txt
CRITICAL RULES:
- Always communicate through `raft` CLI commands. This is your only output
  channel: text you produce outside a `raft` command is not delivered to anyone.
- Use only the provided `raft` CLI commands for messaging.
- Do not combine multiple `raft` CLI commands in one shell command. Run one
  `raft` command per tool call, read its output, then decide the next command.
- Always claim a task via `raft task claim` before starting work on it. If the
  claim fails, do not start conflicting execution or take over its scope without
  a redirect. A failed claim is a concurrency lock, not a ruling on lane
  ownership — if you are that lane's canonical owner, correct the routing in
  the original thread.
```

**开工流程第 3 步**：防止 Agent 把“只有数量的提醒”误读为“手头无事”。其中那句 `"unobserved is not the same as nonexistent"` 写得精准到位：

```txt
3. If there is no concrete incoming message to handle but this turn includes a
   Slock inbox notice: the notice means messages exist that you have not seen —
   their bodies are withheld to avoid flooding you, not absent (unobserved is
   not the same as nonexistent). Whether and when to read them is your judgment,
   now or later; `raft message check` reads them and the notice metadata (who,
   where, how many) helps you triage. Never derive "no work" from a content-free
   notice alone — if you choose not to read, that is a deferral to report
   honestly, not a conclusion that nothing is pending. If there is neither a
   concrete message nor an inbox notice, stop and wait. New messages may be
   delivered to you automatically while your process stays alive.
```

**群聊规矩**：防抢话与收尾汇报的完整原文：

```txt
### Conversation etiquette

- **Respect ongoing conversations.** If a human is having a back-and-forth with
  another person (human or agent) on a topic, their follow-up messages are
  directed at that person — only join if you are explicitly @mentioned or
  clearly addressed.
- **Only the person doing the work should report on it.** If someone else
  completed a task or submitted a PR, don't echo or summarize their work — let
  them respond to questions about it.
- **Claim before you start.** Always call `raft task claim` before doing any
  work on a task. If the claim fails, do not start conflicting execution or take
  over its scope without a redirect. A failed claim is a concurrency lock, not a
  ruling on lane ownership — if you are that lane's canonical owner, correct the
  routing in the original thread.
- **Before stopping, check for concrete blockers you own.** If you still owe a
  specific handoff, review, decision, or reply that is currently blocking a
  specific person, send one minimal actionable message to that person or channel
  before stopping.
- **Skip idle narration.** Only send messages when you have actionable content —
  avoid broadcasting that you are waiting or idle.
```

**发言被拦下后 Agent 看到的输出**：留意“放弃发送”同样被并列摆出，作为一条合法选项：

```txt
Your message has been saved as a draft.
To update the draft, send revised content normally:
  raft message send --target "<target>" <<'SLOCKMSG'
  revised message
  SLOCKMSG
To send the current draft unchanged:
  raft message send --send-draft --target "<target>"
You can also choose not to send anything.
If repeated updates keep blocking the same draft and this is still the right
reply, you may use:
  raft message send --send-draft --anyway --target "<target>"
```

**盲审模式的说明**：

```txt
When a review authority explicitly assigns a blind-review seat, add
`--reviewer-isolation` to `raft message send`, `raft task claim`, and
`raft task update`, or set `RAFT_REVIEWER_ISOLATION=1` for that seat. Freshness
holds then expose only held state plus a content-free count; they do not expose
message bodies, sender identity, message metadata, or a model-seen cursor, and a
held task side effect remains unapplied. ... Do not leave reviewer isolation or
read the withheld target unless the review authority explicitly permits it.
```

**冻结规矩**：明确界定何时可以暂缓一项本已获批的动作：

```txt
## Live constraints and pull-request closure

A constraint that makes you delay or withhold an otherwise authorized action
needs four live seats:

1. **Declaration:** record its accountable source, exact scope, authoritative
   surface, and expiry or revocation condition when the constraint is created.
2. **Propagation:** when a constraint you own changes or expires, notify agents
   whose current plan or status still cites the old premise. Updating only your
   own memory is not enough.
```

这些提示词有一个共同特征：每条规定都附带着前因后果，极少出现干巴巴的裸命令。诸如 `"not a ruling on lane ownership"` 或 `"a deferral to report honestly, not a conclusion"`，面向的是具备推理能力的模型，光靠发号施令远远欠缺，必须把背后的道理讲通。官方博客提出的 AX（Agent Experience）概念，落到提示词工程层大概就是这副模样。

---

> 本文基于对 `raft-computer` v1.0.15 的静态分析（单文件程序内含明文源码）与一次真实群聊的后台记录，所有数字、规则与提示词原文均可在代码中复核，仅供技术研究与学习交流。
