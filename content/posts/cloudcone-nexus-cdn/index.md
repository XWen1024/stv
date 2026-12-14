---
title:
  zh: Cloudcone Nexus CDN 踩坑&简评
  en: "Cloudcone Nexus CDN: Pitfalls and a Quick Review"
  ja: "Cloudcone Nexus CDN 検証と簡易レビュー"
summary:
  zh: Cloudcone推出了一款价格为$4.5/年的CDN，提供5GB的月流量，支持国内直连台湾中华电信节点，体验良好，并附带WAF防护。文中列出了不同流量套餐的购买链接和价格，同时提供了速度测试的结果和部署步骤，包括如何设置源站IP和域名解析等。
  en: Cloudcone's $4.5-a-year CDN gives 5 GB a month, reaches mainland China directly through Chunghwa Telecom nodes in Taiwan, and includes a WAF. Plans and prices, speed tests, and deployment — origin IP, hostname and CNAME.
  ja: "年額4.5ドル・月間5GBのCloudcone製CDNを検証。台湾の中華電信ノード経由の直結やWAF対応、各プランの価格、速度テスト結果、オリジン設定とデプロイ手順をまとめる。"
date: 2023-06-24
tags: [Web]
topics: [web-ops]
cover: ./cover.jpg
lang: zh
detailsAltered: true
aiAssisted: true
notion: 1343fe3de6dc808b986bc4d6ae3617f2
draft: true
---

Cloudcone出了一个\$4.5/年的CDN，一个月5GB的流量，国内能直连台湾中华电信的节点，体验不错，并且有waf防护，正好把博客的小站升级一下

# 购买链接

| 套餐 | 月流量 | 价格 | |
| --- | --- | --- | --- |
| Hashtag 2023 CDN – 1 | 5 GB | \$4.5/年 | [购买链接](https://app.cloudcone.com/cdn/19/create?token=23-ww-a-5&ref=3831) |
| Hashtag 2023 CDN – 2 | 10 GB | \$8.99/年 | [购买链接](https://app.cloudcone.com/cdn/20/create?token=23-ww-a-10&ref=3831) |
| Hashtag 2023 CDN – 3 | 20 GB | \$17.99/年 | [购买链接](https://app.cloudcone.com/cdn/21/create?token=23-ww-a-20&ref=3831) |
| Hashtag 2023 CDN – 4 | 50 GB | \$44.5/年 | [购买链接](https://app.cloudcone.com/cdn/22/create?token=23-ww-a-50&ref=3831) |
| Hashtag 2023 CDN – 5 | 100 GB | \$89/年 | [购买链接](https://app.cloudcone.com/cdn/23/create?token=23-ww-a-100&ref=3831) |
| Hashtag 2023 CDN – 6 | 500 GB | \$445.5/年 | [购买链接](https://app.cloudcone.com/cdn/24/create?token=23-ww-a-500&ref=3831) |

# 速度情况

首先是ping.chinaz.com的图，可以看到基本上都全绿了

![chinaz](https://s2.loli.net/2023/06/24/WJ9qwQCIgEiUoBk.png)

以及web.dav对网站速度的打分

![web.dav](https://s2.loli.net/2023/06/24/wNtF4f3CirY29ET.png)

# 部署过程

首先在Original URL处填入源站的IP，协议建议选择AUTO，Hostname处填入站点的域名

![Original URL](https://s2.loli.net/2023/06/24/t3hGB4ZSl5OvfuY.png)

部署完成后，会在Hostname处看到让你把域名cname解析到cloudcone提供的一个域名上，按照这一步操作就完成了

在security处，你也可以设置禁止搜索引擎收录，访问密码，热链保护等等

![Security](https://s2.loli.net/2023/06/24/fslbzGJC25RM4q1.png)

waf选项处建议全部打开

![WAF](https://s2.loli.net/2023/06/24/j7KzMQ5fF9edHGo.png)
