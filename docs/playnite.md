# Achievements in Playnite

The AW Next extension for [Playnite](https://playnite.link) shows, for any game in your Playnite
library, the achievements AW Next tracks for it: the count, the progress bar and the full list with
icons, unlock dates and rarity. Every source AW Next reads shows up the same way, emulated games,
console ports and RetroAchievements included. The extension only reads: it writes nothing to
Playnite's library or to the game.

## Install

1. Download `AwNextAchievements_*.pext` from the
   [latest AW Next release](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest).
2. Open the file. Playnite asks to install it, then to restart.

Playnite 10 is supported. Playnite's add-on browser does not list the extension, since its database
is closed to new entries for now, so AW Next keeps the extension current itself: a few minutes after
it starts, and at most once a day, it installs a newer version from the latest release. Close
Playnite for the update to go through, then reopen it. **Keep the Playnite extension up to date**, in
AW Next's Notifications settings, turns this off.

## Where the achievements show

- Right-click a game and pick **AW Next achievements** to open its list.
- The **AW Next** entry in Playnite's sidebar lists every game AW Next has achievements for, with its
  progress, count and last unlock. Search it by name, sort it by recent unlock, progress or name, and
  click a game to open its list. It works with any theme, Playnite's default one included.
- A theme can place the progress line or a short list in a game's details.

With AW Next running, the lists update as you unlock. When AW Next is closed, the extension reads the
library AW Next saved at its last scan and says so above the list, with the date of that scan.

## Themes made for SuccessStory

Many Playnite themes have an achievements block made for SuccessStory or Playnite Achievements. Under
**Add-ons > Extension settings > AW Next achievements > Themes**, **Use AW Next** rewrites such a theme
so the block reads AW Next instead. Every file it changes is backed up first, and **Undo** puts them
back. Restart Playnite for the change to show.

SuccessStory and Playnite Achievements fetch achievements from each store. This extension shows what
AW Next tracks, so a game AW Next reads from its save files, an emulator or a recompiled port shows
there too. The details for theme authors (slot names, bindings, what a conversion changes) are in the
[extension's README](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/playnite/README.md).

## When a game shows nothing

- The game has to be in AW Next's library with its achievements. If AW Next does not list it,
  Playnite cannot show it either: see [Troubleshooting](troubleshooting.md#a-game-is-missing).
- The surest match is the same exe on both sides: the game's play action in Playnite and its
  **Executable** in AW Next (the game's tools button, or right-click its tile). Without it, AW Next
  tries the game folder or ROM in the play action, the Steam AppID, the exe's name, then the exact
  title. When one of these fits two games, the list stays empty rather than show the wrong one.
- "AW Next is not running" means the extension reached neither AW Next nor a library it saved. It
  tries again by itself. With a websocket password set in AW Next, enter the same `user:password`
  under **Add-ons > Extension settings > AW Next achievements**.
- A portable copy of AW Next, or one started with `--user-data-dir`, keeps its data elsewhere: the
  extension then needs AW Next running to show anything.

<div align="center">

[← Documentation](README.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
