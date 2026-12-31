# Game Health

When a game misbehaves, open its **Game Health** panel first. It says whether AW Next can see the
game, read its achievements and announce its unlocks, and offers only the repairs that apply.

Open it with the **tools** button in the top-right corner of a game tile, or from the game's
right-click menu. It has three tabs: **Health**, **Executable** (the program to watch while you
play) and **Notification** (the game's own popup preset, position, sound and scale, see
[Per-game behavior](notifications.md#per-game-behavior)).

<div align="center">
<picture><source srcset="assets/shot/game-health-800.webp 800w, assets/shot/game-health-1280.webp 1280w, assets/shot/game-health.webp 1444w" sizes="(max-width: 700px) 100vw, 620px"><img src="screenshot/game-health.png" width="620" height="559" alt="Game Health panel showing a Needs attention state, its checks and the repairs that apply"></picture><br>
<sub>One state, the reason for it, the checks behind it, and the repairs that apply</sub>
</div>

## The states

| State | What it means |
|---|---|
| **Ready** | The game is found, its achievements are known, and AW Next is watching for unlocks. |
| **Needs attention** | The game works, but part of its setup is incomplete. The checks show which part. |
| **Not tracking** | No unlock can be recorded: the game cannot be found, has no achievement list, or lacks the emulator that saves its unlocks. |
| **Playtime only** | A game you added by hand: AW Next counts its playtime, but nothing on this PC saves its unlocks yet. Grey, because nothing is broken. Set up a source and it changes. |

The sentence under the state gives the cause, and a repair button fixes exactly that.
**Simple** mode words it plainly; **Advanced** adds exact counts and the watched program.
**Technical details**, at the bottom, holds every raw value: press **Copy** for a bug report.

Some games save nothing offline, whatever the setup: Halo: Campaign Evolved and The Crew Motorfest
get their achievements from the publisher's servers. Their panel says so.

An offline copy of Red Dead Redemption or Red Dead Redemption 2 is a special case: only a mod can record
its achievements. After an hour of play with nothing recorded, the panel names it. See
[Compatible sources](sources.md#steam-compatible-saves).

## The checks

| Check | What it answers | Usual fix |
|---|---|---|
| **Game files** | Is the game's folder still there? | **Locate the game** |
| **Executable** | Which program is watched while you play? | **Locate the game** |
| **Game identity** | Which game was it matched to? (Advanced mode) | **Correct the game ID file** or **Set AppID manually** |
| **Achievement data** | Is the achievement list there, complete and up to date? | **Rewrite the achievement data** |
| **Emulator setup** | Does a game that needs a Steam emulator have one, and which one? For a Ubisoft game, is the Uplay loader working? | **Install the emulator file**, **Switch to the supported emulator**, **Fill in the achievement list**, **Complete the emulator settings** or **Repair Ubisoft achievement support** |
| **Emulator files** | Shown only when something is wrong with a Steam emulator setup. Is the program you chose inside the folder AW Next checks? Is the `steam_api.dll` or `steam_api64.dll` the game loads there, not empty, and of the game's bitness (32 or 64)? Is the account name AW Next wrote still in the emulator settings? | **Locate the game**, **Install the emulator file** or **Complete the emulator settings** |
| **Progress** | Has any unlock or save been found yet? | Play the game and unlock something |
| **Progress counters** | For games that count toward an achievement (CODEX/RUNE style), are the counters known? | **Fetch progress counters** |
| **Game launch detection** | Does AW Next notice when the game starts? | **Watch this game** |
| **Notifications** | How was the last notification delivered, and why? | **Send a test notification** |

## The repairs

The panel offers only the repairs that can fix this game. Each says what it will change and where the
old files are kept. Nothing is changed without a backup or your confirmation, and a repair that fails
halfway puts every file back.

| Repair | What it does |
|---|---|
| **Locate the game** | Lets you pick the program to watch. |
| **Open the game folder** | Opens the folder in Explorer. |
| **Rewrite the achievement data** | Rewrites only `achievements.json`, `stats.json` and missing icons, after copying them to `.aw-backups` in `steam_settings`. |
| **Complete the emulator settings** | Adds only the emulator settings files the game is missing (`steam_appid.txt`, `configs.main.ini`, `configs.user.ini`, and `configs.app.ini` when [Manage DLC ownership](goldberg-gbe.md) is on). It asks before replacing an account name. |
| **Install the emulator file** | Downloads the supported emulator into the game folder and keeps the replaced file as `.bak`. |
| **Switch to the supported emulator** | For a game whose crack recorded nothing: installs the supported emulator in its place and sets it up, so the game can be played right away. The game keeps the Steam ID its saves are under, and a copy of the saves goes into the backup when they are found. Needs the game's Steam AppID. |
| **Undo the emulator switch** | Puts the game's own files back after one of the two repairs above. |
| **Fill in the achievement list** | For a RUNE game whose `achievements.ini` misses achievements (empty, or holding only the ones RUNE learnt through a stat): adds the missing ones, locked, and keeps what is already there. The crack stays as it is. Close the game first, since RUNE rewrites the file when it exits. With **Automatically fix newly detected games** on, the scan does this by itself while no game runs. |
| **Undo the last repair** | Puts back the files of the last change AW Next made in the game folder. If a file is in use (often because the game runs), nothing changes and you can try again. |
| **Correct the game ID file** | Rewrites `steam_appid.txt` with the right AppID, suggesting AW Next's match, and keeps the old file. |
| **Fetch progress counters** | Asks Steam which counter drives each achievement. Writes nothing in the game folder. |
| **Repair Ubisoft achievement support** | Rewrites a Ubisoft game's loader settings, with every file backed up. See [Uplay setup](uplay-r2.md). |
| **Enable achievements offline** | For a Ubisoft game that never asks for achievements because it thinks it is signed out. Press it again to remove it. See [Uplay setup](uplay-r2.md#a-game-that-never-asks-for-an-achievement). |
| **Apply the GOG achievement fix** | For a GOG game with nothing recording its achievements, or set up with a Steam emulator, which it never uses: installs UniverseLAN, the same fix as in the right-click menu, and keeps the original Galaxy dll. Copy your game saves somewhere safe first. |
| **Open the mod's page** | Opens the page of the mod that records this game's achievements. AW Next downloads nothing. |
| **Watch this game** | Adds the game to the background tracker, so playtime and unlocks are recorded. |
| **Unmute progress notifications** | Turns progress notifications back on for a game you muted. |
| **Send a test notification** | Sends a notification with this game's name and artwork, the way a real one would go. |

> [!IMPORTANT]
> A game ID mismatch is not always a fault: if the emulator was set up that way on purpose, leave it.
> **Set AppID manually** (right-click) fixes a folder-name mismatch for good. See
> [Goldberg / GBE setup](emulator-setup.md#set-appid-manually).

## Common states and what to do

| The panel says | What to do |
|---|---|
| *No achievement list could be found* | The game has no achievements, or its source is off. Check **Settings > Sources**. |
| *This game needs a Steam emulator and none is set up* | Use **Apply emulator fix…** in the right-click menu. See [Goldberg / GBE setup](emulator-setup.md). |
| *The emulator file that reads it is missing* | **Install the emulator file**. |
| *The achievement list doesn't match what the game will look for* | **Rewrite the achievement data**. This usually follows a repack update. |
| *ColdClient serves this game, but…* | `ColdClientLoader.ini` points at a missing file or another game. Fix that file; AW Next only reads it. Then **Play through the ColdClient loader** makes Play start the loader. |
| *The chosen game program is not inside the folder AW Next checks* | You probably picked the wrong folder. **Locate the game** again from the folder that holds the game program. |
| *steam_api64.dll is empty, damaged, or the wrong bitness* | An antivirus or a bad download may have damaged the file. **Install the emulator file** replaces it and keeps the old one as `.bak`. |
| *This game loads steam_api64.dll but only the 32-bit one (or none) is in its folder* | The emulator file is of the wrong bitness or in the wrong folder. AW Next offers no button here: copy the right file beside the game program, or use **Switch to the supported emulator** if offered. |
| *The account name AW Next sets up is missing* | **Complete the emulator settings** writes it again. Shown only for a setup AW Next wrote itself. |
| *The Epic emulator still has the sample AppId* | Put the game's Epic id in `NemirtingasEpicEmu.json`. |
| *No achievement progress has been found yet* | Normal before you play. Launch the game and unlock something. |
| *AW Next isn't watching this game while it runs* | **Watch this game**. |
| *The last notification could not be sent* | Send a test, then see [Notifications](notifications.md#if-a-test-or-unlock-does-not-appear). |
| *Windows hid the last notification during the game* | Turn on [Priority notifications](notifications.md#priority-windows-notifications), or use Automatic or In-game overlay. |
| *Working - Windows fallback active* | Not a fault: see [how Automatic decides](notifications.md#how-automatic-decides). |
| *The game has never asked for an achievement* | **Enable achievements offline**, then launch the game once. Nothing is sent anywhere. |
| *Served by ALI213, OnlineFix, GBE Fork…* | The emulator that really runs the game. A Ubisoft game served this way needs no Uplay repair. On a VOICES38 release (`steam_api64.v38`), never install the emulator. With online-fix, an achievement fix may stop online play. |
| *Only some icons are missing* / *Progress or stat definitions missing or outdated* | **Rewrite the achievement data**. |
| *Optional settings not written* | A note, not a fault. **Complete the emulator settings** adds them if you want. |
| *The account name or language comes from … `GSE Saves\settings`* | Information only. Nothing to fix. |
| *Watching X, not Y* | The tracker follows another program than the one set. **Watch this game**. *Watching X, started by Y* is fine: Y is a launcher. |
| *No achievement source set up* | Apply an emulator fix, or add the folder where the game saves its achievements. |
| *Served by RUNE, its achievement list is empty* | Some games check RUNE's list before unlocking anything and stop when it is empty. **Fill in the achievement list**, then play again. |
| *Run for over an hour and not one achievement recorded* | The crack probably never saves achievements. Use **Switch to the supported emulator** if offered; otherwise check that the game starts from its own folder. |
| *This is the GOG version of the game* | It sends its achievements to GOG Galaxy, so a Steam emulator records nothing. Copy your saves, then **Apply the GOG achievement fix**. |
| *A copy of Red Dead Redemption that is not signed in to Rockstar* | Install the mod named in [Compatible sources](sources.md#steam-compatible-saves). |
| *Game ID file*, with a Steam shortcut to this game | **Complete the emulator settings** writes the missing `steam_appid.txt` beside the program the shortcut starts. |

<div align="center">

[← Documentation](README.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
