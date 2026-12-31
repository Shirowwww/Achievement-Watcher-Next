# Getting started

Install AW Next, answer the first-run guide, and your games appear with their achievements.

AW Next runs on Windows 10 and 11 and on Linux (x64). On Linux, install the AppImage as
[Linux and the Steam Deck](linux.md) explains, then come back: everything below applies, with
`~/.config/Achievement Watcher Next` in place of `%APPDATA%\Achievement Watcher Next`.

## Install

On Windows:

1. Download `Achievement.Watcher.Setup.<version>.exe` from the
   [latest release](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest).
   To keep the data beside the app, take `Achievement.Watcher.Portable.<version>.zip` instead.
2. Run the installer, then open AW Next from the Start menu.

On Linux (x64, beta):

1. Download `Achievement.Watcher.<version>.AppImage` from the same release.
2. Make it executable with `chmod +x`, then run it. It needs FUSE 2: `libfuse2t64` on Ubuntu 24.04.

Your data is kept here:

| System | Folder |
|---|---|
| Windows | `%APPDATA%\Achievement Watcher Next` (the portable build uses a `data` folder beside the app) |
| Linux | `~/.config/Achievement Watcher Next` |

> [!WARNING]
> The installer is signed with the project's own certificate (`CN=Shirow`), not a commercial one, so
> Windows SmartScreen may ask you to confirm. See
> [Antivirus or SmartScreen warning](troubleshooting.md#antivirus-or-smartscreen-warning).

## First launch

A first-run guide asks a few questions in six steps.

<div align="center">
<picture><source srcset="assets/shot/onboarding-dialog-800.webp 800w, assets/shot/onboarding-dialog-1280.webp 1280w, assets/shot/onboarding-dialog-1920.webp 1920w, assets/shot/onboarding-dialog.webp 2204w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/onboarding-dialog.png" width="720" height="474" alt="First-run guide, choosing the language and the Simple or Advanced interface"></picture><br>
<sub>The first step: the language and the Simple or Advanced interface</sub>
</div>

1. **Basics**: the language (for the interface and for game data) and the interface, Simple or
   Advanced (see below).
2. **Profile**: the name shown in the header, an optional avatar and your main Steam account.
3. **Games**: what AW Next found on this PC. Add a folder only if something is missing.
4. **Sources**: optional sign-ins. You can skip them and connect later in **Settings > Accounts**.
   Everything installed is already read, so **Fine-tune sources** stays folded.
5. **Look and alerts**: the theme and how unlocks appear, with a **Test notification** button.
6. **Ready**: a recap with a **Change** button for each choice.

<div align="center">
<picture><source srcset="assets/shot/onboarding-ready-dialog-800.webp 800w, assets/shot/onboarding-ready-dialog-1280.webp 1280w, assets/shot/onboarding-ready-dialog-1920.webp 1920w, assets/shot/onboarding-ready-dialog.webp 2204w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/onboarding-ready-dialog.png" width="720" height="474" alt="The last step of the first-run guide, with the recap and the Good to know cards" loading="lazy" decoding="async"></picture><br>
<sub>The last step: each choice with its Change button, then a few features worth knowing about</sub>
</div>

**Skip setup** keeps your answers and starts the first scan. **Settings > General** opens the guide
again.

Sign-ins live in **Settings > Accounts**. Each one is optional and adds what this PC cannot see on
its own.

<div align="center">
<picture><source srcset="assets/shot/accounts-panel-800.webp 800w, assets/shot/accounts-panel-1280.webp 1280w, assets/shot/accounts-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/accounts-panel.png" width="720" height="528" alt="Settings, Accounts: Steam, Epic Games, Xbox PC, RetroAchievements, PlayStation, Rockstar Games and EA, each in its own row" loading="lazy" decoding="async"></picture><br>
<sub>Every sign-in on one page, each optional</sub>
</div>

## Simple and Advanced

The **Interface** control at the top of **Settings** switches between the two at any time.

<div align="center">
<picture><source srcset="assets/shot/settings-panel-800.webp 800w, assets/shot/settings-panel-1280.webp 1280w, assets/shot/settings-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/settings-panel.png" width="720" height="528" alt="AW Next settings" loading="lazy" decoding="async"></picture><br>
<sub>The Interface control sits beside the panel title; the search field looks through every tab</sub>
</div>

- **Simple** shows the everyday tabs: General, Appearance, Controller, Notification, Notification
  presets, Captures, Sources, Accounts, Consoles & ports, Folders, Help and What's new.
- **Advanced** adds the **Steam / GBE Fork**, **Ubisoft / Uplay R1/R2** and **Advanced** tabs, plus
  extra options in the other tabs.

Simple only hides controls. Tracking, scans and notifications work the same, and your values are
still there when you switch back. Game Health gives a short verdict in Simple and the exact files and
counts in Advanced. An existing installation upgrades to Advanced.

### Search, help and what's new

- The search field at the top of **Settings** looks through every tab at once. `Ctrl+F` reaches it,
  `Esc` clears it.
- **Settings > Help** answers common questions with your own hotkey, controller and notification
  setup.
- **What's new**, beside it, shows the notes of every version.

<div align="center">
<picture><source srcset="assets/shot/whats-new-800.webp 800w, assets/shot/whats-new-1280.webp 1280w, assets/shot/whats-new-1920.webp 1920w, assets/shot/whats-new.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/whats-new.png" width="800" height="493" alt="Settings, What's new: a list of versions on the left and the notes of the selected version on the right, with a search field and a Stable or With nightlies switch" loading="lazy" decoding="async"></picture><br>
<sub>What's new: pick a version, or search the notes</sub>
</div>

## The library

**Settings > Sources** lists where achievements come from; the shield marks the official platforms.
See [Compatible sources](sources.md).

### Views and tiles

The selector between the library search and the `+` button offers six views: large cards, portrait
covers, a compact version of each, a list, and a details table with playtime and last session.

<div align="center">
<picture><source srcset="assets/shot/library-views-800.webp 800w, assets/shot/library-views-1280.webp 1280w, assets/shot/library-views-1920.webp 1920w, assets/shot/library-views.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/library-views.png" width="800" height="493" alt="The Details library view with latest achievement, last session and playtime" loading="lazy" decoding="async"></picture><br>
<sub>The Details view: latest achievement, last session and playtime for every game</sub>
</div>

**Settings > Appearance > Library tiles** sets:

- the tile size and spacing;
- what each tile shows (name, progress bar, platform icon, health dot, buttons);
- **Icons on the artwork**: moves the platform icon, the health dot and the ownership mark onto the
  cover, always or only on the tile under the mouse;
- **"No achievements" label**: for a game with no achievements, writes those words on its tile or
  leaves it blank;
- **Perfect games**: a platinum halo around games at 100%.

### Filter the library

The collections button next to the installed-only toggle opens a menu that narrows the library: one
collection, a progress level or a platform.

When some games have an orange or red health dot, the menu also offers **Needs attention**. It
lists only those games, so you can open [Game Health](game-health.md) on each one and repair it. The
entry goes away once every game is fixed.

**Muted** lists the games whose notifications you turned off (right-click >
**Game settings > Show notifications**). Their tile carries a crossed-out bell.

<div align="center">
<picture><source srcset="assets/shot/library-filter-menu-800.webp 800w, assets/shot/library-filter-menu.webp 1080w" sizes="(max-width: 700px) 100vw, 420px"><img src="screenshot/library-filter-menu.png" width="420" height="519" alt="The library filter menu: All games, a Favourites collection, New collection, then Progress filters (Not started, In progress, Almost done, 100%, 100% base game) and Platform filters" loading="lazy" decoding="async"></picture><br>
<sub>The filter menu: collections, progress and platform</sub>
</div>

### A game's page

Click a game to open its page. The overview shows its details, your playtime and buttons for
**Play**, its achievements, **Game health** and its settings.

<div align="center">
<picture><source srcset="assets/shot/game-page-800.webp 800w, assets/shot/game-page-1280.webp 1280w, assets/shot/game-page-1920.webp 1920w, assets/shot/game-page.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/game-page.png" width="800" height="493" alt="A game's page: Play, Achievements 31 / 49, Trailer, Cover and Game health buttons, the game's description, trailers and screenshots, and the playtime card" loading="lazy" decoding="async"></picture><br>
<sub>The overview of a game: details, media and your playtime</sub>
</div>

The achievement list can be searched and filtered: **All**, **Unlocked**, **Locked** or
**In progress**.

<div align="center">
<picture><source srcset="assets/shot/game-page-achievements-800.webp 800w, assets/shot/game-page-achievements-1280.webp 1280w, assets/shot/game-page-achievements-1920.webp 1920w, assets/shot/game-page-achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/game-page-achievements.png" width="800" height="493" alt="A game's achievement list filtered to Locked, each achievement with its icon, description and the share of players who have it" loading="lazy" decoding="async"></picture><br>
<sub>The achievement list, here showing only what is still locked</sub>
</div>

### Rename, edit, reset

- Right-click a game to rename it, edit its playtime or add it to a collection. A name you set
  survives rescans.
- To act on several games, Ctrl+click or Shift+click them (`Esc` clears the selection), then
  right-click one and choose **Reset achievements of N games…**. Each game is backed up first.
  Games whose unlocks live on your store account (Steam, Epic, GOG...) are skipped, and nothing is
  reset while a game runs.

### Collections

Collections are your own groups of games.

1. Right-click a game and choose **Collections**.
2. Tick a collection, or create a new one.
3. Open the collections button next to the installed-only toggle to show one collection at a time.
   The profile numbers follow.

<div align="center">
<img src="assets/shot/collections-flow.webp" width="800" height="493" alt="Creating a Favourites collection, adding a game to it from its right-click menu, then choosing it in the filter menu so the library and the profile totals narrow to its games" loading="lazy"><br>
<sub>Create a collection, add games from their right-click menu, then filter the library by it</sub>
</div>

<div align="center">
<picture><source srcset="assets/shot/collections-panel-800.webp 800w, assets/shot/collections-panel-1280.webp 1280w, assets/shot/collections-panel-1920.webp 1920w, assets/shot/collections-panel.webp 2568w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/collections-panel.png" width="800" height="279" alt="The library filtered to a Favourites collection, with the profile numbers counting only its games" loading="lazy" decoding="async"></picture><br>
<sub>Viewing one collection: the button takes its icon and colour, and the totals count only its games</sub>
</div>

**Edit collection…** in the button's menu changes the name, colour, icon or picture, or deletes the
collection. Its games stay in the library.

<div align="center">
<picture><source srcset="assets/shot/collection-editor.webp 860w" sizes="(max-width: 700px) 100vw, 360px"><img src="screenshot/collection-editor.png" width="360" height="403" alt="The collection editor, with name, colour, icon and image" loading="lazy" decoding="async"></picture><br>
<sub>The collection editor</sub>
</div>

### Library stats

The round button beside the completion rate in the profile header opens **Library stats**. The arrow
beside it folds the profile header into one line.

<div align="center">
<picture><source srcset="assets/shot/stats-overview-800.webp 800w, assets/shot/stats-overview-1280.webp 1280w, assets/shot/stats-overview.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/stats-overview.png" width="800" height="512" alt="The Library stats panel: overall completion, unlocked and locked counts, average per game and playtime" loading="lazy" decoding="async"></picture><br>
<sub>The overview: completion, counts, average per game and playtime</sub>
</div>

- **Trophies** counts a platinum for each finished game and grades your other unlocks by rarity (see
  [trophy mode](notifications.md#trophy-mode)).
- **Platinum games** lists what you finished and when.
- **Rarest achievements** lists the hardest ones you hold.
- **PlayStation trophies earned** counts the platinum, gold, silver and bronze trophies of your
  PlayStation games and of the games linked to a PlayStation list.
- The **Platform** list at the top, shown when the library has more than one, limits every figure to
  one platform.

<div align="center">
<picture><source srcset="assets/shot/stats-trophies-800.webp 800w, assets/shot/stats-trophies-1280.webp 1280w, assets/shot/stats-trophies.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/stats-trophies.png" width="800" height="512" alt="The trophy counts by grade, the platinum games and the rarest achievements" loading="lazy" decoding="async"></picture><br>
<sub>Trophies, platinum games and your rarest unlocks</sub>
</div>

At the bottom, **By platform** gives one row per platform.

<div align="center">
<picture><source srcset="assets/shot/stats-platforms-800.webp 800w, assets/shot/stats-platforms-1280.webp 1280w, assets/shot/stats-platforms.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/stats-platforms.png" width="800" height="512" alt="The By platform table: games, perfect games, unlocked achievements and overall completion for each platform" loading="lazy" decoding="async"></picture><br>
<sub>Games, perfect games and completion for each platform</sub>
</div>

## Themes

**Settings > Appearance** colours the whole app and the in-game overlay.

1. Pick one of the thirteen themes.
2. Change any colour in the editor below it. Each part of the window can take a colour, a gradient
   or, for the large surfaces, a picture. Changes show at once.
3. Press **Save theme**. Keep the name to replace that theme, or type a new one. **Reset all** undoes
   your edits.

To share themes:

- **Export theme…** saves a theme as one `.awtheme` file. Save a built-in theme under your own name
  first.
- **Import theme…** shows a preview before installing one. **Delete theme** removes it.
- A theme file holds only colours and pictures, so it cannot run anything.

Themes made by others are in the [theme gallery](gallery/themes/) (**Theme gallery** opens it), and
**Publish to the gallery…** sends yours; the rules are in [Community galleries](community-galleries.md).

## Find games and saves

AW Next finds most games on its own. If one is missing, open **Settings > Folders**:

- **Smart Find** looks on every drive for game libraries ("Games", "Jeux", "Repacks", "Emulators"
  and the same words in other languages), the folders your launchers recorded (`D:\Epic Games`,
  `D:\XboxGames`...) and your Downloads folder, where it keeps only folders that really hold a game.
  It shows what it found and adds nothing before you agree.
- **Add a Library Folder** takes a folder that holds installed games, **Add a Folder** one that holds
  saves.
- **Generate configs** runs a fuller scan.

If a folder is refused, pick the folder that directly holds the save folders, the AppID folders,
`steam_settings` or the emulator settings. [Troubleshooting](troubleshooting.md#a-game-is-missing)
lists the first checks.

If a game was matched to the wrong Steam game, right-click it and choose **Set AppID manually...**
(see [Set a game's AppID by hand](advanced.md#set-a-games-appid-by-hand)).

No Steam Web API key is needed: achievement lists come from public sources and are kept on your PC, so
the library works offline afterwards ([how](sources.md#steam-metadata-without-an-api-key)).

## Notifications and Game Health

**Settings > Notification** chooses how unlocks appear:

- **Automatic** (the default): in the game when possible, as a Windows notification otherwise;
- **In-game overlay**;
- **Windows notification**;
- **Both**.

If Windows Do Not Disturb hides them while you play, turn on **Priority notifications**. See
[Notifications](notifications.md).

When one game misbehaves, its tile's **tools** button opens **Game Health**. It says whether AW Next
sees the game and its unlocks, and offers the repairs that apply (see [Game Health](game-health.md)).

To play a game again from zero, use [Reset achievements](advanced.md#reset-a-games-achievements), which
backs everything up first.

## Tray and startup

Closing the window keeps AW Next in the system tray, where it keeps watching for unlocks and playtime.

- **Settings > General** decides whether it starts with Windows.
- To quit, use the tray menu.

## Updates and existing data

AW Next checks GitHub for new versions, never during a game.

1. A new version shows a notification and a button in the title bar.
2. Click either to see what changed.
3. Choose **Update now**, **Later** or **Skip this version**. Nothing downloads before you choose.

If a game is running, the install waits for it to close. **Settings > Check for updates** checks at
once. On Linux, see [Linux updates](linux.md#updates).

### Nightly builds

Nightlies (`X.Y.Z-nightly.N`) carry fixes and features before the next release, but are less tested.
They are on the [GitHub releases page](https://github.com/Shirowwww/Achievement-Watcher-Next/releases),
marked **Pre-release**, and in the #nightly channel of the
[Discord server](https://discord.gg/DjTMrDsXTh).

**Settings > General > Update channel** switches between **Stable** and **Nightly**. Going back to
**Stable** offers the latest release at once, and your data stays as it is.

### Coming from an older version

Updating keeps everything in `%APPDATA%\Achievement Watcher Next`. On its first launch, AW Next also
imports an older install, without changing it:

| You are coming from | Imported from |
|---|---|
| Achievement Watcher 3.x | `%APPDATA%\Achievement Watcher 3.0` |
| Achievement Watcher 1.6.8 | `%APPDATA%\Achievement Watcher` |

Settings, presets, themes, covers, playtime and backups come across, and screenshots move to
`Pictures\Achievement Watcher Next` unless you chose another folder.

### Uninstall and caches

- When you uninstall, an option (off by default) also deletes your settings and data
  (`--delete-app-data` on a silent uninstall).
- If an update keeps failing on the same file, **Settings > Advanced > Clear caches** deletes only
  files that can be downloaded again (update files, Steam and Ubisoft achievement lists and icons,
  emulator repair tools). Your settings, saves and backups stay.

---

*Jump ahead: [Notifications](notifications.md) · [Game Health](game-health.md) ·
[Goldberg / GBE setup](emulator-setup.md) · [Troubleshooting](troubleshooting.md)*

<div align="center">

[← Documentation](README.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
