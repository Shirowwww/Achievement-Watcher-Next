---
title: "FAQ zum Erfolgs-Tracker"
description: "Kurze Antworten zu Konten, Quellen, Benachrichtigungen, Sicherheit, Sicherungen und unterstützten Plattformen von Achievement Watcher Next."
---

# FAQ zum Erfolgs-Tracker

Kurze Antworten auf die üblichen Fragen, jeweils mit einem Link zur passenden Anleitung.

## Einrichtung {#getting-set-up}

### Brauche ich einen Steam-Web-API-Schlüssel oder ein Konto? {#do-i-need-a-steam-web-api-key-or-an-account}
Nein. Erfolgslisten kommen aus öffentlichen Quellen ohne Schlüssel. Deine Steam-Erfolge werden aus den Steam-Dateien auf diesem PC gelesen, ein privates Profil funktioniert also für jedes hier gespielte Spiel. Konten sind optional: **Einstellungen > Konten** verbindet Steam, Epic, Xbox PC, PlayStation, EA, Rockstar Games oder RetroAchievements, um zu ergänzen, was dieser PC nicht sieht, etwa anderswo gespielte Spiele. Sitzungen werden verschlüsselt auf diesem PC gespeichert. Siehe [Verbundene Konten](sources.md#connected-accounts).

### Auf welchen Systemen läuft es? {#which-platforms-does-it-run-on}
Windows 10 und 11 sowie Linux (x64). Sonst muss nichts installiert werden.

### Läuft es unter Linux oder auf dem Steam Deck? {#does-it-run-on-linux-or-the-steam-deck}
Unter Linux ja, als Beta: ein natives AppImage für GNOME und KDE Plasma, unter Wayland oder X11. Es findet Spiele, die mit Steam und Proton, Wine, Lutris, Heroic oder Bottles laufen, und aktualisiert sich selbst. Auf dem Steam Deck läuft es ebenfalls als Beta, im Desktop-Modus und mit dem Decky-Plugin im Spielmodus. Siehe [Linux und Steam Deck](linux.md).

### Unterstützt es RetroAchievements? {#does-it-support-retroachievements}
Ja. Schalte **RetroAchievements** unter **Einstellungen > Konsolen und Ports** ein und gib dann unter **Einstellungen > Konten** deinen Benutzernamen und Web-API-Schlüssel ein. Deine Spiele kommen von selbst, und neue Erfolge erscheinen, während der Emulator läuft. Siehe [RetroAchievements](sources.md#retroachievements).

### Zeigt es PlayStation-Trophäen? {#does-it-show-playstation-trophies}
Ja. Verbinde dein PlayStation-Konto unter **Einstellungen > Konten** (die Anmeldung läuft über Sonys Seite), und deine Spiele und Trophäen kommen, mit Sonys Quote für jede Trophäe. Die Anmeldung hält wochenlang und erneuert sich selbst. Eine gejailbreakte PS3 oder PS4 lässt sich im selben Reiter auch per FTP lesen. Siehe [Verbundene Konten](sources.md#connected-accounts).

### Funktioniert es offline? {#does-it-work-offline}
Ja, für lokale Spiele und alles schon Gesehene. Namen, Beschreibungen und Bilder werden einmal heruntergeladen und in `%APPDATA%\Achievement Watcher Next\steam_cache` gespeichert (`~/.config/Achievement Watcher Next/steam_cache` unter Linux).

### Verliere ich etwas im Modus Einfach? {#do-i-lose-anything-by-choosing-simple-mode}
Nein. Einfach blendet Bedienelemente aus und schaltet nichts ab. Zurück auf Erweitert ist jedes Bedienelement mit seinem Wert wieder da. Siehe [Erste Schritte](getting-started.md#simple-and-advanced).

### Kann es Spiele zeigen, die ich besitze, aber nie installiert habe, oder Erfolge von einem anderen PC? {#can-it-show-games-i-own-but-never-installed-or-unlocks-from-another-pc}
Ja. Stelle die Steam-Quelle auf **Im Besitz** und verbinde dein Steam-Konto, dann schalte unter **Einstellungen > Konten** **Die Spiele hinzufügen, die dir gehören** oder **Die Spiele hinzufügen, die über Steam Family mit dir geteilt werden** ein. Beide sind standardmäßig aus, weil eine große Bibliothek den ersten Scan deutlich verlängert. Ein Spiel ohne Daten auf diesem PC wird dann aus deinem Steam-Profil gelesen; dessen Spieldetails müssen öffentlich sein. Siehe [Verbundene Konten](sources.md#connected-accounts).

## Die Bibliothek {#the-library}

### Ein Spiel fehlt {#a-game-is-missing}
Prüfe, ob seine Quelle unter **Einstellungen > Quelle** (oder **Konsolen und Ports**) eingeschaltet ist, starte die **Intelligente Suche** unter **Einstellungen > Ordner** und schalte **Nur installierte Spiele anzeigen** aus. Die vollständige Liste steht in der [Fehlerbehebung](troubleshooting.md#a-game-is-missing).

### Ein Spiel zeigt „Keine Erfolge“ {#a-game-shows-no-achievements}
Das Spiel hat keine Erfolge. Es bleibt in der Bibliothek, seine Spielzeit wird gezählt, und es fällt aus der Abschlussstatistik heraus. Die Einstellung **Hinweis „Keine Erfolge“** unter **Einstellungen > Darstellung > Bibliothekskacheln** schreibt diese Worte auf seine Kachel oder lässt sie leer.

### Ein Spiel zeigt 0 %, obwohl ich Erfolge freigeschaltet habe {#a-game-shows-0-although-i-have-unlocked-achievements}
AW Next findet die Erfolgsliste, aber keine Freischaltdatei. Öffne den Bereich [Game Health](game-health.md) des Spiels: Er nennt das fehlende Teil und bietet die passenden Reparaturen an.

### Ein von Hand hinzugefügtes Spiel zeigt „Nur Spielzeit“ {#a-game-i-added-by-hand-says-playtime-only}
AW Next zählt seine Spielzeit, aber nichts auf diesem PC speichert bisher seine Erfolge. Wende einen Emulator-Fix an oder füge den Ordner hinzu, in dem das Spiel seine Erfolge speichert. Siehe [Game Health](game-health.md#the-states).

### Ein Repack-Ordner oder „QuickSFV“ erscheint als Spiel {#a-repack-folder-or-quicksfv-shows-up-as-a-game}
Ältere Versionen hielten Installer und Werkzeuge von Repacks für Spiele. AW Next überspringt sie jetzt. Blende die alten Einträge einmal aus oder entferne sie; sie kommen nicht wieder.

### Ein mit LuaTools oder SteamTools zu Steam hinzugefügtes Spiel zeigt keine Erfolge {#a-game-i-added-to-steam-with-luatools-or-steamtools-shows-no-achievements}
Starte es über Steam und schalte etwas frei: Steam speichert den Erfolg, und AW Next liest ihn unabhängig von der Steam-Einstellung unter **Einstellungen > Quelle**. GreenLuma-Spiele werden ebenfalls gelesen: Sind Steam-Spiele ausgeschaltet, können nur die verborgen bleiben, die dein verbundenes Steam-Konto besitzt.

### Warum erscheint dasselbe Spiel zweimal? {#why-does-the-same-game-appear-twice}
Zwei Quellen haben es gefunden. **Duplikate zusammenführen** unter **Einstellungen > Allgemein** vereint sie. Ist ein Eintrag ein alter Spielstandordner, entferne ihn (entfernte Spiele stehen unten in **Einstellungen > Allgemein**).

### Ein Spiel-Update hat Erfolge hinzugefügt, die ich nicht sehe {#a-game-update-added-achievements-and-i-do-not-see-them}
Eine Liste prüft sich alle 3 Tage neu. Um jetzt zu prüfen, nutze **Einstellungen > Erweitert > Erfolgslisten erneut prüfen**.

### Ein Spiel wurde dem falschen Steam-Release zugeordnet {#a-game-was-matched-to-the-wrong-steam-release}
Klicke mit rechts darauf und wähle **AppID manuell festlegen…**. Siehe [Die AppID eines Spiels von Hand festlegen](advanced.md#set-a-games-appid-by-hand).

## Benachrichtigungen {#notifications}

### Beim Freischalten erscheint nichts {#nothing-appears-when-i-unlock-something}
Beginne mit der Zeile Benachrichtigungen im Bereich [Game Health](game-health.md) des Spiels und folge dann [Wenn ein Test oder ein Erfolg nicht erscheint](notifications.md#if-a-test-or-unlock-does-not-appear).

### Das Overlay-Popup erscheint in einem bestimmten Spiel nicht {#the-overlay-popup-does-not-show-in-one-particular-game}
Das Spiel läuft wahrscheinlich im exklusiven Vollbild, wo das Popup nicht gezeichnet werden kann. Mit **Automatisch** zeigt AW Next stattdessen eine Windows-Benachrichtigung. Kommt gar nichts durch, stelle das Spiel auf randloses Fenster um. Siehe [wie Automatisch entscheidet](notifications.md#how-automatic-decides).

### Benachrichtigungen sind beim Spielen ausgeblendet {#notifications-are-hidden-while-i-play}
Das ist „Nicht stören“ von Windows. Schalte **Prioritätsbenachrichtigungen** ein und bestätige die Anfrage von Windows. Siehe [Windows-Prioritätsbenachrichtigungen](notifications.md#priority-windows-notifications).

### Kann ich das Aussehen des Popups ändern oder ein Design teilen? {#can-i-change-how-the-popup-looks-or-share-a-design}
Ja. Zehn Presets sind dabei, der Tab **Benachrichtigungs-Presets** erstellt eigene, und jedes Preset lässt sich als eine `.awpreset`-Datei exportieren. Siehe [Benachrichtigungs-Presets](presets.md).

### Kann ich Erfolge in meinem Stream zeigen? {#can-i-put-unlocks-on-my-stream}
Ja, mit einer Browserquelle in OBS. Die Adresse steht unter **Einstellungen > Aufnahmen > OBS-Browserquelle**. Siehe [Erfolge im Stream zeigen (OBS)](notifications.md#show-unlocks-on-stream-obs).

### Ist das Overlay dasselbe wie das Popup? {#is-the-overlay-the-same-thing-as-the-popup}
Nein. Das Popup kündigt einen Erfolg an. Das **Overlay** ist die vollständige Erfolgsliste, die du mit `Strg+Umschalt+K` öffnest, während ein Spiel läuft. Siehe die [Overlay-Anleitung](overlay.md).

### Unter Linux tut Strg+Umschalt+K in meinem Spiel nichts {#on-linux-ctrlshiftk-does-nothing-in-my-game}
Unter Wayland sieht AW Next keine Tasten, die in einem nativen Wayland-Spiel gedrückt werden. Lege in den Tastatureinstellungen deines Desktops eine Taste auf `/home/you/.local/bin/achievement-watcher --toggle-overlay`, mit deinem Benutzernamen statt `you`. Siehe [Overlay-Tastenkürzel](linux.md#overlay-shortcut).

## Sicherheit und Daten {#safety-and-data}

### Verändert AW Next meine Spiele oder sendet es etwas von meinem PC? {#does-aw-next-modify-my-games-or-send-anything-off-my-pc}
Erfolge lesen ändert nichts. Die Reparaturwerkzeuge (das Rechtsklickmenü **Emulator & Tools** eines Spiels und die Emulator-Reiter der Einstellungen) schreiben in einen Spielordner, immer erst nach deiner Bestätigung und mit Sicherung; die automatische Reparatur ist standardmäßig aus. Nutze sie nur mit Spielen, die dir gehören. Außer Abfragen und den Konten, die du verbindest, verlässt nichts diesen PC. Siehe [Was diesen PC verlässt](README.md#what-leaves-this-pc).

### Mein Virenscanner hat eine Datei gemeldet oder entfernt {#my-antivirus-flagged-or-removed-a-file}
Fast sicher ist es der Steam-Emulator oder ein Ubisoft-Loader, und ein Fehlalarm: Diese Dateien ersetzen Steam oder Ubisoft Connect, und genau darauf achten Virenscanner. Sie werden nur geschrieben, wenn du eine Reparatur startest, den Ubisoft-Reiter öffnest oder die automatische Reparatur einschaltest. Der Ubisoft-Erfolgs-Proxy, den du selbst einrichtest, ist derselbe Fall. Lass die Datei zu oder schließe `%APPDATA%\Achievement Watcher Next\cache` aus. Schalte deinen Schutz nie ab. Siehe [Fehlerbehebung → Virenscanner](troubleshooting.md#antivirus-or-smartscreen-warning).

### Windows SmartScreen warnt vor dem Installer {#windows-smartscreen-warns-about-the-installer}
Releases sind mit dem eigenen Zertifikat des Projekts signiert statt mit einem kommerziellen, deshalb kann SmartScreen um Bestätigung bitten. Du musst das Zertifikat nie installieren, und das eingebaute Update installiert nur damit signierte Dateien. Lade nur von der [offiziellen Releaseseite](https://github.com/Shirowwww/Achievement-Watcher-Next/releases) herunter. Um einen Installer selbst zu prüfen, führe `Get-FileHash <installer> -Algorithm SHA256` aus und öffne `https://www.virustotal.com/gui/file/<hash>`. Das aktuelle Release ist
[3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195).
Siehe [Fehlerbehebung → Ein Release selbst prüfen](troubleshooting.md#checking-a-release-yourself).

### Warum erscheint unter Linux eine Schlüsselbund-Abfrage? {#on-linux-why-does-a-keyring-prompt-appear}
AW Next verschlüsselt deine Anmeldungen mit dem Schlüsselbund deines Desktops. Mit automatischer Anmeldung bleibt er gesperrt, deshalb bittet dich der Desktop, ihn zu entsperren. Abbrechen ist unbedenklich: Die App läuft weiter und fragt beim nächsten Start erneut. Siehe [Schlüsselbund-Abfrage](linux.md#keyring-prompt).

### Wo liegen meine Daten, und gehen sie bei einem Update verloren? {#where-is-my-data-and-does-updating-lose-it}
Alles liegt in `%APPDATA%\Achievement Watcher Next` (`~/.config/Achievement Watcher Next` unter Linux), und ein Update behält es. Der erste Start übernimmt außerdem einen älteren Achievement-Watcher-Ordner, ohne ihn zu ändern. Updates laden nur herunter, was sich geändert hat. Siehe [Updates und vorhandene Daten](getting-started.md#updates-and-existing-data).

### Bekomme ich eine Korrektur vor dem nächsten Release? {#can-i-get-a-fix-before-the-next-release}
Ja, mit einem Nightly-Build, veröffentlicht auf der GitHub-Releaseseite und im Kanal #nightly auf Discord. Nightlies sind neuer, aber weniger getestet. Wähle **Einstellungen > Allgemein > Update-Kanal > Nightly** und wechsle jederzeit zurück auf **Stabil**. Siehe [Nightly-Builds](getting-started.md#nightly-builds).

### Wie ziehe ich auf einen neuen PC um oder sichere meine Einrichtung? {#how-do-i-move-to-a-new-pc-or-back-up-my-setup}
**Einstellungen > Erweitert > Profilsicherung > Profil exportieren…** speichert Einstellungen, Bibliotheksauswahl, Presets, Designs, Cover und Spielzeit in einer `.awbackup`-Datei. Wähle auf dem neuen PC **Profil wiederherstellen…**; es wird beim nächsten Start angewendet. Anmeldungen werden nicht gespeichert, verbinde deine Konten also erneut. Schalte vor dem Export **Emulator-Spielstände** ein, um auch die Erfolge und Spielstände deiner emulierten Spiele mitzunehmen. Siehe [Profilsicherung](advanced.md#profile-backup).

### Gibt es eine portable Version? {#is-there-a-portable-version}
Ja. Das portable ZIP hält App und Daten in einem Ordner. Erscheint eine neue Version, öffnet es die Releaseseite, statt sie zu installieren; entpacke das neue Archiv über den alten Ordner, und deine Daten bleiben.

### Wie beende ich es ganz? {#how-do-i-quit-completely}
Wenn du das Fenster schließt, bleibt AW Next im Infobereich, damit die Erfassung weiterläuft. Beende es über das Menü des Symbols.

## Das Projekt {#the-project}

### Funktioniert es mit Goldberg-, GBE-Fork- und CODEX-Spielen? {#does-it-work-with-goldberg-gbe-fork-and-codex-games}
Ja. AW Next liest die Dateien, die Goldberg, GBE Fork, CODEX, RUNE und CPY schreiben, und kann GBE Fork für ein Spiel installieren und reparieren. Siehe [Kompatible Quellen](sources.md) und [Goldberg- und GBE-Fork-Einrichtung](emulator-setup.md).

### Ist das dieselbe App wie Xan105s Achievement Watcher? {#is-this-the-same-app-as-xan105s-achievement-watcher}
Es ist ihre Fortsetzung, nach dem 2.x-Zweig von darktakayanagi, mit aktueller Laufzeitumgebung, Linux-Unterstützung, mehr Quellen und einem Statusbericht pro Spiel mit geführten Reparaturen. Siehe den [Vergleich](comparison.md).

### Kann es mir Spiele, Schlüssel oder Konten besorgen? {#can-it-get-me-games-keys-or-accounts}
Nein, und der Issue-Tracker kann dabei auch nicht helfen. AW Next enthält keine Spieldateien und umgeht keine Online-Besitzprüfungen.

### Ich habe einen Fehler gefunden oder eine Idee {#i-found-a-bug-or-have-an-idea}
[Eröffne ein Issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) mit der App-Version, deiner Windows-Version (oder Linux-Distribution und Desktop), der betroffenen Quelle und den Protokollen. Melde ein Sicherheitsproblem vertraulich über die [Sicherheitsrichtlinie](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md). Fragen stellst du am besten auf dem [Discord-Server](https://discord.gg/DjTMrDsXTh).

---

**Kommst du nicht weiter?** Die [Fehlerbehebung](troubleshooting.md) geht jedes Problem der Reihe nach durch.

<div align="center">

[← Dokumentation](README.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
