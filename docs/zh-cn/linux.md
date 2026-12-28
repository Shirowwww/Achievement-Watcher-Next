---
title: "适用于 Linux 和 Steam Deck 的成就追踪器"
description: "安装并更新 AppImage，在 GNOME 或 KDE 上把叠加层绑定到按键，并通过 Steam、Proton、Lutris、Heroic 或 Bottles 运行游戏。"
---

# 适用于 Linux 和 Steam Deck 的成就追踪器

AW Next 在 Linux (x64) 上原生运行，不经过 Wine。它可以追踪通过 Steam 和 Proton、Wine、Lutris、Heroic 或 Bottles 运行的游戏、Linux 原生游戏以及支持的模拟器，游戏库、弹窗、叠加层和游戏时长都与 Windows 相同。

Linux 版本是 **测试版**：已在 GNOME、KDE Plasma 和测试游戏上验证，但还没有在很多真实电脑上测试过。如果有什么不正常，附上发行版、桌面环境和日志的 [issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) 最有帮助。

## 安装 {#install}

1. 从[最新版本](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest)下载 `Achievement.Watcher.<version>.AppImage`。
2. 把它放到你自己的文件夹中，例如 `~/Applications`，并赋予执行权限：在文件管理器中选择 **属性 > 允许作为程序执行文件**，或在终端中运行：

   ```bash
   chmod +x Achievement.Watcher.*.AppImage
   ```

3. 启动它并按照首次启动向导操作 (参阅[快速入门](getting-started.md))。

如果无法启动，请安装 FUSE 2：Ubuntu 24.04 及以后是 `libfuse2t64`，较旧的 Ubuntu 和 Debian 是 `libfuse2`，Fedora 是 `fuse-libs`，Arch 是 `fuse2`。

AW Next 会把自己加入应用程序菜单。**设置 > 常规 > 随系统启动** 会在每次登录时把它启动到托盘中。你的数据位于 `~/.config/Achievement Watcher Next`。

## 更新 {#updates}

