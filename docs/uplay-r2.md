# Goldberg Uplay setup (R1 and R2)

Some Ubisoft games run through the Goldberg Uplay loader instead of Ubisoft Connect. AW Next can set
up that loader so their achievements are recorded. It never touches games installed with the official
Ubisoft Connect.

There are two kinds of loader: **R2** for games from about 2019 onward, **R1** for older ones. AW Next
works out which one a game uses and repairs that one.

> [!WARNING]
> The repair changes game files. Use it only with games you own.

## Repair a game

1. Add the game's library under **Settings > Folders** and let it scan.
2. Open the game's **Game Health** panel and read **Diagnose Uplay R1/R2 setup**.
3. Run **Apply the Ubisoft achievement fix**, then launch the game once.

Every file the repair changes is backed up first under `<game>\.aw-backups\`, and put back if the
repair fails.

**Settings > Ubisoft / Uplay R1/R2** (Advanced mode) has the same tools for many games at once:

<div align="center">
<picture><source srcset="assets/shot/uplay-r2-panel-800.webp 800w, assets/shot/uplay-r2-panel-1280.webp 1280w, assets/shot/uplay-r2-panel.webp 1484w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/uplay-r2-panel.png" width="720" height="535" alt="Settings - Ubisoft / Uplay R2"></picture><br>
<sub>The loader files are checked before any game is touched</sub>
</div>

- **Automatically fix newly detected games**: the same switch as in Steam / GBE Fork. Off by default.
- **Repair detected Uplay R1/R2 games**: repairs every detected game in one go, after you confirm.
- **Import or replace DLLs** / **Restore integrated DLLs**: use your own loader, or go back to the
  one AW Next ships. Your own file must be a working Uplay loader of the right type.

## Linking an unmapped game to its Steam release

AW Next uses the Steam release of a Ubisoft game to name its achievements, and finds it on its own
for most games. When it cannot, right-click the game and choose **Identify the game (Steam AppID)**.
A pairing it cannot confirm is refused, since a wrong one would give the game another game's list.
Opening the game's achievements page in Ubisoft Connect once can help for some titles, such as
Brawlhalla or The Crew 2.

## A game that never asks for an achievement

Some games (Avatar: Frontiers of Pandora, for example) think they are signed out and never ask for
achievements, so nothing is recorded even though the setup looks right. When Game Health sees this,
it offers **Enable achievements offline**. This adds a placeholder key beside the game: no account is
involved and nothing is sent anywhere. It is never added on its own, because it can break some games.

**Launch the game once after turning it on.** **Turn offline achievements off** removes the key.
This applies to R2 loaders only.

## The achievement proxy

Some releases cannot take the Ubisoft fix: a RELOADED copy whose Uplay loader only passes every call
on to the crack, a game that checks its loader's signature, or a setup the fix leaves broken. For
those, AW Next can set up an achievement proxy, based on Mofi's
[Ubisoft_Ach_Hub](https://github.com/Mofi317/Ubisoft_Ach_Hub). The game's own loader keeps running:
the proxy sits in front of it and copies each achievement the game earns to where AW Next reads it.

1. Turn on **Settings > Ubisoft / Uplay R1/R2 > Achievement proxy**. It is off by default.
2. Open the game's **Game Health** panel and choose **Set up the achievement proxy**. AW Next picks
   the right version for the game and downloads it once.
3. Launch the game and unlock an achievement.

**Remove the achievement proxy**, in Game Health or the game's menu, puts the original files back
exactly. If the game no longer starts with the proxy, remove it.

## Achievements remain at 0%

- Run **Diagnose Uplay R1/R2 setup** again after a game update, since updates often undo the repair.
- Keep **Diagnostic logging** on (the default) in **Settings > Ubisoft / Uplay R1/R2**. The loader
  then writes `upc_r2.log` (or `upc_r1.log`) beside its DLL, which Game Health reads to tell what the
  game asked for.
- Check `%APPDATA%\Achievement Watcher Next\logs\parser.log`.

If your antivirus removes a loader file, Game Health reports it and offers to allow the folder and put
the files back. See [the emulator files are flagged](troubleshooting.md#the-emulator-files-are-flagged).

The technical details are in the [Uplay R1/R2 reference](uplay-reference.md).

<div align="center">

[← Documentation](README.md) · [Troubleshooting](troubleshooting.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
