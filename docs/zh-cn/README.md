---
title: "AW Next 文档"
description: "Achievement Watcher Next 的安装、配置与故障排除指南：来源、通知、预设、叠加层和疑难解答。"
---

<div align="center">

# AW Next 文档

关于设置、日常使用和维护的指南。

[首页](../index.html) · [下载](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest) · [预设画廊](../gallery/) · [主题画廊](../gallery/themes/) · [更新日志](../changelog.md) · [安全](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md) · [报告问题](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) · [Discord](https://discord.gg/DjTMrDsXTh)

<picture><source srcset="../assets/shot/home-800.webp 800w, ../assets/shot/home-1280.webp 1280w, ../assets/shot/home-1920.webp 1920w, ../assets/shot/home.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/home.png" width="800" height="493" alt="AW Next 游戏库"></picture>

</div>

## 从这里开始 {#start-here}

按顺序阅读，或直接跳到你需要的部分。每页末尾都有指向下一页的链接。

| # | 指南 | 内容 |
|---|---|---|
| 1 | [快速入门](getting-started.md) | 安装、首次启动、简易与高级、查找游戏、更新 |
| 2 | [兼容来源](sources.md) | AW Next 读取的所有来源、账号，以及每个来源的需求 |
| 3 | [通知](notifications.md) | 成就的显示方式、声音、位置、截图 |
| 4 | [通知预设](presets.md) | 弹窗外观、自己设计、分享 `.awpreset` 文件 |
| 5 | [叠加层](overlay.md) | 游戏内成就列表：搜索、筛选、稀有度 |
| 6 | [手柄](controller.md) | 用手柄操作应用和叠加层 |
| 7 | [Game Health](game-health.md) | 每个游戏的报告和引导式修复 |
| 8 | [故障排除](troubleshooting.md) | 缺少游戏、进度、通知和游戏时长 |

## 需要时查看 {#when-you-need-it}

| 指南 | 内容 |
|---|---|
| [常见问题](faq.md) | 常见问题的简短回答 |
| [Linux 与 Steam Deck](linux.md) | AppImage、桌面环境、叠加层快捷键、Steam、Proton 和启动器 |
| [高级工具](advanced.md) | 维护、清除缓存、重置、手动添加游戏、诊断 |
| [Goldberg / GBE 设置](emulator-setup.md) | 检查或修复模拟运行的 Steam 游戏 |
| [Uplay 设置，R1 和 R2](uplay-r2.md) | 适用于 Ubisoft 游戏的同类设置 |
| [GOG、Ubisoft、EA 和 Xbox 的 popup](../store-achievement-popups.md) | Steam 以外商店游戏的成就 popup，以及每个商店的要求 |
| [Playnite 扩展](../playnite.md) | 在 Playnite 中查看 AW Next 追踪的每个游戏的成就 |
| [对比](comparison.md) | AW Next 与 Achievement Watcher 2.x 和 Achievements 的区别 |
| [社区画廊](community-galleries.md) | 他人的预设和主题，以及分享你自己的 |

应用打开时，**设置 > 帮助** 是最快的参考：它会结合你的快捷键、手柄和通知设置。**设置 > 新功能** 列出每个版本的变化。

## 开发者参考 {#developer-reference}

面向贡献者以及从源码构建 AW Next 的人。

| 主题 | 参考 |
|---|---|
| 贡献、分支、测试、提交风格 | [CONTRIBUTING.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/CONTRIBUTING.md) |
| 开发环境、运行、打包 | [BUILD.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/BUILD.md) |
| 应用、渲染器与 Watchdog 的边界；解析器约定 | [架构](../architecture.md) |
| Goldberg / GBE 文件格式、检测、修复规则 | [Goldberg / GBE 参考](../goldberg-gbe.md) |
| Uplay R1/R2 游戏如何识别、修复和读取 | [Uplay R1/R2 参考](../uplay-reference.md) |
| 版本管理、发布、CI、更新验证 | [发布流程](../RELEASE_WORKFLOW.md) |
| 安装程序、卸载程序和更新程序 | [安装、卸载与更新](../INSTALLER_AND_UPDATES.md) |
| 翻译、Intl 格式化、链接路由、语言检查工具 | [本地化](../localization.md) |
| 语言文件和键一致性 | [app/locale/README.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/app/locale/README.md) |
| 可移植的主题文件及其版本 | [.awtheme 格式](../awtheme-format.md) |

## 你的数据存放在哪里 {#where-your-data-lives}

AW Next 写入的所有内容都在 **`%APPDATA%\Achievement Watcher Next`** (Linux 上是 `~/.config/Achievement Watcher Next`，结构相同)。下面的路径都相对于这个文件夹。更新会保留所有内容。

| 内容 | 位置 |
|---|---|
| 设置、索引和数据库 | `cfg\` (`options.ini` 是设置文件) |
| 日志 | `logs\` |
| 你创建或导入的预设及其图片 | `presets\Users Presets\`、`presets\images\` |
| 你添加的声音 | `sounds\` |
| 你保存或导入的主题及其图片 | `theme-packs\`、`theme-images\` |
| 你自己放入的样式表主题 | `themes\` |
| 成就备份，以及 GBE 修复前的备份 | `backups\achievements\`、`backups\gbe\` |
| 封面和游戏图标 | `covers\`、`gameIcons\` |
| 截图 | `Pictures\Achievement Watcher Next` (或你选择的文件夹) |
| 已登录的账号 (加密) | `steam_session.enc`、`epic_tokens.enc` 以及 `cfg\` 中的 `*-auth.json` 文件 |
| **可重新下载：**成就列表、图标和稀有度 | `steam_cache\`、`uplay_cache\` |
| **可重新下载：**工具和文件夹扫描结果 | `cache\` (`cache\uplayR2` 除外，那里存放你提供的 DLL) |
| GBE Fork 存档 (由模拟器写入) | `%APPDATA%\GSE Saves` |
| 经典 Goldberg 存档 (同上) | `%APPDATA%\Goldberg SteamEmu Saves` |

**设置 > 高级 > 清除缓存** 只清空两行“可重新下载”的内容，不动其他任何东西。重新安装前请复制其他文件夹。

### 离开这台电脑的内容 {#what-leaves-this-pc}

AW Next 没有使用统计、遥测，也没有自己的账号。它只发送所需的查询，并保存每个答复，让游戏库可以离线使用。

| 请求的内容 | 请求对象 | 携带的信息 |
|---|---|---|
| 成就列表、图标、全球稀有度 | Steam 的公开接口、Steam 社区页面、SteamHunters、Exophase | 游戏的 AppID 和界面语言 |
| 封面和标志 | Steam CDN、SteamDB、SteamGridDB | 游戏的 AppID 或标题 |
| 更新检查和下载 | GitHub 发布源 | 仅请求本身 |
| 修复工具 (运行修复时) | GBE Fork、Steamless、API-bypass 和 CrakFiles 项目 | 仅请求本身 |
| 你的游戏库和成就 (**仅在连接账号时**) | Steam、Epic、Xbox Network、PlayStation Network、EA 或 Rockstar Games | 账号的会话；Steam 成就使用公开的 Steam ID |
| 你的 RetroAchievements 游戏库和成就 (**仅在连接时**) | retroachievements.org | 你的用户名和 Web API 密钥，加密保存在这台电脑上 |
| 你自己的 PS3 或 PS4 的奖杯 (**仅在导入时**) | 主机，通过家庭网络中的 FTP | 不会离开你的网络 |
| 社区预设和主题 (**仅在打开画廊或发布时**) | 画廊服务 `aw-gallery.shirow.dedyn.io` | 列表请求；只有点击发布时才会上传文件 |

除此之外不会上传任何东西：游戏库、游戏时长、文件夹和截图都不会。可选的 8082 端口本地广播只监听 `127.0.0.1`，因此只有这台电脑上的程序能读取。

本网站不使用 Cookie。它用同样不使用 Cookie 的 Cloudflare Web Analytics 统计页面浏览量，其余内容都从自己的服务器加载。画廊页面从上面的画廊服务获取列表，服务无法访问时则使用保存的副本。
