# Achievement tracker FAQ

Short answers to the usual questions, each with a link to the guide that covers it.

## Getting set up

### Do I need a Steam Web API key, or an account?
No. Achievement lists come from public sources that need no key. Your Steam unlocks are read from
Steam's files on this PC, so a private profile works for every game played here. Accounts are
optional: **Settings > Accounts** connects Steam, Epic, Xbox PC, PlayStation, EA, Rockstar Games or
RetroAchievements to add what this PC cannot see, such as games played elsewhere. Sessions are stored
encrypted on this PC. See [Connected accounts](sources.md#connected-accounts).

### Which platforms does it run on?
Windows 10 and 11, and Linux (x64). Nothing else needs to be installed.

### Does it run on Linux or the Steam Deck?
On Linux, yes, as a beta: a native AppImage for GNOME and KDE Plasma, under Wayland or X11. It finds
games run with Steam and Proton, Wine, Lutris, Heroic or Bottles, and updates itself. On the Steam
Deck it works too, as a beta, in Desktop Mode and in Game Mode with the Decky plugin. See [Linux and the Steam Deck](linux.md).

### Does it support RetroAchievements?
Yes. Turn on **RetroAchievements** in **Settings > Consoles & ports**, then enter your username and
Web API key in **Settings > Accounts**. Your games come in on their own, and new unlocks are announced
while the emulator runs. See [RetroAchievements](sources.md#retroachievements).

### Does it show PlayStation trophies?
Yes. Connect your PlayStation account in **Settings > Accounts** (you sign in on Sony's page) and your
games and trophies come in, with Sony's rate for each trophy. The sign-in lasts weeks and renews by
itself. A jailbroken PS3 or PS4 can also be read over FTP from the same tab. See
[Connected accounts](sources.md#connected-accounts).

### Does it work offline?
Yes, for local games and anything seen before. Names, descriptions and artwork are downloaded once and
kept in `%APPDATA%\Achievement Watcher Next\steam_cache` (`~/.config/Achievement Watcher Next/steam_cache`
on Linux).

### Do I lose anything by choosing Simple mode?
No. Simple hides controls and turns nothing off. Switching back shows every control with its value.
See [Getting started](getting-started.md#simple-and-advanced).

### Can it show games I own but never installed, or unlocks from another PC?
Yes. Set the Steam source to **Owned** and connect your Steam account, then turn on **Add the games
you own** or **Add the games shared with you through Steam Family** in **Settings > Accounts**. Both
are off by default because a large library makes the first scan much longer. A game with nothing on
this PC is then read from your Steam profile, whose game details must be public. See
[Connected accounts](sources.md#connected-accounts).

## The library

### A game is missing
Check that its source is on in **Settings > Sources** (or **Consoles & ports**), run **Smart Find**
under **Settings > Folders**, and turn off **Show installed games only**. The full checklist is in
[Troubleshooting](troubleshooting.md#a-game-is-missing).

### A game shows "No achievements"
The game has no achievements. It stays in the library, keeps counting playtime, and is left out of
completion stats. The **"No achievements" label** setting in **Settings > Appearance > Library tiles**
writes those words on its tile or leaves it blank.

### A game shows 0% although I have unlocked achievements
AW Next finds the achievement list but no unlock file. Open the game's [Game Health](game-health.md)
panel: it names the missing piece and offers the repairs that apply.

### A game I added by hand says "Playtime only"
AW Next counts its playtime, but nothing on this PC records its achievements yet. Apply an emulator
fix, or add the folder where the game saves its unlocks. See [Game Health](game-health.md#the-states).

### A repack folder or "QuickSFV" shows up as a game
Older versions mistook repack installers and tools for games. AW Next now skips them. Hide or remove
the old entries once; they do not come back.

### A game I added to Steam with LuaTools or SteamTools shows no achievements
Launch it through Steam and unlock something: Steam records the unlock, and AW Next reads it whatever
the Steam setting in **Settings > Sources**. GreenLuma games are read too: with Steam
games turned off, only those your connected Steam account owns can stay hidden.

### Why does the same game appear twice?
It was found by two sources. **Merge Duplicates** in **Settings > General** combines them. If one entry
is an old save folder, remove it (removed games are listed at the bottom of **Settings > General**).

### A game update added achievements and I do not see them
A list checks itself again every 3 days. To check now, use **Settings > Advanced > Recheck achievement
lists**.

### A game was matched to the wrong Steam release
Right-click it and choose **Set AppID manually...**. See
[Set a game's AppID by hand](advanced.md#set-a-games-appid-by-hand).

## Notifications

### Nothing appears when I unlock something
Start with the Notifications row of that game's [Game Health](game-health.md) panel, then follow
[If a test or unlock does not appear](notifications.md#if-a-test-or-unlock-does-not-appear).

### The overlay popup does not show in one particular game
The game is probably in exclusive fullscreen, where the popup cannot be drawn. On **Automatic**, AW
Next shows a Windows notification instead. If nothing gets through, switch the game to borderless. See
[how Automatic decides](notifications.md#how-automatic-decides).

### Notifications are hidden while I play
That is Windows' Do Not Disturb. Turn on **Priority notifications** and accept Windows' request. See
[Priority Windows notifications](notifications.md#priority-windows-notifications).

### Can I change how the popup looks, or share a design?
Yes. Ten presets come with the app, the **Notification presets** tab makes your own, and any preset exports to
one `.awpreset` file. See [Notification presets](presets.md).

### Can I put unlocks on my stream?
Yes, with a Browser source in OBS. The address is in **Settings > Captures > OBS browser
source**. See [Show unlocks on stream (OBS)](notifications.md#show-unlocks-on-stream-obs).

### Is the overlay the same thing as the popup?
No. The popup announces one unlock. The **overlay** is the full achievement list you open with
`Ctrl+Shift+K` while a game runs. See the [Overlay guide](overlay.md).

### On Linux, Ctrl+Shift+K does nothing in my game
Under Wayland, AW Next cannot see keys pressed in a native Wayland game. Bind a key in your desktop's
keyboard settings to `/home/you/.local/bin/achievement-watcher --toggle-overlay`, with your user name
in place of `you`. See [Overlay shortcut](linux.md#overlay-shortcut).

## Safety and data

### Does AW Next modify my games, or send anything off my PC?
Reading achievements changes nothing. The repair tools (a game's right-click **Emulator & tools** menu,
and the emulator tabs in Settings) write into a game folder, always after you confirm and with a
backup; automatic repair is off by default. Use them only with games you own. Apart from lookups and
the accounts you connect, nothing leaves this PC. See [What leaves this PC](README.md#what-leaves-this-pc).

### My antivirus flagged or removed a file
It is almost certainly the Steam emulator, a Ubisoft loader or the Ubisoft achievement proxy, and a
false positive: these files stand in for Steam or Ubisoft Connect, which is what antivirus programs
watch for. They are written only when you run a repair, set up the proxy, open the Ubisoft tab, or
turn on automatic repair. Allow the file, or exclude
`%APPDATA%\Achievement Watcher Next\cache`. Never switch your protection off. See
[Troubleshooting → Antivirus](troubleshooting.md#antivirus-or-smartscreen-warning).

### Windows SmartScreen warns about the installer
Releases are signed with the project's own certificate rather than a commercial one, so SmartScreen may
ask you to confirm. You never need to install that certificate, and the built-in updater installs only
files signed with it. Download only from the
[official releases page](https://github.com/Shirowwww/Achievement-Watcher-Next/releases). To check an
installer yourself, run `Get-FileHash <installer> -Algorithm SHA256` and open
`https://www.virustotal.com/gui/file/<hash>`. The current release is
[3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195).
See [Troubleshooting → Checking a release yourself](troubleshooting.md#checking-a-release-yourself).

### On Linux, why does a keyring prompt appear?
AW Next encrypts your sign-ins with your desktop keyring. With automatic login the keyring stays
locked, so the desktop asks you to unlock it. Cancelling is safe: the app keeps working and asks again
at the next start. See [Keyring prompt](linux.md#keyring-prompt).

### Where is my data, and does updating lose it?
Everything is in `%APPDATA%\Achievement Watcher Next` (`~/.config/Achievement Watcher Next` on Linux),
and updating keeps it. The first launch also imports an older Achievement Watcher folder without
changing it. Updates download only what changed. See
[Updates and existing data](getting-started.md#updates-and-existing-data).

### Can I get a fix before the next release?
Yes, from a nightly build, published on the GitHub releases page and in the #nightly channel on
Discord. Nightlies are newer but less tested. Choose **Settings > General > Update channel > Nightly**,
and switch back to **Stable** at any time. See [Nightly builds](getting-started.md#nightly-builds).

### How do I move to a new PC, or back up my setup?
**Settings > Advanced > Profile backup > Export profile…** saves your settings, library choices,
presets, themes, covers and playtime in one `.awbackup` file. On the new PC, choose **Restore
profile…**; it applies at the next start. Sign-ins are not saved, so connect your accounts again. Turn
on **Include emulator saves** before exporting to bring the achievements and saves of your emulated games
too. See [Profile backup](advanced.md#profile-backup).

### Is there a portable version?
Yes. The portable ZIP keeps the app and its data in one folder. When a new version is out, it opens
the release page instead of installing it; extract the new archive over the old folder and your data
stays.

### How do I quit completely?
Closing the window keeps AW Next in the system tray so tracking continues. Quit from the tray menu.

## The project

### Does it work with Goldberg, GBE Fork and CODEX games?
Yes. AW Next reads the files Goldberg, GBE Fork, CODEX, RUNE and CPY write, and can install and repair
GBE Fork for a game. See [Compatible sources](sources.md) and
[Goldberg and GBE Fork setup](emulator-setup.md).

### Is this the same app as Xan105's Achievement Watcher?
It is its continuation, after darktakayanagi's 2.x branch, with a current runtime, Linux support, more
sources and a per-game health report with guided repairs. See the [Comparison](comparison.md).

### Can it get me games, keys or accounts?
No, and the issue tracker cannot help with that either. AW Next contains no game files and does not
bypass online ownership checks.

### I found a bug or have an idea
[Open an issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) with the app version,
your Windows version (or Linux distribution and desktop), the source involved and the logs. Report a
security problem privately through the
[security policy](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md). For
questions, ask on the [Discord server](https://discord.gg/DjTMrDsXTh).

---

**Still stuck?** [Troubleshooting](troubleshooting.md) goes through each problem in order.

<div align="center">

[← Documentation](README.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
