---
title: "Goldberg と GBE Fork の実績セットアップ"
description: "Goldberg または GBE Fork でエミュレートされた Steam ゲームを診断・修復します。書き込みのたびにバックアップと確認があります。"
---

# Goldberg と GBE Fork の実績設定

Goldberg と GBE Fork は Steam エミュレーターです。Steam の代わりになり、解除した実績をセーブファイルに書き込みます。AW Next はそのセーブを読み、ゲームの上にポップアップを表示します。足りないものがあるときは、ゲームのエミュレーター設定を確認して修復することもできます。

## Goldberg や GBE Fork で実績の通知を受け取るには? {#how-do-i-get-achievement-notifications-with-goldberg-or-gbe-fork}

1. ゲームかそのライブラリを **設定 → フォルダー** に追加するか、**スマート検索** を実行します。
2. ゲームが 0% のままなら、右クリックして **エミュレーターを診断** を選ぶか、[Game Health](game-health.md) パネルを開きます。
3. レポートを読み、修復が提案されていれば **エミュレーター修正を適用…** を使います。
4. ゲームを起動して実績を解除し、必要なら AW Next を更新します。

修復を頼むまで、ゲームフォルダーには何も書き込みません。

> [!WARNING]
> 修復ツールはゲームフォルダーのファイルを変更します。所有しているゲームにだけ使い、大切なゲームは自分でもバックアップを取ってください。

## スキーマとセーブは別のファイル {#schema-and-save-files-are-different}

`achievements.json` という名前のファイルは 2 種類あります。

| | スキーマファイル | セーブファイル |
|---|---|---|
| 場所 | `<game>\steam_settings\achievements.json` | `%APPDATA%\GSE Saves\<appid>\achievements.json` (または `Goldberg SteamEmu Saves`) |
| 内容 | 実績の名前、説明、アイコン | 解除した実績 |
| ないとき | AW Next はほかの場所からリストを取得できます | 最初の実績まで 0% と表示されます |

スキーマファイルがあるだけでは何かが解除されたことにはならず、実績のないセーブは正常な 0% です。エミュレーターが別の場所 (`local_save_path`) に保存する場合も、AW Next はそれに従います。

## 修復ツール {#repair-tools}

ゲームを右クリックし、**エミュレーターとツール** を選びます。

<div align="center">
<picture><source srcset="../assets/shot/emulator-tools-800.webp 800w, ../assets/shot/emulator-tools.webp 1049w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/emulator-tools.png" width="560" height="336" alt="エミュレーターとツールのコンテキストメニュー" loading="lazy" decoding="async"></picture><br>
<sub>ゲームを右クリック → エミュレーターとツール</sub>
</div>

- **エミュレーターを診断** はエミュレーター、AppID、スキーマとセーブの実績数、足りないものや合わないものを報告します。何も変更しません。
- **エミュレーター修正を適用…** は正しい GBE Fork のファイル (`steam_api.dll` または `steam_api64.dll`) をインストールし、アイコン付きの実績リストを作り、`steam_appid.txt` と GBE の設定ファイルがなければ書き込みます。置き換えるファイルは先にバックアップします。途中で失敗すると、すべて元に戻します。
- **Steam DRM を削除（Steamless）** は、エミュレーターがほかの方法で読み込めないときにゲームの実行ファイルから SteamStub を外します。元のファイルは `*.steamstub.bak` として残ります。SteamStub のないゲームには効果がありません。
- **GBE/Goldberg 構成をバックアップ** と **最新の GBE/Goldberg バックアップを復元** は、現在のエミュレーターのファイルを保存して戻します。
- **コミュニティ修正を検索 (CrakFiles)…** は CrakFiles で修正を探します。**コミュニティ修正を自動適用 (CrakFiles)** をオンにしない限り、AW Next はそれ以外で CrakFiles を使いません。

Steam のファイルが `Engine\Binaries\ThirdParty\Steamworks` にある Unreal Engine のゲームも同じように修復できます。

