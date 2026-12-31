---
title: "快速入门"
description: "安装 Achievement Watcher Next，跟随首次运行向导，选择简易或高级界面，查找游戏并保持应用为最新版本。"
---

# 快速入门

安装 AW Next，回答首次运行向导的问题，你的游戏就会连同成就一起出现。

AW Next 可在 Windows 10、11 和 Linux (x64) 上运行。在 Linux 上，请先按照 [Linux 与 Steam Deck](linux.md) 安装 AppImage，然后回到这里：下面的内容同样适用，只是把 `%APPDATA%\Achievement Watcher Next` 换成 `~/.config/Achievement Watcher Next`。

## 安装 {#install}

在 Windows 上：

1. 从[最新版本](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest)下载 `Achievement.Watcher.Setup.<version>.exe`。如果想把数据保存在应用旁边，请改为下载 `Achievement.Watcher.Portable.<version>.zip`。
2. 运行安装程序，然后从开始菜单打开 AW Next。

在 Linux 上 (x64，测试版)：

1. 从同一版本下载 `Achievement.Watcher.<version>.AppImage`。
2. 用 `chmod +x` 使其可执行，然后运行。需要 FUSE 2：Ubuntu 24.04 上是 `libfuse2t64`。

你的数据保存在这里：

| 系统 | 文件夹 |
|---|---|
| Windows | `%APPDATA%\Achievement Watcher Next` (便携版使用应用旁边的 `data` 文件夹) |
| Linux | `~/.config/Achievement Watcher Next` |

