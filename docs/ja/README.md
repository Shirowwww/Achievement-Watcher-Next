---
title: "ドキュメント"
description: "Achievement Watcher Next のインストール、設定、トラブル解決のガイド。ソース、通知、プリセット、オーバーレイ、トラブルシューティングを扱います。"
---

<div align="center">

# AW Next ドキュメント

設定、日々の使い方、メンテナンスのガイド。

[ホーム](../index.html) · [ダウンロード](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest) · [プリセットギャラリー](../gallery/) · [テーマギャラリー](../gallery/themes/) · [変更履歴](../changelog.md) · [セキュリティ](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md) · [問題を報告](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) · [Discord](https://discord.gg/DjTMrDsXTh)

<picture><source srcset="../assets/shot/home-800.webp 800w, ../assets/shot/home-1280.webp 1280w, ../assets/shot/home-1920.webp 1920w, ../assets/shot/home.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/home.png" width="800" height="493" alt="AW Next のライブラリ"></picture>

</div>

## まずはここから {#start-here}

順番に読むか、必要なところへ進んでください。各ページの最後に次のページへのリンクがあります。

| # | ガイド | 内容 |
|---|---|---|
| 1 | [はじめに](getting-started.md) | インストール、初回起動、シンプルと詳細、ゲームを探す、アップデート |
| 2 | [対応ソース](sources.md) | AW Next が読むすべてのソース、アカウント、それぞれに必要なもの |
| 3 | [通知](notifications.md) | 実績の表示方法、サウンド、位置、スクリーンショット |
| 4 | [通知プリセット](presets.md) | ポップアップの見た目、自作、`.awpreset` ファイルの共有 |
| 5 | [オーバーレイ](overlay.md) | ゲーム内の実績一覧: 検索、フィルター、レア度 |
| 6 | [コントローラー](controller.md) | ゲームパッドでアプリとオーバーレイを操作 |
| 7 | [Game Health](game-health.md) | ゲームごとのレポートとガイド付き修復 |
| 8 | [トラブルシューティング](troubleshooting.md) | 見つからないゲーム、進捗、通知、プレイ時間 |

## 必要なときに {#when-you-need-it}

| ガイド | 内容 |
|---|---|
| [よくある質問](faq.md) | よくある質問への短い答え |
| [Linux と Steam Deck](linux.md) | AppImage、デスクトップ、オーバーレイのショートカット、Steam、Proton、ランチャー |
| [詳細ツール](advanced.md) | メンテナンス、キャッシュの消去、リセット、手動ゲーム、診断 |
| [Goldberg / GBE の設定](emulator-setup.md) | エミュレートした Steam ゲームの確認と修復 |
| [Uplay の設定、R1 と R2](uplay-r2.md) | Ubisoft ゲーム向けの同じ仕組み |
| [GOG・Ubisoft・EA・Xbox の popup](../store-achievement-popups.md) | Steam 以外のストアのゲームでの popup と、各ストアに必要なもの |
| [Playnite 拡張機能](../playnite.md) | AW Next が追跡するすべてのゲームの実績を Playnite で表示 |
| [比較](comparison.md) | AW Next と Achievement Watcher 2.x や Achievements との違い |
| [コミュニティギャラリー](community-galleries.md) | ほかの人のプリセットとテーマ、自分のものの共有 |

アプリを開いているときは **設定 > ヘルプ** がいちばん手早い参考になります。あなたのショートカット、コントローラー、通知設定に合わせて表示されます。**設定 > 新機能** は各バージョンの変更点を表示します。

## 開発者向けリファレンス {#developer-reference}

貢献する人と、ソースから AW Next をビルドする人のために。

| トピック | リファレンス |
|---|---|
| 貢献、ブランチ、テスト、コミットの書き方 | [CONTRIBUTING.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/CONTRIBUTING.md) |
| 開発環境、実行、パッケージ化 | [BUILD.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/BUILD.md) |
| アプリ、レンダラー、Watchdog の境界とパーサーの約束 | [アーキテクチャ](../architecture.md) |
| Goldberg / GBE のファイル形式、検出、修復ルール | [Goldberg / GBE リファレンス](../goldberg-gbe.md) |
| Uplay R1/R2 ゲームの識別、修復、読み取り | [Uplay R1/R2 リファレンス](../uplay-reference.md) |
| バージョン管理、公開、CI、アップデートの検証 | [リリース手順](../RELEASE_WORKFLOW.md) |
| インストーラー、アンインストーラー、アップデーター | [インストーラー、アンインストーラー、アップデート](../INSTALLER_AND_UPDATES.md) |
| 翻訳、Intl の書式、リンクの振り分け、言語リンター | [ローカライズ](../localization.md) |
| 言語ファイルとキーの一致 | [app/locale/README.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/app/locale/README.md) |
| 持ち運べるテーマファイルとそのバージョン | [.awtheme 形式](../awtheme-format.md) |

## データの保存場所 {#where-your-data-lives}

AW Next が書き込むものはすべて **`%APPDATA%\Achievement Watcher Next`** (Linux では `~/.config/Achievement Watcher Next`、同じ構成) にあります。下のパスはこのフォルダーからの相対パスです。アップデートしてもすべて残ります。

| 内容 | 場所 |
|---|---|
| 設定、インデックス、データベース | `cfg\` (`options.ini` が設定ファイル) |
| ログ | `logs\` |
| 作成またはインポートしたプリセットとその画像 | `presets\Users Presets\`、`presets\images\` |
| 追加したサウンド | `sounds\` |
| 保存またはインポートしたテーマとその画像 | `theme-packs\`、`theme-images\` |
| 自分で置いたスタイルシートのテーマ | `themes\` |
| 実績のバックアップと、GBE 修復前のバックアップ | `backups\achievements\`、`backups\gbe\` |
| カバーアートとゲームのアイコン | `covers\`、`gameIcons\` |
| スクリーンショット | `Pictures\Achievement Watcher Next` (または選んだフォルダー) |
| 接続済みアカウント (暗号化) | `steam_session.enc`、`epic_tokens.enc`、`cfg\` の `*-auth.json` ファイル |
| **再ダウンロード可能:** 実績リスト、アイコン、レア度 | `steam_cache\`、`uplay_cache\` |
| **再ダウンロード可能:** ツールとフォルダースキャンの結果 | `cache\` (自分で用意した DLL を入れる `cache\uplayR2` を除く) |
| GBE Fork のセーブ (エミュレーターが書き込み) | `%APPDATA%\GSE Saves` |
| 従来の Goldberg のセーブ (同上) | `%APPDATA%\Goldberg SteamEmu Saves` |

**設定 > 詳細 > キャッシュを消去** は「再ダウンロード可能」の 2 行だけを空にし、ほかには触れません。再インストールの前にはほかのフォルダーをコピーしてください。

### この PC から出ていくもの {#what-leaves-this-pc}

AW Next には利用統計、テレメトリ、独自のアカウントはありません。必要な照会だけを送り、ライブラリがオフラインで動くよう、すべての答えを保存します。

| 照会するもの | 照会先 | 送る内容 |
|---|---|---|
| 実績リスト、アイコン、全体のレア度 | Steam の公開エンドポイント、Steam コミュニティのページ、SteamHunters、Exophase | ゲームの AppID とインターフェースの言語 |
| カバーアートとロゴ | Steam の CDN、SteamDB、SteamGridDB | ゲームの AppID またはタイトル |
| アップデートの確認とダウンロード | GitHub のリリースフィード | リクエストのみ |
| 修復ツール (修復を実行したとき) | GBE Fork、Steamless、API-bypass、CrakFiles の各プロジェクト | リクエストのみ |
| ライブラリと実績 (**アカウントを接続した場合のみ**) | Steam、Epic、Xbox Network、PlayStation Network、EA、Rockstar Games | アカウントのセッション。Steam の実績では公開 Steam ID |
| RetroAchievements のライブラリと実績 (**接続した場合のみ**) | retroachievements.org | ユーザー名と Web API キー (この PC に暗号化して保存) |
| 自分の PS3 や PS4 のトロフィー (**インポートした場合のみ**) | 本体 (自宅ネットワーク内の FTP) | 自宅ネットワークの外には何も出ません |
| コミュニティのプリセットとテーマ (**ギャラリーを開くか公開した場合のみ**) | ギャラリーサービス `aw-gallery.shirow.dedyn.io` | 一覧のリクエスト。ファイルは公開ボタンを押したときだけ |

それ以外は何もアップロードしません: ライブラリ、プレイ時間、フォルダー、スクリーンショットも送りません。任意のローカル配信 (ポート 8082) は `127.0.0.1` だけで待ち受けるため、この PC のプログラムしか読めません。

このサイトは Cookie を使いません。ページの閲覧数は Cookie を使わない Cloudflare Web Analytics で数え、それ以外はすべて自前のサーバーから読み込みます。ギャラリーのページは上のギャラリーサービスから一覧を取得し、応答がないときは保存されたコピーを使います。
