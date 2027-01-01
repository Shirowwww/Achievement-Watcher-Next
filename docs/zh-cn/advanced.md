---
title: "高级工具"
description: "设置 高级 下的维护工具：清除缓存、诊断、配置文件备份、手动设置 AppID 和重置。"
---

# 高级工具

这些工具位于 **设置 > 高级** 或游戏的右键菜单中。高级标签页只在 **高级** 模式下出现：如果看不到，请切换设置顶部的 **界面** 控件。切换回去不会丢失任何东西。

<div align="center">
<picture><source srcset="../assets/shot/advanced-panel-800.webp 800w, ../assets/shot/advanced-panel-1280.webp 1280w, ../assets/shot/advanced-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/advanced-panel.png" width="720" height="528" alt="设置 - 高级，设置与维护"></picture><br>
<sub>设置与维护；其他部分折叠在下方</sub>
</div>

## 设置与维护 {#setup-and-maintenance}

| 工具 | 作用 |
|---|---|
| **修复游戏数据** | 补全 **需要检查** 中每个游戏的成就列表、图标和模拟器设置，绝不会替换破解或模拟器的 DLL。 |
| **修复所有检测到的游戏** | 对每个已知文件夹的兼容游戏运行相应的修复（Steam/GBE Fork 或 Ubisoft/Uplay R2），包括已经设置好的游戏。 |
| **清除缓存** | 只删除可以重新下载的文件：更新文件、成就列表、图标和模拟器工具。设置、存档和备份绝不会被动到。更新反复失败时先试这个。 |
| **重新检查成就列表** | 查找游戏更新新增的成就。每 3 天自动进行一次，按钮可立即执行。 |
| **成就数据自动更新** | 默认开启。只有在你自己维护 `steam_cache` 文件时才关闭。 |

其他设置已移出此标签页：**禁用硬件加速** 和 **已移除的游戏** 在 **设置 > 常规**，**Steam 主账号** 在 **设置 > 账号**。
模拟器修复有自己的标签页 **Steam / GBE Fork** 和 **Ubisoft / Uplay R1/R2**（高级模式）。

## 诊断 {#diagnostics}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="设置 - 高级，诊断" loading="lazy" decoding="async"></picture><br>
<sub>版本信息，以及一键打开日志和数据文件夹</sub>
</div>

