<div align="center">

<img src="./docs/assets/svg/kinex-logo.svg" width="96" height="96" alt="Kinex" />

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
會被守衛拒絕。主題由 `themes/kinex/` 內的 198 個外掛組成，各頁面／端點外掛在 `astroSetup` 宣告的
32 條路由由 `kinexTheme()` 注入；倉庫根目錄已無 `src/` 或檔案路由頁面目錄。

## 上游與授權

Kinex 使用 MIT 授權，並基於包含 [Fuwari](https://github.com/saicaca/fuwari)（saicaca，MIT）在內的開源作品。專案與上游作者的版權聲明均保留在 [LICENSE](./LICENSE)。
