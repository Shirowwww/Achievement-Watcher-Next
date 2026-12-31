---
title: "Goldberg Uplay 设置，R1 和 R2"
description: "使用 Uplay R1 和 R2 加载器为兼容的 Ubisoft 游戏设置成就，并安全地修复它们。"
---

# Goldberg Uplay 设置 (R1 和 R2)

有些 Ubisoft 游戏通过 Goldberg Uplay 加载器运行，而不是 Ubisoft Connect。AW Next 可以设置这个加载器，让它们的成就被记录下来。它从不触碰用官方 Ubisoft Connect 安装的游戏。

加载器有两种：**R2** 用于大约 2019 年以后的游戏，**R1** 用于更早的游戏。AW Next 会判断游戏使用哪一种，并修复对应的那个。

> [!WARNING]
> 修复会更改游戏文件。只对你拥有的游戏使用。

## 修复游戏 {#repair-a-game}

1. 在 **设置 > 文件夹** 中添加游戏的游戏库，等待扫描完成。
2. 打开游戏的 **Game Health** 面板，阅读 **诊断 Uplay R1/R2 设置**。
3. 运行 **应用 Ubisoft 成就修复…**，然后启动一次游戏。

修复更改的每个文件都会先备份到 `<game>\.aw-backups\`，修复失败时会恢复原位。

**设置 > Ubisoft / Uplay R1/R2** (高级模式) 提供同样的工具，可一次处理多个游戏：

<div align="center">
<picture><source srcset="../assets/shot/uplay-r2-panel-800.webp 800w, ../assets/shot/uplay-r2-panel-1280.webp 1280w, ../assets/shot/uplay-r2-panel.webp 1484w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/uplay-r2-panel.png" width="720" height="535" alt="设置 - Ubisoft / Uplay R2"></picture><br>
<sub>在修改任何游戏之前，会先检查加载器文件</sub>
</div>

- **自动修复新检测到的游戏**：与 Steam / GBE Fork 中的是同一个开关。默认关闭。
- **修复检测到的 Uplay R1/R2 游戏**：在你确认后，一次修复所有检测到的游戏。
- **导入或替换 DLL** / **恢复内置 DLL**：使用你自己的加载器，或回到 AW Next 自带的那个。你的文件必须是类型正确、能正常工作的 Uplay 加载器。

## 把未识别的游戏关联到 Steam 版本 {#linking-an-unmapped-game-to-its-steam-release}

AW Next 用 Ubisoft 游戏的 Steam 版本来命名它的成就，大多数游戏它都能自己找到。找不到时，右键单击游戏并选择 **识别游戏（Steam 应用 ID）**。无法确认的配对会被拒绝，因为错误的配对会给游戏写入另一个游戏的列表。对于 Brawlhalla 或 The Crew 2 等部分游戏，在 Ubisoft Connect 中打开一次游戏的成就页面可能会有帮助。

## 从不请求成就的游戏 {#a-game-that-never-asks-for-an-achievement}

有些游戏 (例如 Avatar: Frontiers of Pandora) 认为自己处于未登录状态，从不请求成就，所以即使设置看起来正确也什么都不记录。Game Health 发现这种情况时，会提供 **离线启用成就**。它会在游戏旁边放一个占位密钥：不涉及任何账号，也不会向任何地方发送任何内容。它从不自动添加，因为可能会导致某些游戏出问题。

**开启后请启动一次游戏。** **关闭离线成就** 会移除该密钥。这只适用于 R2 加载器。

## 成就代理 {#the-achievement-proxy}

有些版本无法使用 Ubisoft 修复：Uplay 加载器只把每个调用转交给破解的 RELOADED 版本、会检查加载器签名的游戏，或者修复后仍然损坏的设置。对于这些情况，AW Next 可以设置一个基于 Mofi 的 [Ubisoft_Ach_Hub](https://github.com/Mofi317/Ubisoft_Ach_Hub) 的成就代理。游戏自带的加载器照常运行：代理位于它前面，把游戏授予的每个成就复制到 AW Next 读取的位置。

1. 开启 **设置 > Ubisoft / Uplay R1/R2 > 成就代理**。默认关闭。
2. 打开游戏的 **Game Health** 面板，选择 **设置成就代理**。AW Next 会为游戏选择合适的版本，并且只下载一次。
3. 启动游戏并解锁一个成就。

在 Game Health 或游戏菜单中选择 **移除成就代理**，会原样恢复原始文件。如果装上代理后游戏无法启动，请将其移除。

## 成就一直是 0% {#achievements-remain-at-0}

- 游戏更新后请重新运行 **诊断 Uplay R1/R2 设置**，因为更新经常会撤销修复。
- 在 **设置 > Ubisoft / Uplay R1/R2** 中保持 **诊断日志** 开启 (默认)。这样加载器会在其 DLL 旁边写入 `upc_r2.log` (或 `upc_r1.log`)，Game Health 会读取它来了解游戏请求了什么。
- 查看 `%APPDATA%\Achievement Watcher Next\logs\parser.log`。

如果杀毒软件删除了加载器文件，Game Health 会报告，并提供允许该文件夹和恢复文件的选项。参阅[模拟器文件被标记](troubleshooting.md#the-emulator-files-are-flagged)。

技术细节见 [Uplay R1/R2 参考](../uplay-reference.md)。

<div align="center">

[← 文档](README.md) · [故障排除](troubleshooting.md) · [项目主页](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
