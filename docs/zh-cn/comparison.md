---
title: "AW Next 与其他工具的对比"
description: "Achievement Watcher Next 与 Achievement Watcher 2.x 以及 Achievements 应用的区别，逐项功能对比。"
---

# AW Next 与其他工具的对比

Achievement Watcher Next 延续了 Xan105 已不再维护的 [Achievement Watcher](https://github.com/xan105/Achievement-Watcher)。
本页把它和其他能显示你电脑上游戏成就（包括模拟游戏）的工具放在一起比较。每个项目都于 2026 年 11 月 30 日在其自己的页面上核对过。

| | **AW Next** | [Achievements](https://github.com/PSerban93/Achievements) | [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier) | [Sentinel](https://github.com/RemakeCode/sentinel) | [Achievement Watcher](https://github.com/darktakayanagi/Achievement-Watcher) |
|---|:---:|:---:|:---:|:---:|:---:|
| 运行平台 | Windows、Linux | Windows | Windows、Linux | Linux | Windows |
| 状态 | 活跃（3.12.9） | 活跃（1.3.3） | 活跃（1.9.48） | 活跃（2.2.0） | 已归档（最后为 2.0.32，2026 年 1 月） |
| 价格、许可证 | 免费，LGPL-3.0 | 免费，MIT | 免费，未公布许可证 | 免费，MIT | 免费，LGPL-3.0 |
| Steam | ✅ | ✅ | ✅ | ❌ | ✅ |
| GOG、Epic、Ubisoft、EA、Xbox PC | ✅ 另有 Rockstar | ✅ | ❌ | ❌ | ⚠️ 部分为旧版本 |
| Steam 模拟器存档（Goldberg、GBE、CODEX、RUNE 等） | ✅ | ✅ | ❌ | ⚠️ Goldberg/GSE、CODEX、RUNE、Uplay R2 | ✅ |
| 主机模拟器（RPCS3、ShadPS4、KytyPS5、Xenia） | ✅ | ✅ | ❌ | ❌ | ⚠️ RPCS3 |
| 重新编译的主机游戏移植版 | ✅ | ✅ | ❌ | ❌ | ❌ |
| RetroAchievements | ✅ | ✅ | ✅ | ❌ | ❌ |
| 修复损坏的模拟器设置 | ✅ 游戏状态 | ⚠️ 运行 Achievement Enabler 脚本 | ❌ | ⚠️ 尽力而为的设置 | ❌ |
| 游戏上方的弹窗 | ✅ 自动在弹窗和 Windows 通知之间选择 | ✅ | ✅ 独占全屏下不行 | ✅ | ✅ |
| 设计并分享弹窗 | ✅ 设计器和图库 | ✅ 主题和预设 | ✅ 可分享的主题 | ❌ | ❌ |
| 解锁时截图 | ✅ | ✅ | ✅ | ❌ | ✅ |
| 解锁时录制视频剪辑 | ✅ 10 到 60 秒 | ✅ 10 到 30 秒 | ❌ | ❌ | ❌ |
| 游戏上方的成就列表 | ✅ | ✅ | ⚠️ 供直播软件使用的窗口 | ⚠️ 在 Steam 游戏模式中 | ❌ |
| 手柄 | ✅ | ✅ | ❌ | ⚠️ 在 Steam 游戏模式中 | ❌ |
| 直播叠加层（OBS） | ✅ 浏览器源 | ❌ | ✅ 直播窗口 | ❌ | ⚠️ Websocket |
| Steam Deck | ⚠️ Decky 插件，尚未在真机上试过 | ❌ | ❌ | ✅ Decky 插件 | ❌ |

<sub>✅ 支持且有文档 · ⚠️ 部分支持或方式不同 · ❌ 不支持，或项目未写明。版本和功能取自各项目 2026 年 11 月 30 日的 README 和 GitHub 发布页；
这些项目变化很快，所以某个 ❌ 可能已过时。</sub>

## 各自的说明 {#notes-on-each}

PSerban93 的 **Achievements** 在 Windows 上读取的来源与 AW Next 几乎相同，能录制剪辑，并有自己的叠加层、主题和备份。
AW Next 的部分内容按其 MIT 许可证取自它（参见 [NOTICE](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/NOTICE)）。

**Steam Achievement Notifier**（SAN）在 Windows 和 Linux 上为 Steam 游戏和 RetroAchievements 显示可自定义的弹窗。它不读取模拟器存档。
AW Next 可以导入 SAN 主题：参见[预设](presets.md#import-a-theme-from-steam-achievement-notifier)。

**Sentinel** 是面向模拟 Steam 游戏的轻量 Linux 应用，提供主流发行版的软件包和 Steam Deck 用的 Decky 插件。

**Achievement Watcher** 是 AW Next 的起点。Xan105 的原版停在 2022 年的 1.6.8，darktakayanagi 的 2.x 续作于 2026 年 10 月归档。

## 其他工具 {#other-tools}

它们出现在相同的搜索结果里，但做的是别的事。

- [Playnite Achievements](https://github.com/justin-delano/PlayniteAchievements) 和
  [SuccessStory](https://github.com/Lacro59/playnite-successstory-plugin) 是 Playnite 启动器的扩展。
  它们在 Playnite 中显示你账号（Steam、GOG、Epic、Xbox 等）的成就、RetroAchievements 和部分主机模拟器，但不读取 Steam 模拟器存档。
  AW Next 有自己的 Playnite 扩展，在那里显示 AW Next 的数据。
- [Hydra](https://github.com/hydralauncher/hydra) 是一个会下载游戏的启动器，记录通过它启动的游戏的成就和游戏时长。AW Next 不下载游戏。
- [Steam Achievement Manager](https://github.com/gibbed/SteamAchievementManager) 可以解锁和重置你 Steam 账号上的成就，需要 Steam 正在运行并已登录。
  AW Next 只显示和通知成就。
- [Exophase](https://www.exophase.com/) 和 [TrueAchievements](https://www.trueachievements.com/) 是网站，跟踪你在线账号（Steam、Xbox、PlayStation 等）的成就，
  并把你和其他玩家比较。它们免费，也有付费方案，但看不到从未到达账号的解锁。
- [Lymalink](https://github.com/Morsomus/Lymalink) 是一款适用于 Windows 和 Linux 的新工具，读取 Steam 和 GOG 模拟器存档，目前仍是测试版（0.11.0）。

## 总结 {#in-short}

如果你的游戏库混合了商店游戏、模拟游戏和主机模拟器，在 Windows 或 Linux 上使用，并希望修复什么都不记录的设置，选 **AW Next**。
**Achievements** 是 Windows 上最接近的替代品。只想给 Steam 游戏配好看弹窗的玩家适合 **Steam Achievement Notifier**；
在 Linux 电脑或 Steam Deck 上玩模拟 Steam 游戏则适合 **Sentinel**。

---

<div align="center">

[← 文档](README.md) · [项目主页](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
