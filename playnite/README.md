# AW Next achievements for Playnite

A [Playnite](https://playnite.link) extension that shows, for any game in your Playnite library, the
achievements AW Next tracks for it: the count, the progress bar and the list with icons, unlock dates
and rarity. It asks AW Next on its local feed (`ws://127.0.0.1:8082`) and refreshes as unlocks come
in. Nothing is written to Playnite's library or to the game.

With AW Next running and its websocket feed on (the default), the list is live. When AW Next is
closed, the extension reads the library AW Next saved at its last scan, in
`%AppData%\Achievement Watcher Next`, and says so above the list with the date of that scan: unlocks
made since then show once AW Next runs again. It only reads those files, never writes them. A
portable copy of AW Next, or one started with `--user-data-dir`, keeps its data elsewhere and is not
read this way. Playnite 10.x is supported; the extension is built against the Playnite SDK 6.

## Install

Download `AwNextAchievements_*.pext` from the latest AW Next release and open it: Playnite asks to
install it, then to restart. To install by hand, unzip it into
`%AppData%\Playnite\Extensions\AwNextAchievements\` (or `Extensions\` next to `Playnite.DesktopApp.exe`
for a portable copy).

AW Next keeps it current on its own: a few minutes after it starts, and at most once a day, it reads
the latest release and, when the `.pext` holds a newer version of an extension you already installed,
replaces its folder (**Keep the Playnite extension up to date** in AW Next's Notifications settings
turns it off). Close Playnite for that to go through (a folder Playnite holds open is retried at
the next start) and reopen it to load the new version. Playnite's add-on database is closed to new
entries, so it cannot do this for a copy installed from the release page.

Right-click a game and pick **AW Next achievements** to open its list. With a websocket password set
in AW Next, enter the same `user:password` under Playnite's **Add-ons > Extension settings > AW Next
achievements**; the port can be changed there too.

## In a theme

The extension also offers two panels a theme can place in a game's details:

```xml
<ContentControl x:Name="AwNext_Progress" />
<ContentControl x:Name="AwNext_Achievements" />
```

`AwNext_Progress` is the "12 / 50 achievements (24 %)" line. `AwNext_Achievements` is the line with
its bar, the first eight achievements and a **Show all** link to the full window. A theme usually
picks one of them.

A theme that draws its own achievements block can bind the selected game's counts instead:

```xml
<TextBlock Text="{PluginSettings Plugin=AwNext, Path=Unlocked, FallbackValue='-'}" />
<ProgressBar Value="{PluginSettings Plugin=AwNext, Path=Percent, FallbackValue=0}" Maximum="100" />
```

`HasData` (the game has achievements in AW Next), `Unlocked`, `Locked`, `Total`, `Percent` (a whole
number from 0 to 100, as in SuccessStory) and `IsCompleted` (also `Is100Percent`) follow the selection
and the unlocks; `EnableIntegrationViewItem` is always true. They are named like those of
SuccessStory and of Playnite Achievements, so a block written for either works with
`Plugin=AwNext`. Without this extension the bindings fall back to their `FallbackValue`, so the
block can stay in the theme.

### The SuccessStory slots

The extension also fills the nine slots SuccessStory themes place, under AW Next's name
(`<ContentControl x:Name="AwNext_PluginButton" />` and so on). Each one follows the selected game,
takes the theme's colours and font sizes, and collapses when AW Next has no achievements for the
game, so a theme that hides its section on that keeps doing it.

| Element | What it shows |
|---|---|
| `AwNext_PluginButton` | a button with a trophy and "12 / 50", opening the achievements window |
| `AwNext_PluginViewItem` | a small trophy and the percentage, for game lists |
| `AwNext_PluginProgressBar` | a bar with "12 / 50 (24%)" |
| `AwNext_PluginCompactList` | one row of achievement icons, "+N" for those that do not fit |
| `AwNext_PluginCompactUnlocked` | the same row, unlocked ones only |
| `AwNext_PluginCompactLocked` | the same row, locked ones only |
| `AwNext_PluginChart` | unlocks per day, over the game's unlock span (at least a week, at most its last 30 days) |
| `AwNext_PluginUserStats` | unlocked, locked, the rarest unlocked with its share of players, the last unlocked and when |
| `AwNext_PluginList` | the whole list, scrolling inside the height the theme gives it |

A click on a row of icons opens the achievements window, and each icon's tooltip gives the name,
description and unlock date. AW Next has no per-game Steam statistics, so `PluginUserStats` shows
what AW Next knows instead of SuccessStory's figures.

### Converting a SuccessStory theme

**Add-ons > Extension settings > AW Next achievements > Themes** lists the desktop and fullscreen
themes installed in Playnite (`Themes\Desktop` and `Themes\Fullscreen` in Playnite's data folder,
or in its own folder for a portable copy) that were made for SuccessStory, or moved to Playnite Achievements by its own migration. **Use AW
Next** rewrites the theme so its slots and bindings read AW Next:

- the nine slot names (`SuccessStory_PluginButton`, `PlayniteAchievements_PluginButton` or
  `PlayniteAchievements_AchievementButton`...) become `AwNext_Plugin...`, references to them too;
- `{PluginSettings Plugin=SuccessStory, Path=...}` and `Plugin=PlayniteAchievements` (with
  `ModernTheme.` and `LegacyData.` paths and their names, `HasAchievements`, `UnlockedCount`...)
  become `Plugin=AwNext` with the names listed above;
- `{DynamicResource LOCSuccessStoryAchievements}` (or Playnite Achievements' key) becomes
  `LOCAwNextAchievements`, and `PluginStatus` checks for either add-on check for this extension.

Only those exact names change: the theme's own names, comments and text inside a web address stay as
they are. Every file it changes is first copied to `AwNext_backup` inside the theme's folder, with
its encoding and line endings kept byte for byte. **Undo** puts those files back and deletes the
folder. A theme that reads anything AW Next cannot provide (Playnite Achievements' collector rank,
rarity counts, friends...) is listed with what it reads and is never converted halfway. Restart
Playnite for a change to show. Fullscreen themes are not handled.

A theme updated after its conversion comes back without AW Next and is offered for conversion
again; converting it replaces the old backup, so Undo then brings back the updated files.

## The sidebar

The AW Next entry in Playnite's sidebar lists the games of the Playnite library (hidden ones left
out) that AW Next has achievements for, with their icon, progress, count and last unlock date. It
works with any theme, Playnite's default one included. A search box filters by name, and the list
sorts by recent unlock, progress or name; a click on a game opens its achievements. The list comes
from the library AW Next saved at its last scan, then, when AW Next is running, from AW Next itself,
a few games at a time; an unlock updates its row. It says so when AW Next is not installed or has
not saved its library yet.

## When a game shows nothing

- The surest match is the same exe on both sides: the game's play action in Playnite and its
  **Executable** in AW Next (the game's tools button, or right-click its tile).
- Without that, AW Next tries a game folder or ROM named in the play action (an emulated game), the
  Steam AppID of a game from Playnite's Steam library, a launcher in the game's folder, the exe's
  file name, then the exact title. When one of these fits two games, the panel stays empty rather
  than show the wrong list.
- The game has to be in AW Next's library with its achievements: if AW Next does not list it,
  Playnite cannot show it either.
- "AW Next is not running" means the extension cannot reach the feed and found no library saved by
  AW Next either. It tries again on its own, every few seconds at first, and the open panels refresh
  when it gets through.

## Building

```powershell
cd playnite
dotnet build -c Release -o build
dotnet test Tests
& "<Playnite folder>\Toolbox.exe" pack build dist
```

`Toolbox.exe` ships with Playnite. The extension targets .NET Framework 4.6.2 and loads in Playnite's
own process, so it uses only what Playnite and the framework provide.
