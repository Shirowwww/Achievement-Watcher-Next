# Achievement tracker for Linux and Steam Deck

AW Next runs natively on Linux (x64), not through Wine. It follows games run with Steam and Proton,
Wine, Lutris, Heroic or Bottles, native Linux games and the supported emulators, with the same
library, popups, overlay and playtime as on Windows.

The Linux build is a **beta**: it was tested on GNOME and KDE Plasma and with test games, but not on
many real machines. If something does not work, an
[issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) with your distribution, desktop
and logs helps most.

## Install

1. Download `Achievement.Watcher.<version>.AppImage` from the
   [latest release](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest).
2. Put it in a folder of your own, such as `~/Applications`, and make it executable: in the file
   manager, **Properties > Allow executing file as program**, or in a terminal:

   ```bash
   chmod +x Achievement.Watcher.*.AppImage
   ```

3. Start it and follow the first-run guide (see [Getting started](getting-started.md)).

If it does not start, install FUSE 2: `libfuse2t64` on Ubuntu 24.04 and later, `libfuse2` on older
Ubuntu and Debian, `fuse-libs` on Fedora, `fuse2` on Arch.

AW Next adds itself to the application menu. **Settings > General > Launch at startup** starts it in
the tray at each login. Your data is in `~/.config/Achievement Watcher Next`.

## Updates

The AppImage updates itself from the same releases as the Windows app, after asking. If a game is
running, it waits until the game closes. Nightly builds update the same way (see
[Nightly builds](getting-started.md#nightly-builds)).

The new file has the new version in its name. If you made your own launcher for the AppImage, point it
at `~/.local/bin/achievement-watcher`, which always follows the current file.

## Supported desktops

Tested on GNOME and KDE Plasma (Wayland and X11), and on Hyprland and COSMIC. Other desktops may work
but have not been tried.

- **Wayland**: AW Next restarts itself once through XWayland so its popups and overlay stay above
  games. Without XWayland (`xwayland.enabled = false` on Hyprland) it still works, but the desktop
  places the popups like ordinary windows, and a popup takes the keyboard from the game while it
  shows.
- **Tray**: KDE and COSMIC show the icon as is. GNOME needs the AppIndicator extension (on by default
  on Ubuntu). Hyprland needs a bar with a tray, such as Waybar's `tray` module.
- **Notifications** are the desktop's own. Do Not Disturb hides them unless **Settings > Notification >
  Priority notifications** is on. On Hyprland, run a notification daemon such as mako, dunst or
  SwayNC; mako needs `layer=overlay` in its config to show above a full-screen game. AW Next's own
  popup shows above the game either way.
- Options that exist only on Windows are marked as such in Settings.

## Screenshots and clips

Screenshots and clips of each unlock work on X11 and Wayland. Clips use gpu-screen-recorder when it is
installed.

On Wayland, the first screenshot makes the desktop ask whether apps may take screenshots. Click
**Allow** (on GNOME and Hyprland, Enter picks **Deny**). If you denied it, run this to be asked
again:

```bash
flatpak permission-remove screenshot screenshot
```

With gpu-screen-recorder, the first clip asks which screen to share. The choice is remembered, so
later clips do not ask again, and screenshots use it too on a desktop that offers no screenshot
permission.

## Overlay shortcut

`Ctrl+Shift+K` opens the overlay while a Wine or Proton game has focus. Under Wayland, AW Next cannot
see keys pressed in a **native Wayland window** (a Linux game in Wayland mode, or Proton's Wayland
driver). For those, set a shortcut in your desktop's keyboard settings that runs this command, with
`you` replaced by your user name (write the full path, GNOME does not understand `~`):

```bash
/home/you/.local/bin/achievement-watcher --toggle-overlay
```

It opens or closes the overlay of the running AW Next, and keeps working after updates.

- **GNOME:** **Settings > Keyboard > View and Customize Shortcuts > Custom Shortcuts > Add Shortcut**.
- **KDE Plasma 6:** **System Settings > Keyboard > Shortcuts > Add New > Command or Script**.
- **KDE Plasma 5:** **System Settings > Shortcuts > Custom Shortcuts > Edit > New > Global Shortcut >
  Command/URL**.
- **Hyprland** 0.55 and later, in `~/.config/hypr/hyprland.lua`:

  ```lua
  hl.bind("CTRL + SHIFT + K", hl.dsp.exec_cmd("/home/you/.local/bin/achievement-watcher --toggle-overlay"))
  ```

  In an older `hyprland.conf`:
  `bind = CTRL SHIFT, K, exec, /home/you/.local/bin/achievement-watcher --toggle-overlay`.
- **COSMIC:** **Settings > Input devices > Keyboard > Keyboard shortcuts > Custom shortcuts > Add
  shortcut**.

On Hyprland, this window rule keeps a full-screen game full screen with the overlay above it:

```lua
hl.window_rule({ name = "aw-next-overlay", match = { title = "Achievements Overlay" }, float = true, pin = true })
```

A controller also opens the overlay (see the [Controller guide](controller.md)).

## Keyring prompt

AW Next encrypts your sign-ins with your desktop keyring (GNOME Keyring or KDE Wallet). With
**automatic login**, the keyring is locked when your session starts, so the desktop asks you to unlock
it (or create one) the first time AW Next needs it. If you cancel, AW Next keeps working and asks again
at the next start.

## Games and launchers

- **Steam**: found whether it comes from your distribution, Flathub or Snap, with its libraries on
  other disks and each game's Proton prefix. AW Next shows its own popup for Steam games only once
  **Settings > Notification > Steam client games** is on.
- **Lutris** and **Bottles**: their games are listed with their prefix.
- **Heroic**: Epic games installed through Heroic count as Epic games.
- **Xbox**: connect your Xbox account in **Settings > Accounts** to import your Xbox PC library
  with its unlocks and rarity, read from Xbox Network. The **Xbox PC** source offers **Owned** and
  **Owned + consoles**; **Installed** lists what the Xbox app installed, so it is Windows-only.
- **Plain Wine**: the `~/.wine` prefix and any prefix folder you add.
- **Native Linux games** with Goldberg or GBE Fork are read from their Linux save folders.
- **Emulators**: RPCS3, shadPS4, RetroArch and Xenia are found in their Linux folders, Flathub
  included for RPCS3 and shadPS4.

Every source works inside a game's Wine or Proton prefix, and **Smart Find** searches your home
folder, your other disks and every known prefix. **Play** starts a game through its launcher.
[Game Health](game-health.md) repairs work too, inside the game's prefix.

## Steam Deck

Steam Deck support is in **beta**. On a real Deck, Desktop Mode, the return to Game Mode and the Decky
plugin work. AW Next's own popup in Game Mode has not been confirmed there yet.

- In **Desktop Mode**, AW Next works as on any Linux desktop, and finds games on the microSD card.
- With **Launch at startup** on, it also runs in **Game Mode** and draws each unlock as its own popup
  in the top-left corner.
- The **Decky plugin** in the repository's `decky/` folder sends unlocks to Steam's own notifications
  instead. Download `aw-next-decky.zip` from the [releases page](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), turn on
  Developer mode in Decky and pick **Install Plugin from ZIP File**.

If you try it on a real Deck, an
[issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) saying what you saw helps.

## Reporting a problem

Include your distribution, desktop (GNOME or KDE, Wayland or X11), how the game runs (Steam with
Proton, Lutris, Heroic, Bottles, Wine) and the files in `~/.config/Achievement Watcher Next/logs`.

<div align="center">

[← Documentation](README.md) · [Getting started](getting-started.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
