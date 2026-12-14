---
title:
  zh: iOS设备利用快捷指令半自动登录Drcom校园网
  en: Semi-Automatic Drcom Campus Wi-Fi Login on iOS with Shortcuts
  ja: "iOSショートカットでDrcomキャンパスWi-Fiに半自動ログインする"
summary:
  zh: 用 iOS 快捷指令打开登录 URL，并设置连上校园 WiFi 时自动执行，实现 Drcom 校园网的半自动登录。
  en: An iOS Shortcut opens the Drcom login URL, and an automation runs it whenever the phone joins the campus Wi-Fi.
  ja: "iOSのショートカットアプリでログインURLを開き、キャンパスWi-Fi接続時のオートメーションに設定してDrcom認証を半自動化する方法。"
date: 2022-09-28
tags: []
topics: [self-hosting, tools]
cover: ./cover.jpg
lang: zh
detailsAltered: true
aiAssisted: true
notion: 1343fe3de6dc8013a33cc1c83d6f1c49
draft: true
---

# 前言

接前文[校园网Drcom自动登录脚本(OpenWRT适用)](/posts/Drcom-login-script)

本文将简述iOS设备如何自动登录drcom校园网

# 配置快捷指令

### Step1. 配置自动登入校园网脚本

此处原理与前文相同，即curl

只不过这里使用浏览器直接访问该url

![curl](https://res.cloudinary.com/di99byu6w/image/upload/v1664297891/blog.bebebe.be/202209/C5D3570F-7F3D-42D1-A434-457E23A7A11D_vhlzpm.png)

这里附上URL内容

```txt
http://地址/drcom/login?callback=dr1004&DDDDD=账号%40cmcc&upass=密码&0MKKey=123456&R1=0&R3=0&R6=0&para=00&v6ip=&v=9102
```

URL因学校而异，本URL仅在本校经过测试，如果有不一样请重新抓包测试，教程见于前文

### Step2. 配置自动化

连接上学校WiFi即自动执行脚本

![自动化](https://res.cloudinary.com/di99byu6w/image/upload/v1664297904/blog.bebebe.be/202209/7BE5FB53-99AA-4264-A715-AB61E0C7F10C_wayspr.png)

# 常见问题

1. 为什么不用safari而用chrome：safari貌似没有打开URL的选项，笔者还在研究中
2. 为什么不能做到完全自动化：其实还有更好的方法，比如将脚本改为发送http post，笔者尚在研究
