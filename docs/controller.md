# Controller (gamepad) guide

A gamepad can drive the main window and the in-game overlay. Both are set up in
**Settings → Controller**.

<div align="center">
<picture><source srcset="assets/shot/controller-panel-800.webp 800w, assets/shot/controller-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/controller-panel.png" width="720" height="529" alt="Settings - Controller"></picture><br>
<sub>Overlay and app navigation, layout, and per-shortcut button bindings</sub>
</div>

## The two switches

| Setting | Default | What it covers |
|---|---|---|
| **Control the app with a controller** | On | The main window: library, game pages, settings and search. |
| **Control the in-game overlay with a controller** | Off | The overlay, while you play. |

## Shortcuts at a glance

Button names use Xbox names here; the app shows them in the layout you pick.

<div align="center">
<img src="assets/img/controller-map.svg" width="700" height="422" alt="A gamepad with the default shortcuts: LT opens Game Health, RT launches the game, LB and RB change settings tab, the D-pad moves the focus, A confirms, B cancels, X searches, Y and Start open Settings, plus the three overlay combinations" loading="lazy">
</div>

| Shortcut | Default | Where |
|---|---|---|
| Open / close the overlay | **Back + Start + LB** | In game |
| Toggle overlay navigation | **LB + X** | Overlay open |
| Move & scroll the overlay | **LB + RB** (held) | Overlay open |
| Confirm | **A** | App + overlay |
| Back / cancel | **B** | App + overlay |
| Focus the search box | **X** | App + overlay |
| Open Settings / overlay options | **Y** | App + overlay |
| Open Settings | **Start** | App |
| Launch the selected game | **RT** | App, library |
| Open Game Health for the selected game | **LT** | App, library |
| Previous / next settings tab | **LB** / **RB** | App, Settings open |
| Scroll the page | **LB** / **RB** | App, Settings closed |

The overlay shortcut needs three buttons so it cannot fire by accident in a game. Every overlay
shortcut can be changed and takes one to three buttons.

## Options

- **Controller layout**: the button names shown. **Auto** follows the connected pad; the others are
  **Xbox**, **PlayStation** and **Switch**.
- **Controller backend**: **Auto** picks one, **XInput** works with the most pads, **GameInput** suits
  recent Windows versions.
- **Bindings**: one to three buttons per shortcut. Two shortcuts may share a button. The overlay
  shortcut also accepts the **Guide** button; the other two overlay shortcuts do not.
- **Focus overlay when it opens**: many games pause when the overlay takes the focus. Off by default.
- **Send Escape to the game when opening with controller**: presses Escape in the game just before
  the overlay opens, so many games pause or open their menu. Off by default.

## App window

Press any button in the main window and a focus ring appears. The D-pad or left stick moves it, and
the shortcuts above apply. In the library, **A** opens the selected game. **B** first leaves a text
field, then goes back. Moving the mouse or typing gives control back to the mouse and keyboard.

## In-game overlay

**LB + X** turns on navigation in the open overlay: a small **UI** badge shows in its header, the
D-pad or left stick moves the focus, **X** jumps to the search and **Y** opens the options. The rest
is in the [overlay guide](overlay.md).

> [!IMPORTANT]
> Windows does not let another app keep the controller to itself, so the game may still react to
> your buttons while the overlay is open. To pause the game, turn on **Focus overlay when it opens**
> or **Send Escape to the game when opening with controller**.

## Supported pads

Xbox controllers, PlayStation DualShock 4 and DualSense, and Switch Pro controllers. PlayStation and
Switch pads need no extra driver.

## When a controller is not detected

1. Check that the right switch is on: the app and the overlay have separate ones.
2. Set the backend to **XInput**.
3. Check the pad in Windows' game controller panel (`joy.cpl`). If Windows does not see it, AW Next
   cannot either.
4. For a bug report, add `debugLogging = true` under `[controller]` in
   `%APPDATA%\Achievement Watcher Next\cfg\options.ini`, restart, and turn it off afterwards: the log
   grows fast.

## On Linux

The shortcuts work the same way. While Steam Input runs, AW Next reads only Steam's virtual pads, so
a press is not counted twice. The Steam Deck is covered in [Linux and the Steam Deck](linux.md#steam-deck).

---

**Next:** [Game Health](game-health.md) - the per-game panel that says why a game is or is not being
tracked.

<div align="center">

[← Documentation](README.md) · [Overlay guide](overlay.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
