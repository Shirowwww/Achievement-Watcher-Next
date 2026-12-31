---
title: "Fehlerbehebung"
description: "Lösungen bei fehlenden Spielen, falschem Fortschritt, nicht erscheinenden Benachrichtigungen, Spielzeit und Warnungen von Virenscanner oder SmartScreen."
---

# Fehlerbehebung

Jedes Problem unten hat einen eigenen Abschnitt, mit den Prüfungen in der Reihenfolge, in der du sie versuchen solltest.

## Hier beginnen {#start-here}

- Ein einzelnes Spiel hat ein Problem? Öffne zuerst seinen Bereich **[Game Health](game-health.md)**. Er sagt, ob AW Next das Spiel sieht, seine Erfolge liest und sie ankündigen kann, und bietet die passenden Reparaturen an. Die meisten Probleme mit einem einzelnen Spiel enden dort.
- Die ganze App hat ein Problem? Lies weiter. **Einstellungen > Hilfe** zeigt die ersten Prüfungen ebenfalls unter *Etwas funktioniert nicht*.
- Eine Frage? Wende dich an den [Discord-Server](https://discord.gg/DjTMrDsXTh).

Unter Linux werden die üblichen Probleme (das AppImage startet nicht, die Schlüsselbund-Abfrage, das Overlay-Tastenkürzel unter Wayland) in [Linux und Steam Deck](linux.md#install) beantwortet, und die Protokolle liegen in `~/.config/Achievement Watcher Next/logs`.

## Protokolle und lokale Daten öffnen {#open-logs-and-local-data}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="Einstellungen - Erweitert, Diagnose"></picture><br>
<sub>App-Versionen und schneller Zugriff auf Protokolle, Daten und Updates</sub>
</div>

**Einstellungen > Erweitert > Diagnose** öffnet den Protokoll- oder Datenordner. Der Reiter **Erweitert** erscheint nur im Modus Erweitert: Stelle den Schalter **Oberfläche** oben in den **Einstellungen** um (siehe [Einfach und Erweitert](getting-started.md#simple-and-advanced)).

Die Protokolle liegen in:

```text
%APPDATA%\Achievement Watcher Next\logs
```

Für einen Fehlerbericht nutze **Protokolle exportieren (.zip)** in derselben Karte. Das funktioniert, während die App läuft, fügt die Versionen von App und System hinzu und ersetzt deinen Windows-Benutzernamen, Schlüssel und Passwörter durch Platzhalter. Lies die Dateien trotzdem, bevor du sie veröffentlichst: Ein Ordner mit deinem Namen bleibt, wie er ist.

Jede Protokolldatei wechselt ab 2 MB zu `<name>.log.1`, sodass der vorige Lauf nach einem Absturz noch da ist. Jeder Start beginnt mit einem `[diag]`-Block mit dem, was ein Fehlerbericht braucht (Versionen, Pfade, Sprache, Design und jeder Bildschirm):

```text
===== session 2026-08-11T00:53:31.890Z pid=19276 =====
[diag] app: Achievement Watcher 3.10.0 (packaged)
[diag] runtime: electron 43.4.0 · chrome 150.0.7871.224 · node 24.18.1 · v8 15.0
[diag] display: 3056414223 1080x1920 @1x work=1080x1872 rotation=270
[diag] display: 3933707034 (primary) 2048x1152 @1.25x work=2048x1104 rotation=0
```

Öffnet sich das Fenster in falscher Größe oder an falscher Stelle, halten die folgenden `[MainWindow]`-Zeilen fest, wo das Fenster bei jedem Anzeigen, Verschieben, Ändern der Größe oder Schließen war.

## Ein Spiel fehlt {#a-game-is-missing}

1. Prüfe unter **Einstellungen > Quelle** (oder **Konsolen und Ports**), ob die Quelle des Spiels eingeschaltet ist.
2. Starte unter **Einstellungen > Ordner** die **Intelligente Suche** und dann **Konfigurationen generieren** für einen vollständigen Scan.
3. Liegt das Spiel an einem ungewöhnlichen Ort, füge seine Bibliothek oder seinen Speicherordner von Hand hinzu.
4. Schalte **Nur installierte Spiele anzeigen** aus: Das Spiel ist vielleicht bekannt, aber nicht mehr installiert.
5. Starte ein emuliertes Spiel einmal, damit es seinen Speicherordner anlegt.

Ein Spiel, dessen Name online nicht gefunden wurde, erscheint trotzdem, unter seinem lokalen Namen oder seiner Steam-AppID, und wird bei einem späteren Scan ergänzt.

## Erfolge bleiben gesperrt oder zeigen 0 % {#achievements-stay-locked-or-show-0}

Keine Freischaltdatei heißt 0 %, auch mit vollständiger Erfolgsliste. Öffne den Bereich **[Game Health](game-health.md)** des Spiels: Er nennt das fehlende Teil und bietet die Reparatur an. Hast du auf einem anderen PC gespielt, verbinde dein Steam-Konto (siehe [Verbundene Konten](sources.md#connected-accounts)).

### Das falsche Spiel wurde zugeordnet {#the-wrong-game-was-matched}

Klicke mit rechts darauf und wähle **AppID manuell festlegen…**; **Manuelle AppID entfernen** macht es rückgängig. Siehe [Die AppID eines Spiels von Hand festlegen](advanced.md#set-a-games-appid-by-hand).

### Es funktioniert über die Schaltfläche Spielen, aber nicht über eine Steam-Verknüpfung {#it-works-from-the-play-button-but-not-from-a-steam-shortcut}

Ein Spiel, das als Nicht-Steam-Spiel zu Steam hinzugefügt wurde, braucht eine `steam_appid.txt` im Startordner der Verknüpfung (Ausführen in), sonst werden seine Erfolge unter einer anderen Nummer gespeichert. Game Health erkennt das und schreibt die Datei dorthin.

### Ein Scene-Crack speichert nichts {#a-scene-crack-records-nothing}

Manche Cracks speichern nie Erfolge. Nach einer Stunde Spielzeit ohne Eintrag sagt Game Health das und kann stattdessen den unterstützten Emulator installieren und das später rückgängig machen.

Bei RUNE ist die übliche Ursache eine `achievements.ini`, die nicht jeden Erfolg nennt: RUNE zeichnet nur die auf, die seine Liste nennt, und manche Spiele lesen diese Liste, bevor sie etwas freischalten. Mit **Neu erkannte Spiele automatisch reparieren** ergänzt der Scan die fehlenden, solange kein Spiel läuft; sonst bietet Game Health **Erfolgsliste ausfüllen** an, wobei der Crack bleibt.

### Halo: Campaign Evolved und The Crew Motorfest speichern offline nichts {#halo-campaign-evolved-and-the-crew-motorfest-record-nothing-offline}

Ihre Erfolge vergeben die Server des Publishers, daher kann kein Crack und kein Emulator sie speichern.

### Ein Nemirtingas-Epic-Spiel speichert nichts {#a-nemirtingas-epic-game-records-nothing}

Der Game-Health-Bereich des Spiels hat eine Zeile **Epic-Emulator**.

1. Der `SavePath` des Emulators muss `"appdata"` sein.
2. Manche Spiele brauchen außerdem die Epic-Startargumente: Die Zeile bietet dann **Epic-Startargumente hinzufügen** an.
3. Stürzt das Spiel beim Start ab, schalte das Overlay des Emulators aus (`"Plugins": { "Overlay": { "Enabled": false } }`).

### Ein Ubisoft-Spiel bekommt die Steam-Reparatur {#a-ubisoft-game-gets-the-steam-repair}

Starte einen neuen Ordnerscan und prüfe das Quellensymbol. Ist es weiter falsch, melde es mit `parser.log` und dem Namen des Spielordners.

Mehr Schritte: [Goldberg- und GBE-Fork-Einrichtung](emulator-setup.md#common-problems) und [Goldberg-Uplay-R2-Einrichtung](uplay-r2.md#achievements-remain-at-0).

### Die Ubisoft-Reparatur lehnt ein RELOADED-Spiel ab {#the-ubisoft-fix-refuses-a-reloaded-game}

Sein Uplay-Loader reicht jeden Aufruf nur an den eigenen Ubisoft-Emulator des Cracks weiter. Ihn zu ersetzen würde den Spielstart verhindern, deshalb lässt die Reparatur ihn in Ruhe. Schalte stattdessen den Erfolgs-Proxy ein und richte ihn in Game Health ein: siehe [den Erfolgs-Proxy](uplay-r2.md#the-achievement-proxy).

## Namen, Beschreibungen oder Bilder fehlen {#names-descriptions-or-artwork-are-missing}

- Aktualisiere mit Internetverbindung, damit AW Next es erneut versucht.
- Prüfe, ob das Spiel die richtige Steam-AppID hat: Eine falsche bringt die Daten eines anderen Spiels.
- Nutze die Cover-Optionen des Spiels, um es erneut zu versuchen oder ein eigenes Bild zu wählen.

Eine Karte mit einer Zahl als Titel ist eine Steam-AppID, deren Name noch nicht gefunden wurde; ein späterer Scan behebt das. Versteckte Beschreibungen bleiben versteckt, wenn keine Quelle sie hat.

Hat ein Spiel-Update Erfolge hinzugefügt oder sind Beschreibungen in einer anderen Sprache, klicke mit der rechten Maustaste auf das Spiel > **Spieldaten aktualisieren**. Für die ganze Bibliothek nutze **Einstellungen > Erweitert > Erfolgslisten erneut prüfen**: Sonst prüfen sich die Listen nur alle 3 Tage neu.

## Benachrichtigungen erscheinen nicht {#notifications-do-not-appear}

1. Lies die Zeile Benachrichtigungen im **Game-Health**-Bereich des Spiels: Sie sagt, wie die letzte Benachrichtigung verschickt wurde und warum.
2. Probiere die Test-Schaltflächen unter **Einstellungen > Benachrichtigung**.
3. Prüfe Anzeigemodus und Preset. Bei **Automatisch** wird ein fehlendes Popup im Spiel oft absichtlich durch eine Windows-Benachrichtigung ersetzt: siehe [Benachrichtigungen](notifications.md#how-automatic-decides).
4. Prüfe, ob Windows Benachrichtigungen von AW Next erlaubt.
5. Passiert es nur beim Spielen, schalte **Prioritätsbenachrichtigungen** unter **Einstellungen > Benachrichtigung** ein und bestätige die Anfrage von Windows.
6. Probiere das Spiel im randlosen Fenster statt im exklusiven Vollbild.

Aktualisiert sich die Bibliothek, aber keine Benachrichtigung erscheint, liegt das Problem bei der Benachrichtigung. Bleibt auch die Bibliothek unverändert, prüfe zuerst die Quelle des Spiels.

## Die OBS-Browserquelle bleibt leer {#the-obs-browser-source-stays-empty}

1. Klicke auf **Vorschau** unter **Einstellungen > Aufnahmen > OBS-Browserquelle**, oder öffne `http://127.0.0.1:8082/obs/?test=1`. Erscheint alle zehn Sekunden eine Beispielkarte, funktioniert AW Next, und das Problem liegt in den Einstellungen der Quelle in OBS.
2. Gar nichts: Ein anderes Programm oder ein zweites AW Next belegt Port 8082.
3. Eine leere Seite zwischen zwei Erfolgen ist normal.
4. Prüfe, ob **Lokale Übertragung (port 8082)** unter **Einstellungen > Benachrichtigung > Integrationen** eingeschaltet ist.

Siehe [Erfolge im Stream zeigen (OBS)](notifications.md#show-unlocks-on-stream-obs).

## Ein Spiel startet nicht über die Schaltfläche Spielen {#a-game-will-not-start-from-the-play-button}

Manche Spiele brauchen Administratorrechte, und Windows verweigert den normalen Start (`EACCES` in den Protokollen). AW Next zeigt dann die Windows-Abfrage (UAC) nur für das Spiel; bestätige sie, und das Spiel startet. Scheitert auch das, bietet AW Next an, es als Administrator erneut zu versuchen. Wird die Abfrage geschlossen, wird der Start einfach abgebrochen.

## Spielzeit wird nicht erfasst {#playtime-is-not-tracked}

AW Next folgt der ausführbaren Datei des Spiels. Startet stattdessen ein Launcher oder ein anders benanntes Programm, klicke mit rechts auf das Spiel, öffne seine Einstellungen, wähle die ausführbare Datei, die beim Spielen offen bleibt, und starte das Spiel neu.

Um eine falsche Summe zu korrigieren, nutze **Erfolge und Spielzeit > Spielzeit bearbeiten…** (siehe [Die Spielzeit eines Spiels bearbeiten](advanced.md#editing-a-games-playtime)).

## PlayStation-Trophäen werden nicht importiert {#playstation-trophies-do-not-import}

- *Die PlayStation-Sitzung ist abgelaufen*: Verbinde das Konto unter **Einstellungen > Konten** erneut.
- *PlayStation bittet um langsamere Anfragen* oder *Von PlayStation pausiert*: Sony begrenzt die Anfragen. Klicke ein paar Minuten später auf **Jetzt aktualisieren**; der Import macht dort weiter, wo er aufgehört hat.
- *Noch keine Trophäenliste auf diesem Konto*: Das Konto hat keine Trophäen zum Importieren.

## Ein Update hängt oder wird abgelehnt {#an-update-is-stuck-or-refused}

Scheitert ein Download immer wieder an derselben Datei, nutze **Einstellungen > Erweitert > Caches leeren** und suche dann erneut nach Updates. Gelöscht werden nur Dateien, die sich erneut herunterladen lassen.

### Update abgelehnt {#update-refused}

Jedes Update wird vor der Installation mit dem Signaturzertifikat des Projekts geprüft. Eine Ablehnung bedeutet fast immer, dass die Datei beschädigt oder verändert wurde: Leere die Caches wie oben oder lade erneut von der [offiziellen Releaseseite](https://github.com/Shirowwww/Achievement-Watcher-Next/releases) herunter.

## Warnung von Virenscanner oder SmartScreen {#antivirus-or-smartscreen-warning}

Releases sind mit dem eigenen Zertifikat des Projekts (`CN=Shirow`) signiert, nicht mit dem einer öffentlichen Zertifizierungsstelle, deshalb kann Windows SmartScreen warnen. Du musst das Zertifikat nie installieren, und AW Next installiert ein Update nur mit genau dieser Signatur. Lade nur von der [offiziellen Releaseseite](https://github.com/Shirowwww/Achievement-Watcher-Next/releases) herunter. Schalte den Systemschutz nie ab; melde eine unter Quarantäne gestellte Datei aus einem offiziellen Release dem Hersteller deines Virenscanners als Fehlalarm.

### Ein Release selbst prüfen {#checking-a-release-yourself}

Jeder veröffentlichte Installer lässt sich auf VirusTotal über seinen SHA-256 nachschlagen:

```powershell
Get-FileHash "Achievement.Watcher.Setup.3.13.3.exe" -Algorithm SHA256
```

Öffne `https://www.virustotal.com/gui/file/<the hash it prints>`. Für das aktuelle Release ist das
[der Installer 3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195)
(`337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195`).

Ein paar Erkennungen bei einem Build mit Emulator-Dateien sind der unten beschriebene Fehlalarm. Wichtig ist, dass der Hash zur veröffentlichten Datei passt.

### Die Emulator-Dateien werden gemeldet {#the-emulator-files-are-flagged}

Das ist ein Fehlalarm. Um Erfolge ohne laufenden Shop zu speichern, braucht ein Spiel eine Ersatzdatei: den Steam-Emulator (GBE Fork) oder einen Ubisoft-Loader. Genau darauf achten Virenscanner.

Diese Dateien werden nur geschrieben, wenn du:

| Du | Was geschrieben wird |
|---|---|
| Eine Reparatur startest, aus dem Menü eines Spiels oder aus den Einstellungen | der Emulator oder Loader, in den Ordner dieses Spiels |
| **Einstellungen > Ubisoft / Uplay R1/R2** öffnest | die mitgelieferten Loader, in den Cache von AW Next |
| **Neu erkannte Spiele automatisch reparieren** einschaltest | dasselbe, während eines Scans, für jedes Spiel, das es braucht |
| Den Erfolgs-Proxy für ein Ubisoft-Spiel einrichtest | die Proxy-DLLs, einmal in den Cache von AW Next heruntergeladen, dann in den Ordner dieses Spiels |

Der Start von AW Next schreibt keine davon. Die automatische Reparatur ist standardmäßig aus und warnt dich vorher, mit der Möglichkeit, eine Ausnahme in Windows Defender anzulegen.

Wird eine Datei unter Quarantäne gestellt, meldet AW Next das mit einer Schaltfläche, um den Ordner in Windows Defender zuzulassen, und einer weiteren, um die Dateien zurückzulegen. **Einstellungen > Ubisoft / Uplay R1/R2 > Integrierte DLLs wiederherstellen** stellt die Loader ebenfalls jederzeit wieder her.

Lass die Datei zu, die dein Virenscanner nennt, oder schließe `%APPDATA%\Achievement Watcher Next\cache` aus. Wird die Kopie in einem Spielordner immer wieder entfernt, schließe auch diesen Ordner aus. Windows Defender kann den GBE-Fork-Download `Trojan:Win32/Suschil!rfn` nennen: Es ist derselbe Fehlalarm.

Beides sind Open-Source-Projekte: Der Steam-Emulator stammt aus den offiziellen [GSE-Fork-Releases](https://github.com/Detanup01/gbe_fork), und die Ubisoft-Loader liegen in `app/resources/uplayR1/` und `app/resources/uplayR2/` im Repository. AW Next vergleicht sie mit bekannten Prüfsummen, bevor eine Reparatur sie nutzt. Der Erfolgs-Proxy wird aus `tools/uplay-proxy/` gebaut (Mofis Ubisoft_Ach_Hub), den Releases von AW Next beigelegt und genauso geprüft.

### Ein Virenscanner reagiert, während AW Next läuft {#an-antivirus-reacts-while-aw-next-runs}

Manche Virenscanner (Kaspersky, Bitdefender) beurteilen, was ein Programm tut. Reagiert deiner, notiere den genauen Namen der Erkennung und melde die Datei als Fehlalarm. Für Kaspersky nutze [opentip.kaspersky.com](https://opentip.kaspersky.com): Datei nachschlagen, dann **Submit to reanalyze**.

## Das Fenster öffnet sich nicht {#the-window-does-not-open}

- Klicke auf das Symbol im Infobereich, falls die App versteckt gestartet ist.
- Beende einen hängenden AW-Next-Prozess im Task-Manager und starte es dann neu.
- Ist `ELECTRON_RUN_AS_NODE` in deinen Umgebungsvariablen gesetzt (manche Entwicklerwerkzeuge tun das), entferne es: Damit startet AW Next ohne Fenster.
- Bleibt das Fenster lange genug sichtbar, probiere **Einstellungen > Allgemein > Hardwarebeschleunigung deaktivieren**.
- Sieh in `renderer.log` und `Achievement Watcher.log` nach dem ersten Fehler.

## Mit einem frischen Profil starten {#start-with-a-fresh-profile}

Nur nachdem du gesichert hast, was du behalten willst:

1. Beende AW Next über den Infobereich.
2. Benenne `%APPDATA%\Achievement Watcher Next` in `Achievement Watcher Next.backup` um.
3. Starte die App und versuche es erneut.

Ist das Problem weg, kopiere nur zurück, was du brauchst. Umbenennen lässt einen Weg zurück, Löschen nicht.

## Das Problem melden {#report-the-problem}

Durchsuche zuerst die [vorhandenen Issues](https://github.com/Shirowwww/Achievement-Watcher-Next/issues). Passt keines, eröffne eines mit der App-Version, deiner Windows-Version, der betroffenen Quelle, den Schritten und den exportierten Protokollen.

---

**Siehe auch:** [FAQ](faq.md) für kurze Antworten · [Erweiterte Werkzeuge](advanced.md) für Wartung, Caches und Zurücksetzen · [Game Health](game-health.md) für Probleme mit einem Spiel.

Für technische Details: die [Goldberg/GBE-Referenz](../goldberg-gbe.md) und die [Architektur](../architecture.md).

<div align="center">

[← Dokumentation](README.md) · [Erste Schritte](getting-started.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
