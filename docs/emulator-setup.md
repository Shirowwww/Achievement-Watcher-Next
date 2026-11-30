# Goldberg and GBE Fork achievements setup

Goldberg and GBE Fork are Steam emulators: they stand in for Steam and write each unlock to a save
file. AW Next reads those saves and shows the unlock popup over the game. It can also check and repair
a game's emulator setup when something is missing.

## How do I get achievement notifications with Goldberg or GBE Fork?

1. Add the game or its library under **Settings → Folders**, or run **Smart Find**.
2. If the game stays at 0%, right-click it and choose **Diagnose emulator**, or open its
   [Game Health](game-health.md) panel.
3. Read the report, then use **Apply emulator fix** if it suggests a repair.
4. Launch the game, unlock an achievement, and refresh AW Next if needed.

Nothing is written into a game folder until you ask for a repair.

> [!WARNING]
> The repair tools change files in the game folder. Use them only with games you own, and keep your
> own backup if a game matters to you.

## Schema and save files are different

Two different files are both called `achievements.json`:

| | Schema file | Save file |
|---|---|---|
| Where | `<game>\steam_settings\achievements.json` | `%APPDATA%\GSE Saves\<appid>\achievements.json` (or `Goldberg SteamEmu Saves`) |
| Holds | The names, descriptions and icons of the achievements | Which achievements you unlocked |
| When missing | AW Next can get the list elsewhere | The game shows 0% until the first unlock |

A schema file alone does not mean anything is unlocked, and a save with no unlock is a normal 0%. If
the emulator saves somewhere else (`local_save_path`), AW Next follows it.

## Repair tools

Right-click a game, then **Emulator & tools**.

<div align="center">
<picture><source srcset="assets/shot/emulator-tools-800.webp 800w, assets/shot/emulator-tools.webp 1049w" sizes="(max-width: 700px) 100vw, 560px"><img src="screenshot/emulator-tools.png" width="560" height="336" alt="Emulator & tools context menu" loading="lazy" decoding="async"></picture><br>
<sub>Right-click a game → Emulator &amp; tools</sub>
</div>

- **Diagnose emulator** reports the emulator, the AppID, the schema and save counts, and anything
  missing or mismatched. It changes nothing.
- **Apply emulator fix** installs the right GBE Fork file (`steam_api.dll` or `steam_api64.dll`),
  builds the achievement list with its icons, and writes `steam_appid.txt` and the GBE settings files
  if they are missing. Every file it replaces is backed up first. If any step fails, everything is put
  back as it was.
- **Remove Steam DRM (Steamless)** unpacks SteamStub from the game's executable when the emulator
  cannot load otherwise. The original is kept as `*.steamstub.bak`. It does not help games without
  SteamStub.
- **Back up GBE/Goldberg setup** and **Restore latest GBE/Goldberg backup** save and bring back the
  current emulator files.
- **Find a community fix (CrakFiles)…** looks for a fix on CrakFiles. AW Next never uses CrakFiles
  otherwise, unless you turn on **Auto-apply community fix (CrakFiles)**.

Unreal Engine games, whose Steam files sit under `Engine\Binaries\ThirdParty\Steamworks`, are
repaired the same way.

### Settings for the fix

**Settings → Steam / GBE Fork** (Advanced mode) holds the options. All are off by default.

<div align="center">
<picture><source srcset="assets/shot/steam-gbe-panel-800.webp 800w, assets/shot/steam-gbe-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/steam-gbe-panel.png" width="720" height="529" alt="Settings - Steam / GBE Fork"></picture><br>
<sub>Automatic repair, the DLC and identity switches, and the SteamStub unpacker</sub>
</div>

| Setting | What it does |
|---|---|
| **Automatically fix newly detected games** | Repairs new games during a scan. Off, a scan writes nothing into game folders. |
| **Manage DLC ownership** | Makes the emulator report every DLC as owned (`configs.app.ini`). |
| **Write account name and language** | Writes your account name and language (`configs.user.ini`). |
| **Auto-unpack SteamStub DRM** | Lets the fix run Steamless by itself. Off, the manual fix asks first, and the automatic fix leaves a protected game alone. |

None of these affect achievements. A game that already has its own account name keeps it unless you
agree to replace it.

The **Emulator identity** card sets the **Account name** and **Steam ID** to write (empty keeps
your profile name and each game's own ID), and a **Save folder** for every game fixed from then on
(empty keeps `%APPDATA%\GSE Saves`).

**Emulator DLL** lets you use your own `steam_api.dll` or `steam_api64.dll` instead of the
downloaded GBE Fork. AW Next checks that it really is a Steam emulator file of the right type, and
ignores it otherwise. **Use the official build** goes back to the download.

To undo what these switches wrote, right-click the game and choose **Remove AW Next's emulator
configuration**. It shows what it will remove first, and keeps every value you or the repack set.

## Set AppID manually

If a game was matched to the wrong Steam game, right-click it and choose **Set AppID manually**. The
AppID is written to `steam_appid.txt` and remembered for that folder, so later repairs use it. **Clear
the manual AppID override**, in the same menu, removes it.

## Common problems

**The game is missing.** Start the game once so the emulator creates its save, or add the folder that
holds the game (not a whole drive). Then run **Generate configs** under **Settings → Folders**.

**Every achievement stays locked.** Check in this order:

1. Nothing is unlocked yet: an empty save is normal.
2. The schema does not match the save: run **Diagnose emulator**, then repair.
3. The emulator saves somewhere else: add that folder.
4. The AppID is wrong: use **Set AppID manually**, then repair again.

**Descriptions or icons are missing.** Run **Apply emulator fix** again. AW Next cannot show
descriptions that no source has.

**AW Next sees the unlock but the game's own popup does not.** The game's schema is incomplete: check
that `steam_settings\achievements.json` uses the same names as the save file.

Some games do not use Steam achievements at all, even when sold on Steam, and cannot be tracked this
way. File formats and detection rules are in the [technical Goldberg/GBE reference](goldberg-gbe.md).

---

**Next:** [Uplay setup, R1 and R2](uplay-r2.md), the same for Ubisoft games that do not load
`steam_api.dll`.

<div align="center">

[← Documentation](README.md) · [Technical reference](goldberg-gbe.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
