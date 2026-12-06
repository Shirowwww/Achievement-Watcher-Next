---
title: "Erste Schritte"
description: "Achievement Watcher Next installieren, die Einrichtung beim ersten Start durchgehen, zwischen Einfach und Erweitert wählen, Spiele finden und die App aktuell halten."
---

# Erste Schritte

AW Next läuft unter Windows 10 und 11 und unter Linux (x64). Unter Linux installierst du das AppImage, wie es [Linux und Steam Deck](linux.md) beschreibt, und kommst dann hierher zurück: Alles Folgende gilt dort auch, mit `~/.config/Achievement Watcher Next` statt `%APPDATA%\Achievement Watcher Next`.

## Installation {#install}

| Schritt | Windows 10 und 11 | Linux (x64, Beta) |
|---|---|---|
| **Herunterladen** | Aus dem [neuesten Release](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest): `Achievement.Watcher.Setup.<version>.exe`, oder `Achievement.Watcher.Portable.<version>.zip`, um die Daten neben der App zu behalten | Aus demselben Release: `Achievement.Watcher.<version>.AppImage` |
| **Starten** | Installer ausführen, dann AW Next aus dem Startmenü öffnen | `chmod +x`, dann starten. Es braucht FUSE 2: `libfuse2t64` unter Ubuntu 24.04 |
| **Daten** | `%APPDATA%\Achievement Watcher Next` (die portable Version nutzt einen Ordner `data` neben der App) | `~/.config/Achievement Watcher Next` |