### 修正の設定 {#settings-for-the-fix}

**設定 → Steam / GBE Fork** (詳細モード) にオプションがあります。既定ではすべてオフです。

<div align="center">
<picture><source srcset="../assets/shot/steam-gbe-panel-800.webp 800w, ../assets/shot/steam-gbe-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/steam-gbe-panel.png" width="720" height="529" alt="設定 - Steam / GBE Fork"></picture><br>
<sub>自動修復、DLC と ID のスイッチ、SteamStub の解除</sub>
</div>

| 設定 | 内容 |
|---|---|
| **新しく検出されたゲームを自動修正** | スキャン中に新しいゲームを修復します。オフのとき、スキャンはゲームフォルダーに何も書き込みません。 |
| **DLC所有権の管理** | エミュレーターがすべての DLC を所有済みとして報告します (`configs.app.ini`)。 |
| **アカウント名と言語の書き込み** | アカウント名と言語を書き込みます (`configs.user.ini`)。 |
| **SteamStub DRM を自動解除** | 修正が自動で Steamless を実行します。オフのとき、手動の修正はまず確認し、自動の修正は保護されたゲームに手を付けません。 |

どれも実績には影響しません。すでに独自のアカウント名があるゲームは、置き換えに同意しない限りそのままです。

**エミュレーターの ID** カードでは、書き込む **アカウント名** と **Steam ID** (空欄ならプロフィール名と各ゲームの ID のまま)、以降に修正するゲームの **セーブフォルダー** (空欄なら `%APPDATA%\GSE Saves` のまま) を設定します。

**エミュレーターの DLL** を使うと、ダウンロードした GBE Fork の代わりに自分の `steam_api.dll` や `steam_api64.dll` を使えます。AW Next は正しい種類の Steam エミュレーターのファイルかを確認し、違えば使いません。**公式版を使用** でダウンロード版に戻ります。

これらのスイッチが書き込んだものを元に戻すには、ゲームを右クリックして **AW Next のエミュレーター設定を削除** を選びます。削除する内容を先に表示し、あなたやリパックが設定した値は残します。

## AppID を手動で設定 {#set-appid-manually}

ゲームが間違った Steam のゲームに結び付けられた場合は、右クリックして **AppID を手動で設定…** を選びます。AppID は `steam_appid.txt` に書き込まれ、そのフォルダーに記憶されるので、以後の修復もそれを使います。同じメニューの **手動の AppID を解除** で取り消せます。

## よくある問題 {#common-problems}

**ゲームが表示されない。** エミュレーターがセーブを作るようにゲームを一度起動するか、ゲームを含むフォルダーを追加します (ドライブ全体ではなく)。その後 **設定 → フォルダー** で **設定を生成** を実行します。

**すべての実績が未解除のまま。** 次の順に確認します。

1. まだ何も解除していない: 空のセーブは正常です。
2. スキーマとセーブが合っていない: **エミュレーターを診断** を実行してから修復します。
3. エミュレーターが別の場所に保存している: そのフォルダーを追加します。
4. AppID が違う: **AppID を手動で設定…** を使ってから修復し直します。

**説明やアイコンがない。** **エミュレーター修正を適用…** をもう一度実行します。どのソースにもない説明は AW Next にも表示できません。

**AW Next は実績を認識するのに、ゲーム自身のポップアップが出ない。** ゲームのスキーマが不完全です。`steam_settings\achievements.json` がセーブファイルと同じ名前を使っているか確認してください。

Steam で販売されていても Steam の実績をまったく使わないゲームがあり、それらはこの方法では記録できません。ファイル形式と検出ルールは [Goldberg/GBE 技術リファレンス](../goldberg-gbe.md)にあります。

---

**次へ:** [Uplay の設定、R1 と R2](uplay-r2.md)。`steam_api.dll` を読み込まない Ubisoft ゲーム向けの同じ仕組みです。

<div align="center">

[← ドキュメント](README.md) · [技術リファレンス](../goldberg-gbe.md) · [プロジェクトのページ](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
