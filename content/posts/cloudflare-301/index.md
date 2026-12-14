---
title:
  zh: Cloudflare设置301重定向，附常见问题和解决方法
  en: Setting Up 301 Redirects in Cloudflare, Plus Common Fixes
  ja: "Cloudflareで301リダイレクトを設定する方法とトラブル対策"
summary:
  zh: 用 Cloudflare 的 DNS 记录和页面规则设置 301 永久重定向：www 跳转根域名、整站更换域名，以及重定向不生效时的排查。
  en: "301 permanent redirects with Cloudflare DNS and Page Rules: www to the apex domain, moving a whole site to a new domain, and what to check when the redirect doesn't fire."
  ja: "CloudflareのDNSとPage Rulesを使った301恒久リダイレクトの設定手順。wwwからルートドメインへの転送、サイト全体のドメイン移行、反映されないときの確認ポイント。"
date: 2022-09-24
tags: [Web]
topics: [web-ops]
cover: ./cover.jpg
lang: zh
detailsAltered: true
aiAssisted: true
notion: 1343fe3de6dc803eb12ed7a860777fb2
draft: true
---

# 前言

301重定向是所有http重定向中的永久重定向(permanent redirrect)，主要用于URL变更或www转根域名时维持流量和SEO优化用

# www转根域名

打开Cloudflare的DNS解析记录，新增cname记录，如图

![cname记录](https://res.cloudinary.com/di99byu6w/image/upload/v1663948757/blog.bebebe.be/202209/Quicker_20220923_235856_hwnqpl.png)

在<b>规则</b>-<b>页面规则</b>中创建重定向规则

![重定向规则](https://res.cloudinary.com/di99byu6w/image/upload/v1663948925/blog.bebebe.be/202209/Quicker_20220924_000141_yzlafg.png)

<b>注意免费版页面规则只有3条</b>

可使用[dute.org](https://www.dute.org/httpstatus)站长工具查询301状态

![dute.org](https://res.cloudinary.com/di99byu6w/image/upload/v1663949053/blog.bebebe.be/202209/Quicker_20220924_000358_sbk7sf.png)

# 更换域名

在更换域名但URL结构不变的情况下可使用Cloudflare的页面规则完成跳转

与上条相同，仅需在页面规则处按如下填写

![重定向规则](https://res.cloudinary.com/di99byu6w/image/upload/v1663949265/blog.bebebe.be/202209/Quicker_20220924_000730_ngmpo2.png)

其中，"\*"代表任何目录，"\$1"相当于"\*"所指内容

# 常见问题

### 1、301启动失败

请检查DNS是否已添加指向新站点的cname
