# Compatible sources

A **source** is one place AW Next reads achievements from: a launcher, a Steam emulator's save file,
a console emulator or a PC port. Each has its own switch:

- **Settings > Sources**: the official platforms, Steam-compatible saves and library memory.
- **Settings > Consoles & ports**: console emulators, RetroAchievements, recompiled ports, and game
  fixes and PC ports.
- **Settings > Accounts**: every optional sign-in (see [Connected accounts](#connected-accounts)).

No Steam Web API key and no account are needed. After turning a source on, refresh the library.

<div align="center">
<picture><source srcset="assets/shot/sources-panel-800.webp 800w, assets/shot/sources-panel-1280.webp 1280w, assets/shot/sources-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/sources-panel.png" width="720" height="528" alt="Settings - Game sources"></picture><br>
<sub>Each source is a separate switch; the shield marks the official platforms</sub>
</div>

## Official platform libraries

These read the launcher's own data and carry a shield in **Settings > Sources**. Each row also says
whether its account is connected, with a link to **Settings > Accounts**.

| Source | What AW Next reads | What it needs |
|---|---|---|
| **Steam** | Your games and unlocks from Steam's files on this PC | Steam installed |
| **GOG Galaxy** | Galaxy's local data, older GOG saves and UniverseLAN | GOG Galaxy installed, or a game running UniverseLAN |
| **Ubisoft Connect** | Ubisoft Connect's local data and older Uplay saves; with an account, your Ubisoft games | Ubisoft Connect installed, or an account |
| **Epic Games** | Installed games; with an account, your whole library and its unlocks | The Epic Games launcher, or an account |
| **Xbox PC** | Game Pass and Microsoft Store installs; with an account, your library and its unlocks | The Xbox app, or an account |
| **EA Desktop** | Games launched from the EA app, from its local log; with an account, your EA games | The EA app, or an account |
| **Rockstar Games Launcher** | The games it installed; with an account, which achievements you unlocked, and the games you played here and uninstalled | The launcher; an account for the unlocks |

**Steam**, **Epic Games** and **Xbox PC** offer **None**, **Installed** (games on this PC) or
**Owned** (everything the account owns, which needs the account). **GOG Galaxy** offers **None**,
**Installed** or **Played**, which also keeps games you uninstalled.

> [!NOTE]
> Steam unlocks are read from Steam's files on this PC, so a private profile works for every game
> played here, and a tile updates the moment Steam records an unlock. Games added with LuaTools or
> SteamTools are read even with **Steam** set to **None**. Turn on **Steam client games** under
> Notification if you also want AW Next's popup for them (see
> [Notifications](notifications.md#games-steam-runs)).

> [!NOTE]
> Without an account, **EA Desktop** lists a game after its first launch from the EA app, and
> **Rockstar Games Launcher** games show every achievement locked.

### Connected accounts

**Settings > Accounts** holds every sign-in. All are optional, each adds what this PC cannot see on
its own, and every session is stored encrypted on this PC. A connected library follows the account by
itself, after each start and every 6 hours; **Refresh now** fetches it at once.

| Account | What connecting adds |
|---|---|
| **Steam** | With the Steam source on **Owned**: **Add the games you own** and **Add the games shared with you through Steam Family** (both off by default, since they make the first scan much longer). The first one also brings back games you unlocked achievements in and no longer have. A game with nothing to read on this PC is read from your Steam profile, whose game details must be public. **Hide games no longer in your Steam library** removes leftovers. You sign in on Valve's own page. |
| **Epic Games** | Your unlocks, with a popup while you play, and with **Owned** your whole library. Names, descriptions and rarity of installed games work without it. |
| **Xbox PC** | Unlocks and rarity from Xbox Network, and with **Owned** games played only elsewhere. |
| **PlayStation** | Your PlayStation games and trophies, with Sony's own rate for each trophy. The sign-in lasts weeks and renews by itself. You can also add a game you do not own by name. A game from another store that also came out on PlayStation shows its real platinum (see [trophy mode](notifications.md#trophy-mode)). |
| **EA** | The achievements of the EA games on your account, including the ones the EA app does not record on this PC. |
| **Ubisoft** | The games your Ubisoft account owns, installed on this PC or not, with their achievements and unlock dates; what Ubisoft Connect records on this PC still wins. AW Next opens Ubisoft's own sign-in page and never sees your password. Tick **Remember me** there, or the sign-in lasts only about three hours. The library is fetched again at a scan once it is 6 hours old. |
| **Rockstar Games** | Which achievements you unlocked, and when, in the games the Rockstar Games Launcher installed. A game whose list is missing from `Documents\Rockstar Games\Social Club\Titles` stays all locked. |
| **RetroAchievements** | Your emulator games. See [RetroAchievements](#retroachievements). |

The same tab has three more cards:

- **Main Steam Account**: with several Steam accounts on this PC, show only one account's
  achievements.
- **Steam libraries**: every Steam library folder on this PC. Switch one off to leave its games out,
  for example a drive used only for storage.
- **Import from a PS3 or PS4**: for a jailbroken console on your home network, when you cannot sign
  in to PSN. Enter the console's IP address, press **Find accounts**, pick one, then **Import
  trophies**. It reads the trophy files over FTP and never writes to the console. The FTP port is 21
  on a PS3 and 2121 on a PS4 unless you changed it.

A tile shows a small badge for what the account told AW Next: bought on that store, shared through
Steam Family, or no longer in your library.

## Steam-compatible saves

AW Next reads the files Steam emulators write: **Goldberg** and **GBE Fork** (which AW Next can also
install and repair), **GreenLuma**, **LumaPlay**, **SmartSteamEmu**, **CreamAPI**, the
**Nemirtingas** emulators, and scene releases such as **CODEX**, **RUNE** and **CPY**. If a game saves
somewhere unusual, add its folder under **Settings > Folders**.

<div align="center">
<picture><source srcset="assets/shot/folders-panel-800.webp 800w, assets/shot/folders-panel-1280.webp 1280w, assets/shot/folders-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/folders-panel.png" width="720" height="528" alt="Settings - Folders" loading="lazy" decoding="async"></picture><br>
<sub>The folders AW Next checks on its own, and the ones you add: one game's saves or a whole library</sub>
</div>

A portable CODEX, RUNE or CPY copy keeps its saves inside the game folder: add that folder and it is
found, even before its first unlock (it shows at 0%). You can also add a whole games library.

When a folder cannot be used, AW Next says why: it holds no readable unlock file, nothing related to
achievements, or an **EA app** release, whose achievements live on the EA account and come through
the EA source instead.

Five cases have their own handling:

- **Goldberg SocialClub**: the Rockstar variant, with its own switch. It also lists Razor1911's GTA IV
  Complete Edition, which records no unlocks; Game Health offers to switch it to GBE Fork.
- **Red Dead Redemption 1 and 2**: an offline copy records no achievements, even with a Steam emulator. A mod
  writes them where AW Next reads them. For
  [Red Dead Redemption 2](https://www.nexusmods.com/reddeadredemption2/mods/6054), load your save and press F5
  in the game: it also brings back what you had already done. The one for
  [Red Dead Redemption](https://www.nexusmods.com/reddeadredemption/mods/555) works by itself but only counts
  achievements earned after you install it, and we have not tested it ourselves.
- **anadius (EA)**: unlocks from anadius' EA emulator are read with no setup and matched to the game's
  Steam achievements. A game no longer sold on Steam is not found.
- **RUNE Ubisoft Connect**: found without adding a folder, and follows the **RUNE (Uplay R2)** switch.
- **Uplay R2**: Ubisoft games running the Goldberg Uplay loader. Their tools are in **Settings >
  Ubisoft / Uplay R1/R2**; see [Uplay R2 setup](uplay-r2.md).

If one of these games shows no achievements, its **Game Health** panel names the missing piece. See
[Game Health](game-health.md) and [Goldberg / GBE setup](emulator-setup.md).

## Console emulators

These switches are in **Settings > Consoles & ports**, under **Emulators**. Each line says how many
games it found.

<div align="center">
<picture><source srcset="assets/shot/consoles-ports-panel-800.webp 800w, assets/shot/consoles-ports-panel-1280.webp 1280w, assets/shot/consoles-ports-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/consoles-ports-panel.png" width="720" height="528" alt="Settings, Consoles & ports: the RPCS3, shadPS4, KytyPS5 and Xenia switches, each with how many games it found" loading="lazy" decoding="async"></picture><br>
<sub>Turn on the emulators you use; each line counts the games it found</sub>
</div>

| Emulator | Console | Trophy / achievement file |
|---|---|---|
| **RPCS3** | PlayStation 3 | `TROPUSR.DAT` beside the trophy list |
| **ShadPS4** | PlayStation 4 | `TROP*.XML` in its `game_data` folder |
| **KytyPS5** | PlayStation 5 | `_Trophies` beside the emulator |
| **Xenia** | Xbox 360 | The profile's `.gpd` files |

Unlocks are announced live. AW Next follows each emulator's own settings when it moves its data (a
remapped RPCS3 disk, Xenia's `storage_root`, the KytyPS5 launcher's game folders), so a moved data
folder can also be added directly under **Settings > Folders**. For KytyPS5, only the user the game
runs as is counted.

While RPCS3 runs, the [overlay](overlay.md) shortcut opens the game it is running.

## RetroAchievements

Games played on an emulator that reports to RetroAchievements come from your account. Turn on the
**RetroAchievements** switch in **Settings > Consoles & ports**, then enter your username and the
**Web API key** from retroachievements.org/settings in **Settings > Accounts**.

<div align="center">
<picture><source srcset="assets/shot/retroachievements-panel-800.webp 800w, assets/shot/retroachievements-panel-1280.webp 1280w, assets/shot/retroachievements-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/retroachievements-panel.png" width="720" height="528" alt="Settings, Sources: the RetroAchievements switch above the account cards" loading="lazy" decoding="async"></picture><br>
<sub>The RetroAchievements account card</sub>
</div>

Every game you played comes in on its own, with unlock dates, points and rarity. New unlocks show
within seconds while an emulator such as RetroArch, DuckStation, PCSX2, PPSSPP or Dolphin runs, or
while the game runs from the executable you set for it in AW Next (a PC recompilation or port with
RetroAchievements built in), and within a few minutes otherwise.

Keep RetroAchievements on in the emulator, since that is what sends your unlocks. To see only AW
Next's popup, hide the emulator's own: in RetroArch, **Settings > Achievements > Visibility > Unlock
Notifications**. RetroBat rewrites `retroarch.cfg` at every launch, so close RetroBat and add this line
to `RetroBat\emulationstation\.emulationstation\es_settings.cfg`:

```xml
<string name="global.retroarch.cheevos_visibility_unlock" value="false" />
```

Use `cheevos_visibility_mastery` the same way for the mastery pop-up.

## Recompiled ports and other sources

Most of these are found by **Smart Find** in your game libraries, often before their first unlock.
If one is not, add its folder under **Settings > Folders**.

| Source | Switch | What it covers |
|---|---|---|
| **Xbox 360 games recompiled for PC** | **Xbox 360 Recomp** | ReXGlue and XEXRecomp ports and similar, such as Sonic Unleashed, Blue Dragon, Lost Odyssey, Fable II, Forza Motorsport 4 or Saints Row (over eighty are recognised). The list comes from the game's own files, rarity from Exophase. XEXRecomp games write their unlocks in an `hdd` folder beside the game: **Smart Find** spots them, or add the game's folder under **Settings > Folders**. |
| **Xbox 360 console profile** | **Xenia** | The profile of a modded Xbox 360 (RGH or JTAG) running Aurora. In **Settings > Consoles & ports > Import from an Xbox 360**, turn on Aurora's FTP server, enter the console's IP address, press **Find profiles**, then **Import achievements** (Aurora's default FTP login is xboxftp / xboxftp). The profile is copied into AW Next's own folder and nothing is written to the console. Import again after playing to get the new unlocks. A profile copied by hand also works: the file named after the profile id in `Hdd1:\Content\<profile id>\FFFE07D1\00010000\`, whose folder you add under **Settings > Folders**. |
| **Modded Nintendo Switch** | **TrophyNX / Greeny** | Games tracked on the console by [TrophyNX](https://github.com/Imp3r1us/TrophyNX) or [Greeny](https://github.com/JhondyDario/Greeny). Add the SD card, or a copy of its `switch/TrophyNX` or `config/greeny` folder, under **Settings > Folders**, or copy them over your home network with **Settings > Consoles & ports > Import from a Nintendo Switch**. Nothing is written to the card or the console. A game tracked by both shows as two cards. |
| **PS4 games ported to PC** | **PS4 Recomp** | Bloodborne, the Uncharted collection, God of War III Remastered, MediEvil, Ratchet & Clank (ReCasted), Crash Team Racing Nitro-Fueled and many others, including ports installed by Quiver Launcher. The trophy list comes from the original game dump the port points to. |
| **PS3 games ported to PC** | **PS3 Recomp** | ps3recomp and RACiT ports, and RecompLauncher ports such as Vajra (*Asura's Wrath*), and ports that keep their trophies in `userdata/trophies`, such as God of War Collection PC (one card per game). The trophy list comes from your own copy of the game (`PS3_GAME` folder or decrypted `.iso`). |
| **PS5 games ported to PC** | **PS5 Recomp** | AnyPS5 and AnyKyty ports such as Astro's Playroom (PlayroomNative) and Astro Bot (AstroHybrid). They write their unlocks in a `_trophy` folder beside the game's `app0` folder, and the trophy list comes from the game itself. **Smart Find** spots these ports, or add the port's folder under **Settings > Folders**. Demon's Souls PC records no trophies today, so it does not show up. |
| **Dead Space 2 MarkerPatch, Alice: Madness Returns MadnessPatch** | **Game fixes and ports**, **MadnessPatch** | A Steam copy with the mod is found on its own. Nothing is read while the mod's `AchievementSupport` is off. |
| **PC ports** | **PC Ports** | *Link's Awakening DX HD* (LADXHD Updated) and recompiled ports such as *Twilight Princess* (Dusklight), *Super Mario 64* (Ghostship), *Diddy Kong Racing* (DKR-R), *Super Mario Bros. Remastered*, *Super Mario Sunshine* (SMS Launcher), *inFAMOUS Second Son* (ISS-Port), *inFAMOUS First Light* (IFL-Port), *Shadow of the Colossus* (SOTC-Port), *The Last Guardian* (TLG-Port), *Demon's Souls* (Regaliant), *Super Mario All-Stars*, *Road Rash 64 Recompiled*, *F-Zero X* (G-Diffuser), *Pikmin* 1 and 2 (Open Nectar), *Breath of the Wild* (Savage Wind) and *Super Mario Galaxy* 1 and 2 (SuperNova and Nebula). Ghostship, Super Mario All-Stars, G-Diffuser and Open Nectar keep their saves beside the game, so add their folder or let Smart Find find them. Switch games recompiled for PC, such as *Tears of the Kingdom* and *Super Mario Odyssey*, show the [TrophyNX](https://github.com/Imp3r1us/TrophyNX) achievement list, read from their save. When a port also has achievements of its own, right-click the game and choose which to show in **Game settings > Achievement list**. |
| **Games for Windows LIVE** | **XLiveLessNess** (in Sources) | XLiveLessNess installs, DLC included. |
| **FINAL FANTASY VII (2013)** | none | Found in Documents on its own. |
| **Remember seen unlocks** | **Library memory** | Keeps a game listed after its save is gone, with the unlocks AW Next saw. |
| **Manually added games** | none | A game added by title and executable. See [Advanced tools](advanced.md#add-a-game-manually). |

## Lists from a companion program

For authors of tools that track a game AW Next cannot read. Write the unlocks the way RUNE does, in a folder named after a number of your own, such as `C:\Users\Public\Documents\Steam\RUNE\1201707`, and put the achievement list beside them in `aw-achievements.json`. AW Next shows the game and announces its unlocks.

`aw-achievements.json`, then `achievements.ini`:

```json
{
  "name": "My Game",
  "appid": "1201707",
  "img": { "header": "https://example.com/header.jpg", "background": "", "portrait": "", "icon": "art/icon.png" },
  "achievement": {
    "list": [
      { "name": "first_steps", "displayName": "First steps", "description": "Leave the cave", "hidden": 0, "icon": "art/first.png", "type": "B" }
    ]
  }
}
```

```ini
[first_steps]
Achieved=1
UnlockTime=1766300000
```

`name`, `appid` (the same number as the folder) and at least one achievement are required. Each `name` in the list matches a section of `achievements.ini`. `type` is optional: P, G, S or B for platinum, gold, silver or bronze. Pictures are web addresses or files inside that folder. AW Next never changes the list and never looks the number up on Steam.

## Steam metadata, without an API key

AW Next needs no Steam Web API key and no Steam account for achievement lists. They come from public
sources (Steam's own public endpoint first, then the Steam Community page, then SteamHunters), in your
language, and are cached in `%APPDATA%\Achievement Watcher Next\steam_cache\schema`, so games seen
before work offline.

An achievement the developer retired counts only if you earned it, as on Steam. DLC achievements show
the name of their DLC under the title.

A game update can add achievements without telling anyone, so a cached list checks itself again every
3 days. To check at once, use **Settings > Advanced > Recheck achievement lists**. **Automatic
achievement data updates**, in the same place, turns the automatic check off; the button still works.

## Sources you do not see

In **Simple** mode, **Settings > Sources** hides a few rarely used rows (GreenLuma, LumaPlay, the
Nemirtingas emulators, Goldberg SocialClub) while no game in your library comes from them. They come
back as soon as they matter, and **Advanced** always shows them all.

---

*Source-specific setup: [Goldberg / GBE](emulator-setup.md) · [Uplay R2](uplay-r2.md) ·
[Game Health](game-health.md)*

<div align="center">

[← Documentation](README.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
