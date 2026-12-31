# Changelog

All notable changes to AW Next are documented here.
This project adheres to [Semantic Versioning](https://semver.org/).

Entries are grouped as **Added**, **Improved**, **Fixed**, **Compatibility**, **Performance** and
**Website & Docs**. Releases before 3.9.0 shipped as *Achievement Watcher 3.x*; the product was
renamed in 3.9.0 and the history is kept under one file.

## Unreleased

### Added

- **Progress popups for every source that counts.** Switch emulators (Ryujinx, Eden and the yuzu family),
  TrophyNX on a modded Switch, recompiled PC ports, GTA VI trophies, EA games and Xbox PC games now show a
  popup when a counter moves, like 12 of 46 grubs, as Steam and most emulators already did. They follow your
  progress settings: on or off, milestones, muted games. An emulator writes its counters when the game saves,
  so the popup comes at that moment. The progress of Xbox and EA achievements shows in the library too.
- **Automatic translation of achievements.** Settings > General > Automatic translation puts the
  achievements a game leaves in another language into yours, in the library, the overlay and the popups.
  Pick your PC (no key, the engine Firefox uses), DeepL or Gemini with your own free key. Texts already in
  your language are never touched and an official translation always wins. Titles are optional. Off by default.
- **Official PlayStation texts when a game lacks your language.** Steam has some games in English only while
  their PlayStation version is translated, like Minecraft: Story Mode. AW Next now shows those official titles
  and descriptions in the library, the overlay, the popups, Playnite, Steam and Decky. A text is only taken
  when both versions ask for the same thing. Nothing to turn on, and no PlayStation account needed.
- **Solo platinum.** Open a game's achievements and turn on Solo platinum: its multiplayer and online
  achievements no longer hold back the platinum, and leave the game's total and percentage, so it reads 100%
  once the rest is done, in the library, the statistics and the overlay. They stay in the list. It is a
  choice per game, for any store or console whose game is also on Steam. Right-click an achievement to
  leave it out or count it again, which also works on games without tags.
- **More ways to make the profile yours.** Settings > Appearance > Profile now holds your display name, a
  switch that removes the ring and shadow around your picture, for one with a transparent background, and a
  picture of your own behind the banner.
- **A shortcut for the AW Next window.** Pick keys in Settings > General, or buttons in Settings > Controller,
  to bring the window up from anywhere and hide it again. None is set by default.
- **A profile level and rank.** Turn on Profile level in Settings > General and your achievements add up to a
  level, on the scale PlayStation uses: a rare one gives more points than a common one, and a platinum gives
  the most. The same points move a coloured rank, from Bronze IV to Diamond I, that is much harder to climb.
  Both sit next to your trophies, with the points left to the next one in Library stats. A popup can show
  them: a text of the preset editor takes `{level}`, `{rank}` and `{xp}`, the points of that unlock. Off by
  default.
- **See what your level is made of.** With Profile level on, a bar beside your rank shows how far the next one
  is. Hover the level or the rank, or open Library stats, to see what a bronze, silver, gold and platinum are
  worth. Each game's page shows the points it has given you, out of all it can give.
- **Very rare achievements bring more points.** Under 5% of players, the rarer the achievement, the more it
  adds to your level and rank: from 90 points up to 285 at 0.5% or less, still under a platinum. The other
  achievements keep their points, so no level or rank goes down.
- **Screenshots and clips one click away.** On a game's page, an unlocked achievement that has a screenshot or a
  clip shows a small camera or video icon that opens it, as the overlay already did.
- **The points of every achievement.** With Profile level on, each achievement says how many points it brings,
  on the game's page and in the overlay, locked ones included. The top of the overlay adds what the game has
  given you so far, out of all it can give.
- **Missable and Win condition tags for RecompLauncher games.** The tags RecompLauncher gives its achievements
  show on the game's page. The overlay shows them too, for RetroAchievements games as well.
- **The overlay remembers where you were.** Close it and open it again while the game runs: the filter and the
  scroll are as you left them. The sort you picked stays for every game, until you pick another.
- **Bronze, silver and gold for RecompLauncher games.** Their achievements take a tier from the points
  RecompLauncher gives them: 5 or 10 is bronze, 25 silver, 50 gold. The library, the overlay, the popups and
  their sounds, the captures and your level all follow it. A list without points stays as it was.
- **Vibration strength and length.** Settings > Notification has a slider for each under Gamepad vibration. The
  controller vibrates as you let go, so you feel what you picked.
- **Rockstar games you uninstalled stay in the library.** With your Rockstar account connected, a Rockstar Games
  Launcher game you played on this PC keeps its card and its unlocks after you uninstall it. Settings > Sources
  goes back to the installed ones only. Without internet, the last unlocks read from the account are shown. If
  you also have the game on Steam or Epic, both cards stay.
- **Test a bronze, silver or gold popup.** Settings > Notification has a test button for each, with the colour,
  sound and volume you picked for that tier.
- **Repair game data, without touching the crack (#295).** Settings > Advanced > Setup & maintenance now
  completes the achievement lists, icons and emulator settings of every game in Needs attention, and never
  replaces a crack or emulator DLL. It also turns off an emulator's offline mode that keeps unlocks from
  being recorded. Games not checked yet are checked first, each one can be undone from its Game Health, and
  the Needs attention view links to it, with a cross to hide that line for good.
- **Fix all games replaces the crack of games you never started (#316).** Settings > Advanced > Fix all games
  now lists the cracked games with no save, unlock or playtime, and you tick the ones to switch to AW Next's
  emulator. A game whose save place is unknown starts unticked. The crack goes into a backup you can restore,
  and a cracked game you already played is left as it is. So is one whose crack the fix cannot replace, such as
  ColdClient.
- **Refresh one game's data.** Right-click a game > Refresh game data asks Steam again for its achievement
  list and texts, such as hidden descriptions left in English, without waiting for the check every 3 days.
- **Live popups for Epic Games Store games.** With your Epic account connected in Settings > Accounts, an
  achievement earned in an Epic game now gets its popup within about 30 seconds, and shows in the
  library at once.
- **Achievements only your store account lists.** A game played from another copy now also shows what
  the linked Xbox, Epic or EA account has on top, marked DLC: Forza Horizon 6 goes from Steam's 57 to
  Xbox's 82, Okinawa included.
- **Greeny on a modded Switch.** Games tracked by [Greeny](https://github.com/JhondyDario/Greeny) show
  with their list, unlock dates, medals and unlock popups. Add the SD card, or a copy of its
  config/greeny folder, in Settings > Folders, or use Settings > Consoles & ports > Import from a
  Nintendo Switch. AW Next only reads the files.
- **Lists from companion programs.** A tool that tracks a game AW Next cannot read can put its own
  achievement list next to its save, and the game shows with its unlocks and popups. The format is in
  [Compatible sources](https://shirowwww.github.io/Achievement-Watcher-Next/sources.html#lists-from-a-companion-program).
- **Screenshots and clips by rarity.** Settings > Captures: choose which rarities get a screenshot and which
  get a clip, each on its own, such as screenshots for bronzes and clips for silvers and golds. Every
  achievement is captured until you choose. A size warning, off by default, tells you once when your
  screenshots and clips together go past the size you set, and the page shows what they take now.
- **Move the small trophy of an imported SAN theme.** In the preset editor, drag the trophy beside the title
  where you want it, resize it, or hide it. The logo can be resized the same way.
- **Width and height of an imported SAN theme.** In the preset editor, Card > Width and Card > Height stretch
  the card one way only, from 70% to 200%, while the texts keep their size.
- **Fonts and weights on imported SAN themes.** Settings > Notification presets > Edit a preset > Text:
  the heading, the title and the description can each take a font file of yours and their own weight.
- **Missable achievements marked.** Each achievement now says when it can be missed, or is
  tied to the story, a choice, a difficulty, multiplayer or collectibles. Works with emulated copies and with other stores and consoles too;
  the tags come from the [Steam Hunters](https://steamhunters.com) community. Settings > General >
  Trophies and rarity > Achievement tags shows them always, only once an achievement is unlocked, or never.
- **PlayStation trophy pictures on unlock popups.** Settings > Notification > PlayStation trophy pictures:
  a game that also came out on PlayStation shows the trophy's own picture, without the black square
  behind it, when that picture has no background. Other games keep their usual one. Off by default.
- **A sound for bronze, silver and gold.** Settings > Notification > Sounds, with the Advanced interface:
  each tier can have its own unlock sound and volume, matching the color its popup shows, console trophies
  included. Until you choose one, your unlocks sound the same as before. The Windows notification tests now
  play the sound of the kind you test too.
- **Smaller profile backups.** Settings > Advanced > Profile backup > Include undo copies: turn it off
  to leave out the copies that undo emulator fixes and achievement resets. On by default, and followed
  by automatic backups too.
- **More platforms to pick from.** Right-click a game > Platform now also offers GOG, Epic Games, Ubisoft
  Connect, EA and Social Club, for a game AW Next put under the wrong store.
- **GOG games recognized on their own.** A game you added by hand, or one with no achievements, now
  shows under GOG instead of PC when its files come from GOG. With a Steam emulator installed it stays
  under Steam, where its achievements come from.
- **GTA VI's list without a mod.** The 54 achievements now show even when nothing records them, so you
  can mark them by hand. Your marks stay if you add an achievement mod later.
- **Progress for Epic games run with an emulator.** Achievements with a counter now show how far you are,
  and the progress is followed while you play, for the games whose goals are published.
- **The Order: 1886 on PC.** The trophies of the current PC ports are now read and followed live.
- **Breath of the Wild on PC (Savage Wind).** Its 67 achievements show with their dates and pop up while you
  play, once they are turned on in the game's Gameplay options. PC ports installed by RecompLauncher that AW
  Next reads by itself also show their achievements without adding a folder, and keep their playtime.
- **Super Mario Galaxy 1 and 2 on PC.** The achievements of the SuperNova1, SuperNova2 and Nebula ports show
  with their dates and pop up while you play. In SuperNova, turn achievements on in the game's menu first.
- **NeverDead, Eat Lead, Majin and Ninja Blade on PC (#325).** The Enhanced Edition ports of these Xbox 360
  games show with their achievements, dates and popups. Add the game's folder in Settings > Folders, or let
  Smart Find spot it.
- **Your own GTA VI achievement packs.** Names, descriptions, hidden flags and pictures from a pack added
  to the SumoNoir achievements mod now show in AW Next.
- **More GTA VI launchers.** TEQUILA, portable copies of the VODKA launchers and Larp More Better unzipped
  anywhere are found with the data folder you gave them. A mods folder you chose in their settings counts
  too, and on Linux so do the settings and Wine or Proton prefixes of VODKA's own launcher. Clancy, jaxe,
  VODKA Continued and what the XSEmu launcher installs are found as well, with the default save folders of
  Clancy, jaxe, Darner and GIMZZY's LARP.
- **GTA VI on PengVIn (Linux and Steam Deck).** The game shows up with its achievements, dates, progress and
  playtime, and new unlocks pop, with no mod needed. If you also use Meritline there, it stays one card.
- **A way back from a failed update on Linux.** The version you have is kept until the new one has started.
  If the new one cannot be installed or crashes at startup, the previous one comes back on its own.
- **Game Health spots two setups that record nothing.** A GOG game set up with a Steam emulator no longer
  reads as ready: the panel offers the GOG achievement fix instead. An offline copy of Red Dead Redemption 1
  or 2 with an hour played and no achievement now names the mod that records them.
- **The GOG achievement fix on Linux.** A Windows GOG game played through Wine or Proton can now get it, from
  the right-click menu or Game Health, and its achievements then show and pop up as on Windows. Start the
  game once before you apply it, and keep AW Next running while you play.
- **Colors for the profile counters.** A custom theme can set their background, text, icons and borders.
  They are in the theme editor, under Fine-tuning.
- **Tile width and height.** Settings > Appearance > Library tiles, with the Advanced interface: two more
  sliders stretch the tiles one way only.
- **Steam games you no longer own (#311).** With your Steam account connected and "Add the games you own" on,
  games you unlocked achievements in and no longer have now show too, marked as no longer in your library.
- **Release notes that read at a glance.** Settings > What's new and the update window show the version
  in large type over its summary, then each change under its own title. The notes fill the page with a
  single scrollbar, and the update window is a little taller.
- **The preset preview shows the preset you mean.** Settings > Notification presets opens on the preset in
  use, and picking one under Position per preset shows it in the preview and with the Preview button. A
  design with unsaved changes stays in place.

### Improved

- **Settings no longer drops your changes in silence.** Closing the window by a click beside it, with changes
  not saved yet, asks whether to save them, drop them or stay. The bottom of the window says when there are some.
- **A clearer Folders tab.** Smart Find comes first and says what it looks for. Library folders and save
  folders each have their own card, with their list and their own button.
- **The same percentage everywhere.** The library, the game page, the overlay, the steps and Playnite (extension
  1.3.6) round it the same way: 100% only once everything is unlocked, never 0% after a first unlock.
- **RecompLauncher games wear its logo**: every game it installed, whatever console it came from, with or
  without achievements. They also have their own row in Collections > Platform, and you can pick
  RecompLauncher yourself with right-click > Platform.
- **Unlocks RecompLauncher holds count too.** A game AW Next reads from its own files also gets the unlocks
  RecompLauncher kept for it, so moving or losing the game's file no longer loses them. Resetting such a game
  says that RecompLauncher's copy stays: reset it there as well.
- **A game without achievements says so quietly.** Its page shows "No achievements" in place of a large blue
  button that opened an empty list, Game Health no longer calls it ready, and its icon is easier to see. With
  the game page turned off, the empty search, filters and "0 / 0" are gone too.
- **Resetting a game's achievements is in its menu.** The red button above the list is gone: the gear next to
  it opens the game's right-click menu, where it still asks first.
- **Easier to read.** Nothing is cut off in the preset editor on a small window, the durations from
  HowLongToBeat line up, Play is readable with the Light theme, and on a narrow window the buttons above the
  achievements move to the next line together.

### Fixed

- **Glows and moved parts are no longer cut in notification presets.** The halo of an icon that comes in with
  Flash, and an icon or a text moved or enlarged past the card, stopped dead at the edge of the popup. The
  popup now makes room for them. A preset you made from scratch needs to be saved once more.
- **The preset editor follows Trophies grading.** Every achievement is at least a bronze there, but the editor
  still offered a Normal look that no unlock ever showed, so its changes seemed lost in Preview. It now starts
  on Bronze.
- **Removing a duplicate no longer hides the game itself (#324).** A recompiled game could once show twice, and
  removing its folder's bare entry later kept the real one out of the library too. It now comes back on its own,
  and removing one game of a bundle leaves the others in the same folder.
- **A game's own test notifications have Bronze, Silver and Gold too**, like the ones in Settings.
- **Finer placement in an imported SAN theme.** An icon or a text moves by tenths of a pixel, so it can sit
  exactly in the middle on a theme or a screen that is scaled up.
- **Several controllers connected at once.** With the input on Auto, AW Next stayed on the first controller it
  saw, so the shortcuts did nothing on the others. It now follows the one you press a button on.
- **The controller, popups and clips no longer pause after a start or a saved setting.** With a big library or a
  slow disk, AW Next stopped reading the controller for up to half a minute while it looked for games, so the
  overlay and window combos did nothing. It now looks in the background.
- **Sort by rarity uses the bronze, silver and gold tiers when a game has no unlock rates**, as with
  RecompLauncher games, in the overlay.
- **The right stick scrolls the overlay again.** Holding the Move & scroll buttons and pushing the right stick
  did nothing; it now scrolls the achievement list.
- **The game's icon in the overlay too.** When a game gives its achievements no picture, the overlay now shows the
  game's icon like the game's page does, instead of a plain trophy.
- **PlayStation trophies for more games.** A game whose name writes its number another way than PlayStation
  does (Season Two, Season 2, Part II) now finds its trophies and its platinum.
- **The locked platinum stays on top** when a game's achievements are sorted by percentage.
- **Pause and enlarge keeps the popup's place.** The enlarged card of a popup set away from the screen's edge
  moved to that edge.
- **A bigger small trophy on the enlarged PlayStation card**, as tall beside the title as on the console.
- **Preset preview no longer see-through.** Buttons showed behind the preview while scrolling the Notification
  presets settings.
- **The in-game overlay opens at once.** For some games, mostly new ones, it waited on the internet and took
  10 to 25 seconds to show. It now opens with what is already on the PC and fills in the rest while open.
- **The overlay no longer shows another game when yours has no achievements.** It says "No achievements for
  this game" instead, also for a game AW Next does not know when it runs in full screen on Windows, or was
  started by Steam or umu on Linux.
- **The library is no longer searched over and over while a game runs.** A game writing in its own folder
  made AW Next look for new games in every folder about twice every three minutes until it closed.
- **Platinum requires: DLC included now waits for every achievement.** A game with an achievement for its
  original list, such as Rocket League, showed its platinum as soon as that one was earned, DLC left or
  not. It now counts as an ordinary achievement until the whole list is done, and the platinum popup comes
  then, once.
- **The library no longer empties at a start that follows a visit to Settings.** The stored library was
  taken for one built with other settings, so nothing showed until a whole scan had ended.
- **A game installed while the AW Next window was closed could show no achievements for three days.** With
  Automatically fix newly detected games on, the background scan had no way to ask Steam about it and
  noted it as unknown to Steam. It now asks.
- **A co-op mod shown in place of its game.** A mod with its own program inside the game folder, such as
  LopCoop in Lies of P, was taken for the game. The game's own folder is used now.
- **Screenshots and clips that stopped after switching to trophy rarities.** With only Normal chosen, no
  unlock matched any more. Every unlock is then captured.
- **EA games cracked with anadius' emulator that stayed at 0%.** For some games, such as STAR WARS Jedi:
  Fallen Order, the emulator records an unlock by its number, without its name, and AW Next could not tell
  which achievement it was. It now does, so past unlocks appear and new ones notify.
- **The popup duration you pick is the time it stays.** With a duration set in Settings, a popup could vanish
  at once in the middle, before that time and without its exit. Every preset now stays exactly that long
  and always plays its exit, imported themes included. The Onyx preset no longer delays the next popup.
- **GOG games fixed with UniverseLAN.** The game no longer opens a console window beside it, games fixed
  earlier included, and their achievements can be relocked or reset like any other game's.
  A copy that also had a Steam emulator in its folder is one card instead of two, and Game Health names
  UniverseLAN and no longer says the game is not tracking.
- **GTA V added by hand had no achievements.** Steam renamed the original game to "Legacy" and hides it
  from its search. It and the other original Rockstar games now get their list from their title.
- **Missing unlock popups on a PC with a very large game list.** The background process could run out of
  memory in the middle of an unlock and restart without showing it. It now keeps a single copy of
  the list.
- **"Achievement data is incomplete" that no repair could clear.** An achievement Steam itself publishes
  without a description no longer counts as a problem in Game Health.
- **One card after the GOG achievement fix.** A game added by hand no longer shows a second time once the fix
  is applied: its card reads the GOG achievements and keeps its playtime, name and cover.
- **The GOG achievement fix on repacks without GOG's info file.** A repack that dropped `goggame-<id>.info`
  was never offered the fix, in the right-click menu or in Game Health. AW Next now recognizes the copy by
  its files and asks GOG's database which game it is when you apply the fix, and a demo listed beside the
  game no longer stops it. If GOG has no clear answer, it says so and changes nothing. Undo the last repair also removes the info file it adds.
  It stays available after the GBE Fork fix was applied to such a copy, as long as nothing was recorded.
- **Re-lock right after the first unlock.** Re-locking or resetting a game whose first achievement came while
  AW Next was open no longer answers that no save was found.
- **Playtime of games added by hand.** A game added through its launcher now gets the time its real program
  runs, instead of a copy known only by its Steam number.
- **GTA III and San Andreas Definitive Edition.** Each now shows its own achievement list.
- **Emulator in the wrong folder of a Unity game.** With the emulator dropped in the game's `_Data` folder
  itself, the game never loads it and no achievement was ever recorded, while Game Health said all was well.
  It now says so, and the repair puts the emulator and its settings in the right folder.
- **Light font weights on SAN themes.** Below 500, the weight chosen for a line often changed nothing.
  Each weight now uses the matching font of the theme, and the bundled fonts gained lighter and
  regular versions.
- **More SteamFix (FreeTP) games (#310).** A game that keeps SteamFix next to its real executable in
  Binaries\Win64, like Hela: of Mice & Magic, was listed without achievements. It now gets its list, its
  unlocks and its popups.
- **Colours of imported SAN themes.** Changing the text colour or the background did nothing on a theme
  whose card sets its own, like the PS5 card of a theme pack. Your choice now shows.
- **Xbox unlocks show right after the import.** A game played from another copy could stay at 0 until
  a manual refresh, and at the next start too.
- **A failed account import is retried after an hour.** An Xbox, PlayStation or RetroAchievements
  import that failed or found nothing used to wait up to six hours, and the logs now say what happened.
- **A lost game executable is found again (#295).** When AW Next already watches a game by its file
  name, it now sets that file by itself instead of leaving an orange dot and "Executable not found".
- **Xbox, Epic and EA unlocks in every language.** In Russian, Japanese, Arabic and other non-Latin
  alphabets, they never reached the copy installed on the PC.
- **Update now works on an offer left waiting (#301).** Accepting an update hours later now gets the
  latest version, instead of failing when that nightly had already been replaced. After a failed or
  cancelled download, the old offer no longer comes back with buttons that do nothing.
- **Achievement proxy on more Ubisoft cracks.** A crack whose Uplay loader AW Next does not recognize
  was refused the proxy although the Ubisoft fix was offered. The proxy is no longer offered where it
  would stop the game from starting: over AW Next's own Ubisoft emulator, or an ALI213 loader.
- **Same game icon everywhere.** Game Health and the other game windows show the icon of the game page.
- **Emulator offer on an ignored warning.** Game Health still said AW Next could replace a crack that
  records nothing after you ignored that warning, but the button was gone. It now stays.
- **Renamed ColdClient loader.** Game Health said no loader matched the game when the release had renamed
  it, for example to `Launcher.exe`. AW Next now recognises it whatever its name, and no longer
  reports another game ID that the loader overrides.
- **One copy shown as two games.** When a release's own files name two Steam IDs, like Dishonored RHCP,
  AW Next listed a second, empty game. It now shows one, under the ID the crack really uses, and an
  unlock saved under the other ID counts too.
- **Refused Steam sign-in.** When Steam refuses the account used to fetch progress counters, AW Next now
  says so and what to check, instead of showing a page of code.
- **Games hidden by a stray file.** A `steam_appid.txt` or `steam_settings` left at the root of a folder
  full of games made AW Next take the whole folder for one game. Each game in it is now found on its own.
- **Set AppID manually on a cracked game.** When a crack runs a game under another game's ID, like Ace Combat
  Zero under Ace Combat 8's, giving it its own ID now shows its own achievement list and keeps the unlocks,
  popups and reset, wherever the crack saves.
- **Backups before emulator fixes no longer pile up (#295).** AW Next keeps the first and the latest five
  for each game, and any that holds something the others do not, such as a replaced crack or a copy of
  your saves.
- **Your game saves when a crack is replaced.** Many games file their saves under a Steam ID, so with
  another emulator they seemed to start over. AW Next now keeps that ID, brings over the Steam Cloud
  files CODEX, RUNE and TENOKE held, puts a copy of the saves in the backup and says what it found.
- **Resetting achievements.** A game whose achievements AW Next only reads, like a Switch game, now says
  so instead of looking reset until the next scan. Restoring a backup shows the achievements again at once.
- **GTA VI unzipped by hand.** Runtimes such as VODKA and the game's own folder now show as one GTA VI
  card with its playtime, instead of one empty card per folder.
- **Xbox 360 games from your Xbox account.** With Xbox PC set to Owned + consoles, the games you
  played on an Xbox 360 now import with their achievements, unlock dates and pictures. Click Refresh
  now in Settings > Accounts to bring them in.
- **Longshot 4.** Ocarina of Time on Longshot 4 shows again as one game, on its own when Longshot
  Launcher installed it, or from the folder of one version or of a portable launcher. An update keeps
  the game and its playtime, and Play goes through Longshot or its launcher, even one kept in a
  watched folder.
- **Game pages of recompiled games.** A port with a name of its own, like TotK Recomp, now gets the
  videos, pictures and scores of the game it recreates. If a page stays empty, rename the game: AW
  Next searches under your name first.
- **Recently played.** A game moves to the top as soon as it starts, and its playtime updates when you
  quit, without a refresh.
- **Medals in the list of Switch games.** Games followed by TrophyNX, on a console or in an emulator,
  show gold, silver and bronze in their achievement list, not only in popups. Medals TrophyNX calls
  platinum are listed as gold: they are ordinary achievements, not the end of the game.
- **Installing or updating as administrator.** When the installer, or AW Next updating itself, ran with
  administrator rights for a single user, the installed files stayed readable by administrators only
  and AW Next no longer opened from its shortcut ("Windows cannot access the specified device, path or
  file"). Running the new installer over such an install repairs it.
- **Back in Game Mode after opening AW Next by hand.** On SteamOS and the Steam Deck, an AW Next opened
  from the desktop closed with it and did not come back in Game Mode. With "Launch at startup" on, it
  now starts again after the switch, unless you quit it from its tray menu.
- **Window closing by itself.** Opening Game Health could crash the main window when the data saved for
  that game was more than a week old.
- **Hundreds of Edge processes.** On a PC where Edge or Chrome fails to start for AW Next, the lookups
  on Exophase started it again for every game and could leave its processes running until the PC
  froze. A failed browser is now closed completely, and AW Next waits a few hours before trying again.
- **Remember seen unlocks.** A game still installed whose save was deleted keeps the unlocks AW Next
  saw, as it did before 3.13.2.
  This now holds for the unlocks only the library saw, in games made with a Steam emulator: before, the ones
  earned while AW Next was closed could be lost with the save.
- **GTA VI achievements.** A progress folder that was out of reach for a while, on an external drive
  for example, no longer announces its old unlocks again when it comes back. An achievement mod placed
  in the game's own `mods` folder is found too, not only one beside the runtime.
- **Playtime behind a launcher.** A game set to start through its launcher is now timed on the game
  itself when AW Next can tell which program it is. For GTA VI, a VODKA launcher left open no longer
  counts as playing.
- **GreenLuma games.** A game added through GreenLuma stays in the library with Steam games turned off,
  unless your connected Steam account owns it and it holds no unlock. It joins a card you added by hand
  for the same game, and its playtime is followed. Game Health no longer asks for a Steam emulator on
  these games.
- **Reset playtime.** The right-click menu now asks before setting a game's playtime back to zero.
- **Nintendo Switch lists.** A malformed TrophyNX achievement list can no longer freeze AW Next while it
  is being checked.
- **The clip and screenshot helpers have an icon and a name.** Windows showed a blank page and
  aw-next-clip in its microphone settings; it now shows AW Next's icon and what the program does.
- **Your choices survive a locked file.** When an antivirus or a backup held one of AW Next's files for
  a moment, the next change could erase the rest: achievements marked by hand, steps, pins, covers,
  muted games, watched folders and more. AW Next now leaves the file as it is.
- **Games added by hand after a crash.** If their file was cut short, AW Next sets it aside and you can
  add games again. The file is now written in one go, so a crash no longer cuts it.
- **Windows accounts named Codex, Rune or Goldberg.** Goldberg saves were listed under the wrong
  emulator because of the account's name. Achievements you marked by hand under the old label are kept.
- **Achievements with a dot in their name.** In saves kept as .ini files, names like Portal 2's
  ACH.WAKE_UP were never read, so those achievements stayed locked.
- **Files saved with Notepad.** An achievement list, stats, save or .ini file that starts with a byte
  order mark is now read in full, and its counters are followed live. Game Health no longer calls such a
  list invalid, and a repair keeps your own texts.
- **Games with accents in their title.** Their folder, executable, rarity and playtime are now matched
  when the files are spelled without accents.
- **Crash Bandicoot and other "Crash" games.** Their executable was taken for a crash reporter.
- **Epic games stuck on "Unknown game".** The title is now asked again until Epic knows it.
- **Importing steps from a locked file.** AW Next no longer says that the file is not a steps file.
- **Ubisoft games taken for an older one.** An install like Far Cry 5 or Assassin's Creed Unity could
  get the achievements of the first game of its series. AW Next now compares the whole title.
- **Damaged game or folder lists.** A damaged list of game executables blocked every new choice. It is
  now set aside and you can choose again. A damaged list of watched folders is no longer erased.
- **Popups under an uninstalled game.** When a copy used the ID of another game, that game's unlocks
  could still go to the copy after it was uninstalled.
- **Missing achievements on EA, GOG and Ubisoft.** An EA achievement with a ">" in its text, the rest
  of a long GOG list, and Ubisoft games without an English list now show.
- **GOG games on Linux.** One damaged GOG Galaxy database no longer hides the games of the other Wine
  prefixes.
- **Cloud saves after an interrupted copy.** Files left by a copy that was cut short no longer join the
  next one.
- **Settings kept when their file is locked.** If an antivirus or a backup held the settings file for more
  than a moment at startup, AW Next replaced it with the defaults. It now leaves the file alone: your
  settings are back at the next start.
- **Restore points staying in the list.** A locked list of emulator backups was rewritten with only the
  latest one.
- **Old unlocks announced again.** A second RPCS3 install, or a second GOG or Ubisoft account, no longer
  replays the achievements of the first. A MarkerPatch or MadnessPatch file that was locked at startup no
  longer replays them all, and one damaged ShadPS4 trophy file no longer stops the other games from being
  followed.
- **Achievements imported by a GTA VI runtime.** The ones it took over from another save no longer pop.
- **Playtime after a failed save.** The minutes are counted again at the next save instead of being lost.
- **Games started by a script on Linux.** Their playtime was missed when the script became the game.
- **Playtime of PS3 and PS4 ports.** It keeps counting when the port's launcher closes after starting the
  game.
- **Accounts that signed back in by themselves.** Disconnecting EA, Rockstar, Epic, Xbox, PlayStation or
  Steam while AW Next was refreshing it could connect it again. Epic no longer reuses the old account
  after a disconnect, and an Xbox account is no longer signed out because the PC was offline.
- **Settings lost with a refused startup entry.** When the system refused Launch at startup, none of the
  other settings were saved. They now are, and the message still tells you.
- **A cover you picked online** no longer goes away after one failed download.
- **Cancel in Settings with a custom theme.** It now puts back the colours you had, even after looking at
  other themes. Renaming or deleting an imported notification preset no longer leaves the editor stuck.
- **Crack replacement that failed halfway.** The backup of your original file is kept when it could not be
  put back, and a read-only game file no longer stops the crack or Steamless.
- **Ubisoft games installed while AW Next is open** now show at the next refresh.
- **Unlocks missing on a merged card.** EA and Epic unlocks now show on a card shared with GreenLuma or a
  Steam game, and an Xbox, EA or Epic game no longer disappears beside a leftover Steam save.
- **Overlay with two games open.** Closing one now hands the overlay to the game still running.
- **Playtime across sleep.** The hours the PC spends asleep are no longer counted.
- **Advanced steam_settings since 26 December.** The generator's new release has one download per
  processor, and AW Next took the ARM one, which no usual PC can start. It now takes yours, and replaces a
  wrong one already downloaded. When GitHub cannot be reached, the version already there is used, and the
  message names GitHub instead of a failed Steam sign-in.
- **Advanced steam_settings that ended on "Steam is down" or no answer.** Steam's servers stopped answering the
  way older releases of the generator connect: AW Next now takes the newer one at once instead of within a week.
  Without a Steam account it finishes in a few seconds, where every game used to wait and then fail.
- **Achievement texts stuck in English.** When Steam was out of reach the first time a game was read, its
  English texts stayed for good, in the library and in the files written for the emulator. Steam's own text
  in your language now replaces them.
- **Controller vibration.** It is short now, where it lasted two and a half seconds or more, and every connected
  controller vibrates, where only the first one did on Windows. The popup test buttons vibrate it too. The
  order goes out ten times a second instead of without a pause, which may be what made an Xbox controller drop
  off its wireless adapter.
- **Library sorted by latest unlock.** A game moves up as soon as it unlocks something, and its tile shows
  the new achievement without a refresh.
- **The gamepad shortcut that enlarges a popup** now works.
- **Backups kept.** Clearing that number to type another one saved 1 on the way, and the next automatic
  backup deleted all the older ones. An empty field now keeps the number it had.
- **Trophies of RPCS3 and shadPS4 games in the overlay.** The first one, often the platinum, was missing from
  the list, and none of them could be pinned there.
- **Titles made of digits.** The popup of an achievement called "0451" showed 451.
- **Lutris and Bottles games in a folder with an accent** or a long path are now found.
- **Steam games with quotes in their name** keep their whole name.
- **Watched folders that vanished.** When their list was locked as Settings opened, it showed empty and OK
  saved it so. They could also be lost, very rarely, when a scan read the list while another program held
  it open. The folders are now kept.
- **A watched folder on a NAS that is off** no longer empties the library of every Goldberg, CODEX and RUNE
  game saved on this PC.
- **Unlocks announced while a watched NAS is off.** The background process waited 21 seconds at a time for it,
  over and over, and every popup waited with it.
- **First unlocks missed.** A recompiled port started for the first time and an Xbox 360 profile imported for
  the first time got no notification until AW Next restarted. An unlock whose save was locked by another
  program for a moment is announced too.
- **Old Xbox 360 unlocks announced as new.** This happened when Achievement Watcher Next read a profile
  while it was still being copied to the PC.
- **Games missing after copying an Xbox 360 profile.** If AW Next started during the copy, its games stayed
  out of the library until you refreshed it.
- **Covers and names after a cut connection.** An answer from SteamGridDB or Epic lost on its way counted as
  "not found" for up to 30 days. It is now asked again.
- **Network paths in a game's launch arguments** (`\\NAS\saves`) reach the game whole.
- **What stays when a store does not answer.** A game keeps its PlayStation grades and platinum, its Ubisoft
  name and cover, its Epic unlocks, and its place in the library after you change the achievement language.
- **Pinned trophies of RPCS3 and shadPS4 games** stay pinned when you open the game again.
- **Fixes applied again after a game update.** The GOG fix put back the version made for the older game. The
  Steam emulator and the removal of Steam's protection kept only the older original, so the new file had no
  copy to come back to. Undo also keeps the original of a big exe it could not write back.
- **The Ubisoft achievement proxy.** When the running game or an antivirus held a file, neither Remove nor
  Install was offered afterwards.
- **Play on Linux for a game installed through a non-Steam shortcut.** It handed Steam a link that starts
  nothing. The game now opens like any other.
- **What you set survives a locked file, a full disk or a crash.** An antivirus holding a file for a moment,
  a disk with no room left or a power cut could reset or drop your settings, game and sort names, AppIDs set
  by hand, a game's right-click choices, themes, presets, covers, avatar, and your saved emulator password
  and translation keys. Each is now written whole or left as it was, and a choice that cannot be saved is
  reported.
- **Unlocks that vanished after one bad read.** Epic, EA, PlayStation, Xbox, RetroAchievements, PC port and
  PS4 recompilation unlocks were lost when their file was locked, or their store did not answer, during a
  scan. They stay, and so do the games remembered after they were removed. Your Steam library stays listed
  when Steam does not answer, and Switch unlocks survive a damaged file.
- **Clear caches kept to what can be fetched again.** It also erased Switch emulator achievements, the
  unlocks of removed games and the lists of removed console games.
- **Profile backups were missing files.** Imported themes, console profiles, and Switch and PS4 port unlocks
  are now in them. A restore that fails half way no longer loses your covers, sounds or presets. An automatic
  backup every few hours keeps to the hours you chose, two days and a week included.
- **AW Next starts when its data folder cannot be written,** and opens on a screen that is still connected
  after you unplug a monitor. Starting it again while it closes no longer leaves a copy that tracks nothing.
- **Starting with Windows before the network.** Covers asked for too early stayed missing, and the trophies
  of games without their global rates counted as bronze, until the next start. Both are asked for again.
- **The wrong picture on an unlock popup.** An Xbox or PlayStation achievement could show the picture of an
  earlier one of the same game, and a picture downloaded for the first time could be missing.
- **A game played for the first time is announced.** With Xenia, GOG Galaxy or shadPS4, the unlocks of a game
  that had no save yet were not shown until AW Next restarted.
- **Old achievements announced again.** A save read while it was being written brought back old popups for
  KytyPS5, PS5 ports, shadPS4, Ubisoft Connect, Xbox 360 ports, Games for Windows Live and Alan Wake 2.
  An Xbox game played before its first import announced everything you had already earned in it.
- **Unlocks missed by the background process.** It follows a save folder that was deleted and created again,
  reads a save late on a busy PC, and no longer restarts over old, unrelated errors. A Windows toast shows
  for an achievement whose text holds invalid characters.
- **Captures.** A network folder is kept after a restart, and two achievements with the same name unlocked
  together each keep their own clip and screenshot. On Linux, a clip that could not be saved no longer
  shifts the names of the next ones.
- **Controller shortcuts.** They work on an Xbox controller with a PlayStation one also connected, on a PC
  without a working GameInput, and after the clock is set back. A button no longer stays held when reading
  the controller fails. The overlay names a touchpad shortcut in full.
- **Account sign-in.** Clicking before the page has loaded no longer closes the window, EA and Ubisoft
  finish after a short network cut, and Settings no longer says a sign-in failed when the account did
  connect. A Rockstar outage no longer asks you to sign in again. When a store refuses a sign-in, the message
  now says that a VPN can be the cause.
- **Two accounts of the same store.** Signing in to another Xbox, PlayStation or EA account added its unlocks
  to those of the first one. Each account now keeps its own, and the first one's games come back with it.
- **GOG and Ubisoft accounts on a Linux without a keyring** stay signed in, like the other stores.
- **Accounts that stopped refreshing.** After the PC's clock had been set ahead for a while, games and unlocks
  were not asked for again until that date came.
- **Extra achievement languages is gone from Settings > General.** What you typed there was never used.
- **Epic games.** An owned game no longer disappears for half a day when Epic is busy, and a title with
  punctuation finds its Steam release. Achievement lists still load after you sign out of Epic,
  or once the sign-in has expired.
- **Covers, icons and store pictures.** Artwork that SteamGridDB, SteamDB, GOG or PlayStation refused for a
  moment is asked for again, and a server that never answers no longer holds a picture back. Re-download
  cover keeps the current one until the new one is there. A game icon cut short by a full disk is drawn
  again.
- **"No achievements" kept for a game that has some.** It was remembered after a lookup that other sites had
  refused to answer.
- **A translated name on the wrong achievement,** when Steam's page gave no picture for it.
- **Unlocks dated 1970** when a save was read half written now show without a date.
- **Emulator and Ubisoft fixes.** A fix stops when the original DLL cannot be backed up, and restoring a
  Ubisoft game changes nothing when its backup is incomplete. An antivirus holding a loader no longer calls
  for a restart, and the matching config tool is looked for again after a GitHub outage. Undo stays offered
  when a file could not be removed, and downloaded icons stay in the game's folder. "Apply a crack"
  works in the folder of the game when a launcher sits beside it.
- **The game page and the library.** The rarity, the executable or the settings of one game no longer show on
  the page of the next. The buttons of an open page keep working after a refresh, and the keyboard and
  controller stay on the same game. A step you are typing survives an unlock. A game opened from a
  notification right after Back no longer shows with the library under it.
- **Messages and lists.** "No games" no longer shows over listed games, "no game matches" goes away with the
  search, and the list of removed games shows each one once. A game page says when the stores cannot be
  reached, and shared steps say when they were removed from the gallery. Sorts and filters work when the browser storage
  is full. A restored save shows its progress on its tile.
- **Settings and the setup guide.** Theme colours stay as chosen when Settings is closed quickly, a folder is
  not listed twice, and saved settings apply even when the startup entry is refused. The setup guide shows
  the theme you pick at once and keeps the folders it finds after you finish it. Opened again later, it
  looks for your games when you changed something in it.
- **Preset and theme editor.** Undo takes back one edit at a time, imported pictures and fonts included.
  Copying or renaming with a very long name no longer replaces or hides another one, and an import asks
  first when your design is not saved. Theme edits stay on the theme they were made on. An export or a save
  stopped by a full disk leaves the older file whole, and an import that could not be written says so. A name
  already used by a built-in preset is refused, and so is an SVG picture in a theme, as soon as you pick it.
  In the layout editor, the panel shows the settings of the element you clicked, keys no longer act during a
  drag, and a card that cannot be resized offers no handles.
- **Steam Achievement Notifier packages.** One damaged theme no longer stops the others from importing, every
  theme you pick is imported past 64, and each keeps its own pictures and sounds, also when two share a name
  or are named in Japanese. A card keeps a picture named like "bg (1).png", and an unpacked package is read
  from any folder. In the settings of an imported theme, typing is no longer cut by the first save and every
  colour shows as it is.
- **Console lists.** Switch and PS4 port lists show again after their file was locked for a moment, Switch
  saves are found among many files, a port keeps its pictures when one is missing, and a damaged Xbox 360
  profile no longer stops the scan.
- **The update window** keeps its buttons still, so a click or the keyboard works during the download.
- **Escape** closes a dialog after a click inside it, and the overlay keeps your place after pinning an
  achievement or folding a group.
- **Linux.** Playtime counts again after its file was damaged, and is no longer lost when two programs save
  it at once. Adding a Wine prefix keeps the others, and starting with the session works from a folder with
  special characters.
- **Playnite and Decky.** Playnite shows the last saved achievements when AW Next does not answer, finds
  games with a trademark sign, and no longer stops at a wrong date. Undoing a theme conversion done twice
  gives the original theme back. The Decky list fills in when AW Next starts after the panel.
  The connection they use comes back once its port is free.
- **The overlay no longer flashes a cut-off piece of itself as it opens** on Windows, and it now fades out
  when it closes.
- **Preset editor: the state you edit stays picked.** After choosing "Silver only", clicking another element
  or another trophy went back to editing every state. It now holds until you pick All.
- **Preset editor: an animation set for one trophy stays on that trophy.** With "Bronze only" picked, the effect
  given to the icon, a text or the progress bar changed for silver, gold and the others too.
- **A clock once set in the future no longer freezes things.** After the PC's date had been ahead for a while,
  the background refreshes, scheduled backups, update offers, covers, titles, unlock rates and emulator
  downloads waited for that date. They start again.
- **Files that were damaged or in use.** A Steam game no longer stays at 0% after a power cut damaged AW Next's
  copy of its unlocks. The rarity recorded when you earned an achievement is kept when another program holds
  the file, and so are your game names, your GOG and Ubisoft account games and your console addresses.
- **Files saved as Unicode (UTF-16)** by Notepad or PowerShell are read: options.ini keeps your settings, and an
  emulator save shows its achievements.
- **Rockstar Social Club** games whose save is an .ini file no longer show locked achievements as unlocked.
- **No answer from the network.** AW Next no longer stops checking for updates and refreshing your library when
  the update server stops answering, and a stalled download fails after a minute. Games keep their names
  and artwork when the Steam store cannot be reached.
- **Popups that were missed.** An achievement is announced when it comes right after you changed a setting, when
  a backup or an antivirus holds the save for a few seconds, when it reads like another one unlocked at the
  same moment, and when you earn it again after deleting a save to start over. A preset that refuses to
  close no longer holds the popups after it.
- **Popups you did not need.** Achievements earned while AW Next was closed no longer all pop up with your next
  one, and a platinum you ticked by hand is not announced again.
- **Linux: unlocks seen past the limit of watched folders.** When an editor or a sync client had used up what the
  system allows, some games' achievements were never announced. AW Next now looks at those folders itself.
- **Changing the language without a connection** no longer empties every game: the texts already on your PC stay
  until Steam can be reached.
- **Small windows.** "Add game manually" keeps Cancel and Add in view, the full preset editor keeps Save, Done and
  its preview buttons, and the backdrop names under a preset are whole.
- **Light theme.** The status of Game health is readable, and three texts are no longer blurred by a shadow.
- **Labels left in English.** "Add game manually", the blacklist field and the layer names of the theme editor
  follow your language.
- **Game page.** Letters such as "g" and "y" are whole in the title, and a search that finds no achievement
  says so.
- **Keyboard.** Tab stays inside Library stats and "Add game manually", and pressing Enter twice in "New
  collection" creates it once.
- **A game's own platinum** shows as unlocked at once on its Steam and Playnite page.
- **Achievement language.** Changing it now applies to a game that is already running.
- **Playtime** counts for games whose title contains "demo", such as Demon's Souls or Democracy 4.
- **"Skip this version"** closes the update window even when the settings file cannot be saved, and notification
  presets with a percent sign in their name show.

### Performance

- **The first start is about ten times faster.** With no cache yet, 400 Steam games took more than three
  minutes to fill in and now take under 20 seconds. The refresh that follows takes 2 seconds instead of
  half a minute, and the DLC labels of a large library are no longer missing for good.
- **Settings open much faster.** The work done on opening them went from about 280 ms to 7.
- **Faster library refresh.** Finding your games on F5, at startup and in the background asks the disk
  far fewer questions: that step took half the time on a test library of 84 games.
- **Large libraries show in seconds.** On a test library of 1,600 games, the first start filled the window in
  about 5 seconds instead of two minutes or more, and the scan itself takes half the time.
- **Adding a game folder answers at once.** For a game with no achievement data yet, kept beside hundreds of
  others, the window froze for several seconds.
- **Popups no longer wait for pictures.** Achievements unlocked together each show at once, and the first
  unlock of a game no longer waits for its rarity.
- **The full list of unlocked achievements opens at once.** With 75,000 of them it froze the window for
  about nine seconds.

### Website & Docs

- **Galleries.** They show their published copy when the service does not answer, one bad entry no longer
  empties the page, and the file you picked stays while another is being sent. A shared link to a game's
  steps says so when it cannot be loaded, and with JavaScript off the page points to the files on GitHub.
- **Reading the site.** Pages fit phones 320 pixels wide, the Japanese guide search shows the words it found,
  and the language picker goes back when a language fails to load.

## 3.13.2 - 2026-12-21

### Added

- **Ubisoft achievement proxy.** For Ubisoft releases the Ubisoft fix cannot change, such as RELOADED
  copies whose Uplay loader only passes calls on to the crack, turn on **Settings > Ubisoft >
  Achievement proxy**. Game Health then offers **Set up the achievement proxy**: it stands in front of
  the game's own loader, which keeps running, and copies each achievement the game earns to where AW
  Next reads it. AW Next picks the right version for the game, and **Remove the achievement proxy**
  puts the original files back exactly. Based on Mofi's Ubisoft_Ach_Hub.
- **Steps gallery.** Share the steps you wrote under a game's achievements and import other players'
  in two clicks: **Steps > Browse shared steps** and **Steps > Share these steps**. A maintainer
  reads each set before it is listed on the new [steps
  gallery](https://shirowwww.github.io/Achievement-Watcher-Next/gallery/steps/) page, where **Import
  in AW Next** adds one achievement's steps. The app only contacts the gallery when you browse or
  publish.
- **Publish presets and themes from the app.** **Publish to the gallery…** sits next to Export in
  Settings > Notification presets and in Settings > Appearance > Theme files, and a maintainer looks
  at it before it is listed. **Preset gallery** and **Theme gallery** open the community galleries.
  The app only contacts the gallery when you press Publish.
- **Nintendo Switch emulators.** Games played on Ryujinx, Ryubing, Eden, Citron, Sudachi, Suyu or
  yuzu now show achievements scored from their saves with TrophyNX's community lists, on Windows and
  Linux. AW finds the emulators and saves on its own, keeps an unlock even if the save is deleted,
  and announces it a few seconds after the game saves. Turn it off in Settings > Sources > Switch
  emulators.
- **TrophyNX on a modded Switch.** Add the SD card, or a copy of its switch/TrophyNX folder, in
  Settings > Folders to list every game it tracks with its icon, progress and unlock popups. Switch
  games wear the Switch logo, and games copied off a console an info mark instead of a health dot.
  Settings > Consoles & ports > Import from a Nintendo Switch copies that folder over FTP (sys-ftpd
  or ftpd) from a Switch on your home network, read only.
- **Pause and enlarge a popup.** Settings > Notification: a key (Alt+P by default) or a
  controller combo (Guide+B) freezes the popup and shows it as a full card with icon, tier,
  description, rarity and the game's progress bar; press again to resume. PS5, Xbox, Compact or the
  popup's own look; with a Steam Achievement Notifier theme, the PS5 card shows that theme's own
  bronze, silver, gold or platinum trophy. Off by default.
- **GOG account (#299).** Settings > Accounts > GOG account opens GOG's sign-in page, or reuses
  Heroic's GOG sign-in (read only). With GOG Galaxy set to Owned in Settings > Sources, every game
  on the account shows with its achievements, unlock dates and rarity, even without GOG Galaxy
  installed.
- **Steam Achievement Notifier theme packs.** Packs that bring their own notification cards, such as
  AETHER (TBHB Patcher), now import with their own look: Preset designer > Import > Steam
  Achievement Notifier theme..., then pick the themes to keep. Pack scripts are never run, and
  inline SVG pictures are kept. The platinum shows its real name and a plain 100% popup names the
  game.
- **Playtime per game in Library stats.** Clicking "Tracked playtime" in the Library stats panel
  lists every game with its tracked time and last session. Sort by name, playtime or last played,
  search by name, and click a game to open it.
- **Sort menu.** The four sort buttons are now one button that opens a menu: pick a criterion, flip
  its direction, or choose "No sort".
- **Reorder collections.** Drag a collection by its handle in the collections menu, or use Alt+Up
  and Alt+Down. Every list of collections follows the new order.
- **Needs attention view.** When some games have an orange or red health dot, the collections menu
  offers "Needs attention", which lists only those games so a big library can be repaired one game
  at a time.
- **A tighter compact profile.** With the profile folded, the name, the three counts and the library
  toolbar share one row, and the Watchdog status becomes a coloured dot. A new setting next to it
  hides the "All games > collection" line above the library.
- **Count every game in the profile header.** Settings > Appearance > Profile makes the game count
  under your name include games without achievements, such as older Steam games. Off by default.
- **A position for each preset.** Settings > Notification presets > Position per preset gives one
  preset its own position, Custom spot included, and its own distance from the edge. Presets left on
  "Same as main" keep the Notification tab's position.
- **Your own playtime popups.** Settings > Notification > Playtime picks a preset for the game
  launch popup and another for the end of session one, and lets you write their title and text with
  `{game}` and `{duration}`. Left on "Same as unlocks" with empty boxes, nothing changes.
- **SteamFix (FreeTP.Org) games.** Games running SteamFix64.dll show the achievements it records in
  `FreeTP\UserData\Achievements.ini`, with unlock times and live popups, including games the
  playtime list already knew by Steam id. AW Next leaves SteamFix in place instead of offering the
  emulator fix over it.
- **God of War Collection PC (#297).** God of War and God of War II from this PS3 port each get
  their own card, with their trophies, unlock dates and new-trophy popups, read from
  `userdata/trophies`. Relock and reset touch only the game you picked.
- **Killzone 2 PC (K2XPC) (#307).** PS3 ports that save trophies as text in
  `userdata/dev_hdd0/home/<user>/trophy` show up with their trophies, unlock dates and
  notifications.
- **Steam toast look on Linux (#298).** Settings > Notification has a Steam toast (Decky) card for
  the toasts the Decky plugin shows in Game Mode: accent colour, rarity and progress bar shown or
  hidden, and how long the toast stays (2 to 30 seconds). Needs Decky plugin 0.4.0.
- **Hide the rate at unlock.** Settings > General > Trophies and rarity > Rate when you unlocked it
  turns off the "when you unlocked it" line under an unlocked achievement's rate. On by default.
- **Ownership mark setting (#300).** Settings > Appearance > Library tiles > Ownership mark hides
  the small "i" on tiles. With the platform icon, the health dot and the mark all hidden, long game
  names wrap onto two lines.
- **Game name switches in the theme designer**, one per line, as in Steam Achievement Notifier.

### Improved

- **Collect-all achievements as the platinum.** When the last achievement you unlock is a game's own
  "collect all trophies" one, as in most PlayStation ports, it now shows once as the platinum, with
  its name and icon, instead of a normal popup followed by the 100% one.
- **Pictures for RecompLauncher achievements.** They used to all show the same blank picture. Each
  now shows the picture its list's maker uploaded, else the original console trophy matched by name,
  else the game's icon, in the library, notifications, the overlay, the Steam plugin and the Decky
  panel.
- **Xbox account on Linux (#296).** Settings > Accounts offers the Xbox account on Linux, and
  Settings > Sources the Xbox PC source (Owned and Owned + consoles), so your Xbox PC library
  imports with its unlocks and rarity and refreshes on its own. First-run setup offers Xbox on Linux
  again.
- **One scale for every store.** Settings > Sources lists each store on the same None / Installed /
  Played / Owned scale, as far as it can tell the levels apart, in Settings and in the first-run
  guide. Ubisoft gets GOG's levels, Owned adding the games of the connected Ubisoft account.
- **GTA VI on every PC runtime (#241).** VODKA and its forks, LarpCity, Larp More Better, Tequila,
  MiniXS, Darner and the other runners AmericasLauncher installs are found where each one lives.
  Achievements are also read when the runtime records them itself, or with the SumoNoir, Achievements
  Enhanced and Local Achievements mods, not only with Meritline. A runtime with one of these mods lists
  its 54 achievements before the first one is saved, instead of "No achievements".
- **Remember seen unlocks** now keeps a game AW showed with unlocks in the library after its folder
  or save is deleted (recomps, console emulators, Steam emulator games), with its achievement list.
  It applies to games shown from this version on.
- **Popups use the cover you picked** in the library.
- **Updates that leave AW closed (#301).** Each step is written to update-guard.log in the logs
  folder, and when AW cannot be started again a message says so and opens the download page.

### Fixed

- **Steam toasts in Game Mode show everything (#298).** A toast now carries the achievement's name and
  description, then the progress count and its bar, the rarity and the game, in Steam's two-line
  height. Needs Decky plugin 0.4.0.
- **AW Next comes back in Game Mode after Desktop Mode (#298).** It kept the closed desktop's display
  and never came back up, so the Decky plugin had nothing to talk to. An update installed in Game
  Mode now restarts AW Next too.
- **The right save for games run through Proton (#298).** When a game has an empty save in
  `~/.local/share` beside the real one in its Proton folder, the one holding the unlocks is now used.
- **Re-apply emulator fix is offered again for Unreal games in a Steam library.** A game such as
  Borderlands 3, installed by Steam and set up with GBE, was taken for an official Steam copy because
  its replaced DLL sits deep in the engine folder, so the entry was missing from its menu.
- **Settings no longer keeps a shortcut that cannot work.** Ctrl or Alt alone is refused, one already
  saved goes back to the default, and Settings says when another app already uses your shortcut.
- **Clips keep their sound when you plug in or switch headphones.** The recorder now follows the
  sound device Windows switches to, instead of saving every later clip of that game silent.
- **Clips cut from NVIDIA Instant Replay start at the right moment.** They could open with up to 30
  seconds of silent picture first; they now start when asked, with the sound in step.
- **Xbox 360 recompiled games show each achievement's own picture.** Some showed the game's icon or
  a blank because AW guessed the picture from the achievement number; it now uses the game's own
  artwork, then the picture for the real image id.
- **Achievements are back on Steam's pages with the December 2026 Steam client.** The new client
  renamed the achievement query and builds icon addresses itself, which left library pages empty and
  icons blank. Millennium plugin 0.1.7 fixes both, greys the locked icons of sources with no grey
  picture of their own, and the app updates an installed plugin on its own.
- **Steam's app catalogue is read again on the December 2026 Steam client.** Owned Steam games that
  were never installed were missing in "owned" mode, and the Watchdog could count Steam tools such
  as Proton as games in playtime. Both are fixed.
- **Your theme from the first frame.** Opening AW Next no longer shows the default blue for a moment
  before your theme, nor switches it over piece by piece. This covers built-in, custom, imported and
  your own CSS themes, and dark ones such as OLED Black.
- **No "No game matches these filters." while the library loads.** With a collection or another
  filter on, AW Next could show that message and 0 games before the library appeared. It now shows
  loading tiles until the library is there.
- **One Grand Theft Auto VI card for every PC runtime.** GTA VI ports from RecompLauncher (VODKA,
  larp, sixmoon, Ocean Drive) and AmericasLauncher's runners now all show as one card, with or
  without Meritline, and their playtime counts there. The card is shown as the port it is, with the
  grey "i" badge, not a cracked game's green health dot. Meritline's progress is also read from a
  runtime of another name, such as Darner.
- **No emulator fix for mods, ports and runtimes.** Meritline (GTA VI), RecompLauncher, PC ports,
  MarkerPatch, MadnessPatch and ProtoAchievements no longer get the Steam emulator fix in the
  right-click menu, and Game health no longer probes their folder for a crack.
- **Far Cry 4 and other Ubisoft cracks.** A release whose Uplay loader only passes calls on to the
  crack's own emulator, such as Far Cry 4 RELOADED, no longer gets the Ubisoft fix, which stopped
  the game from starting. Game Health explains why and offers a button to put the original loader
  back. Game Health also stops offering the Steam emulator switch to a Ubisoft game, shows one
  "Emulator setup" card instead of two, and recognises 3DM releases (`.3dm`, `.ubi`) as cracked.
- **Uplay R1 emulator.** It gains six functions the crack's own loader provides, and demde's newer
  10-10-2026 build, which adds a `FriendsPartyInit` setting for Splinter Cell Blacklist saves. Apply
  the Ubisoft achievement fix again to get the new files.
- **The executable you pick no longer flips back.** An executable chosen by hand for a game now
  survives a refresh, a restart and the background check, even when several games of one collection
  (the Uncharted port, say) share a folder. Unlink still returns the game to automatic.
- **PS4 port unlocks missing with copies of the port.** With a copy in several watched folders, the
  library read the first copy listed and showed 0 unlocks. It now reads the copy you play, counts
  the unlocks any copy recorded, and new ones pop up again.
- **Wrong or missing covers for console games with a translated title.** A title read in Russian or
  another non-Latin language gave Uncharted: Drake's Fortune the cover of Uncharted Waters. PS4, PS3
  and PS5 ports, ShadPS4 and Kyty now search covers under the English title.
- **Xbox 360 recompilations before their first unlock.** A game on the XEXRecomp or ReXGlue runtime
  (Tekken 6, Saints Row, Rock Band...) only showed up once its first achievement was earned. It now
  shows with its full list as soon as it has been launched once.
- **Rarity for console games in the trophy summary.** Xbox 360 profile, Xenia, RPCS3, ShadPS4 and
  other console games only got their unlock rates once their page was opened, so the profile and
  Library stats counted most of their achievements as common. Rates are now fetched in the
  background, gently.
- **Steam Libraries list.** Settings > Accounts > Steam Libraries now lists exactly the libraries
  Steam has: a switched-off one no longer lingers, and a moved one shows once.
- **Installed Steam games without achievements stay in the library.** When Steam's local app
  catalogue could not be read, a game such as Final Fantasy XIV Online left the library. Its Steam
  install now keeps it there, with Steam's own tools still left out.
- **GreenLuma games with saved unlocks.** A game whose "skip stats and achievements" flag was set
  after it was played still shows its unlocks instead of vanishing.
- **A game moved off your drives leaves "Show installed games only".** When its folder and the
  executable you picked were both gone, a refresh still counted it as installed. It counts as
  installed again once it is back.
- **Playtime no longer follows Easy Anti-Cheat's starter.** For a game known only by its saves,
  playtime could follow `start_protected_game.exe`, which closes once the game runs, and count a few
  seconds. Anti-cheat starters are now skipped, and entries saved that way are cleared on the next
  scan.
- **Browser folders piling up in Temp.** The hidden browser AW Next uses to read some web pages
  could leave folders in the Windows Temp folder, up to several GB over time. They are now cleared
  after start, between reads and on quit, and stay small.
- **Platinum souvenirs.** A platinum queued behind other popups now gets its screenshot and clip,
  whatever the theme.
- **Scrollbar jumping back in Settings.** Dragging a scrollbar all the way down could make the page
  bounce back to the top. It now stays where you drag it.
- **Playtime units on a game's page.** "Hours only" in Settings now applies to the total played on a
  game's page too.
- **The emulator fix now lists every DLC.** Only DLC with a visible store page were written, so
  bundled or delisted ones could stay locked, as in Borderlands 3. Apply the fix again to a game
  already set up.
- **Small layout fixes.** The Hidden count in the collections menu lines up with the other counts,
  and tiles stay aligned when the "No achievements" label is hidden.
- **First-run guide.** A store source whose saved level had no entry in the guide's list was turned
  off when the guide was saved.

## 3.13.1 - 2026-12-13

### Added

- **Notifications off for one game.** Right-click a game (or use the gear on its page) and untick
  Game settings > Show notifications when the game already shows its own achievement popups; the
  same choice sits at the top of the game panel's Notification tab. The
  game is still tracked, unlocks, progress and playtime included; only AW Next's popups, system
  notifications and their sounds stop for it. Screenshot and clip souvenirs and the OBS browser
  source keep working.
- **Last session length.** A game's page now shows how long you played it the last time, under
  Last played, in the units the library uses for playtime. It is kept on Windows and Linux, travels
  with profile backups, and is cleared when the game's playtime is reset.
- **GTA VI with the Meritline mod.** The 54 achievements Meritline tracks show up in the library with
  their names and descriptions in your language when Meritline has it, their pictures, gamerscore,
  unlock dates and the progress of the ones under way, and new unlocks are notified live. Play time
  is counted while the LARP runtime runs with Meritline, wherever the runtime or the mod is installed. Nothing
  to add in Settings: the progress Meritline keeps is found on its own, in Wine and Proton prefixes
  too. It follows the Game fixes and ports switch.
- **Prototype with the ProtoAchievements mod.** The mod's achievements show up in the library with
  their names, descriptions, pictures and unlock dates, and new unlocks are notified live. A Steam
  copy is found on its own, and a game folder added in Settings works too. It follows the Game fixes
  and ports switch (#276).
- **Text shadow direction and distance in the preset editor, and a stronger shadow.** Shadow
  direction and Shadow distance point the text shadow anywhere, and Text shadow now goes up to 200%
  for a darker, wider shadow that no longer gets cut off at the edge of the text. The visual editor
  has the same direction and distance for the drop shadow of a text, shape, icon or line, and a
  stronger maximum size. Existing presets look exactly the same.
- **Background opacity and a gradient over the picture in the preset editor.** Background opacity
  makes only the card's background see-through, while text, icon and progress bar stay sharp (the
  existing Opacity still fades the whole card). With a picture background, Gradient over the picture
  tints it with the card's two colours and gradient angle. Existing presets look exactly the same.
- **The way back stays in reach on a long achievement list.** Scrolling down a game's list pins its
  button row (counters, Steps, Reset, Overview or All Games) at the top of the page, and the mouse
  Back button goes back one step, from the list to the overview, then to the library (#272).
- **Open the data folder of RetroAchievements and RecompLauncher games.** Right-click a game, then
  Folders > Achievement data: a RetroAchievements game shows the folder AW keeps for it, and a
  RecompLauncher game shows the launcher's achievements folder. They only open from the menu and are
  never a reset target.
- **Keep the window in memory (Settings > General).** Off by default. When on, the main window is
  no longer released after five minutes hidden, so reopening it is instant, at the cost of the
  memory its page keeps.
- **Xbox 360 recompilations built on XEXRecomp** (Saints Row and others) are found and tracked:
  their `hdd\achievements.bin` is read with real unlock dates, achievement names and icons come from
  the game's own `default.xex`, and new unlocks are notified live (#270).
- **Square corners (Settings > Appearance).** Off by default. For anyone who prefers the older flat
  look: cards, tiles, buttons, fields, menus and dialogs of the main window lose their rounded
  corners, while avatars, round buttons and progress bars keep their shape.
- **Add several games to a collection at once.** Ctrl+click or Shift+click games in the library,
  then right-click one of them > Collections: ticking a collection adds the whole selection, and
  unticking it takes them all out.

- **More game ports and launchers are found on their own.** LanternEngine games (trophies.log,
  with saves restored by the game kept quiet), Games for Windows LIVE titles run through
  xlive-steamworks, and the PS4, Xbox 360 and COGBox games of EVAC and COGBox launchers, each with
  its own launch arguments. Meritline also follows a progress folder moved with VICTORY_ACH_DIR.
- **PocketPSN as a backup for PlayStation trophy lists and rates.** When Exophase has no list or
  fails, AW asks PocketPSN, and only uses its list when the console, the title and the trophies
  match the game. The Use PocketPSN switch in Settings turns it off.
- **Automatic profile backups (Settings > Profile backup).** Daily, weekly or every few hours, to a
  folder you choose, keeping the number of archives you set. A backup waits while a game runs, and
  Back up now still works at any time.
- **Pick the date of a manual unlock.** Mark as manually unlocked and Change unlock date ask for a
  date and time, for one achievement or a whole selection, in the main window and in the overlay.
  A future date or a time that does not exist (the hour skipped at a clock change) is refused.
- **Edit a game's Last played date** from its right-click menu. Total play time stays the same,
  and the new date holds even while the game is running.
- **Library stats per platform.** The stats dialog has a platform filter, a table you can sort by
  games, perfect games, unlocks or completion, and the PlayStation trophies earned per grade. A
  game's page shows its platinum, gold, silver and bronze counts too.
- **Notification volume per kind.** Rare, platinum, progress and each emulator can have their own
  volume; left empty, they follow the main volume as before.
- **Favorites and tabs in the preset gallery**, shared by every preset menu.
- **Collections show where you are.** The library shows "All games > collection" while a collection
  is open, and a bar sums up a multi-selection with Collections, Hide and Clear.
- **Resize the in-game overlay from its edges and corners**, and give it its own zoom.
- **Act on achievements from the overlay.** Click, Ctrl+click or Shift+click to pick them, then
  right-click to mark them as manually unlocked, change their date or clear a manual unlock.
  DLC groups can be folded there too, and the fold matches the main window.
- **Controller navigation in the overlay.** While LB+RB is held, the d-pad moves through filters,
  groups, achievements and menus, A selects, X opens the menu and B goes back. Button hints show
  Xbox or PlayStation glyphs to match the pad.
- **Two overlay shortcuts you can change** in Settings > General: one for mouse use (click-through,
  Ctrl+Alt+Shift+C by default) and one for keyboard use (Ctrl+Alt+Shift+F).
- **Emulator file checks in Game Health.** A new row warns when the game's exe is outside the
  checked folder, when steam_api is empty, damaged or the wrong bitness, when the DLL the exe needs
  is missing beside it, or when the account name AW wrote is gone. Games without an emulator are
  never flagged.
- **Clips from the NVIDIA or AMD instant replay (Windows).** The new Recorder setting for clips can hand
  the recording to NVIDIA Instant Replay or AMD ReLive: AW saves the replay and cuts the unlock
  moment out of it without re-encoding. Deleting the driver's file afterwards and joining nearby
  saves are separate switches, both off.
- **Steam Achievement Notifier themes with a custom runtime.** A `.san` file that carries its own
  stylesheet and laurels imports and draws with them, including the Xbox Series X theme.
- **Extra achievement languages (Settings > General)**: Steam translations you add there are kept
  even when a later download comes back in English only.
- **Linux: choose how each kind of notification is delivered**: animated popup, Steam toast on the
  Deck or system notification. Automatic keeps the current behaviour.
- **Linux: system notifications open the game when clicked**, through notify-send.
- **Linux: the screen sharing choice is remembered** for clips and screenshots, so the portal stops
  asking each time.
- **Linux: add a Wine or Proton prefix by hand** from the first-run guide.
- **Steam Deck plugin: a Quick Access panel** with the current game's achievements (unlocked and
  locked, search, filter, pins) and buttons to open AW or its overlay, in the app's language. Toasts
  now show rarity, platinum, progress and play time, and a click opens the game in AW.

### Improved

- **A video clip that holds several achievements is named after all of them.** With Unlocks close
  together on One clip, achievements unlocked together share one video, and its file name now lists
  each of them ("Time to Spill Some Ink + Overcharge"), not just the first. A very long list ends with
  "(+2)" for the names that do not fit. Each achievement's clip link follows the new name.
- **The Played sort places games AW never saw running by their last unlock**, so a game played
  before AW was installed no longer drops to the end of the list
  ([#275](https://github.com/Shirowwww/Achievement-Watcher-Next/issues/275)).
- **Clear this game's data also clears its looked-up details**: the DLC list, the SteamGridDB cover
  id, the PlayStation trophy link and the stats data, so they are fetched fresh too. Achievement
  backups and the undo of an emulator fix are still kept.
- **No more line flashing across a game's page as it opens.** For a few frames while the page slid
  into place, the bottom row of the banner or trailer showed through unfaded.
- **Achievement clips film the game's monitor when the game starts through a launcher.** Some
  games (Clair Obscur: Expedition 33 and other Unreal games) start a small launcher that opens the
  real game as a second program. The clip only looked for the launcher's window, found none and
  filmed the main monitor; it now follows the game's window, on whichever monitor it is.
- **The emulator fix works on Electron and NW.js games** (Vampire Survivors and others built on
  greenworks or steamworks.js). These games load the Steam file from their native module's folder,
  deep inside `resources\app`, which AW never looked at: Game Health said no emulator was set up and
  the fix wrote the file where the game never reads it. Both now find and use that folder.
- **Switching a RUNE game to the supported emulator keeps what you earned.** The achievements RUNE
  already recorded are carried into the new emulator save, so they stay unlocked after the switch,
  and undoing the switch removes that save again while the emulator has not written to it.
- **Locked achievements stand out in the one-list view.** When a game's page shows unlocked and
  locked achievements together, locked rows are dimmed and come back to full brightness on hover.
- **The library shows at once, even when it needs a new scan (#269).** When the stored library is
  too old or something changed on disk, it is still shown and usable straight away, Settings
  included; the scan runs behind it and adds, removes or updates games in place without closing an
  open game page. F5, a Settings change and an account import work the same way now: the library
  stays on screen, keeps its scroll, selection and open page, and the scan is merged into it. F5
  also looks at the folders again when it follows another scan closely.
- **Background refreshes happen together (#269).** Update checks, account libraries, tool updates,
  expired online data and the full library rescan now run in one background pass, a minute after
  AW starts and then every 6 hours, never during a game; a pass held back by a game runs once it
  ends. Scans no longer wait on the network for data they already have a copy of.
- **Reopening AW after a long game is much faster (#269).** A long game pushes AW's own files out of
  Windows' memory, and a hard drive then needs 10 to 30 seconds to read them back one piece at a
  time. AW now reads them back in one go a little after the game closes, and when the pointer
  reaches the tray icon.
- **Nightly copies move to a newer stable release.** On the Nightly update channel, a stable version
  published after the last nightly is now offered too, whichever is higher, and the nightlies built
  on top of it follow. A nightly tag left without its release no longer makes every update check
  fail.

- **Exophase lookups are steadier.** Pages are shared between the DLC and platinum lookups,
  curly apostrophes no longer break a search, a pause asked by the site is respected, and the
  platinum is picked from the right regional list.
- **Recompilation launchers caught mid-save are read again** instead of losing their games for a
  scan.
- **Play time popups wait for AW to finish starting**, while the session is counted from the start.
- **Screenshots and clips wait for the popup to be on screen.** The souvenir is taken once the
  popup's text is really painted, and a popup that never shows gets no screenshot.
- **Steam Deck plugin: a private local connection to AW.** The plugin talks to AW through a socket
  only your user can open, AW shows its own popup if the Deck does not take the toast within 2.5
  seconds, and stale or repeated toasts are dropped. Older plugins still work.
- **Linux: DualShock 4 and DualSense touchpad clicks are read**, also behind Steam Input, and can
  toggle the overlay.
- **Linux: the overlay stays where you put it under KDE** and no longer takes focus in click-through
  mode.
- **Linux: launch links are checked before they open**, and a failure from xdg-open is logged.
- **Linux: a startup journal** (`startup-session.log`) is written before the other logs, to explain
  a start that goes wrong.
- **Linux: no desktop entry or command link is made under DroidDeck**, and old ones are removed.

### Fixed

- **The executable set for a RetroAchievements game stays set after a refresh.** When the PC port
  you picked had its own tile (a RecompLauncher port, or a folder AW found on its own), the next scan
  cleared the path and the game showed as not installed again. PlayStation and Xbox profile games
  keep theirs too.
- **Turning off Merge Duplicates no longer hides unlocks.** A game saved in several places showed
  only the first save's achievements when the setting was off. Every save of a game is now always
  read; the setting only decides whether the same game from two stores shares one tile.
- **inFAMOUS 2's PC port shows up with its trophies (#280).** Ports that save their unlocks in
  gamedata/trophies and also write an RPCS3-style copy of the trophy set (with a TROPUSR.DAT) next
  to it were not listed at all. Add the port's folder (or its game folder): the 52 trophies appear
  with their names and pictures, unlocks are read from the port's own file, notified live, and can
  be relocked from the library.
- **A restored game comes back in the library.** The library saved at the last opening is served
  again when no game folder or save file moved, and restoring a removed game moves none: the saved
  library, built without it, kept being shown. Restoring a game now makes the next opening scan for
  real, so the game is back and stays after reopening the app.
- **A toast click no longer pulls the window over a running game.** Activating a toast (or a Linux
  notification) while a game runs now prepares the game page without taking the focus, so the game
  keeps its input; the page is ready when you switch to it. With no game running, nothing changes.
- **RUNE games record every achievement, not only the ones with a counter.** RUNE saves an
  achievement only when its `achievements.ini` already names it, and on some games that list holds
  just the achievements tracked by a stat, or nothing at all, so the others never got recorded even
  when the game showed them unlocked (#278). The scan now adds the missing ones to the list, locked,
  for every RUNE game, keeping what is there and only while no game runs. It follows the
  Automatically fix newly detected games switch, and Game Health offers the same fix for a list
  that is only partly filled, not just an empty one.
- **RUNE achievements are saved under the right name after the list is filled in.** Some games, like
  Death Stranding 2, ask RUNE for "achievement number 12" rather than by name, and RUNE answers
  with the 12th name of its list. The earlier fill kept the achievements already listed at the top,
  so every later unlock was saved under another achievement's name (#278). The list now follows the
  game's own order, and a list filled the old way is put back in order by the next scan while no
  game runs, under the same switch. Achievements already saved under
  the wrong name are left as they are: re-lock the ones you have not earned from the game's page.
- **RPCS3 trophies notify again after a reset or on a game played for the first time.** The
  Watchdog only watched the trophy sets it found complete when it started, so a game whose trophy
  file came back after Reset, or appeared on first play, stayed silent until the next restart. It
  now watches each RPCS3 trophy folder whole, every copy when several installs are saved. A portable
  shadPS4 in a saved folder is watched live too, as the library already read it.
- **An achievement no longer pops again with every later unlock** when the game's save holds it
  twice under two spellings, as some RUNE games do. It now notifies once, and the next unlocks of
  the session read it as already earned.
- **A Ubisoft game on Steam with the Uplay fix notifies again when its card was added by hand.**
  Its save numbers achievements 1, 2, 3 where Steam names them otherwise, and that translation was
  only made for a card found by the scan: every unlock was dropped, and the list stayed stale until
  the game was added again.
- **No more blur when hovering a game or an achievement.** Library tiles, achievement icons and
  gallery pictures no longer zoom on hover, which drew them soft for a moment; the lift, gloss and
  lean stay (#271).
- **Progress achievements show their rate at unlock too.** An achievement earned by a counter (collect
  2500 resources) often reaches the save a few minutes after it is earned, and missed the "% when you
  unlocked it" line under its rate. It now gets the line like any other unlock made while AW runs;
  RetroAchievements and Xbox PC unlocks get it as well (#273).
- **Progress achievements of Steam games are notified again.** Steam writes its stats file only
  every few minutes, so an achievement earned by a counter reached it too late to pop. An unlock AW
  saw locked on its last read of the file, earned since, now pops even when written minutes later;
  an old unlock found on the first read after AW starts still stays quiet (#273).
- **Dead Space 2 (MarkerPatch) and Alice: Madness Returns (MadnessPatch) show every unlock the
  Watchdog announced.** The library kept the unlocks of its last scan when the patch's save changed
  while the window was closed, and a game page opened while the library was still refreshing kept
  showing the old list until it was opened again.

- **Resetting or clearing one game no longer touches other games' achievements.** A GBE game
  whose `local_save_path` pointed at the `GSE Saves` folder itself, and that had not saved yet, was
  read from that whole folder, so "Reset achievements" or "Clear this game's data" on it cleared
  every game saved there (its backup could put them all back). The game now reads its own folder
  below it, and a reset or relock refuses, and logs, any folder that is a save root or that another
  library game reads from.
- **An achievement reset can always be undone, even once the game has left the library.** A game
  removed or uninstalled after a reset, or one AW only found through the file the reset cleared (a
  recompiled Xbox 360 game, say), had its backup on disk with no way back. Settings > General >
  Removed games now shows "Restore an achievement backup" while such a backup exists. A game still in
  the library keeps restoring from its own menu, as before.
- **RetroAchievements unlocks pop up live even when the library got them first.** An unlock that
  F5 or the background refresh imported before the live check saw it was taken as already shown and
  never popped up. It now pops up once, including one earned just before the game or emulator
  closes, and the Watchdog picks up where it left off after a restart instead of only looking three
  minutes back. This covers PC ports set as a RetroAchievements game's executable in Game Health.
  An achievement reset on the site and earned again pops up again too.
- **A recompiled port moved to another folder or drive is found again** (Bloodborne and every other
  PS3, PS4 and PS5 port): the game folder its launcher saved is looked up beside the new location,
  a port one level down in a game library is read, and a game whose chosen exe is a port becomes
  that port again, unlocks and playtime included.
- **Ubisoft games cracked by CODEX or EMPRESS are recognised** as Uplay games, added by hand
  included, so the Ubisoft achievement fix can be applied to them.
- **The Ubisoft achievement fix no longer crashes games when the Windows user name has letters
  outside English**, such as Cyrillic. The Uplay loader could not read that folder and the game
  closed at launch; AW Next now gives it the folder's short name, which every loader can read.
- **Adding a Ubisoft game by hand names its real Uplay generation**: an R1 game was announced as
  Uplay R2.
- **Popups show the game's picture for every source.** An unlock from MarkerPatch (Dead Space 2),
  Ubisoft, an emulator, a PC port or a game added by hand came without the game's art, so an
  imported Steam Achievement Notifier theme drew an empty card and presets lost their game image.
  The popup, the Windows notification and the websocket feed now use the picture the library shows.
- **RetroAchievements relocks reach zero.** Relocking a game's last unlock on the site now clears it
  in AW Next too, and a cached game file that was emptied, deleted or damaged is fetched again on
  its own instead of stalling until its data is cleared.
- **Recompiled ports of Switch games, and of any console, show as recompiled ports.** A port
  RecompLauncher tracks, such as Xenoblade Chronicles X, now names its console even when its
  achievement list does not, from the game files its setup asks for. Every recompiled port also
  gets the recompiled game mark instead of the health dot of an emulated game.
- **A Switch port no longer reads "Xbox 360".** Xenoblade Chronicles X in RecompLauncher showed
  the Xbox 360 console when its achievement list carried that code. The game files its setup asks
  for now decide the console first, and a platform you pick for a port also names it in the tooltip.
- **Games installed by RecompLauncher start through it**, so they keep RecompLauncher's settings,
  while playtime and live unlocks still follow the game's own process.
- **F5 checks RetroAchievements too** when an account is connected, so changes made on the site
  show without going to Settings. When nothing changed there it costs a single request.
- **RetroAchievements unlocks show live for PC recompilations and ports.** A game with
  RetroAchievements built in (a GameCube recompilation, for example) started from the executable
  set in AW Next is now watched like an emulator, so its unlocks pop within seconds instead of only
  showing after a manual refresh.
- **RetroAchievements and PlayStation games with an executable set can be launched.** They get the
  Play button and "Launch the game" as soon as the executable is chosen, and pointing such a game at
  its install folder no longer adds a second tile without its achievements.
- **Clear this game's data now clears everything AW cached for it**, RetroAchievements, PlayStation,
  Xbox 360 recompilation, icons and rarity included, not only its Steam files.
- **A damaged achievement cache no longer hides a game for good.** A Steam or GOG schema file cut
  short (crash or power loss mid-write) is now fetched again instead of failing at every scan and
  every unlock, and these files are written in one step so they cannot be left half written.
- **Settings survive a file locked for a moment.** When an antivirus or another AW process held
  `options.ini` briefly, every setting went back to its default; the read is now retried.
- **Alan Wake 2 (RUNE Epic) unlocks made while Epic was unreachable are notified later** instead of
  being dropped.
- **Restoring a profile backup lists Ubisoft** among the accounts to sign in again, and Xbox 360
  recomp artwork that failed once is downloaded again.
- **What's new shows the nightly part right after a stable release.** With nothing in the changelog's
  Unreleased section yet, Settings > What's new used to drop the whole nightly part and show a blank
  page. It now says there are no nightly changes yet, and no longer lists nightlies of a version that
  is already stable.
- **Uncharted ports with a folder per game show up again (#266).** When the Nathan Drake Collection
  launcher (SuperMedo's port and Mevlock's fork) points each game at its own folder, or keeps its
  settings beside the port, the three games are now listed with their trophies and unlock dates, and
  new trophies are notified. zorde23's port of the collection is recognised too.
- **Y opens the achievements in the Selene Fullscreen theme (Playnite extension 1.3.5).** Once Selene
  was converted to AW Next, its "Y Achievements" prompt showed on a game's page but the button did
  nothing, because Selene's add-on opens its list only from Playnite Achievements. Y now opens the AW
  Next achievements window there.

- **A save filled with several achievements at once notifies them all**, not only the first three.
- **PlayStation pads on Linux**: Triangle and Square were swapped.
- **Controller shortcuts no longer fire inside Control Mode**, and a chord no longer misreads a
  Sony pad's raw report.
- **A banner downloaded again shows right away** instead of the old cached picture.
- **The Ubisoft catalogue can no longer hang a scan**: it now gives up after 45 seconds.
- **A failed web request is logged on one line**, without headers or sign-in data.
- **Linux: play time kept counting after one failed read of the process list**, instead of
  stopping for good.
- **Linux: shortcuts with a key from another layout** (Ù, numpad keys with NumLock off) are
  recorded by their physical key instead of failing.
- **Onyx preset**: its slide no longer eats into the time it stays on screen.

### Performance

- **Games without achievements no longer slow every scan down (#269).** A Steam game that has none
  yet is checked again in the background instead of holding the scan for seconds each time, and a
  check that gets no answer waits longer before the next try.
- **A browser that cannot start on this PC is no longer retried at every launch.** The failure is
  remembered for a few hours, a launch gives up after 15 seconds, and a browser that refuses to
  start without its extensions (a policy) is retried with them.
- **Settings stay responsive while a scan runs:** the Steam account list and the app version no
  longer wait on the busy main process.
- **No more freezes from disk work in the background.** Cleaning the icon cache at startup (up to
  13 seconds on a cold hard drive), reading PlayStation trophy links after each scan, and writing
  covers, store pages and caches no longer hold the tray menu, the window or Settings.

## 3.13.0 - 2026-12-06

### Added

- **Ubisoft account.** Settings > Accounts can now connect a Ubisoft account: the games it owns
  show up with their achievements and unlock dates, installed on this PC or not. AW Next opens
  Ubisoft's own sign-in page and never sees the password. An installed game stays one tile, and Show
  installed games only hides the others.
- **Known PC ports listed under their game.** Longshot (Ocarina of Time on Switch 2), Ship of
  Harkinian, 2 Ship 2 Harkinian, Zelda64Recompiled, Starship and SpaghettiKart now show under the
  game's own title and its Nintendo platform, with playtime, instead of under the folder name.
- **Choose a game's platform.** Right-click a game and pick Platform (PC, Steam, Xbox, PlayStation,
  Nintendo or Other): the tile, the game page, the platform filter and the stats follow it, through
  rescans and profile backups. Automatic goes back to what AW Next detected.
- **RecompLauncher (#253).** Every port it installed is found from its own list, whatever the
  console, with play time and no folder to add. Recomps using Recomp Achievements show the
  launcher's achievements and unlocks, with notifications.
- **Quiver Launcher.** Ports it installed (Quiver 3 and 4) are found and get play time, on Windows
  and Linux, the Flatpak and a portable copy in your Folders included.
- **God of War III on GOW3rehooked shows its trophies (#249)**, with a notification for each one.
  The port keeps no unlock times, so they show without a date.
- **Your voice in unlock clips.** A Microphone row under Video clip (Advanced mode, Windows) adds
  your default microphone to the clip. It is off by default, and a missing microphone leaves the
  clip without your voice, never without the clip.
- **PlayStation sign-in with a code from your browser (#257).** When Sony refuses the sign-in
  window, sign in at playstation.com in your usual browser and paste the npsso code into the
  PlayStation card. The sign-in window is also refused less often.

### Improved

- **Captures tab in Settings.** Screenshots, video clips and the OBS source have their own tab,
  next to Notification presets. In Simple mode, Appearance now shows the everyday Library tiles
  rows. The game page's Souvenirs is now called Captures too.
- **Export logs is also in Help**, so Simple mode can send a log, and an exported log now says
  where time goes: each opening of the window step by step, each scan, and your drives.
- **Recompiled ports have a platform of their own (#253).** Xbox 360, PS3, PS4 and PS5 recomps and
  PC ports are grouped under "Recompiled ports (recomp)" in the filter, stats and collections, each
  tile wearing the logo of the console the game came from.
- **A game's page filters and sorts like the overlay.** All, Unlocked, Locked and In progress
  narrow the list, sorting by name joins rarity and date, and a new button shows unlocked and
  locked achievements in one list. Choices are remembered.
- **RetroAchievements games show more.** Points, a Hardcore mark, the achievement type
  (Progression, Win condition, Missable) and the game's Mastered, Completed or Beaten status. A
  beaten game gets a gold frame on its tile.
- **AW Next keeps your place.** A refresh leaves you on the game's page, searches keep their text
  and filter through a refresh or a scan (#258), and folded sections stay folded after a restart.
- **More Playnite themes show AW Next (extension 1.3.4)**, such as Solaris, with collector level,
  rank and achievement windows. In Fullscreen mode the achievements window is now readable on a TV.
- **RUNE, CODEX, TENOKE, ALI213 and Hoodlum games can take the emulator fix** from their right-click
  menu, so your Identity settings apply. Unlocks are carried over and the backup puts the crack
  back.
- **Achievements with no picture or rarity look tidier (#253):** a plain trophy instead of a
  question mark, and no empty rarity line.
- **A clearer Steam Guard prompt** says where the code comes from and why Steam asks.
- **What's new lists each nightly** with its date and what it brought.
- **The window opens in your chosen theme**, without the default blue flashing first.
- **Simpler guides on the website**, with grouped navigation and new screenshots.

### Fixed

- **Connecting your Steam account works again.** Steam changed its sign-in on December 2: the
  window stayed on the store and connected accounts would have dropped. Owned games, Steam Family
  games and playtime come back as before; you may have to sign in once more.
- **Installed Ubisoft Connect games show up without being launched first**, at 0 unlocked, at the
  latest on the next refresh.
- **A renamed game gets its cover from the new name**, the old one still tried when the new one
  finds nothing. The search also understands a subtitle alone ("Ocarina of Time") and "&" for "and".
- **Right-clicking a large game no longer stalls the window.** The menu took 1 to 20 seconds to
  open on a port with a large data folder; it now opens at once.
- **Automatic updates install again (#255, #244).** An update could fail with "Failed to uninstall
  old application files" when AW Next was left open, and 3.12.9 kept coming back. The Update
  available button and the tray line open the update again.
- **Cracked Ubisoft games sold on Steam, like Far Cry 5, get the Ubisoft fix** everywhere, never
  the Steam one.
- **Emulator setups checked better.** Game Health spots an emulator in the dll the game does not
  load (Dark Souls III under CODEX) and REFramework hiding the emulator's settings, can fill in an
  empty RUNE achievement list (NINJA GAIDEN 2 Black, #246), and no longer asks about a copy
  protection that is already switched off.
- **More games show their unlocks:** ALI213-style releases (#247), PS3Recomp ports keeping their
  trophy set beside the unlocks (God of War: Ascension, #263), ports built on shadPS4 (GR2port),
  Forza Horizon ReImagined (#242), and Alan Wake 2's "All Accounted For" (#254).
- **A game added before its Steam release gets its achievements once Steam lists them (#256)**,
  such as Dawn of War IV.
- **Playtime goes to the right game.** A game you only own no longer takes another game's
  Launcher.exe (#262), and games sharing an exe name such as RPG Maker's Game.exe no longer get
  mixed up (#250).
- **The library lists the right things.** Ryujinx, Yuzu and their forks and Cemu are no longer
  games (#259), AW Next no longer lists itself, scene folder names are cleaned up, "Show only
  installed games" is right both ways (#252), a removed game stays removed, and a game added by hand
  shows even after you removed one from its folder (#251).
- **One unplayed game no longer hides a Steam account's unlocks (#261).**
- **Notification popups no longer show an empty icon square** and appear sooner. Windows
  notifications carry AW Next's name again without a Start menu shortcut.
- **Clip sound:** DualSense and DualShock 4 vibrations stay out of Game only clips (#248), and clips
  on a 7.1 headset or speakers are no longer quiet.
- **Pictures that failed to download are fetched later (#242)**, and a recompiled Xbox 360 game
  keeps its name until its list loads.
- **"When you unlocked it" shows for games added by hand (#248).**
- **Switching the preset you customize no longer asks to replace changes you never made**, a
  question that could hide behind the window.
- **Smaller fixes:** switching Steam account no longer shows the previous library, settings are no
  longer lost when antivirus holds the file, the Watchdog status is right as soon as the window
  opens (#244), a refresh no longer leaves empty folders in AW Next's data folder, first-run setup
  no longer offers Xbox on Linux, and many small layout and wording fixes in Settings and the
  overlay.

### Performance

- **Faster scans.** Each game folder is read once per scan instead of several times, Linux libraries
  with many Proton or Wine prefixes scan in a fraction of a second, and games waiting on the
  internet no longer time out during a long scan (#244).
- **New games show up within seconds**, and hard drives stay quiet between scans while nothing on
  disk changed (#244).
- **The window opens on the library the tray already scanned (#244)**, after a hidden start or a
  night in the tray, instead of scanning everything again.
- **The in-game overlay opens right away (#245)**, instead of 8 to 10 seconds on a large library.
- **A game with no cover anywhere no longer searches for one at every opening (#244).**

## 3.12.9 - 2026-11-30

### Added

- **Xbox 360 profiles copied off a console (#205).** A profile taken from a modded Xbox 360 (RGH or
  JTAG) with Aurora's FTP, or pulled off a USB stick with Horizon, is read once its folder is added
  under Settings > Folders: every game with achievements, with unlock dates, gamerscore and pictures.
  Copy the profile again after playing and new unlocks are announced. AW Next never writes to it.
- **Import from an Xbox 360.** Settings > Consoles & ports now copies the profile straight off a
  modded Xbox 360 running Aurora, over FTP on your home network, the way the PS3 and PS4 import
  works. Enter the console's IP address, pick the profile and import: no folder to add by hand.
- **EA account sign-in, and every game of the EA app.** Settings > Sources > EA account imports the
  achievements of the EA games on your account with their unlock dates, even those the EA app never
  records on this PC, such as Dead Space (2023). Games installed through the EA app now show their
  achievements wherever they sit, stay in the library after the EA app trims its log, and survive
  Clear caches and profile backups. A game also owned on Steam keeps a single tile, and the Dead Space
  remake no longer disappears into the Xbox 360 game of the same name.
- **PS3 ports installed by RecompLauncher, starting with Vajra (Asura's Wrath).** Add the port's
  folder under Settings > Folders, or let Smart find spot it. Its trophies are read from the copy of
  the game you gave the port and announced as you play, with their dates.
- **PS5 ports made with AnyPS5, such as Astro's Playroom and Astro Bot.** Their trophies are listed
  with their dates and announced as you play. Smart find spots the port, or add its folder under
  Settings > Folders; ports installed by RecompLauncher are found too.
- **Xbox games played on a console.** Set Xbox PC to Owned + consoles in Settings > Sources and the
  Xbox account also brings the games you played on an Xbox 360, One or Series, with their unlocks.
- **What's new, in Settings (#240).** Every stable version's notes, in your language, next to Help:
  pick a version, search them, or catch up on everything since your last visit. After an update to a
  new stable version the page opens once on its own; a checkbox turns that off.
- **Playnite themes made for SuccessStory show AW Next (extension 1.3.1).** In the extension's
  settings, Themes lists the installed themes built for SuccessStory or Playnite Achievements, such
  as Mythic, Harmony, Helium, Vapour, DefaultExtend or Handheld Hero: one click makes a theme show AW
  Next's achievements, and Undo puts it back. A new AW Next entry in Playnite's sidebar lists every
  game with its progress and last unlock, with any theme.
- **Sort a game under another name (#56).** Game settings > Sort as..., in a game's right-click
  menu, files "The Witcher 3" under W, or keeps a series together, without changing the name it
  shows. Leave the field empty to sort it by its name again.
- **Remove several games at once.** Select them in the library with Ctrl+click or Shift+click, then
  right-click one and pick Remove from AW Next. Settings > General still brings any of them back.

### Improved

- **Every account in one place: Settings > Accounts.** Steam, Epic Games, Xbox PC, PlayStation, EA,
  Rockstar Games and RetroAchievements sign-ins left Sources, which now says next to each official
  platform whether its account is connected. Each library follows its account on its own, after
  each start and every 6 hours, fetching only the games that moved; the Import buttons became
  Refresh now. The Main Steam account now sits in the Steam account card, and EA offers None,
  Installed or Owned like Steam and Epic.
- **The PlayStation session lasts weeks instead of days.** Sony ends a session after about a week;
  AW Next now renews it on its own for as long as the sign-in allows, so PlayStation no longer
  shows disconnected. Sign in once more after updating for it to take effect.
- **Games in Downloads are found too.** Smart Find now looks in the Downloads folder, wherever
  Windows keeps it, and only folders that really hold a game count: installers, archives and other
  downloads are left alone. Smart Find itself is about a third faster, Find all shows which of its
  three steps it is on, and the folders it finds are kept even if you leave Settings before it ends.
- **The official GBE Fork build stays current.** With Check for GBE Fork updates on, a newer
  release is fetched in the background, once a day at most, so the next fix uses it.
- **Settings tidied up.** Consoles & ports splits the emulators from the recompiled ports and
  holds the PS3/PS4 import, Library memory sits open above Official platforms, Removed games closes
  the General tab, the per-console notification presets name their recompiled ports and show in
  Simple mode too, What's new no longer folds, and pinned card headers get their light blur back.
- **Consoles & ports has its own page in Settings (#226).** The console emulators, the PC ports of
  console games and the community game fixes moved out of Sources. Each switch that is on says how
  many games it found, or to run Smart Find or add the game's folder when it found none.
- **Games played in Xenia, RPCS3 and shadPS4 get their play time.** AW Next reads which game the
  emulator boots from its log and shows the play time popup like for a PC game. Xenia and console
  profile games also show the game's own tile as their icon.
- **RPCS3 trophies are found from the folders people actually add.** A portable RPCS3 folder, a
  profile folder (dev_hdd0\home\00000001) or its trophy folder now all find the games, and Settings >
  Folders counts an RPCS3, Xenia or shadPS4 folder, an Xbox 360 profile or a recompiled port right
  after you add it instead of calling it "not a supported achievement folder".
- **PS4, PS3 and PS5 games get a real cover on their tile.** It comes from SteamGridDB when there is
  one, instead of a studio logo on black, as Driveclub's was.
- **Quieter updates.** Nightly testers see the update window once a day at most, and Check for
  updates in Settings still finds a nightly at once. An automatic check with no network, for example
  right after the PC wakes up, no longer shows an "Update check failed" balloon.

### Fixed

- **Updates no longer leave AW Next closed or swap versions (#240).** When the installer could not
  replace a file, AW Next stayed closed; it now reopens as it was, says the update did not install
  and offers it again from the window. A nightly installed by hand is no longer replaced by the older
  stable release, and AW Next restarts on its own after updating in Steam's Game Mode.
- **Switching a crack to the supported emulator works on more games, and Undo restores the folder.**
  AW Next now finds the right Steam interface list for games such as D4: Dark Dreams Don't Die (SDK
  1.32 to 1.36, Valve's dll gone) and refuses the switch with an explanation when none fits. It
  touches only the crack's own Steam file, puts a Unity game's emulator in `<Game>_Data\Plugins`, and
  leaves the engine alone when an Unreal game runs the emulator beside its exe (Phantom Blade Zero).
  Recent games are no longer refused.
- **Game Health reads a game's setup correctly.** A crack kept a few folders down or built into the
  Steam file, such as RELOADED on D4: Dark Dreams Don't Die, is recognised instead of flagged as a
  broken emulator. After a switch it no longer names RUNE or CODEX (#219), and it says when the game
  is not loading the new file. It stops offering the switch after a short session when the crack
  already keeps a readable save, and a button now writes a game's missing DLC access.
- **Counter achievements unlock and notify under GBE Fork (#232).** AW Next reads the stat files GBE
  writes as a counter moves, fills in stat links a release lacks, and no longer declares a stat of
  unknown type as an integer. Game Health flags a stat with the wrong type and can fetch a GBE save's
  progress counters.
- **Unlocks kept on your Xbox account or in OnlineFix's stats arrive on their own (#231).** With your
  Xbox account linked, a running game is checked every 30 seconds and once more after it closes, so
  Forza Horizon 6 with online-fix needs no manual fetch. OnlineFix games that count in `Stats\Stats.ini`
  are watched too, and their unlocks pop instantly, offline, once Game Health has fetched the counters.
- **TENOKE releases without a tenoke.ini show their unlocks (#239).** Their `SteamData\user_stats.ini`
  is now read whatever the release's config file, and it wins over an empty save folder found elsewhere.
- **An achievement the popup announced no longer stays locked in the library (#225).** A game that
  saves its counter a little past the goal (80.43 of 80 for RUNE's Death Stranding 2) got its popup
  while the library waited for the exact value; both now read a save the same way.
- **Achievements added by an update or a DLC show up once you earn one.** When a save holds an
  achievement AW Next does not know, the Steam list is checked again, at most once a day, and the
  popup now appears instead of being skipped. Applying the emulator fix or repairing its files gets
  the latest list first.
- **Alan Wake 2 shows the right achievements.** Unlocks are announced as you play on a RUNE copy of
  the Epic release, they land on the right achievement, and one that counts items (the 43 Cult
  Stashes, the 14 Charms) is earned only when all are found.
- **An Epic or Xbox PC game's platinum no longer waits for its DLC achievements.** Epic gives its
  platinum for the base game, but AW Next counted them all: Alan Wake 2 asked for 88 where Epic asks
  for 66. DLC achievements are now labelled, and an Xbox PC game takes its DLC labels from its Steam
  release too, as Indiana Jones and the Great Circle does.
- **The GOG achievement fix (UniverseLAN) reads more games and keeps them recording.** It reads
  games whose folder also holds a DLC's GOG file, such as Cyberpunk 2077 with Phantom Liberty, and
  enables the DLC installed with the game. When UniverseLAN has no build for the game's Galaxy
  version, it says which is missing and leaves the game untouched. AW Next now also keeps UniverseLAN's
  server running while a game has the fix, so nothing needs starting by hand.
- **Achievement screenshots are taken again on laptops with two graphics chips.** Windows refused
  the capture when AW Next ran on the chip that does not drive the screen, so game folders stayed
  empty. Screenshots and the clip recorder now move to the screen's chip, in more cases, which also
  removes the yellow frame, and Windows 10 laptops no longer get no screenshot at all.
- **The in-game overlay opens where you can see it, over the game.** It fits its window at every
  zoom (110% and 125% cut its right edge), comes back onto a screen when its saved place is gone,
  rises above borderless always-on-top games each time, and no longer takes the keyboard from the
  game. Its shortcut works on keys that a US keyboard lacks, such as º on a Spanish one or ù on a
  French one.
- **Imported SAN themes look as in SAN.** Their glow is a soft halo instead of a hard rectangle, the
  text keeps SAN's size at other scales, and a test popup or an emulator unlock with no known rate
  no longer prints 100G on the Xbox 360 and GFWL cards.
- **EA games cracked by anadius show the right unlock time, and notify again (#229).** The time was
  read as local time while anadius writes UTC, so east of UTC unlocks looked hours old and were
  skipped. Times already recorded correct themselves.
- **Xenia achievements notify on every profile.** With two profiles only the first was watched; every
  one is now, and the library shows the profile played last.
- **Driveclub played with DCport shows its trophies (#226).** AW Next now reads the game folder in
  `dcport-launcher.json`, uses the game's own trophy list when an add-on holds a second one, and
  treats an older DCport folder beside the new one as the same game.
- **A RetroAchievements unlock you reset on the site is relocked in AW Next too.** The next import
  follows the account, and a game already stuck that way is fetched again.
- **The platform filter lists Steam once, and tools are no longer games (#228).** Games with no
  achievements now sit under their own platform, and unknown folders under PC. yuzu and Ryujinx
  builds, Python, QtWebEngine's helper, RTPatch and a Blake3 hasher are no longer listed as games.
- **Opening the window no longer wakes the controller with pad navigation off (#217).** Settings and
  Help still read the pads to name buttons, so an Xbox controller could drop. Every part of the
  window now asks the same switch.
- **A game's ID is read and written cleanly.** RELOADED's `0000358090` on D4: Dark Dreams Don't Die
  no longer adds a second game beside 358090, and a game added by hand no longer gets AW Next's own
  `manual-...` id written into `steam_appid.txt`.
- **A restored profile backup names every account to sign in to again.** PlayStation and Rockstar
  Games were left out of that reminder.
- **Games added to Steam through LuaTools or SteamTools no longer count as installed once Steam has
  uninstalled them,** so "Show installed only" hides them again.
- **Bully's achievements show their icons again.** The mod's list is read first and a repair copies
  its icons, instead of showing question marks.
- **A Ubisoft game added by hand with LumaPlay gets the Ubisoft achievement fix,** instead of an
  offer of the Steam emulator, which such a game never reports to.
- **Razor1911's GTA IV no longer shows twice once switched to the emulator.**
- **A graphics mod's config tool is no longer taken for a game.** DLSSTweaksConfig.exe, left in the
  folder of an uninstalled Assassin's Creed Mirage, was listed as a game and its play time counted
  for Mirage; such tools are now skipped and the wrong link is cleared.
- **Account sign-in windows keep their own title.** EA's sign-in page renamed the window
  "CONNEXION"; every sign-in window now names the account it connects.

## 3.12.8 - 2026-11-22

### Added

- **Games cracked with RUNE's Epic emulator are listed (#214).** They keep Epic's install folder,
  so AW Next took them for genuine Epic installs and left them out. They now show with their Epic
  achievement list. Alan Wake 2's unlocks are read from the game's own save, without a date since
  it keeps none.
- **GTA IV from Razor1911 is listed.** Its Complete Edition release keeps only your save and settings
  in `%APPDATA%\.1911\GTA IV\profile`, so the game was missing. It now shows, and Game Health
  explains that this crack never records an achievement. Once you locate the game, Game Health
  switches it to the Goldberg Steam emulator with the two things this release lacks: the list of
  Steam interfaces it was built against, and `-useSteam` in its `commandline.txt`. The emulator fix
  in the right-click menu does the same. Once the emulator saves your unlocks, its entry takes over.
- **Switching to the supported emulator keeps the DLC (#214).** The DLC list and unlock-all setting
  of the replaced crack's `steam_emu.ini`, `steam_api.ini` or `cpy.ini` move to the new emulator's
  settings when those have none of their own.
- **Nightly builds.** **Settings > General > Update channel > Nightly** gets a build of every change
  as soon as it lands, with the list of changes, before it is tested in a release. Newer, but it can
  break: going back to **Stable** offers the latest release at once.
- **inFAMOUS Second Son and inFAMOUS First Light, from the issn_pc port (#188).** Their 48 and 25
  trophies show with their pictures and unlock dates. First Light appears once the port has saved
  one of its trophies.
- **Dead Nation: Apocalypse Edition, the PS4 recompilation (#188).** Its 41 trophies show with their
  pictures, read from the save folder its setup uses. The port records no date, so an unlock gets
  the time AW Next sees it.
- **Clips can film the game alone (#190).** **Settings > Notification > Video clip > Recorded area**
  films the game's window by default, without the desktop or other windows, or the whole screen as
  before. On Windows 10 the screen is cropped to the game's window.
- **One clip per achievement, if you prefer (#215).** **Settings > Notification > Video clip >
  Unlocks close together > One per achievement** saves a clip for each achievement unlocked a few
  seconds apart, named after it, instead of one clip for all of them.
- **The game page stays one click away when it is turned off (#189).** The tile's top-left button,
  which opens the achievements while the page is on, opens the page instead.
- **Games at 100% stand out in the library.** Their tile wears a platinum halo, a platinum bar and
  the platinum trophy by its 100%, with a light sweep on hover. **Settings > Appearance > Library
  tiles > Perfect games** counts the DLC or the base game alone, or turns it off. It replaces the
  green edge the list and details views gave a finished game.
- **Reset several games at once (#192).** Select games in the library with Ctrl+click, or
  Shift+click for a range, then right-click one of them to reset all their achievements. One
  confirmation lists them; each game is backed up first, and games whose platform keeps the unlocks
  on your account (Steam, Epic, GOG...) are skipped and named.
- **The platinum can come with the base game, as on PlayStation.** By default the platinum now
  arrives once every base-game achievement is earned, DLC and extra trophy groups aside. In a game
  with DLC, the achievements it needs wear a small platinum mark, and **Platinum only** on the game
  page hides the rest. **Settings > Notifications > Platinum requires** brings back the whole list.
  GOG, Ubisoft, Xbox, EA, Xenia and the PC ports follow the same rule, with a single popup.
- **Game Health has a "Playtime only" state (#197).** A game added by hand whose achievements
  nothing on this PC records yet (no emulator, save or store account) shows a neutral grey "Playtime
  only" instead of a green Ready, and its tile dot is grey from the first scan.
- **Game Health says when the watched executable is not the one you chose (#193)**, with a button
  that switches the watch over. An executable that only starts the game, such as an anti-cheat
  launcher, is shown as such and is not an error.
- **Game Health warns about missing or outdated progress and stat definitions (#194).** The rewrite
  takes them from generate_emu_config when steam_settings data is set to Advanced with a saved Steam
  sign-in, otherwise from the public games-infos-datas list, and its confirmation says which.
- **"Complete the emulator settings" in Game Health (#196).** A separate step adds only the settings
  a game is missing, leaves what the emulator's global settings already give, and never replaces a
  game's own account without asking.
- **The Playnite extension works while AW Next is closed (extension 1.2.0).** It shows the list
  from AW Next's last scan, with a line giving its date, and goes back to live data once AW Next
  runs.
- **Bully: Scholarship Edition with xowny's Achievements mod.** Steam has no achievements for the
  game; AW Next now takes the mod's own list, 162 achievements with their names and icons, and
  shows the unlocks the mod writes to its save.
- **The rarity an achievement had when you earned it (#208).** Under today's share of players, an
  earned achievement shows the share it had the day you unlocked it. Only unlocks AW Next sees from
  this version on have one: the rates of the past are not kept anywhere.
- **Ratchet & Clank: A Crack in Time and Into the Nexus, from the RACiT port (#210).** Their 37 and
  23 trophies show with their pictures and unlock dates, and a new one pops as you earn it. Into the
  Nexus appears as soon as the port has installed its trophies.

### Improved

- **Every screenshot and clip of a game on its page.** The game page no longer stops at eight: three
  rows show and the rest scroll, each named after its achievement with the date it was taken.
- **With "Auto-unpack SteamStub DRM" off, Steamless never runs on its own (#195).** The manual
  emulator fix asks first when the game's executable has SteamStub, and the automatic fix and
  "Fix all games" leave such a game as it is.
- **Optional emulator settings show as notes, not problems (#196, #167).** A missing app ticket, GC
  token, unknown-stats switch or account name no longer marks the achievement list as incomplete,
  and a game with only those notes stays Ready.

### Fixed

- **AW Next leaves your controller alone when navigation by controller is off (#217).** The main
  window still listened for pads, which started Chromium's own controller reading each time it
  showed. An Xbox controller on the Xbox Wireless Adapter could drop when the window came back, and
  power off when it reconnected.
- **No more yellow frame around clips on laptops with two GPUs.** When Windows started the
  recorder on the graphics card that does not drive the screen, it could not copy the screen and
  fell back to a capture that draws a yellow frame on Windows 10. It now asks Windows to run it on
  the screen's card and starts again, unless you already chose a card for it in Windows' graphics
  settings.
- **A GOG game fixed with UniverseLAN lists all its achievements.** Its page only showed the ones
  already unlocked, under their raw names, plus an example entry from UniverseLAN. A game also on
  Steam now shows the Steam release's list with names and icons, as its notifications already did.
- **Linux software clips keep their seconds before the unlock.** The recorder only held the seconds
  before the unlock when it cut the clip, once the seconds after were in, so every clip lost its
  start. It now holds the whole clip.
- **A game's own platinum pops after the achievement that earns it (#215).** When the last
  achievement and the game's "every achievement" one were saved together, the platinum could pop
  first. It now always comes last, as on PlayStation.
- **A broken unlock date no longer breaks a library tile (#212).** A save holding a date in
  microseconds or beyond threw "Invalid time value" while the library was drawn. Such dates are read
  back as seconds, and parser.log names the game, its source and the achievement once.
- **The Ubisoft fix leaves Watch_Dogs alone (#213).** Some Ubisoft games check the signature of
  their Uplay loader and stop with "Error 0 checking DLL signature!" once any emulator replaces it,
  even with a cracked executable. The fix now recognises those games and changes nothing in them.
- **Steam games played through an emulator stay with official Steam games off (#211).** A game
  installed by Steam was hidden even when its Goldberg or GBE save held unlocks. Only a save with
  nothing earned in it is still left out.
- **The 100% platinum popup takes its screenshot and shows the game (#204).** It now saves a
  screenshot like any unlock, and shows the game's icon, as its preview does, instead of the icon of
  the last achievement.
- **Uncharted 1 and 3 count their trophies again on Supermedo's port.** Since its 0.3.15 the port
  keeps each game's trophies in a file of its own and names the game in its log only once, so every
  unlock went to one game or none. AW Next reads those files, trophies earned before included.
- **An achievement ticked by hand is not announced a second time.** When the game recorded it
  later, after a fix or a new setup, its popup showed up as a new unlock.
- **Restoring a game's Uplay setup sticks.** After **Restore the previous Uplay R1/R2
  configuration**, or after copying the release's files back by hand, the next refresh put AW
  Next's loader back, and a release with its own Ubisoft layer (Assassin's Creed Valhalla, EMPRESS)
  failed again on Ubisoft's online service. A scan no longer replaces a Ubisoft loader that is in
  the game's folder; the fix stays in Game Health, where you confirm it.
- **The Uplay fix keeps an EMPRESS R2 release's settings.** EMPRESS ships uplay_r2.ini, and the fix
  wrote a fresh upc_r2.ini beside it, which the loader reads first: the release's DLC and item lists
  were lost, and its saves, stored with no file extension, were looked for as .save files. The new
  file now starts from the release's settings and lists, and keeps its saves' naming.
- **EA games cracked with anadius' emulator show their achievements without any setup.** The
  emulator only shared its unlocks with AW Next once its anadius.cfg had a SteamAppId line. AW Next
  now reads the emulator's own achievement file and matches each unlock to the Steam achievement of
  the same name, or of the same number when the game runs in another language, in the library and
  for live notifications. A game no longer sold on Steam (EA
  SPORTS FC 24) is not found by name yet.
- **A Uplay repair no longer stops half way when a file is busy.** Waiting for a held file to free
  up failed with "SharedArrayBuffer is not defined" inside the window.
- **The GOG achievement fix is offered for a GOG game added by hand.** It looked for GOG's marker
  file next to the game's executable, while games like Cyberpunk 2077 keep it two folders up.
- **Diablo III (SanctuaryPort) 0.4.0 lists its trophies again (#188).** The port now writes the
  unlock time after each trophy, and AW Next read that file as damaged. Unlocks now carry their
  real date, and the game no longer appears a second time as Diablo III: Reaper of Souls.
- **A PC port of a PlayStation or Xbox game shows that console's logo (#188)**, not Nintendo's.
- **Counter achievements keep their progress (#168).** A game started from a Steam shortcut lost
  its bar once it closed, because the emulator moves the counters in the shortcut's save folder.
  Game Health now ties every remaining counter in one repair, after a backup, where later repairs
  left the emulator's list as it was.
- **On Linux, a Steam game run under Proton for the first time while AW Next is open records its
  achievements.** Proton makes the game's prefix on that first run, and AW Next only watched the
  prefixes it found at startup, so unlocks stayed unseen until a restart. New prefixes are now picked
  up within a minute, and a Steam game's own prefix is the one its saves are read from.
- **Clips judder less while a game keeps the graphics card busy (#190).** The encoder ran in a
  low-latency mode that dropped frames under load, and the recorder now asks Windows for a higher
  graphics priority, as OBS does. In a game near 99% GPU, a clip of the game window lost 50 frames
  where the old recorder lost 204.
- **AW Next no longer keeps a CPU core busy for hours after a SteamDB lookup (#191).** Deleting the
  hidden browser's temporary profile retried without end on a locked file. The profile is now
  removed once the browser has exited, with a few tries at most, and lookups that start together
  share one browser instead of leaving extra ones running. Profiles the old cleanup left behind in
  the Temp folder are removed when they are clearly dead. A lookup that started while that browser
  was closing is no longer remembered as "no launch option".
- **"Rewrite the achievement data" changes only the achievement list (#194).** It writes
  achievements.json, stats.json and missing icons, nothing else. A complete schema is left as it is,
  and entries it adds follow the file's own format, languages and icon folder. Every changed file is
  backed up in `.aw-backups` first. **Apply emulator fix**, the automatic fix and **Fix all games**
  now write the schema the same way.
- **The emulator fix keeps a game's own account (#196).** It no longer copies the emulator's global
  account into a game, and replaces a game's own name, language or Steam ID only when **Write account
  name and language** is on and you agree when asked; the automatic fix never replaces it.
- **Game Health reads the emulator's global settings (#196).** A valid
  `GSE Saves\settings\configs.user.ini` no longer counts as a missing user config, and the other
  config checks follow the same order as GBE itself.
- **A failed emulator fix puts the game folder back (#195).** Every download now happens before the
  first file is touched, and if a step still fails, every changed file is restored, the unpacked
  executable included; the error says what was put back.
- **Switching a scene crack (RUNE, CODEX) to the supported emulator works in one step.** It no
  longer stops on "sidelined is not defined", and it now writes the emulator's game ID and achievement
  list together with the emulator file, so the game no longer closes at launch in between. If any
  part fails, every file is put back.
- **Every change AW Next makes in a game folder can be undone.** CrakFiles, Remove Steam DRM, Restore
  GBE backup, Remove AW Next's emulator configuration, Set AppID manually, the GOG UniverseLAN fix, the
  Uplay repairs and Game Health's own undo buttons now go through **Undo the last repair**, and put the
  folder back as it was if they fail halfway. An undo, or the restore of an achievement reset, changes
  nothing at all when a file is in use, and says so.
- **The executable chosen in a game's properties is the one watched (#193).** Rescans and repairs no
  longer replace it with a detected one, and the Watchdog recognises it by its path. Without a
  choice, detection no longer picks an anti-cheat bootstrapper such as `start_protected_game.exe`
  over the real game.
- **Repack tools, injectors and bundled emulators no longer appear as games.** The checksum tool
  repacks ship (QuickSFV in `MD5`), ElAmigos update installers, an overlay injector in a `__` folder
  and the Cemu a port ships with are skipped, while a game next to them is still found. A game is no
  longer named after a tool its executable describes ("CDKey", "Wii U emulator"): the folder name is
  used.
- **Games added to Steam with LuaTools or SteamTools show their achievements**, even with official
  Steam games turned off in Sources, including when SteamTools keeps them all in one
  `steamtools.lua`.
- **A game's own "earn every achievement" achievement shows as its platinum in the list too**, not
  only in the notification (Ariana and the Elder Codex, Asterigos, Neptunia U...).
- **Achievements Steam removed from a game no longer keep it from 100%** (Digimon Story Time
  Stranger's DLC placeholders). They stay greyed at the bottom of the list, marked "No longer on
  Steam".
- **Under RPCS3, Ctrl+Shift+K opens the game RPCS3 is running**, read from its log, instead of the
  last game that unlocked something or the first one of the library. A game stopped in RPCS3 is no
  longer targeted.

### Performance

- **Lighter in the background, with the window open and while a game runs.** Opening the window
  reuses the library when no game changed instead of scanning it again, the scanner stops a minute
  after its last job, and the Steam connection behind game details closes a few minutes after a
  scan. The Watchdog lists running processes for a fraction of the cost and stops checking
  keyboards, mice and headsets for a controller every few seconds.

## 3.12.7 - 2026-11-13

### Added

- **Rockstar Games Launcher games show in the library.** Games it installed, such as GTA V
  Enhanced, appear with their achievement list. Connect your Rockstar Games account in **Settings >
  Sources** (or in the first-start guide) to see which ones you unlocked and when; without it they
  all show locked. The source has its own switch on the same page.
- **Base game and DLC achievements apart.** A game whose achievements come in sets, as on Steam or
  PlayStation, lists the base game first, then each DLC under its own heading with its own count.
  A click on a heading folds or unfolds its section. As on the console, the platinum is the base
  game's: it sits in that section and is earned once the base game is at 100%, DLC left or not.
- **Filter the library by progress or platform.** The collections menu now also keeps only the games
  not started, in progress, almost done (80% or more), at 100%, or at 100% of the base game without
  its DLC, and only one platform when the library holds several.
- **Open a game straight on its achievements (#183).** Turn off **Game page** in **Settings >
  Appearance > Library tiles** and a click on a game skips its overview, as before 3.12.6.
- **Play time and HowLongToBeat on the game page.** What you played, your last session and your
  first launch, beside HowLongToBeat's times for the main story, the extras and everything. The
  first launch is recorded from this version on; a game played before shows the date of its first
  achievement.
- **Click a game's icon to change it.** On the game page and above the achievement list, a click on
  the square icon opens the icon picker; right-click still offers every option.
- **Forza Horizon 2's achievements mod for Azimuth (#185).** Azimuth with the fh2-mods
  Achievements mod shows its 88 achievements, with their pictures, unlock dates and progress.
- **Diablo III (SanctuaryPort), the PC port of the PS4 game (#185).** Its 54 trophies show with
  their pictures. The port records no date, so an unlock gets the time AW Next sees it.

### Improved

- **Console and manual games get their page.** A game the stores do not list under its exact name,
  such as Minecraft on PlayStation or Xbox, takes its description, genres, studio and release date
  from Metacritic, and a console game whose name two games share takes the one released for that
  console.
- **The All Games button sits top left on the game page**, where a back button is expected, and the
  line of genres, studio and release date sits a little lower under the title.
- **Scrolling Settings never changes a setting.** The mouse wheel over a value used to step it;
  it now always scrolls the panel. Values change with the arrows or the keyboard.

### Fixed

- **Older souvenirs show on the game page again (#187).** Screenshots and clips taken before 3.12.4
  were named with the date first, and the game page only looked for the newer naming, so it said
  there were none.
- **The Millennium plugin shows achievements on Steam's game pages again.** Steam's update of
  November 11 (Achievement Sets) changed where the page reads them, so non-Steam shortcuts showed
  none. Plugin 0.1.1 fills the new place; AW Next updates an installed plugin on its own, then
  restart Steam.
- **Clips record games in exclusive fullscreen.** Windows refuses the usual screen capture to
  those games, so their clips came out empty while screenshots worked; clips now switch to the
  capture screenshots use. A clip folder is also no longer left empty when nothing was recorded.
- **Unlocks stamped a few minutes ahead of the PC's clock pop again.** Some emulator saves do this;
  those unlocks showed no notification and read "in 3 minutes". They notify and show "now".
- **The trophy button on a tile opens the achievements again (#183).** Since the game page, it
  opened the overview like a click anywhere else on the tile.
- **Covers set to "Whole" are sharp again.** Most of them showed only their blurred backdrop.
- **A console game takes its icon and background from the right game too (#160).** When two games
  share a name, such as God of War (2005 and 2018), a PS4 or PS5 list already took the cover of the
  one released for that console; its icon, its background and the picture at the top of its windows
  now follow.
- **One repair ties every counter achievement (#168).** For a game missing from the public stats
  list, Game Health tied a counter achievement to its stat only once the game had written that
  stat, so the repair had to be run again as you played. When the stats already written all follow
  one naming, the same repair now ties the counters that have not moved yet.
- **A window that stops drawing comes back.** It reloads by itself; if it fails again, AW Next says
  so and offers to export the logs.
- **The first-start guide no longer freezes on Linux with many Proton games.** Its Games step
  searched for minutes and the window could turn blank or invisible.

## 3.12.6 - 2026-11-11

### Added

- **Every game has its own page.** Clicking a game opens an overview: its trailers play muted
  behind the title, with **Play**, **Achievements**, the cover, Game Health and the game's settings
  one click away. Below come the store's description, trailers and screenshots that open full size,
  the help links, your souvenirs, the details (genres, developer, publisher, release date), the
  press and player ratings, each opening its page, and guides for the game. The text comes from
  Steam, the Microsoft Store, Epic, GOG or GamesDB, in your language where the store has it. The
  trailers only play while they are on screen, and stay still when Windows asks for less animation.
- **See an achievement's screenshot and clip from the app and the in-game overlay.** Right-click
  an unlocked achievement and pick **Show screenshot** or **Show clip**, or use the two small
  buttons under **Unlocked** in the overlay, where the controller works too. AW Next now notes
  which file belongs to which achievement as it takes it, so a renamed game or achievement still
  finds its files; older captures are found by their file name.
- **Pin an achievement to the top of its list.** Right-click a locked achievement and choose **Pin
  to the top**: it stays first in the list whatever the sort, in the app and in the in-game overlay,
  where a small pin on the row does the same. The pin goes away when you remove it or once the
  achievement unlocks.
- **Hide to the tray when a game starts.** A new switch in **Settings > General**, off by default:
  once a game starts from AW Next, the window goes to the tray and stays there after the game ends.
- **More recompiled ports, found on their own.** ReCasted (Ratchet & Clank on PS4, #182) is read
  from the `trophies` folder beside it. Odin Sphere Leifthrasir and 13 Sentinels: Aegis Rim join the
  PS4 ports; Super Mario All-Stars, Road Rash 64 Recompiled, F-Zero X (G-Diffuser) and Pikmin 1 and
  2 (Open Nectar) the PC ports; 25 more Xbox 360 ports are known from their executable, such as
  TMNT Turtles in Time Re-Shelled and Marvel Ultimate Alliance 1 and 2. A port set in one of your
  game libraries is now read at every scan and announced live, before it has saved anything, and
  Smart Find suggests it, along with the ones Quiver Launcher (version 4 included) installed.

### Improved

- **AW Next finds a game's executable more often, and picks the wrong one less.** It skips files
  that are not real Windows programs, Crack and backup folders, and any file whose
  `steam_appid.txt` or `ColdClientLoader.ini` names another game. When no file is sure, **Play** and
  the Executable tab list the likely ones before opening the file browser. **Find all** in
  **Settings > Folders**, also the first-run guide's main button, runs Smart Find and then looks for
  the executable of every game without one. Smart Find also reads Ubisoft Connect's install folder.
- **Library tiles have depth.** The tile under the mouse leans toward the pointer, and the window
  takes on the colours of the hovered game's cover, with the keyboard and the controller too.
  **Settings > Appearance > Library tiles** sets each effect from Disabled to Strong, and the lean
  stops when the system asks for less motion. The Play and corner buttons now answer the mouse too.
- **Game Health checks games served by ColdClient.** It reads `ColdClientLoader.ini` and says when
  it starts a missing file or a program outside the game folder, names another game ID, or has no
  loader for the game's 32 or 64 bits, and it checks the `steam_settings` beside it like a GBE
  folder. When the setup is right, **Play through the ColdClient loader** makes the Play button
  start the loader; play time still follows the game.
- **Game Health knows two more release setups.** It says when `NemirtingasEpicEmu.json` still holds
  the sample AppId made of zeros, or when Epic's own EOSSDK file is still in place, so the emulator
  never loads. VOICES38 releases keep the Valve `steam_api64.dll` they need: no fix replaces it any
  more, since the game crashes without it.
- **More Xbox and PC games get their PlayStation platinum.** A name with a subtitle or a platform
  after it, such as Grand Theft Auto V Enhanced (PC) or Sea of Thieves: 2026 Edition, is tried again
  without it, and the list is kept only when four achievements in five tie to its trophies, so
  Hollow Knight: Silksong never gets the first game's platinum.
- **The in-game overlay's opacity and colour.** Opacity is a slider from 20% to 100% instead of five
  steps, and a custom colour is picked inside the overlay (a shade pad, a hue slider, a field for
  the code and your last three colours) instead of the Windows dialog over the game.
- **GOG, Ubisoft, Epic and EA games show which achievements come from a DLC.** Those stores do
  not say it, so AW Next takes the labels from the same game on Steam, once most of the two lists
  match. Cyberpunk 2077 on GOG, for example, now marks its Phantom Liberty achievements.
- **The Millennium plugin and the Playnite extension update themselves.** On Windows, once either
  one is installed, AW Next checks the latest release once a day at most and replaces it when the
  release holds a newer version, after checking the file against GitHub's SHA-256. Restart Steam or
  Playnite to load it. Two switches in **Settings > Notifications** turn it off.
- **Playnite themes can show AW Next's counts.** The Playnite extension publishes the selected
  game's unlocked, locked and total achievements and its percentage under the same names as
  SuccessStory and Playnite Achievements, so a theme such as Harmony or Selene only has to copy its
  bindings with `Plugin=AwNext`; `playnite/README.md` shows how.
- **Update notes in your language.** The window that offers an update shows what's new in the
  language chosen in the app, and falls back to English for a version not translated yet. The
  Documentation, FAQ and Troubleshooting buttons open the guide in your language when the site has
  it.
- **Video clips last up to 60 seconds, and you choose how much comes before the unlock (#170).**
  A new **Before the unlock** slider sets the seconds kept before the achievement pops, from none to
  the whole clip; it starts at half, as before. In a heavy game where the notification arrives a
  few seconds late, keep most of the clip before it and the moment itself stays in.
- **Every repair to a game's files can be undone.** Game Health shows **Undo the last repair** after
  any repair AW Next made to a game, automatic ones included. It puts back each file the repair
  changed, removes the ones it created, and lists any file that changed again since instead of
  overwriting it, up to the last ten repairs per game.

### Fixed

- **A community crack is only applied to the game it was made for.** God of War received the crack
  of God of War Ragnarök because the names looked alike. The automatic fix now needs the same title,
  and refuses any crack whose own files name another game's AppID, before copying anything. The same
  rule stops a game from taking a sequel's AppID (Hollow Knight is no longer Silksong).
- **Clips show the right frame and stop with AW Next.** On Windows, a clip could show a later frame
  in place of the right one when the graphics card was busy. On Linux, gpu-screen-recorder kept
  recording after AW Next quit, and a software clip still waiting for its last seconds was lost.
- **A game whose executable is a `.bat` or `.cmd` script starts again.** The play button only
  showed "Launch failed". Such a game now starts through the Windows shell, as manually added games
  already did, and the file picker accepts `.cmd` too.
- **The controller no longer reads a wheel, and a button held when the window gets focus back does
  nothing.** Only pads with the standard layout drive the app, and when several are plugged in, the
  one you press takes over, so an idle virtual pad listed first no longer blocks the real one.
- **The PlayStation platinum reads right.** Its share of players, next to a game's Steam rates,
  showed Sony's or Exophase's figure, often higher than the rarest trophy; it now sits just under
  the rarest trophy of the base game. A save that completes a game tied to a PlayStation list pops
  once as the platinum, instead of the platinum and then the 100% popup.
- **PlayStation trophies reach more PC games (#160).** With a PSN account connected, a game the
  account did not know (Ace Combat 7, Elden Ring Nightreign) now goes on to the public trophy
  archive and Exophase for its platinum and grades. A list imported from a console that the archive
  does not have yet takes its icons from Exophase when the trophies line up, and a PS4 or PS5 list
  takes the artwork of its own release (God of War from 2018, not 2005).
- **A picture cut short by a dropped connection is fetched again** instead of showing as a broken
  picture until the cache was cleared.
- **Steam translations land on the right achievement.** Names and descriptions in your language are
  matched by the achievement's own id when Steam gives it, so two achievements sharing an icon no
  longer swap or lose their text.
- **The Onyx preset's icon slides in on time at any notification duration**, not only at the
  default 7.5 seconds.
- **Dead Space 2 with MarkerPatch 3.1.0 or later lists its achievements again (#171).** It showed
  as `markerpatch-47780` with 0 achievements, since AW Next only accepted the 51 of the base game.
  The list now follows the mod's own files, the 8 Severed achievements included.
- **The Steam scan no longer stops on a registry value it cannot read.** On some machines one value
  under Steam's registry key made the search for the games Steam installed fail at every scan.
- **Cracks and emulators a Unity game loads from `<Game>_Data\Plugins` are read there.** TENOKE,
  RUNE, CODEX, ALI213 and the other known cracks are found beside that dll, as in a packaged Unreal
  build, and a crack the game really runs is no longer an error because a GBE dll or an old AW Next
  configuration sits elsewhere in the folder. A GBE dll beside the exe that the game never loads is
  now reported, where Game Health used to say "Setup looks valid".
- **The overlay shortcut opens the emulator game you are playing.** With RPCS3, Xenia, shadPS4 or
  another emulator, Ctrl+Shift+K opened the game shown in the main window. It now opens the game
  that unlocked something in the last two hours, after a game AW Next tracks by its process.
- **The Playnite achievements window works in Fullscreen mode** (extension 1.1.1). B, Back, Escape
  or Backspace close it, the D-pad, the sticks, LB and RB and the arrow and Page keys scroll it, and
  its pictures load several at a time, so a slow one no longer leaves the others empty.
- **Notification sounds play with the popup.** The PlayStation 5, PlayStation 5 Platinum and
  PlayStation sounds started with up to a second of silence; that silence is gone, along with a
  shorter one in Epic Games and GOG Galaxy.
- **The rarity badge shows on every unlock with a known rate.** Turned on in a preset, it only
  appeared for rare achievements. Xbox PC and RetroAchievements unlocks now send their rate too.
- **Games started from a Steam shortcut keep their play time and their achievements.** A game
  started from a non-Steam shortcut (added for Steam Input) saves its unlocks under the shortcut's
  own id: AW Next now reads that folder as part of the game, and no longer writes a
  `steam_appid.txt` for it, which made Steam stop counting the play time. Game Health offers to
  remove the files an earlier version wrote.
- **Uninstall never offers a personal folder.** A RetroAchievements ROM saved in Downloads made
  **Uninstall** offer the whole Downloads folder on a non-English Windows. Every folder directly in
  your user folder is now refused, and a ROM game offers **Move the ROM to the Recycle Bin**, which
  moves that one file only.
- **The Steam account card reads as one panel.** **Steam libraries** is a plain subheading again,
  and **Add the games you own** and the Steam Family row stay in place, greyed with the reason,
  while the Steam source lists installed games only.
- **Games shipped with the emulator's offline mode on record their achievements.** Phantom Blade
  Zero under ARTIFACT's release ships with `offline=1`, so the game drops every unlock. Game Health
  now says so for any game that has recorded nothing with that setting: **Rewrite the achievement
  data**, or **Turn off offline mode** for a ColdClient game, turns it off, and **Put offline mode
  back** undoes it. AW Next also finds the engine folder of an Unreal game started from a launcher
  folder of its own, such as `platform\steam`.
- **The automatic repair respects Manage DLC ownership.** With the setting off, repairing what Game
  Health found no longer rewrites `configs.app.ini`.

### Performance

- **PlayStation and Xbox imports.** Four games are imported at once, and an Xbox import skips the
  games whose achievements did not change since the last one.
- **Notification preset gallery.** The bundled presets ship with their pictures, shown at once on
  the first opening; the rest are drawn three at a time, and an app update no longer redraws them.
- **Library scan.** The executables of Steam library games are remembered between starts instead
  of being searched again each time, and the search for PS4 ports reads far less of each folder.

### Website & Docs

- **The guides in nine languages.** French, German, Spanish, Italian, Brazilian Portuguese,
  Polish, Russian, Japanese and Simplified Chinese each have the public guides in their own folder
  of the site, with their own search, a language list in the header and the right language
  declared to search engines. The home page and the galleries link to the copy in the chosen
  language. The contributor guides and this changelog stay in English.

## 3.12.5 - 2026-11-03

### Added

- **Steam plugins can show AW Next's achievements (#156).** A plugin inside Steam can ask AW Next,
  on its local feed, for the achievements of one non-Steam shortcut, found from its exe, launch
  options, Steam AppID or title, and draw them on the game's page. Icons stored on this PC are served
  at the same address. **Notifications** in the guide describes the request.
- **A Millennium plugin for the Steam library (#156).** With it, a non-Steam shortcut AW Next
  recognises gets Steam's own Achievements section, play bar counter, full list and Big Picture tab,
  updated as unlocks come in. It stays out of the way of NativeGameLink and Game Data Linker on the
  shortcuts they linked. It comes as `aw-next-millennium.zip` on the release page.
- **A Playnite extension.** Any game in your Playnite library can show the achievements AW Next tracks
  for it: right-click it and open **AW Next achievements**, or use a theme that places AW Next's
  panels in the game's details. The list refreshes as unlocks come in. It comes as a `.pext` on the
  release page, and `playnite/README.md` covers the install and the theme panels.
- **Steps under an achievement.** A long achievement can be split into steps you write yourself
  (the rare weapons of Knight's Honor, say) and tick off one by one: hover it and open **Steps**, or
  right-click it and pick **Add steps**. Ticked steps fill its bar but never unlock it, and the
  in-game overlay shows and ticks them too. **Steps** in the game's header exports the list to a
  file, or imports one someone shared.
- **Recompiled PC ports.** Dusklight (Twilight Princess), Ghostship (Super Mario 64), DKR-R (Diddy
  Kong Racing), Super Mario Bros. Remastered and SMS Launcher (Super Mario Sunshine and the Super
  Mario Eclipse mod) now show their achievements and announce new ones, on Windows and Linux. AW
  Next finds them from their saves or from the games Quiver Launcher installed, and ships their
  lists, since these ports keep them inside the game. Achievement pictures come from the port where
  it has them. **Sources** in the guide says where each one writes.
- **PS3Recomp ports.** PlayStation 3 games recompiled for PC with PS3Recomp show their trophies and
  announce new ones. AW Next finds a port in a folder you added from its `launch.txt`, its
  `ps3recomp.toml` or, for a port built from its repository, its `CMakeLists.txt`. It reads the
  list from the game's own `TROPHY.TRP` and the unlocks from the port's save, and takes the rarity
  from PlayStation's own figures. **Settings > Sources > PS3 Recomp** turns it off.
- **Trophies from a PS3 or PS4 over FTP (#160).** For a jailbroken console, when signing in to PSN
  is not an option: **Import from a PS3 or PS4** under the PlayStation account in **Settings >
  Sources** reads the console's trophy files over FTP on your home network and adds them like the
  PSN library does. Nothing is written to the console. **Find accounts** lists the console's users
  so you import your own, and the texts, icons and game names come in your language from the public
  trophy archive when it has the list, with rarity from Exophase. Right-click a game and pick
  **Update from the console** to read that one again.
- **Several achievements at once.** Ctrl+click or Shift+click achievements in a game, then
  right-click one of them to mark them all unlocked, clear their manual unlocks or re-lock them,
  with one confirmation and one backup.

### Improved

- **Ignore a Game Health warning (#160).** A row that flags a game that works can be ignored with
  the eye beside it, for that game and that exact finding: if the row later finds something else,
  it shows again. The same eye brings it back.
- **Covers for ports and mods named after their game.** A title ending in brackets, such as
  "Diddy Kong Racing (DKR-R)", is also looked up on SteamGridDB without them, so it gets the game's
  cover, background, logo and icon.
- **An achievement with no picture shows the game's icon** instead of a blank square.
- **Locked achievements are greyed out** for every source that has a single picture per
  achievement (Xbox 360 and PS4 recompilations, Xenia, PC ports, EA, Epic and others), as Steam's
  locked pictures are.
- **Edit playtime follows the Playtime display.** With **Library tiles > Playtime** on Hours only,
  the dialog has hours and minutes and no days; on Down to the second, it adds a seconds field.
  Confirming without a change keeps the seconds the fields do not show.
- **Screenshot and clip names use your local time (#155).** The date in a souvenir's file name was
  in UTC; it now matches the PC's clock.

### Fixed

- **Counter achievements unlock under GBE Fork (#161).** For a game whose stats AW Next could not
  list, the emulator refused every stat the game wrote, so achievements such as "parry 100 times"
  never moved. The emulator fix now lets it keep them, and Game Health offers the fix to games set up
  before.
- **A scan no longer swaps a cracked Ubisoft game's own loader (#166).** With automatic repairs on,
  a game such as Assassin's Creed Valhalla from an EMPRESS release had its Uplay loader replaced by
  AW Next's during a scan, and the game then looped on "Ubisoft services are unavailable". A scan now
  leaves a release's own loader alone; Game Health still offers the fix, with its backup. A game AW
  Next already repaired still gets its setup back after a repack update.
- **The emulator fix lands where a game behind a launcher loads it.** A game shipped as a launcher
  folder beside its own (Metal Gear Solid 4) was set up in the launcher's folder: the launcher's
  dlls were replaced and never the game's. Once you pick the game's executable, Game Health and the
  right-click fixes work on the folder it sits in.
- **Rarity and descriptions from Exophase come from the right game.** A page found from the game's
  name could belong to another game with the same words in its title, and its rates landed on
  whichever achievements shared a title. A page is now used only when most of its achievements
  match the game's list.
- **An unlock from an emulator or a port shows in the library at once.** PS3 and PS4 ports, shadPS4,
  RPCS3, Xenia, GOG, Ubisoft and the other live sources announced an unlock while the game's tile
  and page kept the old count until the next scan. They now move with the notification.
- **Right-clicking a PlayStation platinum opens its menu.** A trophy numbered 0, the platinum of
  every PlayStation list, opened nothing, and an achievement whose name starts with zeros kept its
  manual unlock under another name.
- **Resetting or re-locking a PS3Recomp port works.** The reset said it was done without touching
  the port's unlock file, and a re-lock said no save held the trophy. Both now edit the file the
  port reads when the game starts, with a backup.
- **A PlayStation import says when the PlayStation source is off.** The games it added never showed
  in the library, and nothing said why.
- **The playtime notification uses the icon you picked (#159).** So do PlayStation, shadPS4 port and
  RetroAchievements notifications, which also drew their own artwork.
- **EA games cracked with anadius' emulator are shown as EA (#160)**, not as Steam games.
- **Fewer false alarms in Game Health (#160).** A Ubisoft game whose unlocks AW Next already reads
  from the emulator's own folder is no longer told to move them, and a game whose unlocks a mod
  writes, with no emulator in its folder (Red Dead Redemption), is no longer reported as an
  unfinished Goldberg setup.
- **Games tied in a sort line up by name (#158).** Sorted by progress, unlock date or last play,
  games with the same value came in an arbitrary order, so a series finished at 100% was scattered
  across the list. They now follow each other from A to Z.
- **One game without its list no longer rescans the whole library (#157).** A game whose
  achievement list did not arrive made AW Next rebuild the library every time it opened. Now only
  that game loads again, in the background.
- **Recompiled Xbox 360 games load reliably (#157).** A game added by its user folder, such as
  `Gears1\user`, now finds its executable next to it, a slow executable no longer holds the list
  back, and a network that cuts dbox.tools off is given up on quickly instead of on every request.
- **Steam games notify on a PC whose clock is off (#155).** Steam stamps an unlock with its own
  time and AW Next aged it with the PC's, so a clock a minute fast made every unlock look too old to
  show. AW Next now reads Steam's time when it starts and every hour, and ages those unlocks on it.
- **Java games started from Steam are tracked (#154).** Steam starts Slay the Spire through the Java
  bundled in its folder rather than its own launcher, and AW Next ignored every Java process. A Java
  process inside a known game's folder now counts as that game.
- **No fix replaces Steam's dll where the emulator already runs beside it (#153).** Some releases
  keep Steam's own dll, which Denuvo checks, and run the emulator from another file next to it.
  Game Health replaced that dll, after which Phantom Blade Zero stopped starting. It now leaves it
  alone and offers to add the missing achievement list instead. Its emulator fix, now called
  **Install the emulator file**, takes a restore point first and can be undone from the panel.
- **The emulator next to a Unity or Unreal game's exe is read where it runs (#167).** Denuvo
  releases such as Two Point Museum or Sonic Racing CrossWorlds run the emulator from the exe's
  folder and leave Steam's dll untouched in the engine's own folder. Game Health said that setup
  was never read and offered to move it next to Steam's dll, which stops these games from starting.
  It now reads the setup where it is and leaves both folders alone.
- **SpartanPort's God of War III is found again and follows its launcher.** After updating to
  SpartanPort 2.7 or 2.8 the game was no longer found, and a trophy reset in the port's launcher
  kept showing the old unlocks. Both now follow the port, and Reset achievements in AW Next clears
  a PS4 port's unlocks too, with a backup, leaving the game's saves alone.

## 3.12.4 - 2026-10-29

### Added

- **Much more in the preset editor.** Icons join texts, pictures and shapes; a picture can be an
  animated GIF of up to 5 MB, shapes get rounded corners, dashed outlines, glows and a see-through
  mode that lets the desktop show through, and texts can sit in a box of their own. An element can
  show only on some unlocks or look different on gold, silver or bronze ones. Several elements can
  be picked to move, line up, copy or delete together, and a short tour shows the editor around.
- **A timeline in the preset editor.** A bar along the bottom shows when each element comes in and
  for how long: drag it to move or stretch the entrance, press Play to watch the card. Entrances can
  shake, flash, type their text out or count up, and an element can keep moving afterwards (pulse,
  float, swing, spin or shine).
- **Imported SAN themes can be changed in the designer**, tier by tier: card, background, colours,
  texts, glow, border, icon, trophy picture, and added texts, pictures or shapes. "Back to the
  imported theme" puts the original look back.
- **Pick a preset by its look.** Every preset menu opens a gallery that shows each preset as a
  picture of its card.
- **Hide a game without removing it.** Right-click a game and pick Hide from view: it leaves All
  games, every collection and the stats, but stays tracked and still notifies. A Hidden view in the
  Collections menu brings it back. The other choices now read Remove from AW Next and Clear this
  game's data, and the Settings card for removed games is called Removed games.
- **Leave a Steam library out.** Settings > Sources lists every Steam library folder on this PC:
  switch one off and its games leave every collection, so a drive kept as storage no longer fills
  the list.
- **Updates can install themselves.** Turn on Settings > General > Install updates automatically,
  or tick the box in the update window: new versions install without asking once no game is
  running, and a notification says so after the restart.
- **GOG Galaxy can list installed games only.** Its source offers None, Installed or Played, like
  Steam, Epic and Xbox. Played, the previous behaviour, still lists uninstalled games.
- **A diagnostics report in the log export.** Settings > Advanced > Export logs (.zip) adds a
  `diagnostics.txt`: how AW Next is installed, the clock, which online services answer, the
  notification settings and a Game Health summary, with account ids, emails and the user name
  masked.

### Improved

- **The PlayStation platinum, with or without a PSN account.** When a Steam game has its own
  achievement for earning all the others (Elden Ring, Hades II), that unlock is the platinum popup,
  instead of a normal popup followed by a second one at 100%. For games also released on
  PlayStation, the 100% popup uses the real platinum's name, icon and rarity even with no account
  connected, from public trophy lists and Exophase.
- **Any preset can be customized.** "Customize a preset" takes gallery presets as well as bundled
  ones, and the decorations of bundled presets can be hidden, moved and recoloured as layers. The
  six presets that cannot be customized say why.
- **Clearer settings.** Settings > Sources groups emulators and game fixes in one card and the
  official platforms, now with EA Desktop and PlayStation Network, in another. Many labels are
  reworded, and the search ignores accents and plurals and opens the right tab.
- **Game Health spots a crack whose steam_api.dll was replaced** by a mod or an online patch, and
  says to put the original back instead of blaming the crack.
- **Screenshots and clips are named after the achievement first**, then the date
  (`Ultimate Life Form - 2026-10-25 03-07-45.png`), so a folder sorted by name groups them.
- **Playtime down to the second**, as a third choice in Settings > Appearance > Library tiles.
- **Smaller touches.** Cut text in the title bar and the in-game overlay scrolls on hover, and an
  achievement's name and description can be selected and copied.

### Fixed

- **Websites can no longer read your unlocks from the local broadcast.** Any page open in a browser
  could connect to `localhost:8082`, receive every unlock and send test commands. The broadcast and
  the OBS page now answer only this PC's own pages, the app, the Decky plugin and non-browser
  programs.
- **Two achievements unlocked together are both announced.** The second one was skipped, with no
  popup and no screenshot.
- **Settings and saved data survive a locked or damaged file.** A settings file held by an
  antivirus no longer resets every setting, a damaged list is kept aside instead of being wiped, and
  a crash while saving a sign-in no longer signs you out.
- **AV1 video clips save on Windows 10** and early Windows 11, where they were recorded but never
  written. A clip also keeps its footage when the capture restarts during it.
- **Play time survives a crash or a quit.** It is saved every minute while a game runs.
- **Missing and extra games.** Installed Ubisoft Connect games show up before their first
  achievement, Steam set to Installed no longer lists games that are gone from the disk, and God of
  War III is found again after SpartanPort's rename.
- **The Ubisoft achievement fix works on EMPRESS and DenuvOwO releases** (AC Odyssey froze at
  launch).
- **Games added by hand with a Steam AppID** show how many players unlocked each achievement.
- **The platinum has its halo before it is earned**, as gold trophies already did, in the
  achievement list.
- **Preset designer fixes.** Saving a design never writes over an imported or SAN theme, a SAN
  theme shows the trophy of the right tier, customized bundled presets show the names and replay
  their GIFs in the real popup, six included presets preview with their icon, and Escape closes an
  imported theme's preview instead of Settings.

### Performance

- **The window stays smooth while the library is scanned.** The scan runs in a process of its own
  instead of freezing the window for seconds (up to 20 on a cold start).
- **Scans are about a third faster**: on a cold start the first game shows up in about 3 seconds
  instead of 5.

### Website & Docs

- **Community preset cards show every kind of popup**: arrows on a card's picture step through the
  ordinary, bronze, silver, gold, 100% and progress popups.

## 3.12.3 - 2026-10-25

### Added

- **Re-lock a single achievement.** Right-click an unlocked achievement and choose **Re-lock this
  achievement**: the emulator's save is edited so the game can unlock it again, and AW Next announces
  it as new. The files are listed and backed up before anything changes. It works with most emulator
  saves (Goldberg and GSE, CODEX, RUNE, OnlineFix, TENOKE, RPCS3, ShadPS4, Xenia and more);
  SmartSteamEmu and SKIDROW saves, official platforms and PS4 ports keep only the full reset. Close
  the game first: an emulator writes its unlocks back when it exits.
- **A full-screen editor for your presets.** In the preset designer, "Editor" opens every setting
  around a large preview: move or resize the card's parts, add text, pictures and shapes, resize the
  card and zoom in. Click a line of the card to give it its own colour, font and size, and stack the
  parts and your additions in any order. On a customised bundled preset, the Epic, PlayStation, Xbox
  and Steam logos can be moved or removed, and the accent bar works there too.
- **More choice in the designer.** The preview compares bronze, silver and gold unlocks side by side,
  and the new Base template is one flat colour in the app's own theme.

### Improved

- **Stats that move.** Switching the stats panel to installed games counts each figure over to its
  new value and slides the bars.
- **An empty library can find your games.** When no game shows up, "Detect my games" looks for save
  folders and game libraries on this PC, adds the new ones and reloads the list.
- **Interface touches.** The tray trophy keeps the logo's three stars and reads at small sizes, the
  overlay's search and settings buttons are bigger, "Steam" and "Steam Original" are now one sound,
  and the PlayStation preset's logo sits centred in its ring.
- **Fewer, better community presets.** Hexagon and Indiana are gone; popups that used them switch to
  AW Next on their own.
- **Epic emulator games get their real name.** Titles known by a code name ("Kinglet" is
  Civilization VI) are named, and the name is remembered.
- **The hidden browser closes when idle**, a minute after its last SteamDB or SteamHunters lookup.

### Fixed

- **The Ubisoft achievement fix no longer stops Denuvo repacks from starting.** Repacks that keep
  their Uplay settings in a file the emulator never reads lost them, and the game hung at launch
  (Assassin's Creed Odyssey). Those settings are now carried over, and Game Health's "Undo the
  emulator switch" also restores a Ubisoft repair.
- **No more "Epic Games Store" windows in Alt+Tab.** Looking up an Epic game's name opened hidden
  store pages that showed up as empty windows; it is now a plain web request.
- **Adding Documents\Steam as a folder no longer misconfigures CODEX games.** It is read as a save
  folder only, and a save with nothing unlocked never replaces another one.
- **Switching an older game to the supported emulator no longer breaks it.** Games from before
  mid-2016 need their list of Steam interfaces; AW Next finds it in CODEX's files, or refuses the
  switch with an explanation (Dark Souls III over CODEX).
- **Game Health reads more setups right.** Games run by the Steam client (bought or added through
  SteamTools) show as served by Steam, games an online fix runs as Spacewar say that Steam rejects
  their achievements, and the launch row reads "Detected when the game starts".
- **Reset achievements resets everything.** RAZOR1911, CreamAPI, XLLN, Final Fantasy VII, RUNE's
  Ubisoft saves, MadnessPatch and MarkerPatch, GreenLuma and LumaPlay, and Goldberg and GSE progress
  counters survived a reset; they are now backed up and reset too.
- **Imported SAN themes look as they did in SAN**: the same text size, scale and 25px from the screen
  edges, SAN's own 100% popup and lines, and SAN's built-in pictures taken from its folder when SAN
  is installed. An antivirus holding a file no longer fails the import with "EPERM".
- **Screenshots on a slow or busy PC** get 10 seconds instead of 5 before being dropped.

### Compatibility

- **Hyprland and COSMIC on Linux.** The popup no longer takes the keyboard from a native Wayland
  game, AW Next no longer restarts toward an XWayland that is gone, and closing the window without a
  tray hides it where Hyprland ignores minimizing.
- **The screenshot question on Wayland.** On GNOME 47 and later, Plasma 6, COSMIC and Hyprland, AW
  Next waits for the one-time screenshot permission instead of asking at every unlock, and respects
  a refusal.

## 3.12.2 - 2026-10-22

### Added

- **PlayStation trophies.** Connect your PlayStation account in Settings > Sources (you sign in on
  Sony's page; AW keeps only an encrypted token). Your PlayStation games and trophies are imported
  and refreshed every three days, with Sony's own rate on each trophy; a game you do not own can be
  added from Sony's catalog. A game from Steam, Ubisoft, GOG or any other source that also came out
  on PlayStation shows the real platinum of its list, with its name and icon, and in trophy mode its
  real grades and DLC groups. Trophies read as "Platinum · 7.1%", and an earned platinum wears a
  platinum frame.
- **The 100% popup for every source.** Xenia, recompiled ports, GOG Galaxy, Ubisoft Connect, Xbox PC
  and the other sources AW follows live now pop the platinum at 100%, as save-file games always did.
- **New sources.** PC ports of PS4 games (Bloodborne, the Uncharted collection, God of War III
  Remastered and other ports of the same runner) read their trophies from the game dump they point
  to. The "Updated" Link's Awakening DX HD build shows its 110 achievements, in your language.
- **Your games, your way.** Rename a game or edit its playtime from its right-click menu, and Steam
  games can take their title in your achievement language (Settings > General). A name you set
  survives rescans and restores; covers and matching keep the original.
- **SAN themes as they looked in SAN.** Imported themes keep SAN's eleven card layouts, pictures,
  fonts and sounds, and Settings > Notification presets imports every theme saved on this PC in one
  go. They export as `.awpreset`.
- **More notification settings.** A sound per emulator next to its preset, popup opacity from 30%,
  adjustable rarity thresholds, and a padlock on hidden achievements for designed presets.
- **Unlocked frame rate for video clips**: the clip follows the refresh rate of the game's monitor,
  240 Hz included.
- **A Discord server** for questions, ideas, presets and release news, linked from Help, the README,
  the website and the FAQ.
- **Undo the emulator switch.** Where "Switch to the supported emulator" ran, Game Health offers a
  link that puts the crack's own files back.
- **BilalReloaded's Uncharted: The Nathan Drake Collection port**, and any other port on the same
  runtime. Each game gets its own entry, named and illustrated from your copy of the game, and every
  trophy is notified as it is earned.
- **More PS4 ports.** Dragon's Crown Pro, inFAMOUS Second Son, inFAMOUS First Light, The Last
  Guardian, Gravity Rush 2, Killzone Shadow Fall, Driveclub, Shadow of the Colossus, Fist of the North
  Star: Lost Paradise, PROTOTYPE and PROTOTYPE 2 (one entry each), UFC 1 to 4 through PORTHEON and the
  standalone UFC 3, God of War III SpartanPort, WipEout Omega Collection, Unicorn Overlord and The
  Order: 1886. Native ports without `run.py`, ports shipped as a single launcher executable, data
  kept in `%LOCALAPPDATA%` or a folder beside the game, and every unlock file these ports write
  (progress snapshots, trophy bitmasks, rotated and dated session logs) are read, with all profiles
  merged. Unlocks a port only prints to a log are kept once the log is rewritten.
- **More Xbox 360 ports.** Lost Odyssey, Perfect Dark Zero, Sonic the Hedgehog (Marathon
  Recompiled), Ridge Racer 6, King Kong, WET, WWE SmackDown vs. Raw 2011, Super Street Fighter II
  Turbo HD Remix, Geometry Wars: Retro Evolved 2, Hard Corps: Uprising, Army of Two, Gears of War 2,
  NBA Jam: On Fire Edition (mods included), Crackdown, Kameo, Ace Combat 6, Call of Duty 3, Superman
  Returns, Peggle, Vigilante 8 Arcade, Dragon Ball Z: Burst Limit, Forza Motorsport 4, Forza Horizon,
  2014 FIFA World Cup Brazil, WWE All Stars, GoldenEye 007, Aegis Wing, Fuse, SEGA Superstars Tennis,
  Outpost Kaloki X, both South Park games, 3 on 3 NHL Arcade, Tenchu Z, NCAA Football 14 (mods
  included), Naruto: The Broken Bond, The Bigs 2, Skate 2, Dragon Ball Z Budokai HD, WWE SmackDown vs.
  Raw 2007 to 2009, NHL 14, Forza Motorsport 3, Burnout Revenge, Banjo-Tooie, Plants vs. Zombies,
  Pinyon Shift, both The Darkness ports and Guitar Hero II on Linux. Ports that keep one list per
  profile are merged into one game, and the Linux builds of Unleashed, Marathon and Lost Odyssey are
  read too, Flatpak included.
- **DLC achievements for Games for Windows LIVE titles** running XLiveLessNess, read from each
  content pack.

### Improved

- **A refreshed interface.** One look across the app in Open Sans, reworked Light, OLED Black,
  Graphite and community themes, a simpler custom theme editor, a livelier stats panel, light motion
  that respects reduced motion, and the game's own art behind its page.
- **Update notices you cannot miss.** The notice stays until closed and comes back after a game,
  never during one, the tray icon wears a blue dot, and the update window lists every release you
  skipped.
- **Steam achievement sets.** Achievements carry Steam's own set (a DLC, a season, a TF2 class), and
  an archived achievement no longer blocks 100% unless earned.
- **A PlayStation game has its platinum once the platinum trophy is earned**, DLC trophies left or
  not, as on the console.
- **Recompiled Xbox 360 games show up before their first achievement**: more than sixty known ports, Sonic
  Unleashed's own save and every re:Blue profile. KytyPS5 counts the user you play as and lists a
  game before its first trophy.
- **Video clips that keep going.** Windows' software encoder takes over without a hardware one, the
  frame rate steps down when an encoder refuses it, and a silent recorder is restarted.
- **Screenshot souvenirs hold the whole popup**: the shot waits until the popup has finished
  appearing.
- **A new first-start guide and Help rewritten**, with RetroAchievements and PlayStation among the
  accounts and seventeen help topics on today's app.
- **Tidier Settings and game settings**, clearer drop-down lists, auto search that finds more in one
  pass, the overlay sorted by name, and the current PlayStation logo. The cover and icon galleries
  keep their title and buttons in view while the pictures scroll.
- **One card per PlayStation game.** With "Merge Duplicates" on, a game's trophy lists on two
  consoles (GTA V on PS4 and PS5) share one card; with it off, each card names its console. A PS4
  list no longer takes the name of the PS5 edition.
- **A redesigned Game Health panel** with clearer tabs, a smooth resize between them, and a panel
  that scrolls in a small window. Console emulator games are no longer asked for a Windows
  executable or game files, and Xbox 360 games from XLLN show their real cover.
- **One platinum row.** A game's PlayStation platinum reads like any platinum trophy, with Sony's
  share of players when it is known ("Platinum · 4.4% of all players").
- **Settings scroll more cleanly.** The blur under the pinned headers follows the panel's rounded
  corner without overflowing, and a pinned header keeps its rounded top.
- **Steam and Xbox PC in Official launchers.** Show Steam games and the Xbox PC row now sit with
  Ubisoft Connect, GOG Galaxy and Epic Games in Settings > Sources.

### Fixed

- **XLiveLessNess games with a damaged optional section** in their achievement data are listed again
  instead of showing nothing.
- **PS4 ports in your language.** A port's own `trophies.tsv` written in another language than
  English is read as that language.
- **Screenshots of a game on a second monitor.** The unlock screenshot now shoots the monitor the
  game is on, like the video clips, instead of always the primary one.
- **Clipped letters.** Text cut short with "…" no longer shaves the bottom of g, j, p and y or the
  accents above capitals, in every language. Long values in Game Health scroll on hover.
- **Language changes reach everything.** Picking a language in the first-start guide now switches
  its account buttons and statuses too, and the Executable tab follows a language change.
- **Notifications.** Two quick unlocks both pop, a popup that cannot draw no longer holds the next
  ones, popups show on the game's screen and touch the edge they are anchored to, and on Automatic
  an unlock in a fullscreen game shows over it without taking its focus. Toast sounds no longer start
  PowerShell, which some antivirus programs block.
- **Trophy mode grades every achievement.** It only saw rates up to 15%, so nothing was silver.
- **Rarity and progress data.** Exophase matches PlayStation games again, a PS4 game no longer takes
  the PS5 list, Steam schemas come from Steam's new community page when the main endpoint is down,
  and progress of games never played here comes from Steam's achievements service.
- **Game detection.** Online-Fix games are read from Steam, a release that keeps the Steam hub above
  the build that runs is one game, Steam's overlay no longer counts as a game, exe names are read
  again, and ColdClient in its own folder is recognised.
- **Saves redirected by a GBE or Goldberg config** are watched where they land, and the automatic fix
  makes a restore point only when it is about to write.
- **OK in Settings no longer deletes save folders.** It saved only the folders on screen, and the
  panel hid a game folder AW did not recognise or a drive that was not plugged in.
- **Half-written clips** keep the part that plays, and the recorder is no longer stopped mid-write.
- **Covers, icons and screens.** GOG shows its store artwork, broken icons stuck in the cache are
  downloaded again, and recompiled Xbox 360 screens are darkened like the others.
- **The Batman, Hexagon and Pantheon popups carry their own fonts**, so their title no longer jumps
  when a font arrives late and they keep their look offline.
- **Smaller fixes.** Screenshots on Windows 10, the profile band on a narrow window, an imported SAN
  theme in the preset designer, emulator saves in the first-start guide, advanced steam_settings of
  the wrong game, and Open Sans clipping a "q".

### Security

- `ip-address` was updated to 10.7.4: the Steam client's proxy dependency could be stalled by a
  single long IPv6 address.

### Compatibility

- **Game Health names the games no offline emulator can record.** Halo: Campaign Evolved and The
  Crew Motorfest have their achievements awarded by the publisher's servers, so a crack records
  nothing; their panel says so from the first launch. online-fix's Ubisoft builds are recognised, and
  an achievement fix there warns that online play may stop.

### Performance

- **Large libraries no longer stall.** The playtime monitor reads Steam's catalogue once instead of
  once per game, which could block the Watchdog for minutes and show it as not responding; Epic
  games without achievements no longer force a full rescan at every launch; Steam account requests
  stop as soon as Steam refuses them.

### Website & Docs

- **A new 52-second tour** on the website, and an animated banner at the top of the README.

## 3.12.1 - 2026-10-16

### Improved

- **An update no longer opens a window on its own.** The hourly check announces a new version with
  a Windows notification (a desktop notification on Linux) and the title-bar chip; clicking either
  opens the update window. Nothing takes the focus from a game or another app any more.
  **Settings → Check for updates** still opens the window at once.
- **Exported logs are safe to attach to a public issue (#127).** **Export logs (.zip)** masks your
  Windows user name in every path and any key, token or password before writing the archive, in
  rotated logs too. The logs on your disk are left as they are, and the message after the export
  reminds you to read the files before posting them.
- **A Windows notification hidden by a full-screen game is now reported (#126).** When Windows
  keeps a notification in Notification Center because the game is full screen or Do Not Disturb is
  on, the game's Game Health panel says so and points to Priority notifications or the overlay,
  instead of reporting it as delivered.
- **Windows notifications appear at once and start no other program.** Each one used to run a
  PowerShell script, which took seconds before the toast appeared and is the kind of behaviour
  antivirus engines flag (#126, #128). The app now posts them itself. A custom app id set in
  `options.ini` (`[notification_advanced] appID`) still uses the old way.

### Fixed

- **Updating from 3.12.0 failed with "AW Next cannot be closed".** The installer sat in the
  installation folder while the previous version tried to move that folder away, so the update
  stopped on a retry box and AW Next stayed on the old version, closed. Setup now leaves the folder
  first, and an installed 3.12.0 updates normally.
- **Bitdefender blocked updates and quarantined the app (#128).** The update's signature check ran
  a PowerShell script, which Bitdefender's Advanced Threat Defense treats as suspicious behaviour:
  it stopped the update with "no answer from PowerShell", then quarantined AW Next, its shortcuts
  and the downloaded installer. The check now runs inside the app and starts no other program. It
  still verifies both signature layers and the pinned certificate, and is faster too.
- **The notification test reported "Unexpected response" while the test still arrived (#126).**
  With the Websocket broadcast on, the test's own sample reached the Settings window before the
  answer it was waiting for. Both test buttons, in Settings and in a game's panel, now wait for
  the answer.
- **Fetch progress counters asked for the Steam account again (#125).** The sign-in saved by
  generate_emu_config stayed with the version of the tool that made it, so a newer version, or the
  one matched to a game's emulator, asked again. It is now reused by every version.
- **A save folder under the temp directory was written into every game.** The save folder chosen
  in Settings is stamped into each Goldberg/GBE game's `configs.user.ini` on every scan, so one
  under the Windows temp folder sent real saves somewhere that gets wiped. It is now refused, like
  a relative path.

### Performance

- **Library scans are fast again on Windows.** 3.12.0 shipped without the compiled registry
  reader, so every registry read started `reg.exe` and a full library scan took 40 to 60 seconds.
  The reader is back, and the build now refuses to package without it.

### Website & Docs

- **A 36-second tour of the app.** The README opens on an animated banner of the main features,
  and the website's hero has a **Watch the tour** thumbnail that plays it with sound, in every
  language of the site. The README also counts the ten bundled presets correctly.

## 3.12.0 - 2026-10-15

### Added

- **AW Next on Linux (beta).** A native Linux build watches the games you run through Wine, Proton,
  Lutris, Heroic or Bottles, plus native games, from their save folders and processes. Every
  achievement source is read inside the game's prefix, its registry included, and repairs such
  as the Uplay R2 save redirect are written there. Unlocks appear in the in-game overlay or as
  desktop notifications, with their sound, playtime is tracked, and the app can start with your
  desktop session. On Linux the interface speaks of desktop notifications, the Trash and Linux
  folders instead of their Windows counterparts, the Folders tab lists the folders it checks as
  they appear inside a prefix, and settings that only act on Windows (grouping in Action Center,
  HDR screenshots, sending Escape to the game, the clip sound source) are not shown. Steam from
  Flathub or as a Snap is followed too, gamepads drive the in-game overlay, and the overlay
  shortcut command keeps working across AppImage updates.
- **Steam Deck (beta, not yet checked on a real Deck).** With Launch at startup on, AW Next also
  runs in Game Mode and draws each unlock over the game. The Decky plugin in `decky/` sends unlocks
  to Steam's own notifications instead, which Game Mode always shows.
- **Souvenirs on Linux.** Screenshots and clips of each unlock work on Linux too, on X11 and on
  Wayland, where the desktop asks once to share the screen. Clips are recorded by
  gpu-screen-recorder with the graphics card when it is installed, or, if you choose it in
  Settings, by AW Next's own software recorder, which saves WebM files and shows what it cost.
- **A Steam Original preset.** A copy of the popup the current Steam client draws: its slate
  gradient and faint Steam mark, the square icon, and for progress the "19/50" count over a thin
  blue bar. A rare unlock only gets the gold rim Steam puts around the icon. The earlier Steam
  preset is now called Steam Modern, and a saved choice of Steam follows it.
- **RetroAchievements games found on disk.** A game whose ROM RetroArch knows, from its history or
  a scanned playlist, now counts as installed and opens on the ROM's folder.
- **A new installer and uninstaller.** One window in AW Next's own look replaces the Windows
  wizard: Install, or Options for the folder, an all-users install and the desktop shortcut. It
  speaks the language you picked in AW Next (your Windows language on a first install), says when
  AW Next is running, shows the real progress of the files and ends on a first achievement. A
  question such as "a file is in use, retry?" now opens in front of it instead of behind. The
  uninstaller asks once whether to delete your data, shows how much that frees and warns that it
  cannot be undone.
- **A real update window.** A new version now comes with its release notes and download size, and
  the same window follows the download (with Cancel) or keeps it going in the background; the
  title-bar chip and Settings > Check for updates bring it back. The installer then shows a small
  card until AW Next restarts, and an update held back by a running game can be installed from the
  window anyway. A failed update says in plain words what happened instead of the updater's
  technical message.

### Improved

- **Finished games stay in the library.** "Show installed games only" is now off until you turn it
  on, so a game you uninstalled is still listed from the emulator's saves (GSE Saves, RUNE, CODEX
  and the like) with its achievements. Adding the game folders was never needed for that.
- **Keyboard and screen reader access.** The Settings action buttons, Save and Cancel included, the
  game configuration's Save and Cancel, the shortcut editor, the cover and icon pickers and the
  profile picture can be reached with Tab and pressed with Enter or Space. Dialogs take the focus
  and give it back when they close, the notification designer's toggles announce their state, and
  the window tells assistive technology which language it is in.
- **In-game overlay settings from the keyboard.** The zoom and opacity menus show a focus ring, the
  switches can be toggled with Tab and Space, and animations follow the system's reduced-motion
  setting.
- The trophy grade colours on a game page match the profile's and stay readable in the light theme.

### Fixed

- A **RUNE or CODEX** release that has not saved anything yet now points at the folder it will
  write to (the one named at the top of its steam_emu.ini, or Public Documents\Steam\RUNE), so its
  first unlocks reach the library without adding that folder by hand.
- The emulator fix no longer leaves an empty `Goldberg SteamEmu Saves\<appid>` folder behind, and
  with a save folder chosen on the Emulator identity card it prepares that one instead of GSE Saves.
- TENOKE, Catherine and UniverseLAN games now show their source in the library, and a
  UniverseLAN game is listed from its save under Local AppData without adding its game folder.
- The update chip in the title bar shows its icon again.
- The per-game **Achievement language** menu no longer shows a second language as selected.
- **Game health** no longer reports an official Steam game as missing its emulator, nor an
  uninstalled official game as needing attention.
- Recent Steam games get their achievement page background again.
- An imported Xbox game is no longer folded into a different Steam game whose name only shares a
  digit with it: Yakuza 0 for Windows 10 vanished into Yakuza 3 Remastered after a refresh. A
  listing named after its edition (Control Ultimate Edition) now joins the Steam game it is.
- The in-game overlay shows the placeholder icon again for an achievement whose icon is missing, and
  "/" can be typed in its search field.
- Setting a per-game AppID or emulator source, or editing a collection, no longer wipes the others
  when the file is briefly locked by an antivirus or a backup tool at that moment.
- A watched Xbox PC game no longer announces old unlocks again after its saved state was cut short
  mid-write.
- Live notifications for PS5 (kyty), Xbox 360 Recomp, XLLN and patched games no longer fail for a
  game installed in a folder whose name contains a percent sign.
- ShadPS4 0.19 and later is read again: it moved the trophies to `trophy` and the unlocks to
  `home\<user>\trophy`, so its games showed nothing and its unlocks raised no notification. A
  game already seen with an older ShadPS4 is listed once. A reset relocks the new unlock file.
  Adding `home\1000\trophy` or `home\1000` as a folder is accepted too, instead of being refused
  as holding nothing achievement related.
- KytyPS5 games kept as `.zar` archives are listed with their trophies: the trophy list and the
  game art are read straight from the archive, which no longer needs to be unpacked.
- Xenia set up without `portable.txt` is found again: its saves are in `Documents\Xenia`.

### Performance

- **Faster installs and updates.** Setup moves the 430 MB of files into place instead of copying
  them a second time, finds a running AW Next without a slow scan, and the uninstaller removes the
  installation folder in one step on several threads instead of file by file, which every later
  update benefits from.
- **About half the disk space for the installation.** Setup compresses the installed files with the
  compression Windows applies to its system files: about 210 MB on disk instead of 420 MB, read back
  transparently, and that is the size the installer and Installed apps now show. The portable copy
  gets the same on its first start. The package also leaves out about 20 MB of files nothing loads.
- **A leaner data folder.** Identical files in the GBE restore points and the custom-theme pictures
  now share one copy on disk (on one profile, 514 MB of restore points held 49 MB of distinct
  content), the copy of the emulator that generate_emu_config leaves beside its settings is
  dropped, large store banners are kept as JPEG rather than PNG wherever that loses no visible
  detail, and the web cache is capped at 64 MB. What older versions left behind is tidied a minute
  after AW Next starts.

### Website & Docs

- **A new home page.** It opens on an illustrated game scene, at night in the dark theme and by day
  in the light one, where each preset's popup plays live. Library, Game Health, clips and stats
  lead the features, and the download offers the visitor's system first with a switch to the
  other. The preset and theme galleries and the guides share its look.
- The comparison guide now sets AW Next beside the other achievement trackers.
- Buttons and filter chips on the site use the site's typeface instead of Arial.
- A **Linux and the Steam Deck** guide: installing the AppImage and its updates, GNOME and KDE under
  Wayland or X11, binding the overlay to a key, the keyring prompt, Steam, Proton, Lutris, Heroic,
  Bottles and emulators, and what is and is not yet confirmed on the Steam Deck.

## 3.11.3 - 2026-10-13

### Added

- **Emulator identity for GBE Fork.** **Settings → Steam / GBE Fork** (Advanced mode) has an
  **Emulator identity** card: account name, Steam ID and save folder, so no other tool is needed to
  set them. The fix and Repair write the name and the Steam ID into each game's `configs.user.ini`
  while **Write account name and language** is on; a Steam ID with a typo is flagged as you type and
  never written. A chosen save folder is used by every game fixed or repaired from then on, and AW
  Next watches it for live notifications.
- **A compact profile banner.** The arrow beside the stats button, or **Settings → Appearance →
  Profile**, folds your avatar, name and stats into one row: half the height in a narrow window and
  one slim row in a wide one, leaving the room to the library when AW Next is your game launcher.
- **A sound for rare unlocks and one for 100%.** **Settings → Notifications** (Advanced mode) has
  **Rare achievement sound** and **100% completion sound** under **Sound**, for the in-game popup and
  Windows notifications alike. Both start on "Same as unlocks"; "None" silences that kind of popup.
  A sound chosen for one game in its own panel still wins.
- **Progress popups can be silent while unlocks keep their sound.** **Progress sound** sits beside
  them (Advanced mode). Set it to "None" to mute the progress popups and Windows notifications
  without touching the unlock sound, or pick a quieter file for them. It applies even to a game with
  a sound of its own, unless that game is set to no sound at all.
- **Game health guides a Nemirtingas Epic setup.** A game whose folder carries the Nemirtingas
  Epic emulator gets an **Epic emulator** row. It warns when `SavePath` is not `"appdata"`, the only
  place AW Next reads its saves; while nothing has been saved, it offers **Add the Epic launch
  arguments**, built from the emulator's own config, for the games that only save when started with
  them; and it reminds you that its overlay plugin can crash some games.
- **KytyPS5 trophies.** Games played on the KytyPS5 PlayStation 5 emulator are listed with their
  trophies, read from the game's own trophy package, in your language when the game has it. Add the
  emulator folder under **Settings → Folders** (it is also found on its own in the usual emulator
  folders); the games are looked up in the game folders set in the KytyPS5 launcher. New trophies
  trigger a notification, the PlayStation badge and Exophase rarity follow, and **Reset
  achievements** clears a game's trophies. A game you delete stays in the library, shown as not
  installed, with its trophies and art.

### Improved

- **No bar under games without achievements.** A game Steam lists with no achievements, such as
  Final Fantasy XIV, no longer carries a "No achievements" bar: its artwork takes that space, so the
  tile still matches its neighbours. **Bar of games without achievements** in **Settings → Appearance
  → Library tiles** brings it back.
- **The Theme tab is now Appearance.** It holds the theme, the profile banner and the library tiles,
  so its name says so.
- **On/off settings are switches.** Every Settings row that is simply enabled or disabled now shows a
  switch instead of arrows to step through, so what is off stands out at a glance. Rows that choose
  between two named options keep their arrows.
- **A calmer game page and Settings footer.** An achievement's date and rate are smaller and muted
  under its name, and in a narrow window they share one line beside the icon, so about seven
  achievements fit on screen instead of five. **Reset achievements** is an outlined red button
  instead of the page's main one, and **Save** only stands out once something is left to save.
- **Sharper Settings controls.** Values such as "Enabled" use the font's real bold face instead of a
  thickened regular one that looked blurry, and the overlay shortcut sits centred in its box like
  the other controls, its edit and preview buttons tucked to the right.
- **French reads in one voice.** The few strings that said "vous" now say "tu" like the rest of
  the app.
- **Text cut with "…" scrolls under the pointer.** A long game title on a tile or a long value in
  a Settings control slides to its end and back while you hover it, so it can be read in full.
- **No more "--" for an unknown unlock rate.** When no source knows how many players earned an
  achievement, the game page leaves the line out instead of showing "-- of all players".
- **A console game shows its own square logo.** The achievement page and the notifications use the
  square icon a game ships, such as a PS5 game's own, instead of a logo looked up by name, and a
  PlayStation game no longer has the PlayStation logo painted over its icon.
- **PlayStation trophies keep their own colour.** An unlock seen by RPCS3, ShadPS4 or KytyPS5 is
  painted platinum, gold, silver or bronze by the trophy's own grade, named in your language,
  whatever the rarity display is set to, in the popup and on the game page alike; the unlock rate
  only fills in its percentage.
- **More console trophies get their unlock rate.** A trophy that Exophase titles a little
  differently from the game ("1 down" / "One Down") is now matched on its description, when that
  description is specific and unique. Astro's Playroom goes from 49 to all 51 rates.
- **The same marks beside every game's name**, on its tile and on its achievement screen: where its
  achievements come from, then either an info badge for an official game (Steam, GOG, Epic, Ubisoft
  Connect, EA, Xbox, RetroAchievements) or the Game health dot for an installed game a crack or an
  emulator serves. Installed console emulator games get a dot too.
- **Much less memory with EA Desktop installed.** AW Next kept a full copy of EA Desktop's log in
  memory for as long as it ran, once in the app and once in the background monitor: about 47 MB
  each for a 23 MB log. It now keeps only what it read from it.
- **A lighter check for running games.** The playtime monitor first asks Windows whether any
  program started or stopped since its last look, and reads the process list in one call when one
  did: about 0.2 ms instead of 10 ms every 3 seconds on a quiet PC, half the time on a busy one.

### Fixed

- **VOICES38 releases that bring their own GBE Fork are no longer "another crack".** Pragmata's
  release keeps Valve's `steam_api64.dll` and loads a renamed GBE build through a small loader of
  its own. Game health read only Valve's file, marked the game as not tracked, and offered to install
  the emulator over it, which makes the game crash on launch. It now recognises that runtime, and
  only the achievement data is offered for repair, which is all such a release needs.
- **RUNE releases that run from a Steam folder are recognised.** Newer RUNE builds (Dragon's Dogma 2)
  keep Valve's dll and run from `Steam\steamclient64.dll` with their `steam_emu.ini` beside it. Game
  health showed them red as an unfinished GBE setup, and a library scan wrote a GBE configuration
  into their folder that nothing ever reads. They are now shown as served by RUNE and left alone.
- **A game's very first unlock is notified.** When an emulator created the game's save folder and
  wrote the unlock in the same instant, which is what GBE Fork does on a game's first save, AW Next
  never saw it and that first achievement stayed silent. The live watcher no longer depends on how
  busy AW Next was while starting, and catches it.
- **A scan backs up a game's configuration before rewriting it.** With automatic repair on, a scan
  could change `configs.user.ini` and add `configs.main.ini` before the backup was taken, so a
  restore brought back the rewritten files instead of the release's own.
- **Game health no longer says unlocks would be missed when only icons are.** A complete achievement
  list missing some icons now reads as such, with **Rewrite the achievement data** to download them.
- **The profile buttons follow a language change.** The stats and fold buttons kept their tooltips
  in the previous language until AW Next restarted.
- **A console game's own background on its achievement page.** Artwork a console emulator source
  keeps on disk, such as a PS5 game's key art, never reached the page background, which stayed
  plain dark.
- **Official Ubisoft Connect games no longer show a Game health dot** beside their "in your
  library" badge: there is nothing emulated to diagnose on them.
- **An achievement's rarity line stays on one line in a narrow window.** Below 1050px it kept the
  width of the old side column, so "59.6% of all players" wrapped beside an empty row.
- **Screen readers name more controls.** The achievement sort buttons are named even when they are
  not the active sort, the collections button says whether its menu is open, and the Manual /
  Smart Find badge beside each folder is announced.
- **A game's own notification settings apply everywhere.** The sound picked in a game's panel now
  also plays on its Windows notifications, where the global sound rang even for a game set to
  "None". XLiveLessNess games now get their own preset, position and sound, and clicking their
  Windows notification opens the game.
- **Screenshot and clip souvenirs for every source.** Unlocks seen by the RPCS3, ShadPS4, Xenia,
  recompiled Xbox 360, GOG, Ubisoft, RetroAchievements and mod watchers showed their popup but took
  no souvenir.
- **Steam games in the default library are tracked again.** A game started from Program Files was
  ignored like a system tool, so it got no playtime and no "now playing" notification. A library
  game is now followed when it runs from a Steam library or its own install folder; a program that
  only shares a game's executable name stays ignored.
- **An imported Xbox game no longer drops out of the library.** One whose load timed out, or that
  matched a leftover cache entry by name, vanished until a later scan brought it back.
- **Nemirtingas Epic emulator games.** The executable you pick is enough to track playtime and
  check that the game is running, an Epic exclusive with no Steam release gets its live
  notifications, and Game Health no longer mistakes the emulator for the Epic Games library.
  Achievement reset now also works for the Nemirtingas Epic and Galaxy emulators.
- **Fewer antivirus false alarms.** The installer no longer starts PowerShell to check whether AW
  Next is running, and AW Next no longer lists the PC's network connections each time it starts:
  the background monitor now closes with the app instead of being left running after a crash.
- **The background monitor no longer restarts itself every hour.** Windows records when the
  settings file was last read about an hour after the read, and the monitor took that for a
  settings change: it closed and reopened every watcher, leaving unlocks unwatched for a couple of
  seconds each time. Only a real settings change restarts it now.

## 3.11.2 - 2026-10-09

### Added

- **RUNE's Ubisoft Connect emulator.** Its saves under `Documents\RUNE\Ubisoft Connect` are listed
  with the Ubisoft Connect emulator source, with no folder to add, and new unlocks trigger a
  notification.
- **Collections.** Group games into your own collections from a game's right-click menu
  (**Collections**), then filter the library to one with the new button next to the installed-only
  toggle. Each collection has a name, a colour, an icon or your own image. The profile numbers follow
  the collection you are viewing.
- **Back up and restore your profile.** **Settings → Advanced → Profile backup** exports your
  settings, library choices, presets, themes, covers, custom backgrounds, GBE restore points and
  playtime to one `.awbackup` file, and restores it after a reinstall or on a new PC. Sign-ins, caches
  and logs are never saved, so you sign in again to Epic, Steam, Xbox and RetroAchievements after a
  restore. The file is checked in full first, applied at the next start, and the files it replaces are
  kept; a restore that fails puts everything back.
- **Trophy mode for rarity.** **Settings → General → Rarity display** can grade every achievement
  gold, silver or bronze by its global unlock rate (under 20%, under 50%, otherwise or unknown), in
  the game window, the overlay, the profile trophies and the notification popups, with platinum for
  finished games. Advanced mode can move the two bounds. The default keeps today's rare tiers.

- **A font file and a logo in the preset designer.** Pick a TTF, OTF, WOFF or WOFF2 font and a
  logo picture; both are checked by their contents, copied into the preset and carried by its
  `.awpreset` package. The logo sits behind the text in a corner or at a side, at a size and distance
  you choose. A package whose font is not really a font is now refused.

- **Customize a bundled preset.** The preset designer can start from one of the nine bundled
  presets and layer a few changes on top - background, text colour, accent, border, glow, font and
  logo - without copying or editing it. A layer cannot be exported or used by the OBS source.

### Improved

- **Settings are easier to scan.** General and Sources are split into sections, rarely used ones
  (Notification tests, souvenirs, clips, theme files, folder lists) start folded, and rows that only
  matter while another switch is on are dimmed. Searching still finds everything, and in Simple mode
  it points to matches that only Advanced shows. The Presets tab is now **Notification presets**, the
  side menu captions no longer repeat the tab names, and the footer says which tabs save as you go
  and when Cancel has something to discard.
- The rarity tiers are defined once (`util/rarityTiers.js`) instead of in several places, and the
  app now tells a notification preset its tier instead of each preset working it out.
- **Keyboard and screen-reader use.** Every control now shows a focus ring, including the preset
  designer, game configuration and onboarding. The title bar buttons, the library toolbar, the
  sort buttons, Back, the collapsible achievement lists and Settings tabs can be reached and pressed
  with Tab, Enter and Space, and a hidden achievement's description can be revealed from the
  keyboard. Settings and the game configuration are named dialogs: Escape closes the top one,
  focus moves in and returns, and Tab stays inside. Tile buttons are named after their game.
- **Readable labels on accent buttons.** Save, the selected segment and Create preset pick black or
  white text from the theme's accent, instead of light text that was under 2:1 in most themes.
- **Tokyo Night** uses a lighter muted text colour so descriptions and captions are readable.
- **A shorter first-run guide.** Six steps instead of seven: language and interface share the first
  one, and a "Found on this PC" report on the Games step shows the launchers and emulator folders it
  found and how many games they hold. Sources and the less common options are folded away, the
  notification test button is labelled, a last step recaps your choices with a Change button for each,
  and a few lines say what the overlay, collections, trophy mode, video clips and profile backup do.
  Tab stays inside the guide, and the interface choice works with the arrow keys.
- **Counter achievements move in the library while you play.** A counter that advances without
  unlocking anything (a collectible picked up) kept its old value until the next scan; the game's
  page now follows it, redrawn once the counter settles.

### Fixed

- **Fewer antivirus reactions.** Each update no longer rewrites the app's window files in
  `%APPDATA%`, which Kaspersky's System Watcher rolled back, and a scan no longer starts PowerShell
  several times in a row: the drive list is asked once, and AW Next's own notification identity is
  read from its Start Menu shortcut.
- **The Steam account library stays out under Installed.** With the Steam source set to
  **Installed**, **Add the games you own** still brought the whole account back. The account library
  switches now apply, and show, only under **Owned**.

- **The first-run guide can be skipped.** The corner button refused with "choose a language" even
  after one was chosen. Skip setup now saves what you answered, leaves the rest as it was and starts
  the first scan. An unanswered interface choice stays unset, which the app treats as Advanced.
- **Updates are refused when the signature cannot be checked.** If PowerShell is blocked or silent the
  update no longer installs unverified; the message links to the releases page. The installer is
  also verified again when the download ends and just before it runs, so an installer cached by an
  earlier launch cannot skip the check.
- **A signed release now proves every program inside it is signed.** The build checks each `.exe` of
  the packaged app against the pinned certificates and that the video and HDR helpers are the
  repository's own binaries, and refuses to finish otherwise.
- **The in-game overlay no longer spoils hidden achievements.** A hidden achievement you have not
  unlocked now shows "Hidden - click to reveal" in the overlay, as in the main window. Click it, or
  press A on a controller, to reveal that one description. Search ignores masked descriptions.
- **The profile header keeps to two lines.** On a narrow window the statistics button no longer
  drops to a third line on its own; it stays beside the last figure.
- **Text prompts use the app's font.** Naming a collection or a preset opened a box in a serif
  font.

### Website & Docs

- Every screenshot is retaken against the reorganised Settings and the new first-run guide, and the
  guides now show collections, trophy mode, hidden achievements in the overlay, profile backup,
  library stats and the preset designer's font and logo options.
- **A new home page.** The app and a live unlock popup sit side by side at the top, and a grid shows
  what else is in the box: library stats, trophy mode, video clips, collections, profile backup,
  the controller, the first-run guide and RetroAchievements. All thirteen themes are listed.
- **Search in the guides.** A box above the guide list finds any section of any guide and opens it
  on its heading; press `/` to jump to it. The guides also gained a guide list, a table of contents,
  click-to-enlarge screenshots and a 404 page.
- Links to the site now preview with a card that names the app, instead of a bare screenshot.
- The controller guide has a map of the default shortcuts, the getting-started guide shows creating
  and filtering a collection as a short animation, and the emulator tools menu is shown as it is
  today.

## 3.11.1 - 2026-10-07

### Added

- **Video clips of each unlock, like a console's trophy video.** Turn on **Settings → Notification →
  Video clip on unlock** and every achievement is saved as an MP4, with the unlock and its
  notification in the middle of the clip. Choose its length (10 to 30 seconds), format (H.264, HEVC
  or AV1), resolution, frame rate, quality, whether the sound is the game's alone or the whole PC's,
  and its folder (`Videos\Achievement Watcher Next` by default); the page estimates the size of a
  clip as you go. The recording runs only while a game does and stays on the graphics card's video
  encoder, and HDR games are tone-mapped like HDR screenshots.
- **Your own background on a game's achievement page.** Right-click a game, then **Cover → Choose
  background image…** to show a picture of your choice behind its achievements. **Reset background to
  default** brings the usual artwork back.
- **Notifications for games Steam runs (#91).** Owned games and games added through SteamTools,
  LuaTools or GreenLuma only ever showed Steam's own pop-up. **Settings → Notification → Steam client
  games** now announces their unlocks through AW Next too, the moment Steam records them. It is off by
  default, since Steam already shows its own.
- **Patched and recompiled games are found on their own.** A Steam copy of Dead Space 2 with
  MarkerPatch or of Alice: Madness Returns with MadnessPatch is picked up through Steam's own install
  record, by the library and by live notifications, without adding its folder. Smart find also looks
  for these mods and for recompiled Xbox 360 games in your game libraries.
- **Progress popups can stay out of the way of unlocks (#106).** Counter achievements raise a "+1"
  popup at every step, and those sat exactly where real unlocks appear. **Progress position** and
  **Progress scale** in Settings → Notification put them somewhere else and at another size, in every
  game. **Progress milestones** shows them only every 10, 25 or 50% of the goal. All three start on the
  current behaviour.

### Fixed

- **EA app games fetched covers for the wrong Steam game (#105).** An EA game is known by EA's own
  number, which the cover lookup took for a Steam AppID, so Star Wars Battlefront II asked Steam about
  app 193864 instead of 1237950. EA games now find their Steam release, from the Steam library folder
  they are installed in or else by title, and borrow its cover and background. An EA game with no
  Steam release is no longer looked up on Steam under its EA number.
- **Settings refused the folder of a patched or recompiled game.** Adding the folder of a MarkerPatch
  or MadnessPatch install, or of a recompiled game such as Gears of War 2 Hollow, was rejected as a
  wrong folder, so those games could never be watched. They are accepted now, and a folder picked
  inside such a game (`GearGame`, `SaveData`, `Binaries\Win32`) is kept as the game's own folder.
- **Live MadnessPatch notifications in the installed app.** The background tracker could not read the
  Documents folder the mod saves to, so its watcher stopped at start-up.
- **Little Nightmares III with OnlineFix's Friend's Pass.** The unlocks go through real Steam, but
  the game recreates an empty OnlineFix folder at each launch, and the card then showed every
  achievement locked. Steam's unlocks are read whatever else sits beside them, and an empty folder no
  longer takes the card over.
- **Steam games never played on this PC showed 0% (#98).** With a Steam account connected, the
  unlocks of those games were asked from a Steam endpoint that refuses the session token, and every
  refusal was cached as "no achievements", across whole libraries. They are now read from your
  public Steam profile, a refusal is never cached, and the empty lists cached by the old code are
  asked again once. Your profile's game details must be public for this.
- **A game started from a Steam shortcut lost its unlocks.** Steam hands a non-Steam shortcut a game
  ID of its own, which GBE Fork prefers to its `steam_appid.txt`, so achievements were saved under a
  number of the shortcut's own. Repairs now write `steam_appid.txt` in the shortcut's start folder,
  where Steam reads it, and Game Health points out a shortcut that lacks one.
- **Game Health stayed green on a crack that records nothing.** After an hour of play with no
  achievement recorded, the game now needs attention, says why, and offers the supported emulator
  when that crack can be replaced.
- **Screenshot souvenirs failed when the Windows user name has a space (#107).** Outside HDR, the
  screen grabber was started through a batch file in `%TEMP%` whose path was not quoted, so a
  profile such as `C:\Users\AMD RYZEN 5` lost every screenshot. All of them are now taken by the
  app's own capture tool, started directly.
- **Antivirus behaviour detections.** Achievement screenshots no longer compile a screen-capture
  program into `%TEMP%` (the native helper takes them all now), the full-screen check before a
  notification no longer compiles code through PowerShell, and the update check no longer passes an
  encoded command. These are what Kaspersky reacted to while the app ran, and what ESET and Rising
  named CaptureScreen in the 3.11.0 installer.

### Website & Docs

- How to keep only AW Next's pop-up under RetroBat without switching RetroAchievements off, what to
  do when a game works from AW Next but not from a Steam shortcut, the new Game Health rows, and the
  antivirus notes.

## 3.11.0 - 2026-10-02

### Added

- **RetroAchievements.** Settings > Sources has a RetroAchievements card: enter your username and the
  Web API key from retroachievements.org/settings, and the games you played on emulators join the
  library with their achievements, unlock dates, points and rarity. New unlocks are announced like any
  other: within seconds while an emulator that reports to RetroAchievements runs (RetroArch,
  DuckStation, PCSX2, PPSSPP, Dolphin, BizHawk, Project64 and every RA-integrated build, recognised by
  name or by the RetroAchievements dll beside it), within a few minutes with any other. A game played
  for the first time is added on its own, and a second import only fetches the games whose progress
  moved.
- **Forget a game.** Right-click a game and choose "Forget this game..." to clear everything AW Next
  keeps about it: its achievement saves (backed up first, as Reset achievements does), play time,
  cached achievement list and icons, per-game settings, and the emulator configuration AW Next wrote
  into its folder. The next scan finds it again as a new game. Removing a game still only hides it.
- **An achievement language per game.** Game settings > Achievement language shows one game's
  achievements, and its notifications, in another language than the rest of the library.
- **A refresh button** next to the settings gear rescans the library, like F5.
- **Steam unlocks move the library live.** A game Steam runs, including one added through SteamTools,
  LuaTools or GreenLuma, now updates its card the moment Steam records the unlock instead of at the
  next scan.
- **Xbox 360 games recompiled for PC.** ReXGlue ports and similar recompilations keep their own
  achievement list in an `achievements` folder, either in the game folder or in `Documents\<game>`.
  AW Next now reads those lists (`.toml`, `.tsv` and `SaveData\Achievements.json`) and treats the
  games like any other: the list comes from the game's own `default.xex`, in every language it ships
  and with secret achievements kept secret, dbox.tools fills in DLC achievements and games whose
  executable was not found, the Xbox 360 marketplace supplies the box art, and Exophase the share of
  players who earned each achievement. A game that writes only a JSON list, with no title id, is
  recognised when every one of its achievements matches an Xbox 360 title (Gears of War 2 Hollow's 50
  match Gears of War 2 exactly) and gets the same treatment. Every unlock is notified live, even for a
  game that had never unlocked anything before, the play time is tracked, and "Reset achievements"
  works on them. The
  Documents folder is found on its own; a game that keeps its list, or its `default.xex`, in its own
  folder needs that folder or its library added under Settings > Folders. It follows the Xenia
  source switch and the notification preset chosen for the Xbox 360.
- **Set a game's AppID by hand.** Right-click a game and choose "Set AppID manually..." when its folder
  name matches several Steam releases and the automatic name match picked the wrong one. The choice is
  remembered per install folder and written to `steam_appid.txt`. The game health "correct the game ID
  file" action now asks for the AppID too, starting from AW Next's suggestion, instead of only
  confirming it.
- **A switch for the automatic achievement data refresh.** Settings > Advanced > "Automatic achievement
  data updates" stops the periodic repair of blank descriptions and the pickup of achievements a game
  update added, for anyone who maintains `steam_cache` by hand. "Recheck achievement lists" still works
  as a one-off check.
- **Your whole Steam library, not only the games this PC has touched.** Two switches in the Steam
  account card list the games you own and the games shared with you through Steam Family, including
  ones that were never installed here. Until now the connected account was only used to decorate the
  games the local Steam client already knew about, so an account with hundreds of games could still
  show a fraction of them. Both are off by default: a large library makes the first scan much longer,
  since every added game has to resolve its achievements and artwork once.
- **Unlocks from your other PCs.** Steam only writes a stats file for a game once it has reported one
  on this machine, so anything played elsewhere sat at 0% however far through it you were. With an
  account connected, a game with nothing to read locally is now asked about directly, which also
  works when your profile is private. The answer is kept for six hours so a second launch on the same
  day does not ask again for every game.
- **Dead Space 2 MarkerPatch and Alice: Madness Returns MadnessPatch.** Add the game folder under
  Settings > Folders and AW Next builds the achievement list from the mod's own text and images,
  reads the unlocks the mod saves, and notifies them live. Each has its own source switch, and
  nothing is read while the mod's `AchievementSupport` is turned off.
- **A GOG achievement fix (UniverseLAN).** Right-click a GOG game that ships a Galaxy dll and choose
  "Apply the GOG achievement fix (UniverseLAN)" to install the UniverseLAN build that matches its
  Galaxy SDK. The original dll is kept as a backup, existing UniverseLAN saves are never overwritten,
  and the unlocks it writes under `%LOCALAPPDATA%\UniverseLAN` are read and notified.

### Improved

- **A clearer library stats panel.** Wider, with the completion dial up front, an icon on every
  figure and a proper empty state.
- **A tidier game menu.** Right-click now reads Launch, Game settings, Achievements & playtime, then
  the tools, with Remove, Forget and Uninstall grouped at the bottom.
- **Much smaller updates.** An update now downloads only what changed since the installed version
  instead of the whole 127 MB installer; if that ever fails it falls back to the full download on its
  own.
- **The update cache no longer keeps an installer it has already installed.** Up to 127 MB sat in
  `%LOCALAPPDATA%\achievement-watcher-updater` until the next release; it is removed on the first
  update check after the install.
- **The installer and uninstaller speak all 27 languages of the app**, adding Danish, Dutch, Finnish,
  Greek, Indonesian, Korean, Norwegian, Swedish, Traditional Chinese and Vietnamese, and follow
  regional Windows languages too: French (Canada), German (Switzerland), Spanish (Mexico) and the like
  no longer get an English installer.
- **The installer opens faster.** It no longer starts PowerShell to look for a background process
  that has not existed since 3.4.
- **A folder the installer cannot write to is refused on the spot**, with an explanation, instead of
  failing halfway through with "Error opening file for writing".
- **The uninstall page** has a proper title, no longer cuts off the data folder path, and shows how
  much space deleting the data would free.

### Fixed

- **Private Steam profiles.** A private profile, or private game details, dropped the whole Steam
  source even though unlocks are read from the local Steam cache, which needs no public profile.
- **An explicit DLC list is valid.** Game Health no longer flags `configs.app.ini` with `unlock_all=0`
  and the DLC ids listed, which Capcom titles and games with dummy DLC checks need, and a repair keeps
  that list instead of forcing `unlock_all=1`.
- **Repairing a game served by OnlineFix could not be undone.** The repair created a `steam_settings`
  folder the loader never reads. Diagnosis now names the loader even when such a folder exists, and
  "Remove AW Next's emulator configuration" deletes a folder AW Next created.
- **Games fixed over an older crack showed an orange health dot.** A leftover `SteamConfig.ini` was
  taken for the running loader, beside `ColdClientLoader.ini` or after the emulator fix had replaced
  that crack's dll, so the game's own saves read as a foreign copy's (The Jackbox Party Pack
  Collection). The health dots also refresh in the order the tiles are shown.
- **No "no progress" warning for a game not run since its fix.** A game last played before its
  emulator was put in place has no save yet, and Game Health no longer reports that as a fault.
- **OnlineFix, CODEX and TENOKE games no longer show as a broken Goldberg setup.** The diagnosis
  no longer offers a repair for them, and Game Health flags a game whose only save is an old Goldberg one.
- **Stat-based achievements can unlock.** The achievement repair now also writes the game's stats,
  so achievements tied to a counter (collect 9 hats) are no longer stuck.
- **Java games had no play time.** Games that start `javaw.exe` and exit their own launcher are now
  tracked through that Java process.
- **A game could be tracked under another game's name** when only the bundled catalogue knew its
  executable name; that match now needs the install folder to agree.
- **Several achievements unlocked at once in a game's very first save** now each get a notification;
  only the three most recent did before.
- **Ubisoft games with two product ids** (a base game and its Complete Edition) now read the save of
  either one, and bare objective ids in a save are matched to the Steam achievement list.
- **Every launch rescanned the whole library** when one game could never get a description from
  Steam. The saved library is now reused.
- **A failed top-owners download was retried for every game of a scan.** It now waits an hour before
  trying again.
- **"Also delete settings, cache and saved data" did nothing when uninstalling.** The choice was
  thrown away before it was read, so the data folder always stayed. It now deletes it, along with the
  playtime kept in the registry; for an all-users install it now targets your own data folder.
- **Uninstalling left traces behind:** the "Start with Windows" entry, which made Windows look for a
  missing program at every sign-in, the `achievement-watcher:` link type the notification buttons use,
  and the update cache (up to 254 MB). An uninstall now removes all three; an update keeps them.
- **A silent uninstall with `--delete-app-data` deleted `%APPDATA%\Achievement Watcher`**, the folder
  of the original 1.6.8 app, which may still be installed. It is no longer touched.
- **The portable version no longer reports a failed update check** at every start. It now checks the
  release feed like the installed app and offers the release page when a new version is out.
- **Games for Windows LIVE secret achievements.** XLiveLessNess games marked every ordinary
  achievement as secret and showed the real secret ones: the flag was read from the wrong bit.
- **Brazilian and Latin American Spanish** now read the Portuguese and Spanish text of Games for
  Windows LIVE and Xbox 360 games instead of falling back to English.
- **Game Health on Xbox 360 games** no longer flags the game identity as needing attention: an
  Xbox 360 title id is a valid identity, not a missing Steam AppID.
- **A game whose unlocks sit in `GSE Saves` no longer shows 0%.** Applying the emulator fix creates a
  save folder under both `%APPDATA%\Goldberg SteamEmu Saves` and `%APPDATA%\GSE Saves`, and when both
  held a file for the same game the first one found won, whatever was in it. An abandoned, empty save
  therefore hid the one the game was really writing to. Whichever folder holds the unlocks is now the
  one that is read. Reported for Mewgenics.
- **Locked Xenia achievements now have their pictures.** The profile file only holds a picture once an
  achievement unlocks, so every locked row had none. They are fetched from Xbox Live's image host and
  cached. A row with no picture at all now shows the neutral trophy instead of a spinner that never stops.
- **The common trophy tile on the profile keeps its percentage.** The "without a known rate" count used
  to replace it; it is now a second line under it.
- **Small text in the in-game overlay is at least 11px**, for the column headers, status pills and
  the overlay options.
- **The account cards follow a language change.** The Steam, Epic, Xbox and RetroAchievements cards
  in Settings kept their button and status line in the previous language, for instance after picking
  a language in the first-run guide.

### Security

- **Updates must be signed by the project's own certificate.** The updater accepted an unsigned
  installer, and any certificate calling itself `CN=Shirow`, which anyone can create. It now refuses
  both and accepts only the release certificate or its offline standby, pinned by thumbprint, so a
  tampered release cannot install itself. The signature itself is verified too, not only the
  certificate it names, so a signature block copied from a genuine release onto another installer is
  refused. The release build refuses to finish with any other certificate.
- **`adm-zip` updated to 0.6.1**, fixing an uncontrolled memory allocation from a declared uncompressed
  size ([GHSA-7q85-xj36-vmfc](https://github.com/advisories/GHSA-7q85-xj36-vmfc)). It now also refuses
  a zip entry duplicated by name at read time instead of returning both; the preset, theme and `.san`
  import readers keep reporting that case by its own name rather than a generic unreadable file.

### Website & Docs

- **Sharper, more accessible site.** Bold text no longer loses the dot on its i's at 100% scaling,
  links in running text are underlined, the guide bar and footer meet contrast in both themes, and
  screen readers get a main landmark, named brand links and keyboard access to wide tables and code.
- **The guides are rewritten to be shorter and easier to follow.** Each page now says what to click
  and what to expect, with the history and internals left to this changelog, and covers everything
  added since 3.10.5: the Steam account library switches, unlocks from other PCs, Xbox 360
  recompilations, setting an AppID by hand, the opt-in emulator writes, smaller signed updates and
  a clean uninstall. The README and the home page follow.
- **The guides cover the rest of this release**: RetroAchievements, the MarkerPatch and MadnessPatch
  mods, the GOG UniverseLAN fix, forgetting a game and a per-game achievement language. They no
  longer ask for a public Steam profile, which games played on this PC no longer need.

## 3.10.9 - 2026-09-18

### Fixed

- **The duplicate-tile fix in 3.10.8 did not cover every case.** A folder added directly as a watched
  location (rather than one found by walking a library root) was never checked against the games
  already known before its own subfolders were scanned, so an alternate crack-launcher subfolder
  inside it - the case 3.10.8 aimed at - could still surface as its own unidentified install.

## 3.10.8 - 2026-09-18

### Fixed

- **A game with several bundled crack launchers no longer shows duplicate tiles.** A folder detected
  as "emulator saving inside the game folder" was recorded with the wrong path separator, so it
  never matched the game it already belonged to. An alternate launcher folder some repacks ship
  alongside the main one (an Epic or Online Fix variant, for example) was then scanned as its own
  unidentified install and added a second and third card for the same game.

## 3.10.7 - 2026-09-18

### Added

- **DLC ownership and the account identity are separate opt-in settings.** Enabling every DLC and
  stamping your account name and language into each game's `configs.user.ini` have nothing to do
  with reading achievements, and both overwrite files people curate by hand. They are now two
  switches of their own under Emulator setup, off by default, independent of automatic repair.

- **"Remove AW Next's emulator configuration" in a game's right-click menu.** The writes above were
  never backed up, so restoring is not available to anyone already affected. This takes out only the
  DLC section, switches and identity keys AW Next itself wrote, keeps every value you or the repack
  chose, and deletes a file only when nothing else is left in it. It shows exactly what it will
  remove before doing anything.

- **Trophy showcase on the profile.** Platinum (games at 100%), gold, silver, bronze and common
  counts under your name, on by default in Settings > General. Clicking them opens a new Trophies
  section in the library stats with the split by rarity, every platinum game, your ten rarest
  unlocks and a full list of every unlock, rarest first. Clicking one opens it in its game. The
  installed-only filter now works from the stats panel too.

- **The average completion only counts games you have started.** A game you never launched and
  never unlocked anything in no longer drags the average down; hover the figure to see how many
  games it covers.

- **Progress counters for CODEX and RUNE games the Steam client never cached.** When no local
  source knows which stat drives an achievement, AW Next now reads it from Nemirtingas'
  games-infos-datas, with no Steam sign-in. "Fetch progress counters" in Game Health tries it first.

- **Epic games whose achievements Epic does not publish are listed.** Some owned Epic games
  (Shadow and Rise of the Tomb Raider, Civilization VI) have achievements in the game but none in
  Epic's store data, so they never appeared. Their list now comes from games-infos-datas, with the
  rarity and banner of the Steam release when its achievement ids match. Unlocks still cannot be
  read for them: Epic does not share them, even signed in.

### Improved

- **New rarity tiers everywhere.** Gold is now 5% of players or fewer, silver up to 10% and bronze
  up to 15%; anything more common stays unmarked. The game view badges, the in-game overlay, every
  notification preset and the "Rare" label on Windows toasts all use the same tiers.

- **Cleaner library tiles.** The achievements and game settings buttons now appear only while you
  hover a tile, popping in like the play button. The list view keeps them always visible.

### Fixed

- **Sign-ins no longer vanish after one bad start.** If AW Next could not read its encryption key
  once, it replaced it, and the Epic, Steam and Xbox sign-ins and the emulator password saved under
  the old key could never be read again. The key is now kept and read again on the next start. The
  log also says why an Epic or Steam sign-in stopped working.

- **Epic games show their icon on the game page again.** Epic's very long artwork names pushed the
  cached icon past Windows' path limit, and the page could not load it.

- **Epic games without achievements no longer fill the log with errors.** They are noted as not
  listed, and Epic's "no achievements" answer is kept for the day instead of asked again every scan.

- **A scan no longer rewrites emulator configuration in your game folders.** With "Automatically fix
  newly detected games" disabled, an ordinary library scan still wrote `configs.app.ini`,
  `configs.main.ini` and `configs.user.ini` into every detected GBE/Goldberg game, and wrote a
  missing `achievements.json` along with them. That setting exists to say AW Next never touches game
  files unprompted, and it now means it: every one of those writes follows the setting and announces
  itself first. Reported on cs.rin.ru by CharlieX_, who found a hand-managed emulator setup replaced
  by a scan that was supposed to only read.

- **A backup says when it is not an original.** Because the configuration was rewritten before
  anyone could take a backup, the backup captured AW Next's own files and looked exactly like a
  pristine one. A backup now records whether the folder already carried configuration AW Next wrote,
  and the dialog says so.

- **A game health report no longer treats its own placeholder as proof the emulator works.**
  Applying a GBE setup writes a locked achievement file into `GSE Saves\<appid>` so the game shows
  its list before it has ever run. The diagnosis read that file back and announced "Runtime save
  found: 0/46 unlocked", which sounds like the emulator is recording and is not: the only thing that
  ever wrote it was AW Next. The health panel believed it too, and downgraded the one warning that
  points at the emulator into a calm "nothing unlocked yet". A setup the game never loads therefore
  looked identical to a healthy one - exactly what happened to The Blood of Dawnwalker after the
  packaged-Unreal fix in 3.10.5. The seed is now marked when it is written, the report says who
  wrote the save, and a placeholder no longer stands in for progress.

- **The report says which emulator build is in each folder.** It carried a count of Steam API files
  and the folders holding them, which cannot separate a fix that landed from one that went where the
  process never looks: a release that shipped its own emulator has a file of the same name in the
  same place. Each folder now reports its file's size and date, whether it is an emulator, whether
  it is the build AW Next installed, whether a backup exists and whether that backup is a genuine
  original.

- **A missing `steam_interfaces.txt` is reported instead of being left in the log.** The file is
  generated from the game's original Steam API library, and a release that overwrote that library
  leaves nothing to read, so the emulator falls back to its built-in interface versions. The report
  now says so, and says whether reinstalling the runtime could still supply the file.

- **A packaged Unreal game is identified by the file next to the engine's Steam library.** A build
  of that shape keeps its `steam_appid.txt` in `Engine\Binaries\ThirdParty\Steamworks`, seven
  levels down and inside the one folder every scan skips as an editor/SDK directory. Such a game was
  therefore never discovered as an install at all: it appeared as an unidentified folder with no
  achievements, whatever was configured in it. The library now reads that folder's identity, so the
  game arrives with its appid, its achievement list and its save folder like any other. Reported on
  cs.rin.ru by DaddyYNWA for Little Nightmares II Enhanced Edition.

- **A scene release's own emulator is recognised under an Unreal build.** RUNE, CODEX and their
  kind drop their `steam_emu.ini` beside the library they replaced, and the check that keeps AW Next
  from touching a cracked folder only ever looked at the game root. So AW offered a GBE setup to a
  game RUNE was already serving, and wrote a `steam_settings` folder that release never opens. The
  check now looks where the engine loads its library from, and the health panel names the emulator
  actually in charge instead of leaving the row out.
  A RUNE release that ships no ini at all is recognised too, by the `steam_api64.rne` it keeps the
  original library under, and that original is now what `steam_interfaces.txt` is generated from.

- **A complete emulator setup that nothing will ever read is reported as a failure.** The moment
  that inert `steam_settings` existed, the release's own Steam library counted as an emulator file
  because the folder was beside it - the folder AW Next had just written. The panel then reported a
  perfect setup, every achievement present, for a game recording nothing, which is the worst answer
  it can give. A Steam library is now only treated as an emulator when it actually is one, and a
  game served by a crack that has run and recorded nothing can be switched to the supported
  emulator from the panel, with that crack's configuration renamed aside rather than deleted.

- **A repack's edition folder is no longer mistaken for another game.** A release that ships two
  builds side by side names one of them `EnhancedEdition`. Glued into one word, that name sat inside
  "The Witcher: Enhanced Edition" and was trusted as a match, so AW Next set Little Nightmares II up
  as The Witcher, DLC list included, in a folder the game never reads. A name made only of edition
  and packaging words now identifies nothing, and the game's real title is tried instead. A packaged
  Unreal build also stops taking a settings folder at its root for its setup, and finds its appid
  inside the engine's own `steam_settings` when the repack keeps it there.

- **Progress achievements show their count on CODEX and RUNE releases.** Those emulators keep stats
  in a `stats.ini` under `[UserStats]`, with names like `kill-headshot`, and write `CurProgress=0` on
  every achievement. The stats were never read, the zero was taken for a real value, and without a
  `steam_settings` folder nothing said which stat drives which achievement. The stats are read now,
  and that link comes from the Steam client's own schema when it has one, kept in AW Next's cache so
  live notifications use it too. Nothing is written into the game folder. A GBE schema's maximum is
  also read from `max_val`, where GBE puts it, and a stat that keeps counting past its goal no longer
  reads 14/10.

- **Game health has a "Progress counters" row for those releases.** It says where the counters come
  from, and when nothing provides them it offers to fetch them through generate_emu_config with the
  saved sign-in. Steam's public achievement list is asked first, so a game with no counter at all
  says so instead of offering a fetch that can only come back empty. Only the counters are kept, in
  AW Next's cache. A counter that moves without an unlock now reaches the Watchdog too: it follows
  `stats.ini` and reads the achievement list beside it, so the saved state is never replaced by a
  list of stats.

- **Every long repair in Game health shows its progress.** Fetching counters, installing or switching
  the emulator, the Ubisoft repair and the library re-read that follows a repair all showed a
  disabled button and nothing else for up to a minute.

## 3.10.6 - 2026-09-10

### Security

- **Archive entries are written by the app, not by its zip library.** `adm-zip`'s own extractors
  follow a symbolic link that already exists at the destination and write through it, which turns a
  planted link into an arbitrary file overwrite (CVE-2026-76845). Every published version from
  0.5.9 to the current 0.6.0 is affected and there is no fixed release to move to. The one place
  that extracted anything - the Uplay achievement-icon cache - now resolves the destination itself,
  proves it stays inside the extraction folder and unlinks whatever sits there before writing, so
  the vulnerable code paths are no longer reached. A test fails the build if either extractor comes
  back into the codebase.

### Fixed

- **Xbox games are no longer painted with their own page background.** The blurred, tinted picture
  the achievement page uses behind its text was cached under the cover's file name, in the cover's
  folder. Steam and Epic publish a page background and a tile cover at two different addresses, so
  the two never met; Xbox publishes one picture and hands it back as both, so the tile ended up
  showing a blue ghost of the game - permanently, because a cover already on disk is never fetched
  again. Minecraft, Microsoft Solitaire Collection and Grand Theft Auto V all rendered that way. The
  veiled background now has a folder of its own, and the covers an older build overwrote are cleared
  once so they come back on the next scan.

- **Epic games use the artwork Epic publishes for them.** Every cover came from matching the game's
  name against SteamGridDB, so anything obscure enough to miss ended up as a blank tile reading "No
  artwork found" - while Epic was serving a picture for it in the very catalog response the title
  already came from. Those pictures are read now, at no extra request, and the whole library gets a
  cover instead of just the well-known half of it.

- **An Epic game that also exists on Steam borrows Steam's own capsule.** Epic publishes portraits
  and almost no landscapes, so the landscape grid had nothing of the right shape for games that had
  a perfectly good one a name lookup away: Disco Elysium, Dead by Daylight, The Callisto Protocol
  and 80 others in one test library. The same borrowing the Uplay and unconfigured paths already
  did, at no extra request; a game with no Steam release keeps Epic's own picture.

- **A tile no longer stays blank when the only artwork is the wrong shape.** The last-resort pass
  that accepts a portrait in a landscape grid started from the shape it had just established was
  missing, so it gave up before looking at anything else. Epic makes that the normal case: it
  publishes a portrait for effectively every game and a landscape for almost none.

- **A game you own on Steam says so.** Its tile carries the Steam logo beside the ownership mark,
  like every other platform, instead of the blank space it had before. The mark itself is unchanged,
  and a genuinely owned game still shows no health dot: there is no emulator there to diagnose.

- **The Game Health panel names stores rather than internal ids.** "Game identity" read
  "epic-official" or "Xbox PC"; it now reads "Epic Games" and "Xbox".

- **An Unreal game now gets its emulator fix where the engine actually looks.** A packaged Unreal
  build does not load `steam_api64.dll` from beside the executable: it loads one by explicit path
  from `Engine\Binaries\ThirdParty\Steamworks`, six levels down and outside the game folder
  entirely. Every scan stopped short of it, so a fix landed next to the executable, validated
  perfectly on screen, and the game kept loading an untouched DLL and recorded nothing. The engine's
  own folder is now the first one the fix installs into and the first one `steam_settings` is looked
  for in, a setup is only reported as done once every target folder carries it, and a folder holding
  nothing but Valve's own DLL is left alone so a legitimately installed Unreal game is untouched.

- **A game you added by hand now shows its progress.** A manual entry never read an achievement
  save, whatever you played and whatever Steam AppID you typed in, so its card sat at 0% with every
  health check green. It now takes over the emulator save folders found under its AppID, reads them
  like any other Steam-emulator game, and shows them under "Achievement data". Leave the AppID field
  empty and the title is matched against Steam the same way the achievement list already was. The
  save folder no longer produces a second card of its own, an in-game unlock moves the card straight
  away instead of waiting for the next scan, and a manual PC entry gets the emulator checks and
  repairs the rest of the library has.

- **Two games that ship an executable of the same name no longer steal each other's playtime.**
  Prince of Persia The Lost Crown and the unrelated The Lost Crown both run `TheLostCrown.exe`, and
  the file went to whichever title looked more like it, so the installed game's sessions were
  counted against a game that was never on the disk, or, once both rows held the name, against
  nobody at all. The library now records where it found each executable, and the Watchdog settles a
  shared name by the folder the process actually started from; a stale row that is not in the
  library any more hands the file over, and the catalogue a pre-3.x install left behind in
  `steam_cache/schema` no longer outranks the app's own index. (#61)

- **The window comes back the size you left it, however you resized it.** Only a resize finished
  with the mouse was remembered, so a window snapped to a screen edge, resized with Win and an arrow
  key, or reshaped by a resolution or DPI change opened again at its old size. Every shape is saved
  now, including the one the window is in when it closes.

- **A Uplay R2 game's achievement screen was almost black.** The dark veil meant for a launcher's
  raw key art was applied by platform rather than by artwork, so Steam's already-darkened page
  background got veiled a second time. The veil now follows the artwork, and the screen shows the
  same background every other Steam-backed game gets. (#61)

## 3.10.5 - 2026-09-03

### Added

- **Achievement popups can go on a stream, through an OBS browser source.** Capturing the popup as a
  window never worked and never could: the window exists for one unlock and is gone before OBS lists
  it. AW Next now serves the selected preset as a page at `http://127.0.0.1:8082/obs`, driven by the
  notification feed it already broadcast; a Browser source pointed at it shows the same card, the
  same artwork and the same rare styling as the in-game popup, including artwork that only exists on
  this machine, and it draws nothing whatsoever between unlocks, so it costs no CPU while the
  stream runs. The card scales itself to fill whatever size the source is, so there is no size to
  work out and a bigger source simply renders a sharper card. Settings > Notification carries
  **Copy link** and a **Preview** button that opens the page with a sample unlock, the test buttons
  fire into the source as well in every delivery mode, and the address takes `?test=1` for
  positioning it plus duration,
  sound, a pinned scale and a per-stream preset. Help gains a **Stream overlay (OBS)** topic with
  the whole setup. (#59)

- **The forum thread is linked from the app, the website and the README.** Releases are announced
  and discussed there as much as on the issue tracker, and until now nothing in the project pointed
  at it: it is now one of the links in Help, one line in the site footer, and beside the other
  project links in the README.

- **The library grid is yours to size.** Settings > Appearance > Library tiles adds a slider for how
  big the cover art is and a slider for how much space sits around it, down to a grid with no gaps
  at all, plus an independent Show/Hide for the game name, the progress bar, the platform badge, the
  game health dot and the trophy button. Both sliders apply to every library view, including the two
  portrait ones, which used to ignore any sizing but their own. Game health keeps a home when its
  dot is off: it has its own entry in a tile's right-click menu.

- **First-run setup covers every achievement source.** The source step now exposes all 17 source
  switches available in Settings, including official stores, local emulator formats and the import
  cache, so a new library can be configured before its first scan.

- **A portable ZIP is built beside the Windows installer.** The extracted copy carries its own
  marker and keeps settings, caches and logs in a `data` folder beside the executable, without
  reading or migrating the installed profile.

- **Every release can be checked against VirusTotal by its own hash.** The README, the FAQ and the
  troubleshooting guide now show how to print an installer's SHA-256 and open the matching report,
  so a download can be verified without taking the project's word for it.

- **The project website is easier to discover and follow.** Search engines receive a sitemap,
  robots policy and structured application data; readers get a styled changelog and an RSS release
  feed generated from this file.

### Fixed

- **Clearing the caches no longer removes the imported Xbox games.** The list of imported Xbox
  titles is built from the folders that hold their schemas, so wiping the cache folder did not cost
  a re-download: it removed those games from the library until you signed in to Xbox and ran the
  import again by hand. That folder is now kept, like the imported emulator dll beside it, and
  everything around it is still cleared.

- **Closing Settings no longer reloads the library every time.** OK emptied the grid, forgot which
  AppIDs had failed to resolve and ran a full scan again, so changing a theme colour cost the same
  seconds and the same network traffic as changing a game source. The panel now compares what it
  opened with against what it saved, and rebuilds only when something the library's contents depend
  on actually moved: the language, hidden achievements, duplicate merging, hiding 0% games, a game
  source, the Steam account, the watched folders or the profile name. Changing the library view from
  Settings now behaves like changing it from the toolbar: the tiles already on screen switch over,
  and only an orientation change re-requests their artwork.

- **A large emulator library no longer loses the names and achievements of most of its games.** A
  scan asks Steam's hosts about eight games at once, and a library of a couple of hundred saves went
  through what those hosts allow within seconds. Every refusal after that was read as a fact about
  the game - "no achievements", "no name" - so the tile rendered as a bare AppID with an empty list,
  and rescanning until enough calls landed was the only way out. Requests to each host are now paced
  and retried when a host asks to slow down, each host at its own rate rather than all of them at
  the strictest one; a refusal is recorded as "not known yet" and retried on
  the next scan instead of being cached as an empty game; an achievement list that was successfully
  fetched is no longer discarded because Steam did not answer what kind of product the AppID is; and
  a title Steam has no record of is resolved from a source that is not on Steam's budget, so games
  Steam never listed still show their name.

  Two things also stopped a rescan from helping. A lookup nothing answered was recorded as "there is
  no such AppID" and the game was then not looked up again for three days; and because Valve retired
  the app-list endpoint, any copy of that list still on disk is frozen at the day it was downloaded,
  so a game released after it could never be in it - and its absence was read the same way. Both now
  require Steam to have actually answered.

  A game is also no longer discarded whole when only its name could not be resolved. The title and
  the achievement list come from different hosts, so one can fail while the other succeeds, and the
  reporter's logs show 589 games losing both because only the naming half had failed. What was found
  is now kept: the achievements show, the title falls back to the one already on record, and the
  next scan replaces it with the real one.

- **Games added through LumaPlay come back.** Every one of them vanished from the library: the reader
  called two things that do not exist, threw before it read anything, and the failure was swallowed
  where nothing could report it. The schema is now read from the Ubisoft client's own cache on this
  PC, and the third-party server that used to be asked first - and sent a copy of every schema
  generated here - is gone.

- **Xbox achievements carry the date they were unlocked, and their progress.** Xbox answers with a
  date written out in full, which was being read as a number: every Xbox unlock was stored with no
  date at all. The counters of a "collect 100 of these" achievement were fetched and cached, then
  dropped before the game screen could paint their bar.

- **A save folder created after AW Next started is watched straight away.** A game creates its
  folder the first time it runs, and only folders that already existed were being watched, so the
  very first achievement of a newly installed game went unnoticed until the next restart.

- **"Skip this version" is no longer undone by the next change made in Settings.** The window keeps
  its own copy of the settings for as long as it stays open, and saving anything wrote that copy back
  over what the update prompt had recorded.

- **A scan with no connection no longer takes minutes.** Several sources kept asking a host that had
  just proved unreachable, once per game, each waiting out its own timeout: the Epic, GOG, Ubisoft,
  Exophase and Steam lookups, the emulator tool downloads and the automatic fix list now stop asking
  after the first failures and answer from what is already on disk.

- **A game emulated by a GBE Fork build that ships its configuration templates unrenamed is read
  correctly.** It was taken for a classic Goldberg setup, so its saves were looked for in the wrong
  folder and a working game reported having none.

- **A Ubisoft game the store itself installed is left alone by the automatic repair.** The check that
  refuses to touch a registered Ubisoft Connect folder was applied when repairing by hand but not
  when repairing on its own.

- **The library no longer re-downloads what it already knows is missing.** The memo that remembers an
  AppID Steam has nothing for depended on a Steam endpoint that has since been retired, so it was
  never written: every scan paid the full lookup for those games again.

- **A game with several sources keeps the progress of its counters.** An achievement whose counter
  sat at zero was left with no value at all rather than zero, so its progress bar disappeared from
  the in-game overlay.

- **One unreadable folder no longer ends the whole scan.** A folder that could not be read stopped
  every folder after it, across every emulator, with one line in the log.

- **Playtime cannot be corrupted by the clock.** A session was measured against the wall clock, so an
  automatic time correction while playing could add a negative duration to the total and turn it into
  a nonsense figure.

- **Logs stop growing without bound.** The size limit was only checked when the app started, so a
  file could grow far past it for as long as the app stayed open - which is days.

- **The executable a game is tracked by is still found once the library finishes loading.** Those
  lookups run in the background, and the browser they use was shut down the moment the list was on
  screen, so the ones still running were cut off and filled the log with errors. They are now let
  finish, and no more than three run at a time.

### Improved

- **A monitor that is only half working now says so.** Its heartbeat proved the process was alive and
  nothing more, so a live watcher that failed to start left AW Next supervising something that
  reported itself healthy while tracking less than it should. Each one now reports how it went, and a
  failure reaches the app's own log.

- **A live watcher can no longer lose its baseline to a crash.** The file that remembers what a game
  had already unlocked was written in place by seven separate copies of the same code; a truncated
  one reads as "nothing unlocked yet" and announces every earned achievement again. It is written
  atomically now, from one place.

- **What AW Next hands to the program you set as an Action.** That program was receiving the key that
  protects the saved emulator password and the Xbox sign-in on this PC, along with the rest of the
  environment. It now receives only what it needs.

- **Archives are checked before they are opened.** Every emulator package, fix archive and tool
  download is now read through the same check, which refuses an entry that would write outside the
  folder it is being extracted into. Two of the five did no checking at all.

- **A corrupted game index repairs itself.** The file that remembers what each game is was kept as-is
  when it could not be read, and playtime and Game Health then stayed blind to every game for good.
  It is now set aside and rebuilt by the next scan.

## 3.10.4 - 2026-09-01

### Added

- **The Xbox PC and Epic sources offer the same three states as Steam.** None, only the games
  installed on this PC, or everything the account owns - instead of an on/off switch that always
  meant everything. Both open as a dropdown, as the Steam row does.
- **Epic can list what your account owns.** It read the local install manifests and nothing else, so
  a PC with no Epic game installed showed no Epic game at all. With **Owned** selected it lists the
  account library and brings each game its full achievement list, its unlock state and its rarity.
- **The game screen carries the tile's two other marks as well.** Whether the achievements are
  healthy and what the store says you own were readable in the library list and nowhere else, so
  opening a game dropped both. The same badges now sit beside its name, and read as a card does:
  the health mark for a game tracked through a local save, the owned mark for one the store itself
  reports, never the two at once.
- **The game screen says where its achievements come from.** The library tile carried the source
  badge and the game screen carried nothing, so a game listed by an account read exactly like the
  local copy sitting beside it in the list.
- **The update prompt can show you what is in the version first.** "A new version is available"
  asked you to decide without saying what changed. A **View changelog** button opens the release
  notes and brings the question back once you have read them.
- **What AW Next stores on your PC is now encrypted with a key only your Windows account can read.**
  The emulator Steam password and the Epic and Xbox sign-in tokens were scrambled with a passphrase
  written in the source of a public repository, which is obfuscation, not encryption. Each install
  now generates its own key and keeps it under Windows DPAPI. Existing files are read and re-written
  in the new format on their own; nothing has to be entered again.

### Fixed

- **A library served from the last scan is no longer missing every label on it.** Reusing the stored
  library puts it on screen in a few hundred milliseconds, ahead of the interface language file the
  captions are read from: the cells arrived with no "Achievements" or "Last played" caption at all,
  and a game never launched said nothing where it should have said so. Those labels are filled in as
  soon as the language is there.
- **Exporting the Custom theme works again.** The button called a function that no longer exists, so
  a Custom theme with no name given stopped on an error nobody could see instead of asking for the
  name.
- **A game merged from several sources stops reporting an error on every scan.** Each of a game's
  records is read with the reader its main record uses, and one that carries no save folder - a
  Ubisoft entry beside a Steam emulator save, say - was still sent to the file reader, which then
  reported a save folder literally named "undefined". Nothing is read from a record that has none,
  and every message about a merged game now names which of its records it is about.
- **The loading bar in the footer actually moves again.** It was pinned to an inline width of 0%,
  which overrode the rule that gives the sweeping bar its size, so a cold start showed an empty,
  motionless bar reading "0%" for the whole scan - the longest wait the app has. It now sweeps and
  names what it is doing, and only switches to a percentage once games start arriving.
- **A slow answer from GitHub no longer looks like a corrupted download.** The update check read the
  words "checksum mismatch" out of our own release notes, which the failed request had copied into
  its error, then cleared the updater cache for nothing and ended on a dead end offering a manual
  download. A check that cannot reach GitHub now says so plainly and retries on its own.
- **A finished or failed update no longer leaves "downloading update 0%" in Settings.** The two
  update labels only knew how to paint a download in progress, so nothing ever wiped the last line
  they had shown, and re-checking put it straight back instead of replacing it. They now follow
  every state the updater reports, including the idle one.
- **The Xbox PC import brings your library back.** It answered "0 created, 0 updated, 0 failed" for
  everyone whose Xbox games are not installed on this PC: every request carried an unreadable
  version header, Xbox refused it, and the fallback answered with an empty history. Games the
  account has only played elsewhere now arrive with their achievements, unlock state, rarity and
  artwork. A game the Xbox app merely saw running is kept when the history credits it with
  achievements, and an import that adds nothing now says how many titles it found and how many carry
  no achievements at all.
- **Xbox games show their pictures.** Store artwork is served over plain http, which the window
  refuses, so every imported tile and header would have been blank; a re-import no longer blanks a
  picture Xbox answered without either. Achievement art was fetched at 1920x1080 - 800 MB of
  pictures for one game, painted into a 64px box - and every icon of a game shared one cache file
  that each download overwrote. It is asked for at the size it is drawn, each icon gets its own
  file, and the slot follows the 16:9 shape Xbox actually draws.
- **One game is one tile, and the record kept is the useful one.** A store id lines up with no Steam
  appid, so a game owned on an account and installed here showed up twice: the local copy at 0%, and
  the store entry holding the unlocks. What survives now is what serves you best - a copy the scan
  found installed, then a copy on this PC, then Steam, then any other listing - and the other record
  is merged in rather than dropped, so unlocks earned on a store and unlocks earned on an installed
  copy add up on the same tile.
- **A game listed by an account carries its own badge.** Xbox was presented as a Steam game, and had
  none of the owned mark the Steam, GOG, Ubisoft, Epic and EA entries carry.
- **Epic could not reach its own services from the window.** Epic answers no CORS header, so every
  schema and library request failed with no explanation and the source came back empty. Those
  requests are made from the main process now.
- **Achievement pictures are the game's, not a padlock.** Epic ships a padlock as its locked
  picture - the same one for every achievement of every game - so the real art is shown for both
  states. The veil over a game's background was painted with opaque theme colours, which replaced
  the artwork with a flat blue rectangle instead of toning it down.
- **A game whose store spells its name differently keeps its cover.** An edition tag, a trademark
  mark, a sequel numbered in roman or an accent was enough for an empty tile. The matcher stays
  strict - a wrong cover is worse than none - so the query gives instead, and a last pass takes an
  entry carrying the whole name plus words of its own only when exactly one does.
- **Game Health can now find a game it only knew by its save folder.** Locating the executable also
  settles which folder the game is installed in, so the emulator setup, the Uplay layer and the
  crack loader are checked instead of skipped as "not installed". A folder that holds a whole
  collection (a library root, `steamapps\common`, a drive root) is never taken for one game.
- **A repair no longer leaves a stale report on screen.** Repairs that write files now have the
  library re-read before the report is painted again, so the panel tells the truth without a manual
  refresh. Choosing the executable re-runs the report on the spot instead of jumping to another tab.
- **The game uninstaller runs with its own window again.** A silent uninstall gave no sign of
  progress and no way to answer a prompt, so one that stalled looked exactly like one that did
  nothing. An uninstaller that requires administrator is now started through Windows itself, with
  the UAC prompt, instead of failing outright; a dismissed prompt is treated as a decision, not an
  error.
- **The "Repair games" button no longer wraps onto two lines.** The row beside it already says which
  games are repaired, so the button keeps the short verb in every language.
- **Every "Copy" button copies again.** The Steam AppID, the Ubisoft product ID, the achievement
  data paths and the Game Health technical details all silently did nothing on the new Chromium
  runtime, which stopped letting the window reach the clipboard directly. The tick that follows now
  waits for the answer: another program can hold the clipboard open, and a button that ticks anyway
  teaches you to paste something that was never copied.
- **A save folder that cannot be read says why.** A locked or corrupt achievement file was reported
  as "no achievement file found" in that folder, which sent people looking for a file that was
  sitting right there. The real reason is now named.
- **A failed Xbox sign-in is no longer silent about it.** A session that could not be written to disk
  signed you out again at the next launch with nothing anywhere to explain it.

### Performance

- **A scan no longer signs in to Steam to look up a game nobody asked about.** Warming the app-list
  cache went through a full lookup of appid 753, and since Steam retired that list the lookup always
  missed and fell through to a Steam client sign-in and two store requests whose answer was thrown
  away - once per name it had to resolve, on the critical path of every scan. On a cold start that
  step took 9 s; it now takes under half a second.
- **A refresh no longer waits on the network for every game it already knows.** A library of a
  hundred owned games asked Epic who was signed in, read a second copy of every schema and queried
  each game's unlock state, one at a time: ninety seconds of a scan. The account is asked once, a
  schema is read once, and a known unlock state is served from disk and refreshed behind the scan.
- **A cover already on disk is read where it is needed.** Asking the main process for each one put a
  round trip per tile on the thread already serving every icon, and a background that had been
  blurred once was blurred again on every scan.
- **A launch that changed nothing no longer rebuilds the library.** Every start walked every game
  folder and reloaded every game, six to fifty seconds of disk and network, to arrive at the list it
  had shown the moment before. The app now remembers the folders and unlock files the last scan read,
  and when none of them has moved it serves that library straight away - the same 155 games were
  ready in 0.3 s instead of 6.5 s. Anything installed, removed or unlocked while the app was closed
  still triggers a real scan, as does a manual refresh, a new version, or a library older than six
  hours.
- **The window opens before the rest of the startup work.** The login-item sync and the stale-monitor
  sweep ran first and the window queued behind them; they now run while it loads.
- **The scan's search and download engines load only when a scan needs them.** They were pulled in
  with the parsers at page load - about eighty files read for work a reused library never does.
- **The window is on screen more than twice as fast.** The startup path had never been measured past
  the point where the window already existed, and four things were hiding in front of it: the
  updater was read in full before anything opened, so was the whole achievement parser, the sweep
  for leftover monitors blocked on a `netstat` call that can take over a second, and the window then
  asked for its own settings over that blocked channel. Each of them now happens when it is needed,
  or beside the window instead of in front of it. Measured on a cold profile, 1.5 s to 0.6 s, and
  the work the main process does before it can open a window went from 3 s to under 0.1 s.
- **The parser loads 104 files where it loaded 260.** The hashing and XML libraries, like the search
  and download engines before them, are read when something actually parses a game. The zip readers
  behind theme and preset import went the same way.

## 3.10.3 - 2026-08-28

### Improved

- **The antivirus alert is announced before it happens, not explained after.** Automatic repair
  writes emulator files into game folders during a scan, so the alert that follows arrives with
  nothing on screen to connect it to a setting switched on days earlier. Turning the setting on now
  says exactly that first, and offers to allow the folder in Windows Defender before anything is
  written. If it was already on, the same thing is said once, the first time it is about to act,
  with the exclusion and the off switch beside it. A quarantine hit during an automatic repair is
  also reported now: only the downloaded Goldberg package used to be, so a blocked Ubisoft loader
  failed in silence.
- **Nothing is written, or announced, behind a hidden window.** AW Next spends most of its life in
  the tray, where a dialog is one nobody can see and an answer that never comes. Automatic repair now
  waits for the window to be open before it says anything or writes anything, rather than stalling on
  a modal nobody can answer, or repairing games unannounced.

### Website & Docs

- **The antivirus false positive is explained where people look for it.** The README, the FAQ and
  Troubleshooting now say plainly what gets flagged and why, what triggers it, that nothing is
  written unless you asked, what an exclusion does and does not cover, and how to check the files
  yourself.

## 3.10.2 - 2026-08-27

### Added

- **Ubisoft games that never ask for their achievements can be unblocked.** The loader answers the
  game's session request from an ini key it leaves empty, and several titles read that emptiness as
  "signed out" and stop calling the achievement API at all, so the setup looks perfect and records
  nothing. AW Next now offers a placeholder session, only when the loader log shows the game asked
  for nothing, and offers to take it back out if that did not change anything.
- **A game's own icon is used when it is a good one.** An executable carrying a real 256px icon, the
  picture Windows paints for it on the desktop, now provides the game's logo ahead of anything looked
  up. It also works for games with no store artwork at all, which used to be exactly the ones left
  with an empty square.

### Fixed

- **Game logos came back empty.** A lint pass left a block comment open, which turned the two
  declarations below it into prose. Every square logo went with them: the page header, the
  notification card, the overlay and the test notification.
- **The Steam parser threw whenever it ran outside the window.** Five lookups reached for a channel
  that only exists in the renderer, so from anywhere else they failed with an unreadable type error,
  once per game.
- **The offline achievements fix was offered on games that cannot use it.** The check matched a name
  the loader exports rather than the setting itself, so older Ubisoft loaders, which have no such
  setting, were given a line that did nothing and were then blamed for it forever. The line is now
  taken back out on sight.
- **A repair stopped at the emulator's door.** The loader reads the achievement list once, to create
  its own copy, and skips it on every later launch. A repair could rewrite that list, a language
  change or achievements added by a game update, and the game would go on showing the old one. The
  copy is now brought in line, keeping every unlock.
- **Reading a save file rewrote it in memory.** Both SSE parsers reversed a four-byte slice, which is
  a view over the same bytes, so a second parse of the same buffer read every CRC and unlock time
  byte-swapped.
- **Four Watchdog listeners bound to nothing.** A callback parameter in `watchdog.js` shadowed the
  monitor module it shares a name with.

### Improved

- **An antivirus is named as an antivirus.** These loaders replace a game's store library, which is
  what detection engines look for, and Windows Defender takes every copy at once. That now gets the
  explanation, an offer to allow the folder in Defender and a button to put the files back, instead
  of a file picker asking for a package you never had.
- **The health buttons say what they do.** "Uplay R1/R2" named a loader generation and meant nothing
  to whoever was reading it; the generation stays in Technical details. The offline achievements row
  offers enable or disable from what is actually on disk, and reads "launch the game once" rather
  than judging a fix that has not run yet.
- **The loader log setting says what turning it off costs.** It names the two things that stop
  working without it and states that the file is capped, so nobody switches it off over its size.
  The loader appends to that file without ever rotating it; AW Next now caps it.
- **oxlint runs on every push and after every edit.** It was installed and nothing ran it. The
  curated rules found the two save-file and Watchdog bugs above, an uncleared timer in the hotkey
  recorder, and dead code across the app; every silenced rule now carries the reason it is off.

## 3.10.1 - 2026-08-27

### Added

- **Many more Ubisoft games can be set up.** Titles from before 2019 call the older Uplay R1 API and
  can never load an R2 loader, so Assassin's Creed Origins, Odyssey, Unity, Rogue and Black Flag, the
  Far Cry and Watch Dogs entries of that era and the South Park games could not be repaired at all.
  AW Next now reads which generation a game asks for, ships the matching loader and watches its save
  folder, including games that resolve the loader at runtime. Titles whose achievement names carry no
  objective number - Brawlhalla, The Crew 2, ZOMBI, Champions of Anteria, Roller Champions and the
  Ubisoft-published indies - are matched by title against Ubisoft's own public achievement data
  instead of being refused outright.
- **Games for Windows LIVE games report their achievements.** A GFWL title running XLiveLessNess kept
  its unlocks in a profile AW Next could not read, so the whole era was invisible. Those profiles are
  now read, and the achievement list, its texts and its icons come out of the game's own executable,
  so nothing has to be downloaded. The Watchdog watches them too and raises live notifications.
- **FINAL FANTASY VII (2013) is read.** That re-release predates Steamworks achievements and keeps its
  36 unlocks in an 8-byte bitfield beside its saves, found in Documents without adding the folder by
  hand.
- **Every theme can be edited and saved as your own.** Selecting any theme - a built-in palette, one
  you saved, one somebody sent you - opens the editor on its colours. **Save theme** beside the name
  field keeps it: the same name updates that theme, a new one creates a second and leaves the first
  alone.
- **Smart Find reads your launchers.** It now also offers the folder the Epic manifests, the GOG
  Galaxy and Ubisoft Connect registry entries and the Xbox games pointer already name, so a library
  called `D:\Epic Games` is found without scanning. Nothing is added without your approval.
- **Update progress in the title bar, with a Cancel.** A chip beside the Watchdog indicator shows the
  download percentage, then that the update is ready, then that it is installing - and carries a
  Cancel while the file is downloading.

### Improved

- **The list of Ubisoft games updates itself, and a game missing from it can still be paired.**
  Ubisoft's public catalogue and the community id list are now read and cached, the file shipped
  inside AW Next staying as a starting point. A game neither names is matched to its Steam release
  only when a single Steam game carries the same title: a spelling slip still resolves, while
  Assassin's Creed is never taken for Assassin's Creed II, nor Rainbow Six for Siege. Measured
  against the 274 pairings the shipped list covers: 217 found, none wrong. Failing that, the product
  number the game itself hands the loader is read back from the loader's log and remembered per
  installation.
- **Diagnose says why a valid-looking setup records nothing.** A game that never asks the emulator to
  unlock anything and one that asks with an objective number the schema does not carry used to look
  identical. The loader's log is the only record of which it is, so it is on by default, has its own
  settings row, and Diagnose reads both loader generations and names the missing numbers.
- **A game served by ALI213, OnlineFix or the like is named after it, instead of "Goldberg".** That
  word named a shape on disk, so every emulator producing that shape was reported under it (ZOMBI was
  shown as GBE Fork while its own dll says ALI213). The shape still decides where saves are read
  from; the emulator's name is carried alongside it and is what the reports show.
- **A game already served by another emulator is left alone.** A Ubisoft game sold on Steam ships both
  layers, so a Uplay loader lying in the folder no longer means the Uplay layer serves its
  achievements: Game health used to say "achievement list missing" and offer to install a loader over
  a game that already worked. AW Next also stops writing Goldberg settings beside ALI213, OnlineFix,
  TENOKE, SmartSteamEmu and the rest, whose empty achievement list then read as a fault; a folder it
  left behind is taken back when everything in it is its own and holds nothing. Both refusals now
  name the emulator that is the reason.
- **A repair package the antivirus quarantined says so, and offers a way out.** Steam emulators are
  flagged by most engines, and a package removed between being downloaded and being read surfaced as
  a temporary file name and nothing else. A window now explains what happened, states that the file
  is safe, names the GSE Fork repository it came from, and where Windows Defender is the one
  blocking, adds the exclusion and retries. The automatic repair reaches the same window instead of
  failing silently in a log.
- The theme editor's **Reset** puts back the theme you are editing, and a built-in can be exported
  once you have given it a name of your own.
- **Emulator data folders are resolved instead of assumed.** RPCS3 follows `vfs.yml`, a portable
  install and `RPCS3_CONFIG_DIR`; ShadPS4 is recognised from the emulator, its `user` folder or
  `game_data`; Xenia follows `storage_root` / `content_root`. A relocated folder can be added
  directly, with no emulator executable near it.
- **Installing an update no longer looks like a crash.** The app says it is installing in the title
  bar, the tray and the taskbar before it closes, and the installer runs with its own progress
  window instead of nothing at all.
- **The preset designer is one column with a pinned preview.** The popup stays on screen while the
  controls scroll under it, eight fine-tuning properties moved behind the **Advanced** disclosure
  their group already had, and the jump chips are gone.
- **Compare draws all four states two by two** and follows the Normal/Rare/100%/Progress switch,
  which previously did nothing in that view.
- The Settings window grows with a large display instead of staying pinned at 1040x590, and the
  theme rows show each layer's full explanation rather than an ellipsis.
- **The dot beside a game's name reports its health**, not whether one file is on disk: green when
  the achievements look healthy, amber when something is worth a look, red when they are not being
  tracked at all. Its tooltip names the button that opens Game health, and opening that panel
  corrects the dot with the full report.
- The designer's **Create the preset** row has its own room under the last group of controls, and
  the messages that only describe what the controls now show ("Based on Poster", a random design)
  are no longer reported in the green reserved for something that was actually saved.
- Five built-in palettes were removed - Cyberpunk, Ember, Hacker, Burgundy and Champagne - leaving
  thirteen. Three had barely readable text and two duplicated better palettes; anything using one
  falls back to Steam Blue.

### Fixed

- **The update chip stops saying "Checking..." when there is nothing to install.** Being already
  up to date is the one answer the updater follows with no further event, so the title bar sat on
  the checking state until the next restart.
- **The Epic request no longer carries a body on a GET.** The key was passed as undefined rather
  than left out, which some fetch implementations refuse outright instead of ignoring.
- **A whole game no longer shows as 100% complete on its first launch.** Some shipped schemas declare
  a minimum and a maximum of 1 on every row, so the emulator writes "1 / 1" for achievements nobody
  earned. The overlay now reads a maximum of 1 as plain locked/unlocked, like the list and the toast.
- **Epic fallback schemas are described, and in your language.** The direct Epic request asked for
  English and read only the locked texts, leaving titles that ship the unlocked half with blank
  descriptions. It now asks in the language AW Next is set to and takes whichever half is filled.
- **The emulator data generator can no longer hang a scan.** A run that reached Steam and then went
  silent held its whole budget; a second budget ends a run that has said nothing at all, killing the
  process tree rather than the launcher in front of it.
- **A connected Steam account stays connected.** The access token Steam hands out lasts a day, so
  Settings reported the account disconnected every morning and asked for the password again. AW Next
  now keeps the long-lived refresh token and mints a new access token silently, with no window and no
  sign-in; only a refusal from Steam counts as disconnected.
- **Global rarity percentages come back.** Valve's percentage endpoint intermittently answers with an
  empty list, which left the toast and the game page with no rarity at all. The request is retried in
  the spelling that does answer before an empty reply is believed.
- **Ubisoft games whose Steam achievements are numbered `001`, `002`, ... now record their unlocks.**
  The Uplay loader rebuilds every key from the objective number with no leading zeros, so those
  setups sat at 0% forever while reporting themselves valid, in the app and in the Watchdog alike:
  Assassin's Creed Origins and Odyssey, both South Park games, Starlink, Transference and Trials of
  the Blood Dragon. Unlocks already recorded are picked up on the next scan, and re-applying a fix
  that changes the keys lets the emulator rebuild its save. The convention this rests on, that the
  number ending a Steam achievement name is the Ubisoft objective id, was checked against Ubisoft's
  own data on 409 achievements across eight titles, agreeing on all of them.
- **A repaired Ubisoft game records its unlocks, and looks tracked while doing it.** The fix redirects
  achievements into the folder the Steam emulators use, which made AW Next read them as Steam unlocks:
  every key missed the achievement list and the game stayed at 0% (Assassin's Creed Origins reported
  67 saved achievements it could not place). The same confusion made Game health call a working Uplay
  setup "no emulator here", and the tile's status dot ask for a `steam_api.dll` a Ubisoft game never
  has. All three now read the loader and its config instead.
- **The folders that actually hold unlocks are watched.** An ALI213 game raised no live notification,
  because those emulators write either `Achievements.Bin` or `Achievements.ini` and only the first was
  watched, and they keep unlocks inside the game's own folder rather than under `%APPDATA%`. The game
  libraries are now searched for those configs, a folder being proposed only when its config names
  the game it stands in for, and the R1 loader's save folder joined the scan. On the machine this was
  found on it picked up ZOMBI and eight Jackbox packs.
- **Ubisoft Connect's achievement cache is found again.** AW Next looked under one fixed
  `%ProgramData%` path while the launcher keeps the cache in its own install folder, now located
  through the registry with the old paths as fallbacks.
- **A repack folder named after the site it came from is identified again.** A trailing domain such as
  `... v1.52 RexaGames.com` was kept as part of the title, leaving the game with its folder name, no
  artwork and no store page. Folder names are also matched against the Steam spelling of a title, not
  only the Uplay one.
- **Ubisoft games with no Steam release appear under their own identity**, with Ubisoft's boxart,
  instead of a card named "null": their missing Steam ID is recorded as empty, which the scan read as
  if it were an ID. Rayman 3, the four Settlers History Editions, Might & Magic VIII and IX, Prince
  of Persia, the Discovery Tours and 30 others were affected.
- **The launch executable is found for repacks and for Ubisoft installs.** A patched copy in a
  `Crack`/`NoDVD`/`Таблетка` folder counted as a rival candidate, a bundled
  `UbisoftConnectInstaller.exe`, `VC_redist.x64.exe` or `7za.exe` counted as a game, and an
  unconfirmed path from an earlier scan blocked detection from running again. The stored candidate
  list also survived rule changes, so a shipped fix did nothing for an already scanned folder.
- **A game sitting directly in a library folder is no longer anchored on that folder.** Identified
  only by an emulator config, AW Next walked up one level looking for the real game root, and the
  check for "does this look like a game folder" answered with the first other game in the library, so
  every folder-based repair aimed at that game's files (seen on ZOMBI). The same question anchored a
  game whose emulator sits in Binaries/Win64 on its engine folder; both now climb by folder name, and
  Unity's "<Game>_Data" counts as engine internals. The game also stops appearing twice, since the
  crack loader's own config states the Steam ID it stands in for.
- **A Steam application or tool is no longer counted as a game.** DSX, Lossless Scaling, Wallpaper
  Engine and SteamVR sit in the library like any game you own, so starting one recorded playtime it
  never earned and left AW Next believing a game was running all session. Steam's own local catalogue
  is asked what an appid actually is.
- A tall preset and the Compare view are no longer cut off: the preview now fits in height as well
  as width, and takes the height the design actually needs.
- **The Screen view shows the whole display.** The mock screen was drawn as wide as the stage, which
  made it far taller than the stage can be, so its top and bottom edges - the ones the position
  picker exists for - were clipped away and a popup anchored top or bottom simply did not appear.
  The display is now sized to fit, and the stage is taken in with it - same size, no padding - rather
  than sitting in a band of transparency checker that framed a screen instead of showing one.
- **The blurred band at the bottom of Settings is gone.** It was meant to keep a card sliver from
  landing mid-badge at the bottom edge; what it actually did was leave the last line of the pane out
  of focus for no visible reason. The band under the pinned headers at the top stays.
- The preset designer would not scroll with the pointer over the bottom of the card, because the
  wheel handler claimed every row carrying its layout class.
- Deleting a theme left it in the picker and needed a second click; the list is now read back after
  the folder is removed.
- An imported theme never survived a restart - the settings validator did not know about imported
  themes and rewrote the choice back to Steam Blue every start.
- Poster's white text over a photograph is readable: the picture gives way instead of the type
  carrying a 1px outline.
- **Translation fixes across nineteen languages.** "Simple" and "Advanced" were still the English
  words in seventeen locales, the first-run guide carried machine-translation errors (Italian
  *Vicino* and Japanese 近い for Close, Spanish *como funciona*, Simplified Chinese 轮廓 for
  Profile), Czech, Slovak, Ukrainian and Turkish read "playtime" as media playback, and the Smart
  Find explanation was stale in seventeen files. French, German, Spanish, Czech and Portuguese also
  each mixed two levels of formality; each file now keeps one.
- Portuguese said *conquistas* in twenty-one places and *proezas* everywhere else; German said both
  *Theme* and *Design* for the same feature; Czech and Slovak said *achievement* in forty-five places
  and *úspěch* / *úspech* in the rest, including the label at the top of the window. Each now uses one
  term throughout, and the Polish website says *presety* like the Polish app rather than *zestawy*.
- Four Slovak strings were written in Czech (*Vzácný* rather than *Vzácny*), one of them the wording
  of every rare-unlock notification.
- **The websocket broadcast listens on `127.0.0.1` again.** The Settings row is labelled
  `Websocket @localhost:8082` and the guides promised the local machine, but the listener was given
  no host at all, which in Node means every interface - so the feed was readable, unauthenticated,
  by anything on the network that Windows Firewall let through. It carries game and achievement
  names.
- The installer no longer carries the repository's own development helpers - the patch-package
  sources, the one-line launcher and the local agent tooling were all being packed into `app.asar`.
- **HDR souvenirs no longer blow out.** Roll-off now happens in perceptual space and starts just
  below ordinary white, so the desktop and game UI pass through untouched; a real HDR capture goes
  from about 10% pure white to 0.1%, keeping fourteen distinguishable levels above white where it
  had one.

### Performance

- **The first scan after a launch is as fast as the ones after it.** Where a game's schema sits on
  disk (a folder walk, up to three seconds per game) and which AppID a title resolves to (five to
  twelve seconds of the scan) were remembered in memory only and paid for again on every start. Both
  are now kept on disk, an oversized install can no longer hold the walk, and a manual refresh still
  forgets them. The progress bar sweeps while the Steam ownership call runs, and that call gives up
  after fifteen seconds rather than holding the library forever.
- **AW Next costs less while it sits in the tray.** Hiding the window left 211 MB resident across the
  app, the GPU process and the network service until Windows needed the RAM badly enough to take it;
  those working sets are now emptied on the way into idle, once per transition and never on a timer.
  The overlay hotkey no longer keeps a PowerShell host alive for the whole session, and the Steam
  achievement-group cache keeps its 300 most recent games instead of growing all session.
- **The background library scan waits for you to stop playing.** It loads the whole achievement engine
  into the tray process and walked every library folder mid-game every fifteen minutes, for work
  nobody was waiting for. It now holds while a game is running and resumes shortly after it exits,
  with a ceiling of about two hours so a background process mistaken for a game cannot suspend
  discovery silently.
- A screenshot souvenir is written about 1.6x faster (1440p: ~570 ms against ~920). The PNG no
  longer carries an alpha channel a screenshot never uses, and the compression level was measured
  rather than left at the library default.

### Website & Docs

- The Ubisoft/Uplay settings section, its dialogs and the documentation name both loader generations
  instead of R2 alone, with the new logging switch translated in all 28 bundled languages. The Uplay
  page covers both generations, states how an achievement key is rebuilt from the objective ID, and
  names the loader's own `upc_r2.log` / `upc_r1.log` beside the DLL. Save paths, key prefixes and
  architectures stay decisions AW Next makes from the install.
- The home page has a **Themes** section that repaints a live sample in ten of the built-in palettes, and the
  site is now fully translated into nine languages - Italian, Polish and Japanese joining French,
  German, Spanish, Portuguese (Brazil), Russian and Simplified Chinese.
- The Sources grid shows each platform's own mark, drawn as a mask in the accent colour, instead of
  two-letter abbreviations.
- **Sending a preset or a theme is a form you finish, not a file you drop.** The package fills in
  the name, description, tags and credit as soon as you choose it; only the name is required, and
  nothing leaves the browser until you press Publish.
- A theme is photographed on a fixed backdrop in a rounded window, so a see-through theme no longer
  renders as a washed-out card. The gallery card and the Settings preview are the same picture.
- The two gallery guides became one page, **The community galleries**, and "Where your data lives"
  was rewritten against what the app actually writes.
- Fixed a doubled focus ring on the submission forms and a squeezed Download button in the mobile
  menu.
- **The changelog was rebuilt from the git history**, from 3.0.0 to here, at one to three sentences
  per entry instead of paragraph-length ones. It is a third of its former size, 3.0.4 is no longer
  missing, and the categories are Added / Improved / Fixed / Compatibility / Performance /
  Website & Docs.
- The nine Settings screenshots were retaken against the current app: they were still showing
  version 3.9.2 and predated the theme editor and the designer work.
- The guides were checked against the running app: the Steam account connection, the ownership
  badges, per-game notification appearance, emulator data-folder resolution, the update chip and the
  theme editor's Save were documented, and "Where your data lives" gained a **What leaves this PC**
  table.
- The locale linter gained three rules: a word translated under one key and left in English under
  another, English prose in a locale that does not use the Latin alphabet, and a bundled language
  missing from `steam.json`. The guides bar drops its brand word on a phone so its five links fit.

## 3.10.0 - 2026-08-23

### Added

- **A theme is one portable file.** Settings, Theme gained Import and Export: an `.awtheme` carries
  the colours, gradients, effect settings and any background image. Import shows the app drawn with
  that theme before installing anything, and the file holds no stylesheet, markup or script.
- **A community theme gallery**, at
  [gallery/themes](https://shirowwww.github.io/Achievement-Watcher-Next/gallery/themes/). Each entry
  is one `.awtheme`, and the picture on the card is rendered from the theme rather than sent by the
  submitter. It ships with Slate Mint and Paper Ink.
- **Each game can use its own notification appearance.** The per-game tools panel overrides the
  preset, position, sound and scale independently, each defaulting to the global value, with the
  same test previews as the main notification settings.
- **An optional Steam account connection.** Connecting shows your real library, Steam Family
  included, and can hide games you no longer own. Installed and Family games are never hidden, so an
  outage or an expired token cannot empty the library.
- **Ten more interface languages, bringing the bundled set to 28.** Korean, Traditional Chinese,
  Dutch, Swedish, Danish, Norwegian, Finnish, Greek, Indonesian and Vietnamese, each using the
  vocabulary its own Steam client uses, with controller wording and Intl formats to match.
- **RPCS3 trophies now raise live notifications.** The tracker watches each trophy set's state file
  under the saved RPCS3 folders, with a baseline so an existing profile does not replay its whole
  back catalogue.
- **Steam Achievement Notifier themes can be imported.** Settings, Presets reads a `.san` file (or an
  unpacked `usertheme.json`) and converts it into an ordinary editable preset. Nothing in the file is
  executed, and whatever could not be carried over is listed by name.
- **HDR screenshot souvenirs.** When HDR is active on the primary display, a one-shot Windows
  Graphics Capture helper reads an FP16 frame and tone-maps it to a normal sRGB PNG. Automatic / Off,
  with every failure falling back to the standard capture.
- **Six library views**: landscape cards, portrait covers, compact variants of both, a list, and a
  details table with achievement count, latest unlock, last session and playtime. The choice is
  saved and every view keeps the same cards, filters and menu.
- **The Play button on game tiles can be hidden**, without leaving a gap; the right-click Launch
  game action stays.
- **A badge for a game confirmed bought on an official store** - Steam, GOG Galaxy, Ubisoft Connect,
  Epic or EA - beside the existing Steam Family and "no longer in your library" badges.
- **Game Health repairs compatible Uplay R2 setups directly**, with the resolved mapping, loader
  capabilities, architecture and exact issue codes in its technical report.
- **An unmapped Uplay R2 game can be linked to its Steam release.** Automatic catalogue resolution is
  tried first; ranked matches and a local `steam_appid.txt` remain confirmation-only, and a validated
  manual choice is remembered.
- **Uplay R2 repair is self-contained.** Its four loader DLLs ship as app resources with a recovery
  archive, and the private cache accepts newer user-selected DLLs after a PE architecture and
  capability check.
- Settings splits **Steam / GBE Fork** and **Ubisoft / Uplay R2** under Emulators, the Uplay view
  keeping package status, DLL import/restore and one confirmed repair action.
- The preset designer gained a control filter, a jump chip per group, undo/redo over whole designs
  (Ctrl+Z / Ctrl+Y), renaming, background textures, icon shapes, an exit curve, a state tint, your
  own picture as a background, a text outline, a pulsing glow and six more starting points.
- The achievement page shows the game's real square logo, sourced from the community icon set or cut
  from the artwork the game has, instead of Steam's 32x32 clienticon.
- Settings, Help gained a row of links to the guides, the FAQ, troubleshooting, the issue tracker
  and the latest release.

### Compatibility

- **More Steam-compatible layouts, read from evidence rather than guesswork.** RAZOR1911's plain-text
  save (`%APPDATA%\.1911\<appid>\achievement`) is a new source, watched live; flat EMPRESS saves
  under `%APPDATA%\EMPRESS\remote\<appid>` are found; a GBE setup that renames its save root through
  `saves_folder_name` is followed.
- **Artwork the game already has on disk is used before the network** (#38), for the achievement
  list, the notification card and the overlay alike, so a machine that cannot reach the Steam CDN no
  longer shows a page of spinners.
- **Nemirtingas Epic and Galaxy saves are watched live again.** Both watch entries carried a literal
  `*/*/` glob that never exists on disk, so both were silently dropped at startup.
- **A DARKSiDERS, Hoodlum or Skidrow game configured with `UserDataFolder=mydocs` no longer breaks
  its whole folder scan** - that branch called a helper that was never imported.
- Live notifications decode the same save formats the scan does: RLD!'s hex unlock time, CreamAPI's
  truncated timestamps, and a locked entry whose time is the string "0".
- Uplay R2 INIs receive supported locale codes (`fr-FR`, `es-MX`) instead of Steam language ids.

### Fixed

- **Slovak users read English achievement titles from every official source.** Slovak was bundled as
  an interface language but missing from the language table of all five official sources and from the
  Watchdog's copy of the Steam list. Every bundled language is now checked by the locale linter.
- **The Watchdog announced achievements with wording the app had abandoned.** Its hand-maintained
  copy of the notification strings is generated from the locale files now, and the suite compares its
  content rather than only its keys.
- **Played time was shown in English to Simplified Chinese and Brazilian Portuguese users**, because
  the derived language tag was not one the duration library recognised. Durations, dates, counts and
  percentages now come from the platform's own `Intl`.
- The rarity colour labels in the designer were upside down - bronze was "Scarce", silver
  "Uncommon" - in English and in every language.
- **The preset designer's live preview drew an empty card**: one of the two script hashes its
  content policy pins had gone stale, so the engine was refused silently.
- **A game with no achievements, or one that is not installed, is no longer hidden.** Fifteen owned
  games were found on every scan and then dropped; they now appear labelled "No achievements".
- **Owned and installed Steam games no longer have to be played to appear.** The source read only
  per-game statistics files, which exist once a game has reported statistics - 59 apps hidden on one
  library. Installed games and the account's registry entries are read too, filtered against Steam's
  local catalogue so DLC, demos and tools stay out.
- **Artwork stored as a schema token** ("header.jpg", a bare content hash, or a hashed
  `store_item_assets` path) is resolved through the CDN list instead of being handed to a download
  that cannot succeed - which is what left most Goldberg entries with a blank tile.
- Covers no longer appear in the wrong shape: a tile waits for art of its own orientation and falls
  back to the other only when no source has any.
- "Could not fetch artwork" is shown only when a source really could not be reached, and a cover
  that failed during a momentary outage is retried on the next pass instead of being remembered as
  missing for the session.
- With no connection the library is the same as with one: Steam games no longer disappear because
  the profile-visibility check could not run (51 of 207 games on one offline scan), and the chosen
  Steam account is not reset to None when the account list cannot be fetched.
- Steam's product info can stop answering without failing, holding every scan worker to its 30-second
  deadline; it is now bounded and skipped for a few minutes once it goes quiet.
- Uplay R2 no longer picks a 64-bit loader without evidence, official Ubisoft Connect games are no
  longer mistaken for emulated installs, repairs configure every runtime directory, and re-applying
  one asks first and keeps the previous files.
- The library scan no longer re-seeds and re-deletes the same playtime rows forever when two games
  resolve to the same executable name.
- Sixty em and en dashes across the locale files became plain hyphens, and the linter rejects new
  ones. Steam's language list was missing Indonesian and had the wrong Web API code for Vietnamese.

### Performance

- The library paints its last complete local state first, then replaces changed games as the bounded
  fresh scan finishes.
- Scans read each directory once and remember an install folder's executable search until that folder
  changes, instead of re-walking trees that can hold tens of thousands of folders.
- The background new-game check compares folder timestamps first and only runs a real discovery when
  something moved, so an idle library no longer pays a full scan every few minutes.
- Cover downloads and decoding begin near the viewport, the game index is written once per scan
  rather than once per game, and controller polling starts only when a controller reports itself.
- A cold-cache scan is much quieter: games with no SteamDB cover are not looked up again every scan,
  a store rate limit no longer fails the whole metadata resolution, and a scan with no connection
  stops after proving the Steam hosts unreachable.

### Website & Docs

- **A website, not just a documentation folder.**
  [The project page](https://shirowwww.github.io/Achievement-Watcher-Next/) opens on a home page with
  the download, the features, every source, the presets and the guides, in the app's palette and with
  its own light and dark themes. The notification popups on it are live presets rendered from the
  same files.
- **A community preset gallery**, at
  [gallery](https://shirowwww.github.io/Achievement-Watcher-Next/gallery/). Every submission is
  validated by the app's own package reader; it ships with Blueprint and Ticket. SAN themes are
  deliberately not listed, since they are shared privately and not licensed for redistribution.
- The gallery takes submissions directly, shows how often a preset has been taken, and falls back to
  a listing published beside it when the service cannot be reached.
- The gallery server no longer leaks a path, a stack or an internal code in an error, keeps query
  strings out of request logs, and hardened its admin token and its content policy.
- The site shipped in six languages beside English; the guides moved to `README.html` and gained a
  bar linking them back to the rest of the site.

## 3.9.2 - 2026-08-20

### Added

- **A wedged Watchdog monitor is detected.** The monitor pings the app over its own IPC channel every
  five seconds, and the title bar shows running, starting, unresponsive or stopped - a pipe probe
  only ever proved the process still existed.
- Clicking an achievement toast lands on that achievement's row, scrolling to it and flashing it.
- The cover picker keeps the schema's default cover as a tile once a per-game override is set.

### Fixed

- **Autoscroll on a game page is smooth again.** The 3.9.1 fix charged a per-row viewport test on
  every frame, which cost more than the repaint it removed (60fps to ~48 on a 400-row list). The rare
  halos are simply paused while the list moves instead.
- **A portable release with no emulator config is discovered** (#32). The save tree is the anchor
  now, so `Steam\RUNE\<appid>` is enough; a refused folder also says which kind it is and what was
  checked, including recognising an EA app release.
- **The Steam API check bypass no longer fires on games that do not need it.** Without a SteamStub
  re-check to absorb the redirect it landed on the game's real runtime load, so Steam's own "no
  license" prompt won and achievements silently stopped.
- Icon downloads during a repair or a background re-check try the same CDN mirrors as a normal fetch,
  instead of giving up on a raw URL that routinely 404s for a new appid.
- RLD! saves that record an unlock through `Time` alone are decoded correctly, instead of every
  achievement reading as locked.
- A Goldberg save no longer loses progress to its own unwritten twin folder: whichever of the two
  pre-created roots holds `achievements.json` is kept.

## 3.9.1 - 2026-08-18

A bug-fix release for the field reports that followed 3.9.0. The theme is the same in all of them:
metadata lookups run over the network, they are allowed to fail, and nothing that fails there may
decide what your library contains.

### Added

- **Export every log as one zip**, from Settings, Advanced, Diagnostics.
- Custom theme layers gained an opacity control, so a background image can be dimmed rather than
  replaced.
- A game whose executable needs administrator rights is retried through the Windows shell with the
  elevation prompt instead of failing with a bare access-denied.

### Fixed

- **The library is a function of what is on disk again, not of how the network behaved during the
  scan** (#33). A game whose metadata lookup timed out was dropped entirely; the SteamDB launch
  scrape that caused those timeouts now runs detached, and a game is listed from what is known
  locally either way.
- **A game is no longer listed by its numeric appid while its artwork resolves correctly** (#34).
  The app-list response, the schema cache and the install folder's own name are all asked before
  falling back to the id, and a nameless record is never written to the cache.
- **An update could download on every check and never install itself.** The hold-back for a running
  game did not distinguish an update the user had just accepted, and a permanently resident Steam app
  is a running game forever. An explicitly requested update now installs regardless, and one genuinely
  held back says so.
- **A windowed game could lose its notification.** The "only notify if the game is running" guard
  filtered on `STATUS eq RUNNING`, and Windows reports an ordinary console-session process as
  `Unknown`; both paths now simply ask whether the process exists.
- **Portable and repack releases that keep their save data inside the game folder are discovered**
  (#32), and a Goldberg setup that redirects its save path into the game folder is followed rather
  than read as a permanent 0%.
- **Changing a setting no longer tears the achievement watchers down repeatedly.** Settings autosave
  on every keystroke, and each write of `options.ini` triggered a full Watchdog restart; a burst is
  now folded into one.
- Middle-button autoscroll stutter (#35), a discovered AppID that never produces a tile re-triggering
  a full refresh forever, and the playtime monitor not seeing a detected process's executable path.
- Two log lines that read like failures now read like the ordinary states they describe: GOG Galaxy
  not being installed, and every Steam account on the machine being private.
- Game Health's data repair writes to the folder its own diagnosis resolved, no longer keeps a file
  whose achievement names are blank, and can fill in empty descriptions.

### Performance

- **The tray daemon is about 15x cheaper to leave running.** Playtime tracking spawned `tasklist.exe`
  every three seconds (~440 ms of work each); the same snapshot now comes from the Win32 ToolHelp API
  through koffi in about 6 ms. Measured idle with no window: 7.0% of a core down to 0.4%.
- **"Choose another cover" opens in about half a second and offers up to 48 covers** instead of 8.
  The instant sources paint it and SteamDB appends when it arrives; tiles preview SteamGridDB's own
  thumbnail, so only the cover you click is fetched at full size.
- The tray daemon releases its hidden renderer and GPU process after five idle minutes instead of
  holding about 320 MB, and the Watchdog loads its network, scraping and archive dependencies on
  first use rather than at startup.
- A game page with several hundred achievements builds noticeably faster: rows are inserted in one
  pass, and per-row locale, template and icon lookups are done once for the page.
- The launch executable is read from Steam's own product info first, keeping the SteamDB scrape as
  the fallback and remembering an empty result for six hours.

## 3.9.0 - 2026-08-18

Achievement Watcher becomes **Achievement Watcher Next** (**AW Next**): notifications that pick their
own transport, a per-game health report with guided repairs, a rebuilt preset library and designer,
and a Simple interface mode. Existing installs upgrade in place - the executable, AppUserModelID,
shortcuts and autostart entry are unchanged - and user data moves to
`%APPDATA%\Achievement Watcher Next`, imported forward without modifying or deleting the old folders.

### Added

- **Automatic notification delivery**, and the new default: the in-game overlay when it can be seen,
  a Windows notification when it cannot, never both. The choice is made per notification from
  observable signals only, and a saved choice is never rewritten.
- **A Game Health panel for every game**, from the tools button on its tile: one state (*Ready*,
  *Needs attention*, *Not tracking*), the checks behind it, and only the repairs that apply. It also
  reports which transport delivered its last notification, and why.
- **Reset and restore a game's achievements** across every local source in one action. Emulator saves
  and RPCS3's `TROPUSR.DAT` are removed; ShadPS4's `TROP*.XML` and Xenia's `.gpd` are relocked in
  place. Account-held sources are reported as out of reach rather than appearing to work.
- Every reset is backed up first, a file whose backup fails is skipped rather than cleared, and
  **Restore an achievement backup** puts a whole reset back - including AW Next's own unlock record,
  so nothing arrives as a burst of notifications.
- **Simple and Advanced interface modes**, chosen on their own first-run step. Simple folds a niche
  source away only while it is still enabled *and* no game came from it, so it can never hide the one
  control that would explain a missing game.
- **A rebuilt preset library**: nine presets - AW Next, Steam, Epic Games, PlayStation, Xbox, Cover,
  Glass, Arcade and Slim - replacing the previous seventeen. Each has its own composition, renders a
  real 100% completion state, and shows the game's name and rarity.
- **A full Preset Designer** in Settings, Presets: layout, typography, background, corners, shadow and
  glow, motion and timing, the rare and 100% treatments, and a per-preset sound. It previews the real
  notification as a Card, a Compare or a mock Screen from 720p to 4K.
- **Share a preset as a single `.awpreset` file**, carrying its style, images, fonts, designer
  settings, metadata and any hand-imported sound.
- **Manually added games**, from the `+` beside library search: launchable, playtime-tracked, shown as
  **No achievements**, and able to adopt a Steam achievement list later.
- **Open folder** beside the souvenir save folder, creating it first if nothing has been saved yet.

### Improved

- **Per-type preset settings are gone.** Rare and 100% are states a preset paints itself, so a second
  and third preset for them could only disagree with the first. Per-emulator overrides remain.
- All bundled presets render through **one engine**, so a fix to rare tiers, the completion state or
  a long scrolling title lands in all of them at once.
- The bundled preset library is **1.0 MB, down from 10.8 MB**: the removed presets carried megabytes
  of animated GIFs and three copies of the same fonts.
- Notifications sit closer to the screen edge, and every bundled preset is the same width, so
  switching preset no longer moves the popup sideways.
- `Random` is an entry in the sound list rather than a switch beside it, so the list can no longer
  name one sound while another plays.
- Smart Find probes only known save locations, launcher and library conventions, stable emulator data
  folders and shallow emulator binaries.
- Accepted updates install through the existing NSIS package in silent upgrade mode and relaunch
  automatically, without a second confirmation.

### Fixed

- **An overlay notification the app could not display is no longer lost in silence**, and **transport
  selection has a single owner**, so a fallback can never duplicate an unlock. Ten copies of the
  transport rules - two already drifted apart - became one decision taken before anything is sent.
- **Notification popups reach the screen edge they were anchored to.** Placement was measured against
  the work area, so a bottom anchor floated above the taskbar; every anchor is now measured against
  the whole display.
- **Apply emulator fix no longer disappears once a game has a setup** - it hid itself on exactly the
  games that need it most, such as a repack update that wiped `steam_settings`.
- A `steam_appid.txt` naming another game has a repair, shown with both values and confirmed rather
  than applied automatically.
- **Every registry read has a fallback, so a missing native module no longer empties the library.**
  `registry-js` ships as a compiled add-on; without its binary, Steam accounts, Uplay, GreenLuma,
  playtime and the avatar all went quiet with nothing in any log. Reads now fall back to `reg.exe`.
- **A game Steam installed is never listed as a cracked one.** Every Steam game ships
  `steam_api64.dll` and every Source game ships `steam_appid.txt`, so a Steam library inside a watched
  folder handed over its own titles. The scan now asks Steam's own `appmanifest`.
- **A custom cover applies to the shape you chose it in, and shows up immediately.** Portrait and
  landscape hold their own picture, and the stored file is named after its own contents.
- **The Light theme would not stay selected**, because the settings validator carried its own copy of
  the built-in theme names; it also gained real depth, its surfaces having sat within a few percent of
  white.
- **Steam's retired app-list endpoint is asked once, not once per game** - it answers 404 now, and
  every appid in a scan was retrying it.
- Restore points survive the move to the new data folder, an update that is not newer is never
  offered, and source badges come from one anchored table instead of loose string matching.
- Games with no achievement set show **No achievements** instead of `0%`, and are excluded from
  unlocked totals, completed-game counts and average completion.
- Souvenir screenshots no longer overwrite each other within the same second, and a game whose title
  Windows refuses as a folder name no longer loses them silently.
- Localisation: one consistent native achievement term per locale (including **Succès** in French,
  where the Preset picker had been translated as "Thème"), real ellipses and per-language quotation
  marks across some 460 strings, and the machine-translation errors in the first-run guide's buttons.

### Performance

Measured against the installed app's own logs and user data, not synthetic load.

- **The library no longer reloads itself a few minutes after every launch.** New-game detection
  compared discovery against the games on screen, which are different populations by design.
- **Each achievement folder is watched once** instead of twice - seven duplicate recursive watchers on
  a typical install.
- Less blocking work before the window appears: the eleven parser modules sharing `parser.log` no
  longer each re-read it and open their own stream (111-123 ms of startup work down to 21-24 ms).
- **Theme images are reused instead of duplicated** - one library held 22 byte-identical copies of a
  7.3 MB image - and the theme editor no longer re-renders every blurred layer on each autosave
  (~1469 ms per save down to 0.4 ms).

### Website & Docs

- The guides were reorganized around real tasks and published as a browsable documentation site with
  a light/dark toggle, the app's own icon in the tab, and working page navigation.
- A `.awpreset` package is validated whole before anything is written and refused entirely rather than
  part-installed: format and minimum app version, an extension allowlist, and a path gate that rejects
  traversal, absolute paths, drive letters and reserved names. Nothing inside is ever executed.

## 3.8.6 - 2026-08-13

### Added

- **Keyless Steam schemas.** The official `GetGameAchievements` endpoint works without a Web API key
  - hidden descriptions, icons and global rarity included - with an automatic fallback chain to
  SteamHunters, the SteamCommunity page and finally the browser scrape.
- **The Steam Web API key is gone from the app**: the Settings field, the first-run step, the
  Diagnostics row and every keyed fetch path were removed, and legit Steam unlocks now use the public
  profile XML.
- **Settings, Help adapts to your setup.** It shows the current overlay hotkey, controller layout and
  real bindings, notification mode, active theme and a live count of enabled sources, with its guides
  grouped into topic cards and an accent-insensitive search.
- **Clear caches** in Settings, Advanced deletes the updater's downloaded files plus the re-fetchable
  Steam/Ubisoft schema, icon, cover and emulator-tool caches, and reports what it cleared. Settings,
  saves, backups, presets, theme images and the user-seeded Uplay R2 cache are never included.
- DLC and update achievements are tagged with their group name (for example *Hearts of Stone*) under
  the achievement title.

### Fixed

- **Self-signed updates no longer depend on the certificate being trusted.** The updater accepts the
  exact `CN=Shirow` publisher identity even when Windows reports an untrusted root, rejects lookalike
  names, and still verifies the release SHA-512 independently.
- **An update stuck on a sha512 mismatch no longer needs the cache folder deleted by hand.**
  Differential downloads are disabled, a mismatch clears the cache and re-downloads once, and a second
  failure names the folder and offers the release page.
- **Custom overlay placement persists from the Windows drag event** and locks every popup to the saved
  bounds, measured against the full display rather than the taskbar-shortened work area (#25).
- **Custom covers survive Clear caches and a refresh.** New selections are copied to the durable
  `covers` folder, existing cache-backed ones are promoted before deletion, and a broken legacy
  SteamGridDB reference rebuilds its CDN URL from the retained hash.
- **Settings, Help is genuinely translated in all 18 bundled locales** instead of leaving most of its
  instructions in English, with a locale test rejecting copied English prose. The remaining hard-coded
  strings - the avatar menu label, the update tray balloon, the diagnostic details, the overlay window
  title - were localized too.
- **Theme colours no longer drift** between the main window, Settings, the overlay and the first
  paint: the duplicate Steam Blue palette was collapsed into one token block and every built-in
  palette exposes its Settings surface.
- The Watchdog's schema fallback uses the same keyless chain, no longer treats a zero-achievement game
  as an error, no longer stores a numeric AppID as a permanent title, and no longer caches a total
  outage as a verified game with zero achievements.
- The SteamHunters fallback keeps icons and hidden status for non-English users by merging the English
  page and overlaying the localized one by icon hash.
- Help, onboarding and the emulator guide no longer claim the current GBE Fork setup creates
  ColdClient launch helpers; the two dead hidden controls went with them.
- **The Watchdog no longer writes the complete settings object to diagnostics**, which had been
  copying encrypted credentials and account identifiers into routine logs; older dumps are redacted in
  place on startup. The removed Web API key is erased from `options.ini` rather than surviving as an
  unused secret.
- Packaging and tool invocations use explicit argument arrays instead of shell command strings,
  removing the Node 24 security warnings and their quoting risk.

### Performance

- SteamHunters group lookups are deferred until a game actually has achievements and cached for 30
  days, so a large library no longer fires one extra request per title on every scan.

### Website & Docs

- Relative links and heading anchors across the Markdown docs gained an exact-casing regression test,
  preventing Windows-only false passes.
- Troubleshooting describes the release signature accurately: no certificate installation is required.
- Electron 43.4.0, Puppeteer Core 25.6.0 and the screenshot helper 1.15.6.

## 3.8.5 - 2026-08-13

### Added

- **Controller support covers the main window.** *Control the app with a controller* navigates the
  library, game details, settings and searches. Controller settings moved to their own tab and gained
  a button-layout selector (Auto/Xbox/PlayStation/Switch), configurable one-to-three-button bindings
  and a **Focus overlay when it opens** option.
- An optional **Send Escape to the game when opening with controller** action, so many games pause
  when the overlay comes up. Off by default, and never for keyboard opens.
- Ten more built-in themes, and the theme picker gained a dropdown beside its arrows.
- Non-Steam games show tracked playtime and last-played date in the achievements page header, like
  Steam games already did.

### Fixed

- **A cached Steam schema with a name but no achievement list froze a game at zero achievements
  forever.** Such an entry is re-checked at most once a week and the check is stamped, so a game that
  genuinely has none is not looked up on every scan.
- **Owned Steam games could stay marked "installed" forever.** Steam's per-app registry flag goes
  stale after a folder is deleted outside Steam or an interrupted move; it is now cross-checked
  against Steam's own library manifests. A folder merely containing a title as a substring can no
  longer satisfy a longer owned title either.
- **Clicking "Check for updates" mid-download corrupted the download**, by re-firing the prompt and
  stacking a second `downloadUpdate()`. The check is refused while one is running, and the update
  status now shows live "downloading update NN%" text.
- Notification artwork prefers the high-resolution Steam art already cached instead of the predictable
  CDN URLs, which 404 on titles whose assets live under hashed paths.
- The settings and per-game modals are inset below the custom title bar and the side navigation
  scrolls on its own, so a short window no longer drags the modal off screen.
- Controller fixes: the default Overlay control and Move & scroll combos no longer collide, the
  overlay combo is now Back + Start + LB, a duplicated button in a custom binding is no longer
  silently ignored, DualShock 4 stick correction applies on the XInput backend too, and 16 of 18
  locales showed the in-game controller hint in English.
- A Ubisoft metadata seed could wipe the detected executable from `cfg/gameIndex.json`, silently
  disabling playtime tracking; metadata-only seeds no longer overwrite what a scan found.
- The Watchdog reloads its playtime index when a scan finishes, uses the synchronous regodit API for
  its remaining registry reads, and stops logging every unrecognised process.
- Source-engine games could have their tracked executable auto-set to a bundled SDK tool.

### Performance

- **Locating an emulator's local schema no longer walks the whole game install on every scan.** The
  few directories emulators actually use are probed first and the outcome - including "not here" - is
  remembered, dropped when a schema is written or the library is refreshed.
- The library skips rendering off-screen tiles, frees decoded image, font and code caches when the
  window hides to the tray, lowers the V8 heap ceiling to 192 MB and disables Chromium's unused
  video-decode path.
- The overlay window is kept hidden and reused for five minutes, its controller polling paused while
  hidden, and the first scan of a session serves cached data immediately.
- Notification artwork lookups are cached per source file, controller bindings are normalized once per
  settings change rather than every poll tick, and skeleton tiles animate on the GPU.

### Website & Docs

- The docs read as an ordered path: the index numbers the user guides and every page links to the
  next. The controller guide became the single source of truth for gamepad control.
- Screenshots were refreshed, and the emulator guide now describes where the `steam_settings` repair
  actually lives.

## 3.8.4 - 2026-08-11

### Added

- RLD! and CreamAPI save roots are watched automatically, and a user-added folder carrying a GOG
  `.info` or UniverseLAN configuration keeps its dedicated watcher.

### Fixed

- **"Recently played" sorting works again.** The Watchdog's async registry writer crashed under the
  bundled koffi runtime after storing `total`, so the `last` timestamp was never written.
- Reloading the library no longer shows one fast-loading game alone for seconds: skeleton tiles fill
  the grid while games stream in, and the folder index is built once per scan.
- The automatic emulator fix no longer applies to a folder that no longer holds a real game
  executable, so uninstalling a game mid-repair cannot recreate the folder.
- The in-game notification sits 6 px from the chosen screen edge instead of 12.

## 3.8.3 - 2026-08-11

### Fixed

- **The automatic emulator fix no longer overwrites `steam_api(64).dll` on a game already made to
  work by a crack loader that hooks it in place** (OnlineFix confirmed). Doing so broke the loader's
  own emulation on the next launch. The manual menu action still allows a deliberate override.
- Steam API Check Bypass could not download or refresh its proxy DLLs: the RAR extraction ran in the
  renderer, whose content policy always blocked it, and now runs in the main process.
- Hardened string sanitization flagged by CodeQL: tag stripping loops until the string stops changing,
  theme and preset `url()` values go through the backslash-safe helper everywhere, and the Exophase
  image-proxy host check requires an exact or subdomain match.

## 3.8.2 - 2026-08-11

### Fixed

- A Goldberg/GBE install whose configuration lives in a nested engine folder (Unity's
  `_Data/Plugins/x86_64`, Unreal's `Binaries/Win64`) no longer resurfaces as a second artwork-less
  "Unconfigured" tile, and a same-folder loader can no longer outrank the real game executable.
- **The Watchdog no longer depends on a native WQL callback that could crash on startup on some
  Windows systems**; process tracking starts reliably and recognizes games already running.
- Restarting the Watchdog while a game is running restores activity, overlay and Xbox polling without
  a synthetic launch notification.
- Xbox PC polling cannot overlap itself or apply a delayed result after the tracked game changes, and
  imports retain unlocked and secret state.
- Legacy GOG and Epic discovery tolerates absent or corrupt mapping caches and temporary outages
  without hiding other locally discovered games.
- Manually unlocked achievements are applied while the library rebuilds, partial hand-edited Watchdog
  configuration files are completed without discarding valid sections, and a slow Windows
  notification-state query no longer starts its cache lifetime before its result arrives.

### Improved

- Main-window chrome, progress tracks and settings status surfaces inherit the selected theme instead
  of keeping fixed Steam-blue colours.
- High-frequency schema, discovery, process and renderer lookups use scoped indexes or snapshots.

## 3.8.1 - 2026-08-11

### Added

- **Every Settings section folds away under its own header** and remembers its state; searching still
  looks through closed sections.
- The preset builder can delete presets it made, reopen one for editing (**Edit a preset** becomes
  **Update preset**), preview a design as a real overlay popup without saving it, and set the popup
  width.
- **Find a community fix** is offered for Ubisoft installs too and names its source (CrakFiles).
- Uplay R2 setups can restore the snapshot taken before the last repair - every repair already saved
  one, nothing could read it back.
- Downloading an update drives the taskbar progress bar, with the tray tooltip carrying the figure
  while there is no window.

### Fixed

- **The custom preset builder could not save or preview at all on an installed build.** Both wrote
  into the app's own `presets` folder, which is packed inside `app.asar` - an archive, not a
  directory. Generated presets now live in the user data folder, where they also survive an update.
- **Log files were shredded by a second launch.** They were opened truncating, before the
  single-instance check, so starting the app while it ran emptied the running instance's log. Logs
  now append, mark each run with a session line, and rotate at 2 MB.
- **Update prompts no longer interrupt a game, and stop nagging.** The check is skipped entirely while
  any game is running, **Later** silences that version for a day, **Skip this version** is permanent,
  and two checks landing together can no longer stack two dialogs.
- **Start with Windows stays on.** Windows answers "not registered" whenever the registered command
  line and the running build drift apart - after an update that moved the executable - and Settings
  adopted that answer. The saved preference now wins and is re-applied.
- **Launch game and Configure executable are offered for every game**, not only Ubisoft ones: both
  entries were built inside the Ubisoft branch of the menu.
- A manual unlock raises the game's percentage straight away, and clearing one takes the unlock back.
- Hidden games are listed by name instead of a bare App ID.
- A community fix is no longer proposed for a different game in the same franchise.
- The theme editor's layer controls stop sliding 130px sideways when an effect is switched off.
- Testing an overlay notification no longer blacks out the screen with a fullscreen backdrop it never
  needed.
- Every theme carries its own success, warning and danger hue, so the account cards and the profile
  stat pills stop being Steam-blue under every other palette.
- Every launch writes a `[diag]` block to the log - versions, paths, how the app was started,
  language, theme and display geometry - which is the block to paste into an issue.
- The installer shows what it is doing again; the build no longer suppresses NSIS's default reporting.

## 3.8.0 - 2026-08-10

### Added

- **The Sources tab has a switch for every source the scanner reads.** Ubisoft Connect, GOG Galaxy,
  Epic Games, the Nemirtingas emulators, shadPS4 and Xenia were all on with no way to turn them off
  short of hand-editing `options.ini` (#20).
- **Priority notifications**, the only way Windows 11 puts an achievement toast on screen while Do
  Not Disturb is on - including the automatic "playing a game" rule. Off by default; Windows asks
  once, and playtime and progress toasts are never marked urgent.
- **The launch panel auto-fills game executables after every scan**, from Steam manifests, GOG launch
  tasks, Epic manifests, EA logs and Xbox configs, with a conservative confidence gate elsewhere.
  Ambiguous folders stay empty, and a manually configured exe is never overwritten.
- Folder settings can rescan only the selected locations, the overlay gained a close button in its
  header (Escape works too), and the right-click Folders submenu was grouped.

### Fixed

- **Windows full-screen and quiet-hours detection worked on no machine at all.**
  `SHQueryUserNotificationState` was read through `Add-Type -AssemblyName shell32`, which is not an
  assembly: PowerShell wrote to stderr, left the state at 0 and exited 0, so both callers always
  answered "no". It is now a real `DllImport` with its `HRESULT` checked (#18).
- **The Settings notification test never showed a Windows toast**, and reported success anyway: it
  grouped by a numeric appid, which the toast library rejects, then dereferenced the null group. It
  also opened a fullscreen backdrop right before firing, which turns on Do Not Disturb (#18).
- **The overlay no longer opens by itself after a game exits** (#19): a close request for an overlay
  that was not open fell through to the open path.
- **The background monitor is supervised again after a manual restart.** Restarting it while a respawn
  was queued left the supervisor believing one was pending, silently disabling it for the session.
- **Cover art falls back correctly when a download fails.** A failed fetch was reported as a success,
  so the fallback never ran and the tile stayed blank.
- Covers, achievement icons and backgrounds no longer disappear when their path contains an apostrophe
  or parentheses - "Assassin's Creed" or `Program Files (x86)` was enough.
- Scanning Epic games no longer freezes the interface for up to 30 seconds per game, and Epic
  backgrounds are blurred and tinted again.
- Per-game launch arguments keep quoted values intact, and links are only opened in a browser when
  they are web addresses.
- Updates signed with the local certificate no longer fail on PCs that do not trust that root.
- In-game popups use the real dimensions of the selected preset and scale before anchoring, and stay
  inside the active monitor's work area.
- Disabling the display of official Steam games also hides a Steam purchase that launches Ubisoft
  Connect, identified from generic signals rather than per-game data (#20).
- A Ubisoft title bought on Steam resolves through the cached archive's own spec name, replacing the
  per-product mapping row 3.7.0 added for Far Cry 4 (#7, #14).
- Hiding the main window to the tray stops its renderer-side gamepad polling.
- `js-yaml` was updated to 4.3.1, removing a high-severity YAML parsing vulnerability from the updater
  dependency tree.

## 3.7.0 - 2026-08-06

### Added

- **A per-layer gradient editor in the custom theme**: two colours and a direction, previewed live and
  applied in the app and the overlay. The old single toggle is imported as a dark fade.
- **Choose another cover…** opens a themed gallery with the current cover, the SteamDB library assets
  and up to eight SteamGridDB grids, matching the library's orientation.
- Cross-source duplicate merge: a Ubisoft product mapped to an already-listed Steam release becomes
  one tile with both unlock sources.
- Unconfigured installs are named from the executable's own FileDescription when the folder name is
  meaningless, so a repack folder called "Game123" no longer shows that.

### Improved

- **Installed-game detection merges smart-discovered library roots on every scan**, understanding
  localized folder names in many languages, per-user library folders and library-like Desktop
  subfolders. Launcher-managed roots are deliberately not auto-added, since the official sources
  already cover them.
- The theme editor and cover gallery are responsive at small window sizes, the gallery uses the shared
  modal chrome and theme tokens, and a layer's base-colour picker is disabled while its gradient is on.
- Windows' "reduce motion" preference now disables decorative animation across the whole main window.
- The installer shows progress details, refreshed artwork and explicit Start Menu and desktop
  shortcuts.

### Fixed

- **In-app updates no longer fail with "App is not signed" on intentionally unsigned releases**: the
  verifier accepts a file with no Authenticode signature and rejects only one belonging to another
  publisher.
- **The watchdog status dot no longer pulses forever**, which had been burning a steady ~100% of a GPU
  core on some machines.
- Playtime tracking starts before COM security is initialized, so the Watchdog no longer loses it to
  an `RPC_E_TOO_LATE` failure at startup.
- The playtime monitor no longer crashes on an unset environment variable in a muted path, the
  Watchdog starts with a partial `[overlay]` section, and a busy WebSocket port no longer
  crash-loops it.
- **Blank tiles are recovered.** Steam games whose portrait is a dead guessable URL, and Ubisoft games
  resolved to a modern Steam release, get their real hashed capsule through SteamDB; the grid falls
  back to the header when no portrait exists.
- **False "installed" and false "Unconfigured" entries are gone.** A stale executable pointing at a
  known non-game program no longer marks a game installed, well-known non-game executables are not
  offered as games, and Windows uninstall-registry folders are no longer auto-scanned.
- Legit launcher installs are no longer surfaced as Unconfigured games or mis-promoted as Uplay R2
  emulated installs, wherever they live.
- A Ubisoft product with no direct mapping row resolves through its own `uplay_install.state` or by
  name, and is kept by the "installed games only" filter when the launcher registry proves it.
- "Merge duplicate games" drops a same-name Steam save phantom when a GOG Galaxy entry exists for the
  same game, so Cyberpunk 2077 no longer appears twice.
- The cover gallery opens reliably, never hangs (a 15s download bound with a remote-URL fallback), and
  SteamDB is only queried for real Steam releases.
- SteamGridDB lookups require an exact or token-level title match, so an unrelated autocomplete result
  is never used as a cover.
- An enabled gradient replaces its layer's base colour entirely, sizes correctly with a layer image,
  and follows the layer's colour when first enabled.

### Removed

- The separate playtime notification scale; playtime popups use the main notification scale.
- The optional per-user SteamGridDB key; the bundled public key is used.

## 3.6.1 - 2026-08-06

### Added

- **Themes are global and layer-based.** Built-in palettes and the Custom theme recolour the whole app
  - window, library, cards, achievement rows, dialogs - and the overlay follows through a **Use app
  theme** toggle. Nord, Gruvbox and Tokyo Night joined the set.
- The Custom theme takes a colour and, per surface layer, an optional background image with a
  Cover/Contain/Repeat/Stretch fit and a veil or blur effect. Images persist, and changing one never
  resets another layer.
- The overlay hotkey toggles the overlay with no game running, follows the active game and closes when
  it exits.
- The Settings sidebar is grouped, a discreet **Check for updates** button sits in its footer, and the
  blacklist manager gained an add-by-AppID field with name resolution.

### Fixed

- **The "Cards & rows" layer was leaking into Settings and the executable modal**; Settings now uses
  its own surface tokens.
- About 50 hardcoded hex colours across the title bar, settings, library, achievement list and dialogs
  became theme variables, so a theme reaches the whole app.
- Custom-theme background images were barely visible under opaque layer colours; a layer with an image
  now shows through a dark scrim.
- Progress bars use opaque theme-derived tracks, fixing translucent artifacts on light backgrounds.
- The overlay hotkey defaults to Ctrl+Shift+K on a fresh install, as the interface already claimed.
- The overlay hides the whole progress block for single-step achievements, matching the main window.
- The renderer could silently lose the entire UI when a top-level destructured import collided between
  two classic scripts.

## 3.6.0 - 2026-08-05

### Added

- **The in-game overlay is localized and customizable**: header columns, status labels and fallback
  messages follow the app language, and it gained a stats bar, instant search, status filters, rarity
  badges, progress bars and density, icon-size, accent and zoom options.
- **The NSIS installer follows the Windows display language** for every page and custom message,
  shows the LGPL licence before installing, and asks at uninstall whether to delete the app's data
  (default: keep).
- Imperative strings - message boxes, context and tray menus, toasts, busy labels - go through a
  translation helper instead of hardcoded French/English ternaries.

### Fixed

- **The overlay list worked at all again**: its preload required app modules that fail in the sandboxed
  window, and the `overlay-language` channel had a listener but nothing ever sent it.
- The overlay loads the app's own `view/overlay.html` instead of a stale copy in the user-data folder,
  escapes game-provided names, and no longer renders "Progress: undefined / 1".
- **Watched emulator save roots no longer appear as fake games.** Their numeric AppID subfolders
  matched the hex profile shape the SocialClub parser recognises, so every root was listed by its
  folder name next to the real games.
- **A locally uploaded avatar, and most of the library, could be lost on the first launch after
  upgrading to 3.5.3.** The avatar lived only in Chromium `localStorage`, which the migration
  deliberately never imports; it now persists in a migrated `cfg\avatar.txt`. The "installed games
  only" filter lived in the same storage and defaulted to ON, silently hiding most of an emulated
  library on a fresh post-migration profile.
- The first-run guide falls back to English like the rest of the UI instead of relying on an
  incomplete duplicated fallback object.
- The Settings footer's "maintained by" link pointed at a repository that does not exist.

### Improved

- The resident update check runs hourly instead of every six hours, and a check firing while a prompt
  is open reschedules itself instead of stopping all future checks until restart.

## 3.5.3 - 2026-08-05

### Added

- Uninstall a game from its right-click menu.

### Fixed

- Issues #6 to #9: toast delivery, data isolation, Ubisoft identity and Goldberg SocialClub handling.
- Mistranslations across the bundled locales, and inconsistent notification terminology in the locales
  and the docs.
- The Watchdog guards its achievement baseline against invalid saves, and ignores malformed Tenoke
  progress values.

## 3.5.2 - 2026-08-04

### Improved

- Notifications default to overlay mode with the Shirow preset, and rarity and progress support is
  aligned across every bundled preset.

### Fixed

- Steam library paths are kept out of emulator scans, and the Watchdog persists its achievement
  baseline on fresh installs.

## 3.5.1 - 2026-08-04

### Fixed

- The Xbox login redirect is captured and the sign-in window closes on its own.

## 3.5.0 - 2026-08-04

### Added

- Online-Fix and Tenoke stats support, and Epic AppID detection.

### Fixed

- The ampersand in the update download button label.

## 3.4.3 - 2026-08-03

### Fixed

- Monitor supervision and update reliability were hardened, including a retry when the monitor fails
  to spawn synchronously.
- Game-list menu icons were restored, and unused icon scales dropped.

## 3.4.2 - 2026-08-03

### Added

- Steam global unlock percentages are shown for non-Steam sources.

## 3.4.1 - 2026-08-03

### Fixed

- **The game list is built without waiting for a frame callback.** The tray window is usually hidden
  with background throttling on, so the callback never fired and the list never rendered - which is
  what drove the three-minute self-refresh loop.

## 3.4.0 - 2026-08-03

### Added

- A search field in Settings, matching labels, descriptions, values and internal names.

### Fixed

- Ubisoft achievements are read from the emulator's real save folder.

## 3.3.1 - 2026-08-03

### Added

- Updates ask before downloading and installing.

### Fixed

- Renderer startup, broken since 3.3.0.

## 3.3.0 - 2026-08-03

### Added

- **Xbox PC as a source**, with account import and live unlock polling in the Watchdog.
- Per-emulator overlay presets for Xenia, RPCS3 and ShadPS4, and emulator achievement rarity through
  Exophase.
- A manual achievement unlock override, a per-game emulator source override, per-platform metadata
  links in the game menu, user themes loaded from the AppData themes folder, and random overlay sounds
  with more audio formats.
- The process trail tracks games already running when the Watchdog starts.

### Fixed

- A game with no Steam client icon falls back instead of showing nothing, and the SteamGridDB artwork
  key is configurable.

## 3.2.1 - 2026-07-14

### Improved

- The first-run guide gained visible step progress, completed-step markers, contextual folder-search
  feedback, a notification test using the selected transport, and a layout that stays usable at the
  minimum window height.

## 3.2.0 - 2026-07-14

### Added

- **Full controller navigation** across the library, achievement view, settings, onboarding and
  prompts, plus optional native controller input for the overlay (XInput, newer Windows backends and
  raw-HID profiles).
- **Native local achievement readers for GOG Galaxy, Ubisoft Connect and the Steam appcache**, with
  live unlock monitoring for GOG and Ubisoft.
- **An Epic account connection and official Epic achievement source**, wired into Sources and the
  normal library scan.
- A dedicated Goldberg Uplay R2 diagnosis and repair path for compatible Ubisoft games, using a
  user-provided loader and a safely derived Steam achievement mapping.
- Local-first fallbacks for multi-language achievement descriptions, GBE product-info artwork, offline
  game names, SteamDB launch executables and hard-to-resolve covers.

### Fixed

- Ubisoft installs with no Steam DLLs or AppID markers are detected from their Ubisoft files and
  internal install-state title, even when a repack renamed the folder, and get the Uplay R2 repair
  action rather than GBE Fork.
- Ubisoft games use their own source icon, fill their card artwork, and expose launch, diagnostics,
  mapped IDs and valid Steam catalog links from the right-click menu.
- Windows account avatars are read with the current extractor API, from both account-picture folder
  layouts.

### Improved

- Platform-aware IDs keep Steam, Ubisoft, Epic and GOG entries separate across the shared artwork,
  rarity and game-index caches.
- Emulator setup attempts use a content fingerprint, so repeated work is avoided while a changed
  `steam_settings` still retries.
- Electron 43.1.0 (Chromium 150, Node 24), every direct dependency updated, and Puppeteer's bundled
  Chromium 110 fallback replaced with Puppeteer Core 25 driving an installed Chrome or Edge.

## 3.1.0 - 2026-07-11

### Added

- Notification volume is a real slider (0-200%, with a live preview at the chosen loudness), and
  custom toast sounds follow it instead of playing at a fixed half volume.
- A **Rare** notification test, seven overlay presets imported from the reference Achievements project,
  and separate presets for rare and platinum unlocks.
- App colour themes (Steam Blue, OLED Black, Dracula, Graphite), previewed live and applied at startup.
- An achievement search box in the game view, mouse side-button navigation, and a blacklist manager
  listing hidden games by name with one-click restore.
- **Live Xenia achievement notifications**, with baseline seeding and duplicate suppression.
- Adding a folder scans it immediately and reports how many games were found; Smart Find reports how
  many folders it added.

### Fixed

- **Packaged builds check the GitHub release feed on startup again**, download available updates and
  offer to restart.
- The window no longer freezes permanently when an Epic game's SteamGridDB lookup finds no match, and
  Steam games without store background art no longer lose all their metadata during a scan.
- Advanced "Fix all games" no longer fails every game's DLC step, and float-based achievement progress
  is capped at two decimals instead of printing `3.3333333`.

### Improved

- All 18 bundled languages carry the same complete interface set, and the Notifications tab was
  reorganized so the test buttons sit below the options they exercise.

## 3.0.8 - 2026-06-30

### Fixed

- Playtime notifications show the game's high-resolution Steam library art instead of Steam's tiny
  icon, which is now only the fallback.

## 3.0.7 - 2026-06-29

### Fixed

- Notifications show the right primary image: the achievement's own icon for unlock and progress, the
  game's icon for playtime, in every transport and test.

## 3.0.6 - 2026-06-29

### Added

- TENOKE achievements are read locally from `tenoke.ini`, so those games show full details without an
  online lookup.
- A Goldberg/GBE install with a `steam_settings` folder but no app id is resolved by name where
  possible, or kept visible as **Unconfigured** so it can be repaired instead of silently
  disappearing.
- Achievement progress is shown as a progress bar with its count, in the game view and in
  notifications.

### Improved

- Notifications display the game's cover art, the GBE/Goldberg backup snapshots `steam_settings` and
  `steam_api(64).dll`, and a restore point is created automatically before any emulator fix runs.
- Name to AppID lookup falls back to Steam's live search when the cached app list is stale, so
  brand-new releases resolve.

### Fixed

- A game bundling a modding editor, SDK or dedicated server in a subfolder is no longer mislabelled
  with the tool's app id, and standalone emulator folders are no longer mistaken for games.
- Progress values are validated and clamped, so malformed progress no longer produces broken bars.

## 3.0.5 - 2026-06-29

### Added

- Support for `stats.json` and rich progress-to-stat mappings used by newer GBE Fork builds, and
  automatic seeding of missing GBE runtime state after a repair without overwriting existing progress.

### Fixed

- Stat-backed achievements map local progress to the real achievement ids, in the parser and the live
  watchdog alike.
- Executable detection prefers the base executable over same-folder launcher variants.

## 3.0.4 - 2026-06-28

### Improved

- Save-path discovery and the packaging setup.

## 3.0.3 - 2026-06-27

### Improved

- Settings were reorganized into General, Notification, Sources, Folders, Emulator, Guide and Advanced
  sections, with an expanded platform guide.
- Automatic discovery covers more Steam emulator save folders and common game-library locations.

### Fixed

- App-id folder recognition is more reliable for common emulator layouts while avoiding profile-id
  folders.

## 3.0.2 - 2026-06-27

### Fixed

- Installed-game detection for emulated Steam games, including installs whose main executable is in
  the game root while `steam_api(64).dll` or the AppID file is nested.
- Duplicate tiles are reduced by merging save, install-folder and cover results more consistently.
- Ignored and removed games no longer accumulate playtime, and Wallpaper Engine helpers are excluded.
- The first-run guide requires a language before the initial scan, and the selector only offers
  languages with a complete interface translation.

## 3.0.1 - 2026-06-26

### Fixed

- **The app froze on a fresh install with no API key and an empty cache.** The page scrape ran over a
  blocking channel, locking the window from the very first game; it runs in the background now and the
  library fills in as data arrives.
- **The library could show every game twice**, one copy stuck on a spinner, when a second scan started
  before the first finished. Scans are coalesced into a single queued follow-up.
- **The background monitor crash-looped on a fresh install**, because it required an optional
  process-blacklist file that does not exist there.
- A Steam Web API key entered during onboarding is used from the first game, and setting one later
  takes effect without a restart.

## 3.0.0 - 2026-06-25

First public release of the modernized 3.0 fork - a large stability, security, compatibility and
feature pass on top of the upstream
[darktakayanagi](https://github.com/darktakayanagi/Achievement-Watcher) base.

### Added

- **A system-tray app**: it runs with no window, the library and settings open on demand, and closing
  the window no longer quits. Tracking, playtime and notifications keep running.
- **In-game overlay notifications** - a styled popup drawn over the game, with presets and sounds,
  selectable as toast, overlay or both - plus a **custom preset builder** with a live preview and
  imported sounds.
- **Rare · X% labels** for sub-10% unlocks, a platinum toast, a three-tier rarity display and rarity
  cached per game so it is instant and works offline.
- **New sources**: ShadPS4 with live trophy toasts, Xenia achievements and EA Desktop achievements.
- **Goldberg / GBE tooling**: diagnose and repair `steam_settings`, install the GBE Fork
  `steam_api(64).dll`, strip Steam DRM, back up and restore the emulator config, and auto-fix new
  emulated games in the background.
- Advanced cover management, souvenir screenshots on unlock, an **installed games only** filter, and
  automatic new-game detection.

### Improved

- **Platform modernized**: Electron 12 to 42 (Chromium 148, Node 24) with every major dependency
  updated.
- **~80 MB smaller install** and a lower idle footprint: Chromium UI locale packs and other-platform
  binaries dropped, the tracker sharing the app's runtime instead of bundling its own Node, and the
  keyless scraper reusing an installed Edge or Chrome.
- **Faster loading**: bounded-concurrency scanning, an optional browser-free data path, a roughly
  halved emulator scan and a size-capped icon cache.
- A modern dark UI across the library, details, settings and dialogs, resizable down to 900x600.
- **The emulator fix is a standalone DLL swap** matching common auto-crackers, powered by the
  maintained GBE Fork runtime, with the original DLL always backed up.
- **Security hardening**: untrusted text is escaped before reaching the DOM, a tightened
  Content-Security-Policy with no inline or eval, jQuery 3.7.1 and a hardened main window.

### Fixed

- **Windows 11 24H2+ compatibility**: every `WMIC` call Microsoft removed was replaced, so folder
  scanning, drive listing and process priority work again.
- Hidden achievement descriptions resolve correctly, and stale blank entries are repaired in place.
- GreenLuma, Uplay, RPCS3 and Epic first-load failures, and permanent blacklisting after a single
  transient error.
- Emulator notification edge cases (3DM, TENOKE, GOG/Nemirtingas, `[object Object]` titles).
- Playtime tracking for games whose process name differs from the store index; store launchers and
  helper processes are no longer tracked as games.
- Several CPU and memory-leak issues - busy loops during scraping, orphaned browser instances and a
  tracker pipe leak.
- **Self-healing config**: a corrupted folder database is quarantined and defaults restored instead of
  silently disabling your folders, and the main window can no longer get stuck invisible at startup.
