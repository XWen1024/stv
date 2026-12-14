---
title:
  zh: AI 时代，开源产品的商业化之路
  en: Monetizing Open Source in the AI Era
  ja: "AI時代におけるオープンソース製品の商業化の道"
summary:
  zh: AI 让代码不再稀缺，“开源、免费”也不再构成差异。开源产品要靠什么收费、如何面对大厂：判明并承接真实需求，把系统送进生产，为业务结果负责，并把每一次交付沉淀为持续转动的商业飞轮与难以复现的壁垒。
  en: "When AI makes code abundant, “open source and free” stops being a differentiator. What open-source products can charge for, and how they stand up to big tech: find and own real demand, get systems into production, take responsibility for business outcomes, and turn every delivery into a flywheel and a moat that others can't copy in time."
  ja: "AIがコードをありふれたものにした今、「オープンソース・無料」は差別化にならない。何に対価をもらい、どう大手に立ち向かうか——本物の需要を見極めて本番へ届け、事業成果に責任を持ち、すべてのデリバリーをフライホイールと堀に変える戦略。"
date: 2026-11-18
tags: [AI, Essay]
topics: [product, business]
cover: ./cover.png
lang: zh
detailsAltered: true
aiAssisted: true
notion: 41c3fe3de6dc816dbe51dc950c8bafcd
---

过去十几年，开源是软件公司最有效的获客方式之一：把代码免费放出去，换来开发者的注意力、社区贡献和事实标准，再用托管服务、企业版或技术支持，把其中一部分使用者转化为付费客户。

如今，AI 能廉价地生成一切，正在动摇这套打法。软件被生产出来的速度变快之后，市场最先发生的变化是供给过剩：过去需要一个工程团队协作数周才能搭出来的原型，现在几小时就能跑通；一个开源项目刚刚走红，很快就会出现一批功能相近的替代品。<b>当代码本身不再稀缺，“开源、免费”也就不再构成差异，开源产品必须重新回答一个问题：用户凭什么为一份谁都能拿到的代码付钱？</b>

