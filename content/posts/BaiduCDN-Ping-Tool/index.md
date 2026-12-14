---
title:
  zh: BaiduCDN-Ping-Tool，一款测试百度云CDN节点延迟的工具
  en: "BaiduCDN-Ping-Tool: Measuring Latency to Baidu Cloud CDN Nodes"
  ja: "BaiduCDN-Ping-Tool：百度雲CDNノードの遅延を測るツール"
summary:
  zh: 一个测试百度云 CDN 各节点延迟的小工具：一行命令运行，每个节点 ping 十次取平均值。
  en: A small tool that measures latency to every Baidu Cloud CDN node — one command, ten pings per node, averages printed.
  ja: "百度雲CDNの各ノードの応答遅延を計測する小さなツール。ワンコマンドで各ノードに10回pingを打ち、平均値を出力する。"
date: 2020-03-19
tags: [Web]
topics: [web-ops, tools]
cover: ./cover.jpg
lang: zh
detailsAltered: true
aiAssisted: true
notion: 1343fe3de6dc803fbd94c574fa9faa0d
draft: true
---

# 项目简介

这是一款测试百度云CDN节点延迟的工具

# 如何使用

```bash
wget https://raw.githubusercontent.com/linux-terminal/BaiduCDN-Ping-Tool/master/delay.sh && bash delay.sh
```

按回车开始测试延迟

每个节点会ping十次，之后会取平均值打印出来

总共需要大约2min完成所有节点的测试