AppImage 会在询问你之后，从与 Windows 版相同的发布版本自动更新。如果有游戏正在运行，它会等游戏关闭。Nightly 版本也以同样的方式更新 (参阅 [Nightly 版本](getting-started.md#nightly-builds))。

新文件的名称中带有新版本号。如果你为 AppImage 自己创建了启动器，请让它指向 `~/.local/bin/achievement-watcher`，它总是指向当前文件。

## 支持的桌面环境 {#supported-desktops}

已在 GNOME 和 KDE Plasma (Wayland 和 X11) 以及 Hyprland 和 COSMIC 上测试。其他桌面环境可能可用，但没有试过。

- **Wayland**：AW Next 会通过 XWayland 重启一次，让弹窗和叠加层保持在游戏上方。没有 XWayland 时 (Hyprland 上的 `xwayland.enabled = false`) 它仍能工作，但桌面会把弹窗当作普通窗口放置，而且弹窗显示期间会抢走游戏的键盘。
- **托盘**：KDE 和 COSMIC 直接显示图标。GNOME 需要 AppIndicator 扩展 (Ubuntu 默认开启)。Hyprland 需要带托盘的状态栏，例如 Waybar 的 `tray` 模块。
- **通知** 使用桌面自己的通知。除非开启 **设置 > 通知 > 高优先级通知**，否则“请勿打扰”会隐藏它们。在 Hyprland 上请运行 mako、dunst 或 SwayNC 等通知守护程序；mako 需要在配置中设置 `layer=overlay` 才能显示在全屏游戏上方。AW Next 自己的弹窗无论如何都会显示在游戏上方。
- 仅限 Windows 的选项会在设置中注明。

## 截图和剪辑 {#screenshots-and-clips}

每个成就的截图和剪辑在 X11 和 Wayland 上都能使用。安装了 gpu-screen-recorder 时，剪辑会使用它录制。

在 Wayland 上，第一次截图时桌面会询问是否允许应用截图。请点击 **允许** (在 GNOME 和 Hyprland 上，回车键会选择 **拒绝**)。如果你拒绝了，运行下面的命令就会再次被询问：

```bash
flatpak permission-remove screenshot screenshot
```

使用 gpu-screen-recorder 时，第一次录制剪辑会询问要共享哪个屏幕。这个选择会被记住，之后的剪辑不再询问；在不提供截图权限的桌面上，截图也会使用它。

## 叠加层快捷键 {#overlay-shortcut}

当 Wine 或 Proton 游戏处于焦点时，`Ctrl+Shift+K` 会打开叠加层。在 Wayland 下，AW Next 看不到在 **原生 Wayland 窗口** 中按下的键 (Wayland 模式的 Linux 游戏，或 Proton 的 Wayland 驱动)。对于这些游戏，请在桌面的键盘设置中创建一个运行此命令的快捷键，把 `you` 换成你的用户名 (请写完整路径，GNOME 不识别 `~`)：

```bash
/home/you/.local/bin/achievement-watcher --toggle-overlay
```

它会打开或关闭正在运行的 AW Next 的叠加层，并且在更新后继续有效。

- **GNOME：** **设置 > 键盘 > 查看及自定义快捷键 > 自定义快捷键 > 添加快捷键**。
- **KDE Plasma 6：** **系统设置 > 键盘 > 快捷键 > 新增 > 命令或脚本**。
- **KDE Plasma 5：** **系统设置 > 快捷键 > 自定义快捷键 > 编辑 > 新建 > 全局快捷键 > 命令/URL**。
- **Hyprland** 0.55 及以后，在 `~/.config/hypr/hyprland.lua` 中：

  ```lua
  hl.bind("CTRL + SHIFT + K", hl.dsp.exec_cmd("/home/you/.local/bin/achievement-watcher --toggle-overlay"))
  ```

  在较旧的 `hyprland.conf` 中写成：
  `bind = CTRL SHIFT, K, exec, /home/you/.local/bin/achievement-watcher --toggle-overlay`。
- **COSMIC：** **设置 > 输入设备 > 键盘 > 键盘快捷键 > 自定义快捷键 > 添加快捷键**。

在 Hyprland 上，这条窗口规则可以让游戏保持全屏，叠加层显示在上方：

```lua
hl.window_rule({ name = "aw-next-overlay", match = { title = "Achievements Overlay" }, float = true, pin = true })
```

手柄也可以打开叠加层 (参阅[手柄指南](controller.md))。

## 密钥环提示 {#keyring-prompt}

AW Next 使用桌面的密钥环 (GNOME Keyring 或 KDE Wallet) 加密你的登录信息。使用 **自动登录** 时，会话开始时密钥环是锁定的，所以 AW Next 第一次需要它时，桌面会要求你解锁 (或创建一个)。如果你取消，AW Next 仍会继续工作，并在下次启动时再次询问。

## 游戏和启动器 {#games-and-launchers}

- **Steam**：无论来自发行版、Flathub 还是 Snap 都能找到，同时找到其他磁盘上的库和每个游戏的 Proton 前缀。只有开启 **设置 > 通知 > Steam 客户端游戏** 后，AW Next 才会为 Steam 游戏显示自己的弹窗。
- **Lutris** 和 **Bottles**：它们的游戏会连同前缀一起列出。
- **Heroic**：通过 Heroic 安装的 Epic 游戏算作 Epic 游戏。
- **Xbox**：在 **设置 > 账号** 中连接你的 Xbox 账号，即可从 Xbox Network 导入 Xbox PC 游戏库及其解锁情况和稀有度。**Xbox PC** 来源提供 **拥有** 和 **拥有 + 主机**；**已安装** 列出的是 Xbox 应用安装的游戏，因此仅限 Windows。
- **纯 Wine**：`~/.wine` 前缀以及你添加的任何前缀文件夹。
- 使用 Goldberg 或 GBE Fork 的 **Linux 原生游戏** 会从其 Linux 存档文件夹读取。
- **模拟器**：RPCS3、shadPS4、RetroArch 和 Xenia 会在它们的 Linux 文件夹中找到，包括 RPCS3 和 shadPS4 的 Flathub 版本。

每个来源都能在游戏的 Wine 或 Proton 前缀中工作，**智能查找** 会搜索你的主文件夹、其他磁盘和所有已知前缀。**游玩** 会通过游戏所属的启动器启动游戏。[Game Health](game-health.md) 的修复也能在游戏的前缀中使用。

## Steam Deck {#steam-deck}

Steam Deck 支持目前是 **测试版**。在真机上，桌面模式、返回游戏模式和 Decky 插件均可正常使用。AW Next 自己的弹窗在游戏模式下尚未在真机上确认。

- 在 **桌面模式** 下，AW Next 和在任何 Linux 桌面上一样工作，并能找到 microSD 卡上的游戏。
- 开启 **随系统启动** 后，它也会在 **游戏模式** 中运行，并在左上角用自己的弹窗显示每个成就。
- 仓库 `decky/` 文件夹中的 **Decky 插件** 会改为把成就发送到 Steam 自己的通知。从[发布页面](https://github.com/Shirowwww/Achievement-Watcher-Next/releases)下载 `aw-next-decky.zip`，在 Decky 中开启开发者模式，然后选择 **Install Plugin from ZIP File**。

如果你在真机 Deck 上试过，描述你所见情况的 [issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) 会很有帮助。

## 报告问题 {#reporting-a-problem}

请附上发行版、桌面环境 (GNOME 或 KDE，Wayland 或 X11)、游戏的运行方式 (Steam 加 Proton、Lutris、Heroic、Bottles、Wine) 以及 `~/.config/Achievement Watcher Next/logs` 中的文件。

<div align="center">

[← 文档](README.md) · [快速入门](getting-started.md) · [项目主页](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
