# How AW Next compares

Achievement Watcher Next continues Xan105's
[Achievement Watcher](https://github.com/xan105/Achievement-Watcher), which is no longer maintained.
This page sets it beside the other tools that show achievements from games on your PC, emulated ones
included. Each project was checked on its own page on 30 November 2026.

| | **AW Next** | [Achievements](https://github.com/PSerban93/Achievements) | [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier) | [Sentinel](https://github.com/RemakeCode/sentinel) | [Achievement Watcher](https://github.com/darktakayanagi/Achievement-Watcher) |
|---|:---:|:---:|:---:|:---:|:---:|
| Runs on | Windows, Linux | Windows | Windows, Linux | Linux | Windows |
| State | Active (3.12.9) | Active (1.3.3) | Active (1.9.48) | Active (2.2.0) | Archived (last 2.0.32, January 2026) |
| Price, licence | Free, LGPL-3.0 | Free, MIT | Free, no licence published | Free, MIT | Free, LGPL-3.0 |
| Steam | ✅ | ✅ | ✅ | ❌ | ✅ |
| GOG, Epic, Ubisoft, EA, Xbox PC | ✅ plus Rockstar | ✅ | ❌ | ❌ | ⚠️ Older versions of some |
| Steam emulator saves (Goldberg, GBE, CODEX, RUNE...) | ✅ | ✅ | ❌ | ⚠️ Goldberg/GSE, CODEX, RUNE, Uplay R2 | ✅ |
| Console emulators (RPCS3, ShadPS4, KytyPS5, Xenia) | ✅ | ✅ | ❌ | ❌ | ⚠️ RPCS3 |
| Recompiled console ports | ✅ | ✅ | ❌ | ❌ | ❌ |
| RetroAchievements | ✅ | ✅ | ✅ | ❌ | ❌ |
| Repairs a broken emulator setup | ✅ Game Health | ⚠️ Runs the Achievement Enabler scripts | ❌ | ⚠️ Best-effort setup | ❌ |
| Popup over the game | ✅ Picks popup or Windows notification by itself | ✅ | ✅ Not in exclusive fullscreen | ✅ | ✅ |
| Design and share popups | ✅ Designer and gallery | ✅ Themes and presets | ✅ Shareable themes | ❌ | ❌ |
| Screenshot on unlock | ✅ | ✅ | ✅ | ❌ | ✅ |
| Video clip on unlock | ✅ 10 to 60 s | ✅ 10 to 30 s | ❌ | ❌ | ❌ |
| Achievement list over the game | ✅ | ✅ | ⚠️ A window for stream software | ⚠️ In Steam's Gaming Mode | ❌ |
| Controller | ✅ | ✅ | ❌ | ⚠️ In Steam's Gaming Mode | ❌ |
| Stream overlay (OBS) | ✅ Browser source | ❌ | ✅ Stream window | ❌ | ⚠️ Websocket |
| Steam Deck | ⚠️ Decky plugin, not yet tried on a real Deck | ❌ | ❌ | ✅ Decky plugin | ❌ |

<sub>✅ supported and documented · ⚠️ partly, or in another way · ❌ not available, or not documented
by the project. Versions and features come from each project's README and GitHub releases on
30 November 2026; these projects change fast, so a ❌ may be out of date.</sub>

## Notes on each

**Achievements** by PSerban93 reads nearly the same sources as AW Next on Windows, records clips and
has its own overlay, themes and backups. Parts of AW Next were taken from it under its MIT licence
(see [NOTICE](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/NOTICE)).

**Steam Achievement Notifier** (SAN) shows customisable popups for Steam games and RetroAchievements,
on Windows and Linux. It does not read emulator saves. AW Next can import SAN themes: see
[Presets](presets.md#import-a-theme-from-steam-achievement-notifier).

**Sentinel** is a light Linux app for emulated Steam games, with packages for the main distributions
and a Decky plugin for the Steam Deck.

**Achievement Watcher** is where AW Next comes from. Xan105's original stopped at 1.6.8 in 2022, and
darktakayanagi's 2.x continuation was archived in October 2026.

## Other tools

These come up in the same searches but do something else.

- [Playnite Achievements](https://github.com/justin-delano/PlayniteAchievements) and
  [SuccessStory](https://github.com/Lacro59/playnite-successstory-plugin) are extensions for the
  Playnite launcher. They show the achievements of your store accounts (Steam, GOG, Epic, Xbox and
  more), RetroAchievements and some console emulators inside Playnite, but not Steam emulator saves.
  AW Next has its own Playnite extension, which shows AW Next's data there.
- [Hydra](https://github.com/hydralauncher/hydra) is a launcher that downloads games, and tracks
  achievements and playtime for what you play through it. AW Next does not download games.
- [Steam Achievement Manager](https://github.com/gibbed/SteamAchievementManager) unlocks and resets
  achievements on your Steam account. It needs Steam running and signed in. AW Next only shows and
  announces achievements.
- [Exophase](https://www.exophase.com/) and [TrueAchievements](https://www.trueachievements.com/)
  are websites that follow the achievements of your online accounts (Steam, Xbox, PlayStation and
  others) and rank you against other players. They are free with a paid tier, and cannot see unlocks
  that never reach an account.
- [Lymalink](https://github.com/Morsomus/Lymalink) is a new watcher for Windows and Linux that reads
  Steam and GOG emulator saves. It is still in beta (0.11.0).

## In short

Pick **AW Next** for a library that mixes stores, emulated games and console emulators, on Windows or
Linux, with repairs for a setup that records nothing. **Achievements** is the closest alternative on
Windows. **Steam Achievement Notifier** suits players who want styled popups for Steam games only.
**Sentinel** suits a Linux or Steam Deck setup with emulated Steam games.

---

<div align="center">

[← Documentation](README.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
