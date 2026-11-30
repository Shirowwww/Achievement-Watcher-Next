---
title: "Goldberg 和 GBE Fork 成就设置"
description: "诊断或修复使用 Goldberg 或 GBE Fork 的 Steam 模拟游戏，每次写入前都有备份和确认。"
---

# Goldberg 和 GBE Fork 成就设置

Goldberg 和 GBE Fork 是 Steam 模拟器：它们代替 Steam，并把每个解锁的成就写入存档文件。AW Next 读取这些存档，并在游戏上方显示弹窗。缺少东西时，它还能检查并修复游戏的模拟器设置。

## 如何在 Goldberg 或 GBE Fork 下获得成就通知？ {#how-do-i-get-achievement-notifications-with-goldberg-or-gbe-fork}

1. 在 **设置 → 文件夹** 中添加游戏或其游戏库，或运行 **智能查找**。
2. 如果游戏一直是 0%，右键单击它并选择 **诊断模拟器**，或打开它的 [Game Health](game-health.md) 面板。
3. 阅读报告，如果它建议修复，就使用 **应用模拟器修复…**。
4. 启动游戏，解锁一个成就，必要时刷新 AW Next。

在你要求修复之前，不会向游戏文件夹写入任何内容。

> [!WARNING]
> 修复工具会更改游戏文件夹中的文件。只对你拥有的游戏使用，如果游戏对你很重要，请自己另做备份。

## 架构文件和存档文件是两回事 {#schema-and-save-files-are-different}

有两个不同的文件都叫 `achievements.json`：

| | 架构文件 | 存档文件 |
|---|---|---|
| 位置 | `<game>\steam_settings\achievements.json` | `%APPDATA%\GSE Saves\<appid>\achievements.json` (或 `Goldberg SteamEmu Saves`) |
| 内容 | 成就的名称、描述和图标 | 你解锁了哪些成就 |
| 缺失时 | AW Next 可以从别处获取列表 | 在第一个成就之前游戏显示 0% |

只有架构文件并不代表解锁了什么，没有成就的存档就是正常的 0%。如果模拟器保存到其他位置 (`local_save_path`)，AW Next 会跟随过去。

## 修复工具 {#repair-tools}

右键单击游戏，然后选择 **模拟器与工具**。

<div align="center">
<picture><source srcset="../assets/shot/emulator-tools-800.webp 800w, ../assets/shot/emulator-tools.webp 1049w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/emulator-tools.png" width="560" height="336" alt="模拟器与工具右键菜单" loading="lazy" decoding="async"></picture><br>
<sub>右键单击游戏 → 模拟器与工具</sub>
</div>

- **诊断模拟器** 报告模拟器、AppID、架构和存档中的成就数，以及所有缺失或不匹配的内容。它不会更改任何东西。
- **应用模拟器修复…** 安装正确的 GBE Fork 文件 (`steam_api.dll` 或 `steam_api64.dll`)，生成带图标的成就列表，并在缺少时写入 `steam_appid.txt` 和 GBE 设置文件。被替换的每个文件都会先备份。任何一步失败，一切都会恢复原样。
- **移除 Steam DRM（Steamless）** 在模拟器无法以其他方式加载时，从游戏可执行文件中去除 SteamStub。原文件保留为 `*.steamstub.bak`。对没有 SteamStub 的游戏没有作用。
- **备份 GBE/Goldberg 配置** 和 **恢复最新的 GBE/Goldberg 备份** 用于保存和还原当前的模拟器文件。
- **查找社区修复 (CrakFiles)…** 在 CrakFiles 上查找修复。除非你开启 **自动应用社区修复 (CrakFiles)**，否则 AW Next 不会以其他方式使用 CrakFiles。

Steam 文件位于 `Engine\Binaries\ThirdParty\Steamworks` 下的 Unreal Engine 游戏也能用同样的方法修复。

### 修复设置 {#settings-for-the-fix}

**设置 → Steam / GBE Fork** (高级模式) 中有这些选项。默认全部关闭。

<div align="center">
<picture><source srcset="../assets/shot/steam-gbe-panel-800.webp 800w, ../assets/shot/steam-gbe-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/steam-gbe-panel.png" width="720" height="529" alt="设置 - Steam / GBE Fork"></picture><br>
<sub>自动修复、DLC 和身份开关，以及 SteamStub 解除</sub>
</div>

| 设置 | 作用 |
|---|---|
| **自动修复新检测到的游戏** | 在扫描时修复新游戏。关闭时，扫描不会向游戏文件夹写入任何内容。 |
| **管理 DLC 所有权** | 让模拟器报告所有 DLC 均已拥有 (`configs.app.ini`)。 |
| **写入账号名称和语言** | 写入你的账号名称和语言 (`configs.user.ini`)。 |
| **自动解除 SteamStub DRM** | 让修复自动运行 Steamless。关闭时，手动修复会先询问，自动修复则不会处理受保护的游戏。 |

这些设置都不会影响成就。已有自己账号名称的游戏会保留它，除非你同意替换。

**模拟器身份** 卡片设置要写入的 **账号名称** 和 **Steam ID** (留空则使用你的个人资料名称和每个游戏自己的 ID)，以及之后修复的每个游戏所用的 **存档文件夹** (留空则保留 `%APPDATA%\GSE Saves`)。

**模拟器 DLL** 让你使用自己的 `steam_api.dll` 或 `steam_api64.dll` 代替下载的 GBE Fork。AW Next 会检查它是否确实是正确类型的 Steam 模拟器文件，否则不会使用。**使用官方版本** 会回到下载的版本。

要撤销这些开关写入的内容，右键单击游戏并选择 **移除 AW Next 写入的模拟器配置**。它会先显示要移除的内容，并保留你或 repack 设置的每个值。

## 手动设置 AppID {#set-appid-manually}

如果游戏被匹配到了错误的 Steam 游戏，右键单击它并选择 **手动设置 AppID…**。AppID 会写入 `steam_appid.txt` 并为该文件夹记住，之后的修复都会使用它。同一菜单中的 **清除手动 AppID** 可以将其移除。

## 常见问题 {#common-problems}

**游戏没有出现。** 先启动一次游戏，让模拟器创建存档，或者添加包含该游戏的文件夹 (不要添加整个磁盘)。然后在 **设置 → 文件夹** 中运行 **生成配置**。

**所有成就都保持未解锁。** 按以下顺序检查：

1. 还没有解锁任何东西：空存档是正常的。
2. 架构与存档不匹配：运行 **诊断模拟器**，然后修复。
3. 模拟器保存在其他位置：添加那个文件夹。
4. AppID 错误：使用 **手动设置 AppID…**，然后重新修复。

**缺少描述或图标。** 再次运行 **应用模拟器修复…**。任何来源都没有的描述，AW Next 也无法显示。

**AW Next 能看到成就，但游戏自己不显示弹窗。** 游戏的架构不完整：请检查 `steam_settings\achievements.json` 是否与存档文件使用相同的名称。

有些游戏即使在 Steam 上销售也完全不使用 Steam 成就，无法用这种方式记录。文件格式和检测规则见 [Goldberg/GBE 技术参考](../goldberg-gbe.md)。

---

**下一步：**[Uplay 设置，R1 和 R2](uplay-r2.md)，适用于不加载 `steam_api.dll` 的 Ubisoft 游戏。

<div align="center">

[← 文档](README.md) · [技术参考](../goldberg-gbe.md) · [项目主页](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
