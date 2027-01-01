# Advanced tools

These tools are in **Settings > Advanced** or in a game's right-click menu. The Advanced tab shows
only in **Advanced** mode: switch the **Interface** control at the top of Settings if you do not see
it. Nothing is lost by switching back.

<div align="center">
<picture><source srcset="assets/shot/advanced-panel-800.webp 800w, assets/shot/advanced-panel-1280.webp 1280w, assets/shot/advanced-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/advanced-panel.png" width="720" height="528" alt="Settings - Advanced, setup and maintenance"></picture><br>
<sub>Setup &amp; maintenance; the other sections fold away below it</sub>
</div>

## Setup and maintenance

| Tool | What it does |
|---|---|
| **Repair game data** | Completes the achievement list, icons and emulator settings of every game in **Needs attention**. Never replaces a crack or emulator DLL. |
| **Fix all detected games** | Runs the matching repair (Steam/GBE Fork or Ubisoft/Uplay R2) on every compatible game whose folder is known, including games already set up. |
| **Clear caches** | Deletes only files that can be downloaded again: updates, achievement lists, icons and emulator tools. Your settings, saves and backups are never touched. Try it first when an update keeps failing. |
| **Recheck achievement lists** | Looks for achievements a game update added. This runs every 3 days on its own; the button does it now. |
| **Automatic achievement data updates** | On by default. Turn it off only if you maintain the `steam_cache` files yourself. |

Other settings moved out of this tab: **Disable hardware acceleration** and **Removed games** are in
**Settings > General**, and **Main Steam Account** is in **Settings > Accounts**. The emulator repair
settings have their own tabs, **Steam / GBE Fork** and **Ubisoft / Uplay R1/R2** (Advanced mode).

## Diagnostics

<div align="center">
<picture><source srcset="assets/shot/diagnostics-panel-800.webp 800w, assets/shot/diagnostics-panel-1280.webp 1280w, assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/diagnostics-panel.png" width="720" height="528" alt="Settings - Advanced, diagnostics" loading="lazy" decoding="async"></picture><br>
<sub>Versions, and one click to the logs and data folders</sub>
</div>

