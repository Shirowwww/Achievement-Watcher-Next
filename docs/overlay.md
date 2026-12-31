# In-game achievement list (overlay)

The overlay shows the achievement list of the game you are playing, over the game: names,
descriptions, lock state, unlock dates and progress. Drag it by its header; it stays on top.

<div align="center">
<picture><source srcset="assets/shot/overlay-800.webp 800w, assets/shot/overlay.webp 900w" sizes="(max-width: 700px) 100vw, 360px"><img src="screenshot/overlay.png" width="360" height="640" alt="In-game overlay achievement list"></picture><br>
<sub>Status, rarity and date columns, with search and filters</sub>
</div>

## How do I open the achievement list in a game?

Press `Ctrl+Shift+K` while a supported game runs, and press it again to close the list. On a
controller, the default is **Back + Start + LB**.

On Linux under Wayland, a game running as a native Wayland window never passes the key to AW Next.
Bind `~/.local/bin/achievement-watcher --toggle-overlay` to a key in your desktop's keyboard settings
instead. See [Overlay shortcut](linux.md#overlay-shortcut).

## Is the overlay the same as the unlock popup?

No. The popup appears on its own for a few seconds when something unlocks, and its look is a preset
(see [Notifications](notifications.md)). The overlay is the full list of one game, which you open and
close yourself.

## What it shows

- The number of achievements unlocked and the completion percentage.
- One row per achievement with its state (`Unlocked` or `Locked`), the unlock date, and a progress
  bar for counter achievements.
- A rarity badge (`★ 12.3%`) when the unlock rate is known, in gold, silver or bronze for rare ones.
  **Settings > General > Rarity badges** changes how they are graded.
- Pinned achievements first. The small pin on a locked row pins or unpins it; the pin goes away once
  the achievement unlocks.
- Under **Unlocked**, buttons for the screenshot and the clip taken at that unlock, when there is one.

## Hidden achievements

A hidden achievement you have not unlocked keeps its description masked: *Hidden - click to reveal*.
Click it, or press **A** on a controller, to reveal that one. Search skips masked descriptions.

<div align="center">
<picture><source srcset="assets/shot/overlay-hidden-800.webp 800w, assets/shot/overlay-hidden-1280.webp 1280w, assets/shot/overlay-hidden.webp 1848w" sizes="(max-width: 700px) 100vw, 560px"><img src="screenshot/overlay-hidden.png" width="560" height="485" alt="The overlay list twice: hidden descriptions masked, then one revealed" loading="lazy" decoding="async"></picture><br>
<sub>Before and after a click on "We've all been there before...": only that description is revealed</sub>
</div>

## Search and filters

- The search box filters by name and description as you type. `/` jumps to it, `Esc` clears it.
- **All**, **Unlocked**, **Locked** and **In progress** filter the list.
- Click the **Rarity**, **Date** or **Status** header to sort; click again to reverse, a third time to
  go back to the normal order.

## Controller (gamepad)

Turn on **Control the in-game overlay with a controller** in **Settings > Controller**. Then
**Back + Start + LB** opens or closes the overlay, **LB + X** lets you move around it, and holding
**LB + RB** moves it with the left stick and scrolls with the right. Every shortcut can be changed.
The [controller guide](controller.md) has the details.

## Customization

The **⚙** button in the overlay header opens its options:

- **Accent**: five colours, your own, or **Use app theme** to follow the main window.
- **Density**, **Icon size** and **Zoom** (80% to 125%).
- **Opacity**: from 20% to 100% for the panel's background.
- Switches to show or hide the stats bar, progress bars, rarity badges and descriptions.

Changes apply at once and are saved. **Reset defaults** brings back the original look. The options
work with the keyboard too.

## Keyboard shortcuts (overlay open)

- `Ctrl+Alt+Shift+Arrows` - move the overlay.
- `Ctrl+Alt+Shift+1` … `5` - snap it to a set position.
- `Ctrl+Alt+Shift+C` - let clicks go through it to the game; press it again to bring them back.
- `Ctrl+Alt+Shift+F` - give it the keyboard to search or use its menus; press it again to hand the
  keyboard back to the game.

**Overlay mouse shortcut** and **Overlay keyboard shortcut** in **Settings > General** change the last two.

## Notes

- The overlay uses the app's language.
- After the first open it stays ready in the background for 5 minutes, so it reopens almost at once.
- Achievement text is only displayed, never run.

<div align="center">

[← Documentation](README.md) · [Notification guide](notifications.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
