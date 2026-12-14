---
title:
  zh: TpCache引发的Typecho评论delete()报错及解决方法
  en: Fixing the Typecho Comment delete() Error Caused by TpCache
  ja: "TpCacheが引き起こすTypechoコメントのdelete()エラーと解決法"
summary:
  zh: 启用 TpCache 后 Typecho 评论会报 delete() 错误：在插件的 delete() 方法里先初始化缓存驱动即可修复。
  en: With TpCache enabled, posting a Typecho comment throws a delete() error. Initializing the cache driver at the top of the plugin's delete() method fixes it.
  ja: "TpCache有効時にTypechoでコメント投稿するとdelete()エラーが出る問題。プラグインのdelete()メソッド冒頭でキャッシュドライバーを初期化することで解消できる。"
date: 2022-10-02
tags: [Web]
topics: [web-ops]
cover: ./cover.jpg
lang: zh
detailsAltered: true
aiAssisted: true
notion: 1343fe3de6dc80fa90c4f35286ccced9
draft: true
---

> 本文参考自[玥光小家-Typecho评论和TpCache冲突](https://www.shuyue.site/archives/89.html)

# 前言

本站在启用TpCache缓存后，评论文章时会出现`delete()`报错

![delete()报错](https://res.cloudinary.com/di99byu6w/image/upload/v1664683509/blog.bebebe.be/202210/HK_53N_74___X9NB23AJ_y1i8bb.png)

附：[使用Cloudflare和Redis优化Typecho站点速度](/posts/cloudflare-redis-typecho)

# 解决方法

打开宝塔面板，打开插件目录并编辑TpCache插件的配置文件`Plugin.php`

找到`public static function delete($path, $del_home = null)`

在里面添加以下内容

```php
if (empty(self::$cache)){
    //如果为空
    self::init_driver();
}
```

保存后重启插件即可
