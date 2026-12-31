---
title: "トラブルシューティング"
description: "ゲームが見つからない、進捗が違う、通知が出ない、プレイ時間、ウイルス対策ソフトや SmartScreen の警告などの対処方法。"
---

# トラブルシューティング

以下の問題にはそれぞれ専用のセクションがあり、確認項目は試す順に並んでいます。

## まずはここから {#start-here}

- 問題が一つのゲームだけですか? まずそのゲームの **[Game Health](game-health.md)** パネルを開いてください。AW Next がゲームを認識し、実績を読み、解除を通知できるかを示し、合う修復を提案します。ほとんどの単独ゲームの問題はそこで解決します。
- アプリ全体の問題ですか? 読み進めてください。**設定 > ヘルプ** の *うまく動かないとき* にも最初の確認項目があります。
- 質問がありますか? [Discord サーバー](https://discord.gg/DjTMrDsXTh)でどうぞ。

Linux でよくある問題 (AppImage が起動しない、キーリングの確認、Wayland でのオーバーレイのショートカット) は [Linux と Steam Deck](linux.md#install) で扱っています。ログは `~/.config/Achievement Watcher Next/logs` にあります。

## ログとローカルデータを開く {#open-logs-and-local-data}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="設定 - 詳細、診断"></picture><br>
<sub>アプリのバージョンと、ログ、データ、アップデート確認へのすばやいアクセス</sub>
</div>

**設定 > 詳細 > 診断** でログやデータのフォルダーを開きます。**詳細** タブは詳細モードでだけ表示されます。**設定** 上部の **インターフェース** を切り替えてください ([シンプルと詳細](getting-started.md#simple-and-advanced)を参照)。

ログの場所は次のとおりです。

```text
%APPDATA%\Achievement Watcher Next\logs
```

バグ報告には、同じカードの **ログをエクスポート (.zip)** を使います。アプリの実行中でも使え、アプリとシステムのバージョンを加え、Windows のユーザー名、キー、パスワードを目印に置き換えます。それでも公開前にファイルを読んでください。自分の名前が付いたフォルダーなどはそのまま残ります。

各ログファイルは 2 MB を超えると `<name>.log.1` に切り替わるので、クラッシュ後も前回のセッションが残ります。起動のたびに、バグ報告に必要な情報 (バージョン、パス、言語、テーマ、各ディスプレイ) を含む `[diag]` ブロックから始まります。

```text
===== session 2026-08-11T00:53:31.890Z pid=19276 =====
[diag] app: Achievement Watcher 3.10.0 (packaged)
[diag] runtime: electron 43.4.0 · chrome 150.0.7871.224 · node 24.18.1 · v8 15.0
[diag] display: 3056414223 1080x1920 @1x work=1080x1872 rotation=270
[diag] display: 3933707034 (primary) 2048x1152 @1.25x work=2048x1104 rotation=0
```

ウィンドウが間違った大きさや位置で開く場合、その後の `[MainWindow]` の行に、表示、移動、サイズ変更、終了のたびにウィンドウがどこにあったかが記録されます。

## ゲームが見つからない {#a-game-is-missing}

1. **設定 > ソース** (または **コンソールとポート**) で、そのゲームのソースがオンか確認します。
2. **設定 > フォルダー** で **スマート検索** を実行し、続けて **設定を生成** で完全なスキャンを行います。
3. ゲームが変わった場所にある場合は、ライブラリやセーブフォルダーを手動で追加します。
4. **インストール済みのゲームのみ表示** をオフにします。ゲームは認識されていても、もうインストールされていないのかもしれません。
5. エミュレーションのゲームは、一度起動してセーブフォルダーを作らせます。

オンラインで名前が見つからなかったゲームも、ローカルの名前か Steam の AppID で表示され、後のスキャンで補われます。

## 実績が未解除のまま、または 0% {#achievements-stay-locked-or-show-0}

解除のファイルがなければ、実績リストが揃っていても 0% です。ゲームの **[Game Health](game-health.md)** パネルを開くと、足りない部分と修復が表示されます。別の PC で遊んだ場合は Steam アカウントを接続してください ([接続済みアカウント](sources.md#connected-accounts)を参照)。

### 間違ったゲームに結び付けられた {#the-wrong-game-was-matched}

右クリックして **AppID を手動で設定…** を選びます。**手動の AppID を解除** で取り消せます。[ゲームの AppID を手動で設定する](advanced.md#set-a-games-appid-by-hand)を参照してください。

### プレイボタンからは動くが、Steam のショートカットからは動かない {#it-works-from-the-play-button-but-not-from-a-steam-shortcut}

Steam 以外のゲームとして Steam に追加したゲームには、ショートカットの開始フォルダー (開始場所) に `steam_appid.txt` が必要です。ないと実績が別の番号で保存されます。Game Health がこれを見つけ、そこにファイルを書き込みます。

### シーンのクラックが何も記録しない {#a-scene-crack-records-nothing}

実績を一切記録しないクラックがあります。1 時間遊んでも何も記録されないと Game Health がそれを伝え、代わりに対応エミュレーターをインストールでき、後で元に戻すこともできます。

RUNE の場合、よくある原因はすべての実績が載っていない `achievements.ini` です。RUNE はリストに載っている実績しか記録せず、一部のゲームは何かを解除する前にそのリストを読み込みます。**新しく検出されたゲームを自動修正** がオンなら、ゲームが動いていないときにスキャンが足りない実績を追加します。オフなら Game Health が **実績リストを補完** を提案し、クラックはそのまま残ります。

### Halo: Campaign Evolved と The Crew Motorfest はオフラインで何も記録しない {#halo-campaign-evolved-and-the-crew-motorfest-record-nothing-offline}

実績はパブリッシャーのサーバーが付与するため、クラックやエミュレーターでは記録できません。

### Nemirtingas Epic のゲームが何も記録しない {#a-nemirtingas-epic-game-records-nothing}

ゲームの Game Health パネルに **Epic エミュレーター** の行があります。

1. エミュレーターの `SavePath` は `"appdata"` でなければなりません。
2. Epic の起動引数が必要なゲームもあり、その場合は行に **Epic の起動引数を追加** が表示されます。
3. 起動時にゲームがクラッシュする場合は、エミュレーターのオーバーレイをオフにします (`"Plugins": { "Overlay": { "Enabled": false } }`)。

### Ubisoft のゲームに Steam の修復が提案される {#a-ubisoft-game-gets-the-steam-repair}

フォルダーを再スキャンし、ソースのアイコンを確認します。それでも違う場合は、`parser.log` とゲームのフォルダー名を添えて報告してください。

ほかの手順: [Goldberg と GBE Fork の設定](emulator-setup.md#common-problems)、[Goldberg Uplay R2 の設定](uplay-r2.md#achievements-remain-at-0)。

### Ubisoft の修正が RELOADED のゲームを拒否する {#the-ubisoft-fix-refuses-a-reloaded-game}

その Uplay ローダーはすべての呼び出しをクラック自身の Ubisoft エミュレーターに渡すだけなので、置き換えるとゲームが起動しなくなります。そのため修正はそれに触れません。代わりに実績プロキシをオンにして Game Health から設定してください。[実績プロキシ](uplay-r2.md#the-achievement-proxy) を参照してください。

## 名前、説明、画像がない {#names-descriptions-or-artwork-are-missing}

- AW Next が再試行できるよう、オンラインで更新します。
- ゲームの Steam AppID が正しいか確認します。間違っていると別のゲームのデータになります。
- ゲームのカバーのオプションで再試行するか、自分の画像を選びます。

タイトルが数字のカードは、名前がまだ見つかっていない Steam AppID です。後のスキャンで直ります。どのソースにもない隠し説明は隠れたままです。

ゲームのアップデートで実績が追加された場合や、説明が別の言語で表示される場合は、ゲームを右クリックして **ゲームデータを更新** を選びます。ライブラリ全体には **設定 > 詳細 > 実績リストを再確認** を使います。そうしないとリストの再確認は 3 日ごとです。

## 通知が表示されない {#notifications-do-not-appear}

1. ゲームの **Game Health** パネルの「通知」の行を読みます。最後の通知がどう送られたか、その理由が書かれています。
2. **設定 > 通知** のテストボタンを試します。
3. 表示モードとプリセットを確認します。**自動** では、ゲーム内のポップアップが出ない代わりに意図的に Windows 通知が出ることがよくあります。[通知](notifications.md#how-automatic-decides)を参照してください。
4. Windows が AW Next の通知を許可しているか確認します。
5. プレイ中だけ起きる場合は、**設定 > 通知** で **優先度の高い通知** をオンにし、Windows の確認を承認します。
6. 排他的フルスクリーンではなくボーダーレスウィンドウでゲームを試します。

ライブラリは更新されるのに通知が出ないなら、問題は通知です。ライブラリも変わらないなら、まずゲームのソースを確認してください。

## OBS のブラウザソースが空のまま {#the-obs-browser-source-stays-empty}

1. **設定 > キャプチャ > OBSブラウザソース** の **プレビュー** を押すか、`http://127.0.0.1:8082/obs/?test=1` を開きます。10 秒ごとにサンプルのカードが出るなら AW Next は動いており、問題は OBS 側のソース設定です。
2. 何も出ない: ほかのプログラムか 2 つ目の AW Next がポート 8082 を使っています。
3. 実績と実績の間の空白ページは正常です。
4. **設定 > 通知 > 連携** で **ローカル配信 (port 8082)** がオンか確認します。

[配信で実績を表示する (OBS)](notifications.md#show-unlocks-on-stream-obs)を参照してください。

## プレイボタンでゲームが起動しない {#a-game-will-not-start-from-the-play-button}

管理者権限が必要なゲームがあり、Windows は通常の方法での起動を拒否します (ログに `EACCES`)。その場合 AW Next はゲームだけに Windows の確認 (UAC) を表示し、承認すればゲームが起動します。それも失敗した場合は、管理者として再試行するよう提案します。確認を閉じると起動が取り消されるだけです。

## プレイ時間が記録されない {#playtime-is-not-tracked}

AW Next はゲームの実行ファイルを追跡します。ランチャーや別名のプログラムが代わりに起動する場合は、ゲームを右クリックして設定を開き、プレイ中も開いたままの実行ファイルを選び、ゲームを起動し直します。

合計が間違っている場合は **実績とプレイ時間 > プレイ時間を編集…** を使います ([ゲームのプレイ時間を編集する](advanced.md#editing-a-games-playtime)を参照)。

## PlayStation のトロフィーが取り込まれない {#playstation-trophies-do-not-import}

- *PlayStation のセッションが期限切れです*: **設定 > アカウント** でアカウントを接続し直します。
- *PlayStation が速度を落とすよう求めています* または *PlayStation により一時停止*: Sony がリクエスト数を制限しています。数分後に **今すぐ更新** を押すと、止まったところから続きます。
- *このアカウントにはまだトロフィーリストがありません*: 取り込むトロフィーがありません。

## アップデートが止まる、または拒否される {#an-update-is-stuck-or-refused}

同じファイルでダウンロードが失敗し続ける場合は、**設定 > 詳細 > キャッシュを消去** を使ってから、もう一度アップデートを確認します。削除されるのは再ダウンロードできるファイルだけです。

### アップデートが拒否された {#update-refused}

すべてのアップデートは、インストール前にプロジェクトの署名証明書で確認されます。拒否はほぼ必ず、ファイルが壊れたか改変されたことを意味します。上記のとおりキャッシュを消去するか、[公式リリースページ](https://github.com/Shirowwww/Achievement-Watcher-Next/releases)からダウンロードし直してください。

## ウイルス対策ソフトや SmartScreen の警告 {#antivirus-or-smartscreen-warning}

リリースは公的な認証局ではなくプロジェクト独自の証明書 (`CN=Shirow`) で署名されているため、Windows SmartScreen が警告することがあります。証明書をインストールする必要はなく、AW Next はまさにこの署名があるアップデートだけをインストールします。ダウンロードは[公式リリースページ](https://github.com/Shirowwww/Achievement-Watcher-Next/releases)からだけにしてください。システムの保護は決して無効にせず、公式リリースのファイルが隔離された場合は誤検出としてウイルス対策ソフトの開発元に報告してください。

### リリースを自分で確認する {#checking-a-release-yourself}

公開されたインストーラーはすべて、SHA-256 で VirusTotal を検索できます。

```powershell
Get-FileHash "Achievement.Watcher.Setup.3.13.3.exe" -Algorithm SHA256
```

`https://www.virustotal.com/gui/file/<the hash it prints>` を開きます。現在のリリースでは
[3.13.3 のインストーラー](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195)
(`337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195`) です。

エミュレーターのファイルを含むビルドでのいくつかの検出は、下で説明する誤検出です。大切なのは、ハッシュが公開されたファイルと一致することです。

### エミュレーターのファイルが検出される {#the-emulator-files-are-flagged}

これは誤検出です。ストアを起動せずに実績を記録するには、ゲームに代わりのファイル (Steam エミュレーターの GBE Fork、または Ubisoft ローダー) が必要です。ウイルス対策ソフトはまさにこれを監視しています。

これらのファイルが書き込まれるのは次のときだけです。

| 操作 | 書き込まれるもの |
|---|---|
| ゲームのメニューや設定から修復を実行する | そのゲームのフォルダーへ、エミュレーターまたはローダー |
| **設定 > Ubisoft / Uplay R1/R2** を開く | AW Next のキャッシュへ、同梱のローダー |
| **新しく検出されたゲームを自動修正** をオンにする | 同じものを、スキャン中に必要な各ゲームへ |
| Ubisoft のゲームに実績プロキシを設定する | プロキシの DLL。AW Next のキャッシュに一度だけダウンロードし、そのゲームのフォルダーに置きます |

AW Next を起動するだけでは何も書き込まれません。自動修復は既定でオフで、始める前に警告し、Windows Defender の除外を追加する選択肢を示します。

ファイルが隔離された場合、AW Next はそれを知らせ、Windows Defender でフォルダーを許可するボタンと、ファイルを戻すボタンを表示します。**設定 > Ubisoft / Uplay R1/R2 > 内蔵 DLL を復元** でもいつでもローダーを戻せます。

ウイルス対策ソフトが示したファイルを許可するか、`%APPDATA%\Achievement Watcher Next\cache` を除外してください。ゲームフォルダーのコピーが何度も消える場合は、そのフォルダーも除外します。Windows Defender は GBE Fork のダウンロードを `Trojan:Win32/Suschil!rfn` と呼ぶことがありますが、同じ誤検出です。

どちらもオープンソースのプロジェクトです。Steam エミュレーターは公式の [GSE Fork リリース](https://github.com/Detanup01/gbe_fork)から取得し、Ubisoft ローダーはリポジトリの `app/resources/uplayR1/` と `app/resources/uplayR2/` にあります。AW Next は修復で使う前に、既知の指紋と照合します。 実績プロキシは `tools/uplay-proxy/` (Mofi の Ubisoft_Ach_Hub) からビルドされ、AW Next のリリースに添付され、同じように照合されます。

### AW Next の実行中にウイルス対策ソフトが反応する {#an-antivirus-reacts-while-aw-next-runs}

ウイルス対策ソフトの中には (Kaspersky、Bitdefender など) プログラムの動作で判断するものがあります。反応した場合は検出名を正確に控え、そのファイルを誤検出として報告してください。Kaspersky なら [opentip.kaspersky.com](https://opentip.kaspersky.com) でファイルを検索し、**Submit to reanalyze** を選びます。

## ウィンドウが開かない {#the-window-does-not-open}

- アプリが非表示で起動した場合に備えて、トレイのアイコンをクリックします。
- タスクマネージャーで止まった AW Next のプロセスを終了し、もう一度起動します。
- 環境変数に `ELECTRON_RUN_AS_NODE` が設定されている場合は (一部の開発ツールが設定します) 削除してください。これがあると AW Next はウィンドウなしで起動します。
- ウィンドウがしばらく表示されるなら、**設定 > 一般 > ハードウェアアクセラレーションを無効化** を試します。
- `renderer.log` と `Achievement Watcher.log` で最初のエラーを探します。

## 新しいプロファイルで始める {#start-with-a-fresh-profile}

残したいものをバックアップしてから行ってください。

1. トレイから AW Next を終了します。
2. `%APPDATA%\Achievement Watcher Next` の名前を `Achievement Watcher Next.backup` に変えます。
3. アプリを起動して、もう一度試します。

問題が消えたら、必要なものだけをコピーして戻します。名前の変更なら戻せますが、削除では戻せません。

## 問題を報告する {#report-the-problem}

まず[既存の issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues)を検索してください。該当するものがなければ、アプリのバージョン、Windows のバージョン、関係するソース、手順、エクスポートしたログを添えて新しく作成してください。

---

**関連:** 短い答えは [よくある質問](faq.md) · メンテナンス、キャッシュ、リセットは[詳細ツール](advanced.md) · 一つのゲームの問題は [Game Health](game-health.md)。

技術的な詳細: [Goldberg/GBE リファレンス](../goldberg-gbe.md)と[アーキテクチャ](../architecture.md)。

<div align="center">

[← ドキュメント](README.md) · [はじめに](getting-started.md) · [プロジェクトのページ](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
