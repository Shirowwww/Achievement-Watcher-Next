# Where these files come from

AW Next draws a theme imported from Steam Achievement Notifier (SAN) with SAN's own notification
page, so it looks the same as in SAN. Its author allowed AW Next to reuse SAN's code.

- Source: <https://github.com/SteamAchievementNotifier/SteamAchievementNotifier>, commit `1ab8f36`
  (SAN 1.9).
- `layouts/<card>.html` and `layouts/<card>.css`: `notify/presets/<card>/index.html` and
  `styles.css`.
- `base.css`: `notify/base.css`, `notify/baseanim.css` and the rules of `dist/app/global.css` the
  notification page uses.
- `engine.js`: the drawing part of `src/notify/base.ts`, rewritten to run inside an AW Next preset
  page instead of SAN's window.
- `host.js`: SAN's padlock (`icon/lock.svg`) for hidden achievements.
- `fonts/`: the typefaces SAN's cards use, converted to WOFF2. Their own licences are in
  `fonts/LICENSES.md`.

## What changed on the way

- Line endings are LF, and each stylesheet starts with a comment naming its source.
- The cards' `@font-face` rules are gone: `fonts.css` declares the same families once.
- Pictures a stylesheet loads (`img/base64.png`, `img/s.svg`) are inlined as data URIs. The
  screenshot overlay picture (`img/santextlogobg.png`, 1.2 MB) is dropped, since AW Next has no
  screenshot overlay.
- The placeholder `src="../img/achicon.png"` is removed from the markup: the engine sets every
  achievement picture.
- SAN sizes each popup window to its card plus 25px of glow room on each side, while AW Next sizes
  one window for all the states of a theme. So the body takes the card's size, and the viewport units
  (`vw`, `vh`, `vmax`, `vmin`) of the cards and of the root font size become `--sanvw` and `--sanvh`,
  one hundredth of the window SAN would have opened. SAN's body cuts what overflows at its window's
  edge; ours keeps that cut 25px out from the card, so a glow is not trimmed to the card's box. A
  state's own `scale` zooms its card, and the
  window fits the largest card at its scale. Checked side by side against SAN 1.9.47's own page, every
  card at 100% and 150%: the same within text antialiasing.
- `awwidth` and `awheight`, AW Next's own settings, stretch a card and its window; `--sanvw` and
  `--sanvh` stay on the card's own size, so the texts keep theirs.

## Custom runtimes

A `.san` may carry a `san-runtime.json` and its files in `customfiles/`: a stylesheet that replaces
its base card's, and the laurels of the Xbox Series X adapter. This support is ported from
PSerban93/Achievements (MIT), commit `78956b6`: `runtime.js` from `utils/san-custom-runtime.js`,
`runtimeView.js` from `utils/san-custom-runtime-view.js`, and `compat/xbox-series-x/` (the patched
Xbox One stylesheet and the two laurel GIFs, first line rewritten, LF endings) from
`assets/san-runtime/notify/compat/xbox-series-x/`. The bundled adapter is used for the original
Xbox Series X theme, recognised by the SHA-256 of its logo, or a theme marked
`achievementsCompatibility`. On the way in:

- The manifest, its paths and numbers are checked as upstream does; a stylesheet must also hold no
  import, escape or URL other than a fragment, a data URI or one of SAN's own pictures, which are
  inlined as for the bundled cards. A refused runtime leaves the stock card.
- The files are copied into the preset's `assets/`, and the theme block keeps a `sanRuntime` entry;
  the stylesheet gets the same `@font-face` removal and card units as the bundled cards
  (`cardCss.js`) when the preset is built.
- The window holds the runtime's card size plus its paint room on each side; the plate is held still
  (`data-san-preparing`) until the fonts are in, then fitted to its text and kept to its screen edge.

`node tools/sync-san-notify.js <SteamAchievementNotifier checkout>` makes the copy again, for a newer
SAN; `engine.js` and `host.js` are then checked against its `src/notify/base.ts` by hand, and
`ENGINE_VERSION` in `index.js` is raised so installed presets are rebuilt.

## Theme packages with cards of their own

Some community packages for SAN ship a patcher with whole new cards: per module, `themes/*.san`,
`presets/<id>/index.html` and `styles.css`, shared pictures, fonts and sounds, and PowerShell that
patches SAN's `base.html` and asar. AW Next reads the themes, the cards and the files they name
(`../sanPackage.js`) and never reads the scripts. Nothing of a package's code is copied here:

- `packageLayout.js` rebuilds the card markup from an allowlist (no script, handler, style or
  source; ids that are not the page's own) and checks the stylesheet like a custom runtime's, with
  `@property` syntax and the preset's own font and picture files allowed. Both are checked again
  each time the preset is built. A `@font-face` whose file the package lacks is dropped, so AW Next's
  face of that family draws.
- `layoutView.js` gives those cards what the packages' patched page gave them, rewritten from its
  documented behaviour (TBHB patcher 1.1, `patch_core.ps1`): the rarity palettes, `--gamelogo` and
  `nogamelogo`, the logo box from its aspect, `tier`, the glow attributes, and, when the picture can
  be read, the transparent-icon attributes and colours from the icon and the game art. Since patcher
  1.8 its Aether card also gets the game's count in its corner (`progressbadge`, `setprogress`) and a
  tab naming the DLC of the achievement (`dlcbadge`, `aetherribbon`). Its own popup for a completed
  DLC and its "now tracking" window are not drawn.
- A card id the package brings is a card of that preset only (`sanLayouts`); with a built-in id it
  keeps that card's switches. The original Xbox Series X theme keeps its runtime above.
- `engine.js` fills newer SAN's custom text variables (`resolvevars` in `src/app/sanhelper.ts`):
  `{game}`, `{title}`, `{desc}`, `{percent}`, and `{total}` and `{totalpercent}` from the game's
  count, which stay empty when the source tells none.
- Not carried: the PS5 card's `expand.js` (an expanded card with global shortcuts and window
  resizing), and the PS_Trophy module, which fetches trophy pictures through a third-party proxy.
