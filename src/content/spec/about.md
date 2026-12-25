# 关于

我是 ux459，写字，写代码，也写一点不安分的东西。

这个站点跑在 **Kinex** 上：一个“引导器 + 全插件运行时”的建站器。静态构建是主干，配置与内容最终都来自 MySQL，Astro 只作为渲染引擎被 Kinex 调用——直接 `astro build` 会被拒绝。

## 这里有什么

- **文章**：仓库里不存放个人内容；内容从外部内容源同步，审阅与发布都在站外完成。
- **瞬间 / 相册 / 番剧 / 游戏 / 设备 / 项目**：按需开启，没内容时页面保持为空，不会用示例数据填充。
- **/me**：个人主页，放精选作品、最近瞬间与相册。

## Kinex

- 内核只有一个引导器：读 `kinex.boot.ts`，加载运行时，然后全部交给插件。
- 静态站按租户产出 `dist/<tenant>/`；`kinex serve` 是可选的服务模式。
- 三道闸防止绕过：配置守卫、脚本扫描、产物 manifest 校验。
- 构建跑在 GitHub Actions，产物发布到 `cobo.zh.kg`。

## 联系

- GitHub: [ux459](https://github.com/ux459)
- Email: [ux459@foxmail.com](mailto:ux459@foxmail.com)
- X: [@AroUX459](https://x.com/AroUX459)

## 上游

Kinex 的 Astro 主题与 M3E 组件来自 [Shirone](https://github.com/LyraVoid/Shirone)（MIT），而 Shirone 最初基于 [Fuwari](https://github.com/saicaca/fuwari)（MIT）。上游版权声明保留在仓库的 `LICENSE` 中。
