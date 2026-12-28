---
title: "Linux と Steam Deck 向けの実績トラッカー"
description: "AppImage のインストールと更新、GNOME や KDE でのオーバーレイのキー割り当て、Steam、Proton、Lutris、Heroic、Bottles でのゲームの実行。"
---

# Linux と Steam Deck 向けの実績トラッカー

AW Next は Wine を通さず、Linux (x64) でネイティブに動作します。Steam と Proton、Wine、Lutris、Heroic、Bottles で動かすゲーム、Linux ネイティブのゲーム、対応エミュレーターを、Windows と同じライブラリ、ポップアップ、オーバーレイ、プレイ時間で記録します。

Linux 版は **ベータ** です。GNOME と KDE Plasma、テスト用のゲームで確認していますが、実機での確認はまだ多くありません。うまく動かないときは、ディストリビューション、デスクトップ、ログを添えた [issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) がいちばん役に立ちます。

## インストール {#install}

1. [最新リリース](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest)から `Achievement.Watcher.<version>.AppImage` をダウンロードします。
2. `~/Applications` などの自分のフォルダーに置き、実行可能にします。ファイルマネージャーなら **プロパティ > プログラムとして実行可能** を選ぶか、ターミナルで次を実行します。

   ```bash
   chmod +x Achievement.Watcher.*.AppImage
   ```

3. 起動して初回起動ガイドに従います ([はじめに](getting-started.md)を参照)。

起動しない場合は FUSE 2 をインストールします: Ubuntu 24.04 以降は `libfuse2t64`、それより古い Ubuntu と Debian は `libfuse2`、Fedora は `fuse-libs`、Arch は `fuse2` です。

AW Next はアプリケーションメニューに自分を追加します。**設定 > 一般 > 起動時に開始** で、ログインのたびにトレイで起動します。データは `~/.config/Achievement Watcher Next` にあります。

## アップデート {#updates}

