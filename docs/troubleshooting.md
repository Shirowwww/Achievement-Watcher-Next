# Troubleshooting

Each problem below has its own section, with the checks in the order to try them.

## Start here

- One game has a problem? Open that game's **[Game Health](game-health.md)** panel first. It says
  whether AW Next can see the game, read its achievements and announce its unlocks, and offers the
  repairs that apply. Most single-game problems end there.
- The whole app has a problem? Read on. **Settings > Help** also has the first checks under
  *Something is wrong*.
- A question? Ask on the [Discord server](https://discord.gg/DjTMrDsXTh).

On Linux, the usual problems (the AppImage does not start, the keyring prompt, the overlay shortcut
under Wayland) are answered in [Linux and the Steam Deck](linux.md#install), and the logs are in
`~/.config/Achievement Watcher Next/logs`.

## Open logs and local data

<div align="center">
<picture><source srcset="assets/shot/diagnostics-panel-800.webp 800w, assets/shot/diagnostics-panel-1280.webp 1280w, assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/diagnostics-panel.png" width="720" height="528" alt="Settings - Advanced, diagnostics"></picture><br>
<sub>App versions and quick access to logs, data and update checks</sub>
</div>

**Settings > Advanced > Diagnostics** opens the log or data folder. The **Advanced** tab shows only in
Advanced mode: switch the **Interface** control at the top of **Settings** (see
[Simple and Advanced](getting-started.md#simple-and-advanced)).

The logs are in:

```text
%APPDATA%\Achievement Watcher Next\logs
```

For a bug report, use **Export logs (.zip)** in the same card. It works while the app runs, adds the
app and system versions, and replaces your Windows user name, keys and passwords with placeholders.
Read the files before posting them anyway: a folder named after you stays as it is.

Each log file rolls over to `<name>.log.1` past 2 MB, so the previous run is still there after a
crash. Every run starts with a `[diag]` block with what a bug report needs (versions, paths,
language, theme and every display):

```text
===== session 2026-08-11T00:53:31.890Z pid=19276 =====
[diag] app: Achievement Watcher 3.10.0 (packaged)
[diag] runtime: electron 43.4.0 · chrome 150.0.7871.224 · node 24.18.1 · v8 15.0
[diag] display: 3056414223 1080x1920 @1x work=1080x1872 rotation=270
[diag] display: 3933707034 (primary) 2048x1152 @1.25x work=2048x1104 rotation=0
```

For a window that opens at the wrong size or place, the `[MainWindow]` lines after it record where
the window was each time it was shown, moved, resized or closed.

## A game is missing

1. In **Settings > Sources** (or **Consoles & ports**), check that the game's source is on.
2. In **Settings > Folders**, run **Smart Find**, then **Generate configs** for a full scan.
3. If the game is somewhere unusual, add its library or save folder by hand.
4. Turn off **Show installed games only**: the game may be known but no longer installed.
5. For an emulated game, launch it once so it creates its save folder.

A game whose name could not be found online still appears, under its local name or Steam AppID, and
fills in at a later scan.

## Achievements stay locked or show 0%

No unlock file means 0%, even with a full achievement list. Open the game's
**[Game Health](game-health.md)** panel: it names the missing part and offers the repair. If you
played on another PC, connect your Steam account (see [Connected accounts](sources.md#connected-accounts)).

### The wrong game was matched

Right-click it and choose **Set AppID manually...**; **Clear the
manual AppID override** undoes it. See [Set a game's AppID by hand](advanced.md#set-a-games-appid-by-hand).

### It works from the Play button but not from a Steam shortcut

A game added to Steam as a
non-Steam game needs a `steam_appid.txt` in the shortcut's start folder (Start In), otherwise its
unlocks are saved under another number. Game Health spots this and writes the file there.

### A scene crack records nothing

Some cracks never record achievements. After an hour of play with
nothing recorded, Game Health says so and can install the supported emulator instead, and undo it
later.

With RUNE, the usual cause is an `achievements.ini` that does not name every achievement: RUNE records only
the ones its list names, and some games read that list before unlocking anything. With **Automatically
fix newly detected games** on, the scan adds the missing ones while no game runs; otherwise Game Health
offers **Fill in the achievement list**, which keeps the crack.

### Halo: Campaign Evolved and The Crew Motorfest record nothing offline

Their achievements are
awarded by the publisher's servers, so no crack or emulator can record them.

### A Nemirtingas Epic game records nothing

The game's Game Health panel has an **Epic emulator** row.

1. The emulator's `SavePath` must be `"appdata"`.
2. Some games also need the Epic launch arguments: the row then offers **Add the Epic launch
   arguments**.
3. If the game crashes at launch, turn the emulator's overlay off
   (`"Plugins": { "Overlay": { "Enabled": false } }`).

### A Ubisoft game gets the Steam repair

Run a new folder scan and check the source icon. If it is
still wrong, report it with `parser.log` and the game's folder name.

More steps: [Goldberg and GBE Fork setup](emulator-setup.md#common-problems) and
[Goldberg Uplay R2 setup](uplay-r2.md#achievements-remain-at-0).

### The Ubisoft fix refuses a RELOADED game

Its Uplay loader only passes every call on to the crack's own Ubisoft emulator, so replacing it would
stop the game from starting, and the fix leaves it alone. Turn on the achievement proxy and set it up
from Game Health instead: see [the achievement proxy](uplay-r2.md#the-achievement-proxy).

## Names, descriptions or artwork are missing

- Refresh while online so AW Next can try again.
- Check that the game has the right Steam AppID: a wrong one brings another game's data.
- Use the cover options on the game to try again or choose your own picture.

A card titled with a number is a Steam AppID whose name was not found yet; a later scan fixes it.
Hidden descriptions stay hidden when no source has them.

If a game update added achievements, or some descriptions are in another language, right-click the game >
**Refresh game data**. For the whole library, use **Settings > Advanced > Recheck achievement lists**:
lists otherwise check themselves only every 3 days.

## Notifications do not appear

1. Read the Notifications row of the game's **Game Health** panel: it says how the last notification
   was sent, and why.
2. Try the test buttons under **Settings > Notification**.
3. Check the delivery mode and preset. On **Automatic**, a missing in-game popup is often replaced by
   a Windows notification on purpose: see [Notifications](notifications.md#how-automatic-decides).
4. Check that Windows allows notifications from AW Next.
5. If it happens only while playing, turn on **Priority notifications** under **Settings >
   Notification** and accept Windows' request.
6. Try the game in borderless mode instead of exclusive fullscreen.

If the library updates but no notification shows, the problem is the notification. If the library
does not update either, check the game's source first.

## The OBS browser source stays empty

1. Press **Preview** under **Settings > Captures > OBS browser source**, or open
   `http://127.0.0.1:8082/obs/?test=1`. If a sample card shows every ten seconds, AW Next works and the
   problem is the source's settings in OBS.
2. Nothing at all: another program, or a second AW Next, uses port 8082.
3. A blank page between unlocks is normal.
4. Check that **Local broadcast (port 8082)** is on under **Settings > Notification > Integrations**.

See [Show unlocks on stream (OBS)](notifications.md#show-unlocks-on-stream-obs).

## A game will not start from the Play button

Some games need administrator rights, and Windows refuses to start them the usual way (`EACCES` in
the logs). AW Next then shows the Windows prompt (UAC) for the game alone; confirm it and the game
starts. If that fails too, AW Next offers to try again as administrator. Closing the prompt simply
cancels the launch.

## Playtime is not tracked

AW Next follows the game's executable. If a launcher or a differently named program starts instead,
right-click the game, open its settings, pick the executable that stays open while you play, and
restart the game.

To correct a wrong total, use **Achievements & playtime > Edit playtime…** (see
[Editing a game's playtime](advanced.md#editing-a-games-playtime)).

## PlayStation trophies do not import

- *The PlayStation session has expired*: connect the account again in **Settings > Accounts**.
- *PlayStation asks to slow down* or *Paused by PlayStation*: Sony limits requests. Press **Refresh
  now** a few minutes later; it continues where it stopped.
- *No trophy list on this account yet*: the account has no trophies to import.

## An update is stuck or refused

If a download keeps failing on the same file, use **Settings > Advanced > Clear caches**, then check
for updates again. Only files that can be downloaded again are deleted.

### Update refused

Every update is checked against the project's own signing certificate before it
installs. A refusal almost always means the file was damaged or changed: clear caches as above, or
download again from the
[official Releases page](https://github.com/Shirowwww/Achievement-Watcher-Next/releases).

## Antivirus or SmartScreen warning

Releases are signed with the project's own certificate (`CN=Shirow`), not one from a public
authority, so Windows SmartScreen may warn. You never need to install the certificate, and AW Next
installs an update only if it carries that exact signature. Download only from the
[official Releases page](https://github.com/Shirowwww/Achievement-Watcher-Next/releases). Never switch
off your system protection; report a quarantined file from an official release to your antivirus
vendor as a false positive.

### Checking a release yourself

Every published installer can be looked up on VirusTotal by its SHA-256:

```powershell
Get-FileHash "Achievement.Watcher.Setup.3.13.3.exe" -Algorithm SHA256
```

Open `https://www.virustotal.com/gui/file/<the hash it prints>`. For the current release that is
[the 3.13.3 installer](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195)
(`337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195`).

A few detections on a build that includes emulator files are the false positive below. What matters
is that the hash matches the published file.

### The emulator files are flagged

This is a false positive. To record achievements without the store running, a game needs a stand-in
file: the Steam emulator (GBE Fork) or a Ubisoft loader. Antivirus programs watch for exactly that.

These files are written only when:

| You | What gets written |
|---|---|
| Run a repair, from a game's menu or from Settings | the emulator or loader, into that game's folder |
| Open **Settings > Ubisoft / Uplay R1/R2** | the bundled loaders, into AW Next's cache |
| Turn on **Automatically fix newly detected games** | the same, during a scan, for each game that needs it |
| Set up the achievement proxy on a Ubisoft game | the proxy DLLs, downloaded once into AW Next's cache, then into that game's folder |

Starting AW Next writes none of them. Automatic repair is off by default and warns you before it
starts, with an option to add a Windows Defender exclusion.

If a file is quarantined, AW Next reports it with a button to allow the folder in Windows Defender and
another to put the files back. **Settings > Ubisoft / Uplay R1/R2 > Restore integrated DLLs** also
restores the loaders at any time.

Allow the file your antivirus named, or exclude `%APPDATA%\Achievement Watcher Next\cache`. If the copy
in a game folder keeps being removed, exclude that folder too. Windows Defender may call the GBE Fork
download `Trojan:Win32/Suschil!rfn`: it is the same false positive.

Both are open-source projects: the Steam emulator comes from the official
[GSE Fork releases](https://github.com/Detanup01/gbe_fork), and the Ubisoft loaders are in
`app/resources/uplayR1/` and `app/resources/uplayR2/` in the repository. The achievement proxy is
built from `tools/uplay-proxy/` (Mofi's Ubisoft_Ach_Hub) and attached to AW Next's releases. AW Next
checks all of them against known fingerprints before any repair uses them.

### An antivirus reacts while AW Next runs

Some antivirus programs (Kaspersky, Bitdefender) judge what a program does. If yours reacts, note the
exact detection name and report the file as a false positive. For Kaspersky, use
[opentip.kaspersky.com](https://opentip.kaspersky.com): look the file up, then **Submit to
reanalyze**.

## The window does not open

- Click the tray icon, in case the app started hidden.
- End a stuck AW Next process in the Task Manager, then start it again.
- If `ELECTRON_RUN_AS_NODE` is set in your environment variables (some development tools set it),
  remove it: it makes AW Next start without a window.
- If the window appears long enough, try **Settings > General > Disable hardware acceleration**.
- Check `renderer.log` and `Achievement Watcher.log` for the first error.

## Start with a fresh profile

Only after backing up what you want to keep:

1. Quit AW Next from the tray.
2. Rename `%APPDATA%\Achievement Watcher Next` to `Achievement Watcher Next.backup`.
3. Start the app and try again.

If the problem is gone, copy back only what you need. Renaming keeps a way back; deleting does not.

## Report the problem

Search the [existing issues](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) first. If
none matches, open one with the app version, your Windows version, the source involved, the steps,
and the exported logs.

---

**See also:** [FAQ](faq.md) for short answers · [Advanced tools](advanced.md) for maintenance,
cache clearing and resets · [Game Health](game-health.md) for single-game problems.

For technical details: the [Goldberg/GBE reference](goldberg-gbe.md) and the
[Architecture](architecture.md).

<div align="center">

[← Documentation](README.md) · [Getting started](getting-started.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
