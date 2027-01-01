# Achievement notifications and popups

AW Next announces an unlock with a Windows notification (toast), a popup over the game (the
overlay), or both. The default, **Automatic**, picks the right one for each game, so most people
change nothing.

Everything below is in **Settings > Notification**, except screenshots, clips and the OBS source,
which are in **Settings > Captures**.

On Linux the notification is the desktop's own (GNOME or KDE) and the overlay works the same way.
Do Not Disturb and priority notifications there are covered in [Supported desktops](linux.md#supported-desktops).

<div align="center">
<picture><source srcset="assets/shot/notifications-panel-800.webp 800w, assets/shot/notifications-panel-1280.webp 1280w, assets/shot/notifications-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/notifications-panel.png" width="720" height="528" alt="Settings - Notification"></picture><br>
<sub>One delivery mode, one preset - Automatic handles the rest</sub>
</div>

## Choose a delivery mode

| Mode | What you get |
|---|---|
| **Automatic** (default) | The popup over the game when it can be shown, a Windows notification when it cannot. |
| **In-game overlay** | Always the popup, even in exclusive fullscreen, where it may stay invisible. If it cannot display at all, a Windows notification is sent instead. |
| **Windows notification** | Always the Windows notification. |
| **Both** | Both at once. |

The library window can stay closed: the background tracker sends the notifications.

<div align="center">
<picture><source srcset="assets/shot/notification-popup-800.webp 800w, assets/shot/notification-popup.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="screenshot/notification-popup.png" width="440" height="126" alt="An unlock popup" loading="lazy" decoding="async"></picture><br>
<sub>The overlay popup, drawn by the selected preset with the game's own artwork</sub>
</div>

> [!TIP]
> Use the test buttons after changing the mode. A test that works proves the display; a real unlock
> also needs the game to be tracked correctly.

### How Automatic decides

| Situation | What happens |
|---|---|
| Nothing covers the screen, or the game is borderless or windowed | The popup over the game. |
| The game is in ordinary **fullscreen** (most games) | A Windows notification, shown over the game without taking its focus. |
| The game uses **exclusive fullscreen** (older games, many OpenGL games) | Windows draws nothing over it. The notification waits in Notification Center; its sound and the controller rumble still play. Switch the game to borderless to see it. |
| The popup cannot be drawn, or failed | A Windows notification. After a failure, Windows notifications are used for ten minutes before the popup is tried again. |

The same unlock is never announced twice. AW Next does not inject anything into games.

A game's [Game Health](game-health.md) panel has a Notifications row. It says how the last
notification was delivered and why, for example *Working - Windows fallback active*, and whether
Windows held it back.

### Local broadcast

**Local broadcast (port 8082)** (Advanced mode) sends every notification to other programs on this
PC, such as stream overlays.

- It is on by default, only reachable from this PC, and shows nothing itself.
- Turn it off if you do not use it.
- The same address serves the [OBS browser source](#show-unlocks-on-stream-obs).

### Delivery on Linux

On Linux, **Delivery on Linux** sets how each kind of notification arrives: unlocks, rare unlocks,
100% completion, each emulator, progress and playtime.

| Choice | What you get |
|---|---|
| **Automatic** (default) | Follows the mode above, and uses the Steam toast in Game Mode when the Decky plugin is installed. |
| **Animated popup** | AW Next's own popup. |
| **Steam toast (Decky)** | Steam's own notification, through the [Decky plugin](#the-decky-plugin). |
| **System notification** | The desktop's notification. |

## Priority Windows notifications

Full-screen games and Windows' automatic rules can turn on **Do Not Disturb**, which hides ordinary
notifications. **Priority notifications** lets achievement unlocks through.

1. Turn on **Priority notifications**.
2. Windows asks once whether AW Next may send them. Accept.

You can change the answer later in Windows' notification settings. The option is off by default,
covers unlocks and completions only (not progress or playtime), and needs Windows 11. On Windows 10 it
does nothing. See
[Microsoft's app-notification documentation](https://learn.microsoft.com/en-us/windows/apps/develop/notifications/app-notifications/app-notifications-content).

## Games Steam runs

Steam shows its own popup for the games it runs, so AW Next stays quiet for them by default.

- Turn on **Steam client games** to get AW Next's notification too, with its sound, rarity and
  screenshot. It also covers games added through SteamTools, LuaTools or GreenLuma.
- To keep only AW Next's, turn off **Steam > Settings > Notifications > I unlock an achievement**.

## Look and sound

### The popup's look

The look of the popup is a **preset**: ten come with the app, and you can make and share your own.
See [Notification presets](presets.md). **Opacity** (30% to 100%) sets how see-through the
popup is.

### Sounds

- **Sound** takes `.wav`, `.mp3`, `.ogg`, `.flac`, `.m4a` or `.aac` files. **Random** plays a
  different one of yours each time.
- **Rare achievement sound**, **100% completion sound** and **Progress sound** (Advanced mode) give
  those popups their own sound, or **None** for silence.
- **Bronze sound**, **Silver sound** and **Gold sound** (Advanced mode) follow the tier the popup shows,
  in both rarity displays and for real console trophies. Left on **Same as unlocks**, they keep the rare
  sound if it applies, otherwise the usual one. Each tier has its own volume too.
- A sound chosen for one game in its own panel still wins, except that a game set to silent stays
  silent.
- A shared preset can carry its own sound, which replaces the one chosen here. See
  [Share a preset](presets.md#share-a-preset).
- Volume goes from 0% to 200% for the popup. **Rare volume**, **Platinum volume** and **Progress
  volume** (Advanced mode) set those popups apart; left on their default, they follow the main volume.
  Windows notifications play at the system volume.
- Duration follows the preset or a fixed time you set. Playtime notifications are silent.

### Emulators and recomp

**Emulators and recomp** gives each console its own preset, sound and volume:

- **Xbox 360: Xenia, recomp, profiles**
- **PlayStation 3: RPCS3, recomp**
- **PlayStation 4: shadPS4, recomp**
- **PlayStation 5: Kyty**

Recompiled PC ports follow their console's choice. **Same as main** keeps the main settings.

## Position and scale

Pick a corner, an edge or the centre. The position is measured against the whole screen, so a popup
at the bottom sits on the screen's edge, not above the taskbar.

- **Reposition** lets you drag the popup anywhere. That custom spot is kept as you left it, and is
  brought back into view if its monitor is gone.
- **Scale** resizes the whole popup.
- **Position per preset**, in the **Notification presets** tab, gives one preset its own position
  and distance from the edge, so an emulator's preset can sit in another corner. **Same as main**
  follows the settings above, and a position set in a game's own panel still comes first.
- With several screens, the popup shows on the screen of the game you are playing. Windows
  notifications always show on the main screen.

### Progress popups

Progress popups announce a counter moving forward (kill 50 enemies, travel 100 km).

- **Progress position** and **Progress scale** (Advanced mode) give them their own place and size.
- **Progress milestones** (Advanced mode) shows one only each time a counter passes another 10, 25
  or 50% of its goal. The unlock itself is always shown.

The overlay list has its own keyboard shortcuts (see the
[Overlay guide](overlay.md#keyboard-shortcuts-overlay-open)) and can be driven with a gamepad (see the
[Controller guide](controller.md)).

### Playtime popups

With **Playtime notifications** on, a popup says when a game starts and how long you played when it closes.

- **Game launch preset** and **End of session preset** pick the preset that draws each popup, so the two can look different. **Same as unlocks** keeps the unlock preset and position. Another preset is used for every game, even one with a preset of its own, at the position **Position per preset** gives it, if any.
- **Game launch** and **End of session** take your own title and text: `{game}` is the game's name, `{duration}` how long you played. A box left empty keeps the usual text. The same words show in the popup and in system notifications.
- **Achievement progress bar** (off by default) adds a bar with the achievements unlocked so far, such as 12/50, to both popups and to system notifications. It needs a game your library has an achievement list for.
- In **Notification presets**, **Playtime start** and **Playtime end** above the preview show how a preset draws them.

## Per-game behavior

Open a game's tools panel and choose **Notification** to give that game its own preset, position,
sound or scale.

- Anything you leave alone follows the global setting.
- The test buttons there preview that game with its artwork without touching your progress.
- Right-click a game and choose **Mute progress notifications** to silence its progress popups while
  keeping its unlocks.
- For a game that shows its own achievement popups, right-click it and untick **Game settings > Show
  notifications**. AW Next still tracks it but shows no popup or system notification for it,
  playtime included. Screenshots, clips and the OBS browser source still follow its unlocks.

### Rare achievements

A rare achievement shows its unlock rate and the preset's rare style:

| Grade | Unlock rate |
|---|---|
| **Gold** | 5% or less |
| **Silver** | up to 10% |
| **Bronze** | up to 15% |

Change these limits with **Settings > General > Rarity thresholds** set to Custom (Advanced mode).

### Trophy mode

Set **Settings > General > Rarity badges** to **All, PlayStation style** to grade every achievement
by its unlock rate, as PlayStation trophies are:

| Grade | Unlock rate |
|---|---|
| **Gold** | under 20% |
| **Silver** | under 50% |
| **Bronze** | otherwise, or when the rate is unknown |

**Rarity thresholds** moves those limits. The grades show in the game page, the overlay, the profile
and the notifications.

<div align="center">
<picture><source srcset="assets/shot/trophy-profile-800.webp 800w, assets/shot/trophy-profile-1280.webp 1280w, assets/shot/trophy-profile.webp 1410w" sizes="(max-width: 700px) 100vw, 440px"><img src="screenshot/trophy-profile.png" width="440" height="95" alt="The profile header with platinum, gold, silver, bronze and common trophy counts" loading="lazy" decoding="async"></picture><br>
<sub>The profile counts every unlock by grade, with platinum for finished games</sub>
</div>

<div align="center">
<picture><source srcset="assets/shot/trophy-game-panel-800.webp 800w, assets/shot/trophy-game-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 560px"><img src="screenshot/trophy-game-panel.png" width="560" height="671" alt="A game page where each achievement is graded gold, silver or bronze" loading="lazy" decoding="async"></picture><br>
<sub>On a game's page each achievement carries its grade and the share of players who have it</sub>
</div>

<div align="center">
<picture><source srcset="assets/shot/notification-popup-trophy-800.webp 800w, assets/shot/notification-popup-trophy.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="screenshot/notification-popup-trophy.png" width="440" height="126" alt="An unlock popup drawn in the gold style" loading="lazy" decoding="async"></picture><br>
<sub>A gold unlock in the AW Next preset</sub>
</div>

### Platinum

- Every source can show the platinum popup when a game is finished. A game's own "earn every
  achievement" achievement counts as its platinum. So does a "collect all trophies" one when it is
  the last you unlock: the platinum popup then shows it once, with its name and icon.
- With a PlayStation account connected in **Settings > Accounts**, a game that also came out on
  PlayStation uses its real trophy list: each achievement takes the grade of the matching trophy, and
  the real platinum shows with its name and icon. PlayStation emulators keep their own trophies.
- By default the platinum comes once the base game is done, as on PlayStation, without the DLC.
  **Settings > Notification > Platinum requires** switches between **Base game** and **DLC included**.
  With **DLC included**, a game's own platinum achievement earned before the rest of the list shows as an
  ordinary achievement. The platinum comes when everything is unlocked.
- **Settings > Notification > PlayStation trophy pictures** (off by default) gives an unlock the picture
  of its PlayStation trophy when that picture has no background. Many trophies are plain squares too:
  those, and games with no PlayStation list, keep their usual picture.
- In a game with DLC, **Platinum only** on the game page hides what the platinum does not need.
- **Solo platinum**, on the same page, leaves a game's multiplayer and online achievements out of its
  platinum, its total and its percentage. Right-click an achievement to leave it out or count it again.

Achievements Steam removed from a game no longer count: they stay greyed at the bottom of its list,
marked *No longer on Steam*. AW Next notices within 3 days, or right away with
**Settings > Advanced > Recheck achievement lists**.

## Show unlocks on stream (OBS)

Capturing the popup as a window does not work, because it only lives a few seconds. Use a
**Browser** source instead.

1. In **Settings > Captures > OBS browser source** (Advanced mode), **Preview** opens the page in
   your browser with a sample unlock every ten seconds, and **Copy link** copies its address.
2. In OBS: **+ > Browser**, and paste the address into **URL**.
3. Set any **Width** and **Height**. The card fills the box.

The source shows the same preset, artwork and rarity as the popup, and the test buttons fire into it
whatever the delivery mode.

> [!TIP]
> **A bigger source gives a sharper card.** Make the source about twice the preset's size and scale
> it down by half in your scene. `http://127.0.0.1:8082/obs/_config` gives both sizes.

### Options

Add them to the address, `?first=x&then=y`:

| Option | Effect |
|---|---|
| `?test=1` | A sample unlock every ten seconds, to place the source. Remove it afterwards. |
| `?scale=2` | A fixed zoom instead of filling the source. `?scale=app` uses the scale set in Settings. |
| `?duration=8000` | Keeps each card on screen for that many milliseconds. |
| `?sound=1` | Plays the notification sound in the source, so it reaches the stream without capturing desktop audio. Tick **Control audio via OBS** on the source. |
| `/obs/preset/Xbox/` | Uses that preset for the stream, whatever the desktop uses. Your own presets work too. |

### Notes

- The page stays blank between unlocks and costs nothing until one pops.
- Only this PC can reach it.
- Only the first copy of AW Next serves the address. If a second copy, or another program, holds
  port 8082, the source stays empty: close the extra one and it reconnects within seconds.
- If the source stays blank on a real unlock, check that the test buttons work, then that the
  **Local broadcast (port 8082)** row is on.

## Achievements on Steam's library pages

Steam shows no achievements for a non-Steam shortcut. Two add-ons fill that gap:

- The Millennium plugin (in the repository's `millennium/` folder) adds them to the shortcut's
  page: Steam's own Achievements section, the counter, the full list and the Big Picture "Your stuff"
  tab. A shortcut is matched best when it starts the same exe as the game's **Executable** in AW Next.
- The Playnite extension in `playnite/` does the same for a Playnite library, and also works
  while AW Next is closed, from the list of its last scan.

Each one's README covers the install. On Windows, AW Next keeps both up to date once installed.

### Write your own plugin

Connect to `ws://127.0.0.1:8082` and ask for one game:

```json
{ "cmd": "bridge-game", "id": "r1", "exe": "D:\\Games\\Pinyon Shift\\pinyon_shift.exe", "launchOptions": "", "steamAppId": 0, "name": "Forza Horizon" }
```

Every field but `cmd` is optional. AW Next tries the exe, a game folder or ROM in the launch
options, the Steam AppID, a launcher in the game folder, the exe name, then the exact title, and
answers "not found" when a step fits several games. The reply:

```json
{ "cmd": "bridge-game", "id": "r1", "bridge": 1, "found": true,
  "game": { "id": "x360-4D5309C9", "name": "Forza Horizon", "total": 50, "unlocked": 12,
    "achievements": [{ "id": "1", "name": "...", "description": "...", "icon": "https://...", "iconLocked": "https://...",
      "hidden": false, "rarity": 12.5, "unlocked": true, "unlockedAt": 1790000000 }] } }
```

- `unlockedAt` is in Unix seconds. `rarity` and `progress` (`{ "current": 6, "max": 50 }`) appear only
  when known. An icon stored on this PC comes as an `http://127.0.0.1:8082/bridge/icon/...` address.
- When an unlock on the feed carries the game's `id` in `appID`, ask again to refresh.
- Only Steam's own pages (`https://steamloopback.host`) and native programs may connect; websites are
  refused. A websocket password, when set, is required.
- Do not connect as `?client=decky`: that name is kept for Decky plugins up to 0.1.0, and tells AW
  Next that Steam shows the notifications.

## The Decky plugin

On Linux, the Decky plugin shows AW Next's notifications as Steam notifications in Game Mode, and
adds a Quick Access panel with your achievements, in AW Next's language. It talks to AW Next through
a local bridge, never the network.

- AW Next writes `aw-next-decky/bridge.json` beside a socket in your runtime folder
  (`$XDG_RUNTIME_DIR`). Both are readable by your user only, and the file holds a token made for each
  run of AW Next.
- The plugin reports each notification back: handed to Steam, shown, clicked or failed.
- If Steam was not handed the notification within 2.5 seconds, or the plugin says it failed, AW Next
  shows its own popup instead. A notification is never shown twice.
- Plugins up to 0.1.0, which read the local broadcast, still work for now. Update the plugin.

The plugin's [README](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/decky/README.md)
explains how to build and install it.

## Screenshot souvenirs

**Screenshot on unlock** (**Settings > Captures**) saves a picture of the screen just after an
achievement pops, popup included.

- The file is `<folder>\<game>\<achievement> - <date>.png`.
- The folder is `Pictures\Achievement Watcher Next` unless you pick another; **Open folder** opens it.
- With several monitors, it captures the one the game is on.
- The picture is taken once the popup's text is drawn and has stopped moving. A popup that draws
  nothing within 15 seconds gets no screenshot; its clip is still saved.

**HDR screenshots** (Advanced mode, Windows) is set to **Automatic**: when Windows HDR is on for the
game's screen, the colours are converted so the picture does not look washed out. If that fails, a
normal screenshot is taken, so nothing is lost.

**For which achievements**, in both the screenshot and the video clip section of **Settings > Captures**,
picks the rarities worth a capture: screenshots for bronzes and clips for silvers and golds, for example.
The rarities are the ones your popups show, and every unlock is captured until you choose.

**Size warning**, further down, is off by default. Pick a size and AW Next tells you once when your
screenshots and clips together go past it. The page also shows how much they take right now. Nothing is
ever deleted for you.

## Video clips

**Video clip on unlock** (**Settings > Captures**) works like a console's trophy video. It is off
until you turn it on.

1. While a tracked game runs, the last seconds of play are kept in memory.
2. When an achievement pops, the stretch around it is saved as
   `<folder>\<game>\<achievement> - <date>.mp4`, in `Videos\Achievement Watcher Next` unless you pick
   another folder.
3. Achievements unlocking close together share one clip, unless **Unlocks close together** is set to
   **One per achievement**.

<div align="center">
<picture><source srcset="assets/shot/video-clip-panel-800.webp 800w, assets/shot/video-clip-panel-1280.webp 1280w, assets/shot/video-clip-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/video-clip-panel.png" width="720" height="528" alt="Settings, Captures: the Video clip section with its on/off switch" loading="lazy" decoding="async"></picture><br>
<sub>The Video clip section sits in the Captures tab and is off until you turn it on</sub>
</div>

### Clip settings

Most rows show in Advanced mode only. The size shown under them is the most one clip can take.

| Setting | Choices | Default |
|---|---|---|
| Clip length | 10 to 60 seconds | 20 s |
| Before the unlock | From 0 seconds to the whole clip. Raise it if notifications come late in heavy games | Half the clip |
| Format | H.264, HEVC or AV1, saved as MP4 | H.264 |
| Resolution | Screen, 2160p, 1440p, 1080p or 720p, never above the screen | 1080p |
| Frame rate | 30 FPS, 60 FPS or Unlocked (your screen's rate) | 30 FPS |
| Quality | Low, Medium or High | Medium |
| Sound | Game only, or the whole PC | Game only |
| Recorded area | The game's window, or the whole screen | Game window |
| Unlocks close together | One clip for all of them, or one per achievement | One clip |
| Recorder (Windows) | AW Next, NVIDIA Instant Replay or AMD Instant Replay | AW Next |
| Delete the driver's replay | Enabled or Disabled | Disabled |
| Join nearby saves | Enabled or Disabled | Disabled |

### Good to know

- **Cost.** Nothing runs while no game does. Recording uses the graphics card's video encoder, well
  under 1% of the processor and about 70 to 110 MB of memory. Nothing is written until an unlock.
- **Format.** H.264 plays everywhere, Discord and phones included. HEVC and AV1 make smaller files;
  AV1 needs a GeForce RTX 40, Radeon RX 7000, Intel Arc or newer. Without the chosen format, the clip
  is recorded in H.264. A card with no H.264 encoder records on the processor, at 1080p and 30 FPS at
  most.
- **Game window** films the game alone, without other windows or AW Next's popups. On Windows 10 the
  screen is cropped to the game's window instead, so a window over the game still shows. **Whole
  screen** films the game's monitor, popups included. A very old game in exclusive fullscreen may
  record black frames.
- **Game only** leaves out voice chat and music. When that is not possible, the whole PC is recorded.
- With Windows HDR on, clips get the same colour correction as screenshots.
- If the recorder stops answering, AW Next restarts it, and gives up on that game after five tries.
- **NVIDIA or AMD Instant Replay** lets the graphics driver record instead. After each unlock it saves
  its replay, and the unlock is cut out of that file without re-encoding; for AMD, AW Next presses your
  Save Instant Replay shortcut. Turn on Instant Replay and desktop capture in the NVIDIA App or AMD
  Software first. **Delete the driver's replay** then removes only the file saved for that clip, and
  only if nothing changed it. **Join nearby saves** keeps each replay up to 145 seconds (32 files or
  16 GB at most), so an unlock close to an earlier one is cut across both.

## Seeing a souvenir again

- Right-click an unlocked achievement and pick **Show screenshot** or **Show clip** to open it in a
  viewer, with **Show in folder** to find the file.
- In the in-game overlay, the small buttons under **Unlocked** open the same viewer. On a controller,
  left and right browse, A plays a clip and B closes.
- Renaming the game or changing the app's language does not lose the link.

## If a test or unlock does not appear

1. Check that notifications are on, and read the Notifications row of the game's
   **[Game Health](game-health.md)** panel.
2. Check that the background tracker is running.
3. For the popup, pick a valid preset and test again outside an exclusive fullscreen game, or use
   **Automatic**.
4. If a full-screen game or Do Not Disturb hides Windows notifications, turn on **Priority
   notifications** and accept Windows' request.
5. Check AW Next in Windows' notification settings.
6. Open **Settings > Advanced > Diagnostics** and look at the logs.

If that does not help, see [Troubleshooting](troubleshooting.md#notifications-do-not-appear).

<div align="center">

[← Documentation](README.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
