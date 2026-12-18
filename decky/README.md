# Achievement Watcher for Decky Loader

In Steam's Game Mode (Steam Deck, SteamOS), AW's own popup is drawn through gamescope's single
external overlay slot, which the performance overlay takes whenever it is shown. This
[Decky Loader](https://decky.xyz) plugin shows each AW notification as a Steam notification
instead, which Game Mode always draws, and adds a Quick Access panel with your achievements.

AW must be running (its Linux AppImage). The plugin changes nothing in your achievements.

## Notifications

- Unlocks, progress, playtime and platinum, worded in AW's language, with the rarity, a platinum
  accent, a progress bar and the achievement icon (local icons included).
- Their look is set in AW: Settings > Notification > Steam toast (Decky) picks an accent colour,
  hides the rarity or the progress bar, and sets how long they stay. Steam keeps their size, place
  and animation.
- AW's mute rules apply: a muted or silent notification makes no sound, and a sound you chose in
  AW is played by AW instead of Steam's.
- Selecting the notification opens AW on that game.
- The plugin listens even when its panel is closed. If Steam was not handed the notification
  within 2.5 seconds, or the plugin reports it could not show it, AW shows its own popup instead;
  a notification is never shown twice.

## Quick Access panel

The achievements of the game being played, or of one picked from the list: Unlocked then Locked,
pinned ones first, with search, a filter (All, Locked, Unlocked, Pinned) and pages of 20. Pins
are the same as in AW's window and overlay. Buttons open AW or its in-game overlay. The panel's
labels follow AW's language, and stay in English until AW answers.

## How it connects

AW writes `aw-next-decky/bridge.json` in the user's runtime directory (`$XDG_RUNTIME_DIR`,
normally `/run/user/1000`) beside a Unix socket. Both are readable by your user only, and the
file holds a token made for each run of AW: the plugin refuses them if another user owns them or
anyone else can read them, and AW refuses any request without the token. Nothing listens on the
network. Do not share `bridge.json` in diagnostics. Plugin and AW check that they speak the same
protocol version; update both together.

Plugins up to 0.1.0 read AW's websocket feed instead. AW still serves them for one release and
logs a deprecation warning; update the plugin.

## Build

From the `app/` folder of the repository:

```bash
npm run build:decky
```

This installs the plugin's build tools if needed, type-checks, bundles, and writes
`app/dist/aw-next-decky.zip` with one `achievement-watcher/` folder (`plugin.json`,
`package.json`, `main.py`, `README.md`, `dist/index.js`). `node build/build-decky.js --verify
<zip>` checks an archive. In Decky, enable Developer mode and use **Install Plugin from ZIP
File** with that ZIP.