The Diagnostics card shows the app's versions and opens the logs folder or the data folder.
**Export logs (.zip)** puts every log in one file, with your user name and any key, token or password
masked. Attach it to a bug report; see
[Troubleshooting](troubleshooting.md#open-logs-and-local-data).

## Profile backup

<div align="center">
<picture><source srcset="assets/shot/profile-backup-panel-800.webp 800w, assets/shot/profile-backup-panel-1280.webp 1280w, assets/shot/profile-backup-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/profile-backup-panel.png" width="720" height="528" alt="Settings - Advanced, profile backup" loading="lazy" decoding="async"></picture><br>
<sub>Export profile and Restore profile, under Settings → Advanced</sub>
</div>

**Export profile…** saves your settings, library choices, presets, themes, covers, backgrounds, GBE
restore points and playtime in one `.awbackup` file, for a reinstall or a new PC. Sign-ins are never
saved: sign in again in **Settings > Accounts** afterwards. **Restore profile…** checks the whole file,
then applies it at the next start. If the restore fails, everything is put back.

**Include undo copies** (on by default) keeps the copies that undo an emulator fix or an achievement
reset. Turn it off for a smaller file; a restore then leaves the copies already on the PC alone.

**Include emulator saves** (off by default) adds what the PC emulators keep: your achievements, and the
game saves some games store with them (GSE Saves, Goldberg, CODEX, RUNE, OnlineFix, EMPRESS...). A
restore puts them back in the same folders, except for a game whose save is newer on this PC, which
stays as it is. The file can become large, since some games keep hundreds of megabytes there. Saves
kept anywhere else, in Documents or in the game's own folder for example, are not included: a tool
like [Ludusavi](https://github.com/mtkennerly/ludusavi) covers those.

**Automatic backups** writes the same file on a schedule: every day, every week or every few hours,
at the time you pick, into a folder you choose. **Backups kept** (7 by default) deletes the oldest
automatic files, never one you exported yourself. **Wait while a game runs** holds a backup until the
game closes, and **Back up now** makes one at once. The line below says when the last one ran and
when the next one is due.

## Game saves

**Back up when a game closes** (off by default, in Settings > Advanced > Game saves) backs up the saves of the
PC game you just closed, wherever it keeps them. It needs [Ludusavi](https://github.com/mtkennerly/ludusavi),
a free tool you install yourself: AW Next finds it if it came from WinGet, Scoop, Cargo or Flatpak, and
**Choose…** points to the file you downloaded. Open Ludusavi once first, so it finds your game folders. Where
backups go, how many are kept and how to restore one are all set there. The last result shows under the
setting. Console games are skipped, because their saves belong to the emulator.

## Reset a game's achievements

Open the game's menu, with the gear on its page or a right-click, then choose **Reset achievements…**.
Every achievement goes back to locked so you can play the game again, and is announced as new when you
earn it.

<div align="center">
<picture><source srcset="assets/shot/achievements-800.webp 800w, assets/shot/achievements-1280.webp 1280w, assets/shot/achievements-1920.webp 1920w, assets/shot/achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/achievements.png" width="800" height="493" alt="A game page with the gear that opens its menu" loading="lazy" decoding="async"></picture><br>
<sub>The gear beside the completion count opens the game's menu</sub>
</div>

The confirmation lists the files first, and each one is backed up to
`%APPDATA%\Achievement Watcher Next\backups\achievements\<appid>\<date>\`. A file that cannot be backed
up is left alone. Progress counters (`stats.ini`, `stats.bin` and similar) are reset too.

| Source | Reset |
|---|---|
| Steam emulators (Goldberg / GBE and similar, Goldberg SocialClub, Uplay R2) | Yes |
| RPCS3, ShadPS4, KytyPS5, Xenia | Yes; the trophy or achievement list itself is kept |
| Switch emulators, TrophyNX, Greeny, Xbox 360 profiles, most PC ports | **No.** AW Next only reads the game's save or the console. |
| Steam, GOG Galaxy, Ubisoft Connect, EA, Epic, Xbox | **No.** Your account keeps these unlocks; only the account can clear them. |

**Restore an achievement backup**, in the same menu, undoes a reset.

## Re-lock a single achievement

Right-click an unlocked achievement and choose **Re-lock this achievement** to earn that one again.
The files are backed up first, as for a reset. Close the game before: an emulator writes its unlocks
back when the game exits, which would undo the change, so AW Next refuses while the game runs.

It works with the text saves of the Steam emulators (Goldberg and GSE, CODEX, RUNE, OnlineFix, RLD!,
3DM, ALI213, TENOKE, Hoodlum, RAZOR1911, CreamAPI), UniverseLAN, Nemirtingas, Uplay R1 and R2,
GreenLuma and LumaPlay, and with RPCS3, ShadPS4, Xenia, KytyPS5, the Xbox 360 ports and XLLN. For
SmartSteamEmu and SKIDROW saves, use **Reset achievements…**.

## Hide, remove or clear a game

| Entry | What happens | How to undo it |
|---|---|---|
| **Hide from view** | The game leaves the library views and stats, but is still tracked and still notifies. | In the Collections menu, open **Hidden**, right-click the game and pick **Show again**. |
| **Remove from AW Next** | The scan skips it. Meant for tools and folders that are not games. | **Settings > General > Removed games**, at the bottom. |
| **Clear this game's data…** | Erases everything AW Next keeps about the game: achievement saves (backed up first), playtime, cache, per-game settings and the emulator settings AW Next wrote. | Nothing to undo: the next scan finds it as a new game. |

## Renaming a game

**Game settings > Rename…** in the right-click menu changes the name a game is shown under,
including in notifications and in the screenshot and clip folders. Search still finds the original
name. **Restore the original name** goes back. **Game settings > Sort as…** changes only where the
game sorts, for example "The Witcher 3" under W.

**Settings > General > Game titles in my language**, on by default, shows Steam games under their
title in your achievement language. A name you set yourself always wins.

## Editing a game's playtime

**Achievements & playtime > Edit playtime…** in the right-click menu replaces a game's total playtime.
Type hours (`12.5`) or hours and minutes (`12h30` or `12:30`). Later sessions add to it. A game you own
on Steam never goes below the playtime Steam reports.

## A different achievement language for one game

**Game settings > Achievement language** in the right-click menu shows one game's achievements and
notifications in another language. **Same as the app** goes back.

## Add a game manually

The `+` beside the library search adds a game from its title and executable, with an optional
platform and Steam AppID. Use it for a game nothing detects. It can be launched and counts playtime;
without achievements it shows **No achievements** and stays out of the completion stats. Adding the
AppID later brings its achievements.

## Set a game's AppID by hand

When a folder name fits several Steam games and the wrong one was picked, right-click the game and
choose **Set AppID manually…**. The choice is kept for that folder and written to `steam_appid.txt`;
**Clear the manual AppID override** undoes it. Game Health's **Correct the game ID file** does the
same from the panel.

## Mark an achievement as unlocked

An achievement no source can see (earned before you set AW Next up, or never saved by an emulator)
can be marked with **Mark as manually unlocked** in its right-click menu. **Mark as unlocked on…**
asks for the date and time first, and **Change unlock date…** corrects it later. **Clear manual
unlock** undoes it. A reset clears it too.

## Steps under an achievement

A long achievement can be split into steps you write and tick yourself. Hover it and open **Steps**,
or right-click it and choose **Add steps**, then type a step and press Enter. The steps only fill the
achievement's bar; the unlock still comes from the game. The overlay shows them too. **Steps** in the
game's header exports the list to share it, or imports one.
**Browse shared steps** in the same menu lists the sets other players sent to the
[steps gallery](gallery/steps/) for this game and imports the one you pick; **Share these steps** sends
yours there from the app, with a name, a description and a credit.

## Emulator and repair tools

Emulator repairs are in the **Steam / GBE Fork** and **Ubisoft / Uplay R1/R2** tabs and in each
game's **Emulator & tools** menu. With **Check for GBE Fork updates** on, the GBE Fork build AW Next
downloaded is kept up to date in the background, checked at most once a day. The guides:

- [Goldberg / GBE setup](emulator-setup.md) - diagnose and repair an emulated Steam game
- [Uplay setup, R1 and R2](uplay-r2.md) - the Ubisoft equivalent
- [Goldberg / GBE reference](goldberg-gbe.md) - file formats and detection rules

**Remove AW Next's emulator configuration** undoes only what AW Next wrote to a game's
`configs.user.ini`, never your own values, and shows what it will remove first.

**Apply the GOG achievement fix (UniverseLAN)…** appears for a GOG game that ships a Galaxy dll. It
installs the matching UniverseLAN build and keeps the original dll as a backup.

**Undo the emulator switch** in [Game Health](game-health.md#the-repairs) puts the game's original
files back after a repair replaced them.

> [!WARNING]
> Repairs make backups, but they still change game files. Use them only with games you own.

<div align="center">

[← Documentation](README.md) · [Troubleshooting](troubleshooting.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
