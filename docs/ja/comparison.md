---
title: "AW Next と他のツールの比較"
description: "Achievement Watcher Next と Achievement Watcher 2.x、Achievements アプリとの違いを、機能ごとに比較します。"
---

# AW Next と他のツールの比較

Achievement Watcher Next は、もう保守されていない Xan105 の [Achievement Watcher](https://github.com/xan105/Achievement-Watcher) を引き継いでいます。
このページでは、エミュレートしたゲームも含めて PC のゲームの実績を表示するほかのツールと並べて比べます。
各プロジェクトは 2026 年 11 月 30 日にそれぞれのページで確認しました。

| | **AW Next** | [Achievements](https://github.com/PSerban93/Achievements) | [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier) | [Sentinel](https://github.com/RemakeCode/sentinel) | [Achievement Watcher](https://github.com/darktakayanagi/Achievement-Watcher) |
|---|:---:|:---:|:---:|:---:|:---:|
| 動作環境 | Windows、Linux | Windows | Windows、Linux | Linux | Windows |
| 状況 | 開発中(3.12.9) | 開発中(1.3.3) | 開発中(1.9.48) | 開発中(2.2.0) | アーカイブ済み(最終 2.0.32、2026 年 1 月) |
| 価格、ライセンス | 無料、LGPL-3.0 | 無料、MIT | 無料、ライセンス未公開 | 無料、MIT | 無料、LGPL-3.0 |
| Steam | ✅ | ✅ | ✅ | ❌ | ✅ |
| GOG、Epic、Ubisoft、EA、Xbox PC | ✅ さらに Rockstar | ✅ | ❌ | ❌ | ⚠️ 一部の古いバージョン |
| Steam エミュレーターのセーブ(Goldberg、GBE、CODEX、RUNE など) | ✅ | ✅ | ❌ | ⚠️ Goldberg/GSE、CODEX、RUNE、Uplay R2 | ✅ |
| コンソールエミュレーター(RPCS3、ShadPS4、KytyPS5、Xenia) | ✅ | ✅ | ❌ | ❌ | ⚠️ RPCS3 |
| 再コンパイルされたコンソールゲームの移植版 | ✅ | ✅ | ❌ | ❌ | ❌ |
| RetroAchievements | ✅ | ✅ | ✅ | ❌ | ❌ |
| 壊れたエミュレーター設定の修復 | ✅ ゲームの状態 | ⚠️ Achievement Enabler のスクリプトを実行 | ❌ | ⚠️ ベストエフォートの設定 | ❌ |
| ゲーム上のポップアップ | ✅ ポップアップと Windows 通知を自動で選択 | ✅ | ✅ 排他的フルスクリーンでは不可 | ✅ | ✅ |
| ポップアップの作成と共有 | ✅ デザイナーとギャラリー | ✅ テーマとプリセット | ✅ 共有できるテーマ | ❌ | ❌ |
| 解除時のスクリーンショット | ✅ | ✅ | ✅ | ❌ | ✅ |
| 解除時のビデオクリップ | ✅ 10〜60 秒 | ✅ 10〜30 秒 | ❌ | ❌ | ❌ |
| ゲーム上の実績リスト | ✅ | ✅ | ⚠️ 配信ソフト用のウィンドウ | ⚠️ Steam のゲームモード内 | ❌ |
| コントローラー | ✅ | ✅ | ❌ | ⚠️ Steam のゲームモード内 | ❌ |
| 配信用オーバーレイ(OBS) | ✅ ブラウザソース | ❌ | ✅ 配信用ウィンドウ | ❌ | ⚠️ Websocket |
| Steam Deck | ⚠️ Decky プラグイン、実機では未確認 | ❌ | ❌ | ✅ Decky プラグイン | ❌ |

<sub>✅ 対応済みで説明あり · ⚠️ 一部対応、または別の方法 · ❌ 非対応、またはプロジェクトの説明なし。バージョンと機能は
2026 年 11 月 30 日時点の各プロジェクトの README と GitHub のリリースによります。どのプロジェクトも変化が速いので、❌ が古くなっていることもあります。</sub>

## それぞれについて {#notes-on-each}

PSerban93 の **Achievements** は、Windows で AW Next とほぼ同じソースを読み、クリップを録画し、独自のオーバーレイ、テーマ、バックアップを持っています。
AW Next の一部はその MIT ライセンスのもとで取り入れたものです([NOTICE](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/NOTICE) を参照)。

**Steam Achievement Notifier**(SAN)は、Windows と Linux で Steam のゲームと RetroAchievements 向けにカスタマイズできるポップアップを表示します。
エミュレーターのセーブは読みません。AW Next は SAN のテーマを読み込めます。[プリセット](presets.md#import-a-theme-from-steam-achievement-notifier)を参照してください。

**Sentinel** はエミュレートした Steam ゲーム向けの軽い Linux アプリで、主要なディストリビューション用のパッケージと Steam Deck 用の Decky プラグインがあります。

**Achievement Watcher** は AW Next の出発点です。Xan105 のオリジナルは 2022 年の 1.6.8 で止まり、darktakayanagi による 2.x の続きは 2026 年 10 月にアーカイブされました。

## ほかのツール {#other-tools}

同じ検索で出てきますが、役割が違います。

- [Playnite Achievements](https://github.com/justin-delano/PlayniteAchievements) と
  [SuccessStory](https://github.com/Lacro59/playnite-successstory-plugin) はランチャー Playnite の拡張機能です。
  アカウント(Steam、GOG、Epic、Xbox など)の実績、RetroAchievements、一部のコンソールエミュレーターを Playnite の中に表示しますが、Steam エミュレーターのセーブは読みません。
  AW Next には、Playnite に AW Next のデータを表示する独自の拡張機能があります。
- [Hydra](https://github.com/hydralauncher/hydra) はゲームをダウンロードするランチャーで、そこから起動したゲームの実績とプレイ時間を記録します。AW Next はゲームをダウンロードしません。
- [Steam Achievement Manager](https://github.com/gibbed/SteamAchievementManager) は Steam アカウントの実績を解除したりリセットしたりします。
  Steam を起動してサインインしておく必要があります。AW Next は実績を表示して知らせるだけです。
- [Exophase](https://www.exophase.com/) と [TrueAchievements](https://www.trueachievements.com/) は、オンラインアカウント(Steam、Xbox、PlayStation など)の実績を追い、
  ほかのプレイヤーと比べるウェブサイトです。無料で、有料プランもあります。アカウントに届かない解除は見えません。
- [Lymalink](https://github.com/Morsomus/Lymalink) は Steam と GOG のエミュレーターのセーブを読む、Windows と Linux 向けの新しいツールです。まだベータ版(0.11.0)です。

## まとめ {#in-short}

ストア、エミュレートしたゲーム、コンソールエミュレーターが混ざったライブラリを Windows や Linux で使い、何も記録しない設定を直したいなら **AW Next** が向いています。
Windows で最も近い代わりは **Achievements** です。Steam のゲームだけにきれいなポップアップがほしいなら **Steam Achievement Notifier**、
エミュレートした Steam ゲームを Linux PC や Steam Deck で遊ぶなら **Sentinel** が合っています。

---

<div align="center">

[← ドキュメント](README.md) · [プロジェクトのページ](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
