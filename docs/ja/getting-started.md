---
title: "はじめに"
description: "Achievement Watcher Next のインストール、初回ガイド、シンプルと詳細の選択、ゲームの検索、アプリを最新に保つ方法を説明します。"
---

# はじめに

AW Next をインストールして初回ガイドに答えると、ゲームが実績と一緒に表示されます。

AW Next は Windows 10 と 11、および Linux (x64) で動作します。Linux では [Linux と Steam Deck](linux.md) の手順で AppImage をインストールしてからここに戻ってください。以下の内容はすべて同じで、`%APPDATA%\Achievement Watcher Next` の代わりに `~/.config/Achievement Watcher Next` を使います。

## インストール {#install}

Windows の場合:

1. [最新リリース](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest)から `Achievement.Watcher.Setup.<version>.exe` をダウンロードします。データをアプリの隣に置きたい場合は、代わりに `Achievement.Watcher.Portable.<version>.zip` を選びます。
2. インストーラーを実行し、スタートメニューから AW Next を開きます。

Linux の場合 (x64、ベータ):

1. 同じリリースから `Achievement.Watcher.<version>.AppImage` をダウンロードします。
2. `chmod +x` で実行可能にしてから実行します。FUSE 2 が必要です (Ubuntu 24.04 では `libfuse2t64`)。

データは次の場所に保存されます。

| システム | フォルダー |
|---|---|
| Windows | `%APPDATA%\Achievement Watcher Next` (ポータブル版はアプリの隣の `data` フォルダー) |
| Linux | `~/.config/Achievement Watcher Next` |

