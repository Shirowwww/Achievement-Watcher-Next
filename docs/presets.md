# Notification presets

A **preset** is the look of the popup that appears over the game: its layout, colours, motion, and
how it shows a rare unlock or a 100% completion. Pick one in **Settings > Notification > Preset**
(the grid button beside it shows them all as pictures), make your own in **Settings > Notification
presets**, or import one somebody shared.

> [!NOTE]
> Presets only style the popup. With **Notification type** set to *Windows notification*, they are
> not used and the Notification presets tab is hidden.

## The bundled presets

| Preset | What it looks like |
| --- | --- |
| **AW Next** | The default: the app's colours, an accent bar on the left, a round icon and the game's name above the achievement. |
| **Steam Modern** | A dark navy card with the Steam logo behind the text, sliding up from the bottom. |
| **Steam Original** | A copy of the popup the Steam client draws today. |
| **Epic Games** | Flat and neutral, with a single line down the left edge. |
| **PlayStation** | The console's long grey-to-black panel, with the PlayStation logo pulsing on the right. |
| **Xbox** | A dark pill with a green ring sweeping round the icon. |
| **Cover** | The game's artwork as the background, with the largest text of the set. |
| **Glass** | See-through and quiet, with no colour until a rare or 100% unlock. |
| **Arcade** | Green on black, like an old terminal. A rare unlock turns amber. |
| **Slim** | Half the height of the others, on true black, made for OLED screens. |

All presets have the same width, so switching never moves the popup sideways.

### The four states every preset draws

| State | What it looks like |
| --- | --- |
| **Normal** | The preset's own colour. |
| **Rare** | Gold at 5% or less, silver up to 10%, bronze up to 15% (change the limits in **Settings > General > Rarity thresholds**), with the unlock rate printed on the card. |
| **100% completion** | A brighter look with a double edge. |
| **Progress** | A progress bar with a `current/max - %` label. |

