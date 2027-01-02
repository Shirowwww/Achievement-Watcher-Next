---
title: "通知预设"
description: "解锁弹窗的外观：十个内置预设、通知预设标签页，以及分享你自己的 .awpreset 文件。"
---

# 通知预设

**预设** 决定游戏上方弹窗的外观：布局、颜色、动效，以及稀有解锁和 100% 完成的显示方式。在 **设置 > 通知 > 预设** 中选择一个 (旁边的网格按钮会以图片显示全部预设)，在 **设置 > 通知预设** 中制作自己的，或导入别人分享的预设。

> [!NOTE]
> 预设只影响弹窗。**通知类型** 设为 *Windows 通知* 时，预设不会被使用，通知预设标签页也会隐藏。

## 内置预设 {#the-bundled-presets}

| 预设 | 外观 |
| --- | --- |
| **AW Next** | 默认预设：应用的配色、左侧强调条、圆形图标，成就上方显示游戏名。 |
| **Steam Modern** | 深蓝色卡片，文字后面有 Steam 标志，从底部滑入。 |
| **Steam Original** | 复刻当前 Steam 客户端绘制的弹窗。 |
| **Epic Games** | 扁平中性，左边缘有一条线。 |
| **PlayStation** | 主机那种由灰到黑的长面板，右侧有跳动的 PlayStation 标志。 |
| **Xbox** | 深色胶囊形，绿色圆环绕图标旋转。 |
| **Cover** | 以游戏图片为背景，文字是整套中最大的。 |
| **Glass** | 半透明而低调，直到稀有或 100% 解锁才有颜色。 |
| **Arcade** | 黑底绿字，像旧式终端。稀有解锁变为琥珀色。 |
| **Slim** | 高度只有其他预设的一半，纯黑背景，适合 OLED 屏幕。 |

所有预设宽度相同，切换时弹窗不会左右移动。

### 每个预设都要绘制的四种状态 {#the-four-states-every-preset-draws}

| 状态 | 外观 |
| --- | --- |
| **正常** | 预设自己的颜色。 |
| **稀有** | 5% 及以下为金，10% 以内为银，15% 以内为铜 (阈值在 **设置 > 常规 > 稀有度阈值**)，卡片上显示解锁率。 |
| **100% 完成** | 更亮的外观，带双层边框。 |
| **进度** | 带 `当前/最大 - %` 标签的进度条。 |