诊断卡片显示应用的版本，并可打开日志文件夹或数据文件夹。**导出日志 (.zip)** 把所有日志打包成一个文件，并隐藏你的用户名以及任何密钥、令牌或密码。
提交错误报告时请附上它；参见[故障排除](troubleshooting.md#open-logs-and-local-data)。

## 配置文件备份 {#profile-backup}

<div align="center">
<picture><source srcset="../assets/shot/profile-backup-panel-800.webp 800w, ../assets/shot/profile-backup-panel-1280.webp 1280w, ../assets/shot/profile-backup-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/profile-backup-panel.png" width="720" height="528" alt="设置 - 高级，配置文件备份" loading="lazy" decoding="async"></picture><br>
<sub>设置 → 高级 中的导出和恢复配置文件</sub>
</div>

**导出配置文件…** 把设置、游戏库选择、预设、主题、封面、背景、GBE 还原点和游戏时长保存到一个 `.awbackup` 文件中，用于重装或换新电脑。
登录信息从不保存：之后请在 **设置 > 账号** 中重新登录。**恢复配置文件…** 会检查整个文件，并在下次启动时应用。恢复失败时一切会还原。

**包含撤销用副本**（默认开启）会保存用于撤销模拟器修复或成就重置的副本。关闭后文件更小，恢复时电脑上已有的副本保持不变。

**包含模拟器存档**（默认关闭）会加入 PC 模拟器保存的内容：你的成就，以及部分游戏与成就放在一起的存档（GSE Saves、Goldberg、CODEX、RUNE、OnlineFix、EMPRESS 等）。
恢复时它们会回到原来的文件夹；如果某个游戏在这台电脑上的存档更新，则保持不变。有些游戏会在那里保存数百 MB，所以文件可能很大。
保存在其他位置的存档不包含在内，例如“文档”或游戏自己的文件夹：可以使用 [Ludusavi](https://github.com/mtkennerly/ludusavi) 这样的工具。

**自动备份** 按计划写出同样的文件：每天、每周或每隔几小时，在你选的时间，保存到你选的文件夹。**保留的备份数**（默认 7）会删除最旧的自动备份文件，绝不会删除你自己导出的文件。**游戏运行时等待** 会把备份推迟到游戏关闭后，**立即备份** 会马上做一次。下方一行显示上次备份的时间和下次的计划时间。

## 游戏存档 {#game-saves}

**关闭游戏时备份**（默认关闭，位于 设置 > 高级 > 游戏存档）会备份您刚关闭的 PC 游戏的存档，无论存档放在哪里。需要您自行安装免费工具
[Ludusavi](https://github.com/mtkennerly/ludusavi)：通过 WinGet、Scoop、Cargo 或 Flatpak 安装的，AW Next 会自动找到；下载的文件用 **选择…** 指定。请先打开一次 Ludusavi，让它找到您的游戏文件夹。备份位置、保留数量和恢复都在 Ludusavi 中设置。最近一次的结果显示在该设置下方。主机游戏会被跳过，因为它们的存档属于模拟器。

## 重置游戏的成就 {#reset-a-games-achievements}

用游戏页面上的齿轮或右键单击打开游戏菜单，然后选择 **重置成就…**。所有成就都会恢复为锁定，以便重新游玩，再次获得时会作为新成就通知。

<div align="center">
<picture><source srcset="../assets/shot/achievements-800.webp 800w, ../assets/shot/achievements-1280.webp 1280w, ../assets/shot/achievements-1920.webp 1920w, ../assets/shot/achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/achievements.png" width="800" height="493" alt="带有打开菜单的齿轮的游戏页面" loading="lazy" decoding="async"></picture><br>
<sub>完成度计数旁边的齿轮会打开游戏菜单</sub>
</div>

确认框会先列出文件，每个文件都会备份到 `%APPDATA%\Achievement Watcher Next\backups\achievements\<appid>\<date>\`。
无法备份的文件保持不变。进度计数器（`stats.ini`、`stats.bin` 等）也会一并重置。

| 来源 | 能否重置 |
|---|---|
| Steam 模拟器（Goldberg / GBE 及类似、Goldberg SocialClub、Uplay R2） | 可以 |
| RPCS3、ShadPS4、KytyPS5、Xenia | 可以；奖杯或成就列表本身会保留 |
| Switch 模拟器、TrophyNX、Greeny、Xbox 360 配置文件、大多数 PC 移植版 | **不可以。** AW Next 只读取游戏存档或主机。 |
| Steam、GOG Galaxy、Ubisoft Connect、EA、Epic、Xbox | **不可以。** 这些解锁保存在你的账号上，只有账号能清除。 |

同一菜单中的 **还原成就备份** 可撤销重置。

## 重新锁定单个成就 {#re-lock-a-single-achievement}

右键点击已解锁的成就并选择 **重新锁定此成就**，即可重新获得它。和重置一样，文件会先备份。请先关闭游戏：
模拟器会在游戏退出时写回解锁状态，从而抵消更改，所以游戏运行时 AW Next 会拒绝操作。

支持 Steam 模拟器的文本存档（Goldberg 和 GSE、CODEX、RUNE、OnlineFix、RLD!、3DM、ALI213、TENOKE、Hoodlum、RAZOR1911、CreamAPI）、
UniverseLAN、Nemirtingas、Uplay R1 和 R2、GreenLuma 和 LumaPlay，以及 RPCS3、ShadPS4、Xenia、KytyPS5、Xbox 360 移植版和 XLLN。
SmartSteamEmu 和 SKIDROW 存档请使用 **重置成就…**。

## 隐藏、移除或清除游戏 {#hide-remove-or-clear-a-game}

| 选项 | 效果 | 如何撤销 |
|---|---|---|
| **从显示中隐藏** | 游戏从游戏库视图和统计中消失，但仍被跟踪、仍会通知。 | 在收藏集菜单中打开 **已隐藏**，右键点击游戏并选择 **重新显示**。 |
| **从 AW Next 中移除** | 扫描会跳过它。用于不是游戏的工具和文件夹。 | **设置 > 常规 > 已移除的游戏**，在最下方。 |
| **清除此游戏的数据…** | 删除 AW Next 保存的有关该游戏的一切：成就存档（先备份）、游戏时长、缓存、单游戏设置，以及 AW Next 写入的模拟器设置。 | 无需撤销：下次扫描会把它当作新游戏找到。 |

## 重命名游戏 {#renaming-a-game}

右键菜单中的 **游戏设置 > 重命名…** 修改游戏显示的名称，通知以及截图和剪辑的文件夹也会使用新名称。搜索仍能找到原名称。
**恢复原名称** 可还原。**游戏设置 > 排序为…** 只改变排序位置，例如把 “The Witcher 3” 排在 W 下。

默认开启的 **设置 > 常规 > 以我的语言显示游戏名称** 会用你的成就语言显示 Steam 游戏的标题。你自己设置的名称始终优先。

## 编辑游戏时长 {#editing-a-games-playtime}

右键菜单中的 **成就与游戏时长 > 编辑游戏时长…** 会替换游戏的总时长。输入小时数（`12.5`）或小时和分钟（`12h30` 或 `12:30`）。
之后的游戏时间会累加上去。你在 Steam 上拥有的游戏，时长不会低于 Steam 报告的时长。

## 为单个游戏设置不同的成就语言 {#a-different-achievement-language-for-one-game}

右键菜单中的 **游戏设置 > 成就语言** 用另一种语言显示该游戏的成就和通知。**与应用相同** 恢复为全局选择。

## 手动添加游戏 {#add-a-game-manually}

游戏库搜索框旁的 `+` 可以根据标题和可执行文件添加游戏，平台和 Steam AppID 可选。用于没有任何来源能检测到的游戏。
它可以启动并统计游戏时长；没有成就时显示 **无成就**，并且不计入完成度统计。之后添加 AppID 即可获得它的成就。

## 手动设置游戏的 AppID {#set-a-games-appid-by-hand}

当文件夹名对应多个 Steam 游戏而选错时，右键点击游戏并选择 **手动设置 AppID…**。该选择按文件夹保存，并写入 `steam_appid.txt`；
**清除手动 AppID** 可撤销。游戏状态面板中的 **修正游戏 ID 文件** 也能做同样的事。

## 把成就标记为已解锁 {#mark-an-achievement-as-unlocked}

任何来源都看不到的成就（在安装 AW Next 之前获得，或模拟器从未保存）可以在其右键菜单中用 **标记为手动解锁** 标记。
**清除手动解锁** 可撤销。重置也会清除它。**标记为解锁于…** 会先询问日期和时间，**更改解锁日期…** 可在之后修正。

## 成就下的步骤 {#steps-under-an-achievement}

较长的成就可以拆分成你自己编写并勾选的步骤。把鼠标悬停在成就上并打开 **步骤**，或右键选择 **添加步骤**，然后输入步骤并按 Enter。
步骤只会填充成就的进度条，解锁仍来自游戏。叠加层也会显示这些步骤。游戏标题栏中的 **步骤** 可以导出列表以便分享，或导入一个列表。
同一菜单中的 **浏览共享步骤** 会列出其他玩家为此游戏发送到[步骤库](../gallery/steps/)的步骤，并导入你选中的那一套；
**分享这些步骤** 会直接从应用把你的步骤发送到那里，可附上名称、描述和署名。

## 模拟器和修复工具 {#emulator-and-repair-tools}

模拟器修复位于 **Steam / GBE Fork** 和 **Ubisoft / Uplay R1/R2** 标签页，以及每个游戏的 **模拟器与工具** 菜单中。
开启 **检查 GBE Fork 更新** 后，AW Next 下载的 GBE Fork 版本会在后台保持最新，每天最多检查一次。相关指南：

- [Goldberg / GBE 设置](emulator-setup.md) - 诊断并修复模拟的 Steam 游戏
- [Uplay 设置，R1 和 R2](uplay-r2.md) - Ubisoft 的对应指南
- [Goldberg / GBE 参考](../goldberg-gbe.md) - 文件格式和检测规则

**移除 AW Next 写入的模拟器配置** 只撤销 AW Next 写入游戏 `configs.user.ini` 的内容，绝不动你自己的值，并会先显示要移除的内容。

**应用 GOG 成就修复 (UniverseLAN)…** 出现在带有 Galaxy dll 的 GOG 游戏上。它会安装匹配的 UniverseLAN 版本，并保留原 dll 作为备份。

[游戏状态](game-health.md#the-repairs)中的 **撤销模拟器切换** 会在修复替换了游戏文件后把原文件放回去。

> [!WARNING]
> 修复会创建备份，但仍会修改游戏文件。请只对你拥有的游戏使用。

<div align="center">

[← 文档](README.md) · [故障排除](troubleshooting.md) · [项目主页](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
