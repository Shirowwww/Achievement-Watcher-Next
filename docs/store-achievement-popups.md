# Achievement popups for GOG, Ubisoft, EA and Xbox games

Steam shows a popup the moment you unlock an achievement. Most other stores show nothing during the
game, and you find out later in the launcher. AW Next reads what each launcher records on your PC and
shows its own popup over the game, with the same preset, sound and rarity as every other game it
tracks.

## Store by store

| Store | When the popup appears | What it needs |
|---|---|---|
| **GOG** | As soon as GOG Galaxy records the unlock | GOG Galaxy, open while you play |
| **Ubisoft Connect** | As soon as Ubisoft Connect records the unlock on this PC | Ubisoft Connect installed |
| **EA app** | As soon as the unlock reaches the EA app's log | The game started from the EA app |
| **Xbox PC and Game Pass** | Within about 30 seconds | Your Xbox account connected |
| **Epic Games Store** | Usually within 30 seconds | Your Epic account connected |

In every case the store's row stays on in **Settings > Sources**, and notifications stay on in
**Settings > Notification**. [Compatible sources](sources.md#official-platform-libraries) lists what
each row reads, and [Notifications](notifications.md) covers the popup's look, sound and position.

## GOG

GOG games record their achievements through GOG Galaxy. AW Next watches Galaxy's own database and
shows the popup when Galaxy writes the unlock, which it does while the game runs. A game started
without Galaxy records no achievement, for GOG as for AW Next.

On Linux, AW Next looks for GOG Galaxy in every Wine and Proton prefix it finds. See
[Linux and Steam Deck](linux.md).

## Ubisoft Connect

Ubisoft Connect writes each unlock to a file on this PC as it happens, and AW Next reads it there. It
watches the folder of every Ubisoft account on the PC, including one that has not unlocked anything
yet, since that folder only gets its file at the first unlock.

Games that run through a Uplay R1 or R2 emulator are a separate case: see [Uplay setup](uplay-r2.md).

## EA app

The EA app notes each achievement in its own log as you earn it, and AW Next reads that log. Start the
game from the EA app so the log covers it.

Connecting your EA account in **Settings > Accounts** adds the achievements the EA app does not record
on this PC. Those arrive with the next library refresh and show on the game's tile, without a popup.

## Xbox PC and Game Pass

Xbox PC games keep their achievements on Xbox Network, not on the PC, so AW Next needs your Xbox
account: connect it in **Settings > Accounts** (see [Connected accounts](sources.md#connected-accounts)).

While an Xbox game runs, AW Next asks Xbox Network for new unlocks every 30 seconds, and once more
shortly after you quit, so an achievement earned just before closing the game still gets its popup.
If Xbox Network asks it to slow down, it waits longer between checks. Without the account, AW Next
lists your Game Pass and Microsoft Store games but sees none of their unlocks.

## Epic Games Store

Epic games keep their achievements on your Epic account and write nothing on the PC, so AW Next needs
that account: connect it in **Settings > Accounts** (see [Connected accounts](sources.md#connected-accounts)).

While a game installed by the Epic Games Launcher runs, AW Next asks Epic for new unlocks every 30
seconds, and once more shortly after you quit. If Epic does not answer, it waits longer between
checks. On Linux, this also covers the Epic games Heroic or Legendary installed.

Without the account, AW Next lists your installed Epic games but sees none of their unlocks.

## When nothing appears

1. Open the game in the library. If its achievements stay locked or at 0%, the store's data is not
   reaching AW Next: see [Achievements stay locked](troubleshooting.md#achievements-stay-locked-or-show-0).
2. If the tile is right but no popup showed, send a test from **Settings > Notification**. When the
   test does not show either, see [Notifications do not appear](troubleshooting.md#notifications-do-not-appear).
3. For GOG, check that Galaxy was open during the session. For Xbox and Epic, check that the account is
   still connected in **Settings > Accounts**.

<div align="center">

[← Documentation](README.md) · [Project home](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
