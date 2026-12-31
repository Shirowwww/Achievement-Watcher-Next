# The source marks

The marks on the **Sources** section of the home page. They are drawn as CSS masks in the
accent colour, never as the logos in their own colours - see `.source-mark` in
`assets/css/home.css` for why - so **only the alpha channel of each file is ever used**. A file here
may be any colour; what matters is its shape.

## Where they come from

| File | Source |
|---|---|
| `steam.svg` | `app/Source/steam.svg`, the mark lifted out of the roundel it ships in |
| `gog.svg` | `app/Source/gog.svg`, unchanged |
| `epic.png` | generated from `app/Source/epic.svg` - see below |
| `ubisoft.svg` | `app/Source/ubisoft.svg`, unchanged |
| `ea.svg` | `app/Source/ea.svg`, unchanged |
| `xbox.svg` | `app/Source/xbox.svg`, unchanged |
| `playstation.svg` | `app/Source/playstation.svg`, its fill removed |
| `rockstar.svg` | `app/resources/img/brands/rockstar.svg`, unchanged |
| `saves.svg` | ours: a folder holding a save |
| `emulators.svg` | ours: a controller |
| `ports.svg` | ours: a PC screen playing a game |
| `retro.svg` | ours: a trophy |

The brand marks are the ones the **application itself** uses for that platform, so the site and the
app identify it with the same artwork. Take a corrected logo upstream in the app first and copy it
here after, rather than the other way round.

Four of them are deliberately not logos. Console games ported to PC come from many projects
(RecompLauncher, AnyPS5, ReXGlue and others), so none of their marks stands for the row. "Steam compatible saves" is Goldberg, GBE Fork,
GreenLuma and the rest - a family of readers, not a storefront - and "Emulators" is RPCS3, ShadPS4
and Xenia, three programs where any one mark would stand in wrongly for the other two. RetroAchievements
is a service that every emulator reports to, so its tile is a trophy rather than the service's own logo.

## Why Epic is the one raster file

Epic's mark is a two-tone lockup: a dark shield with the wordmark reversed out of it in white. As a
mask, which reads alpha, both halves are opaque and the tile shows a plain filled shield. The PNG is
that lockup with the wordmark turned back into a hole - each pixel's alpha taken against its own
lightness, so the shield is opaque and the white wordmark is not. It is generated from the shipped
SVG rather than redrawn, at 160px, and it is the only file here that is not vector.

## The achievement icons

The whole site draws its icons from one sheet of 8 by 8 tiles, addressed by column and row (`--x`,
`--y`). They were drawn for this site and stand for games that do not exist, so no real game's artwork
is on it. The names that go with them are in `assets/js/wall.js`, and their translations in
`assets/i18n/wall/`.

The sheet comes in three definitions, and the stylesheets pick one by screen: `../icons.avif` has
tiles of 128px, `../icons-2048.avif` of 256px and `../icons-3072.avif` of 384px. `../icons.webp`, at
128px, is for the browsers that do not read AVIF. Changing an icon means rebuilding all four.

`../extra/` holds the six icons that `index.html` shows large, one file each at 412px, the size they
were drawn at.

## The game scenes

`../scene/` holds the three games the home page plays its popups over: `summit`, `heist` and `relic`,
each at 1440px, at 2688px for large and dense screens (`-2688`) and cropped upright for phones
(`-tall`), in AVIF with WebP behind it. They were made with an image model for this site, like the
icons, and show no existing game.

## Trademarks

Every brand mark belongs to its owner and is used here **only to identify a platform AW Next can
read achievements from**, which is what the footer of every page says: the project is not affiliated
with Valve, Sony, Microsoft, GOG, Epic Games, Electronic Arts, Ubisoft or Rockstar Games. None of them is used as a
logo of this project, and none of them appears on anything that could be taken for their own site.
