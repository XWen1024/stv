---
title:
  zh: Typecho启用sitemap插件，附404和500报错解决方法
  en: Enabling a Sitemap Plugin in Typecho, and Fixing 404 and 500 Errors
  ja: "Typechoにsitemapプラグインを導入し、404・500エラーを直す"
summary:
  zh: 安装 typecho-sitemap 插件、配置伪静态并启用，自动生成 sitemap.xml；附访问时 404、500 和空白页的排查方法。
  en: Install the typecho-sitemap plugin, set up URL rewriting and enable it to generate sitemap.xml — plus fixes for 404s, 500s and a blank page.
  ja: "typecho-sitemapプラグインの導入とリライトルール設定によるsitemap.xml自動生成の手順に加え、404・500・白画面エラーの解決方法をまとめる。"
date: 2022-09-15
tags: [Web]
topics: [web-ops]
cover: ./cover.jpg
lang: zh
detailsAltered: true
aiAssisted: true
notion: 1343fe3de6dc8098bc23d8aa56f69db6
draft: true
---

Typecho-sitemap是由baiyunjiang开发的Typecho插件，通过自动生成sitemap站点地图，有助于网站收录

# 使用方法

### Step1. 连接服务器SSH

```bash
cd /path/to/plugins #切换到你Typecho插件的文件目录
git clone https://github.com/bayunjiang/typecho-sitemap.git Sitemap
```

### Step2. 启用伪静态

登录宝塔面板

选择<b>网站</b>-<b>设置</b>-<b>伪静态</b>

输入以下内容并保存

```nginx
if (!-e $request_filename) { rewrite ^(.*)$ /index.php$1 last; }
```

### Step3. 启用插件

在Typecho后台启用sitemap即可

### Step4. 完成

浏览器访问域名/sitemap.xml，有内容出现即成功

例如本站 [https://bebebe.be/sitemap.xml](https://bebebe.be/sitemap.xml)

# 常见问题

### 1.访问sitemap出现nginx的404报错

可能是没有启用伪静态，详见Step2.

### 2.访问sitemap出现500报错（或者插件无法启动）

插件所在文件夹需与Typecho后台的插件名称一致，例如本插件Sitemap就不能把文件夹命名为sitemap

### 3.访问sitemap页面空白

存在于带www和根域名访问的情况，详见[qintaiwu于CSDN的文章](https://blog.csdn.net/qintaiwu/article/details/120099640)
