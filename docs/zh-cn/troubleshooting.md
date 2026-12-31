---
title: "疑难解答"
description: "游戏缺失、进度错误、通知不出现、游戏时长，以及杀毒软件或 SmartScreen 警告的解决办法。"
---

# 故障排除

下面每个问题都有自己的小节，检查项按建议尝试的顺序排列。

## 从这里开始 {#start-here}

- 只有一个游戏出问题？请先打开该游戏的 **[Game Health](game-health.md)** 面板。它会说明 AW Next 能否看到该游戏、读取其成就并发出解锁通知，并提供适用的修复。大多数单个游戏的问题到这里就能解决。
- 整个应用出问题？请继续往下读。**设置 > 帮助** 在 *出现问题时* 下也列出了首先要检查的项目。
- 有疑问？请到 [Discord 服务器](https://discord.gg/DjTMrDsXTh)提问。

在 Linux 上，常见问题 (AppImage 无法启动、密钥环提示、Wayland 下的叠加层快捷键) 的解决方法见 [Linux 与 Steam Deck](linux.md#install)，日志位于 `~/.config/Achievement Watcher Next/logs`。

## 打开日志和本地数据 {#open-logs-and-local-data}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="设置 - 高级，诊断"></picture><br>
<sub>应用版本，以及快速打开日志、数据和检查更新</sub>
</div>

**设置 > 高级 > 诊断** 可以打开日志或数据文件夹。**高级** 选项卡只在高级模式下显示：请切换 **设置** 顶部的 **界面** (参阅[简易与高级](getting-started.md#simple-and-advanced))。

日志位于：

```text
%APPDATA%\Achievement Watcher Next\logs
```

提交 bug 报告时，请使用同一卡片中的 **导出日志 (.zip)**。它在应用运行时也能使用，会附上应用和系统的版本，并把你的 Windows 用户名、密钥和密码替换为占位符。发布前仍请检查文件：以你的名字命名的文件夹等内容会保持原样。

每个日志文件超过 2 MB 后会转为 `<name>.log.1`，所以崩溃后上一次会话的日志仍然保留。每次启动都以一个 `[diag]` 块开头，包含 bug 报告所需的信息 (版本、路径、语言、主题和每个显示器)：

```text
===== session 2026-08-11T00:53:31.890Z pid=19276 =====
[diag] app: Achievement Watcher 3.10.0 (packaged)
[diag] runtime: electron 43.4.0 · chrome 150.0.7871.224 · node 24.18.1 · v8 15.0
[diag] display: 3056414223 1080x1920 @1x work=1080x1872 rotation=270
[diag] display: 3933707034 (primary) 2048x1152 @1.25x work=2048x1104 rotation=0
```

如果窗口打开时大小或位置不对，其后的 `[MainWindow]` 行会记录窗口每次显示、移动、调整大小或关闭时所在的位置。

## 缺少某个游戏 {#a-game-is-missing}

1. 在 **设置 > 来源** (或 **主机与移植版**) 中确认该游戏的来源已开启。
2. 在 **设置 > 文件夹** 中运行 **智能查找**，然后运行 **生成配置** 进行完整扫描。
3. 如果游戏在不常见的位置，请手动添加它的游戏库或存档文件夹。
4. 关闭 **仅显示已安装的游戏**：游戏可能已被识别，但已不再安装。
5. 对于模拟运行的游戏，先启动一次，让它创建存档文件夹。

没能在网上找到名称的游戏仍会显示，使用本地名称或 Steam AppID，并会在之后的扫描中补全。

## 成就保持未解锁或显示 0% {#achievements-stay-locked-or-show-0}

没有解锁文件就是 0%，即使成就列表完整也是如此。打开游戏的 **[Game Health](game-health.md)** 面板：它会指出缺少的部分并提供修复。如果你在其他电脑上玩过，请连接你的 Steam 账号 (参阅[已连接的账号](sources.md#connected-accounts))。

### 匹配到了错误的游戏 {#the-wrong-game-was-matched}

右键单击它并选择 **手动设置 AppID…**；**清除手动 AppID** 可以撤销。参阅[手动设置游戏的 AppID](advanced.md#set-a-games-appid-by-hand)。

### 用游玩按钮可以，用 Steam 快捷方式却不行 {#it-works-from-the-play-button-but-not-from-a-steam-shortcut}

作为非 Steam 游戏添加到 Steam 的游戏，需要在快捷方式的起始文件夹 (起始位置) 中放一个 `steam_appid.txt`，否则它的成就会保存在另一个编号下。Game Health 会发现这一点并把文件写到那里。

### scene 破解什么都不记录 {#a-scene-crack-records-nothing}

有些破解从不记录成就。玩了一个小时仍没有任何记录时，Game Health 会提示，并可以改为安装受支持的模拟器，之后也能撤销。

对于 RUNE，常见原因是 `achievements.ini` 没有列出全部成就：RUNE 只记录其列表中列出的成就，而有些游戏在解锁任何内容之前会读取该列表。开启 **自动修复新检测到的游戏** 时，扫描会在没有游戏运行时补上缺少的成就；否则 Game Health 会提供 **填写成就列表**，并保留破解。

### Halo: Campaign Evolved 和 The Crew Motorfest 离线时什么都不记录 {#halo-campaign-evolved-and-the-crew-motorfest-record-nothing-offline}

它们的成就由发行商的服务器授予，因此任何破解或模拟器都无法记录。

### Nemirtingas Epic 游戏什么都不记录 {#a-nemirtingas-epic-game-records-nothing}

该游戏的 Game Health 面板中有一行 **Epic 模拟器**。

1. 模拟器的 `SavePath` 必须是 `"appdata"`。
2. 有些游戏还需要 Epic 启动参数：此时该行会提供 **添加 Epic 启动参数**。
3. 如果游戏启动时崩溃，请关闭模拟器的叠加层 (`"Plugins": { "Overlay": { "Enabled": false } }`)。

### Ubisoft 游戏被提供了 Steam 的修复 {#a-ubisoft-game-gets-the-steam-repair}

重新扫描文件夹并查看来源图标。如果仍然不对，请附上 `parser.log` 和游戏文件夹的名称进行报告。

更多步骤：[Goldberg 和 GBE Fork 设置](emulator-setup.md#common-problems)以及 [Goldberg Uplay R2 设置](uplay-r2.md#achievements-remain-at-0)。

### Ubisoft 修复拒绝 RELOADED 游戏 {#the-ubisoft-fix-refuses-a-reloaded-game}

它的 Uplay 加载器只把每个调用转交给破解自带的 Ubisoft 模拟器，替换它会导致游戏无法启动，所以修复不会动它。请改为开启成就代理，并在 Game Health 中设置：见 [成就代理](uplay-r2.md#the-achievement-proxy)。

## 缺少名称、描述或图片 {#names-descriptions-or-artwork-are-missing}

- 在联网状态下刷新，让 AW Next 重试。
- 确认游戏的 Steam AppID 正确：错误的 AppID 会带来另一个游戏的数据。
- 使用游戏的封面选项重试，或选择你自己的图片。

以数字为标题的卡片是尚未找到名称的 Steam AppID；之后的扫描会修正。任何来源都没有的隐藏描述会保持隐藏。

如果游戏更新增加了成就，或部分描述显示为其他语言，请右键点击游戏 > **刷新游戏数据**。要检查整个游戏库，请使用 **设置 > 高级 > 重新检查成就列表**：否则列表只会每 3 天重新检查一次。

## 通知不出现 {#notifications-do-not-appear}

1. 阅读游戏 **Game Health** 面板中的“通知”一行：它会说明上一条通知是如何发送的，以及原因。
2. 试试 **设置 > 通知** 中的测试按钮。
3. 检查显示模式和预设。在 **自动** 模式下，游戏内没有弹窗时通常会有意改用 Windows 通知：参阅[通知](notifications.md#how-automatic-decides)。
4. 检查 Windows 是否允许 AW Next 的通知。
5. 如果只在游戏时出现问题，请在 **设置 > 通知** 中开启 **高优先级通知** 并同意 Windows 的请求。
6. 试试用无边框窗口而不是独占全屏运行游戏。

如果游戏库会更新但通知不出现，问题在通知。如果游戏库也没有变化，请先检查游戏的来源。

## OBS 浏览器源一直是空白 {#the-obs-browser-source-stays-empty}

1. 点击 **设置 > 捕获 > OBS 浏览器源** 中的 **预览**，或打开 `http://127.0.0.1:8082/obs/?test=1`。如果每十秒出现一张示例卡片，说明 AW Next 正常，问题在 OBS 中该源的设置。
2. 什么都没有：其他程序或第二个 AW Next 占用了 8082 端口。
3. 两次成就之间显示空白页是正常的。
4. 确认 **设置 > 通知 > 集成** 中的 **本地广播 (port 8082)** 已开启。

参阅[在直播中显示成就 (OBS)](notifications.md#show-unlocks-on-stream-obs)。

## 游玩按钮无法启动游戏 {#a-game-will-not-start-from-the-play-button}

有些游戏需要管理员权限，Windows 会拒绝以常规方式启动它们 (日志中显示 `EACCES`)。此时 AW Next 只为该游戏显示 Windows 的提示 (UAC)；确认后游戏即可启动。如果仍然失败，AW Next 会提议以管理员身份重试。关闭提示只会取消启动。

## 游戏时长没有记录 {#playtime-is-not-tracked}

AW Next 跟踪游戏的可执行文件。如果启动的是启动器或名称不同的程序，请右键单击游戏，打开它的设置，选择游戏期间一直打开的可执行文件，然后重新启动游戏。

要修正错误的总时长，请使用 **成就与游戏时长 > 编辑游戏时长…** (参阅[编辑游戏时长](advanced.md#editing-a-games-playtime))。

## PlayStation 奖杯无法导入 {#playstation-trophies-do-not-import}

- *PlayStation 会话已过期*：在 **设置 > 账号** 中重新连接账号。
- *PlayStation 要求放慢速度* 或 *已被 PlayStation 暂停*：Sony 限制了请求频率。几分钟后点击 **立即刷新**；它会从中断处继续。
- *此账号还没有奖杯列表*：该账号没有可导入的奖杯。

## 更新卡住或被拒绝 {#an-update-is-stuck-or-refused}

如果下载一直在同一个文件上失败，请使用 **设置 > 高级 > 清除缓存**，然后再次检查更新。只会删除可以重新下载的文件。

### 更新被拒绝 {#update-refused}

每次更新在安装前都会用项目的签名证书检查。被拒绝几乎总是意味着文件已损坏或被修改：按上文清除缓存，或从[官方发布页面](https://github.com/Shirowwww/Achievement-Watcher-Next/releases)重新下载。

## 杀毒软件或 SmartScreen 警告 {#antivirus-or-smartscreen-warning}

发布版本使用项目自己的证书 (`CN=Shirow`) 签名，而不是公共证书机构颁发的证书，因此 Windows SmartScreen 可能会发出警告。你永远不需要安装该证书，AW Next 也只会安装带有这个签名的更新。请只从[官方发布页面](https://github.com/Shirowwww/Achievement-Watcher-Next/releases)下载。不要关闭系统防护；如果官方版本中的文件被隔离，请作为误报向杀毒软件厂商报告。

### 自己检查发布版本 {#checking-a-release-yourself}

每个已发布的安装程序都可以在 VirusTotal 上按 SHA-256 查询：

```powershell
Get-FileHash "Achievement.Watcher.Setup.3.13.3.exe" -Algorithm SHA256
```

打开 `https://www.virustotal.com/gui/file/<the hash it prints>`。当前版本是
[3.13.3 安装程序](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195)
(`337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195`)。

包含模拟器文件的版本出现少量检测结果，就是下文所述的误报。重要的是哈希值与发布的文件一致。

### 模拟器文件被标记 {#the-emulator-files-are-flagged}

这是误报。要在不运行商店的情况下记录成就，游戏需要一个替代文件：Steam 模拟器 (GBE Fork) 或 Ubisoft 加载器。杀毒软件监视的正是这种行为。

只有在以下情况下才会写入这些文件：

| 你的操作 | 写入的内容 |
|---|---|
| 从游戏菜单或设置中运行修复 | 把模拟器或加载器写入该游戏的文件夹 |
| 打开 **设置 > Ubisoft / Uplay R1/R2** | 把自带的加载器写入 AW Next 的缓存 |
| 开启 **自动修复新检测到的游戏** | 扫描时为每个需要的游戏写入同样的内容 |
| 为 Ubisoft 游戏设置成就代理 | 代理 DLL，先下载一次到 AW Next 的缓存，再放入该游戏的文件夹 |

启动 AW Next 不会写入其中任何一个。自动修复默认关闭，开始前会提醒你，并提供添加 Windows Defender 排除项的选项。

如果文件被隔离，AW Next 会提示，并提供一个在 Windows Defender 中允许该文件夹的按钮和一个恢复文件的按钮。**设置 > Ubisoft / Uplay R1/R2 > 恢复内置 DLL** 也能随时恢复加载器。

请允许杀毒软件指出的文件，或排除 `%APPDATA%\Achievement Watcher Next\cache`。如果游戏文件夹中的副本一再被删除，也请排除那个文件夹。Windows Defender 可能把 GBE Fork 的下载称为 `Trojan:Win32/Suschil!rfn`：这是同样的误报。

两者都是开源项目：Steam 模拟器来自官方的 [GSE Fork 发布](https://github.com/Detanup01/gbe_fork)，Ubisoft 加载器位于仓库的 `app/resources/uplayR1/` 和 `app/resources/uplayR2/` 中。在修复使用它们之前，AW Next 会将其与已知的指纹核对。 成就代理由 `tools/uplay-proxy/` (Mofi 的 Ubisoft_Ach_Hub) 构建，随 AW Next 的版本发布，并以同样方式校验。

### AW Next 运行时杀毒软件有反应 {#an-antivirus-reacts-while-aw-next-runs}

有些杀毒软件 (Kaspersky、Bitdefender) 会根据程序的行为来判断。如果你的杀毒软件有反应，请记下准确的检测名称，并把该文件作为误报报告。对于 Kaspersky，请使用 [opentip.kaspersky.com](https://opentip.kaspersky.com)：查找文件，然后选择 **Submit to reanalyze**。

## 窗口打不开 {#the-window-does-not-open}

- 点击托盘图标，以防应用是隐藏启动的。
- 在任务管理器中结束卡住的 AW Next 进程，然后重新启动。
- 如果环境变量中设置了 `ELECTRON_RUN_AS_NODE` (有些开发工具会设置)，请删除它：它会让 AW Next 启动时没有窗口。
- 如果窗口能显示足够长的时间，试试 **设置 > 常规 > 禁用硬件加速**。
- 查看 `renderer.log` 和 `Achievement Watcher.log`，找到第一个错误。

## 使用全新的配置文件 {#start-with-a-fresh-profile}

请先备份你想保留的内容：

1. 从托盘退出 AW Next。
2. 把 `%APPDATA%\Achievement Watcher Next` 重命名为 `Achievement Watcher Next.backup`。
3. 启动应用并重试。

如果问题消失，只把需要的内容复制回去。重命名还有退路，删除则没有。

## 报告问题 {#report-the-problem}

请先搜索[已有的 issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues)。如果没有匹配的，请新建一个，附上应用版本、Windows 版本、相关来源、操作步骤和导出的日志。

---

**另请参阅：**[常见问题](faq.md)提供简短回答 · [高级工具](advanced.md)用于维护、缓存和重置 · [Game Health](game-health.md)用于单个游戏的问题。

技术细节：[Goldberg/GBE 参考](../goldberg-gbe.md)和[架构](../architecture.md)。

<div align="center">

[← 文档](README.md) · [快速入门](getting-started.md) · [项目主页](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
