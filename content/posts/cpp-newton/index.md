---
title:
  zh: 使用C++计算3次牛顿插值法
  en: Cubic Newton Interpolation in C++
  ja: "C++で3次ニュートン補間を計算する"
summary:
  zh: 用 C++ 复现数值分析中的牛顿插值法：先生成均差表，再逐项累加求出插值多项式在给定点的值。
  en: Newton interpolation from numerical analysis in C++ — build the divided-difference table, then sum the terms to evaluate the polynomial at a point.
  ja: "数値解析のニュートン補間法をC++で再現。差分商表を作成し、各項を足し合わせて任意の点における補間多項式の値を求める。"
date: 2022-09-23
tags: [Math]
topics: [math-modeling, coding]
cover: ./cover.jpg
lang: zh
detailsAltered: true
aiAssisted: true
notion: 1343fe3de6dc8083b605eaec43192dca
draft: true
---

> 牛顿插值法是数值分析中一种用于插值的多项式，由Issac Newton提出，是估算函数值的重要方法之一

# 前言

近期数值分析课程讲到了牛顿插值法，感觉比拉格朗日插值法更简单一些，出于兴趣便想用C++复现一下

# 代码

```cpp
#include <iostream>
#include <stdio.h>
using namespace std;
int main()
{
    double x[5], f[5][5], t;
    for (int i = 0; i <= 4; i++)
    {
        cout << "input x" << i << "=";
        cin >> x[i];
        cout << "input y" << i << "=";
        cin >> f[0][i];
    }
    cout << "input x=";
    cin >> t;
    //输入x0-x4,y0-y4,x

    for (int i = 1; i <= 4; i++)
    {
        for (int j = i; j <= 4; j++)
        {
            f[i][j] = (f[i - 1][j] - f[i - 1][j - 1]) / (x[j] - x[j - i]);
        }
    }
    //生成均差表

    double p = 0;
    double k[5];
    k[0] = 1;
    for (int i = 1; i <= 4; i++)
    {
        k[i] = k[i - 1] * (t - x[i - 1]);
    }
    for (int i = 0; i <= 4; i++)
    {
        p += f[i][i] * k[i];
    }
    cout << "p=" << p << endl; //输出函数值p
    return 0;
}
```

# 解析

### 均差表的生成

均差表由一个二维数组f\[\]\[\]存储

![均差表](https://res.cloudinary.com/di99byu6w/image/upload/v1663920560/blog.bebebe.be/202209/IMG_0499_20220923-155721_n1dnhz.jpg)

其中每项f的值为

```cpp
f[i][j]=(f[i-1][j]-f[i-1][j-1])/(x[j]-x[j-i])
```

### 函数P(x)的计算

![函数p](https://res.cloudinary.com/di99byu6w/image/upload/v1663920558/blog.bebebe.be/202209/IMG_0500_20220923-160311_c4ra0a.jpg)

笔者在处理每项fi后面的整式时将其设为k\[i\]并单独计算

其中规定k\[0\]=1

k的生成代码为

```cpp
k[i]=k[i-1]*(t-x[i-1])
```

再规定p的初始值为0

之后使用for循环将p的值累加即可得到最终答案
