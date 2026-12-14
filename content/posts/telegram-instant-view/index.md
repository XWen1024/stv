---
title:
  zh: Telegram Instant View即时预览适配过程记录
  en: Adding Telegram Instant View Support to a Blog
  ja: "Telegram Instant View対応の実装記録"
summary:
  zh: 为个人博客适配 Telegram Instant View 的完整过程：编写页面解析规则模板、调试排版细节并提交官方审核。
  en: How to make a site render in Telegram's Instant View — sign in to the Instant View editor, write a template of rules for your domain, then submit at least ten links for review. Templates are maintained by users, and Telegram picks the best one per site by ranking.
  ja: "個人ブログをTelegram Instant Viewに対応させる全手順。ページ解析テンプレートの作成、レイアウト調整、公式審査への提出まで。"
date: 2023-08-07
tags: [Web]
topics: [web-ops]
cover: ./cover.jpg
lang: zh
detailsAltered: true
aiAssisted: true
notion: 1343fe3de6dc8018bf7ed47dadb0d872
---

Telegram有个即时预览的功能，可以以阅读格式的页面形式加载网页，减少加载不必要的内容

Telegram自己的Blog，以及主流内容平台（比如wikipedia, Medium, 知乎都有人做了适配）

![Telegram Blog](https://s2.loli.net/2023/08/27/b2C6M4Q8FXsISf3.png)

![页面适配后](https://s2.loli.net/2023/08/27/TbQ3i6FsEfgBoaj.png)

![页面适配前](https://s2.loli.net/2023/08/27/EaRi8dGc3Ol4syP.png)

但直到今天一番研究才知道适配工作要在instant view上面写规则，并且提交审核

这个工作可以说基本上由用户维护，官方通过排名的方式来选择每个网站最好的Instant View模板，也有2017和2019年的Contest Winner做参考

# Step 1. 登录Instant View

使用自己的Telegram账号登录 [https://instantview.telegram.org/](https://instantview.telegram.org/) 即可进入Instant View

打开来的第一页就是官方文档，写的很详细

如果能看懂官方的文档并且有一定网页基础的话，基本上是可以直接写了

# Step 2. 写规则

点击<b>My Template</b>创建新模板

输入域名并回车即可进入模板编辑页面

随便点一篇博客的文章即可开始编辑规则

![编辑页面](https://s2.loli.net/2023/08/27/6MZoXm2pF3l7DNR.png)

本站用的规则如下：

（该规则参考了[Moe2333的文章内容](https://moe23333.vercel.app/posts/telegram-instant-view)）

```txt
~version: "2.1"
?path: /archives/.+
body: //article
title: header//h1
author: "Steven Lynn"
published_date: //time
@split_parent: //p/img
@split_parent: //blockquote/img
@remove: //div[has-class("nx-flex")]
@remove: //small[contains(@style,"margin-top")]
@remove: //img[ends-with(@src, ".svg")]
```

解释如下：

`~version: "2.1"`

设置版本为2.1,可以使用最新的Instant View功能

`?path: /archives/.+`

只有路径匹配/archives/开头的页面才应用后续规则

`body: //article`

设置文章正文内容为`<article>`标签中的内容

`title: header//h1`

设置标题为`<header>`标签中的第一个`<h1>`

`author: "Steven Lynn"`

固定设置作者为Steven Lynn

`published_date: //time`

从`<time>`标签中读取发布时间

`@split_parent: //p/img`

如果`<p>`内有图片,则拆分成两个`<p>`标签

`@remove: //div[has-class("nx-flex")]`

删除class为nx-flex的`<div>`

`@remove: //small[contains(@style,"margin-top")]`

删除样式包含margin-top的`<small>`

`@remove: //img[ends-with(@src, ".svg")]`

删除图片源地址以.svg结尾的`<img>`

# Step3. 提交审核

如果你希望站点能够应用这个规则，则需要提交同域名下不同路径的至少10个链接（实测需要11个）并且要全部通过编译

<s>当然也有不通过编译的情况，直接换一篇文章就行</s>

之后回到<b>My Templates</b>页面就可以看到<b>Submit</b>按钮亮了，就可以提交审核了

![Submit](https://s2.loli.net/2023/08/27/PfJGtDqWyNbFsxI.png)

在通过审核之前，你也可以通过Telegram的固定链接来预览Instant View效果

在编辑页面右上角的<b>View In Telegram</b>即可查看
