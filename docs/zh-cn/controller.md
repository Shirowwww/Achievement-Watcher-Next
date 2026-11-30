---
title: "手柄指南"
description: "用 Xbox、PlayStation 或 Switch 手柄操作 Achievement Watcher Next 及其游戏内叠加层，并通过震动感受解锁。"
---

# 手柄（游戏手柄）指南

手柄可以操作主窗口和游戏内叠加层，两者都在 **设置 → 手柄** 中设置。

<div align="center">
<picture><source srcset="../assets/shot/controller-panel-800.webp 800w, ../assets/shot/controller-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/controller-panel.png" width="720" height="529" alt="设置 - 手柄"></picture><br>
<sub>叠加层和应用导航、布局，以及每个快捷键的按钮绑定</sub>
</div>

## 两个开关 {#the-two-switches}

| 设置 | 默认 | 作用范围 |
|---|---|---|
| **用手柄控制应用** | 开 | 主窗口：游戏库、游戏页面、设置和搜索。 |
| **使用手柄控制游戏内叠加层** | 关 | 玩游戏时的叠加层。 |

## 快捷键一览 {#shortcuts-at-a-glance}

这里的按钮用 Xbox 的名称；应用会按你选择的布局显示。

<div align="center">
<img src="../assets/img/controller-map.svg" width="700" height="422" alt="带有默认快捷键的游戏手柄：LT 打开游戏状态，RT 启动游戏，LB 和 RB 切换设置标签页，方向键移动焦点，A 确认，B 取消，X 搜索，Y 和 Start 打开设置，另外还有三种叠加层组合键" loading="lazy">
</div>

| 快捷键 | 默认 | 位置 |
|---|---|---|
| 打开 / 关闭叠加层 | **Back + Start + LB** | 游戏中 |
| 切换叠加层导航 | **LB + X** | 叠加层已打开 |
| 移动和滚动叠加层 | **LB + RB**（按住） | 叠加层已打开 |
| 确认 | **A** | 应用 + 叠加层 |
| 返回 / 取消 | **B** | 应用 + 叠加层 |
| 聚焦搜索框 | **X** | 应用 + 叠加层 |
| 打开设置 / 叠加层选项 | **Y** | 应用 + 叠加层 |
| 打开设置 | **Start** | 应用 |
| 启动所选游戏 | **RT** | 应用，游戏库 |
| 打开所选游戏的游戏状态 | **LT** | 应用，游戏库 |
| 上一个 / 下一个设置标签页 | **LB** / **RB** | 应用，设置已打开 |
| 滚动页面 | **LB** / **RB** | 应用，设置已关闭 |

叠加层快捷键需要三个按钮，避免在游戏中误触。每个叠加层快捷键都可以修改，可设一到三个按钮。

## 选项 {#options}

- **手柄布局**：显示的按钮名称。**Auto** 跟随已连接的手柄；其他选项为 **Xbox**、**PlayStation** 和 **Switch**。
- **手柄后端**：**Auto** 自动选择，**XInput** 兼容的手柄最多，**GameInput** 适合较新的 Windows。
- **按键绑定**：每个快捷键一到三个按钮。两个快捷键可以共用一个按钮。打开叠加层的快捷键也接受 **Guide** 键，另外两个叠加层快捷键不接受。
- **打开时聚焦覆盖层**：叠加层获得焦点时，很多游戏会暂停。默认关闭。
- **用控制器打开时向游戏发送 Esc**：在叠加层打开前向游戏按一次 Esc，让很多游戏暂停或打开菜单。默认关闭。

## 应用窗口 {#app-window}

在主窗口按任意按钮会出现焦点框。用方向键或左摇杆移动它，上面的快捷键都可用。在游戏库中，**A** 打开所选游戏。
**B** 先退出文本框，再返回上一步。移动鼠标或按键盘会把控制交回鼠标和键盘。

## 游戏内叠加层 {#in-game-overlay}

在打开的叠加层中按 **LB + X** 开启导航：标题栏出现一个小小的 **UI** 标记，方向键或左摇杆移动焦点，**X** 跳到搜索，**Y** 打开选项。
其余内容见[叠加层指南](overlay.md)。

> [!IMPORTANT]
> Windows 不允许其他应用独占手柄，所以叠加层打开时游戏仍可能响应你的按键。要让游戏暂停，请开启
> **打开时聚焦覆盖层** 或 **用控制器打开时向游戏发送 Esc**。

## 支持的手柄 {#supported-pads}

支持 Xbox 手柄、PlayStation DualShock 4 和 DualSense，以及 Switch Pro 手柄。PlayStation 和 Switch 手柄不需要额外驱动。

## 手柄未被识别时 {#when-a-controller-is-not-detected}

1. 确认打开的是正确的开关：应用和叠加层各有一个。
2. 把后端设为 **XInput**。
3. 在 Windows 的游戏控制器面板（`joy.cpl`）中检查手柄。Windows 看不到它，AW Next 也看不到。
4. 提交错误报告时，在 `%APPDATA%\Achievement Watcher Next\cfg\options.ini` 的 `[controller]` 下加入 `debugLogging = true`，重启，事后再删掉：日志增长很快。

## 在 Linux 上 {#on-linux}

快捷键的用法相同。Steam Input 运行时，AW Next 只读取 Steam 的虚拟手柄，避免一次按键被算两次。Steam Deck 见 [Linux 与 Steam Deck](linux.md#steam-deck)。

---

**下一步：** [游戏状态](game-health.md) - 说明一款游戏为何被跟踪或未被跟踪的单游戏面板。

<div align="center">

[← 文档](README.md) · [叠加层指南](overlay.md) · [项目主页](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