Each console can have its own preset and sound in **Settings > Notification > Emulators and recomp**.
A preset plays the sound chosen in the Notification tab unless it brings its own (see
[Share a preset](#share-a-preset)). **Opacity** in the Notification tab sets how see-through the popup
is.

> [!NOTE]
> Older preset names still work: `Shirow`, `Default`, `Midnight` and `xqjan` become **AW Next**,
> `Steam` becomes **Steam Modern**, `PS4` and `PS5 enhanced` **PlayStation**, `Xbox 360` and
> `Xbox One` **Xbox**, `Game Cover` and `Sunset` **Cover**, `Clean`, `Modern` and `Smooth Pop`
> **Glass**, `Neon Future` and `LAZ0RBOX` **Arcade**, and the community `ArmsofGod`, `Epic Preset`
> and `mudoss` become **Pantheon**, **Onyx** and **Outline**. `Hexagon`, `Indiana` and
> `TigerDX Award` fall back to **AW Next**. A preset of your own with one of those names comes first.

## Design your own

The designer is the **Settings > Notification presets** tab. Everything is set with ordinary
controls: no code or file to edit.

1. Pick a starting point, or press **Surprise me**.
2. Change the controls while you watch the live preview.
3. Press **Create preset**. Nothing is saved before that.

<div align="center">
<picture><source srcset="assets/shot/notification-preset-panel-800.webp 800w, assets/shot/notification-preset-panel-1280.webp 1280w, assets/shot/notification-preset-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/notification-preset-panel.png" width="720" height="529" alt="Notification presets"></picture><br>
<sub>Start from a complete design, then shape it under a live preview of the real popup, which stays on screen while the controls scroll</sub>
</div>

### Starting points

The first row holds fourteen complete designs (*Classic*, *Aurora*, *Neon*, *Cover*, *Minimal*,
*Console*, *Terminal*, *Slate*, *Paper*, *Ember*, *Frost*, *Poster*, *Pixel* and *Ribbon*). Picking
one sets every control at once; keep it or change it. **Surprise me** builds a random design.
**Duplicate** keeps the current design under a new name, so **Create preset** adds a preset instead
of replacing the one you started from.

### The preview

The preview is the real popup, and it stays at the top while the controls scroll.

| Control | What it shows |
| --- | --- |
| **Card** | The popup at its own size. |
| **Compare** | Every state side by side, the two playtime popups included. |
| **Screen** | The popup on a mock screen (720p to 4K), at its true size and in its set position. **Position** and **Scale** can be changed there. |
| **Normal / Rare / 100% / Progress** | Which state to show. **Playtime start** and **Playtime end** show the playtime popups, in your own words if you wrote some (Settings > Notification > Playtime). |
| **Play** | Plays the popup's entry, hold and exit once. |
| **Backdrop** | What the popup sits on: nothing, a dark scene, a bright one, or artwork from your library. |

The box above the groups filters the controls as you type. **Ctrl+Z** and **Ctrl+Y** undo and redo.

### The controls

In **Simple** mode, the **Advanced** part of each group is hidden.

| Group | What it covers |
| --- | --- |
| **Layout & size** | Where the icon sits, text alignment, width, spacing, and whether the game's name is shown. |
| **Text** | Font (one of five, or your own TTF, OTF, WOFF or WOFF2 file up to 4 MB), sizes, number of lines and colours. Under Advanced: weight, capitals, spacing, shadow and outline. |
| **Colours & background** | A colour, a gradient, the game's artwork (the store banner, or the wide picture without the title) or your own picture, dimmed or blurred behind the text, plus text colour, accent and opacity. Under Advanced, a texture, and a slow zoom on the picture while the popup is up. |
| **Icon** | Size and shape (rounded square, circle, squircle, hexagon or diamond), and under Advanced a border and glow. A **logo** (PNG, JPEG, GIF, WebP or BMP, up to 5 MB) can sit behind the text. |
| **Border & corners** | Corner rounding, the accent bar or outline and its thickness. |
| **Shadow & glow** | Shadow depth, glow, and whether it pulses while the popup is shown. |
| **Motion & timing** | Where the popup comes from and leaves to, and how long it stays. Under Advanced: distance, speed and curves. |
| **Rare & completion** | Colours for rare and 100%, a tint over the whole card, the progress bar, and a badge with the unlock rate. Under Advanced: the silver and bronze tiers and a padlock for hidden achievements. |
| **Sound** | A sound for this preset only. Leave it on **App setting** to use the Notification tab's. |

| Button | What it does |
| --- | --- |
| **Preview** | Shows the design as a real popup on screen, without saving it. |
| **Create preset** | Saves it and selects it. Once the name matches a preset you made, it reads **Update preset** and replaces it. |
| **Edit a preset** | Loads one of your presets back into the controls. |
| **Reset** | Puts the controls back to the default design. Nothing on disk changes. |
| **Rename** / **Delete** | Appear once one of your presets is loaded. Settings that used it follow the new name. |
| **Export** / **Import** | Move a preset to another PC: see [Share a preset](#share-a-preset). |

Only presets made with the designer can be edited or deleted; bundled ones are never changed. Your
presets are kept in `%APPDATA%\Achievement Watcher Next\presets\Users Presets` and survive updates.

### The layout editor

**Editor**, under the preview, opens the design full screen: the card in the middle, its layers on the
left, the settings of what you select on the right.

<div align="center">
<picture><source srcset="assets/shot/preset-editor-800.webp 800w, assets/shot/preset-editor-1280.webp 1280w, assets/shot/preset-editor-1920.webp 1920w, assets/shot/preset-editor.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="screenshot/preset-editor.png" width="800" height="493" alt="The layout editor: the tools to add elements along the top, the layers on the left, the card in the middle with the state and backdrop choices under it, and the settings on the right" loading="lazy" decoding="async"></picture><br>
<sub>The layout editor: layers on the left, the card in the middle, settings on the right</sub>
</div>

- Drag to move, pull a corner to resize, use the round handle to turn.
- **?** lists every shortcut and replays the short tour.

| | What it does |
| --- | --- |
| **Add** | A text, a picture, a rectangle, an ellipse, a line, or an icon (trophy, medal, crown, star and more). A GIF or animated WebP (up to 5 MB) plays on the card. |
| **Game picture** | The logo, the cover, the banner or the icon of the game that unlocked. Each game shows its own; one without a logo leaves the space empty. |
| **Moving light** | A light that runs along the edge of the card, or of any rectangle or ellipse, at the speed you set. It takes the tier's colour or yours, and stays around the card when a long description makes it taller. |
| **Popup words** | A text can hold `{game}`, `{title}`, `{detail}`, `{rarity}`, `{tier}`, `{unlocked}`, `{total}`, `{dlc}`, `{level}`, `{rank}` and `{xp}`, replaced by the game's name, the achievement, its description, its unlock rate, its tier, how many achievements you have and how many the game has, the DLC it belongs to, your profile level, your profile rank or the points it brings. While **Profile level** is off in Settings > General, the last three are left out, with the words, the symbol or the pill around them; the same goes for the DLC name on an achievement of the base game. |
| **Fill and effects** | Colour, gradient, or the colour of the popup's tier (bronze, silver or gold). Shadow, glow, rounded corners, dashed lines, mirroring. A shape set to **see-through** cuts a hole in the card. |
| **One state at a time** | **Edit: All** changes an element for every state; **Edit: Gold only** (or the state shown) changes it for that state alone. It stays picked from one element to the next, and follows the state you show, until you pick All. **Visible** works the same way, so a crown can show on gold unlocks only. |
| **Movement** | How each element comes in (fade, rise, zoom, typing and more), after what delay, and whether it keeps moving (pulse, float, spin, shine). The **Timeline** at the bottom shows and adjusts when each one comes in. |
| **Layers** | The eye hides an element, the padlock holds it in place, the arrows change the order. **Shift** or **Ctrl** + click selects several; **Ctrl+C** and **Ctrl+V** copy them, into another preset too. |

## Customize a bundled preset

**Customize a preset** (Advanced mode), at the top of the designer, changes a few things on a preset
that comes with the app: **background**, **text colour**, **accent**, **border**, **glow**, **font** and
**logo**. Tick what you want to change. Only your changes are saved, on top of the bundled preset, so
when an update improves that preset, your version improves with it.

<div align="center">
<picture><source srcset="assets/shot/preset-customize-panel-800.webp 800w, assets/shot/preset-customize-panel-1280.webp 1280w, assets/shot/preset-customize-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="screenshot/preset-customize-panel.png" width="720" height="529" alt="Customizing the AW Next preset with a font file and a logo, previewed live" loading="lazy" decoding="async"></picture><br>
<sub>AW Next with a font file of its own and a logo in the top-right corner: only ticked sections change</sub>
</div>

- It works on the bundled presets that draw the standard card. Community presets (Batman, Onyx,
  Outline and others) have their own layouts and are not offered.
- A customized preset cannot be exported. To share a design, make it in the designer.
- The OBS browser source shows the plain bundled preset.
- A large glow or border can be cut off at the popup's edge.

## Import a theme from Steam Achievement Notifier

Themes from **Steam Achievement Notifier** (SAN) come across whole and look and move as they did in
SAN. Two buttons in the **Notification presets** tab import them:

- **Import SAN theme** reads one `.san` file, or the `usertheme.json` of a theme SAN already
  unpacked.
- **Import from SAN on this PC** imports every theme saved in SAN on this PC. The four themes in use
  (regular, semi-rare, rare and 100%) become one preset, `SAN - <theme name>`, and each other theme a
  preset of its own. Running it again updates them instead of adding copies.

The preset carries the theme's pictures, font and sounds, so SAN is not needed afterwards, and it can
be exported as an `.awpreset`. **Edit a preset** shows the theme's own settings for the tier in the
preview (card, background, text, glow, outline, icon and rarity badge; each line of text can take a
font file and a weight of its own, and the background, the icon frame, the logo and the small trophy a
picture of yours), with **Drawn by** to draw that tier with
another imported SAN theme and **Trophy picture** to follow the tier or always show one colour.
**Back to the imported theme** undoes your changes.

Which SAN card a notification uses follows your rarity settings in AW Next. A rare or 100% sound
chosen in AW Next wins over the theme's, and the position and size come from the **Notification**
tab. After an import, a report lists anything that could not come along.

### What is checked before anything is installed

A theme file comes from someone else's PC, so it gets the same checks as an `.awpreset`: nothing in
it is run, only pictures, fonts and sounds are taken out, within size limits, and a failed import
leaves your presets untouched.

## Share a preset

**Export** and **Import**, in the **Notification presets** tab, move a preset as one `.awpreset`
file, with its images, fonts and sound.

The [preset gallery](gallery/) collects these files: **Preset gallery** opens it, and **Publish to
the gallery…** sends yours from the app. What a submission must be is in
[The community galleries](community-galleries.md).

**Export** saves what the card shows, under the name in the **Name** field, even if you have not
created it yet. Nothing from your PC goes with it: no path, no account name, no setting of yours.

**Import** checks the file and installs it. If the name is taken, choose **Keep both** (the import
becomes `Name (2)`) or **Replace**. The imported preset is selected and appears in **Edit a preset**,
where you can export it again or delete it.

### What is checked before anything is installed

The whole file is refused, never half installed, when:

- it is not a preset package, or its description file is missing or broken;
- it needs a newer AW Next;
- it holds a program, a script, or anything outside `preset/` and `sounds/`;
- a path inside it points outside its own folder.

Nothing inside a package is run while it is checked. The preset is later shown in the same closed-off
window as a bundled preset.

### What a package contains

```text
manifest.json     name, description, author, version, tags, format version,
                  minimum AW Next version, and the designer settings
preset/           index.html, style.css, images and fonts (relative paths only)
sounds/           optional audio, added to your sound list on import
```

Importing never changes the sound you selected and never overwrites one of yours: a different file
with the same name arrives as `name (2)`. The `author` field is filled only if you put your name in
the preset yourself.

<div align="center">

[← Documentation](README.md) · [Notifications](notifications.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
