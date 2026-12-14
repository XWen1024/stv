---
title:
  zh: 使用Cloudflare和Redis优化Typecho站点速度
  en: Speeding Up a Typecho Site with Cloudflare and Redis
  ja: "CloudflareとRedisでTypechoサイトを高速化する"
summary:
  zh: 用 Cloudflare 页面规则把全站（后台除外）缓存到 CDN，再用 TpCache 插件配合 Redis 做服务端缓存，提升 Typecho 站点的访问速度。
  en: Cache the whole site (except the admin pages) at the edge with Cloudflare Page Rules, and add server-side caching with the TpCache plugin and Redis, to make a Typecho site faster.
  ja: "CloudflareのPage Rulesで管理画面以外をCDNキャッシュし、さらにTpCacheプラグインとRedisによるサーバー側キャッシュを組み合わせてTypechoの表示速度を改善する手順。"
date: 2022-09-15
tags: [Web]
topics: [web-ops]
cover: ./cover.jpg
lang: zh
detailsAltered: true
aiAssisted: true
notion: 1343fe3de6dc80509118cdde9c161b44
draft: true
---

# 前言

站点访问速度是影响SEO的重要因素之一

本文通过配置Cloudflare以及Redis对站点访问速度进行优化

# Cloudflare篇

在规则-页面规则中添加以下内容（以本站为例）

```txt
bebebe.be/admin*
缓存级别: 绕过, 禁用应用

bebebe.be/*
Auto Minify: HTML, CSS & JS, 浏览器缓存 TTL: 2 小时, 缓存级别: 缓存所有内容, 边缘缓存 TTL: 2 小时
```

通过以上配置可以将全站内容缓存至CDN（管理页面排除在外），用户在访问站点时可以直接从CDN读取缓存

# Redis篇

使用TpCache插件配合Redis启用缓存功能

### 下载安装TpCache

```bash
cd /path/to/plugins #切换到插件目录
wget https://github.com/phpgao/TpCache/archive/master.zip
```

随后在宝塔面板中完成解压操作

文件夹需命名为TpCache

随后在Typecho后台启动插件

### 配置Redis

宝塔面板的软件商城中，安装Redis

随后在<b>php</b>-<b>设置</b>-<b>安装扩展</b>中安装redis

### 配置TpCache

回到Typecho的插件列表，打开TpCache的设置，缓存驱动选为Redis，端口号选为6379

保存后即可
