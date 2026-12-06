# Getting started

AW Next runs on Windows 10 and 11 and on Linux (x64). On Linux, install the AppImage as
[Linux and the Steam Deck](linux.md) explains, then come back: everything below applies, with
`~/.config/Achievement Watcher Next` in place of `%APPDATA%\Achievement Watcher Next`.

## Install

| Step | Windows 10 and 11 | Linux (x64, beta) |
|---|---|---|
| **Get it** | From the [latest release](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest): `Achievement.Watcher.Setup.<version>.exe`, or `Achievement.Watcher.Portable.<version>.zip` to keep the data beside the app | From the same release: `Achievement.Watcher.<version>.AppImage` |
| **Start it** | Run the installer, then open AW Next from the Start menu | `chmod +x`, then run it. It needs FUSE 2: `libfuse2t64` on Ubuntu 24.04 |
| **Data** | `%APPDATA%\Achievement Watcher Next` (the portable build uses a `data` folder beside the app) | `~/.config/Achievement Watcher Next` |

> [!WARNING]
> The installer is signed with the project's own certificate (`CN=Shirow`), not a commercial one, so
> Windows SmartScreen may ask you to confirm. See
> [Antivirus or SmartScreen warning](troubleshooting.md#antivirus-or-smartscreen-warning).

## First launch

<div align="center">
<picture><source srcset="assets/shot/onboarding-dialog-800.webp 800w, assets/shot/onboarding-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/onboarding-dialog.png" width="720" height="475" alt="First-run guide, choosing the language and the Simple or Advanced interface"></picture><br>
<sub>Six steps: basics, profile, games, sources, look and alerts, and a final recap</sub>
</div>

The first-run guide asks a few questions:

- **Basics**: the language (for the interface and for game data) and the interface, Simple or
  Advanced (see below).
- **Profile**: the name shown in the header, an optional avatar and your main Steam account.
- **Games**: what AW Next found on this PC. Add a folder only if something is missing.
- **Sources**: optional sign-ins. You can skip them and connect later in **Settings → Accounts**.
  Everything installed is already read, so **Fine-tune sources** stays folded.
- **Look and alerts**: the theme and how unlocks appear, with a **Test notification** button.
- **Ready**: a recap with a **Change** button for each choice.

<div align="center">
<picture><source srcset="assets/shot/onboarding-ready-dialog-800.webp 800w, assets/shot/onboarding-ready-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/onboarding-ready-dialog.png" width="720" height="475" alt="The last step of the first-run guide, with the recap and the Good to know cards" loading="lazy" decoding="async"></picture><br>
<sub>The last step: each choice with its Change button, then a few features worth knowing about</sub>
</div>

**Skip setup** keeps your answers and starts the first scan. **Settings → General** opens the guide
again.

## Simple and Advanced

Switch at any time with the **Interface** control at the top of **Settings**.

<div align="center">
<picture><source srcset="assets/shot/settings-panel-800.webp 800w, assets/shot/settings-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/settings-panel.png" width="720" height="529" alt="AW Next settings" loading="lazy" decoding="async"></picture><br>
<sub>The Interface control sits beside the panel title; the search field looks through every tab</sub>
</div>

- **Simple** shows the everyday tabs: General, Appearance, Controller, Notification, Notification
  presets, Captures, Sources, Accounts, Consoles & ports, Folders, Help and What's new.
- **Advanced** adds the **Steam / GBE Fork**, **Ubisoft / Uplay R1/R2** and **Advanced** tabs, plus
  extra options in the other tabs.

Simple only hides controls. Tracking, scans and notifications work the same, and your values are
still there when you switch back. Game Health gives a short verdict in Simple and the exact files and
counts in Advanced. An existing installation upgrades to Advanced.

The search field at the top of **Settings** looks through every tab at once (`Ctrl+F` to reach it,
`Esc` to clear it). **Settings → Help** answers common questions with your own hotkey, controller and
notification setup, and **What's new**, beside it, shows the notes of every version.

## The library

**Settings → Sources** lists where achievements come from; the shield marks the official platforms.
See [Compatible sources](sources.md).

The selector between the library search and the `+` button offers six views: large cards, portrait
covers, a compact version of each, a list, and a details table with playtime and last session.

<div align="center">
<picture><source srcset="assets/shot/library-views-800.webp 800w, assets/shot/library-views.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/library-views.png" width="800" height="492" alt="The Details library view with latest achievement, last session and playtime" loading="lazy" decoding="async"></picture><br>
<sub>The Details view: latest achievement, last session and playtime for every game</sub>
</div>

**Settings → Appearance → Library tiles** sets the tile size and spacing, and what each tile shows
(name, progress bar, platform icon, health dot, buttons). For a game with no achievements, the
**"No achievements" label** setting writes those words on its tile or leaves it blank. **Perfect
games** puts a platinum halo around games at 100%.

Right-click a game to rename it, edit its playtime or add it to a collection. A name you set survives
rescans.

To act on several games, Ctrl+click or Shift+click them (Esc clears the selection), then right-click
one and choose **Reset achievements of N games…**. Each game is backed up first. Games whose unlocks
live on your store account (Steam, Epic, GOG...) are skipped, and nothing is reset while a game runs.

### Collections

Collections are your own groups of games. Right-click a game, choose **Collections**, and tick one or
create a new one. The collections button next to the installed-only toggle shows one collection at a
time, and the profile numbers follow.

<div align="center">
<img src="assets/shot/collections-flow.webp" width="800" height="493" alt="Creating a Favourites collection, adding a game to it from its right-click menu, then choosing it in the filter menu so the library and the profile totals narrow to its games" loading="lazy"><br>
<sub>Create a collection, add games from their right-click menu, then filter the library by it</sub>
</div>

<div align="center">
<picture><source srcset="assets/shot/collections-panel-800.webp 800w, assets/shot/collections-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/collections-panel.png" width="800" height="289" alt="The library filtered to a Favourites collection, with the profile numbers counting only its games" loading="lazy" decoding="async"></picture><br>
<sub>Viewing one collection: the button takes its icon and colour, and the totals count only its games</sub>
</div>

**Edit collection…** in the button's menu changes the name, colour, icon or picture, or deletes the
collection. Its games stay in the library.

<div align="center">
<picture><source srcset="assets/shot/collection-editor.webp 550w" sizes="(max-width: 700px) 100vw, 360px"><img src="screenshot/collection-editor.png" width="360" height="337" alt="The collection editor, with name, colour, icon and image" loading="lazy" decoding="async"></picture><br>
<sub>The collection editor</sub>
</div>

### Library stats

The round button beside the completion rate in the profile header opens **Library stats**:
completion, unlocked and locked counts, average per game, playtime, trophy counts and one row per
platform. The arrow beside it folds the profile header into one line.

<div align="center">
<picture><source srcset="assets/shot/stats-overview-800.webp 800w, assets/shot/stats-overview.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/stats-overview.png" width="800" height="514" alt="The Library stats panel: overall completion, unlocked and locked counts, average per game and playtime" loading="lazy" decoding="async"></picture><br>
<sub>The overview: completion, counts, average per game and playtime</sub>
</div>

**Trophies** counts a platinum for each finished game and grades your other unlocks by rarity (see
[trophy mode](notifications.md#trophy-mode)). **Platinum games** lists what you finished and when,
and **Rarest achievements** the hardest ones you hold.

<div align="center">
<picture><source srcset="assets/shot/stats-trophies-800.webp 800w, assets/shot/stats-trophies.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/stats-trophies.png" width="800" height="514" alt="The trophy counts, the platinum games, the rarest achievements and the per-platform table" loading="lazy" decoding="async"></picture><br>
<sub>Trophies, platinum games, rarest unlocks and the totals per platform</sub>
</div>

## Themes

**Settings → Appearance** colours the whole app and the in-game overlay. Pick one of the thirteen
themes, and change any colour in the editor below it: each part of the window can take a colour, a
gradient or, for the large surfaces, a picture.

Changes show at once but are not saved until you press **Save theme**: keep the name to replace that
theme, or type a new one. **Reset all** undoes your edits.

**Export theme…** saves a theme as one `.awtheme` file to share (save a built-in theme under your own
name first). **Import theme…** shows a preview before installing one, and **Delete theme** removes it.
A theme file holds only colours and pictures, so it cannot run anything. Themes made by others are in
the [theme gallery](gallery/themes/), and sharing yours is explained in
[Community galleries](community-galleries.md).

## Find games and saves

AW Next finds most games on its own. If one is missing, open **Settings → Folders**:

- **Smart Find** looks on every drive for game libraries ("Games", "Jeux", "Repacks", "Emulators"
  and the same words in other languages), the folders your launchers recorded (`D:\Epic Games`,
  `D:\XboxGames`...) and your Downloads folder, where it keeps only folders that really hold a game.
  It shows what it found and adds nothing before you agree.
- **Add a Folder** watches a folder you choose.
- **Generate configs** runs a fuller scan.

If a folder is refused, pick the folder that directly holds the save folders, the AppID folders,
`steam_settings` or the emulator settings. [Troubleshooting](troubleshooting.md#a-game-is-missing)
lists the first checks. If a game was matched to the wrong Steam game, right-click it and choose
**Set AppID manually...** (see [Set a game's AppID by hand](advanced.md#set-a-games-appid-by-hand)).

No Steam Web API key is needed: achievement lists come from public sources and are kept on your PC, so
the library works offline afterwards ([how](sources.md#steam-metadata-without-an-api-key)).

## Notifications and Game Health

**Settings → Notification** chooses how unlocks appear: **Automatic** (the default: in the game when
possible, as a Windows notification otherwise), **In-game overlay**, **Windows notification** or
**Both**. If Windows Do Not Disturb hides them while you play, turn on **Priority notifications**.
See [Notifications](notifications.md).

When one game misbehaves, its tile's **tools** button opens **Game Health**: it says whether AW Next
sees the game and its unlocks, and offers the repairs that apply (see [Game Health](game-health.md)).
To play a game again from zero, use [Reset achievements](advanced.md#reset-a-games-achievements), which
backs everything up first.

## Tray and startup

Closing the window keeps AW Next in the system tray, where it keeps watching for unlocks and playtime.
**Settings → General** decides whether it starts with Windows. To quit, use the tray menu.

## Updates and existing data

AW Next checks GitHub for new versions, never during a game. A new version shows a notification and a
button in the title bar. Click either to see what changed, then choose **Update now**, **Later** or
**Skip this version**; nothing downloads before you choose. If a game is running, the install waits
for it to close. **Settings → Check for updates** checks at once. On Linux, see
[Linux updates](linux.md#updates).

### Nightly builds

Nightlies (`X.Y.Z-nightly.N`) carry fixes and features before the next release, but are less tested.
They are on the [GitHub releases page](https://github.com/Shirowwww/Achievement-Watcher-Next/releases),
marked **Pre-release**, and in the #nightly channel of the
[Discord server](https://discord.gg/DjTMrDsXTh).

**Settings → General → Update channel** switches between **Stable** and **Nightly**. Going back to
**Stable** offers the latest release at once, and your data stays as it is.

Updating keeps everything in `%APPDATA%\Achievement Watcher Next`. On its first launch, AW Next also
imports an older install, without changing it:

| You are coming from | Imported from |
|---|---|
| Achievement Watcher 3.x | `%APPDATA%\Achievement Watcher 3.0` |
| Achievement Watcher 1.6.8 | `%APPDATA%\Achievement Watcher` |

Settings, presets, themes, covers, playtime and backups come across, and screenshots move to
`Pictures\Achievement Watcher Next` unless you chose another folder.

When you uninstall, an option (off by default) also deletes your settings and data
(`--delete-app-data` on a silent uninstall). If an update keeps failing on the same file,
**Settings → Advanced → Clear caches** deletes only files that can be downloaded again (update files,
Steam and Ubisoft achievement lists and icons, emulator repair tools); your settings, saves and
backups stay.

---

**Next:** [Compatible sources](sources.md): what AW Next can read, and what each source needs.

*Jump ahead: [Notifications](notifications.md) · [Game Health](game-health.md) ·
[Goldberg / GBE setup](emulator-setup.md) · [Troubleshooting](troubleshooting.md)*

<div align="center">

[← Documentation](README.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
