---
title: "兼容的来源"
description: "Achievement Watcher Next 读取的所有游戏来源：Steam、GOG、Epic、Ubisoft、EA、Xbox PC、模拟器和 RetroAchievements，以及每种来源的要求。"
---

# 兼容来源

**来源** 是 AW Next 读取成就的地方：启动器、Steam 模拟器的存档文件、主机模拟器或 PC 移植版。每个来源都有自己的开关：

- **设置 > 来源**：官方平台、兼容 Steam 的存档和游戏库记忆。
- **设置 > 主机与移植版**：主机模拟器、RetroAchievements、重新编译的移植版，以及游戏修复和 PC 移植版。
- **设置 > 账号**：所有可选登录 (参阅[已连接的账号](#connected-accounts))。

不需要 Steam Web API 密钥，也不需要账号。开启某个来源后，请刷新游戏库。

<div align="center">
<picture><source srcset="../assets/shot/sources-panel-800.webp 800w, ../assets/shot/sources-panel-1280.webp 1280w, ../assets/shot/sources-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/sources-panel.png" width="720" height="528" alt="设置 - 游戏来源"></picture><br>
<sub>每个来源都有自己的开关；盾牌标记表示官方平台</sub>
</div>

## 官方平台游戏库 {#official-platform-libraries}

它们读取启动器自身的数据，并在 **设置 > 来源** 中带有盾牌标记。每一行还会显示对应账号是否已连接，并附有前往 **设置 > 账号** 的链接。

| 来源 | AW Next 读取的内容 | 需要的条件 |
|---|---|---|
| **Steam** | 这台电脑上 Steam 文件中的游戏和成就 | 已安装 Steam |
| **GOG Galaxy** | Galaxy 的本地数据、旧的 GOG 存档和 UniverseLAN | 已安装 GOG Galaxy，或运行 UniverseLAN 的游戏 |
| **Ubisoft Connect** | Ubisoft Connect 的本地数据和旧的 Uplay 存档；有账号时为你的 Ubisoft 游戏 | 已安装 Ubisoft Connect，或账号 |
| **Epic Games** | 已安装的游戏；有账号时为整个游戏库及其成就 | Epic Games 启动器，或账号 |
| **Xbox PC** | 已安装的 Game Pass 和 Microsoft Store 游戏；有账号时为游戏库及其成就 | Xbox 应用，或账号 |
| **EA Desktop** | 从 EA 应用启动的游戏 (来自其本地日志)；有账号时为你的 EA 游戏 | EA 应用，或账号 |
| **Rockstar Games Launcher** | 它安装的游戏；有账号时为你解锁了哪些成就，以及你在此电脑上玩过但已卸载的游戏 | 该启动器；成就需要账号 |

**Steam**、**Epic Games** 和 **Xbox PC** 提供 **无**、**已安装** (这台电脑上的游戏) 或 **拥有** (账号拥有的全部，需要账号)。**GOG Galaxy** 提供 **无**、**已安装** 或 **已玩过**，后者也会保留已卸载的游戏。

> [!NOTE]
> Steam 成就从这台电脑上的 Steam 文件读取，因此私密资料也适用于在这里玩过的每个游戏，Steam 一记录成就，磁贴就会更新。用 LuaTools 或 SteamTools 添加的游戏，即使 **Steam** 设为 **无** 也会被读取。如果也想为它们显示 AW Next 的弹窗，请在通知中开启 **Steam 客户端游戏** (参阅[通知](notifications.md#games-steam-runs))。

> [!NOTE]
> 没有账号时，**EA Desktop** 会在游戏首次从 EA 应用启动后显示它，**Rockstar Games Launcher** 的游戏会显示所有成就为未解锁。

### 已连接的账号 {#connected-accounts}

**设置 > 账号** 汇集了所有登录。它们都是可选的，每个都会补充这台电脑自己看不到的内容，每个会话都加密保存在这台电脑上。已连接的游戏库会在每次启动后以及每 6 小时自动跟随账号；**立即刷新** 可以马上获取。

| 账号 | 连接后增加的内容 |
|---|---|
| **Steam** | 当 Steam 来源设为 **拥有** 时：**添加你拥有的游戏** 和 **添加通过 Steam 家庭与你共享的游戏** (默认关闭，因为会让首次扫描明显变长)。前者还会找回你解锁过成就但已不再拥有的游戏。这台电脑上没有可读内容的游戏会从你的 Steam 个人资料读取，资料中的游戏详情必须公开。**隐藏已不在你的 Steam 库中的游戏** 会移除残留项。登录在 Valve 自己的页面上进行。 |
| **Epic Games** | 你已解锁的成就，以及在 **拥有** 下的整个游戏库。已安装游戏的名称、描述和稀有度无需账号也能使用。 |
| **Xbox PC** | 来自 Xbox Network 的成就和稀有度，以及在 **拥有** 下只在别处玩过的游戏。 |
| **PlayStation** | 你的 PlayStation 游戏和奖杯，以及 Sony 公布的每个奖杯的获得率。登录可持续数周并自动续期。你也可以按名称添加自己没有的游戏。同时在 PlayStation 上发行的其他商店游戏会显示真正的白金 (参阅[奖杯模式](notifications.md#trophy-mode))。 |
| **EA** | 你账号中 EA 游戏的成就，包括 EA 应用不会在这台电脑上记录的那些。 |
| **Ubisoft** | 你的 Ubisoft 账号拥有的游戏，无论是否安装在这台电脑上，包括成就和解锁日期；Ubisoft Connect 在这台电脑上记录的内容仍然优先。AW Next 会打开 Ubisoft 自己的登录页面，永远看不到你的密码。请在那里勾选 **Remember me**，否则登录只能持续约三小时。游戏库在扫描时若已满 6 小时会重新获取。 |
| **Rockstar Games** | 在 Rockstar Games Launcher 安装的游戏中，你解锁了哪些成就以及何时解锁。如果 `Documents\Rockstar Games\Social Club\Titles` 中缺少某个游戏的列表，它会一直全部显示为未解锁。 |
| **RetroAchievements** | 你在模拟器上玩的游戏。参阅 [RetroAchievements](#retroachievements)。 |

同一选项卡还有三张卡片：

- **Steam 主账号**：这台电脑上有多个 Steam 账号时，只显示其中一个账号的成就。
- **Steam 库**：这台电脑上的每个 Steam 库文件夹。关闭某个文件夹即可排除其中的游戏，例如只用作存储的硬盘。
- **从 PS3 或 PS4 导入**：适用于家庭网络中已越狱的主机，在无法登录 PSN 时使用。输入主机的 IP 地址，点击 **查找账号**，选择一个账号，然后点击 **导入奖杯**。奖杯文件通过 FTP 读取，不会向主机写入任何内容。除非你改过，FTP 端口在 PS3 上是 21，在 PS4 上是 2121。

磁贴上会有一个小徽章，显示账号告诉 AW Next 的信息：在该商店购买、通过 Steam 家庭共享，或已不在你的游戏库中。

## 兼容 Steam 的存档 {#steam-compatible-saves}

AW Next 读取 Steam 模拟器写入的文件：**Goldberg** 和 **GBE Fork** (AW Next 也能安装和修复它们)、**GreenLuma**、**LumaPlay**、**SmartSteamEmu**、**CreamAPI**、**Nemirtingas** 的模拟器，以及 **CODEX**、**RUNE**、**CPY** 等 scene 版本。如果某个游戏把存档放在不常见的位置，请在 **设置 > 文件夹** 中添加它的文件夹。

<div align="center">
<picture><source srcset="../assets/shot/folders-panel-800.webp 800w, ../assets/shot/folders-panel-1280.webp 1280w, ../assets/shot/folders-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/folders-panel.png" width="720" height="528" alt="设置 - 文件夹" loading="lazy" decoding="async"></picture><br>
<sub>AW Next 自动检查的文件夹，以及你添加的文件夹：单个游戏的存档或整个游戏库</sub>
</div>

便携版的 CODEX、RUNE 或 CPY 副本会把存档放在游戏文件夹内：添加该文件夹后，即使还没有第一个成就也能找到游戏 (显示为 0%)。你也可以添加整个游戏库。

当某个文件夹无法使用时，AW Next 会说明原因：其中没有可读取的成就文件、没有与成就相关的内容，或者是 **EA 应用** 的版本，其成就保存在 EA 账号中，会通过 EA 来源读取。

有五种情况单独处理：

- **Goldberg SocialClub**：Rockstar 的变体，有自己的开关。它也会列出 Razor1911 的 GTA IV Complete Edition，但该版本不记录成就；Game Health 会建议将其切换到 GBE Fork。
- **Red Dead Redemption 1 和 2**：离线版本即使使用 Steam 模拟器也不记录成就。模组会将成就写到 AW Next 能读取的位置。对于 [Red Dead Redemption 2](https://www.nexusmods.com/reddeadredemption2/mods/6054)，载入存档后在游戏中按 F5：之前已完成的内容也会找回来。[Red Dead Redemption](https://www.nexusmods.com/reddeadredemption/mods/555) 的模组会自动运行，但只统计安装之后获得的成就，而且我们没有亲自测试过。
- **anadius (EA)**：anadius 的 EA 模拟器中的成就无需设置即可读取，并与该游戏的 Steam 成就对应。已不在 Steam 上销售的游戏无法找到。
- **RUNE Ubisoft Connect**：无需添加文件夹即可找到，跟随 **RUNE (Uplay R2)** 开关。
- **Uplay R2**：使用 Goldberg Uplay 加载器的 Ubisoft 游戏。相关工具在 **设置 > Ubisoft / Uplay R1/R2** 中；参阅 [Uplay R2 设置](uplay-r2.md)。

如果这些游戏中有某个不显示成就，它的 **Game Health** 面板会指出缺少的部分。参阅 [Game Health](game-health.md) 和 [Goldberg / GBE 设置](emulator-setup.md)。

## 主机模拟器 {#console-emulators}

这些开关位于 **设置 > 主机与移植版** 的 **模拟器** 下。每一行都会显示它找到了多少个游戏。

<div align="center">
<picture><source srcset="../assets/shot/consoles-ports-panel-800.webp 800w, ../assets/shot/consoles-ports-panel-1280.webp 1280w, ../assets/shot/consoles-ports-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/consoles-ports-panel.png" width="720" height="528" alt="设置，主机与移植版：RPCS3、shadPS4、KytyPS5 和 Xenia 的开关，每个都显示找到的游戏数量" loading="lazy" decoding="async"></picture><br>
<sub>开启你使用的模拟器；每一行会统计它找到的游戏</sub>
</div>

| 模拟器 | 主机 | 奖杯 / 成就文件 |
|---|---|---|
| **RPCS3** | PlayStation 3 | 奖杯列表旁边的 `TROPUSR.DAT` |
| **ShadPS4** | PlayStation 4 | 其 `game_data` 文件夹中的 `TROP*.XML` |
| **KytyPS5** | PlayStation 5 | 模拟器旁边的 `_Trophies` |
| **Xenia** | Xbox 360 | 配置文件的 `.gpd` 文件 |

成就会实时通知。当模拟器移动数据时 (重新映射的 RPCS3 磁盘、Xenia 的 `storage_root`、KytyPS5 启动器的游戏文件夹)，AW Next 会遵循该模拟器的设置，因此移动后的数据文件夹也可以直接添加到 **设置 > 文件夹**。在 KytyPS5 中，只计算运行游戏的那个用户。

RPCS3 运行时，[叠加层](overlay.md)快捷键会打开正在运行的游戏。

## RetroAchievements {#retroachievements}

在向 RetroAchievements 上报的模拟器上玩的游戏来自你的账号。在 **设置 > 主机与移植版** 中开启 **RetroAchievements** 开关，然后在 **设置 > 账号** 中输入用户名和 retroachievements.org/settings 上的 **Web API 密钥**。

<div align="center">
<picture><source srcset="../assets/shot/retroachievements-panel-800.webp 800w, ../assets/shot/retroachievements-panel-1280.webp 1280w, ../assets/shot/retroachievements-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/retroachievements-panel.png" width="720" height="528" alt="设置，来源：账号卡片上方的 RetroAchievements 开关" loading="lazy" decoding="async"></picture><br>
<sub>RetroAchievements 账号卡片</sub>
</div>

你玩过的每个游戏都会自动加入，附带解锁日期、点数和稀有度。在 RetroArch、DuckStation、PCSX2、PPSSPP 或 Dolphin 等模拟器运行时，或游戏通过你在 AW Next 中为它设置的可执行文件运行时（内置 RetroAchievements 的 PC 重编译版或移植版），新成就几秒内就会显示，其他时候则在几分钟内显示。

请在模拟器中保持 RetroAchievements 开启，因为是它发送你的成就。如果只想看到 AW Next 的弹窗，请隐藏模拟器自己的弹窗：在 RetroArch 中是 **Settings > Achievements > Visibility > Unlock Notifications**。RetroBat 每次启动都会重写 `retroarch.cfg`，所以请关闭 RetroBat，并在 `RetroBat\emulationstation\.emulationstation\es_settings.cfg` 中添加这一行：

```xml
<string name="global.retroarch.cheevos_visibility_unlock" value="false" />
```

对精通弹窗，用同样的方式使用 `cheevos_visibility_mastery`。

## 重新编译的移植版和其他来源 {#recompiled-ports-and-other-sources}

大多数会被 **智能查找** 在你的游戏库中找到，通常在第一个成就之前。如果没有，请在 **设置 > 文件夹** 中添加它们的文件夹。

| 来源 | 开关 | 涵盖内容 |
|---|---|---|
| **为 PC 重新编译的 Xbox 360 游戏** | **Xbox 360 Recomp** | ReXGlue、XEXRecomp 及类似移植版，如 Sonic Unleashed、Blue Dragon、Lost Odyssey、Fable II、Forza Motorsport 4 或 Saints Row (可识别八十多个)。列表来自游戏自身的文件，稀有度来自 Exophase。XEXRecomp 游戏把成就写入游戏旁边的 `hdd` 文件夹：**智能查找** 会发现它们，也可以在 **设置 > 文件夹** 中添加游戏的文件夹。 |
| **Xbox 360 主机配置文件** | **Xenia** | 运行 Aurora 的改装 Xbox 360 (RGH 或 JTAG) 的配置文件。在 **设置 > 主机与移植版 > 从 Xbox 360 导入** 中，开启 Aurora 的 FTP 服务器，输入主机的 IP 地址，点击 **查找配置文件**，然后点击 **导入成就** (Aurora 默认的 FTP 登录是 xboxftp / xboxftp)。配置文件会复制到 AW Next 自己的文件夹中，不会向主机写入任何内容。玩过后再次导入即可获得新成就。手动复制的配置文件也可以：位于 `Hdd1:\Content\<profile id>\FFFE07D1\00010000\`、以配置文件 ID 命名的文件，把它所在的文件夹添加到 **设置 > 文件夹**。 |
| **改装的 Nintendo Switch** | **TrophyNX / Greeny** | 由 [TrophyNX](https://github.com/Imp3r1us/TrophyNX) 或 [Greeny](https://github.com/JhondyDario/Greeny)在主机上记录的游戏。在 **设置 > 文件夹** 中添加 SD 卡，或其 `switch/TrophyNX`、`config/greeny` 文件夹的副本；也可以通过 **设置 > 主机与移植版 > 从 Nintendo Switch 导入** 从家庭网络复制。不会向存储卡或主机写入任何内容。两者都记录的游戏会显示为两张卡片。 |
| **移植到 PC 的 PS4 游戏** | **PS4 Recomp** | Bloodborne、Uncharted 合集、God of War III Remastered、MediEvil、Ratchet & Clank (ReCasted)、Crash Team Racing Nitro-Fueled 等众多游戏，包括 Quiver Launcher 安装的移植版。奖杯列表来自移植版所指向的原版游戏转储。 |
| **移植到 PC 的 PS3 游戏** | **PS3 Recomp** | ps3recomp 和 RACiT 的移植版，以及 RecompLauncher 的移植版，如 Vajra (*Asura's Wrath*)，以及把奖杯保存在 `userdata/trophies` 的移植版，如 God of War Collection PC (每个游戏一张卡片)。奖杯列表来自你自己的游戏副本 (`PS3_GAME` 文件夹或解密的 `.iso`)。 |
| **移植到 PC 的 PS5 游戏** | **PS5 Recomp** | AnyPS5 和 AnyKyty 移植版，如 Astro's Playroom (PlayroomNative) 和 Astro Bot (AstroHybrid)。它们把成就写入游戏 `app0` 文件夹旁边的 `_trophy` 文件夹，奖杯列表来自游戏本身。**智能查找** 会发现这些移植版，也可以在 **设置 > 文件夹** 中添加移植版的文件夹。Demon's Souls PC 目前不记录奖杯，因此不会显示。 |
| **Dead Space 2 MarkerPatch、Alice: Madness Returns MadnessPatch** | **游戏修复与移植**、**MadnessPatch** | 安装了该模组的 Steam 版本会被自动找到。模组的 `AchievementSupport` 关闭时不读取任何内容。 |
| **PC 移植版** | **PC Ports** | *Link's Awakening DX HD* (LADXHD Updated) 以及重新编译的移植版，如 *Twilight Princess* (Dusklight)、*Super Mario 64* (Ghostship)、*Diddy Kong Racing* (DKR-R)、*Super Mario Bros. Remastered*、*Super Mario Sunshine* (SMS Launcher)、*inFAMOUS Second Son* (ISS-Port)、*inFAMOUS First Light* (IFL-Port)、*Shadow of the Colossus* (SOTC-Port)、*The Last Guardian* (TLG-Port)、*Demon's Souls* (Regaliant)、*Super Mario All-Stars*、*Road Rash 64 Recompiled*、*F-Zero X* (G-Diffuser) 和 *Pikmin* 1、2 (Open Nectar)、*Breath of the Wild* (Savage Wind)、*Super Mario Galaxy* 1 和 2 (SuperNova、Nebula)。Ghostship、Super Mario All-Stars、G-Diffuser 和 Open Nectar 把存档放在游戏旁边：请添加它们的文件夹，或让智能查找找到它们。为 PC 重新编译的 Switch 游戏（如 *Tears of the Kingdom* 和 *Super Mario Odyssey*）会显示 [TrophyNX](https://github.com/Imp3r1us/TrophyNX) 的成就列表，从其存档中读取。如果移植版也有自己的成就，请右键单击游戏，在 **游戏设置 > 成就列表** 中选择要显示的列表。 |
| **Games for Windows LIVE** | **XLiveLessNess** (在来源中) | XLiveLessNess 的安装，包括 DLC。 |
| **FINAL FANTASY VII (2013)** | 无 | 会在 Documents 中自动找到。 |
| **记住已见的成就** | **游戏库记忆** | 存档消失后仍把游戏留在列表中，并保留 AW Next 见过的成就。 |
| **手动添加的游戏** | 无 | 通过标题和可执行文件添加的游戏。参阅[高级工具](advanced.md#add-a-game-manually)。 |

## 配套程序的成就列表 {#lists-from-a-companion-program}

面向为 AW Next 无法读取的游戏编写记录工具的作者。按 RUNE 的格式写入解锁记录，放在以自定编号命名的文件夹中，例如 `C:\Users\Public\Documents\Steam\RUNE\1201707`，并在旁边放置成就列表 `aw-achievements.json`。AW Next 会显示该游戏并通知解锁。

先是 `aw-achievements.json`，然后是 `achievements.ini`：

```json
{
  "name": "My Game",
  "appid": "1201707",
  "img": { "header": "https://example.com/header.jpg", "background": "", "portrait": "", "icon": "art/icon.png" },
  "achievement": {
    "list": [
      { "name": "first_steps", "displayName": "First steps", "description": "Leave the cave", "hidden": 0, "icon": "art/first.png", "type": "B" }
    ]
  }
}
```

```ini
[first_steps]
Achieved=1
UnlockTime=1766300000
```

`name`、`appid`（与文件夹编号相同）和至少一个成就为必填项。列表中的每个 `name` 对应 `achievements.ini` 中的一个小节。`type` 可选：P、G、S、B 分别表示白金、金、银、铜。图片可以是网址或该文件夹内的文件。AW Next 不会修改列表，也不会在 Steam 上查找该编号。

## 无需 API 密钥的 Steam 元数据 {#steam-metadata-without-an-api-key}

获取成就列表时，AW Next 既不需要 Steam Web API 密钥，也不需要 Steam 账号。列表来自公开来源 (先是 Steam 的公开接口，然后是 Steam 社区页面，再是 SteamHunters)，使用你的语言，并保存在 `%APPDATA%\Achievement Watcher Next\steam_cache\schema` 中，因此见过的游戏可以离线使用。

开发者下架的成就只有在你已获得时才计入，与 Steam 相同。DLC 成就会在标题下方显示所属 DLC 的名称。

游戏更新可能不声不响地增加成就，所以已缓存的列表每 3 天重新检查一次。要立即检查，请使用 **设置 > 高级 > 重新检查成就列表**。同一位置的 **成就数据自动更新** 可以关闭自动检查；按钮仍然可用。

## 你看不到的来源 {#sources-you-do-not-see}

在 **简易** 模式下，只要游戏库中没有来自它们的游戏，**设置 > 来源** 就会隐藏几个很少用到的行 (GreenLuma、LumaPlay、Nemirtingas 的模拟器、Goldberg SocialClub)。一旦需要它们就会重新出现，**高级** 模式总是显示全部。

---

*按来源设置：[Goldberg / GBE](emulator-setup.md) · [Uplay R2](uplay-r2.md) · [Game Health](game-health.md)*

<div align="center">

[← 文档](README.md) · [项目主页](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
