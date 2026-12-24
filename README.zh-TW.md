<div align="center">

<img src="./assets/svg/kinex-logo.svg" width="96" height="96" alt="Kinex" />

# Kinex

**引導器 + 全外掛執行階段，用來建置網站。**

靜態優先 · MySQL 設定 · 動效優先

</div>

本文件已由 Kinex 主文件取代：

- [English](./README.md)
- [简体中文](./README.zh-CN.md)

Kinex 唯一不是外掛的部分是引導器：讀取 `kinex.boot.ts`、載入執行階段、呼叫
`start()`。載入器、外掛註冊表、設定匯流排、資料庫層、Astro 驅動、主題、後台與
建置管線皆為外掛。`kinex build` 產出 `dist/<tenant>/`，直接執行 `astro build`
會被守衛拒絕。目前 Astro 仍按檔案路由出頁，外掛接管路由屬於下一階段。

## 上游與授權

- [Fuwari](https://github.com/saicaca/fuwari)，saicaca，MIT
- [Shirone](https://github.com/LyraVoid/Shirone)，matsuzaka-yuki / LyraVoid，MIT
- Kinex 使用 MIT，上游版權聲明保留在 [LICENSE](./LICENSE)。