> [!WARNING]
> 安装程序使用项目自己的证书 (`CN=Shirow`) 签名，而不是商业证书，因此 Windows SmartScreen 可能会要求你确认。请参阅[杀毒软件或 SmartScreen 警告](troubleshooting.md#antivirus-or-smartscreen-warning)。

## 首次启动 {#first-launch}

首次启动向导分六个步骤，会问几个问题。

<div align="center">
<picture><source srcset="../assets/shot/onboarding-dialog-800.webp 800w, ../assets/shot/onboarding-dialog-1280.webp 1280w, ../assets/shot/onboarding-dialog-1920.webp 1920w, ../assets/shot/onboarding-dialog.webp 2204w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-dialog.png" width="720" height="474" alt="首次启动向导：选择语言以及简易或高级界面"></picture><br>
<sub>第一步：语言以及简易或高级界面</sub>
</div>

1. **基础**：语言 (界面和游戏数据) 以及界面，简易或高级 (见下文)。
2. **个人资料**：标题栏中显示的名称、可选的头像和你的 Steam 主账号。
3. **游戏**：AW Next 在这台电脑上找到的内容。只有缺少什么时才需要添加文件夹。
4. **来源**：可选的登录。你可以跳过，稍后在 **设置 > 账号** 中连接。已安装的内容都会被读取，所以 **微调来源** 保持折叠。
5. **外观与提醒**：主题和成就的显示方式，带有 **测试通知** 按钮。
6. **完成**：一份总结，每项选择都有 **更改** 按钮。

<div align="center">
<picture><source srcset="../assets/shot/onboarding-ready-dialog-800.webp 800w, ../assets/shot/onboarding-ready-dialog-1280.webp 1280w, ../assets/shot/onboarding-ready-dialog-1920.webp 1920w, ../assets/shot/onboarding-ready-dialog.webp 2204w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-ready-dialog.png" width="720" height="474" alt="首次启动向导的最后一步，包含总结和“值得了解”卡片" loading="lazy" decoding="async"></picture><br>
<sub>最后一步：每项选择及其更改按钮，然后是几个值得了解的功能</sub>
</div>

**跳过设置** 会保留你的回答并开始第一次扫描。**设置 > 常规** 可以重新打开向导。

登录都在 **设置 > 账号** 中。每一项都是可选的，并会补充这台电脑自己看不到的内容。

<div align="center">
<picture><source srcset="../assets/shot/accounts-panel-800.webp 800w, ../assets/shot/accounts-panel-1280.webp 1280w, ../assets/shot/accounts-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/accounts-panel.png" width="720" height="528" alt="设置，账号：Steam、Epic Games、Xbox PC、RetroAchievements、PlayStation、Rockstar Games 和 EA，各占一行" loading="lazy" decoding="async"></picture><br>
<sub>所有登录集中在一页，每一项都是可选的</sub>
</div>

## 简易与高级 {#simple-and-advanced}

随时可以用 **设置** 顶部的 **界面** 切换。

<div align="center">
<picture><source srcset="../assets/shot/settings-panel-800.webp 800w, ../assets/shot/settings-panel-1280.webp 1280w, ../assets/shot/settings-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/settings-panel.png" width="720" height="528" alt="AW Next 设置" loading="lazy" decoding="async"></picture><br>
<sub>界面切换位于面板标题旁边；搜索框会查找所有选项卡</sub>
</div>

- **简易** 显示日常使用的选项卡：常规、外观、手柄、通知、通知预设、捕获、来源、账号、主机与移植版、文件夹、帮助和新功能。
- **高级** 会增加 **Steam / GBE Fork**、**Ubisoft / Uplay R1/R2** 和 **高级** 选项卡，以及其他选项卡中的更多选项。

简易模式只是隐藏控件。记录、扫描和通知照常工作，切换回来时你的设置都还在。Game Health 在简易模式下给出简短结论，在高级模式下显示具体文件和数量。已有的安装会升级为高级模式。

### 搜索、帮助和新功能 {#search-help-and-whats-new}

- **设置** 顶部的搜索框会同时查找所有选项卡。`Ctrl+F` 跳到搜索框，`Esc` 清空。
- **设置 > 帮助** 会结合你的快捷键、手柄和通知设置回答常见问题。
- 旁边的 **新功能** 显示每个版本的更新说明。

<div align="center">
<picture><source srcset="../assets/shot/whats-new-800.webp 800w, ../assets/shot/whats-new-1280.webp 1280w, ../assets/shot/whats-new-1920.webp 1920w, ../assets/shot/whats-new.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/whats-new.png" width="800" height="493" alt="设置，新功能：左侧是版本列表，右侧是所选版本的说明，带有搜索框以及“稳定版”或“含 Nightly”的切换" loading="lazy" decoding="async"></picture><br>
<sub>新功能：选择一个版本，或搜索说明</sub>
</div>

## 游戏库 {#the-library}

**设置 > 来源** 列出成就的来源；盾牌标记表示官方平台。请参阅[兼容来源](sources.md)。

### 视图和磁贴 {#views-and-tiles}

搜索框和 `+` 按钮之间的切换器提供六种视图：大卡片、竖版封面、两者各自的紧凑版本、列表，以及包含游戏时长和上次游玩的详细表格。

<div align="center">
<picture><source srcset="../assets/shot/library-views-800.webp 800w, ../assets/shot/library-views-1280.webp 1280w, ../assets/shot/library-views-1920.webp 1920w, ../assets/shot/library-views.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/library-views.png" width="800" height="493" alt="游戏库的详细视图，显示最新成就、上次游玩和游戏时长" loading="lazy" decoding="async"></picture><br>
<sub>详细视图：每个游戏的最新成就、上次游玩和游戏时长</sub>
</div>

**设置 > 外观 > 游戏库磁贴** 可以设置：

- 磁贴的大小和间距；
- 每个磁贴显示的内容 (名称、进度条、平台图标、状态点、按钮)；
- **封面上的图标**：把平台图标、状态点和拥有标记移到封面上，可始终显示，或仅在鼠标悬停的磁贴上显示；
- **“无成就”标签**：对于没有成就的游戏，在磁贴上写出这几个字或留空；
- **已完成的游戏**：给 100% 的游戏加上白金光晕。

### 筛选游戏库 {#filter-the-library}

已安装开关旁边的收藏集按钮会打开一个菜单，用来缩小游戏库的范围：一个收藏集、一个进度等级或一个平台。

当有游戏的状态圆点为橙色或红色时，菜单还会提供 **需要检查**。它只列出这些游戏，方便你逐个打开 [游戏状态](game-health.md) 进行修复。所有游戏修好后，这一项就会消失。

**已静音** 列出您已关闭通知的游戏 (右键 > **游戏设置 > 显示通知**)。它们的磁贴上有一个带斜线的铃铛。

<div align="center">
<picture><source srcset="../assets/shot/library-filter-menu-800.webp 800w, ../assets/shot/library-filter-menu.webp 1080w" sizes="(max-width: 700px) 100vw, 420px"><img src="../screenshot/library-filter-menu.png" width="420" height="519" alt="游戏库筛选菜单：所有游戏、收藏夹收藏集、新建收藏集，然后是进度筛选 (未开始、进行中、快完成、100%、基础游戏 100%) 和平台筛选" loading="lazy" decoding="async"></picture><br>
<sub>筛选菜单：收藏集、进度和平台</sub>
</div>

### 游戏页面 {#a-games-page}

单击游戏即可打开它的页面。概览显示游戏详情、你的游戏时长，以及 **开始游戏**、成就、**Game health** 和游戏设置的按钮。

<div align="center">
<picture><source srcset="../assets/shot/game-page-800.webp 800w, ../assets/shot/game-page-1280.webp 1280w, ../assets/shot/game-page-1920.webp 1920w, ../assets/shot/game-page.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/game-page.png" width="800" height="493" alt="游戏页面：开始游戏、成就 31 / 49、预告片、封面和 Game health 按钮，游戏简介、预告片和截图，以及游戏时长卡片" loading="lazy" decoding="async"></picture><br>
<sub>游戏概览：详情、媒体和你的游戏时长</sub>
</div>

成就列表可以搜索和筛选：**全部**、**已解锁**、**未解锁** 或 **进行中**。

<div align="center">
<picture><source srcset="../assets/shot/game-page-achievements-800.webp 800w, ../assets/shot/game-page-achievements-1280.webp 1280w, ../assets/shot/game-page-achievements-1920.webp 1920w, ../assets/shot/game-page-achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/game-page-achievements.png" width="800" height="493" alt="筛选为未解锁的游戏成就列表，每个成就带有图标、描述和拥有它的玩家比例" loading="lazy" decoding="async"></picture><br>
<sub>成就列表，这里只显示仍未解锁的</sub>
</div>

### 重命名、编辑、重置 {#rename-edit-reset}

- 右键单击游戏可以重命名、编辑游戏时长或加入收藏集。你设置的名称在重新扫描后也会保留。
- 要同时处理多个游戏，用 Ctrl+单击或 Shift+单击选择 (`Esc` 取消选择)，然后右键单击其中一个，选择 **重置 N 个游戏的成就…**。每个游戏都会先备份。成就保存在商店账号中的游戏 (Steam、Epic、GOG 等) 会被跳过，游戏运行时不会重置任何内容。

### 收藏集 {#collections}

收藏集是你自己的游戏分组。

1. 右键单击游戏，选择 **收藏集**。
2. 勾选一个收藏集，或新建一个。
3. 打开已安装开关旁边的收藏集按钮，每次显示一个收藏集。个人资料中的数字也会随之变化。

<div align="center">
<img src="../assets/shot/collections-flow.webp" width="800" height="493" alt="创建收藏夹收藏集，从右键菜单把游戏加入其中，然后在筛选菜单中选择它，游戏库和个人资料的总数就只计算其中的游戏" loading="lazy"><br>
<sub>创建收藏集，从右键菜单添加游戏，然后按它筛选游戏库</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/collections-panel-800.webp 800w, ../assets/shot/collections-panel-1280.webp 1280w, ../assets/shot/collections-panel-1920.webp 1920w, ../assets/shot/collections-panel.webp 2568w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/collections-panel.png" width="800" height="279" alt="按收藏夹收藏集筛选的游戏库，个人资料的数字只计算其中的游戏" loading="lazy" decoding="async"></picture><br>
<sub>查看一个收藏集：按钮使用它的图标和颜色，总数只计算其中的游戏</sub>
</div>

按钮菜单中的 **编辑收藏集…** 可以修改名称、颜色、图标或图片，或删除收藏集。其中的游戏仍留在游戏库中。

<div align="center">
<picture><source srcset="../assets/shot/collection-editor.webp 860w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/collection-editor.png" width="360" height="403" alt="收藏集编辑器，包含名称、颜色、图标和图片" loading="lazy" decoding="async"></picture><br>
<sub>收藏集编辑器</sub>
</div>

### 库统计 {#library-stats}

个人资料标题栏中完成率旁边的圆形按钮会打开 **库统计**。旁边的箭头可以把个人资料标题栏折叠成一行。

<div align="center">
<picture><source srcset="../assets/shot/stats-overview-800.webp 800w, ../assets/shot/stats-overview-1280.webp 1280w, ../assets/shot/stats-overview.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-overview.png" width="800" height="512" alt="库统计面板：总完成率、已解锁和未解锁数、每个游戏的平均值和游戏时长" loading="lazy" decoding="async"></picture><br>
<sub>概览：完成率、计数、每个游戏的平均值和游戏时长</sub>
</div>

- **奖杯** 为每个完成的游戏计一个白金，并按稀有度给其他成就分级 (参阅[奖杯模式](notifications.md#trophy-mode))。
- **白金游戏** 列出你完成的游戏和时间。
- **最稀有的成就** 列出你拥有的最难成就。
- **已获得的 PlayStation 奖杯** 统计你的 PlayStation 游戏以及关联到 PlayStation 列表的游戏的白金、金、银、铜奖杯。
- 顶部的 **平台** 列表（库中有多个平台时显示）可把所有数字限定在一个平台。

<div align="center">
<picture><source srcset="../assets/shot/stats-trophies-800.webp 800w, ../assets/shot/stats-trophies-1280.webp 1280w, ../assets/shot/stats-trophies.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-trophies.png" width="800" height="512" alt="按等级统计的奖杯数、白金游戏和最稀有的成就" loading="lazy" decoding="async"></picture><br>
<sub>奖杯、白金游戏和你最稀有的解锁</sub>
</div>

底部的 **按平台** 为每个平台给出一行。

<div align="center">
<picture><source srcset="../assets/shot/stats-platforms-800.webp 800w, ../assets/shot/stats-platforms-1280.webp 1280w, ../assets/shot/stats-platforms.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-platforms.png" width="800" height="512" alt="“按平台”表格：每个平台的游戏数、100% 游戏数、已解锁成就和总完成率" loading="lazy" decoding="async"></picture><br>
<sub>每个平台的游戏数、100% 游戏数和完成率</sub>
</div>

## 主题 {#themes}

**设置 > 外观** 为整个应用和游戏内叠加层配色。

1. 从十三个主题中选一个。
2. 在下方的编辑器中修改任意颜色。窗口的每个部分都可以使用颜色、渐变，较大的区域还可以使用图片。修改会立即显示。
3. 按 **保存主题**。保留名称会替换该主题，输入新名称则另存一个。**全部重置** 撤销你的修改。

分享主题：

- **导出主题…** 把主题保存为一个 `.awtheme` 文件。内置主题请先用自己的名称保存。
- **导入主题…** 会在安装前显示预览。**删除主题** 将其移除。
- 主题文件只包含颜色和图片，因此无法运行任何东西。

其他人的主题在[主题画廊](../gallery/themes/)中（**主题图库** 可以打开它），**发布到图库…** 可以提交你的主题；规则见[社区画廊](community-galleries.md)。

## 查找游戏和存档 {#find-games-and-saves}

AW Next 会自动找到大多数游戏。如果缺少某个游戏，请打开 **设置 > 文件夹**：

- **智能查找** 会在每个磁盘上查找游戏库 (“Games”“Jeux”“Repacks”“Emulators”及其他语言中的相同词语)、启动器记录的文件夹 (`D:\Epic Games`、`D:\XboxGames` 等) 以及你的“下载”文件夹，在“下载”中只保留真正包含游戏的文件夹。它会显示找到的内容，未经你同意不会添加任何东西。
- **添加库文件夹** 用于包含已安装游戏的文件夹，**添加文件夹** 用于包含存档的文件夹。
- **生成配置** 会进行更完整的扫描。

如果文件夹被拒绝，请选择直接包含存档文件夹、AppID 文件夹、`steam_settings` 或模拟器设置的那个文件夹。[故障排除](troubleshooting.md#a-game-is-missing)列出了首先要检查的项目。

如果游戏被匹配到了错误的 Steam 游戏，右键单击它并选择 **手动设置 AppID…** (参阅[手动设置游戏的 AppID](advanced.md#set-a-games-appid-by-hand))。

不需要 Steam Web API 密钥：成就列表来自公开来源并保存在你的电脑上，因此之后游戏库可以离线使用 ([原理](sources.md#steam-metadata-without-an-api-key))。

## 通知与 Game Health {#notifications-and-game-health}

**设置 > 通知** 选择成就的显示方式：

- **自动** (默认)：尽量在游戏内显示，否则使用 Windows 通知；
- **游戏内叠加层**；
- **Windows 通知**；
- **两者**。

如果 Windows 的“请勿打扰”在游戏时隐藏了通知，请开启 **高优先级通知**。请参阅[通知](notifications.md)。

某个游戏出问题时，它磁贴上的 **工具** 按钮会打开 **Game Health**。它会说明 AW Next 是否能看到该游戏及其成就，并提供适用的修复 (参阅 [Game Health](game-health.md))。

要从头重玩一个游戏，请使用会先备份一切的[重置成就](advanced.md#reset-a-games-achievements)。

## 托盘与开机启动 {#tray-and-startup}

关闭窗口后，AW Next 会留在系统托盘中，继续记录成就和游戏时长。

- **设置 > 常规** 决定它是否随 Windows 启动。
- 要退出，请使用托盘菜单。

## 更新与现有数据 {#updates-and-existing-data}

AW Next 会在 GitHub 上检查新版本，但从不在游戏时检查。

1. 新版本会通过一条通知和标题栏上的按钮提示。
2. 点击任意一个可以查看更新内容。
3. 选择 **立即更新**、**稍后** 或 **跳过此版本**。你做出选择前不会下载任何东西。

如果有游戏正在运行，安装会等它关闭。**设置 > 检查更新** 会立即检查。Linux 请参阅 [Linux 更新](linux.md#updates)。

### Nightly 版本 {#nightly-builds}

Nightly 版本 (`X.Y.Z-nightly.N`) 会比下一个正式版更早带来修复和新功能，但测试较少。它们在 [GitHub 发布页面](https://github.com/Shirowwww/Achievement-Watcher-Next/releases)上，标记为 **Pre-release**，也会发布在 [Discord 服务器](https://discord.gg/DjTMrDsXTh)的 #nightly 频道。

**设置 > 常规 > 更新通道** 可在 **稳定版** 和 **Nightly** 之间切换。切回 **稳定版** 会立即提供最新正式版，你的数据保持不变。

### 从旧版本升级 {#coming-from-an-older-version}

更新会保留 `%APPDATA%\Achievement Watcher Next` 中的所有内容。首次启动时，AW Next 还会导入旧的安装，但不会修改它：

| 你之前使用 | 导入自 |
|---|---|
| Achievement Watcher 3.x | `%APPDATA%\Achievement Watcher 3.0` |
| Achievement Watcher 1.6.8 | `%APPDATA%\Achievement Watcher` |

设置、预设、主题、封面、游戏时长和备份都会转移过来，截图会移到 `Pictures\Achievement Watcher Next`，除非你选择了其他文件夹。

### 卸载和缓存 {#uninstall-and-caches}

- 卸载时，有一个选项 (默认关闭) 会同时删除你的设置和数据 (静默卸载时使用 `--delete-app-data`)。
- 如果更新一直在同一个文件上失败，**设置 > 高级 > 清除缓存** 只会删除可以重新下载的文件 (更新文件、Steam 和 Ubisoft 的成就列表和图标、模拟器修复工具)。你的设置、存档和备份都会保留。

---

*直接跳转：[通知](notifications.md) · [Game Health](game-health.md) · [Goldberg / GBE 设置](emulator-setup.md) · [故障排除](troubleshooting.md)*

<div align="center">

[← 文档](README.md) · [项目主页](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
