---
title: "游戏内成就列表（叠加层）"
description: "用 Ctrl+Shift+K 打开的游戏内成就列表：搜索、筛选、稀有度、隐藏成就说明和自定义。"
---

# 游戏内成就列表（叠加层）

叠加层在游戏画面上方显示当前游戏的成就列表：名称、说明、状态、解锁日期和进度。拖动标题栏即可移动，它始终位于最前。

<div align="center">
<picture><source srcset="../assets/shot/overlay-800.webp 800w, ../assets/shot/overlay.webp 900w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/overlay.png" width="360" height="640" alt="游戏内叠加层的成就列表"></picture><br>
<sub>状态、稀有度和日期列，带搜索和筛选</sub>
</div>

## 如何在游戏中打开成就列表？ {#how-do-i-open-the-achievement-list-in-a-game}

在支持的游戏运行时按 `Ctrl+Shift+K`，再按一次关闭。手柄上的默认组合是 **Back + Start + LB**。

在使用 Wayland 的 Linux 上，以原生 Wayland 窗口运行的游戏不会把按键传给 AW Next。请在桌面的键盘设置中把
`~/.local/bin/achievement-watcher --toggle-overlay` 绑定到一个按键。参见[叠加层快捷键](linux.md#overlay-shortcut)。

## 叠加层和解锁弹窗是一回事吗？ {#is-the-overlay-the-same-as-the-unlock-popup}

不是。弹窗在有成就解锁时自动出现几秒钟，外观由预设决定（参见[通知](notifications.md)）。叠加层是一款游戏的完整列表，由你自己打开和关闭。

## 显示的内容 {#what-it-shows}

- 已解锁成就数和完成百分比。
- 每个成就一行，显示状态（`已解锁` 或 `已锁定`）、解锁日期，计数类成就还有进度条。
- 已知解锁率的成就显示稀有度徽章（`★ 12.3%`），稀有成就为金、银或铜色。**设置 > 常规 > 稀有度徽章** 可以改变评级方式。
- 置顶的成就排在最前。已锁定行上的小图钉可以置顶或取消；成就解锁后图钉消失。
- **已解锁** 下方有该次解锁时拍下的截图和剪辑按钮（如果有）。

## 隐藏成就 {#hidden-achievements}

尚未解锁的隐藏成就会遮住说明：*隐藏 - 点击显示*。点击它，或在手柄上按 **A**，只显示这一条。搜索会跳过被遮住的说明。

<div align="center">
<picture><source srcset="../assets/shot/overlay-hidden-800.webp 800w, ../assets/shot/overlay-hidden-1280.webp 1280w, ../assets/shot/overlay-hidden.webp 1848w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/overlay-hidden.png" width="560" height="485" alt="叠加层列表两次：隐藏说明被遮住，然后其中一条被显示" loading="lazy" decoding="async"></picture><br>
<sub>点击 “We've all been there before...” 前后：只有这条说明被显示</sub>
</div>

## 搜索和筛选 {#search-and-filters}

- 搜索框会随输入按名称和说明筛选。`/` 跳到搜索框，`Esc` 清空。
- **全部**、**已解锁**、**已锁定** 和 **进行中** 用来筛选列表。
- 点击 **稀有度**、**日期** 或 **状态** 列标题排序；再点一次反向，第三次恢复原顺序。

## 手柄 {#controller-gamepad}

在 **设置 > 手柄** 中开启 **使用手柄控制游戏内叠加层**。之后 **Back + Start + LB** 打开或关闭叠加层，**LB + X**
可以在其中移动，按住 **LB + RB** 时用左摇杆移动叠加层、用右摇杆滚动列表。每个快捷键都可以修改。详情见[手柄指南](controller.md)。

## 自定义 {#customization}

叠加层标题栏的 **⚙** 按钮打开选项：

- **强调色**：五种颜色、你自己的颜色，或用 **使用应用主题** 跟随主窗口。
- **密度**、**图标大小** 和 **缩放**（80% 到 125%）。
- **不透明度**：面板背景从 20% 到 100%。
- 显示或隐藏统计栏、进度条、稀有度徽章和说明的开关。

更改立即生效并会保存。**恢复默认** 还原最初的外观。这些选项也能用键盘操作。

## 键盘快捷键（叠加层打开时） {#keyboard-shortcuts-overlay-open}

- `Ctrl+Alt+Shift+方向键` - 移动叠加层。
- `Ctrl+Alt+Shift+1` … `5` - 放到固定位置。
- `Ctrl+Alt+Shift+C` - 让点击穿透到游戏；再按一次收回。
- `Ctrl+Alt+Shift+F` - 把键盘交给叠加层，用于搜索或菜单；再按一次把键盘还给游戏。

后两个可在 **设置 > 常规** 的 **叠加层鼠标快捷键** 和 **叠加层键盘快捷键** 中更改。

## 说明 {#notes}

- 叠加层使用应用的语言。
- 第一次打开后，它会在后台待命 5 分钟，所以再次打开几乎是瞬间的。
- 成就文字只会显示，绝不会被执行。

<div align="center">

[← 文档](README.md) · [通知指南](notifications.md) · [项目主页](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
