# Achievement Watcher Next 3.13.1

The library opens at once and refreshes behind it, the in-game overlay can be resized and driven with a controller, profiles back themselves up on a schedule, and a game that shows its own achievement popups can have AW Next's turned off.

## Highlights

- **The library shows at once, even when it needs a new scan (#269).** Background refreshes run together in one pass, games without achievements no longer slow every scan, and reopening AW after a long game is much faster.
- **Notifications off for one game.** Right-click a game > Game settings > Show notifications, or use the switch at the top of its Notification tab. The game is still tracked.
- **A better in-game overlay.** Resize it from its edges and give it its own zoom, pick achievements and act on them, move through it with the d-pad while LB+RB is held, and change its two shortcuts in Settings > General.
- **Automatic profile backups** in Settings > Profile backup: daily, weekly or every few hours, to a folder you choose.
- **Last session length** on a game's page, and the **Last played date** can be edited from the right-click menu.
- **Clips from the NVIDIA or AMD instant replay (Windows)**, a clip with several achievements named after all of them, and a volume per kind of notification.
- **Steam Deck plugin: a Quick Access panel** with the current game's achievements.

## Also new

- **More games found on their own:** GTA VI with the Meritline mod, Prototype with ProtoAchievements, Xbox 360 recompilations built on XEXRecomp, LanternEngine games and more. PocketPSN fills in PlayStation trophy lists when Exophase has none.
- **Preset editor:** text shadow direction and distance, background opacity and a gradient over the picture, plus favorites and tabs in the preset gallery.
- **Library:** add several games to a collection at once, stats per platform, square corners as an option, and an option to keep the window in memory.
- **Fixes:** inFAMOUS 2's PC port (#280) and Uncharted ports with a folder per game (#266) show up again, RUNE games record every achievement, RetroAchievements unlocks pop up live and the exe you set for them stays set, Ubisoft games cracked by CODEX or EMPRESS are recognised, turning off Merge Duplicates no longer hides unlocks, and a toast click no longer pulls the window over a running game.

See the [full changelog](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/CHANGELOG.md#3131---2026-12-13) for the complete list.

## Install

| File | What it is |
|---|---|
| `Achievement.Watcher.Setup.3.13.1.exe` | The Windows installer. An installed copy also updates itself. |
| `Achievement.Watcher.Portable.3.13.1.zip` | The same build with no installer: extract it anywhere, it keeps its settings, caches and logs in a `data` folder beside the executable. |
| `Achievement.Watcher.3.13.1.AppImage` | Linux (beta): make it executable and run it as is, it updates itself. Needs FUSE 2 (`libfuse2t64` on Ubuntu 24.04). |
| `aw-next-millennium.zip` | The Steam plugin for Millennium: extract it into `<Steam>\millennium\plugins\`. |
| `AwNextAchievements_*.pext` | The Playnite extension: open it and Playnite installs it. |
| `aw-next-decky.zip` | The Steam Deck plugin for Decky Loader: install it from Decky's developer settings. |
| `.blockmap`, `latest.yml` and `latest-linux.yml` | Used by automatic updates, nothing to download by hand. |

---

[Full changelog](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/CHANGELOG.md#3131---2026-12-13) · [Documentation](https://shirowwww.github.io/Achievement-Watcher-Next/) · [Linux guide](https://shirowwww.github.io/Achievement-Watcher-Next/linux.html) · [Troubleshooting](https://shirowwww.github.io/Achievement-Watcher-Next/troubleshooting.html)