> [!WARNING]
> インストーラーは商用ではなくプロジェクト独自の証明書 (`CN=Shirow`) で署名されているため、Windows SmartScreen が確認を求めることがあります。[ウイルス対策ソフトや SmartScreen の警告](troubleshooting.md#antivirus-or-smartscreen-warning)を参照してください。

## 初回起動 {#first-launch}

初回起動ガイドは 6 つのステップでいくつか質問をします。

<div align="center">
<picture><source srcset="../assets/shot/onboarding-dialog-800.webp 800w, ../assets/shot/onboarding-dialog-1280.webp 1280w, ../assets/shot/onboarding-dialog-1920.webp 1920w, ../assets/shot/onboarding-dialog.webp 2204w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-dialog.png" width="720" height="474" alt="初回起動ガイド。言語とシンプルまたは詳細のインターフェースを選びます"></picture><br>
<sub>最初のステップ: 言語と、シンプルまたは詳細のインターフェース</sub>
</div>

1. **基本**: 言語 (インターフェースとゲームデータ) と、インターフェースのシンプルまたは詳細 (下記参照)。
2. **プロフィール**: ヘッダーに表示する名前、任意のアバター、メインの Steam アカウント。
3. **ゲーム**: AW Next がこの PC で見つけたもの。足りないものがあるときだけフォルダーを追加します。
4. **ソース**: 任意のサインイン。スキップして後で **設定 > アカウント** から接続できます。インストール済みのものはすでに読み込まれるので、**ソースを微調整** は折りたたまれたままです。
5. **外観と通知**: テーマと実績の表示方法。**通知をテスト** ボタン付きです。
6. **完了**: 各選択に **変更** ボタンが付いたまとめ。

<div align="center">
<picture><source srcset="../assets/shot/onboarding-ready-dialog-800.webp 800w, ../assets/shot/onboarding-ready-dialog-1280.webp 1280w, ../assets/shot/onboarding-ready-dialog-1920.webp 1920w, ../assets/shot/onboarding-ready-dialog.webp 2204w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-ready-dialog.png" width="720" height="474" alt="初回起動ガイドの最後のステップ。まとめと「知っておくと便利」のカード" loading="lazy" decoding="async"></picture><br>
<sub>最後のステップ: 各選択と変更ボタン、そして知っておくと便利な機能</sub>
</div>

**セットアップをスキップ** は回答を保持して最初のスキャンを始めます。**設定 > 一般** からガイドをもう一度開けます。

サインインは **設定 > アカウント** にあります。どれも任意で、この PC だけでは見えないものを追加します。

<div align="center">
<picture><source srcset="../assets/shot/accounts-panel-800.webp 800w, ../assets/shot/accounts-panel-1280.webp 1280w, ../assets/shot/accounts-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/accounts-panel.png" width="720" height="528" alt="設定、アカウント: Steam、Epic Games、Xbox PC、RetroAchievements、PlayStation、Rockstar Games、EA がそれぞれ別の行に並んでいます" loading="lazy" decoding="async"></picture><br>
<sub>すべてのサインインを 1 ページに表示。どれも任意です</sub>
</div>

## シンプルと詳細 {#simple-and-advanced}

**設定** 上部の **インターフェース** でいつでも切り替えられます。

<div align="center">
<picture><source srcset="../assets/shot/settings-panel-800.webp 800w, ../assets/shot/settings-panel-1280.webp 1280w, ../assets/shot/settings-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/settings-panel.png" width="720" height="528" alt="AW Next の設定" loading="lazy" decoding="async"></picture><br>
<sub>インターフェースの切り替えはパネルのタイトルの横にあり、検索欄はすべてのタブを探します</sub>
</div>

- **シンプル** は普段使うタブを表示します: 一般、外観、コントローラー、通知、通知プリセット、キャプチャ、ソース、アカウント、コンソールとポート、フォルダー、ヘルプ、新機能。
- **詳細** は **Steam / GBE Fork**、**Ubisoft / Uplay R1/R2**、**詳細** のタブと、ほかのタブの追加オプションを表示します。

シンプルは表示を隠すだけです。記録、スキャン、通知は同じように動き、戻したときも値はそのままです。Game Health はシンプルでは短い判定を、詳細では正確なファイルと数を示します。既存のインストールは詳細になります。

### 検索、ヘルプ、新機能 {#search-help-and-whats-new}

- **設定** 上部の検索欄はすべてのタブをまとめて探します。`Ctrl+F` で移動し、`Esc` で消去します。
- **設定 > ヘルプ** は、あなたのショートカット、コントローラー、通知設定に合わせてよくある質問に答えます。
- 隣の **新機能** は各バージョンのノートを表示します。

<div align="center">
<picture><source srcset="../assets/shot/whats-new-800.webp 800w, ../assets/shot/whats-new-1280.webp 1280w, ../assets/shot/whats-new-1920.webp 1920w, ../assets/shot/whats-new.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/whats-new.png" width="800" height="493" alt="設定、新機能: 左にバージョンの一覧、右に選んだバージョンのノート、検索欄と「安定版」または「Nightly 含む」の切り替え" loading="lazy" decoding="async"></picture><br>
<sub>新機能: バージョンを選ぶか、ノートを検索します</sub>
</div>

## ライブラリ {#the-library}

**設定 > ソース** は実績の取得元を一覧し、盾のマークが公式プラットフォームを示します。[対応ソース](sources.md)を参照してください。

### 表示とタイル {#views-and-tiles}

検索と `+` ボタンの間の切り替えで 6 つの表示を選べます: 大きいカード、縦長のカバー、それぞれのコンパクト版、リスト、プレイ時間と最後のセッションを含む詳細表。

<div align="center">
<picture><source srcset="../assets/shot/library-views-800.webp 800w, ../assets/shot/library-views-1280.webp 1280w, ../assets/shot/library-views-1920.webp 1920w, ../assets/shot/library-views.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/library-views.png" width="800" height="493" alt="ライブラリの詳細表示。最新の実績、最後のセッション、プレイ時間" loading="lazy" decoding="async"></picture><br>
<sub>詳細表示: 各ゲームの最新の実績、最後のセッション、プレイ時間</sub>
</div>

**設定 > 外観 > ライブラリのタイル** では次を決めます。

- タイルの大きさと間隔。
- 各タイルの表示内容 (名前、進捗バー、プラットフォームアイコン、状態の点、ボタン)。
- **画像上のアイコン**: プラットフォームアイコン、状態の点、所有マークをカバー画像の上に移します。常に表示するか、マウスを乗せたタイルだけに表示するかを選べます。
- **「実績なし」ラベル**: 実績のないゲームで、その文字をタイルに書くか空欄にします。
- **コンプリート済みゲーム**: 100% のゲームをプラチナの光で囲みます。

### ライブラリを絞り込む {#filter-the-library}

インストール済みの切り替えの横にあるコレクションボタンでメニューを開くと、ライブラリを絞り込めます: コレクション一つ、進捗のレベル、プラットフォーム。

状態ドットがオレンジや赤のゲームがあると、メニューに **要確認** も表示されます。そのゲームだけが並ぶので、一つずつ [ゲームの状態](game-health.md) を開いて修復できます。すべて直ると、この項目は消えます。

**通知オフ** には、通知をオフにしたゲーム (右クリック > **ゲーム設定 > 通知を表示**) が並びます。タイルには斜線の入ったベルが付きます。

<div align="center">
<picture><source srcset="../assets/shot/library-filter-menu-800.webp 800w, ../assets/shot/library-filter-menu.webp 1080w" sizes="(max-width: 700px) 100vw, 420px"><img src="../screenshot/library-filter-menu.png" width="420" height="519" alt="ライブラリのフィルターメニュー: すべてのゲーム、お気に入りコレクション、新しいコレクション、続いて進捗のフィルター (未開始、進行中、もう少し、100%、ベースゲーム 100%) とプラットフォームのフィルター" loading="lazy" decoding="async"></picture><br>
<sub>フィルターメニュー: コレクション、進捗、プラットフォーム</sub>
</div>

### ゲームのページ {#a-games-page}

ゲームをクリックするとそのページが開きます。概要にはゲームの詳細、プレイ時間、そして **プレイ**、実績、**Game health**、ゲームの設定のボタンが表示されます。

<div align="center">
<picture><source srcset="../assets/shot/game-page-800.webp 800w, ../assets/shot/game-page-1280.webp 1280w, ../assets/shot/game-page-1920.webp 1920w, ../assets/shot/game-page.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/game-page.png" width="800" height="493" alt="ゲームのページ: プレイ、実績 31 / 49、トレーラー、カバー、Game health のボタン、ゲームの説明、トレーラーとスクリーンショット、プレイ時間のカード" loading="lazy" decoding="async"></picture><br>
<sub>ゲームの概要: 詳細、メディア、プレイ時間</sub>
</div>

実績リストは検索と絞り込みができます: **すべて**、**解除済み**、**未解除**、**進行中**。

<div align="center">
<picture><source srcset="../assets/shot/game-page-achievements-800.webp 800w, ../assets/shot/game-page-achievements-1280.webp 1280w, ../assets/shot/game-page-achievements-1920.webp 1920w, ../assets/shot/game-page-achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/game-page-achievements.png" width="800" height="493" alt="未解除に絞り込んだゲームの実績リスト。各実績にアイコン、説明、獲得プレイヤーの割合が付いています" loading="lazy" decoding="async"></picture><br>
<sub>実績リスト。ここでは未解除のものだけを表示しています</sub>
</div>

### 名前の変更、編集、リセット {#rename-edit-reset}

- ゲームを右クリックすると、名前の変更、プレイ時間の編集、コレクションへの追加ができます。付けた名前は再スキャン後も残ります。
- 複数のゲームをまとめて操作するには、Ctrl+クリックか Shift+クリックで選び (`Esc` で解除)、その一つを右クリックして **N 個のゲームの実績をリセット…** を選びます。各ゲームは先にバックアップされます。実績がストアのアカウントにあるゲーム (Steam、Epic、GOG など) はスキップされ、ゲームの実行中は何もリセットされません。

### コレクション {#collections}

コレクションは自分で作るゲームのグループです。

1. ゲームを右クリックして **コレクション** を選びます。
2. コレクションにチェックを入れるか、新しく作ります。
3. インストール済みの切り替えの横にあるコレクションボタンを開くと、コレクションを一つずつ表示できます。プロフィールの数字もそれに合わせて変わります。

<div align="center">
<img src="../assets/shot/collections-flow.webp" width="800" height="493" alt="お気に入りコレクションを作り、右クリックメニューからゲームを追加し、フィルターメニューで選ぶと、ライブラリとプロフィールの合計がそのゲームだけになる様子" loading="lazy"><br>
<sub>コレクションを作り、右クリックメニューからゲームを追加して、ライブラリを絞り込みます</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/collections-panel-800.webp 800w, ../assets/shot/collections-panel-1280.webp 1280w, ../assets/shot/collections-panel-1920.webp 1920w, ../assets/shot/collections-panel.webp 2568w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/collections-panel.png" width="800" height="279" alt="お気に入りコレクションで絞り込んだライブラリ。プロフィールの数字はそのゲームだけを数えます" loading="lazy" decoding="async"></picture><br>
<sub>コレクションの表示中: ボタンがそのアイコンと色になり、合計はそのゲームだけを数えます</sub>
</div>

ボタンのメニューの **コレクションを編集…** で名前、色、アイコン、画像を変えたり、コレクションを削除したりできます。ゲームはライブラリに残ります。

<div align="center">
<picture><source srcset="../assets/shot/collection-editor.webp 860w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/collection-editor.png" width="360" height="403" alt="名前、色、アイコン、画像を設定するコレクションエディター" loading="lazy" decoding="async"></picture><br>
<sub>コレクションエディター</sub>
</div>

### ライブラリの統計 {#library-stats}

プロフィールのヘッダーにある達成率の横の丸いボタンで **ライブラリの統計** を開きます。その横の矢印でプロフィールのヘッダーを 1 行にたためます。

<div align="center">
<picture><source srcset="../assets/shot/stats-overview-800.webp 800w, ../assets/shot/stats-overview-1280.webp 1280w, ../assets/shot/stats-overview.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-overview.png" width="800" height="512" alt="ライブラリの統計: 全体の達成率、解除済みと未解除の数、ゲームごとの平均、プレイ時間" loading="lazy" decoding="async"></picture><br>
<sub>概要: 達成率、数、ゲームごとの平均、プレイ時間</sub>
</div>

- **トロフィー** はクリアしたゲームごとにプラチナを数え、ほかの実績をレア度で分類します ([トロフィーモード](notifications.md#trophy-mode)を参照)。
- **プラチナ達成ゲーム** はクリアしたゲームと日付を表示します。
- **最もレアな実績** は持っている中で最も難しいものを表示します。
- **獲得した PlayStation トロフィー** は、PlayStation のゲームと PlayStation のリストに結び付いたゲームのプラチナ、ゴールド、シルバー、ブロンズのトロフィーを数えます。
- 上の **プラットフォーム** の一覧 (ライブラリに複数あるときに表示) で、すべての数値を一つのプラットフォームに絞れます。

<div align="center">
<picture><source srcset="../assets/shot/stats-trophies-800.webp 800w, ../assets/shot/stats-trophies-1280.webp 1280w, ../assets/shot/stats-trophies.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-trophies.png" width="800" height="512" alt="グレード別のトロフィー数、プラチナ達成ゲーム、最もレアな実績" loading="lazy" decoding="async"></picture><br>
<sub>トロフィー、プラチナ達成ゲーム、最もレアな解除</sub>
</div>

一番下の **プラットフォーム別** は、プラットフォームごとに 1 行を表示します。

<div align="center">
<picture><source srcset="../assets/shot/stats-platforms-800.webp 800w, ../assets/shot/stats-platforms-1280.webp 1280w, ../assets/shot/stats-platforms.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-platforms.png" width="800" height="512" alt="「プラットフォーム別」の表: 各プラットフォームのゲーム数、100% のゲーム数、解除済みの実績、全体の達成率" loading="lazy" decoding="async"></picture><br>
<sub>各プラットフォームのゲーム数、100% のゲーム数、達成率</sub>
</div>

## テーマ {#themes}

**設定 > 外観** はアプリ全体とゲーム内オーバーレイの色を変えます。

1. 13 のテーマから一つ選びます。
2. 下のエディターで好きな色を変えます。ウィンドウの各部分には色、グラデーション、大きな面には画像を設定できます。変更はすぐに表示されます。
3. **テーマを保存** を押します。名前をそのままにするとそのテーマを置き換え、別の名前を入れると新しいテーマになります。**すべてリセット** で変更を取り消します。

テーマを共有するには:

- **テーマをエクスポート…** はテーマを `.awtheme` ファイル 1 つに保存します。組み込みテーマは先に自分の名前で保存してください。
- **テーマをインポート…** はインストール前にプレビューを表示します。**テーマを削除** で削除します。
- テーマファイルには色と画像しか入っていないので、何かを実行することはできません。

ほかの人のテーマは[テーマギャラリー](../gallery/themes/)にあり（**テーマギャラリー** で開けます）、**ギャラリーに公開…** で自分のテーマを送れます。ルールは[コミュニティギャラリー](community-galleries.md)にあります。

## ゲームとセーブを探す {#find-games-and-saves}

AW Next はほとんどのゲームを自動で見つけます。見つからないゲームがあれば **設定 > フォルダー** を開きます。

- **スマート検索** は各ドライブのゲームライブラリ (「Games」「Jeux」「Repacks」「Emulators」とほかの言語の同じ言葉)、ランチャーが記録したフォルダー (`D:\Epic Games`、`D:\XboxGames` など)、ダウンロードフォルダーを探します。ダウンロードフォルダーでは本当にゲームが入っているフォルダーだけを残します。見つけたものを表示し、同意なしには何も追加しません。
- **ライブラリフォルダーを追加** はインストール済みのゲームが入ったフォルダー、**フォルダーを追加** はセーブが入ったフォルダーに使います。
- **設定を生成** はより詳しいスキャンを行います。

フォルダーが拒否された場合は、セーブフォルダー、AppID フォルダー、`steam_settings`、またはエミュレーターの設定を直接含むフォルダーを選んでください。[トラブルシューティング](troubleshooting.md#a-game-is-missing)に最初の確認項目があります。

ゲームが間違った Steam のゲームに結び付けられた場合は、右クリックして **AppID を手動で設定…** を選びます ([ゲームの AppID を手動で設定する](advanced.md#set-a-games-appid-by-hand)を参照)。

Steam Web API キーは不要です。実績リストは公開ソースから取得してこの PC に保存するので、その後はオフラインでもライブラリが使えます ([仕組み](sources.md#steam-metadata-without-an-api-key))。

## 通知と Game Health {#notifications-and-game-health}

**設定 > 通知** で実績の表示方法を選びます。

- **自動** (既定): できればゲーム内、無理なら Windows 通知。
- **ゲーム内オーバーレイ**。
- **Windows 通知**。
- **両方**。

プレイ中に Windows の応答不可モードが通知を隠す場合は **優先度の高い通知** をオンにします。[通知](notifications.md)を参照してください。

ゲームに問題があるときは、タイルの **ツール** ボタンで **Game Health** を開きます。AW Next がゲームと実績を認識しているかを示し、合う修復を提案します ([Game Health](game-health.md)を参照)。

ゲームを最初から遊び直すには、すべてを先にバックアップする[実績のリセット](advanced.md#reset-a-games-achievements)を使います。

## トレイと自動起動 {#tray-and-startup}

ウィンドウを閉じても AW Next はシステムトレイに残り、実績とプレイ時間を記録し続けます。

- Windows と一緒に起動するかは **設定 > 一般** で決めます。
- 終了するにはトレイのメニューを使います。

## アップデートと既存のデータ {#updates-and-existing-data}

AW Next は GitHub で新しいバージョンを確認しますが、プレイ中には確認しません。

1. 新しいバージョンは通知とタイトルバーのボタンで知らされます。
2. どちらかをクリックすると変更点が表示されます。
3. **今すぐアップデート**、**後で**、**このバージョンをスキップ** から選びます。選ぶまでは何もダウンロードされません。

ゲームの実行中はゲームが閉じるまでインストールを待ちます。**設定 > 更新を確認** ですぐに確認できます。Linux では [Linux のアップデート](linux.md#updates)を参照してください。

### Nightly ビルド {#nightly-builds}

Nightly (`X.Y.Z-nightly.N`) は次のリリースより先に修正や新機能を届けますが、テストは少なめです。**Pre-release** の印付きで [GitHub のリリースページ](https://github.com/Shirowwww/Achievement-Watcher-Next/releases)と [Discord サーバー](https://discord.gg/DjTMrDsXTh)の #nightly チャンネルにあります。

**設定 > 一般 > アップデートチャンネル** で **安定版** と **Nightly** を切り替えます。**安定版** に戻すとすぐに最新リリースが提案され、データはそのままです。

### 以前のバージョンから移行する {#coming-from-an-older-version}

アップデートしても `%APPDATA%\Achievement Watcher Next` の中身はすべて残ります。初回起動時に、AW Next は以前のインストールも変更せずに取り込みます。

| 以前のアプリ | 取り込み元 |
|---|---|
| Achievement Watcher 3.x | `%APPDATA%\Achievement Watcher 3.0` |
| Achievement Watcher 1.6.8 | `%APPDATA%\Achievement Watcher` |

設定、プリセット、テーマ、カバー、プレイ時間、バックアップが引き継がれ、スクリーンショットは別のフォルダーを選んでいない限り `Pictures\Achievement Watcher Next` に移ります。

### アンインストールとキャッシュ {#uninstall-and-caches}

- アンインストール時には、設定とデータも削除するオプション (既定ではオフ) があります (サイレントアンインストールでは `--delete-app-data`)。
- 同じファイルでアップデートが失敗し続ける場合、**設定 > 詳細 > キャッシュを消去** は再ダウンロードできるファイル (更新ファイル、Steam と Ubisoft の実績リストとアイコン、エミュレーター修復ツール) だけを削除します。設定、セーブ、バックアップは残ります。

---

*すぐに知りたいとき: [通知](notifications.md) · [Game Health](game-health.md) · [Goldberg / GBE の設定](emulator-setup.md) · [トラブルシューティング](troubleshooting.md)*

<div align="center">

[← ドキュメント](README.md) · [プロジェクトのページ](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