> [!WARNING]
> Der Installer ist mit dem eigenen Zertifikat des Projekts (`CN=Shirow`) signiert, nicht mit einem kommerziellen. Windows SmartScreen kann deshalb um Bestätigung bitten. Siehe [Warnung von Virenscanner oder SmartScreen](troubleshooting.md#antivirus-or-smartscreen-warning).

## Erster Start {#first-launch}

<div align="center">
<picture><source srcset="../assets/shot/onboarding-dialog-800.webp 800w, ../assets/shot/onboarding-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-dialog.png" width="720" height="475" alt="Einrichtung beim ersten Start: Sprache und Oberfläche Einfach oder Erweitert wählen"></picture><br>
<sub>Sechs Schritte: Grundlagen, Profil, Spiele, Quellen, Aussehen und Hinweise, dann eine Übersicht</sub>
</div>

Die Einrichtung beim ersten Start stellt ein paar Fragen:

- **Grundlagen**: die Sprache (für die Oberfläche und die Spieldaten) und die Oberfläche, Einfach oder Erweitert (siehe unten).
- **Profil**: der Name im Kopfbereich, ein optionaler Avatar und dein Steam-Hauptkonto.
- **Spiele**: was AW Next auf diesem PC gefunden hat. Füge einen Ordner nur hinzu, wenn etwas fehlt.
- **Quellen**: optionale Anmeldungen. Du kannst sie überspringen und später unter **Einstellungen → Konten** verbinden. Alles Installierte wird schon gelesen, deshalb bleibt **Quellen feinjustieren** eingeklappt.
- **Aussehen und Hinweise**: das Design und wie Erfolge angezeigt werden, mit einer Schaltfläche **Benachrichtigung testen**.
- **Fertig**: eine Übersicht mit einer Schaltfläche **Ändern** für jede Wahl.

<div align="center">
<picture><source srcset="../assets/shot/onboarding-ready-dialog-800.webp 800w, ../assets/shot/onboarding-ready-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-ready-dialog.png" width="720" height="475" alt="Der letzte Schritt der Einrichtung, mit der Übersicht und den Karten Gut zu wissen" loading="lazy" decoding="async"></picture><br>
<sub>Der letzte Schritt: jede Wahl mit ihrer Schaltfläche Ändern, dann ein paar nützliche Funktionen</sub>
</div>

**Einrichtung überspringen** behält deine Antworten und startet den ersten Scan. **Einstellungen → Allgemein** öffnet die Einrichtung erneut.

## Einfach und Erweitert {#simple-and-advanced}

Wechsle jederzeit mit dem Schalter **Oberfläche** oben in den **Einstellungen**.

<div align="center">
<picture><source srcset="../assets/shot/settings-panel-800.webp 800w, ../assets/shot/settings-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/settings-panel.png" width="720" height="529" alt="Einstellungen von AW Next" loading="lazy" decoding="async"></picture><br>
<sub>Der Schalter Oberfläche sitzt neben dem Titel; das Suchfeld durchsucht alle Reiter</sub>
</div>

- **Einfach** zeigt die Reiter für den Alltag: Allgemein, Darstellung, Controller, Benachrichtigung, Benachrichtigungs-Presets, Aufnahmen, Quelle, Konten, Konsolen und Ports, Ordner, Hilfe und Neuigkeiten.
- **Erweitert** fügt die Reiter **Steam / GBE Fork**, **Ubisoft / Uplay R1/R2** und **Erweitert** hinzu, dazu weitere Optionen in den anderen Reitern.

Einfach blendet nur Bedienelemente aus. Erfassung, Scans und Benachrichtigungen funktionieren gleich, und deine Werte sind noch da, wenn du zurückwechselst. Game Health gibt in Einfach ein kurzes Urteil und in Erweitert die genauen Dateien und Zahlen. Eine bestehende Installation wechselt auf Erweitert.

Das Suchfeld oben in den **Einstellungen** durchsucht alle Reiter auf einmal (`Strg+F` springt hinein, `Esc` leert es). **Einstellungen → Hilfe** beantwortet häufige Fragen mit deinem eigenen Tastenkürzel, Controller und deinen Benachrichtigungen, und **Neuigkeiten** daneben zeigt die Notizen jeder Version.

## Die Bibliothek {#the-library}

**Einstellungen → Quelle** listet, woher die Erfolge kommen; das Schild markiert die offiziellen Plattformen. Siehe [Kompatible Quellen](sources.md).

Der Wähler zwischen der Suche und der Schaltfläche `+` bietet sechs Ansichten: große Karten, Hochformat-Cover, je eine kompakte Variante, eine Liste und eine Detailtabelle mit Spielzeit und letzter Sitzung.

<div align="center">
<picture><source srcset="../assets/shot/library-views-800.webp 800w, ../assets/shot/library-views.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/library-views.png" width="800" height="492" alt="Die Detailansicht der Bibliothek mit letztem Erfolg, letzter Sitzung und Spielzeit" loading="lazy" decoding="async"></picture><br>
<sub>Die Detailansicht: letzter Erfolg, letzte Sitzung und Spielzeit für jedes Spiel</sub>
</div>

**Einstellungen → Darstellung → Bibliothekskacheln** legt Größe und Abstand der Kacheln fest und was jede zeigt (Name, Fortschrittsbalken, Plattformsymbol, Statuspunkt, Schaltflächen). Für ein Spiel ohne Erfolge schreibt die Einstellung **Hinweis „Keine Erfolge“** diese Worte auf die Kachel oder lässt sie leer. **Abgeschlossene Spiele** legt einen Platin-Schein um Spiele mit 100 %.

Klicke mit rechts auf ein Spiel, um es umzubenennen, seine Spielzeit zu ändern oder es einer Sammlung hinzuzufügen. Ein selbst gewählter Name bleibt bei neuen Scans erhalten.

Um mehrere Spiele zu bearbeiten, wähle sie mit Strg+Klick oder Umschalt+Klick aus (Esc hebt die Auswahl auf), klicke dann mit rechts auf eines und wähle **Erfolge von N Spielen zurücksetzen…**. Jedes Spiel wird zuerst gesichert. Spiele, deren Erfolge an dein Shop-Konto gebunden sind (Steam, Epic, GOG...), werden übersprungen, und nichts wird zurückgesetzt, solange ein Spiel läuft.

### Sammlungen {#collections}

Sammlungen sind deine eigenen Spielgruppen. Klicke mit rechts auf ein Spiel, wähle **Sammlungen** und hake eine an oder lege eine neue an. Die Sammlungs-Schaltfläche neben dem Filter für installierte Spiele zeigt jeweils eine Sammlung, und die Profilzahlen ziehen mit.

<div align="center">
<img src="../assets/shot/collections-flow.webp" width="800" height="493" alt="Eine Sammlung Favoriten anlegen, ein Spiel über sein Rechtsklickmenü hinzufügen und sie dann im Filtermenü wählen, sodass Bibliothek und Profilsummen nur noch ihre Spiele zeigen" loading="lazy"><br>
<sub>Sammlung anlegen, Spiele über ihr Rechtsklickmenü hinzufügen, dann die Bibliothek danach filtern</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/collections-panel-800.webp 800w, ../assets/shot/collections-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/collections-panel.png" width="800" height="289" alt="Die Bibliothek gefiltert auf eine Sammlung Favoriten, die Profilzahlen zählen nur ihre Spiele" loading="lazy" decoding="async"></picture><br>
<sub>Eine Sammlung ansehen: Die Schaltfläche übernimmt Symbol und Farbe, die Summen zählen nur ihre Spiele</sub>
</div>

**Sammlung bearbeiten…** im Menü der Schaltfläche ändert Name, Farbe, Symbol oder Bild, oder löscht die Sammlung. Ihre Spiele bleiben in der Bibliothek.

<div align="center">
<picture><source srcset="../assets/shot/collection-editor.webp 550w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/collection-editor.png" width="360" height="337" alt="Der Sammlungseditor mit Name, Farbe, Symbol und Bild" loading="lazy" decoding="async"></picture><br>
<sub>Der Sammlungseditor</sub>
</div>

### Bibliotheksstatistik {#library-stats}

Die runde Schaltfläche neben der Abschlussquote im Profilkopf öffnet die **Bibliotheksstatistik**: Abschluss, freigeschaltete und gesperrte Erfolge, Durchschnitt pro Spiel, Spielzeit, Trophäen und eine Zeile pro Plattform. Der Pfeil daneben klappt den Profilkopf auf eine Zeile zusammen.

<div align="center">
<picture><source srcset="../assets/shot/stats-overview-800.webp 800w, ../assets/shot/stats-overview.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-overview.png" width="800" height="514" alt="Die Bibliotheksstatistik: Gesamtabschluss, freigeschaltete und gesperrte Erfolge, Durchschnitt pro Spiel und Spielzeit" loading="lazy" decoding="async"></picture><br>
<sub>Die Übersicht: Abschluss, Zähler, Durchschnitt pro Spiel und Spielzeit</sub>
</div>

**Trophäen** zählt ein Platin für jedes abgeschlossene Spiel und stuft deine übrigen Erfolge nach Seltenheit ein (siehe [Trophäenmodus](notifications.md#trophy-mode)). **Platin-Spiele** listet, was du abgeschlossen hast und wann, und **Seltenste Erfolge** die schwersten, die du besitzt.

<div align="center">
<picture><source srcset="../assets/shot/stats-trophies-800.webp 800w, ../assets/shot/stats-trophies.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-trophies.png" width="800" height="514" alt="Die Trophäenzahlen, die Platin-Spiele, die seltensten Erfolge und die Tabelle pro Plattform" loading="lazy" decoding="async"></picture><br>
<sub>Trophäen, Platin-Spiele, seltenste Erfolge und die Summen pro Plattform</sub>
</div>

## Designs {#themes}

**Einstellungen → Darstellung** färbt die ganze App und das In-Game-Overlay. Wähle eines der dreizehn Designs und ändere jede Farbe im Editor darunter: Jeder Teil des Fensters kann eine Farbe, einen Verlauf oder, bei den großen Flächen, ein Bild bekommen.

Änderungen sind sofort zu sehen, werden aber erst mit **Design speichern** gesichert: Behalte den Namen, um dieses Design zu ersetzen, oder gib einen neuen ein. **Alles zurücksetzen** macht deine Änderungen rückgängig.

**Design exportieren…** speichert ein Design als eine `.awtheme`-Datei zum Teilen (speichere ein mitgeliefertes Design zuerst unter eigenem Namen). **Design importieren…** zeigt vor der Installation eine Vorschau, und **Design löschen** entfernt es. Eine Design-Datei enthält nur Farben und Bilder und kann deshalb nichts ausführen. Designs von anderen findest du in der [Design-Galerie](../gallery/themes/), und wie du deines teilst, steht in [Community-Galerien](community-galleries.md).

## Spiele und Spielstände finden {#find-games-and-saves}

AW Next findet die meisten Spiele selbst. Fehlt eines, öffne **Einstellungen → Ordner**:

- **Intelligente Suche** sucht auf jedem Laufwerk nach Spielebibliotheken („Games“, „Jeux“, „Repacks“, „Emulators“ und dieselben Wörter in anderen Sprachen), nach den Ordnern, die deine Launcher notiert haben (`D:\Epic Games`, `D:\XboxGames`...), und in deinem Download-Ordner, wo sie nur Ordner behält, die wirklich ein Spiel enthalten. Sie zeigt, was sie gefunden hat, und fügt nichts ohne deine Zustimmung hinzu.
- **Ordner hinzufügen** überwacht einen Ordner deiner Wahl.
- **Konfigurationen generieren** startet einen gründlicheren Scan.

Wird ein Ordner abgelehnt, wähle den, der die Spielstandordner, die AppID-Ordner, `steam_settings` oder die Emulator-Einstellungen direkt enthält. Die [Fehlerbehebung](troubleshooting.md#a-game-is-missing) listet die ersten Prüfungen. Wurde ein Spiel dem falschen Steam-Spiel zugeordnet, klicke mit rechts darauf und wähle **AppID manuell festlegen…** (siehe [Die AppID eines Spiels von Hand festlegen](advanced.md#set-a-games-appid-by-hand)).

Ein Steam-Web-API-Schlüssel ist nicht nötig: Erfolgslisten kommen aus öffentlichen Quellen und bleiben auf deinem PC, sodass die Bibliothek danach offline funktioniert ([wie](sources.md#steam-metadata-without-an-api-key)).

## Benachrichtigungen und Game Health {#notifications-and-game-health}

**Einstellungen → Benachrichtigung** legt fest, wie Erfolge erscheinen: **Automatisch** (Standard: im Spiel, wenn möglich, sonst als Windows-Benachrichtigung), **In-Game-Overlay**, **Windows-Benachrichtigung** oder **Beide**. Blendet „Nicht stören“ von Windows sie beim Spielen aus, schalte **Prioritätsbenachrichtigungen** ein. Siehe [Benachrichtigungen](notifications.md).

Macht ein Spiel Probleme, öffnet die **Werkzeug**-Schaltfläche seiner Kachel **Game Health**: Es sagt, ob AW Next das Spiel und seine Erfolge sieht, und bietet die passenden Reparaturen an (siehe [Game Health](game-health.md)). Um ein Spiel von vorn zu spielen, nutze [Erfolge zurücksetzen](advanced.md#reset-a-games-achievements), das vorher alles sichert.

## Infobereich und Autostart {#tray-and-startup}

Wenn du das Fenster schließt, bleibt AW Next im Infobereich und achtet weiter auf Erfolge und Spielzeit. **Einstellungen → Allgemein** legt fest, ob es mit Windows startet. Zum Beenden nutze das Menü des Symbols.

## Updates und vorhandene Daten {#updates-and-existing-data}

AW Next sucht auf GitHub nach neuen Versionen, nie während eines Spiels. Eine neue Version meldet sich mit einer Benachrichtigung und einer Schaltfläche in der Titelleiste. Klicke auf eines davon, um die Änderungen zu sehen, und wähle dann **Jetzt aktualisieren**, **Später** oder **Diese Version überspringen**; vor deiner Wahl wird nichts heruntergeladen. Läuft ein Spiel, wartet die Installation, bis es beendet ist. **Einstellungen → Nach Updates suchen** prüft sofort. Für Linux siehe [Updates unter Linux](linux.md#updates).

### Nightly-Builds {#nightly-builds}

Nightlies (`X.Y.Z-nightly.N`) bringen Korrekturen und Neuerungen vor dem nächsten Release, sind aber weniger getestet. Sie liegen auf der [GitHub-Releaseseite](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), als **Pre-release** markiert, und im Kanal #nightly des [Discord-Servers](https://discord.gg/DjTMrDsXTh).

**Einstellungen → Allgemein → Update-Kanal** wechselt zwischen **Stabil** und **Nightly**. Zurück auf **Stabil** bietet sofort das neueste Release an, und deine Daten bleiben, wie sie sind.

Ein Update behält alles in `%APPDATA%\Achievement Watcher Next`. Beim ersten Start übernimmt AW Next außerdem eine ältere Installation, ohne sie zu ändern:

| Du kommst von | Übernommen aus |
|---|---|
| Achievement Watcher 3.x | `%APPDATA%\Achievement Watcher 3.0` |
| Achievement Watcher 1.6.8 | `%APPDATA%\Achievement Watcher` |

Einstellungen, Presets, Designs, Cover, Spielzeit und Sicherungen werden übernommen, und Screenshots wandern nach `Pictures\Achievement Watcher Next`, außer du hast einen anderen Ordner gewählt.

Beim Deinstallieren löscht eine Option (standardmäßig aus) auch deine Einstellungen und Daten (`--delete-app-data` bei einer stillen Deinstallation). Scheitert ein Update immer wieder an derselben Datei, löscht **Einstellungen → Erweitert → Caches leeren** nur Dateien, die sich erneut herunterladen lassen (Update-Dateien, Erfolgslisten und Symbole von Steam und Ubisoft, Emulator-Reparaturwerkzeuge); Einstellungen, Spielstände und Sicherungen bleiben.

---

**Weiter:** [Kompatible Quellen](sources.md): was AW Next lesen kann und was jede Quelle braucht.

*Direkt weiter: [Benachrichtigungen](notifications.md) · [Game Health](game-health.md) · [Goldberg-/GBE-Einrichtung](emulator-setup.md) · [Fehlerbehebung](troubleshooting.md)*

<div align="center">

[← Dokumentation](README.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
