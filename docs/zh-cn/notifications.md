---
title: "成就通知与弹窗"
description: "叠加层弹窗还是 Windows 通知：推送方式、自动、声音、位置、奖杯模式、OBS、截图纪念和视频剪辑。"
---

# 成就通知与弹窗

AW Next 用 Windows 通知（toast）、游戏上方的弹窗（叠加层）或两者同时来通知解锁。默认的 **自动** 会为每个游戏选择合适的方式，所以大多数人什么都不用改。

下面的内容都在 **设置 > 通知** 中，截图、视频剪辑和 OBS 源除外，它们在 **设置 > 捕获** 中。

在 Linux 上，通知由桌面（GNOME 或 KDE）显示，叠加层的用法相同。那里的勿扰模式和高优先级通知参见[支持的桌面](linux.md#supported-desktops)。

<div align="center">
<picture><source srcset="../assets/shot/notifications-panel-800.webp 800w, ../assets/shot/notifications-panel-1280.webp 1280w, ../assets/shot/notifications-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notifications-panel.png" width="720" height="528" alt="设置 - 通知"></picture><br>
<sub>一种推送方式，一个预设 - 其余交给自动</sub>
</div>

## 选择推送方式 {#choose-a-delivery-mode}

| 方式 | 效果 |
|---|---|
| **自动**（默认） | 能显示时在游戏上方弹窗，不能时发送 Windows 通知。 |
| **游戏内叠加层** | 始终弹窗，即使在独占全屏下也是，但那时可能看不见。如果完全无法显示，就改发 Windows 通知。 |
| **Windows 通知** | 始终使用 Windows 通知。 |
| **两者** | 两种同时出现。 |

游戏库窗口可以一直关着：通知由后台跟踪发送。

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-800.webp 800w, ../assets/shot/notification-popup.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup.png" width="440" height="126" alt="一个解锁弹窗" loading="lazy" decoding="async"></picture><br>
<sub>由所选预设配合游戏自己的图片绘制的叠加层弹窗</sub>
</div>

> [!TIP]
> 改变方式后请用测试按钮试一下。测试成功说明显示没问题；真实解锁还需要游戏被正确跟踪。

### 自动模式如何决定 {#how-automatic-decides}

| 情况 | 结果 |
|---|---|
| 屏幕没有被遮挡，或游戏是窗口化或无边框 | 在游戏上方弹窗。 |
| 游戏处于普通 **全屏**（大多数游戏） | 显示在游戏上方、不抢焦点的 Windows 通知。 |
| 游戏使用 **独占全屏**（老游戏、很多 OpenGL 游戏） | Windows 不会在上面绘制任何东西。通知会留在通知中心；声音和手柄震动照常。把游戏改为无边框即可看到。 |
| 无法绘制弹窗，或弹窗失败 | 发送 Windows 通知。失败后十分钟内使用 Windows 通知，之后再尝试弹窗。 |

同一次解锁绝不会通知两次。AW Next 不会向游戏注入任何东西。

游戏的 [游戏状态](game-health.md) 面板中有一行通知，说明上一条通知是怎样送达的、原因是什么（例如 *正常工作 - Windows 备用方式已启用*），以及是否被 Windows 拦下。

### 本地广播 {#local-broadcast}

**本地广播 (port 8082)**（高级模式）会把每条通知转给这台电脑上的其他程序，例如直播叠加层。

- 它默认开启，只能从这台电脑访问，本身不显示任何内容。
- 不用的话就关掉。
- 同一地址还提供 [OBS 浏览器源](#show-unlocks-on-stream-obs)。

### Linux 上的通知方式 {#delivery-on-linux}

在 Linux 上，**Linux 上的通知方式** 决定每类通知如何送达：解锁、稀有解锁、100% 完成、各模拟器、进度和游戏时间。

| 选项 | 效果 |
|---|---|
| **自动**（默认） | 跟随上面的模式；安装了 Decky 插件时，在游戏模式中使用 Steam 通知。 |
| **动画弹窗** | AW Next 自己的弹窗。 |
| **Steam 通知（Decky）** | 通过 [Decky 插件](#the-decky-plugin) 显示的 Steam 自带通知。 |
| **系统通知** | 桌面的通知。 |

## Windows 高优先级通知 {#priority-windows-notifications}

全屏游戏和 Windows 的自动规则可能会开启 **勿扰模式**，隐藏普通通知。**高优先级通知** 让解锁通知通过。

1. 开启 **高优先级通知**。
2. Windows 会询问一次是否允许 AW Next 发送这类通知。请同意。

之后可以在 Windows 的通知设置中更改。它默认关闭，只用于解锁和 100% 完成（不包括进度和游戏时长），并且需要 Windows 11。在 Windows 10 上不起作用。参见 [Microsoft 关于应用通知的文档](https://learn.microsoft.com/en-us/windows/apps/develop/notifications/app-notifications/app-notifications-content)。

## Steam 启动的游戏 {#games-steam-runs}

Steam 会为它启动的游戏显示自己的弹窗，因此 AW Next 默认对这些游戏保持安静。

- 开启 **Steam 客户端游戏** 后，也会收到 AW Next 的通知，带声音、稀有度和截图。通过 SteamTools、LuaTools 或 GreenLuma 添加的游戏同样适用。
- 如果只想保留 AW Next 的通知，请关闭 **Steam > 设置 > 通知 > 我解锁了一个成就**。

## 外观与声音 {#look-and-sound}

### 弹窗的外观 {#the-popups-look}

弹窗的外观就是 **预设**：应用自带十个，你也可以制作并分享自己的。参见[通知预设](presets.md)。**不透明度**（30% 到 100%）决定弹窗的透明程度。

### 声音 {#sounds}

- **声音** 支持 `.wav`、`.mp3`、`.ogg`、`.flac`、`.m4a` 或 `.aac` 文件。**随机** 每次播放你的另一个文件。
- **稀有成就声音**、**100%完成声音** 和 **进度声音**（高级模式）给这些弹窗单独的声音，选 **无** 则静音。
- **铜级声音**、**银级声音** 和 **金级声音**（高级模式）跟随弹窗显示的等级，两种稀有度显示方式和真实的主机奖杯都适用。保持 **与解锁相同** 时，若适用稀有声音则沿用它，否则使用平常的声音。每个等级也有单独的音量。
- 在游戏自己的面板中为它选的声音仍然优先，但设为静音的游戏保持静音。
- 分享来的预设可以自带声音，会替换这里选的声音。参见[分享预设](presets.md#share-a-preset)。
- 弹窗音量范围为 0% 到 200%。**稀有音量**、**白金音量** 和 **进度音量**（高级模式）为这些弹窗单独设置音量；保持默认时跟随主音量。Windows 通知按系统音量播放。
- 显示时长跟随预设，或使用你设定的固定时间。游戏时长通知没有声音。

### 模拟器与 recomp {#emulators-and-recomp}

**模拟器与 recomp** 为每台主机设置自己的预设、声音和音量：

- **Xbox 360: Xenia, recomp, profiles**
- **PlayStation 3: RPCS3, recomp**
- **PlayStation 4: shadPS4, recomp**
- **PlayStation 5: Kyty**

重新编译的 PC 移植版跟随其主机的选择。**与主预设相同** 保留主设置。

## 位置与大小 {#position-and-scale}

选择一个角、一条边或居中。位置按整个屏幕计算，所以放在底部的弹窗贴着屏幕边缘，而不是任务栏上方。

- **重新定位弹窗** 可以把它拖到任意位置。这个自定义位置会原样保存，如果它所在的显示器不在了会被拉回屏幕内。
- **大小** 缩放整个弹窗。
- **通知预设** 标签页中的 **按预设设置位置** 可为某个预设单独设置位置和与边缘的距离，让模拟器的预设显示在另一个角落。**与主预设相同** 沿用上面的设置，而在游戏自己的面板中选择的位置仍然优先。
- 有多个屏幕时，弹窗显示在你正在玩的游戏所在的屏幕上。Windows 通知始终显示在主屏幕上。

### 进度弹窗 {#progress-popups}

进度弹窗用来通知计数器在前进（击败 50 个敌人、行驶 100 公里）。

- **进度位置** 和 **进度大小**（高级模式）为它们设置单独的位置和大小。
- **进度里程碑**（高级模式）只在计数器越过目标的又一个 10%、25% 或 50% 时显示。解锁本身总会显示。

叠加层列表有自己的键盘快捷键（参见[叠加层指南](overlay.md#keyboard-shortcuts-overlay-open)），也能用手柄操作（参见[手柄指南](controller.md)）。

### 游戏时间弹窗 {#playtime-popups}

开启 **游戏时长通知** 后，游戏启动时会弹窗提示，游戏关闭时会显示本次游玩时长。

- **游戏启动预设** 和 **会话结束预设** 分别选择绘制各自弹窗的预设，两者可以不同。**与解锁相同** 沿用解锁的预设和位置。选择其他预设则用于所有游戏，包括设有自己预设的游戏，若 **按预设设置位置** 为它设置了位置，则显示在该位置。
- **游戏启动** 和 **会话结束** 可填写自己的标题和文本：`{game}` 为游戏名称，`{duration}` 为游玩时长。留空则保留默认文本。弹窗和系统通知显示相同的文字。
- **成就进度条**（默认关闭）在两个弹窗和系统通知中添加进度条，显示目前已解锁的成就数，例如 12/50。游戏在库中必须有成就列表。
- 在 **通知预设** 中，预览上方的 **游戏时间开始** 和 **游戏时间结束** 可查看预设如何绘制它们。

## 单游戏行为 {#per-game-behavior}

打开游戏的工具面板并选择 **通知**，可为该游戏设置自己的预设、位置、声音或大小。

- 没改动的项跟随全局设置。
- 那里的测试按钮会用该游戏和它的图片预览，不会影响你的进度。
- 右键点击游戏并选择 **静音进度通知**，可让它的进度弹窗静音，同时保留解锁通知。
- 如果游戏自己会弹出成就提示，右键点击它并取消勾选 **游戏设置 > 显示通知**。AW Next 仍会追踪它，但不再为它显示任何弹窗或系统通知，游戏时长通知也不显示。截图、剪辑和 OBS 浏览器源仍会跟随它的解锁。

### 稀有成就 {#rare-achievements}

稀有成就会显示解锁率和预设的稀有样式：

| 等级 | 解锁率 |
|---|---|
| **金** | 5% 及以下 |
| **银** | 10% 以内 |
| **铜** | 15% 以内 |

把 **设置 > 常规 > 稀有度阈值** 设为 自定义（高级模式）即可修改这些界限。

### 奖杯模式 {#trophy-mode}

把 **设置 > 常规 > 稀有度徽章** 设为 **全部，PlayStation 风格**，即可像 PlayStation 奖杯那样按解锁率为每个成就评级：

| 等级 | 解锁率 |
|---|---|
| **金** | 低于 20% |
| **银** | 低于 50% |
| **铜** | 其余，或解锁率未知时 |

**稀有度阈值** 可调整这些界限。等级会显示在游戏页面、叠加层、个人资料和通知中。

<div align="center">
<picture><source srcset="../assets/shot/trophy-profile-800.webp 800w, ../assets/shot/trophy-profile-1280.webp 1280w, ../assets/shot/trophy-profile.webp 1410w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/trophy-profile.png" width="440" height="95" alt="显示白金、金、银、铜和普通奖杯数量的个人资料标题栏" loading="lazy" decoding="async"></picture><br>
<sub>个人资料按等级统计每次解锁，完成的游戏计入白金</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/trophy-game-panel-800.webp 800w, ../assets/shot/trophy-game-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/trophy-game-panel.png" width="560" height="671" alt="每个成就都标有金、银或铜等级的游戏页面" loading="lazy" decoding="async"></picture><br>
<sub>在游戏页面上，每个成就都显示等级和拥有它的玩家比例</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-trophy-800.webp 800w, ../assets/shot/notification-popup-trophy.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup-trophy.png" width="440" height="126" alt="金色样式的解锁弹窗" loading="lazy" decoding="async"></picture><br>
<sub>AW Next 预设中的金色解锁</sub>
</div>

### 白金 {#platinum}

- 游戏完成时，任何来源都可以显示白金弹窗。游戏自带的“获得全部成就”成就算作它的白金。“收集全部奖杯”类成就如果是你最后解锁的那个，也算作白金：白金弹窗只显示一次，并使用它的名称和图标。
- 在 **设置 > 账号** 中连接 PlayStation 账号后，同样登陆 PlayStation 的游戏会使用真实的奖杯列表：每个成就采用对应奖杯的等级，真实的白金会带名称和图标显示。PlayStation 模拟器保留自己的奖杯。
- 默认情况下，和 PlayStation 一样，完成基础游戏（不含 DLC）时获得白金。**设置 > 通知 > 白金要求** 可在 **基础游戏** 和 **全部（含 DLC）** 之间切换。选择 **全部（含 DLC）** 时，如果游戏自带的白金成就先于列表中的其他成就获得，它会显示为普通成就。全部解锁后才会获得白金。
- **设置 > 通知 > PlayStation 奖杯图片**（默认关闭）：如果对应的 PlayStation 奖杯图片没有背景，解锁时就显示它。许多奖杯图片本身也是方形的：这些奖杯以及没有 PlayStation 列表的游戏仍使用原来的图片。
- 在有 DLC 的游戏中，游戏页面上的 **仅白金** 会隐藏白金不需要的内容。
- 同一页面上的 **单人白金** 会让白金不计入游戏的多人和在线成就。右键点击某个成就即可排除或重新计入。

Steam 从游戏中移除的成就不再计数：它们以灰色留在列表底部，标为 *已从 Steam 移除*。AW Next 会在 3 天内发现，或用 **设置 > 高级 > 重新检查成就列表** 立即更新。

## 在直播中显示解锁（OBS） {#show-unlocks-on-stream-obs}

弹窗只存在几秒钟，所以作为窗口捕获是不行的。请改用 **浏览器** 源。

1. 在 **设置 > 捕获 > OBS 浏览器源**（高级模式）中，**预览** 会在浏览器中打开页面，每十秒显示一次示例解锁，**复制链接** 会复制其地址。
2. 在 OBS 中：**+ > 浏览器**，把地址粘贴到 **URL**。
3. **宽度** 和 **高度** 可以随意设置。卡片会填满整个框。

该源显示与弹窗相同的预设、图片和稀有度，无论推送方式如何，测试按钮的通知也会出现在这里。

> [!TIP]
> **源越大，卡片越清晰。** 把源设为预设大小的约两倍，再在场景中缩小一半。`http://127.0.0.1:8082/obs/_config` 会给出两个尺寸。

### 选项 {#options}

附加到地址后面，`?first=x&then=y`：

| 选项 | 作用 |
|---|---|
| `?test=1` | 每十秒显示一次示例解锁，用来摆放源。之后请去掉。 |
| `?scale=2` | 固定缩放，而不是填满源。`?scale=app` 使用设置中的大小。 |
| `?duration=8000` | 每张卡片在屏幕上停留这么多毫秒。 |
| `?sound=1` | 在源中播放通知声音，不捕获桌面音频也能传到直播里。请在源上勾选 **通过 OBS 控制音频**。 |
| `/obs/preset/Xbox/` | 直播中使用该预设，不管桌面用的是哪个。你自己的预设也可以。 |

### 说明 {#notes}

- 两次解锁之间页面是空白的，在解锁到来前不消耗任何资源。
- 只有这台电脑能访问它。
- 只有最先启动的 AW Next 提供该地址。如果第二个 AW Next 或其他程序占用了 8082 端口，源会是空的：关掉那个程序，几秒内就会重新连接。
- 如果真实解锁时源仍是空白，先检查测试按钮是否正常，再检查 **本地广播 (port 8082)** 那一行是否开启。

## Steam 游戏库页面上的成就 {#achievements-on-steams-library-pages}

Steam 不会为非 Steam 快捷方式显示成就。两个附加组件可以弥补这一点：

- Millennium 插件（在仓库的 `millennium/` 文件夹中）会把成就加到快捷方式的页面上：Steam 自己的成就区、计数器、完整列表以及 Big Picture 的“你的内容”标签页。快捷方式启动的 exe 与 AW Next 中该游戏的 **可执行文件** 相同时，匹配效果最好。
- `playnite/` 中的 Playnite 扩展为 Playnite 游戏库做同样的事，并且在 AW Next 关闭时也能根据上次扫描的列表工作。

安装方法见各自的 README。在 Windows 上，安装后 AW Next 会让两者保持最新。

### 编写你自己的插件 {#write-your-own-plugin}

连接到 `ws://127.0.0.1:8082` 并查询一款游戏：

```json
{ "cmd": "bridge-game", "id": "r1", "exe": "D:\\Games\\Pinyon Shift\\pinyon_shift.exe", "launchOptions": "", "steamAppId": 0, "name": "Forza Horizon" }
```

除 `cmd` 外的字段都是可选的。AW Next 依次尝试 exe、启动选项中的游戏文件夹或 ROM、Steam AppID、游戏文件夹中的启动器、exe 名称，最后是完整标题；某一步匹配到多款游戏时会回答“未找到”。回复如下：

```json
{ "cmd": "bridge-game", "id": "r1", "bridge": 1, "found": true,
  "game": { "id": "x360-4D5309C9", "name": "Forza Horizon", "total": 50, "unlocked": 12,
    "achievements": [{ "id": "1", "name": "...", "description": "...", "icon": "https://...", "iconLocked": "https://...",
      "hidden": false, "rarity": 12.5, "unlocked": true, "unlockedAt": 1790000000 }] } }
```

- `unlockedAt` 以 Unix 秒为单位。`rarity` 和 `progress`（`{ "current": 6, "max": 50 }`）只在已知时出现。保存在这台电脑上的图标以 `http://127.0.0.1:8082/bridge/icon/...` 地址的形式提供。
- 当推送中的解锁在 `appID` 中带有游戏的 `id` 时，再查询一次即可刷新。
- 只有 Steam 自己的页面（`https://steamloopback.host`）和本地程序可以连接；网站会被拒绝。设置了 websocket 密码时必须提供密码。
- 不要以 `?client=decky` 连接：这个名字留给 0.1.0 及更早的 Decky 插件，它告诉 AW Next 通知由 Steam 显示。

## Decky 插件 {#the-decky-plugin}

在 Linux 上，Decky 插件会在游戏模式中把 AW Next 的通知显示为 Steam 通知，并以 AW Next 的语言添加一个列出你成就的快速访问面板。它通过本地桥接与 AW Next 通信，从不经过网络。

- AW Next 在你的运行时文件夹（`$XDG_RUNTIME_DIR`）中的套接字旁写入 `aw-next-decky/bridge.json`。两者只有你的用户可读，文件中保存着 AW Next 每次运行时新建的令牌。
- 插件会回报每条通知的状态：已交给 Steam、已显示、已点击或失败。
- 如果 2.5 秒内通知没有交给 Steam，或插件报告失败，AW Next 会改为显示自己的弹窗。同一条通知绝不会出现两次。
- 读取本地广播的 0.1.0 及更早版本插件暂时仍可使用。请更新插件。

插件的 [README](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/decky/README.md) 说明了如何构建和安装。

## 截图纪念 {#screenshot-souvenirs}

**解锁时截图** (**设置 > 捕获**) 会在成就弹出后立即保存一张屏幕图片（包含弹窗）。

- 文件为 `<folder>\<game>\<achievement> - <date>.png`。
- 文件夹默认为 `Pictures\Achievement Watcher Next`，也可以另选；**打开文件夹** 会打开它。
- 多显示器时截取游戏所在的显示器。
- 截图会在弹窗文字绘制完成并停止移动后拍摄。15 秒内什么都没画出的弹窗不会截图，但它的剪辑仍会保存。

**HDR 截图**（高级模式，Windows）设为 **自动**：当游戏所在屏幕开启了 Windows HDR 时，会转换颜色，避免图片发白。转换失败时会改拍普通截图，所以不会丢失任何内容。

**设置 > 捕获** 的截图和视频片段部分都有 **适用的成就**，用来选择要捕获的稀有度，例如铜级只截图，银级和金级录制片段。稀有度与通知中显示的一致；在您选择之前，所有解锁都会被捕获。

下方的 **大小提醒** 默认关闭。选择一个大小后，当截图和片段的总大小超过它时，AW Next 会提醒您一次。页面还会显示它们当前占用的空间。AW Next 不会替您删除任何文件。

## 视频剪辑 {#video-clips}

**解锁时录制视频剪辑** (**设置 > 捕获**) 用法类似主机的奖杯视频。在你开启前一直关闭。

1. 被跟踪的游戏运行时，最近几秒会保存在内存中。
2. 成就弹出时，前后那段会保存为 `<folder>\<game>\<achievement> - <date>.mp4`，默认位于 `Videos\Achievement Watcher Next`，也可另选文件夹。
3. 时间相近的解锁共用一个剪辑，除非把 **相近的解锁** 设为 **每个成就一个**。

<div align="center">
<picture><source srcset="../assets/shot/video-clip-panel-800.webp 800w, ../assets/shot/video-clip-panel-1280.webp 1280w, ../assets/shot/video-clip-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/video-clip-panel.png" width="720" height="528" alt="设置，捕获：带开关的视频剪辑部分" loading="lazy" decoding="async"></picture><br>
<sub>视频剪辑部分位于捕获标签页中，在你开启前一直关闭</sub>
</div>

### 剪辑设置 {#clip-settings}

大部分行只在高级模式下显示。下方显示的大小是一个剪辑可能占用的最大空间。

| 设置 | 选项 | 默认 |
|---|---|---|
| 剪辑时长 | 10 到 60 秒 | 20 秒 |
| 解锁前 | 从 0 秒到整个剪辑。在大型游戏中通知来得晚时调高 | 剪辑的一半 |
| 格式 | H.264、HEVC 或 AV1，保存为 MP4 | H.264 |
| 分辨率 | 屏幕、2160p、1440p、1080p 或 720p，绝不超过屏幕 | 1080p |
| 帧率 | 30 FPS、60 FPS 或不限（你屏幕的刷新率） | 30 FPS |
| 画质 | 低、中或高 | 中 |
| 声音 | 仅游戏，或整台电脑 | 仅游戏 |
| 录制范围 | 游戏窗口，或整个屏幕 | 游戏窗口 |
| 相近的解锁 | 全部合成一个剪辑，或每个成就一个 | 一个剪辑 |
| 录制方式（Windows） | AW Next、NVIDIA Instant Replay 或 AMD Instant Replay | AW Next |
| 删除驱动的重放文件 | 已启用 或 已禁用 | 已禁用 |
| 衔接相近的保存 | 已启用 或 已禁用 | 已禁用 |

### 须知 {#good-to-know}

- **开销。** 没有游戏运行时什么都不运行。录制使用显卡的视频编码器，CPU 占用远低于 1%，内存约 70 到 110 MB。解锁前不会写入任何内容。
- **格式。** H.264 到处都能播放，包括 Discord 和手机。HEVC 和 AV1 文件更小；AV1 需要 GeForce RTX 40、Radeon RX 7000、Intel Arc 或更新的显卡。不支持所选格式时以 H.264 录制。没有 H.264 编码器的显卡改用处理器录制，最高 1080p、30 FPS。
- **游戏窗口** 只录游戏本身，不含其他窗口和 AW Next 的弹窗。在 Windows 10 上会把屏幕裁剪到游戏窗口，所以游戏上方的窗口会被录进去。**整个屏幕** 录制游戏所在的显示器，包括弹窗。独占全屏的很老的游戏可能录出黑画面。
- **仅游戏** 不录语音聊天和音乐。做不到时会录整台电脑的声音。
- 开启 Windows HDR 时，剪辑会得到与截图相同的颜色校正。
- 录制程序无响应时，AW Next 会重启它，同一游戏失败五次后放弃。
- 选择 **NVIDIA 或 AMD Instant Replay** 时，由显卡驱动负责录制。每次解锁后它会保存重放，AW Next 不重新编码，直接从该文件中剪出解锁片段；对于 AMD，AW Next 会按下你设置的保存 Instant Replay 快捷键。请先在 NVIDIA App 或 AMD Software 中开启 Instant Replay 和桌面捕获。**删除驱动的重放文件** 只删除为该剪辑保存的文件，并且只在它未被改动时删除。**衔接相近的保存** 会把每段重放保留最多 145 秒（最多 32 个文件或 16 GB），让靠近上一次解锁的解锁可以跨两次保存剪出。

## 再次查看纪念 {#seeing-a-souvenir-again}

- 右键点击已解锁的成就，选择 **查看截图** 或 **查看视频** 即可在查看器中打开，用 **在文件夹中显示** 找到文件。
- 在游戏内叠加层中，**已解锁** 下方的小按钮会打开同一个查看器。用手柄时左右切换，A 播放剪辑，B 关闭。
- 重命名游戏或更改应用语言不会丢失关联。

## 测试或解锁没有出现时 {#if-a-test-or-unlock-does-not-appear}

1. 确认通知已开启，并查看该游戏 **[游戏状态](game-health.md)** 面板中的通知一行。
2. 确认后台跟踪正在运行。
3. 对于弹窗，选择一个有效的预设，并在非独占全屏的游戏中再试一次，或使用 **自动**。
4. 如果全屏游戏或勿扰模式隐藏了 Windows 通知，请开启 **高优先级通知** 并同意 Windows 的请求。
5. 在 Windows 的通知设置中检查 AW Next。
6. 打开 **设置 > 高级 > 诊断** 查看日志。

如果仍未解决，请参见[故障排除](troubleshooting.md#notifications-do-not-appear)。

<div align="center">

[← 文档](README.md) · [项目主页](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
