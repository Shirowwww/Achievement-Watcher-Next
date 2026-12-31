---
title: "実績トラッカーの FAQ"
description: "Achievement Watcher Next のアカウント、ソース、通知、安全性、バックアップ、対応プラットフォームについての短い答え。"
---

# 実績トラッカーのよくある質問

よくある質問への短い答えです。それぞれ詳しいガイドへのリンクがあります。

## はじめに {#getting-set-up}

### Steam Web API キーやアカウントは必要ですか? {#do-i-need-a-steam-web-api-key-or-an-account}
いいえ。実績リストはキー不要の公開ソースから取得します。Steam の実績はこの PC の Steam のファイルから読むので、非公開プロフィールでもここで遊んだゲームはすべて動作します。アカウントは任意です。**設定 > アカウント** で Steam、Epic、Xbox PC、PlayStation、EA、Rockstar Games、RetroAchievements を接続すると、ほかの PC で遊んだゲームなど、この PC からは見えないものが追加されます。セッションはこの PC に暗号化して保存されます。[接続済みアカウント](sources.md#connected-accounts)を参照してください。

### どの OS で動きますか? {#which-platforms-does-it-run-on}
Windows 10 と 11、Linux (x64) です。ほかにインストールするものはありません。

### Linux や Steam Deck で動きますか? {#does-it-run-on-linux-or-the-steam-deck}
Linux ではベータとして動きます。GNOME と KDE Plasma 向けのネイティブ AppImage で、Wayland でも X11 でも使えます。Steam と Proton、Wine、Lutris、Heroic、Bottles で動かすゲームを見つけ、自動で更新されます。Steam Deck でもベータとして動き、デスクトップモードと、Decky プラグインを使ったゲームモードに対応します。[Linux と Steam Deck](linux.md)を参照してください。

### RetroAchievements に対応していますか? {#does-it-support-retroachievements}
はい。**設定 > コンソールとポート** で **RetroAchievements** をオンにし、**設定 > アカウント** でユーザー名と Web API キーを入力します。ゲームは自動で入り、エミュレーターの実行中は新しい実績が通知されます。[RetroAchievements](sources.md#retroachievements)を参照してください。

### PlayStation のトロフィーは表示されますか? {#does-it-show-playstation-trophies}
はい。**設定 > アカウント** で PlayStation アカウントを接続すると (サインインは Sony のページで行います)、ゲームとトロフィーが各トロフィーの Sony の取得率と一緒に入ります。サインインは数週間続き、自動で更新されます。脱獄済みの PS3 や PS4 も同じタブから FTP で読めます。[接続済みアカウント](sources.md#connected-accounts)を参照してください。

### オフラインで使えますか? {#does-it-work-offline}
はい。ローカルのゲームと、一度見たものはすべて使えます。名前、説明、画像は一度だけダウンロードされ、`%APPDATA%\Achievement Watcher Next\steam_cache` (Linux では `~/.config/Achievement Watcher Next/steam_cache`) に保存されます。

### シンプルモードを選ぶと何か失いますか? {#do-i-lose-anything-by-choosing-simple-mode}
いいえ。シンプルは表示を隠すだけで、何もオフにしません。詳細に戻せば、すべての項目が値とともに戻ります。[はじめに](getting-started.md#simple-and-advanced)を参照してください。

### 持っているのにインストールしていないゲームや、別の PC の実績も表示できますか? {#can-it-show-games-i-own-but-never-installed-or-unlocks-from-another-pc}
はい。Steam ソースを **所有** にして Steam アカウントを接続し、**設定 > アカウント** で **所有しているゲームを追加** または **Steam ファミリーで共有されているゲームを追加** をオンにします。ライブラリが大きいと最初のスキャンがかなり長くなるため、どちらも既定ではオフです。この PC に何もないゲームは Steam プロフィールから読みます。プロフィールのゲームの詳細を公開にする必要があります。[接続済みアカウント](sources.md#connected-accounts)を参照してください。

## ライブラリ {#the-library}

### ゲームが表示されない {#a-game-is-missing}
**設定 > ソース** (または **コンソールとポート**) でそのソースがオンか確認し、**設定 > フォルダー** で **スマート検索** を実行し、**インストール済みのゲームのみ表示** をオフにします。確認項目の全体は[トラブルシューティング](troubleshooting.md#a-game-is-missing)にあります。

### ゲームに「実績なし」と表示される {#a-game-shows-no-achievements}
そのゲームには実績がありません。ライブラリに残り、プレイ時間も記録されますが、達成率の統計には含まれません。**設定 > 外観 > ライブラリのタイル** の **「実績なし」ラベル** でその文字をタイルに書くか空欄にします。

### 実績を解除したのに 0% と表示される {#a-game-shows-0-although-i-have-unlocked-achievements}
AW Next は実績リストを見つけましたが、解除のファイルが見つかりません。ゲームの [Game Health](game-health.md) パネルを開くと、足りない部分と合う修復が表示されます。

### 手動で追加したゲームに「プレイ時間のみ」と表示される {#a-game-i-added-by-hand-says-playtime-only}
AW Next はプレイ時間を記録していますが、この PC にはまだ実績を記録するものがありません。エミュレーター修正を適用するか、ゲームが実績を保存するフォルダーを追加してください。[Game Health](game-health.md#the-states)を参照してください。

### リパックのフォルダーや「QuickSFV」がゲームとして表示される {#a-repack-folder-or-quicksfv-shows-up-as-a-game}
古いバージョンはリパックのインストーラーやツールをゲームと誤認していました。現在の AW Next はそれらを飛ばします。古い項目を一度だけ隠すか削除すれば、もう戻りません。

### LuaTools や SteamTools で Steam に追加したゲームに実績が出ない {#a-game-i-added-to-steam-with-luatools-or-steamtools-shows-no-achievements}
Steam から起動して何か解除してください。Steam が実績を記録し、AW Next は **設定 > ソース** の Steam の設定にかかわらずそれを読みます。GreenLuma のゲームも読みます。Steam のゲームがオフのとき、隠れたままになることがあるのは、接続した Steam アカウントが所有するゲームだけです。

### 同じゲームが 2 回表示されるのはなぜ? {#why-does-the-same-game-appear-twice}
2 つのソースが見つけたためです。**設定 > 一般** の **重複を統合** でまとめられます。片方が古いセーブフォルダーなら削除してください (削除したゲームは **設定 > 一般** の下部に一覧表示されます)。

### ゲームのアップデートで追加された実績が見えない {#a-game-update-added-achievements-and-i-do-not-see-them}
リストは 3 日ごとに再確認されます。今すぐ確認するには **設定 > 詳細 > 実績リストを再確認** を使います。

### ゲームが間違った Steam 版に結び付けられた {#a-game-was-matched-to-the-wrong-steam-release}
右クリックして **AppID を手動で設定…** を選びます。[ゲームの AppID を手動で設定する](advanced.md#set-a-games-appid-by-hand)を参照してください。

## 通知 {#notifications}

### 実績を解除しても何も表示されない {#nothing-appears-when-i-unlock-something}
まずゲームの [Game Health](game-health.md) パネルの「通知」の行を見て、次に[テストや実績が表示されないとき](notifications.md#if-a-test-or-unlock-does-not-appear)に従ってください。

### 特定のゲームでだけオーバーレイのポップアップが出ない {#the-overlay-popup-does-not-show-in-one-particular-game}
そのゲームはおそらく排他的フルスクリーンで、ポップアップを描画できません。**自動** では、代わりに Windows 通知を表示します。それでも何も出ない場合は、ゲームをボーダーレスウィンドウにしてください。[自動モードの判断方法](notifications.md#how-automatic-decides)を参照してください。

### プレイ中に通知が隠れる {#notifications-are-hidden-while-i-play}
Windows の応答不可モードです。**優先度の高い通知** をオンにして Windows の確認を承認してください。[Windows の優先度の高い通知](notifications.md#priority-windows-notifications)を参照してください。

### ポップアップの見た目を変えたり、デザインを共有したりできますか? {#can-i-change-how-the-popup-looks-or-share-a-design}
はい。10 個のプリセットが付属し、**通知プリセット** タブで自分のものを作れ、どのプリセットも 1 つの `.awpreset` ファイルにエクスポートできます。[通知プリセット](presets.md)を参照してください。

### 配信に実績を表示できますか? {#can-i-put-unlocks-on-my-stream}
はい。OBS のブラウザソースを使います。アドレスは **設定 > キャプチャ > OBSブラウザソース** にあります。[配信で実績を表示する (OBS)](notifications.md#show-unlocks-on-stream-obs)を参照してください。

### オーバーレイとポップアップは同じものですか? {#is-the-overlay-the-same-thing-as-the-popup}
いいえ。ポップアップは一つの実績を知らせます。**オーバーレイ** はゲームの実行中に `Ctrl+Shift+K` で開く実績の一覧です。[オーバーレイガイド](overlay.md)を参照してください。

### Linux でゲーム中に Ctrl+Shift+K が効かない {#on-linux-ctrlshiftk-does-nothing-in-my-game}
Wayland では、AW Next はネイティブの Wayland ゲームで押されたキーを認識できません。デスクトップのキーボード設定で、キーを `/home/you/.local/bin/achievement-watcher --toggle-overlay` に割り当ててください (`you` は自分のユーザー名に置き換えます)。[オーバーレイのショートカット](linux.md#overlay-shortcut)を参照してください。

## 安全とデータ {#safety-and-data}

### AW Next はゲームを変更したり、PC の外に何かを送ったりしますか? {#does-aw-next-modify-my-games-or-send-anything-off-my-pc}
実績を読むだけでは何も変わりません。修復ツール (ゲームの右クリックメニューの **エミュレーターとツール** と、設定のエミュレーター関連のタブ) はゲームフォルダーに書き込みますが、必ずあなたの確認の後で、バックアップを取ります。自動修復は既定でオフです。所有しているゲームにだけ使ってください。データの照会と、接続したアカウント以外に、この PC から出ていくものはありません。[この PC から出ていくもの](README.md#what-leaves-this-pc)を参照してください。

### ウイルス対策ソフトがファイルを検出または削除した {#my-antivirus-flagged-or-removed-a-file}
ほぼ確実に Steam エミュレーターか Ubisoft ローダーで、誤検出です。これらのファイルは Steam や Ubisoft Connect の代わりになるもので、まさにウイルス対策ソフトが監視する動作です。書き込まれるのは、修復を実行したとき、Ubisoft のタブを開いたとき、自動修復をオンにしたときだけです。自分で設定する Ubisoft の実績プロキシも同じです。ファイルを許可するか、`%APPDATA%\Achievement Watcher Next\cache` を除外してください。保護を無効にしないでください。[トラブルシューティング → ウイルス対策](troubleshooting.md#antivirus-or-smartscreen-warning)を参照してください。

### Windows SmartScreen がインストーラーについて警告する {#windows-smartscreen-warns-about-the-installer}
リリースは商用ではなくプロジェクト独自の証明書で署名されているため、SmartScreen が確認を求めることがあります。この証明書をインストールする必要はなく、内蔵のアップデートはこの証明書で署名されたファイルだけをインストールします。ダウンロードは[公式リリースページ](https://github.com/Shirowwww/Achievement-Watcher-Next/releases)からだけにしてください。インストーラーを自分で確認するには、`Get-FileHash <installer> -Algorithm SHA256` を実行して `https://www.virustotal.com/gui/file/<hash>` を開きます。現在のリリースは
[3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195)
です。[トラブルシューティング → リリースを自分で確認する](troubleshooting.md#checking-a-release-yourself)を参照してください。

### Linux でキーリングの確認が出るのはなぜ? {#on-linux-why-does-a-keyring-prompt-appear}
AW Next はサインイン情報をデスクトップのキーリングで暗号化します。自動ログインではキーリングがロックされたままなので、デスクトップがロック解除を求めます。キャンセルしても問題ありません。アプリは動き続け、次回の起動時にもう一度尋ねます。[キーリングの確認](linux.md#keyring-prompt)を参照してください。

### データはどこにあり、アップデートで消えますか? {#where-is-my-data-and-does-updating-lose-it}
すべて `%APPDATA%\Achievement Watcher Next` (Linux では `~/.config/Achievement Watcher Next`) にあり、アップデートしても残ります。初回起動時には古い Achievement Watcher のフォルダーも変更せずに取り込みます。アップデートは変わった部分だけをダウンロードします。[アップデートと既存のデータ](getting-started.md#updates-and-existing-data)を参照してください。

### 次のリリース前に修正を受け取れますか? {#can-i-get-a-fix-before-the-next-release}
はい。Nightly ビルドで受け取れます。GitHub のリリースページと Discord の #nightly チャンネルで公開されます。新しい反面、テストは少なめです。**設定 > 一般 > アップデートチャンネル > Nightly** を選び、いつでも **安定版** に戻せます。[Nightly ビルド](getting-started.md#nightly-builds)を参照してください。

### 新しい PC に移行したり、設定をバックアップしたりするには? {#how-do-i-move-to-a-new-pc-or-back-up-my-setup}
**設定 > 詳細 > プロファイルのバックアップ > プロファイルをエクスポート…** で、設定、ライブラリの選択、プリセット、テーマ、カバー、プレイ時間を 1 つの `.awbackup` ファイルに保存します。新しい PC では **プロファイルを復元…** を選ぶと、次回の起動時に適用されます。サインイン情報は保存されないので、アカウントを接続し直してください。エクスポートの前に **エミュレーターのセーブを含める** をオンにすると、エミュレーターで遊ぶゲームの実績とセーブも一緒に移せます。[プロファイルのバックアップ](advanced.md#profile-backup)を参照してください。

### ポータブル版はありますか? {#is-there-a-portable-version}
はい。ポータブル ZIP はアプリとデータを 1 つのフォルダーにまとめます。新しいバージョンが出ると、インストールする代わりにリリースページを開きます。新しいアーカイブを古いフォルダーに上書き展開すれば、データは残ります。

### 完全に終了するには? {#how-do-i-quit-completely}
ウィンドウを閉じても、記録を続けるために AW Next はシステムトレイに残ります。トレイのメニューから終了してください。

## プロジェクト {#the-project}

### Goldberg、GBE Fork、CODEX のゲームで使えますか? {#does-it-work-with-goldberg-gbe-fork-and-codex-games}
はい。AW Next は Goldberg、GBE Fork、CODEX、RUNE、CPY が書くファイルを読み、ゲームに GBE Fork をインストールして修復することもできます。[対応ソース](sources.md)と [Goldberg と GBE Fork の設定](emulator-setup.md)を参照してください。

### Xan105 の Achievement Watcher と同じアプリですか? {#is-this-the-same-app-as-xan105s-achievement-watcher}
その後継です。darktakayanagi の 2.x ブランチを引き継ぎ、新しいランタイム、Linux 対応、より多くのソース、ゲームごとの状態レポートとガイド付き修復を備えています。[比較](comparison.md)を参照してください。

### ゲーム、キー、アカウントを手に入れられますか? {#can-it-get-me-games-keys-or-accounts}
いいえ。issue トラッカーでもその手助けはできません。AW Next にゲームのファイルは含まれず、オンラインの所有確認も回避しません。

### バグを見つけた、またはアイデアがある {#i-found-a-bug-or-have-an-idea}
アプリのバージョン、Windows のバージョン (または Linux のディストリビューションとデスクトップ)、関係するソース、ログを添えて [issue を開いて](https://github.com/Shirowwww/Achievement-Watcher-Next/issues)ください。セキュリティの問題は[セキュリティポリシー](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md)に従って非公開で報告してください。質問は [Discord サーバー](https://discord.gg/DjTMrDsXTh)でどうぞ。

---

**まだ解決しませんか?** [トラブルシューティング](troubleshooting.md)で問題を順に確認できます。

<div align="center">

[← ドキュメント](README.md) · [プロジェクトのページ](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