每台主机都可以在 **设置 > 通知 > 模拟器与 recomp** 中设置自己的预设和声音。预设会播放通知标签页中选择的声音，除非它自带声音 (参见[分享预设](#share-a-preset))。通知标签页中的 **不透明度** 决定弹窗的透明程度。

> [!NOTE]
> 旧的预设名称仍然有效：`Shirow`、`Default`、`Midnight` 和 `xqjan` 变为 **AW Next**，`Steam` 变为 **Steam Modern**，`PS4` 和 `PS5 enhanced` 变为 **PlayStation**，`Xbox 360` 和 `Xbox One` 变为 **Xbox**，`Game Cover` 和 `Sunset` 变为 **Cover**，`Clean`、`Modern` 和 `Smooth Pop` 变为 **Glass**，`Neon Future` 和 `LAZ0RBOX` 变为 **Arcade**，社区的 `ArmsofGod`、`Epic Preset` 和 `mudoss` 变为 **Pantheon**、**Onyx** 和 **Outline**。`Hexagon`、`Indiana` 和 `TigerDX Award` 回退为 **AW Next**。你自己的同名预设优先。

## 自己设计 {#design-your-own}

设计器就是 **设置 > 通知预设** 标签页。一切都用普通控件设置，不需要编辑代码或文件。

1. 选一个起点，或按 **随机生成**。
2. 一边看实时预览，一边调整控件。
3. 按 **创建预设**。在此之前不会保存任何内容。

<div align="center">
<picture><source srcset="../assets/shot/notification-preset-panel-800.webp 800w, ../assets/shot/notification-preset-panel-1280.webp 1280w, ../assets/shot/notification-preset-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notification-preset-panel.png" width="720" height="529" alt="通知预设"></picture><br>
<sub>从完整的设计开始，在真实弹窗的实时预览下调整它，滚动控件时预览一直留在屏幕上</sub>
</div>

### 起点 {#starting-points}

第一行有十四个完整设计 (*Classic*、*Aurora*、*Neon*、*Cover*、*Minimal*、*Console*、*Terminal*、*Slate*、*Paper*、*Ember*、*Frost*、*Poster*、*Pixel* 和 *Ribbon*)。选中一个会一次设好所有控件，可以直接用也可以修改。**随机生成** 会创建一个随机设计。**复制** 用新名字保留当前设计，这样 **创建预设** 会新增一个预设，而不是替换原来的。

### 预览 {#the-preview}

预览就是真实的弹窗，滚动控件时它停留在顶部。

| 控件 | 显示内容 |
| --- | --- |
| **卡片** | 弹窗的实际尺寸。 |
| **对比** | 所有状态并排显示，包括两个游戏时间弹窗。 |
| **屏幕** | 在模拟屏幕 (720p 到 4K) 上以真实大小和位置显示弹窗。可在此修改 **位置** 和 **缩放**。 |
| **正常 / 稀有 / 100% / 进度** | 要显示的状态。**游戏时间开始** 和 **游戏时间结束** 显示游戏时间弹窗，若你写了自己的文字则显示该文字（设置 > 通知 > 游戏时间）。 |
| **播放** | 播放一次弹窗的进入、停留和退出。 |
| **背景** | 弹窗下面的背景：无、暗场景、亮场景，或游戏库中的图片。 |

分组上方的输入框会随输入筛选控件。**Ctrl+Z** 和 **Ctrl+Y** 撤销和重做。

### 控件 {#the-controls}

在 **简易** 模式下，每组的高级部分会隐藏。

| 分组 | 内容 |
| --- | --- |
| **布局与尺寸** | 图标位置、文字对齐、宽度、间距，以及是否显示游戏名。 |
| **文本** | 字体 (五种之一，或你自己的不超过 4 MB 的 TTF、OTF、WOFF 或 WOFF2 文件)、大小、行数和颜色。高级部分：粗细、大写、字距、阴影和描边。 |
| **颜色与背景** | 纯色、渐变、游戏图片 (商店横幅，或不带标题的宽幅图片) 或你自己的图片，在文字后面变暗或模糊，另有文字颜色、强调色和不透明度。高级部分有纹理，以及弹窗显示期间图片的缓慢放大。 |
| **图标** | 大小和形状 (圆角方形、圆形、超椭圆、六边形或菱形)，高级部分有边框和光晕。可在文字后面放置 **标志** (PNG、JPEG、GIF、WebP 或 BMP，不超过 5 MB)。 |
| **边框与圆角** | 圆角大小、强调条或描边及其粗细。 |
| **阴影与光晕** | 阴影深度、光晕，以及显示时是否脉动。 |
| **动画与时长** | 弹窗从哪里进入、从哪里离开，以及停留多久。高级部分：距离、速度和曲线。 |
| **稀有与全成就** | 稀有和 100% 的颜色、整张卡片的色调、进度条，以及显示解锁率的徽章。高级部分：银和铜两个等级，以及隐藏成就的锁形图标。 |
| **声音** | 仅用于此预设的声音。保持 **应用设置** 即使用通知标签页的声音。 |

| 按钮 | 作用 |
| --- | --- |
| **预览** | 不保存，直接在屏幕上以真实弹窗显示设计。 |
| **创建预设** | 保存并选中它。名称与你做过的预设相同时，按钮变为 **更新预设** 并替换它。 |
| **编辑预设** | 把你的某个预设重新载入控件。 |
| **重置** | 把控件恢复为默认设计。磁盘上什么都不变。 |
| **重命名** / **删除** | 载入你的预设后出现。原来使用它的设置会跟随新名称。 |
| **导出** / **导入** | 把预设转移到另一台电脑：参见[分享预设](#share-a-preset)。 |

只有用设计器做的预设可以编辑或删除；内置预设永远不会被改动。你的预设保存在 `%APPDATA%\Achievement Watcher Next\presets\Users Presets` 中，更新后仍会保留。

### 布局编辑器 {#the-layout-editor}

预览下方的 **编辑器** 以全屏打开设计：卡片在中间，图层在左侧，所选对象的设置在右侧。

<div align="center">
<picture><source srcset="../assets/shot/preset-editor-800.webp 800w, ../assets/shot/preset-editor-1280.webp 1280w, ../assets/shot/preset-editor-1920.webp 1920w, ../assets/shot/preset-editor.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/preset-editor.png" width="800" height="493" alt="布局编辑器：顶部是添加元素的工具，左侧是图层，中间是卡片，下方是状态和背景的选择，右侧是设置" loading="lazy" decoding="async"></picture><br>
<sub>布局编辑器：图层在左，卡片在中，设置在右</sub>
</div>

- 拖动可移动，拉动角可调整大小，用圆形手柄可旋转。
- **?** 列出所有快捷键并可重播简短导览。

| | 作用 |
| --- | --- |
| **添加** | 文本、图片、矩形、椭圆、线条或图标 (奖杯、奖牌、皇冠、星星等)。GIF 或动态 WebP (不超过 5 MB) 会在卡片上播放。 |
| **游戏图片** | 解锁成就的游戏的徽标、封面、横幅或图标。每个游戏显示自己的图片；没有徽标时该位置留空。 |
| **流动光线** | 沿卡片边缘，或任意矩形、椭圆边缘移动的光，速度可调。颜色可用等级颜色或自选颜色；描述较长使卡片变高时，光仍贴着边缘。 |
| **弹窗文字** | 文本可以包含 `{game}`、`{title}`、`{detail}`、`{rarity}`、`{tier}`、`{unlocked}`、`{total}`、`{dlc}`、`{level}`、`{rank}` 和 `{xp}`，分别替换为游戏名、成就、描述、解锁率、稀有度等级、已解锁成就数、成就总数、DLC 名称、个人资料等级、个人资料段位或获得的点数。在设置中启用 **个人资料等级** 之前，最后三项为空。 |
| **填充与效果** | 颜色、渐变或弹窗等级的颜色 (铜、银或金)。阴影、光晕、圆角、虚线、镜像。设为 **镂空** 的形状会在卡片上挖一个洞。 |
| **逐个状态编辑** | **编辑：全部** 修改所有状态下的元素；**编辑：仅金** (或当前显示的状态) 只修改该状态。切换到其他元素或显示其他状态时，该选择保持不变，直到你选择“全部”。**可见** 也一样，因此皇冠可以只在金色解锁时出现。 |
| **动效** | 每个元素如何进入 (淡入、上升、缩放、打字等)、延迟多久，以及之后是否继续运动 (脉动、漂浮、旋转、闪光)。底部的 **时间轴** 显示并调整每个元素的进入时间。 |
| **图层** | 眼睛图标隐藏元素，锁固定元素，箭头调整顺序。**Shift** 或 **Ctrl** + 点击可多选；**Ctrl+C** 和 **Ctrl+V** 可复制，也能粘贴到其他预设。 |

## 自定义内置预设 {#customize-a-bundled-preset}

设计器顶部的 **自定义预设** (高级模式) 可以修改内置预设的几个部分：**背景**、**文字颜色**、**强调色**、**边框**、**光晕**、**字体** 和 **标志**。勾选你想修改的部分。只保存你的修改，叠加在内置预设之上，所以更新改进该预设时，你的版本也会一起改进。

<div align="center">
<picture><source srcset="../assets/shot/preset-customize-panel-800.webp 800w, ../assets/shot/preset-customize-panel-1280.webp 1280w, ../assets/shot/preset-customize-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/preset-customize-panel.png" width="720" height="529" alt="用字体文件和标志自定义 AW Next 预设，并实时预览" loading="lazy" decoding="async"></picture><br>
<sub>带有自己字体文件和右上角标志的 AW Next：只有勾选的部分会改变</sub>
</div>

- 适用于绘制标准卡片的内置预设。社区预设 (Batman、Onyx、Outline 等) 有自己的布局，不在可选范围内。
- 自定义后的预设无法导出。要分享设计，请在设计器中制作。
- OBS 浏览器源显示不带你修改的内置预设。
- 过大的光晕或过宽的边框可能会在弹窗边缘被裁掉。

## 导入 Steam Achievement Notifier 主题 {#import-a-theme-from-steam-achievement-notifier}

**Steam Achievement Notifier** (SAN) 的主题会完整导入，外观和动效与在 SAN 中一样。**通知预设** 标签页中的两个按钮用于导入：

- **导入 SAN 主题** 读取一个 `.san` 文件，或 SAN 已解压主题的 `usertheme.json`。
- **从此电脑上的 SAN 导入** 导入这台电脑上 SAN 保存的所有主题。正在使用的四个主题 (普通、半稀有、稀有和 100%) 合成一个预设 `SAN - <theme name>` (主题名)，其他每个主题各成一个预设。再次运行会更新它们，而不是添加副本。

预设包含主题的图片、字体和声音，之后不再需要 SAN，也可以导出为 `.awpreset`。**编辑预设** 会显示预览中当前等级的主题自身设置 (卡片、背景、文本、光晕、描边和图标)，用 **绘制者** 让该等级改用另一个已导入的 SAN 主题绘制，用 **奖杯图片** 选择跟随等级或始终显示一种颜色。**恢复为导入的主题** 可撤销你的修改。

通知使用哪张 SAN 卡片取决于 AW Next 中的稀有度设置。在 AW Next 中选择的稀有或 100% 声音优先于主题自带的声音，位置和大小来自 **通知** 标签页。导入后，会有一份报告列出未能带过来的内容。

### 安装前的检查 {#what-is-checked-before-anything-is-installed}

主题文件来自别人的电脑，因此会接受和 `.awpreset` 相同的检查：其中的任何内容都不会被执行，只会在大小限制内取出图片、字体和声音，导入失败时你的预设保持不变。

## 分享预设 {#share-a-preset}

**通知预设** 标签页中的 **导出** 和 **导入** 会把预设连同图片、字体和声音作为一个 `.awpreset` 文件转移。

[预设库](../gallery/)收集了这类文件：**预设图库** 可以打开它，**发布到图库…** 可以从应用提交你自己的。提交要求见[社区库](community-galleries.md)。

**导出** 会以 **名称** 字段中的名字保存卡片当前显示的内容，即使你还没创建它。你电脑上的任何东西都不会带上：没有路径、账号名或你的设置。

**导入** 会检查文件并安装。如果名称已被占用，选择 **两者都保留** (导入的预设变为 `Name (2)`) 或 **替换**。导入的预设会被选中，并出现在 **编辑预设** 中，你可以在那里再次导出或删除它。

### 安装前的检查 {#what-is-checked-before-anything-is-installed-1}

出现以下情况时，整个文件会被拒绝，绝不会只装一半：

- 不是预设包，或其说明文件缺失或损坏；
- 需要更新版本的 AW Next；
- 包含程序、脚本，或 `preset/` 和 `sounds/` 之外的任何内容；
- 其中的路径指向自身文件夹之外。

检查期间包中的任何内容都不会被执行。之后预设会在与内置预设相同的隔离窗口中显示。

### 包里有什么 {#what-a-package-contains}

```text
manifest.json     name, description, author, version, tags, format version,
                  minimum AW Next version, and the designer settings
preset/           index.html, style.css, images and fonts (relative paths only)
sounds/           optional audio, added to your sound list on import
```

导入不会更改你选中的声音，也不会覆盖你已有的声音：同名但不同的文件会以 `name (2)` 加入。只有你自己在预设里写了名字，`author` 字段才会被填写。

<div align="center">

[← 文档](README.md) · [通知](notifications.md) · [项目主页](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
