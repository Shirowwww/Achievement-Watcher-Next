---
title: "成就追踪器常见问题"
description: "关于 Achievement Watcher Next 的账号、来源、通知、安全、备份和支持平台的简短解答。"
---

# 成就追踪器常见问题

常见问题的简短回答，每条都附有详细指南的链接。

## 开始使用 {#getting-set-up}

### 需要 Steam Web API 密钥或账号吗？ {#do-i-need-a-steam-web-api-key-or-an-account}
不需要。成就列表来自无需密钥的公开来源。你的 Steam 成就从这台电脑上的 Steam 文件读取，所以私密资料也适用于在这里玩过的每个游戏。账号是可选的：**设置 > 账号** 可以连接 Steam、Epic、Xbox PC、PlayStation、EA、Rockstar Games 或 RetroAchievements，补充这台电脑看不到的内容，比如在其他地方玩过的游戏。会话加密保存在这台电脑上。参阅[已连接的账号](sources.md#connected-accounts)。

### 支持哪些系统？ {#which-platforms-does-it-run-on}
Windows 10 和 11，以及 Linux (x64)。不需要安装其他东西。

### 能在 Linux 或 Steam Deck 上运行吗？ {#does-it-run-on-linux-or-the-steam-deck}
在 Linux 上可以，目前是测试版：适用于 GNOME 和 KDE Plasma 的原生 AppImage，支持 Wayland 和 X11。它能找到通过 Steam 和 Proton、Wine、Lutris、Heroic 或 Bottles 运行的游戏，并会自动更新。在 Steam Deck 上同样以测试版运行：支持桌面模式，配合 Decky 插件也支持游戏模式。参阅 [Linux 与 Steam Deck](linux.md)。

### 支持 RetroAchievements 吗？ {#does-it-support-retroachievements}
支持。在 **设置 > 主机与移植版** 中开启 **RetroAchievements**，然后在 **设置 > 账号** 中输入用户名和 Web API 密钥。你的游戏会自动加入，模拟器运行时会通知新成就。参阅 [RetroAchievements](sources.md#retroachievements)。

### 能显示 PlayStation 奖杯吗？ {#does-it-show-playstation-trophies}
能。在 **设置 > 账号** 中连接 PlayStation 账号 (在 Sony 的页面上登录)，你的游戏和奖杯就会加入，并附带 Sony 公布的每个奖杯的获得率。登录可持续数周并自动续期。也可以在同一选项卡中通过 FTP 读取已越狱的 PS3 或 PS4。参阅[已连接的账号](sources.md#connected-accounts)。

### 可以离线使用吗？ {#does-it-work-offline}
可以，适用于本地游戏和所有已经见过的内容。名称、描述和图片只下载一次，保存在 `%APPDATA%\Achievement Watcher Next\steam_cache` (Linux 上是 `~/.config/Achievement Watcher Next/steam_cache`)。

### 选择简易模式会失去什么吗？ {#do-i-lose-anything-by-choosing-simple-mode}
不会。简易模式只隐藏控件，不关闭任何功能。切回高级模式后，每个控件都会带着原来的值回来。参阅[快速入门](getting-started.md#simple-and-advanced)。

### 能显示我拥有但从未安装的游戏，或其他电脑上的成就吗？ {#can-it-show-games-i-own-but-never-installed-or-unlocks-from-another-pc}
能。把 Steam 来源设为 **拥有** 并连接 Steam 账号，然后在 **设置 > 账号** 中开启 **添加你拥有的游戏** 或 **添加通过 Steam 家庭与你共享的游戏**。两者默认关闭，因为游戏库较大时首次扫描会明显变长。这台电脑上没有任何内容的游戏会从你的 Steam 个人资料读取，资料中的游戏详情必须公开。参阅[已连接的账号](sources.md#connected-accounts)。

## 游戏库 {#the-library}

### 缺少某个游戏 {#a-game-is-missing}
检查它的来源是否已在 **设置 > 来源** (或 **主机与移植版**) 中开启，在 **设置 > 文件夹** 中运行 **智能查找**，并关闭 **仅显示已安装的游戏**。完整的检查清单见[故障排除](troubleshooting.md#a-game-is-missing)。

### 游戏显示“无成就” {#a-game-shows-no-achievements}
该游戏没有成就。它会留在游戏库中，游戏时长照常记录，但不计入完成度统计。**设置 > 外观 > 游戏库磁贴** 中的 **“无成就”标签** 设置会在磁贴上写出这几个字或留空。

### 我已解锁成就，游戏却显示 0% {#a-game-shows-0-although-i-have-unlocked-achievements}
AW Next 找到了成就列表，但没有找到解锁文件。打开该游戏的 [Game Health](game-health.md) 面板：它会指出缺少的部分并提供适用的修复。

### 手动添加的游戏显示“仅游戏时长” {#a-game-i-added-by-hand-says-playtime-only}
AW Next 会记录它的游戏时长，但这台电脑上还没有任何东西记录它的成就。应用模拟器修复，或添加游戏保存成就的文件夹。参阅 [Game Health](game-health.md#the-states)。

### repack 文件夹或“QuickSFV”显示为游戏 {#a-repack-folder-or-quicksfv-shows-up-as-a-game}
旧版本会把 repack 的安装程序和工具误认为游戏。AW Next 现在会跳过它们。把旧条目隐藏或移除一次即可，它们不会再出现。

### 用 LuaTools 或 SteamTools 添加到 Steam 的游戏不显示成就 {#a-game-i-added-to-steam-with-luatools-or-steamtools-shows-no-achievements}
通过 Steam 启动它并解锁一些成就：Steam 会记录成就，无论 **设置 > 来源** 中的 Steam 设置如何，AW Next 都会读取。GreenLuma 游戏也会读取：关闭 Steam 游戏时，只有已连接的 Steam 账户拥有的游戏可能保持隐藏。

### 为什么同一个游戏出现两次？ {#why-does-the-same-game-appear-twice}
它被两个来源找到了。**设置 > 常规** 中的 **合并重复项** 会把它们合并。如果其中一个条目是旧的存档文件夹，请移除它 (已移除的游戏列在 **设置 > 常规** 底部)。

### 游戏更新增加了成就，但我看不到 {#a-game-update-added-achievements-and-i-do-not-see-them}
列表每 3 天重新检查一次。要现在检查，请使用 **设置 > 高级 > 重新检查成就列表**。

### 游戏被匹配到了错误的 Steam 版本 {#a-game-was-matched-to-the-wrong-steam-release}
右键单击它并选择 **手动设置 AppID…**。参阅[手动设置游戏的 AppID](advanced.md#set-a-games-appid-by-hand)。

## 通知 {#notifications}

### 解锁成就时什么都没出现 {#nothing-appears-when-i-unlock-something}
先看游戏 [Game Health](game-health.md) 面板中的“通知”一行，然后按照[测试或成就没有出现时](notifications.md#if-a-test-or-unlock-does-not-appear)操作。

### 叠加层弹窗只在某个游戏中不出现 {#the-overlay-popup-does-not-show-in-one-particular-game}
该游戏很可能处于独占全屏模式，弹窗无法绘制。在 **自动** 模式下，AW Next 会改为显示 Windows 通知。如果什么都没有出现，请把游戏切换为无边框窗口。参阅[自动模式如何决定](notifications.md#how-automatic-decides)。

### 玩游戏时通知被隐藏 {#notifications-are-hidden-while-i-play}
这是 Windows 的“请勿打扰”。开启 **高优先级通知** 并同意 Windows 的请求。参阅 [Windows 高优先级通知](notifications.md#priority-windows-notifications)。

### 能修改弹窗外观或分享设计吗？ {#can-i-change-how-the-popup-looks-or-share-a-design}
能。应用自带十个预设，**通知预设** 标签页可以制作你自己的预设，任何预设都能导出为一个 `.awpreset` 文件。参阅[通知预设](presets.md)。

### 能在直播中显示成就吗？ {#can-i-put-unlocks-on-my-stream}
能，在 OBS 中使用浏览器源。地址在 **设置 > 捕获 > OBS 浏览器源** 中。参阅[在直播中显示成就 (OBS)](notifications.md#show-unlocks-on-stream-obs)。

### 叠加层和弹窗是一回事吗？ {#is-the-overlay-the-same-thing-as-the-popup}
不是。弹窗用于通知一个成就。**叠加层** 是游戏运行时按 `Ctrl+Shift+K` 打开的完整成就列表。参阅[叠加层指南](overlay.md)。

### 在 Linux 上，Ctrl+Shift+K 在我的游戏中没有反应 {#on-linux-ctrlshiftk-does-nothing-in-my-game}
在 Wayland 下，AW Next 看不到在原生 Wayland 游戏中按下的键。请在桌面的键盘设置中把一个按键绑定到 `/home/you/.local/bin/achievement-watcher --toggle-overlay`，并把 `you` 换成你的用户名。参阅[叠加层快捷键](linux.md#overlay-shortcut)。

## 安全与数据 {#safety-and-data}

### AW Next 会修改我的游戏，或把东西发送出我的电脑吗？ {#does-aw-next-modify-my-games-or-send-anything-off-my-pc}
读取成就不会更改任何东西。修复工具 (游戏右键菜单中的 **模拟器与工具**，以及设置中与模拟器相关的选项卡) 会写入游戏文件夹，但总是在你确认之后并且先备份；自动修复默认关闭。只对你拥有的游戏使用它们。除了数据查询和你连接的账号，没有任何内容离开这台电脑。参阅[离开这台电脑的内容](README.md#what-leaves-this-pc)。

### 杀毒软件标记或删除了一个文件 {#my-antivirus-flagged-or-removed-a-file}
几乎可以肯定是 Steam 模拟器或 Ubisoft 加载器，属于误报：这些文件代替 Steam 或 Ubisoft Connect 工作，而这正是杀毒软件监视的行为。只有当你运行修复、打开 Ubisoft 选项卡或开启自动修复时才会写入它们。你自己设置的 Ubisoft 成就代理也是同样的情况。请允许该文件，或排除 `%APPDATA%\Achievement Watcher Next\cache`。不要关闭防护。参阅[故障排除 → 杀毒软件](troubleshooting.md#antivirus-or-smartscreen-warning)。

### Windows SmartScreen 对安装程序发出警告 {#windows-smartscreen-warns-about-the-installer}
发布版本使用项目自己的证书签名，而不是商业证书，因此 SmartScreen 可能会要求确认。你永远不需要安装这个证书，内置更新也只会安装用它签名的文件。请只从[官方发布页面](https://github.com/Shirowwww/Achievement-Watcher-Next/releases)下载。要自己检查安装程序，请运行 `Get-FileHash <installer> -Algorithm SHA256` 并打开 `https://www.virustotal.com/gui/file/<hash>`。当前版本是
[3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195)。
参阅[故障排除 → 自己检查发布版本](troubleshooting.md#checking-a-release-yourself)。

### 在 Linux 上，为什么会出现密钥环提示？ {#on-linux-why-does-a-keyring-prompt-appear}
AW Next 使用桌面的密钥环加密你的登录信息。使用自动登录时密钥环保持锁定，所以桌面会要求你解锁。取消也没关系：应用会继续工作，并在下次启动时再次询问。参阅[密钥环提示](linux.md#keyring-prompt)。

### 我的数据在哪里，更新会丢失吗？ {#where-is-my-data-and-does-updating-lose-it}
所有内容都在 `%APPDATA%\Achievement Watcher Next` (Linux 上是 `~/.config/Achievement Watcher Next`)，更新会保留它们。首次启动时还会导入旧的 Achievement Watcher 文件夹，但不会修改它。更新只下载有变化的部分。参阅[更新与现有数据](getting-started.md#updates-and-existing-data)。

### 能在下一个版本之前拿到修复吗？ {#can-i-get-a-fix-before-the-next-release}
能，通过 Nightly 版本，发布在 GitHub 发布页面和 Discord 的 #nightly 频道。Nightly 版本更新，但测试较少。选择 **设置 > 常规 > 更新通道 > Nightly**，随时可以切回 **稳定版**。参阅 [Nightly 版本](getting-started.md#nightly-builds)。

### 如何换到新电脑或备份我的设置？ {#how-do-i-move-to-a-new-pc-or-back-up-my-setup}
**设置 > 高级 > 配置文件备份 > 导出配置文件…** 会把设置、游戏库选择、预设、主题、封面和游戏时长保存到一个 `.awbackup` 文件中。在新电脑上选择 **恢复配置文件…**；它会在下次启动时生效。登录信息不会保存，所以请重新连接你的账号。导出前开启 **包含模拟器存档**，就能把模拟器游戏的成就和存档一起带走。参阅[配置文件备份](advanced.md#profile-backup)。

### 有便携版吗？ {#is-there-a-portable-version}
有。便携版 ZIP 把应用和数据放在同一个文件夹中。有新版本时，它会打开发布页面而不是自行安装；把新压缩包解压覆盖到旧文件夹，你的数据会保留。

### 如何完全退出？ {#how-do-i-quit-completely}
关闭窗口后，AW Next 会留在系统托盘中继续记录。请从托盘菜单退出。

## 关于项目 {#the-project}

### 它支持 Goldberg、GBE Fork 和 CODEX 游戏吗？ {#does-it-work-with-goldberg-gbe-fork-and-codex-games}
支持。AW Next 读取 Goldberg、GBE Fork、CODEX、RUNE 和 CPY 写入的文件，还能为游戏安装和修复 GBE Fork。参阅[兼容来源](sources.md)和 [Goldberg 和 GBE Fork 设置](emulator-setup.md)。

### 它和 Xan105 的 Achievement Watcher 是同一个应用吗？ {#is-this-the-same-app-as-xan105s-achievement-watcher}
它是后者的延续，在 darktakayanagi 的 2.x 分支之后继续开发，带有新的运行时、Linux 支持、更多来源，以及带引导修复的单个游戏状态报告。参阅[对比](comparison.md)。

### 它能帮我弄到游戏、密钥或账号吗？ {#can-it-get-me-games-keys-or-accounts}
不能，issue 追踪器也帮不了这个忙。AW Next 不包含任何游戏文件，也不会绕过在线所有权检查。

### 我发现了 bug 或有一个想法 {#i-found-a-bug-or-have-an-idea}
请[提交 issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues)，附上应用版本、Windows 版本 (或 Linux 发行版和桌面环境)、相关来源和日志。安全问题请按照[安全政策](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md)私下报告。有疑问请到 [Discord 服务器](https://discord.gg/DjTMrDsXTh)提问。

---

**还是没解决？**[故障排除](troubleshooting.md)会按顺序逐一检查各种问题。

<div align="center">

[← 文档](README.md) · [项目主页](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
