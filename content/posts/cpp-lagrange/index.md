---
title:
  zh: 使用C++编写拉格朗日3次插值法
  en: Cubic Lagrange Interpolation in C++
  ja: "C++で3次ラグランジュ補間を実装する"
summary:
  zh: 用 C++ 实现拉格朗日 3 次插值：分别计算每个基函数的分子与分母，再加权求和得到 P(x)。
  en: Cubic Lagrange interpolation in C++ — compute each basis polynomial's numerator and denominator separately, then take the weighted sum for P(x).
  ja: "C++による3次ラグランジュ補間の実装例。各基底多項式の分子と分母を別々に求め、重み付き和として P(x) を算出する。"
date: 2022-09-23
tags: [Math]
topics: [math-modeling, coding]
cover: ./cover.jpg
lang: zh
detailsAltered: true
aiAssisted: true
notion: 1343fe3de6dc80baa63dc459204bcce7
draft: true
---

> 拉格朗日插值法是由Joseph-Louis Lagrange提出的插值的多项式，是估算函数数值的重要工具之一

# 前言

接上文[使用C++计算3次牛顿插值法](/posts/cpp-newton)

# 代码

```cpp
#include <iostream>
using namespace std;
int main()
{
    double x[4], y[4], t;
    for (int i = 0; i <= 3; i++)
    {
        cout << "input x" << i << "=";
        cin >> x[i];
        cout << "input y" << i << "=";
        cin >> y[i];
    }
    cout << "input x=";
    cin >> t;
    //输入x0-x3,y0-y3,x

    double l1[4], l2[4]; //定义基函数分母和分子
    for (int i = 0; i <= 3; i++)
    {
        l1[i] = l2[i] = 1; //初始化分母,分子为1
    }

    double l[4];
    for (int i = 0; i <= 3; i++)
    {
        for (int j = 0; j <= 3; j++)
        {
            if (i == j)
                continue;
            l1[i] *= t - x[j];    //计算基函数分子
            l2[i] *= x[i] - x[j]; //计算基函数分母
        }
        l[i] = l1[i] / l2[i];
    }

    double p = 0;
    for (int i = 0; i <= 3; i++)
    {
        p += y[i] * l[i]; //计算P(x)
    }

    cout << "P(" << t << ")=" << p << endl;

    return 0;
}
```

# 解析

### 基函数分子,分母的计算

为方便处理，笔者在此处将分子和分母分开计算，分别命名为数组`l1`和数组`l2`

这里使用`for`循环来处理分子分母的计算

遇到i=j的情况时使用if-continue跳过该轮循环，如下所示：

```cpp
if(i==j)
    continue;
```

为了使`l1`和`l2`计算时的循环完整，需将`l1`,`l2`初始化为1

```cpp
for(int i=0;i<=3;i++)
{
    l1[i]=l2[i]=1;
}
```
