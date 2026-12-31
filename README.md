<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/img/readme-logo-dark.png">
  <img src="docs/assets/img/readme-logo-light.png" width="96" alt="">
</picture>

# Achievement Watcher Next

**An achievement tracker for Windows and Linux.**

AW Next reads achievements, rarity and playtime from Steam, GOG, Epic, Ubisoft, EA, Xbox, PlayStation,
local saves and console emulators, shows them in one library, and pops up each unlock while you play.

[![Latest release](https://img.shields.io/github/v/release/Shirowwww/Achievement-Watcher-Next?display_name=tag&sort=semver&style=flat-square&color=f5b301)](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Shirowwww/Achievement-Watcher-Next/total?style=flat-square&color=2ea043)](https://github.com/Shirowwww/Achievement-Watcher-Next/releases)
![Windows 10 | 11](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D6?logo=windows&style=flat-square)
![Linux](https://img.shields.io/badge/Linux-AppImage%20beta-FCC624?logo=linux&logoColor=black&style=flat-square)
[![License](https://img.shields.io/badge/license-LGPL--3.0-blue?style=flat-square)](LICENSE)

### [Download](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest) &nbsp;·&nbsp; [Website](https://shirowwww.github.io/Achievement-Watcher-Next/) &nbsp;·&nbsp; [Docs](https://shirowwww.github.io/Achievement-Watcher-Next/README.html) &nbsp;·&nbsp; [Discord](https://discord.gg/DjTMrDsXTh)

<img src="docs/screenshot/aw-next-banner.webp" width="100%" alt="Achievement Watcher Next in 52 seconds: the unlock popup in ten presets, the in-game list, one library for every store and emulator, rarity, thirteen themes, Game Health, trophy grades, six library layouts, the preset designer, notification options, controller navigation and 28 languages, on Windows, Linux and the Steam Deck">

<sub>[The same tour with sound](https://shirowwww.github.io/Achievement-Watcher-Next/#tour) · [Presets](https://shirowwww.github.io/Achievement-Watcher-Next/gallery/) · [Themes](https://shirowwww.github.io/Achievement-Watcher-Next/gallery/themes/) · [cs.rin thread](https://cs.rin.ru/forum/viewtopic.php?f=20&t=161187)</sub>

</div>

## What it does

<table>
<tr>
<td width="50%" valign="top">

**📚 One library**<br>
Every source in one list, with rarity, covers and your own collections. Trophy mode grades each
achievement gold, silver or bronze, and a game that also came out on PlayStation takes its real
trophies and platinum. Each game has its own page: trailer, store text in your language, ratings,
guides and your captures. Achievements a game leaves in another language can be translated into yours.
A Millennium plugin and a Playnite extension show the list inside Steam and Playnite.

</td>
<td width="50%" valign="top">

**🔔 Unlock popups**<br>
In Automatic mode, an unlock shows in the game when it can and as a desktop notification otherwise.
OBS can show the same popup on your stream.

</td>
</tr>
<tr>
<td valign="top">

**🎨 Presets and themes**<br>
Ten popup presets and an editor to design your own. Thirteen interface themes. Both share as one
file, and Steam Achievement Notifier `.san` themes can be converted.

</td>
<td valign="top">

**🎮 In-game overlay**<br>
`Ctrl+Shift+K` opens the running game's achievement list, with search, filters and your pinned
achievements on top. A gamepad works too.

</td>
</tr>
<tr>
<td valign="top">

**📸 Screenshots and clips**<br>
A screenshot of each unlock (HDR works) and, if you want, a short video clip around it.

</td>
<td valign="top">

**🩺 Game Health**<br>
Says whether a game is tracked, why not, and which repairs apply, scene cracks included. Every repair
backs up first and can be undone.

</td>
</tr>
<tr>
<td valign="top">

**🐧 Linux** <sup>beta</sup><br>
A native build, not run through Wine. It follows games from Steam and Proton, Wine, Lutris, Heroic and
Bottles, and runs on the Steam Deck.

</td>
<td valign="top">

**🔒 Local first**<br>
No account to create and no Steam Web API key. The library works offline, and any sign-in is stored
encrypted on your PC.

</td>
</tr>
</table>

<div align="center">
<table>
<tr>
<td align="center"><img src="docs/screenshot/home.png" height="230" alt="The library"><br><sub>Library</sub></td>
<td align="center"><img src="docs/screenshot/game-health.png" height="230" alt="Game Health panel"><br><sub>Game Health</sub></td>
</tr>
<tr>
<td align="center" colspan="2"><img src="docs/screenshot/notification-popup.png" width="330" alt="Unlock popup"> <img src="docs/screenshot/notification-popup-trophy.png" width="330" alt="Unlock popup for a rare achievement"><br><sub>Unlock popups, common and rare</sub></td>
</tr>
</table>

<sub>28 interface languages · Simple and Advanced modes · full controller navigation · one-file profile backup ·
[how it compares to AW 2.x and Achievements](https://shirowwww.github.io/Achievement-Watcher-Next/comparison.html)</sub>
</div>

## Install

| | Windows 10 and 11 | Linux (x64, beta) |
|---|---|---|
| **Get** | `Achievement.Watcher.Setup.<version>.exe` or `Achievement.Watcher.Portable.<version>.zip` from the [latest release](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest) | `Achievement.Watcher.<version>.AppImage`, same release |
| **Run** | Run the installer, or extract the ZIP | `chmod +x`, then run. Needs FUSE 2 (`libfuse2t64` on Ubuntu 24.04) |
| **Data** | `%APPDATA%\Achievement Watcher Next` | `~/.config/Achievement Watcher Next` |
| **Guide** | [Getting started](https://shirowwww.github.io/Achievement-Watcher-Next/getting-started.html) | [Linux and Steam Deck](https://shirowwww.github.io/Achievement-Watcher-Next/linux.html) |

Follow the first-run guide and leave AW Next in the tray. Updates are built in and keep your data, and
an older Achievement Watcher folder is imported without being changed.

## Supported sources

Steam, Steam-compatible saves, GOG Galaxy, Epic Games, Ubisoft Connect, EA, Xbox PC, PlayStation,
Rockstar Games, console emulators, PC ports of console games and RetroAchievements.

<details>
<summary><b>What is read from each source</b></summary>
<br>

| Source | What is read |
|---|---|
| **Steam** | Local state (private profiles too), achievement sets and DLC tags; optionally your other PCs and Steam Family games |
| **Steam-compatible saves** | Goldberg, GBE Fork, GreenLuma, LumaPlay, SmartSteamEmu, CreamAPI, Nemirtingas, SteamFix and similar |
| **GOG Galaxy** | Galaxy databases, legacy saves and UniverseLAN, and owned games with their unlock dates after an optional sign-in |
| **Epic Games** | Local installs, and owned games with their official state after an optional sign-in |
| **Ubisoft Connect** | Native data, legacy Uplay formats, Uplay R1 and R2 (with an optional achievement proxy, based on Mofi's Ubisoft_Ach_Hub, for releases the fix cannot change), and owned games with their unlock dates after an optional sign-in |
| **EA Desktop** | Achievement events from the local EA Desktop log, and owned games with their unlock dates after an optional sign-in |
| **Xbox PC** | Game Pass and Store installs, plus owned games and their Xbox Network state |
| **PlayStation** | Your games and trophies after an optional sign-in, with Sony's own rate on each trophy, or a jailbroken PS3 or PS4 over FTP |
| **Rockstar Games** | Games from the Rockstar Games Launcher, with their unlocks after an optional sign-in |
| **Console emulators** | RPCS3, ShadPS4, KytyPS5, Xenia, Switch emulators (Ryujinx, Eden, Citron, yuzu and their forks), TrophyNX on a modded Switch, Xbox 360 profiles copied off a console, plus PS3, PS4, PS5 and Xbox 360 games ported to PC (RecompLauncher, AnyPS5, ReXGlue and similar) |
| **RetroAchievements** | Your emulator games, unlocks (hardcore too), points and rarity, announced live whatever the emulator |
| **More** | Games for Windows LIVE (XLiveLessNess), Dead Space 2 MarkerPatch, Alice: Madness Returns MadnessPatch and recompiled PC ports |

</details>

Each source has its own switch, and every sign-in is in **Settings → Accounts**. More in
[Compatible sources](https://shirowwww.github.io/Achievement-Watcher-Next/sources.html) ·
[Goldberg / GBE setup](https://shirowwww.github.io/Achievement-Watcher-Next/emulator-setup.html) ·
[Uplay R2 setup](https://shirowwww.github.io/Achievement-Watcher-Next/uplay-r2.html)

> [!WARNING]
> Reading achievements never changes anything. The emulator repair tools do change game files, always
> after you confirm and with a backup. Use them only with games you own.

## Documentation

<table align="center">
<tr><th>Start</th><th>Use</th><th>Fix a problem</th><th>Contribute</th></tr>
<tr valign="top">
<td><a href="https://shirowwww.github.io/Achievement-Watcher-Next/getting-started.html">Getting started</a><br><a href="https://shirowwww.github.io/Achievement-Watcher-Next/sources.html">Sources</a><br><a href="https://shirowwww.github.io/Achievement-Watcher-Next/notifications.html">Notifications</a><br><a href="https://shirowwww.github.io/Achievement-Watcher-Next/presets.html">Presets</a></td>
<td><a href="https://shirowwww.github.io/Achievement-Watcher-Next/overlay.html">Overlay</a><br><a href="https://shirowwww.github.io/Achievement-Watcher-Next/controller.html">Controller</a><br><a href="https://shirowwww.github.io/Achievement-Watcher-Next/game-health.html">Game Health</a><br><a href="https://shirowwww.github.io/Achievement-Watcher-Next/advanced.html">Advanced tools</a></td>
<td><a href="https://shirowwww.github.io/Achievement-Watcher-Next/troubleshooting.html">Troubleshooting</a><br><a href="https://shirowwww.github.io/Achievement-Watcher-Next/faq.html">FAQ</a><br><a href="https://shirowwww.github.io/Achievement-Watcher-Next/linux.html">Linux and Steam Deck</a><br><a href="https://github.com/Shirowwww/Achievement-Watcher-Next/issues">Issues</a></td>
<td><a href="CONTRIBUTING.md">Contributing</a><br><a href="BUILD.md">Build guide</a><br><a href="https://shirowwww.github.io/Achievement-Watcher-Next/architecture.html">Architecture</a><br><a href="https://shirowwww.github.io/Achievement-Watcher-Next/RELEASE_WORKFLOW.html">Release workflow</a></td>
</tr>
</table>

**Build from source:** Windows and Node.js `22.22.2+` or `24.15+`. `npm run build` in `app` writes the
installer, portable ZIP and updater files to `app\dist`. Build the AppImage on Linux with
`npm run build:linux`. Details in [BUILD.md](BUILD.md).

## Security and support

Report bugs and ideas on the [issue tracker](https://github.com/Shirowwww/Achievement-Watcher-Next/issues)
or the [cs.rin thread](https://cs.rin.ru/forum/viewtopic.php?f=20&t=161187), where releases are
announced. For questions, help and sharing presets, join the [Discord server](https://discord.gg/DjTMrDsXTh).
Report a vulnerability privately through the [security policy](SECURITY.md).

Download only from the [official releases](https://github.com/Shirowwww/Achievement-Watcher-Next/releases).
Each release can be checked on VirusTotal by its SHA-256
([3.13.2](https://www.virustotal.com/gui/file/89dd532256e66d88aac85cee30268a88b61dab0c79713a013af73ced4ca25c4e)),
and the updater installs only an update signed by the project's pinned `CN=Shirow` certificate. The
project contains no game files and does not bypass online ownership checks.

<details>
<summary><b>My antivirus flags the emulator files</b></summary>
<br>

It is a false positive. The Steam emulator (GBE Fork) and the Ubisoft loaders stand in for Steam or
Ubisoft Connect, which is what antivirus programs watch for. Both are open source, and AW Next checks
the bundled ones against known fingerprints before using them. SmartScreen may also warn, because the
project's certificate is not issued by a public authority; you do not need to install it.

These files are written only when you run a repair, open the Ubisoft tab, or turn on automatic repair
(off by default). Allow the file your antivirus named, or exclude
`%APPDATA%\Achievement Watcher Next\cache`; never switch protection off. Details in
[Troubleshooting](https://shirowwww.github.io/Achievement-Watcher-Next/troubleshooting.html#antivirus-or-smartscreen-warning)

</details>

<details>
<summary><b>What to include in a bug report</b></summary>
<br>

The app version, your Windows version (or Linux distribution and desktop), the affected source, and
the logs: **Settings → Advanced → Diagnostics → Export logs (.zip)** collects them and hides your
user name and keys. The issue tracker cannot provide games, accounts or piracy support.

</details>

## Support the project

AW Next is free and stays free. If you want to help, you can buy me a coffee:

[![Support me on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/shirowww)

## Credits and license

Created by [Xan105](https://github.com/xan105/Achievement-Watcher), continued by
[darktakayanagi](https://github.com/darktakayanagi/Achievement-Watcher), and maintained here by
Shirowwww and project contributors. Parts are derived from
[Achievements](https://github.com/PSerban93/Achievements) by JokerVerse (PSerban93), MIT License,
copyright (c) 2025 JokerVerse. Redistributions must keep the attribution in [NOTICE](NOTICE).

Licensed under [LGPL-3.0](LICENSE). Not affiliated with Valve, Sony, Microsoft, GOG, Epic Games,
Electronic Arts, Ubisoft or Rockstar Games.