在这样的环境里，我越发确信一件事：<b>企业愿意掏钱购买的，从来不是又一个能在屏幕上顺畅演示的功能。</b>企业付费买下的，是产品团队能够判明并承接真实业务需求，能够让系统穿过组织边界进入生产环境，能够为最终的业务结果承担责任，并且把每一次交付沉淀为持续转动的:term[商业飞轮]{#flywheel}与旁人难以及时复现的壁垒。

<figure class="fig" id="fig-flywheel">
<div class="fig-canvas" style="--fw:960;--fh:320" role="img" aria-label="围绕真实业务需求转动的双环商业飞轮：左侧为产品循环，右侧为交付循环">
<svg viewBox="0 0 960 320">
<path class="fig-wire accent" d="M420 112 L420 62 Q420 52 410 52 L270 52" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M100 88 L100 118" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M100 196 L100 226" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M264 268 L410 268 Q420 268 420 258 L420 214" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire" d="M540 112 L540 62 Q540 52 550 52 L690 52" marker-end="url(#fig-arrow)"/>
<path class="fig-wire" d="M860 88 L860 118" marker-end="url(#fig-arrow)"/>
<path class="fig-wire" d="M860 196 L860 226" marker-end="url(#fig-arrow)"/>
<path class="fig-wire" d="M696 268 L550 268 Q540 268 540 258 L540 214" marker-end="url(#fig-arrow)"/>
</svg>
<div class="fig-box solid" style="--x:360;--y:112;--w:240;--h:96"><b>真实业务需求</b><span>商业飞轮的起点</span></div>
<div class="fig-box tint-1" style="--x:48;--y:16;--w:216;--h:72"><b>产品改进</b><span>打磨底层工程能力</span></div>
<div class="fig-box tint-2" style="--x:0;--y:124;--w:200;--h:72"><b>更多真实使用</b><span>嵌入日常工作流程</span></div>
<div class="fig-box fill" style="--x:48;--y:232;--w:216;--h:72"><b>一线需求反馈</b><span>高频深入业务交流</span></div>
<span class="fig-chip accent" style="--x:220;--y:144;--w:112;--h:32">产品循环</span>
<div class="fig-box fill" style="--x:696;--y:16;--w:216;--h:72"><b>业务进入与梳理</b><span>厘清核心对象与规则</span></div>
<div class="fig-box tint-4" style="--x:760;--y:124;--w:200;--h:72"><b>沉淀行业理解</b><span>积累可复用交付经验</span></div>
<div class="fig-box tint-5" style="--x:696;--y:232;--w:216;--h:72"><b>降低下次进入成本</b><span>同类客户更快落地</span></div>
<span class="fig-chip" style="--x:628;--y:144;--w:112;--h:32">交付循环</span>
</div>
<figcaption>图 1：产品循环把真实使用转化为产品改进，交付循环把每一次现场进入沉淀为下一次服务同类客户的更低成本。</figcaption>
</figure>

## Stars ≠ 留存

开发门槛大幅降低之后，注意力与实际使用之间的距离被拉大了。在开源社区里，一个新项目依靠精巧的技术概念、抓人眼球的演示视频或者有传播力的叙事，可以在几天之内收获大量 Stars；然而几个月过去，团队往往依然很难找到还在日常使用它的用户。<b>Stars 衡量的是瞬间的注意力，而不是留存下来的业务价值。</b>判断一个产品有没有持续演进的根基，要看用户会不会反复打开它，有没有在上面跑起稳定的工作负载，以及它是否已经嵌入原有的工作流程。即便是 GitHub Star 数排进前 51 的 Dify，在[融资公告](https://dify.ai/blog/dify-raises-30m-tomorrow-s-organizations-will-be-built-by-people-and-agents)里拿来说明商业进展的，也是 140 万台机器的部署量和 280 家企业客户。

<figure class="fig" id="fig-stars-retention">
<div class="fig-canvas" style="--fw:960;--fh:336" role="img" aria-label="开源项目短期 Stars 注意力与几个月后真实业务留存的对比">
<svg viewBox="0 0 960 336">
<path class="fig-wire muted dashed" d="M208 226 L208 248" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent" d="M752 226 L752 248" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire muted dashed" d="M416 286 L538 286" marker-end="url(#fig-arrow-muted)"/>
</svg>
<div class="fig-panel dashed" style="--x:0;--y:0;--w:416;--h:336"><header><b>注意力 · 几天之内</b><span>转瞬即逝的热度</span></header></div>
<div class="fig-card quiet" style="--x:24;--y:62;--w:368;--h:48"><b>精巧的技术概念</b></div>
<div class="fig-card quiet" style="--x:24;--y:120;--w:368;--h:48"><b>抓人眼球的演示视频</b></div>
<div class="fig-card quiet" style="--x:24;--y:178;--w:368;--h:48"><b>有传播力的社区叙事</b></div>
<div class="fig-box quiet dashed" style="--x:24;--y:254;--w:368;--h:64"><b>短时间收获大量 Stars</b><span>衡量的是瞬间的注意力</span></div>
<div class="fig-panel outline accent" style="--x:544;--y:0;--w:416;--h:336"><header><b>真实使用 · 几个月之后</b><span>可持续的商业根基</span></header></div>
<div class="fig-card" style="--x:568;--y:62;--w:368;--h:48"><b>用户反复打开使用</b></div>
<div class="fig-card" style="--x:568;--y:120;--w:368;--h:48"><b>跑起稳定的工作负载</b></div>
<div class="fig-card" style="--x:568;--y:178;--w:368;--h:48"><b>嵌入原有的日常工作流程</b></div>
<div class="fig-box solid" style="--x:568;--y:254;--w:368;--h:64"><b>留存下来的业务价值</b><span>产品持续演进与变现的根基</span></div>
<span class="fig-label muted small center" style="--x:480;--y:258">几个月后</span>
<span class="fig-label muted small center" style="--x:480;--y:298">很少留存</span>
</div>
<figcaption>图 2：Stars 衡量的是瞬间的注意力，产品持续演进要看几个月后仍跑在客户工作流里的真实负载。</figcaption>
</figure>

在传统软件开发周期里，高昂的研发成本本身是一道过滤器，迫使团队在写代码之前反复掂量需求是否成立。现在一个人的设想在几小时内就能变成可运行的产品，验证成本下降的同时，大量经不起日常使用的产品也随之涌现。过去的敏捷开发与:term[精益创业]{#lean-startup}强调用快速迭代去验证市场，AI 更是把产品迭代的周期从按周压缩到了按天甚至按小时。可是另一端的时间并没有被同等压缩：收集用户反馈、辨别需求真伪以及完成市场教育，依然要花费漫长的时间。软件生产速度与发现真实需求的速度之间，拉出了明显的时间差。

当代码不再稀缺，<b>稳定获取真实需求的能力就成了稀缺资产。</b>这也是开源对企业服务产品依然有价值的原因：它能充当获客渠道，帮团队提前建立技术信任，尽早接触到一线使用者。不过开源社区同样需要长期经营。哪怕用户提交到 Issue 里的需求已经过了一轮天然筛选，里面也常常混杂着由 AI 自动生成的反馈，团队依然要靠高频、深入的交流去摸清这些诉求背后的业务语境。谁能穿过表面的热闹，稳定拿到来自生产一线的真实需求，谁才算找到了商业飞轮的起点。

## 原型到生产差了十万八千里

摸到需求并做出漂亮的:term[概念验证（PoC）]{#poc}，只是万里长征的第一步。许多企业内部的 AI 项目都能顺利跑完演示，却在准备切入生产环境的那一刻停滞不前。业务人员花几天时间搭出来的应用，在汇报演示时可以相当出彩；可是一旦要接入日常业务系统，企业立刻要面对一连串棘手的问题：这套东西日常由谁维护，它有权访问哪些敏感数据，搭建它的员工离职后如何交接，一旦输出错误并造成业务损失又由谁来担责。<b>回答这些问题，往往比搭建应用本身复杂得多。</b>

<figure class="fig" id="fig-demo-to-prod">
<div class="fig-canvas" style="--fw:960;--fh:368" role="img" aria-label="从概念验证进入生产环境需要跨过的维护、权限、交接与担责四道组织门槛">
<svg viewBox="0 0 960 368">
<path class="fig-wire" d="M480 68 L480 94" marker-end="url(#fig-arrow)"/>
<path class="fig-wire accent" d="M480 244 L480 274" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-box" style="--x:260;--y:0;--w:440;--h:68"><b>概念验证（PoC）</b><span>几天搭出应用原型，汇报演示相当出彩</span></div>
<div class="fig-panel dashed accent" style="--x:0;--y:100;--w:960;--h:144"><header><b>接入日常业务系统前必须回答的四道组织门槛</b><span>多数内部 AI 项目停滞在这里</span></header></div>
<div class="fig-card" style="--x:20;--y:156;--w:216;--h:70"><b>谁来维护</b><span>日常运行由哪个团队接管</span></div>
<div class="fig-card" style="--x:254;--y:156;--w:216;--h:70"><b>数据权限</b><span>有权访问哪些敏感数据</span></div>
<div class="fig-card" style="--x:488;--y:156;--w:216;--h:70"><b>人员交接</b><span>搭建者离职后如何移交</span></div>
<div class="fig-card" style="--x:722;--y:156;--w:218;--h:70"><b>责任归属</b><span>输出出错造成损失谁担责</span></div>
<div class="fig-box solid" style="--x:180;--y:280;--w:600;--h:88"><b>纳入现有组织架构，进入生产环境</b><span>明确岗位分工、权限边界与人工接管 · 长期承担业务责任的工程确定性</span></div>
<span class="fig-label accent small" style="--x:498;--y:254">补齐评测、接管与安全审计</span>
</div>
<figcaption>图 3：从概念验证走向生产环境，回答维护、权限、交接和责任归属往往比搭建应用本身复杂得多。</figcaption>
</figure>

企业之所以能稳定运转，靠的是流程；而流程的背后是明确的岗位分工、权限边界与责任归属。任何想要进入生产环境的软件，都必须在这套严密的组织体系里找到自己的位置。<b>因此，即便 :term[Agent]{#agent} 的自主规划与决策能力已经明显增强，许多企业在落地的第一阶段，依然在运行确定性更高的 </b>:term[Workflow]{#workflow}<b>。</b>如果一个自主性很高的智能体缺乏配套的评测机制、人工接管通道与反馈闭环，它非但不能帮业务减负，反而会给现有流程增加高昂的管理成本。

企业对确定性的要求，还会顺着组织流程延伸到安全审计、供应商准入审查、私有化或混合部署方式、历史版本兼容以及长期技术支持上。采购与安全部门拿出的供应商审查清单往往很长，每一项都在考察外部系统会不会破坏企业原有的控制体系。

从工程实现上看，在一个成熟的智能体产品里，底层的模型推理与决策只占其中一部分工作量。工程团队要把大量精力投入到上下文管理、工具调用稳定性、细粒度权限控制、长周期状态维护以及异常处理机制上。这些底层工程能力在几分钟的产品演示里缺乏表现力，却是真正产生价值的部分，直接决定了系统进入生产环境后的实际表现。LangChain 的开源框架让人很快就能搭出智能体，但真正成为现金流的 [LangSmith](https://www.langchain.com/blog/series-b) 卖的正是可观测、评测和部署这些生产环节的能力，他们也依靠 LangSmith 的业务在近期拿下了3亿美元的 C 轮融资。

<b>企业采购时看的是能够被纳入现有组织架构、并且能长期承担业务责任的工程确定性。</b>

## 免费向左，收费向右

既然基础代码与表面功能变得容易获得，企业究竟还在为哪一层能力买单？对于一线的个人开发者或业务搭建者来说，构建工具是否顺手、扩展性好不好、交互体验流不流畅，是他们更在意的事；但对于手握预算的管理者与采购决策者而言，工作空间隔离、细粒度权限管理、离职账号回收、操作安全审计、:term[服务等级协议（SLA）]{#sla}以及原厂官方支持，才具备直接的采购价值。<b>面对同一个产品，一线使用者与采购决策者的价值尺度可以相差甚远。</b>

这种错位构成了许多企业级产品的商业化逻辑：<b>用免费或低门槛的构建能力，让企业内部的开发者和业务先锋先用起来；再用商业化的管控能力，帮助企业管理者把已经在部门里自发生长出来的使用行为纳入统一治理。</b>

不过对做产品的团队来说是充满拉扯的。企业级治理能力需要持续的重投入，安全合规认证、老版本维护与客户支持，会占去团队追逐技术前沿的时间。如果商业化启动得过早，团队的研发精力会被存量客户的交付与维护牢牢拖住，产品在开发者社区里的竞争力就会随之减弱；可如果商业化启动得过晚，持续的资金消耗与外部预期又会先把团队压住。<b>团队必须在底层技术周期、社区自然增长与商业变现收入之间，找准切入的窗口。</b>

当软件生产的:term[边际成本]{#marginal-cost}不断下降，单纯的功能模块必然面临愈发激烈的价格竞争。在这样的市场格局下，<b>团队持续迭代产品的工程能力、配套的专业服务、在长期维护中建立起来的客户信任，以及敢于对业务结果承担责任的意愿</b>，是企业签下付款合同的核心依据。

## 服务即生意

企业既然要求对业务结果负责，采购的内容就很难只停留在标准化软件许可证上。过去，软件公司与服务公司的分工相对清楚：软件公司把通用管理方法论做成标准产品，服务公司则负责理解客户需求、做实施配置与定制交付。如今软件开发的成本大幅降低，那些有明确业务目标的企业，更有条件去做出贴合自身独特流程的系统；过去为了迁就标准软件而被迫妥协的一部分流程，现在具备了重新设计的可能。当写代码的门槛退居次席，对业务本身的深度理解反而变得更要紧。这正是企业愿意为专业服务付费的原因：<b>他们购买的往往不是又一个可安装的软件功能，而是有人能帮他们把复杂的内部业务彻底说清楚，并把它做成一套可稳定运转的系统。</b>Red Hat 早就证明过这一点：Linux 的代码谁都能下载，企业照样为它的订阅与支持付费。

拿企业级智能体的交付来说，一次相对完整的实施通常要分三步走。第一步是通过深入的业务访谈，帮企业建立起清晰的:term[业务本体（Ontology）]{#ontology}，也就是厘清企业内部究竟有哪些核心对象、对象之间存在怎样的关联关系、它们各自承载着哪些业务规则。第二步是把这些抽象出来的业务对象，与企业现有的数据仓库、CRM、ERP 等业务系统连接起来。等这两步扎实走完，第三步才进入具体智能体的搭建。在实际交付中，最后一步往往已经相对轻松，<b>最繁重、最复杂的工作量都集中在前两步。</b>因为那要求实施团队理解企业日常实际如何运转，并把这种理解转化成 AI 可以准确访问和安全操作的信息结构。

<figure class="fig" id="fig-ontology-steps">
<div class="fig-canvas" style="--fw:960;--fh:296" role="img" aria-label="企业智能体交付三步流程：建立业务本体、连接业务系统、搭建具体智能体">
<svg viewBox="0 0 960 296">
<path class="fig-wire accent" d="M298 93 L332 93" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire" d="M636 148 L674 148" marker-end="url(#fig-arrow)"/>
</svg>
<div class="fig-panel accent" style="--x:0;--y:0;--w:636;--h:296"><header><b>前两步：最繁重、最复杂的交付工作量</b><span>理解企业实际运转，转化为 AI 可准确访问的信息结构</span></header></div>
<div class="fig-box accent" style="--x:20;--y:64;--w:278;--h:58"><b>1. 建立业务本体</b><span>Ontology 业务建模</span></div>
<div class="fig-card" style="--x:20;--y:134;--w:278;--h:42"><span>厘清核心业务对象</span></div>
<div class="fig-card" style="--x:20;--y:184;--w:278;--h:42"><span>梳理对象之间的关联</span></div>
<div class="fig-card" style="--x:20;--y:234;--w:278;--h:42"><span>定义各自承载的业务规则</span></div>
<div class="fig-box accent" style="--x:338;--y:64;--w:278;--h:58"><b>2. 连接业务系统</b><span>Connect 数据打通</span></div>
<div class="fig-card" style="--x:338;--y:134;--w:278;--h:42"><span>对接企业数据仓库</span></div>
<div class="fig-card" style="--x:338;--y:184;--w:278;--h:42"><span>打通 CRM 客户系统</span></div>
<div class="fig-card" style="--x:338;--y:234;--w:278;--h:42"><span>接入 ERP 资源系统</span></div>
<div class="fig-panel outline" style="--x:680;--y:0;--w:280;--h:296"><header><b>第三步：水到渠成</b><span>前两步扎实走完之后</span></header></div>
<div class="fig-box solid" style="--x:700;--y:96;--w:240;--h:144"><b>3. 搭建具体智能体</b><span>站在清晰的业务本体与安全的数据连接之上，快速交付场景应用</span></div>
</div>
<figcaption>图 4：企业智能体实施分为业务本体建模、连接存量系统与搭建智能体三步，最繁重的工作量集中在前两步。</figcaption>
</figure>

在这个过程里，服务公司长期积累的行业理解、业务建模方法、复杂数据连接能力，以及大量经过真实生产环境验证的交付经验，会变得更值钱。过去这些经验很难直接复制，要靠标准软件去做规模化分销；现在，其中<b>一部分经验可以通过智能体进入具体的业务场景，并按不同客户的现状做快速调整</b>。

产品与服务的边界因此变得模糊：有足够业务理解的服务团队，可以借助新工具更快地生产出适合客户的产品；而拥有大量行业经验的产品团队，也可以往下承接原先偏人工的交付服务。无论出身哪一端，双方最终都要回答同一个问题：怎样以合理的综合成本，解决客户的实际业务问题。

商业飞轮在这里表现为：每一次认真的业务进入与梳理，都会沉淀为可复用的行业理解与交付能力，进而降低下一次进入同类客户的成本。

## 卖 token？还是卖成果？

系统跑进生产环境、服务也交付完毕之后，企业管理层紧接着就会重新衡量价值与投入产出。很多企业在推进 AI 落地时，习惯用那些容易从后台直接统计出来的指标来衡量进展，比如员工使用率、:term[Token]{#token} 消耗量、内部创建的智能体数量或者上线的应用总数。<b>这些数字固然能说明普及程度，却很难单独说明实际业务收益。</b>一家拥有大量智能体的企业，日常进入生产环境的可能只有少量；一个消耗大量 Token 的业务部门，底下的员工也许正花费更多的时间去检查和修正模型生成的内容。

更值得企业盯紧的，是能与日常业务活动直接联系起来的指标：

- 任务完成率：系统成功跑完了多少个有明确业务目标的任务。
- 人工接管率：在任务自动执行的过程中，需要一线员工介入和修正错误的频率。
- 单次成功结果成本：把底层的模型推理、基础设施、人工审核以及失败重试的损耗全部算进去，企业为了拿到一次有效结果，实际付出了多少综合支出。
- 业务收益：这些交付出来的结果，最终为企业带来了多少收入增长、成本节约或效率提升。

在这些指标里，<b>单次成功结果成本是</b>值得关注的：

企业在早期验证某个场景时，往往会先用能力强的模型确认整条业务链路；进入规模化运行后，团队再通过模型替换、上下文优化以及任务拆分，把单次执行的综合成本打下来。这<b>类似于工业生产里的原材料，产品团队需要在价格、性能、稳定与合规之间持续寻找平衡。</b>当市面上不同产品都能交出相近的业务结果时，<b>用更低成本、更稳定的质量持续交付</b>。

传统企业软件按席位或功能模块收费的前提是供应商提供工具，客户自己使用工具并获得业务收益。当智能体可以独立完成某项业务任务时，供应商就有机会直接参与结果交付，定价模式也可以随之变化。<b>我们可以从产品的自主性，以及业务结果是否容易归到这个产品上两个维度</b>，将计价方式划分为四种组合：

<figure class="fig" id="fig-pricing-matrix">
<div class="fig-canvas" style="--fw:960;--fh:340" role="img" aria-label="按产品自主性与业务结果可归因性划分的四种计价方式矩阵">
<svg viewBox="0 0 960 340">
<path class="fig-wire muted" d="M64 300 L64 12" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire muted" d="M64 300 L948 300" marker-end="url(#fig-arrow-muted)"/>
</svg>
<span class="fig-label muted small center" style="--x:32;--y:16">高</span>
<span class="fig-label muted small center" style="--x:32;--y:272">低</span>
<span class="fig-label strong small center" style="--x:28;--y:148">自主性</span>
<span class="fig-label muted small center" style="--x:292;--y:314">低可归因性</span>
<span class="fig-label strong small center" style="--x:732;--y:314">高可归因性</span>
<div class="fig-box start fill" style="--x:88;--y:12;--w:416;--h:130"><b>按用量收费 · 自动执行形态</b><span>自主执行大量任务，实际贡献难单独剥离</span><span>按 API 调用或 Token 计费 · 执行成本在客户</span></div>
<div class="fig-box start solid" style="--x:528;--y:12;--w:416;--h:130"><b>按结果收费 · 结果交付形态</b><span>自主完成任务，交付的业务结果可清楚核验</span><span class="accent">只为有效业务结果付费 · 供应商分担失败成本</span></div>
<div class="fig-box start" style="--x:88;--y:156;--w:416;--h:130"><b>按席位收费 · 辅助工具形态</b><span>人使用工具工作，收益难直接归因到工具本身</span><span>沿用传统软件订阅 · 收益风险主要在客户</span></div>
<div class="fig-box start accent" style="--x:528;--y:156;--w:416;--h:130"><b>混合计费 · 专项提效形态</b><span>辅助人工执行，阶段性结果容易归因与核验</span><span>基础订阅 + 结果奖励 · 买卖双方共担风险</span></div>
</div>
<figcaption>图 5：按自主性与可归因性划分的四种计价形态；越往右上角走，供应商分担的结果责任越重。</figcaption>
</figure>

| 组合类型 | 自主性维度 | 可归因性维度 | 对应计价方式 |
| --- | --- | --- | --- |
| 辅助工具形态 | 低自主性 | 低可归因性 | 按席位收费 |
| 专项提效形态 | 低自主性 | 高可归因性 | 混合计费 |
| 自动执行形态 | 高自主性 | 低可归因性 | 按用量收费 |
| 结果交付形态 | 高自主性 | 高可归因性 | 按结果收费 |

- 当产品自主性较低、业务收益也很难直接归因到工具本身时，沿用传统的按席位收费仍然合理。
- 当产品自主性较低但结果容易归因核验时，适合采用基础订阅加结果奖励的混合计费。
- 当智能体已经能够自主执行大量任务，但它的实际业务贡献难以单独剥离衡量时，按 API 调用或 Token 用量收费更容易落地。
- 只有当智能体能够自主完成任务，并且交付的业务结果能被清楚验证时，按结果收费才具备落地的条件。按结果收费意味着供应商要<b>对自己系统的执行能力有足够把握，并且分担任务执行失败带来的成本</b>。<b>可以是一个很有潜力的演进方向，但它的适用范围仍然取决于具体业务场景有多成熟。</b>

## 客户的预算是怎么来的

计价一旦开始与业务结果挂钩，企业内部为这款产品买单的预算来源就可能随之变化。<b>如果只把 AI 产品看成新一代企业软件，它主要面对的仍然是企业原有的 IT 预算。</b>可一旦它跨过单纯的工具属性，开始直接承担具体的业务活动，对应的预算池就会向外扩展。

<figure class="fig" id="fig-budget-expansion">
<div class="fig-canvas" style="--fw:960;--fh:316" role="img" aria-label="AI 产品从原有 IT 软件预算向人力与业务运营预算扩展的路径">
<svg viewBox="0 0 960 316">
<path class="fig-wire accent" d="M280 102 L394 102" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M436 270 L498 270" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-box fill" style="--x:0;--y:20;--w:280;--h:164"><b>原有 IT 预算</b><span>把 AI 产品当成新一代软件工具</span><span>受限于传统软件采购额度</span></div>
<div class="fig-panel outline accent" style="--x:400;--y:0;--w:560;--h:204"><header><b>人力与日常业务运营预算</b><span>取决于产品是否切实接手具体业务</span></header></div>
<div class="fig-card" style="--x:420;--y:62;--w:250;--h:56"><b>客户服务</b><span>一线会话与工单处理</span></div>
<div class="fig-card" style="--x:690;--y:62;--w:250;--h:56"><b>销售支持</b><span>线索跟进与方案准备</span></div>
<div class="fig-card" style="--x:420;--y:130;--w:250;--h:56"><b>流程外包（BPO）</b><span>批量审核与单据流转</span></div>
<div class="fig-card" style="--x:690;--y:130;--w:250;--h:56"><b>财务与项目运营</b><span>对账核算与进度跟踪</span></div>
<span class="fig-label accent small center" style="--x:340;--y:74">接手业务活动</span>
<span class="fig-label muted small center" style="--x:340;--y:114">预算池向外扩展</span>
<div class="fig-panel" style="--x:0;--y:224;--w:960;--h:92"></div>
<div class="fig-card quiet" style="--x:20;--y:240;--w:416;--h:60"><b>过去买客服软件</b><span>企业仍需自己招募、培训客服团队并承担工资</span></div>
<div class="fig-card accent" style="--x:504;--y:240;--w:436;--h:60"><b>现在引入客服智能体</b><span>直接接手一部分客服业务，参与人力与运营预算</span></div>
</div>
<figcaption>图 6：只有当产品跨过单纯的工具属性、直接接手具体业务活动时，预算来源才会从 IT 部门扩展到人力与业务运营池。</figcaption>
</figure>

拿客服场景来说，企业过去购买一套客服软件之后，通常还要自己招募和培训客服团队，并持续承担人员工资与日常管理费用；如果现在有一家公司能够借助智能体直接接手其中一部分客服业务，它就有机会去参与原先属于人力资源和日常业务运营的预算。类似的变化同样可能出现在销售支持、流程外包、财务运营以及项目管理等领域。<b>预算来源的可能扩大，完全取决于产品是否切实接手了具体的业务活动。</b>

## 未来：智能体成为客户

当更多垂直领域的业务活动被封装成可独立运转的服务，产品所面对的使用者与采用者本身也会发生变化。这也是垂直智能体值得关注的原因。一个通用的个人助手虽然可以理解用户意图、调用常规工具并协调任务执行，但在具体的行业场景里，它仍然要访问专有的行业数据、专业工具和深层业务能力。

未来很可能出现大量专门负责某一类业务任务的业务智能体，它们各自带有深厚的行业知识、专有数据访问能力与服务体系，并通过相对标准的方式被个人助手或企业智能体调用。

在这种协作结构下，<b>一个智能体也可以成为另一家公司的直接客户。</b>

<figure class="fig" id="fig-b2a-stack">
<div class="fig-canvas" style="--fw:960;--fh:360" role="img" aria-label="通用个人助手与企业智能体通过 B2A 接口层调用垂直业务智能体的三层架构">
<svg viewBox="0 0 960 360">
<path class="fig-wire accent" d="M250 72 L250 98" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M710 72 L710 98" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M250 206 L250 232" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M710 206 L710 232" marker-end="url(#fig-arrow-accent)"/>
</svg>
<div class="fig-box" style="--x:60;--y:0;--w:380;--h:72"><b>通用个人助手</b><span>理解用户意图、调用常规工具、协调日常任务</span></div>
<div class="fig-box" style="--x:520;--y:0;--w:380;--h:72"><b>企业内部智能体</b><span>嵌入组织架构与企业内部业务流程</span></div>
<div class="fig-panel dashed accent" style="--x:0;--y:104;--w:960;--h:102"><header><b>面向智能体的接口层（B2A · Business to Agent）</b><span>决定产品能否被其他智能体顺利发现、理解、调用与信任</span></header></div>
<span class="fig-chip accent" style="--x:20;--y:158;--w:168;--h:34">结构化官网</span>
<span class="fig-chip accent" style="--x:208;--y:158;--w:168;--h:34">机器可读文档</span>
<span class="fig-chip accent" style="--x:396;--y:158;--w:168;--h:34">标准服务接口</span>
<span class="fig-chip accent" style="--x:584;--y:158;--w:168;--h:34">透明价格体系</span>
<span class="fig-chip accent" style="--x:772;--y:158;--w:168;--h:34">调用信用机制</span>
<div class="fig-panel outline" style="--x:0;--y:238;--w:960;--h:122"><header><b>垂直业务智能体 · 专业服务提供方</b><span>沉淀深厚行业知识、专有数据访问与服务体系</span></header></div>
<div class="fig-card" style="--x:20;--y:292;--w:288;--h:52"><b>客服业务智能体</b><span>行业知识库 · 专有工单体系</span></div>
<div class="fig-card" style="--x:336;--y:292;--w:288;--h:52"><b>财务运营智能体</b><span>专有核算规则 · 合规审计</span></div>
<div class="fig-card" style="--x:652;--y:292;--w:288;--h:52"><b>销售支持智能体</b><span>深层客户数据 · 标准调用</span></div>
</div>
<figcaption>图 7：当智能体成为服务的直接采用者（B2A），垂直业务智能体需要靠机器可读的文档、标准接口与信用机制完成获客。</figcaption>
</figure>

产品团队所要考虑的获客方式，会自然延伸到如何被其他智能体顺利发现、准确理解、稳定调用和长期信任。Supabase 在今年 6 月的[融资公告](https://supabase.com/blog/series-f)里提到，平台上超过 60% 的新数据库是由某种 AI 工具创建的。过去商业世界习惯用 B2B 和 B2C 来描述商业关系；随着 AI 逐渐成为实际的服务采用者，<b>面向智能体的商业关系（:term[B2A]{#b2a}，Business to Agent）正在作为一种尚在形成中的新形态浮现出来</b>。为了适应这种采用方式，企业的官网、技术文档、服务接口、价格体系乃至信用机制，在未来都可能需要做出系统性的调整。

## 最后，创业团队如何面对大厂

看清了企业付费的深层逻辑与未来采用形态，我们就能更冷静地审视当下的应用层创业危机。随着底层模型厂商和大型科技公司不断进入应用层，通用 AI 产品的竞争正在变得异常激烈。<b>如果创业团队只是直接围绕现有的模型能力做一个通用应用，那么它好不容易建立起来的产品优势，很可能会随着底层模型升级或大厂平台功能更新而很快变薄。</b>

开源公司对这种处境并不陌生，只是过去的对手主要是云厂商。MongoDB、Elastic、HashiCorp 和 Redis 都曾为了阻止云厂商直接转售而收紧许可证，结果往往是很快出现由大厂支持的:term[分叉]{#fork}，[Elastic](https://www.elastic.co/blog/elasticsearch-is-open-source-again) 和 [Redis](https://redis.io/blog/agplv3/) 后来又加回了开源许可证。<b>许可证能划清边界，却替代不了产品本身的壁垒。</b>

但在更广阔的产业体系里，仍然存在着一些<b>需要靠长期实践去积累的能力</b>。例如，企业往往需要相对独立于单一模型厂商的中立基础设施，需要跨系统的身份管理、细粒度权限治理、长周期记忆系统、贴合自身业务的评测机制、严格的安全隔离以及清晰的数据归属保障。这些底层能力通常涉及多个异构产品与不同组织部门之间的协作，具备独立的商业价值。

与此同时，<b>垂直行业同样留有广阔的空间</b>：那些非标行业知识、深层业务关系、专有业务数据、真实生产业务环境以及长期沉淀下来的现场交付经验，都必须靠持续的行业实践一点点积累。

<figure class="fig" id="fig-durable-moat">
<div class="fig-canvas" style="--fw:960;--fh:388" role="img" aria-label="模型升级冲薄通用应用层后，中立基础设施与垂直行业积累沉淀为长期商业壁垒">
<svg viewBox="0 0 960 388">
<path class="fig-wire muted dashed" d="M480 36 L480 58" marker-end="url(#fig-arrow-muted)"/>
<path class="fig-wire accent" d="M234 298 L234 318" marker-end="url(#fig-arrow-accent)"/>
<path class="fig-wire accent" d="M726 298 L726 318" marker-end="url(#fig-arrow-accent)"/>
</svg>
<span class="fig-chip accent" style="--x:320;--y:0;--w:320;--h:36">底层模型升级 · 大厂平台功能更新</span>
<div class="fig-box quiet dashed" style="--x:0;--y:64;--w:960;--h:64"><b>围绕现有模型能力做的通用薄应用</b><span>产品优势随模型升级与大厂更新迅速变薄，修改许可证也挡不住大厂分叉</span></div>
<div class="fig-panel" style="--x:0;--y:150;--w:468;--h:148"><header><b>中立基础设施</b><span>相对独立于单一模型厂商</span></header></div>
<div class="fig-card" style="--x:16;--y:206;--w:212;--h:36"><span>跨系统身份与细粒度权限</span></div>
<div class="fig-card" style="--x:240;--y:206;--w:212;--h:36"><span>长周期记忆与业务评测</span></div>
<div class="fig-card" style="--x:16;--y:250;--w:212;--h:36"><span>严格安全隔离与数据归属</span></div>
<div class="fig-card" style="--x:240;--y:250;--w:212;--h:36"><span>多异构系统跨部门协同</span></div>
<div class="fig-panel" style="--x:492;--y:150;--w:468;--h:148"><header><b>垂直行业与区域积累</b><span>靠持续的行业实践沉淀</span></header></div>
<div class="fig-card" style="--x:508;--y:206;--w:212;--h:36"><span>非标行业知识与业务关系</span></div>
<div class="fig-card" style="--x:732;--y:206;--w:212;--h:36"><span>专有业务数据与生产环境</span></div>
<div class="fig-card" style="--x:508;--y:250;--w:212;--h:36"><span>长期沉淀的现场交付经验</span></div>
<div class="fig-card" style="--x:732;--y:250;--w:212;--h:36"><span>区域合规与本地生态整合</span></div>
<div class="fig-box solid" style="--x:0;--y:324;--w:960;--h:64"><b>留下来的商业壁垒</b><span>经过底层模型下一轮升级冲刷之后，依然值钱的能力</span></div>
</div>
<figcaption>图 8：通用薄应用容易随模型升级迅速变薄，跨系统的中立基础设施与垂直行业现场积累才能沉淀为跨周期的商业壁垒。</figcaption>
</figure>

对于有全球化目标的团队而言，<b>区域合规与本地生态整合</b>同样是关键的产品能力。不同区域市场的企业采购习惯、数据治理监管要求以及存量软件环境差异明显。一个在某一市场能够快速完成定制交付的产品，进入到另一成熟市场时，往往要先向客户证明这些定制能力具有长期稳定维护的可能。随着跨语言迁移与数据整合的工程成本不断下降，<b>先在单一区域完成深度的商业验证，再向其他市场扩张，同样可以是一条务实合理的路径</b>。

归根结底，应用层创业团队需要想清楚的核心问题是：<b>自己今天投入资源正在积累的能力，在底层模型迎来下一轮升级之后，是否仍然值钱。</b>那些经过模型升级冲刷后依然稳固的价值，才是可能留下来的商业壁垒。

模型还会继续变强，软件开发的成本也还会继续下降。将来企业或许能够以极低的成本获得按自身需求即时生成的定制软件，甚至让智能体在执行任务的过程中自行准备所需的工具。可是无论技术如何演进，企业仍然要深刻理解自身业务，仍然要协调组织内部的协作关系，仍然要在上下游之间建立信任，也仍然要有人站出来对最终的业务结果负责。<b>这些围绕业务理解、组织协调与结果担责的工作不会消失，它们会以新的形式重新获得商业价值。</b>

我们对 AI 时代开源产品商业化的理解，也应当从单纯的产品功能延伸到它所参与的整个业务过程：<b>怎样穿过喧嚣获得真实需求，怎样跨过组织门槛进入生产，怎样在企业组织里被持续采用，怎样用业务标尺衡量价值并完成风险对等的计价，怎样切入对应的业务与人力预算，以及当服务的采用者变成智能体时如何被顺利发现和信任。</b>

在这个 AI 能生成一切软件供给过剩的时代，拿到一时的 Stars 和市场关注会变得相对容易；<b>但要让企业客户持续把核心业务交给你，仍然要靠长期扎实的投入，靠商业飞轮持续转起来，靠时间建立商业壁垒。</b>
