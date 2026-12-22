---
title: "你好，Kinex"
date: "2026-12-01"
summary: "一篇简短的说明：Kinex 官网是什么——纯 Markdown、站点安装主题，以及可托管在任何地方的静态构建。"
tags: ["kinex", "静态站点"]
---

本站是 Kinex 的官方网站，也是仓库中的参考构建。没有数据库，也没有服务端运行时：内容放在 Markdown 文件中，主题包决定外观，`kinex build` 写出一个纯 `dist/` 文件夹。

## 这个页面的动力来自哪里

- `site.json` 设置站点标题、菜单、启用主题和主题设置。
- `content/posts/*.md` 存放文章；`content/pages/*.md` 存放独立页面。
- 位于 `themes/signal/` 的站点安装主题提供布局、局部模板、令牌和样式表。
- 位于 `design/default/` 的共享 Kinex 设计系统提供基础令牌和组件。

这篇文章没有动效图，所以不会加载动效运行时。[首页](/zh/)、[动效指南](/zh/motion/)、[AI 指南](/zh/ai/) 和[缓存雪崩](/zh/posts/the-cache-stampede/) 则会加载。内容、Markdown、主题、设计系统、开发服务器和动效都通过插件契约运行。同一套契约和钩子接口也向站点自己的 `plugins/` 目录中的插件开放。

想要包含表格、代码、引用、任务列表和三张实时动效图的更长示例，请读[缓存雪崩](/zh/posts/the-cache-stampede/)。[文档](/zh/docs/) 涵盖命令、主题契约和快速开始。
