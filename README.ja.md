<div align="center">

<img src="./docs/assets/svg/kinex-logo.svg" width="96" height="96" alt="Kinex" />

# Kinex

**ブートストラッパー + 全プラグイン実行環境によるサイトビルダー。**

静的優先 · MySQL 設定 · モーション優先

</div>

このドキュメントは Kinex のメインドキュメントに置き換えられました：

- [English](./README.md)
- [简体中文](./README.zh-CN.md)

Kinex でプラグインではない部分はブートストラッパーだけです。`kinex.boot.ts` を
読み、そこで指定された実行環境を読み込み、`start()` を呼びます。ローダー、
プラグインレジストリ、設定バス、データベース層、Astro ドライバー、テーマ、
管理画面、ビルドパイプラインはすべてプラグインです。`kinex build` は
`dist/<tenant>/` を出力し、直接の `astro build` はガードで拒否されます。
テーマは `themes/kinex/` の 198 個のプラグインで構成され、各ページ／エンドポイント
プラグインが `astroSetup` で宣言した 32 本のルートを `kinexTheme()` が注入します。
リポジトリ直下に `src/` やファイルルーティング用のページディレクトリはありません。

## 上流とライセンス

Kinex は MIT ライセンスで公開され、[Fuwari](https://github.com/saicaca/fuwari)（saicaca, MIT）を含むオープンソース作品に基づいています。プロジェクトおよび上流作者の著作権表示は [LICENSE](./LICENSE) に保持しています。
