# The community galleries

Two galleries, one set of rules.

| | | |
|---|---|---|
| [Preset gallery](gallery/) | `.awpreset` | The notification popup: layout, type, colours, motion and sound |
| [Theme gallery](gallery/themes/) | `.awtheme` | The rest of the app: window, title bar, library, achievement lists, settings and overlay |

To use one, download the file, then use **Settings > Notification presets > Import** or
**Settings > Appearance > Import**. **Preset gallery** in the first and **Theme gallery** in the
second open these pages from the app. This page is about sending your own.

## Sending one

From the app, **Publish to the gallery…** beside Export sends the file Export would save, once the
app has checked it with the gallery's own reader: fill in the name, description and credit, then
press **Publish**. A built-in theme has to be saved under your own name first. From the website,
nothing leaves your browser until you press **Publish**:

1. **Export it**: **Settings > Notification presets > Export** for a preset, **Settings > Appearance >
   Export** for a theme. The file already carries its name, description, version and tags.
2. **Choose the file** in the *Send yours* panel on the gallery page, or drop it there.
3. **Check what the card will say**: a **name**, a one-line **description**, **tags** and a
   **credit**, filled in from the file. Only the name is required. Type a tag and press Enter to add
   it; click it to remove it.
4. **Press Publish.** It takes a few seconds while the picture is made. Nothing appears in a gallery
   before a maintainer approves it.

A maintainer sees your four boxes beside the picture before anything is published.

| | Preset | Theme |
|---|---|---|
| Package | 4 MB at most | 8 MB at most |
| Rate | Five submissions an hour, presets and themes together | |

## The picture is not yours to send

You cannot attach a screenshot. The gallery makes the picture from your file.

For a **preset**, it draws the popup in every state: an ordinary unlock, bronze, silver and gold,
100% and a progress step. The card shows one at a time, with arrows to step through them, so check
all six when you design.

For a **theme**, it draws the same sample of the AW Next window that Settings shows before an import.
The sample uses made-up text, so a card can never show your library, account or files.

## What travels in a file

An **`.awpreset`** holds the preset itself, its images, fonts and sound, and its designer settings.
An **`.awtheme`** holds colours, gradients, effect settings and any background image you picked,
nothing else. Neither says anything about your PC. The full theme format is in
[the `.awtheme` format](awtheme-format.md).

A **user stylesheet theme cannot be exported.** A `.css` file you put in
`%APPDATA%\Achievement Watcher Next\themes` is not an `.awtheme`; share the `.css` itself.

## Backgrounds and other assets

Everything in a file goes to everyone who downloads it, so it must be yours to share:

- Your own artwork, or something whose licence allows it. A wallpaper you found or a font you bought
  usually does not.
- No logo, watermark or text baked into an image.
- Nothing that would look wrong as a desktop background at work.

A theme made of colours alone is the easiest to accept.

## Credit and licence

The name on a card is what the **Credit** box says. It starts as the author saved in the file; change
it, or empty it for no name. A maintainer can add a link to your profile.

**Everything in either gallery is published under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).** By sending a file you agree to that and
confirm it is your own work.

## What is checked

Each file goes through the same checks as an import in the app (format, version, paths, file types
and sizes), so nothing can be listed that the app would refuse. On top of that, the gallery requires:

| | |
|---|---|
| File name | Made from the name you gave: lower-case letters, digits and dashes, 2 to 48 characters |
| Package | 4 MB for a preset, 8 MB for a theme |
| Picture | Made by the gallery, 500 KB at most per state |
| Name | Unique in its gallery |

Nothing in a file is run while it is checked, and the website only ever shows the picture.

## What gets refused

- Someone else's work, unless they agreed and you credit them.
- Images or fonts you may not share.
- A popup posing as something else: a system window, an advert, an address to visit.
- An advert, logo or call to action inside a background image.
- Colours that make text unreadable.
- A near copy of something already listed.

Sending a refused file again is recognised and not queued twice.

## Updating or removing yours

Send the newer file the same way, with a higher version, and say in the description that it replaces
an earlier card. To have an entry removed,
[open an issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues/new/choose) and say which
card it is.

## When the panel is not there

The gallery server is not answering. Everything listed can still be downloaded; only sending has to
wait, so try again later. There is nothing to install for it.

## Achievement steps

The [steps gallery](gallery/steps/) holds steps other players wrote under the achievements of one
game. In AW Next, open the game, then **Steps > Browse shared steps** to see the sets for that game
and import one; **Steps > Share these steps** sends yours from the app, with a name, a description and a credit.
On the page, open a game to read each author's steps under its achievements; **Import in AW Next**
opens the app, which fetches that set from the gallery itself and asks before adding anything.

A set is plain text, so no picture is made and nothing in it runs. It goes through the same reader as
**Import steps**, 512 KB at most, counts in the same five submissions an hour, and waits for a
maintainer like the rest.

## Themes from Steam Achievement Notifier

SAN themes are not listed here. People share `.san` files with each other directly, SAN offers no
list to link to, and the themes belong to the people who made them.

AW Next can read yours instead: **Settings > Notification presets > Import SAN theme** reads a `.san`
file, and **Import from SAN on this PC** reads the themes saved in SAN. The theme becomes an AW Next
preset; see [Presets](presets.md#import-a-theme-from-steam-achievement-notifier). If it is your own
work, export that preset and send it like any other.

- [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier)

<div align="center">

[← Documentation](README.md) · [Preset gallery](gallery/) · [Theme gallery](gallery/themes/) · [Steps gallery](gallery/steps/) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