AppImage は Windows 版と同じリリースから、確認したうえで自分自身を更新します。ゲームの実行中は、ゲームが閉じるまで待ちます。Nightly ビルドも同じように更新されます ([Nightly ビルド](getting-started.md#nightly-builds)を参照)。

新しいファイルの名前には新しいバージョンが入ります。AppImage 用に自分でランチャーを作った場合は、常に現在のファイルを指す `~/.local/bin/achievement-watcher` に向けてください。

## 対応デスクトップ {#supported-desktops}

GNOME と KDE Plasma (Wayland と X11)、Hyprland と COSMIC で確認しています。ほかのデスクトップでも動くかもしれませんが、試していません。

- **Wayland**: ポップアップとオーバーレイをゲームの上に保つため、AW Next は XWayland 経由で一度だけ再起動します。XWayland がなくても (Hyprland で `xwayland.enabled = false`) 動作しますが、デスクトップはポップアップを普通のウィンドウとして配置し、表示中はポップアップがゲームからキーボードを奪います。
- **トレイ**: KDE と COSMIC はアイコンをそのまま表示します。GNOME には AppIndicator 拡張機能が必要です (Ubuntu では既定でオン)。Hyprland には Waybar の `tray` モジュールなど、トレイ付きのバーが必要です。
- **通知** はデスクトップのものを使います。**設定 > 通知 > 優先度の高い通知** がオンでなければ、応答不可モードで隠れます。Hyprland では mako、dunst、SwayNC などの通知デーモンを動かしてください。mako をフルスクリーンのゲームの上に表示するには、設定に `layer=overlay` が必要です。AW Next 自身のポップアップはどの場合もゲームの上に表示されます。
- Windows だけのオプションは設定でその旨が表示されます。

## スクリーンショットとクリップ {#screenshots-and-clips}

実績ごとのスクリーンショットとクリップは X11 と Wayland で動作します。クリップは gpu-screen-recorder がインストールされていればそれを使います。

Wayland では、最初のスクリーンショットでデスクトップがアプリにスクリーンショットを許可するか尋ねます。**許可** をクリックしてください (GNOME と Hyprland では Enter が **拒否** を選びます)。拒否した場合は、次を実行するともう一度尋ねられます。

```bash
flatpak permission-remove screenshot screenshot
```

gpu-screen-recorder では、最初のクリップで共有する画面を尋ねられます。選んだ画面は記憶されるので、以降のクリップでは尋ねられません。スクリーンショットの許可がないデスクトップでは、スクリーンショットもこの選択を使います。

## オーバーレイのショートカット {#overlay-shortcut}

`Ctrl+Shift+K` は、Wine や Proton のゲームにフォーカスがあるときにオーバーレイを開きます。Wayland では、AW Next は **ネイティブの Wayland ウィンドウ** (Wayland モードの Linux ゲームや Proton の Wayland ドライバー) で押されたキーを認識できません。そのようなゲームでは、デスクトップのキーボード設定でこのコマンドを実行するショートカットを作ります。`you` は自分のユーザー名に置き換え、パスは完全に書いてください (GNOME は `~` を解釈しません)。

```bash
/home/you/.local/bin/achievement-watcher --toggle-overlay
```

実行中の AW Next のオーバーレイを開閉し、アップデート後も動き続けます。

- **GNOME:** **設定 > キーボード > ショートカットの表示とカスタマイズ > カスタムショートカット > ショートカットを追加**。
- **KDE Plasma 6:** **システム設定 > キーボード > ショートカット > 新規追加 > コマンドまたはスクリプト**。
- **KDE Plasma 5:** **システム設定 > ショートカット > カスタムショートカット > 編集 > 新規 > グローバルショートカット > コマンド/URL**。
- **Hyprland** 0.55 以降は `~/.config/hypr/hyprland.lua` に書きます。

  ```lua
  hl.bind("CTRL + SHIFT + K", hl.dsp.exec_cmd("/home/you/.local/bin/achievement-watcher --toggle-overlay"))
  ```

  古い `hyprland.conf` では次の行です:
  `bind = CTRL SHIFT, K, exec, /home/you/.local/bin/achievement-watcher --toggle-overlay`.
- **COSMIC:** **設定 > 入力デバイス > キーボード > キーボードショートカット > カスタムショートカット > ショートカットを追加**。

Hyprland では、このウィンドウルールでゲームをフルスクリーンのまま、その上にオーバーレイを表示できます。

```lua
hl.window_rule({ name = "aw-next-overlay", match = { title = "Achievements Overlay" }, float = true, pin = true })
```

コントローラーでもオーバーレイを開けます ([コントローラーガイド](controller.md)を参照)。

## キーリングの確認 {#keyring-prompt}

AW Next はサインイン情報をデスクトップのキーリング (GNOME Keyring または KDE Wallet) で暗号化します。**自動ログイン** の場合、セッション開始時にキーリングはロックされているため、AW Next が初めて必要としたときにデスクトップがロック解除 (または作成) を求めます。キャンセルしても AW Next は動作を続け、次回の起動時にもう一度尋ねます。

## ゲームとランチャー {#games-and-launchers}

- **Steam**: ディストリビューション、Flathub、Snap のどれから入れても、ほかのディスクのライブラリと各ゲームの Proton プレフィックスとともに見つかります。Steam のゲームに AW Next 自身のポップアップを出すのは、**設定 > 通知 > Steam クライアントのゲーム** がオンのときだけです。
- **Lutris** と **Bottles**: それぞれのゲームがプレフィックスとともに一覧に出ます。
- **Heroic**: Heroic でインストールした Epic のゲームは Epic のゲームとして扱います。
- **Xbox**: **設定 > アカウント** で Xbox アカウントを接続すると、Xbox PC のライブラリを解除状況とレア度付きで Xbox Network から取り込めます。**Xbox PC** ソースでは **所有** と **所有 + コンソール** を選べます。**インストール済み** は Xbox アプリがインストールしたゲームを一覧にするため、Windows 専用です。
- **素の Wine**: `~/.wine` プレフィックスと、追加した任意のプレフィックスフォルダー。
- Goldberg や GBE Fork を使う **Linux ネイティブのゲーム** は、Linux のセーブフォルダーから読みます。
- **エミュレーター**: RPCS3、shadPS4、RetroArch、Xenia は Linux のフォルダーから見つかります。RPCS3 と shadPS4 は Flathub 版も含みます。

すべてのソースはゲームの Wine や Proton のプレフィックスの中で動作し、**スマート検索** はホームフォルダー、ほかのディスク、既知のすべてのプレフィックスを探します。**プレイ** はゲームを所属するランチャーで起動します。[Game Health](game-health.md) の修復もゲームのプレフィックス内で使えます。

## Steam Deck {#steam-deck}

Steam Deck 対応は **ベータ** です。実機の Deck では、デスクトップモード、ゲームモードへの復帰、Decky プラグインが動作します。ゲームモードでの AW Next 自身のポップアップは、実機ではまだ確認していません。

- **デスクトップモード** では、AW Next はほかの Linux デスクトップと同じように動き、microSD カードのゲームも見つけます。
- **起動時に開始** がオンなら **ゲームモード** でも動作し、実績ごとに左上へ専用のポップアップを表示します。
- リポジトリの `decky/` フォルダーにある **Decky プラグイン** は、代わりに Steam 自身の通知へ実績を送ります。[リリースページ](https://github.com/Shirowwww/Achievement-Watcher-Next/releases)から `aw-next-decky.zip` をダウンロードし、Decky の開発者モードをオンにして **Install Plugin from ZIP File** を選びます。

実機の Deck で試したら、見たことを書いた [issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) が役に立ちます。

## 問題の報告 {#reporting-a-problem}

ディストリビューション、デスクトップ (GNOME か KDE、Wayland か X11)、ゲームの起動方法 (Proton の Steam、Lutris、Heroic、Bottles、Wine)、`~/.config/Achievement Watcher Next/logs` のファイルを添えてください。

<div align="center">

[← ドキュメント](README.md) · [はじめに](getting-started.md) · [プロジェクトのページ](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
