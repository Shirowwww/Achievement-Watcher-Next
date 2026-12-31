---
title: "Goldberg Uplay のセットアップ、R1 と R2"
description: "対応する Ubisoft のゲームで Uplay R1 と R2 のローダーを使って実績を設定し、安全に修復します。"
---

# Goldberg Uplay の設定 (R1 と R2)

一部の Ubisoft ゲームは Ubisoft Connect の代わりに Goldberg Uplay ローダーを通して動きます。AW Next はこのローダーを設定して、実績が記録されるようにできます。公式の Ubisoft Connect でインストールしたゲームには一切触れません。

ローダーには 2 種類あります: おおむね 2019 年以降のゲーム用の **R2** と、それより古いゲーム用の **R1** です。AW Next はゲームがどちらを使っているかを判断し、そちらを修復します。

> [!WARNING]
> 修復はゲームのファイルを変更します。所有しているゲームにだけ使ってください。

## ゲームを修復する {#repair-a-game}

1. ゲームのライブラリを **設定 > フォルダー** に追加し、スキャンを待ちます。
2. ゲームの **Game Health** パネルを開き、**Uplay R1/R2 のセットアップを診断** を読みます。
3. **Ubisoft の実績修正を適用…** を実行し、ゲームを一度起動します。

修復が変更するファイルは先に `<game>\.aw-backups\` にバックアップされ、修復が失敗すると元に戻されます。

**設定 > Ubisoft / Uplay R1/R2** (詳細モード) には、多数のゲームをまとめて扱う同じツールがあります。

<div align="center">
<picture><source srcset="../assets/shot/uplay-r2-panel-800.webp 800w, ../assets/shot/uplay-r2-panel-1280.webp 1280w, ../assets/shot/uplay-r2-panel.webp 1484w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/uplay-r2-panel.png" width="720" height="535" alt="設定 - Ubisoft / Uplay R2"></picture><br>
<sub>ゲームに触れる前にローダーのファイルを確認します</sub>
</div>

- **新しく検出されたゲームを自動修正**: Steam / GBE Fork と同じスイッチです。既定ではオフです。
- **検出された Uplay R1/R2 ゲームを修復**: 確認の後、検出したゲームをまとめて修復します。
- **DLL をインポートまたは置換** / **内蔵 DLL を復元**: 自分のローダーを使うか、AW Next に付属のものに戻します。自分のファイルは正しい種類の動作する Uplay ローダーである必要があります。

## 不明なゲームを Steam 版と結び付ける {#linking-an-unmapped-game-to-its-steam-release}

AW Next は Ubisoft ゲームの実績名に Steam 版を使い、ほとんどのゲームでは自動で見つけます。見つからないときは、ゲームを右クリックして **ゲームを特定（Steam アプリ ID）** を選びます。確認できない組み合わせは拒否されます。間違えると別のゲームのリストを書き込むことになるからです。Brawlhalla や The Crew 2 など一部のタイトルは、Ubisoft Connect でゲームの実績ページを一度開くと見つかることがあります。

## 実績を一度も要求しないゲーム {#a-game-that-never-asks-for-an-achievement}

一部のゲーム (たとえば Avatar: Frontiers of Pandora) はサインアウトしていると判断して実績を一度も要求しないため、設定が正しく見えても何も記録されません。Game Health がこれを見つけると **オフラインで実績を有効にする** を提案します。これはゲームの隣にダミーのキーを置くもので、アカウントは使わず、どこにも何も送りません。一部のゲームを壊すことがあるため、自動では追加されません。

**オンにした後、ゲームを一度起動してください。** **オフラインの実績を無効にする** でキーを取り除きます。これは R2 ローダーだけに当てはまります。

## 実績プロキシ {#the-achievement-proxy}

Ubisoft の修正を適用できないリリースがあります。Uplay ローダーがすべての呼び出しをクラックに渡すだけの RELOADED 版、ローダーの署名を確認するゲーム、修正しても壊れたままの環境などです。こうした場合、AW Next は Mofi の [Ubisoft_Ach_Hub](https://github.com/Mofi317/Ubisoft_Ach_Hub) をもとにした実績プロキシを設定できます。ゲーム自身のローダーはそのまま動き、プロキシがその前に入って、ゲームが与えた実績を AW Next が読む場所へコピーします。

1. **設定 > Ubisoft / Uplay R1/R2 > 実績プロキシ** をオンにします。既定ではオフです。
2. ゲームの **Game Health** パネルを開き、**実績プロキシを設定** を選びます。AW Next がゲームに合った版を選び、一度だけダウンロードします。
3. ゲームを起動して実績を解除します。

Game Health またはゲームのメニューの **実績プロキシを削除** で、元のファイルがそのまま戻ります。プロキシを入れてゲームが起動しなくなったら削除してください。

## 実績が 0% のまま {#achievements-remain-at-0}

- ゲームのアップデートで修復が元に戻ることが多いので、アップデート後は **Uplay R1/R2 のセットアップを診断** をもう一度実行します。
- **設定 > Ubisoft / Uplay R1/R2** の **診断ログ** をオンのまま (既定) にしておきます。ローダーが DLL の隣に `upc_r2.log` (または `upc_r1.log`) を書き、Game Health がそれを読んでゲームが何を要求したかを判断します。
- `%APPDATA%\Achievement Watcher Next\logs\parser.log` を確認します。

ウイルス対策ソフトがローダーのファイルを削除した場合は、Game Health がそれを知らせ、フォルダーの許可とファイルの復元を提案します。[エミュレーターのファイルが検出される](troubleshooting.md#the-emulator-files-are-flagged)を参照してください。

技術的な詳細は [Uplay R1/R2 リファレンス](../uplay-reference.md)にあります。

<div align="center">

[← ドキュメント](README.md) · [トラブルシューティング](troubleshooting.md) · [プロジェクトのページ](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
