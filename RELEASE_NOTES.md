# Achievement Watcher Next 3.13.0

Your Ubisoft account can now bring every game it owns with its achievements, installed or not, captures get their own Settings tab, and scans, the right-click menu and the overlay are much faster.

## Highlights

- **Ubisoft account sign-in.** Connect it in Settings > Accounts and the games you own show up with their achievements and unlock dates, even ones not installed on this PC. You sign in on Ubisoft's own page; AW Next never sees the password.
- **Installed Ubisoft Connect games show up right away**, with their achievement list, without being launched first.
- **Connecting your Steam account works again** after Steam changed its sign-in on December 2. Owned games, Steam Family games and playtime come back as before.
- **Captures has its own tab in Settings**, for screenshots, video clips and the OBS source, and Simple mode shows the everyday Library tiles rows under Appearance.
- **Export logs is also in Help**, so Simple mode can send a log, and the log now shows where time goes when the window opens and during scans.
- **Known PC ports sit under their game.** Longshot (Ocarina of Time on Switch 2), Ship of Harkinian, Zelda64Recompiled and similar ports show under the game's title and its Nintendo platform, with playtime.
- **A renamed game finds its cover under the new name**, and the search also understands a subtitle alone, such as "Ocarina of Time".
- **The right-click menu opens at once** on large games, where it used to take 1 to 20 seconds.
- **Faster scans.** Each game folder is read once per scan, new games appear seconds after you install them, the window opens on the library the tray already scanned, and the in-game overlay opens right away (#244, #245).
- **Simpler guides on the website**, with grouped navigation and new screenshots.

## Also new

- **RecompLauncher and Quiver Launcher ports are found with play time (#253)**, recomps with Recomp Achievements show the launcher's achievements, and recompiled ports get their own platform in the filter.
- **Pick a game's platform** from its right-click menu, and **add your voice to unlock clips** with the new Microphone row (Windows).
- **A game's page filters and sorts like the overlay**, with an option to show unlocked and locked achievements in one list. RetroAchievements games show points, Hardcore marks and their Beaten or Mastered status.
- **PlayStation sign-in with a code from your browser (#257)** when Sony refuses the sign-in window, and more Playnite themes, such as Solaris, show AW Next (extension 1.3.4).
- **Fixes:** automatic updates install again when AW Next was left open (#255), cracked Ubisoft games sold on Steam get the Ubisoft fix, ALI213 releases (#247), God of War: Ascension (#263), shadPS4-based ports and Forza Horizon ReImagined (#242) show their unlocks, playtime no longer goes to the wrong game (#250, #262), Ryujinx and Yuzu builds are no longer listed as games (#259), and one unplayed game no longer hides a Steam account's unlocks (#261).

See the [full changelog](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/CHANGELOG.md#3130---2026-12-06) for the complete list.

## Install

| File | What it is |
|---|---|
| `Achievement.Watcher.Setup.3.13.0.exe` | The Windows installer. An installed copy also updates itself. |
| `Achievement.Watcher.Portable.3.13.0.zip` | The same build with no installer: extract it anywhere, it keeps its settings, caches and logs in a `data` folder beside the executable. |
| `Achievement.Watcher.3.13.0.AppImage` | Linux (beta): make it executable and run it as is, it updates itself. Needs FUSE 2 (`libfuse2t64` on Ubuntu 24.04). |
| `aw-next-millennium.zip` | The Steam plugin for Millennium: extract it into `<Steam>\millennium\plugins\`. |
| `AwNextAchievements_*.pext` | The Playnite extension: open it and Playnite installs it. |
| `.blockmap`, `latest.yml` and `latest-linux.yml` | Used by automatic updates, nothing to download by hand. |

---

[Full changelog](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/CHANGELOG.md#3130---2026-12-06) · [Documentation](https://shirowwww.github.io/Achievement-Watcher-Next/) · [Linux guide](https://shirowwww.github.io/Achievement-Watcher-Next/linux.html) · [Troubleshooting](https://shirowwww.github.io/Achievement-Watcher-Next/troubleshooting.html)
