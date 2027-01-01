---
title: "Erweiterte Werkzeuge"
description: "Die Wartungswerkzeuge unter Einstellungen, Erweitert: Caches leeren, Diagnose, Profilsicherung, manuelle AppIDs und Zurücksetzen."
---

# Erweiterte Werkzeuge

Diese Werkzeuge liegen unter **Einstellungen > Erweitert** oder im Rechtsklickmenü eines Spiels. Den
Tab Erweitert gibt es nur im Modus **Erweitert**: Stellen Sie oben in den Einstellungen die
**Oberfläche** um, wenn Sie ihn nicht sehen. Beim Zurückschalten geht nichts verloren.

<div align="center">
<picture><source srcset="../assets/shot/advanced-panel-800.webp 800w, ../assets/shot/advanced-panel-1280.webp 1280w, ../assets/shot/advanced-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/advanced-panel.png" width="720" height="528" alt="Einstellungen - Erweitert, Einrichtung und Wartung"></picture><br>
<sub>Einrichtung &amp; Wartung; die übrigen Abschnitte klappen darunter ein</sub>
</div>

## Einrichtung und Wartung {#setup-and-maintenance}

| Werkzeug | Was es tut |
|---|---|
| **Spieldaten reparieren** | Ergänzt Erfolgsliste, Symbole und Emulator-Einstellungen jedes Spiels unter **Zu prüfen**. Eine DLL des Cracks oder des Emulators wird nie ersetzt. |
| **Alle erkannten Spiele reparieren** | Führt die passende Reparatur (Steam/GBE Fork oder Ubisoft/Uplay R2) für jedes kompatible Spiel mit bekanntem Ordner aus, auch für bereits eingerichtete. |
| **Caches leeren** | Löscht nur Dateien, die sich neu laden lassen: Updates, Erfolgslisten, Symbole und Emulator-Werkzeuge. Ihre Einstellungen, Spielstände und Sicherungen werden nie angetastet. Als Erstes versuchen, wenn ein Update immer wieder scheitert. |
| **Erfolgslisten erneut prüfen** | Sucht nach Erfolgen, die ein Spiel-Update hinzugefügt hat. Das läuft von selbst alle 3 Tage; die Schaltfläche tut es sofort. |
| **Automatische Aktualisierungen der Erfolgsdaten** | Standardmäßig an. Nur ausschalten, wenn Sie die `steam_cache`-Dateien selbst pflegen. |

Andere Einstellungen sind aus diesem Tab umgezogen: **Hardwarebeschleunigung deaktivieren** und
**Entfernte Spiele** liegen unter **Einstellungen > Allgemein**, **Steam-Hauptkonto** unter
**Einstellungen > Konten**. Die Emulator-Reparaturen haben eigene Tabs, **Steam / GBE Fork** und
**Ubisoft / Uplay R1/R2** (Modus Erweitert).

## Diagnose {#diagnostics}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="Einstellungen - Erweitert, Diagnose" loading="lazy" decoding="async"></picture><br>
<sub>Versionen und ein Klick zu den Protokoll- und Datenordnern</sub>
</div>

Die Karte Diagnose zeigt die Versionen der App und öffnet den Protokoll- oder den Datenordner.
**Protokolle exportieren (.zip)** fasst alle Protokolle in einer Datei zusammen, mit Ihrem
Benutzernamen und jedem Schlüssel, Token oder Passwort unkenntlich gemacht. Hängen Sie sie an einen
Fehlerbericht an; siehe [Fehlerbehebung](troubleshooting.md#open-logs-and-local-data).

## Profilsicherung {#profile-backup}

<div align="center">
<picture><source srcset="../assets/shot/profile-backup-panel-800.webp 800w, ../assets/shot/profile-backup-panel-1280.webp 1280w, ../assets/shot/profile-backup-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/profile-backup-panel.png" width="720" height="528" alt="Einstellungen - Erweitert, Profilsicherung" loading="lazy" decoding="async"></picture><br>
<sub>Profil exportieren und Profil wiederherstellen, unter Einstellungen → Erweitert</sub>
</div>

**Profil exportieren…** speichert Einstellungen, Bibliotheksauswahl, Presets, Designs, Cover,
Hintergründe, GBE-Wiederherstellungspunkte und Spielzeit in einer `.awbackup`-Datei, für eine
Neuinstallation oder einen neuen PC. Anmeldungen werden nie gespeichert: Melden Sie sich danach unter
**Einstellungen > Konten** wieder an. **Profil wiederherstellen…** prüft die ganze Datei und wendet sie
beim nächsten Start an. Schlägt die Wiederherstellung fehl, wird alles zurückgesetzt.

**Kopien zum Rückgängigmachen** (standardmäßig an) nimmt die Kopien mit, die einen Emulator-Fix oder das Zurücksetzen von
Erfolgen rückgängig machen. Ohne sie wird die Datei kleiner, und eine Wiederherstellung lässt die
Kopien auf dem PC unberührt.

**Emulator-Spielstände** (standardmäßig aus) nimmt mit, was die PC-Emulatoren speichern: deine Erfolge und die Spielstände,
die manche Spiele dort ablegen (GSE Saves, Goldberg, CODEX, RUNE, OnlineFix, EMPRESS...). Eine
Wiederherstellung legt sie in dieselben Ordner zurück, außer bei einem Spiel, dessen Spielstand auf
diesem PC neuer ist: Es bleibt, wie es ist. Die Datei kann groß werden, weil manche Spiele dort Hunderte
Megabyte ablegen. Spielstände an anderen Orten, etwa in Dokumente oder im Spielordner, sind nicht dabei:
Dafür gibt es Werkzeuge wie [Ludusavi](https://github.com/mtkennerly/ludusavi).

**Automatische Sicherungen** schreibt dieselbe Datei nach Zeitplan: jeden Tag, jede Woche oder alle paar Stunden, zur gewählten Uhrzeit, in einen Ordner deiner Wahl. **Behaltene Sicherungen** (standardmäßig 7) löscht die ältesten automatischen Dateien, nie eine, die du selbst exportiert hast. **Warten, solange ein Spiel läuft** hält eine Sicherung zurück, bis das Spiel geschlossen ist, und **Jetzt sichern** erstellt sofort eine. Die Zeile darunter sagt, wann die letzte lief und wann die nächste fällig ist.

## Spielstände {#game-saves}

**Beim Beenden eines Spiels sichern** (standardmäßig aus, unter Einstellungen > Erweitert > Spielstände) sichert die Spielstände des PC-Spiels, das Sie gerade geschlossen
haben, egal wo es sie ablegt. Dafür brauchen Sie [Ludusavi](https://github.com/mtkennerly/ludusavi), ein
kostenloses Programm, das Sie selbst installieren: AW Next findet es, wenn es über WinGet, Scoop, Cargo oder
Flatpak kam, und mit **Auswählen…** wählen Sie die heruntergeladene Datei. Öffnen Sie Ludusavi zuerst einmal,
damit es Ihre Spieleordner findet. Speicherort, Anzahl und Wiederherstellung stellen Sie dort ein. Das letzte
Ergebnis steht unter der Einstellung. Konsolenspiele werden übersprungen, weil ihre Spielstände zum Emulator
gehören.

## Die Erfolge eines Spiels zurücksetzen {#reset-a-games-achievements}

Öffnen Sie das Menü des Spiels, über das Zahnrad auf seiner Seite oder per Rechtsklick, und wählen Sie
**Erfolge zurücksetzen…**. Jeder Erfolg wird wieder gesperrt, damit Sie das Spiel erneut spielen
können, und als neu gemeldet, wenn Sie ihn holen.

<div align="center">
<picture><source srcset="../assets/shot/achievements-800.webp 800w, ../assets/shot/achievements-1280.webp 1280w, ../assets/shot/achievements-1920.webp 1920w, ../assets/shot/achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/achievements.png" width="800" height="493" alt="Eine Spielseite mit dem Zahnrad, das ihr Menü öffnet" loading="lazy" decoding="async"></picture><br>
<sub>Das Zahnrad neben dem Abschlusszähler öffnet das Menü des Spiels</sub>
</div>

Die Bestätigung listet zuerst die Dateien auf, und jede wird nach
`%APPDATA%\Achievement Watcher Next\backups\achievements\<appid>\<date>\` gesichert. Eine Datei, die
sich nicht sichern lässt, bleibt unverändert. Fortschrittszähler (`stats.ini`, `stats.bin` und
ähnliche) werden ebenfalls zurückgesetzt.

| Quelle | Zurücksetzen |
|---|---|
| Steam-Emulatoren (Goldberg / GBE und ähnliche, Goldberg SocialClub, Uplay R2) | Ja |
| RPCS3, ShadPS4, KytyPS5, Xenia | Ja; die Trophäen- oder Erfolgsliste selbst bleibt |
| Switch-Emulatoren, TrophyNX, Greeny, Xbox-360-Profile, die meisten PC-Portierungen | **Nein.** AW Next liest nur den Spielstand oder die Konsole. |
| Steam, GOG Galaxy, Ubisoft Connect, EA, Epic, Xbox | **Nein.** Ihr Konto behält diese Freischaltungen; nur das Konto kann sie löschen. |

**Erfolgs-Backup wiederherstellen**, im selben Menü, macht ein Zurücksetzen rückgängig.

## Einen einzelnen Erfolg wieder sperren {#re-lock-a-single-achievement}

Klicken Sie mit rechts auf einen freigeschalteten Erfolg und wählen Sie **Diesen Erfolg erneut
sperren**, um ihn noch einmal zu holen. Die Dateien werden vorher gesichert, wie beim Zurücksetzen.
Schließen Sie zuerst das Spiel: Ein Emulator schreibt seine Freischaltungen beim Beenden zurück, was
die Änderung aufheben würde, daher lehnt AW Next ab, solange das Spiel läuft.

Das funktioniert mit den Text-Spielständen der Steam-Emulatoren (Goldberg und GSE, CODEX, RUNE,
OnlineFix, RLD!, 3DM, ALI213, TENOKE, Hoodlum, RAZOR1911, CreamAPI), UniverseLAN, Nemirtingas,
Uplay R1 und R2, GreenLuma und LumaPlay sowie mit RPCS3, ShadPS4, Xenia, KytyPS5, den Xbox-360-Ports
und XLLN. Für Spielstände von SmartSteamEmu und SKIDROW verwenden Sie **Erfolge zurücksetzen…**.

## Ein Spiel ausblenden, entfernen oder löschen {#hide-remove-or-clear-a-game}

| Eintrag | Was passiert | Wie man es rückgängig macht |
|---|---|---|
| **Aus der Ansicht ausblenden** | Das Spiel verschwindet aus den Bibliotheksansichten und Statistiken, wird aber weiter verfolgt und meldet weiter. | Im Menü Sammlungen **Ausgeblendet** öffnen, das Spiel rechts anklicken und **Wieder anzeigen** wählen. |
| **Aus AW Next entfernen** | Der Scan überspringt es. Gedacht für Werkzeuge und Ordner, die keine Spiele sind. | **Einstellungen > Allgemein > Entfernte Spiele**, ganz unten. |
| **Daten dieses Spiels löschen…** | Löscht alles, was AW Next über das Spiel weiß: Erfolgs-Spielstände (vorher gesichert), Spielzeit, Cache, Einstellungen pro Spiel und die von AW Next geschriebenen Emulator-Einstellungen. | Nichts rückgängig zu machen: Der nächste Scan findet es als neues Spiel. |

## Ein Spiel umbenennen {#renaming-a-game}

**Spieleinstellungen > Umbenennen…** im Rechtsklickmenü ändert den Namen, unter dem ein Spiel
erscheint, auch in Benachrichtigungen und in den Ordnern für Screenshots und Clips. Die Suche findet
weiter den ursprünglichen Namen. **Ursprünglichen Namen wiederherstellen** macht es rückgängig.
**Spieleinstellungen > Sortieren als…** ändert nur die Sortierung, zum Beispiel „The Witcher 3“ unter W.

**Einstellungen > Allgemein > Spieletitel in meiner Sprache**, standardmäßig an, zeigt Steam-Spiele
unter ihrem Titel in Ihrer Erfolgssprache. Ein selbst gesetzter Name hat immer Vorrang.

## Die Spielzeit eines Spiels bearbeiten {#editing-a-games-playtime}

**Erfolge und Spielzeit > Spielzeit bearbeiten…** im Rechtsklickmenü ersetzt die gesamte Spielzeit
eines Spiels. Geben Sie Stunden (`12.5`) oder Stunden und Minuten (`12h30` oder `12:30`) ein. Spätere
Sitzungen kommen hinzu. Ein Spiel, das Sie auf Steam besitzen, fällt nie unter die Spielzeit, die
Steam meldet.

## Eine andere Erfolgssprache für ein Spiel {#a-different-achievement-language-for-one-game}

**Spieleinstellungen > Sprache der Erfolge** im Rechtsklickmenü zeigt die Erfolge und
Benachrichtigungen eines Spiels in einer anderen Sprache. **Wie die App** stellt die allgemeine Wahl
wieder her.

## Ein Spiel von Hand hinzufügen {#add-a-game-manually}

Das `+` neben der Bibliothekssuche fügt ein Spiel aus Titel und Programmdatei hinzu, optional mit
Plattform und Steam-AppID. Nutzen Sie es für ein Spiel, das nichts erkennt. Es lässt sich starten und
zählt Spielzeit; ohne Erfolge zeigt es **Keine Erfolge** und bleibt aus den Abschlussstatistiken
heraus. Die AppID später nachzutragen bringt seine Erfolge.

## Die AppID eines Spiels von Hand setzen {#set-a-games-appid-by-hand}

Passt ein Ordnername zu mehreren Steam-Spielen und wurde das falsche gewählt, klicken Sie das Spiel
rechts an und wählen **AppID manuell festlegen…**. Die Wahl gilt für diesen Ordner und wird in
`steam_appid.txt` geschrieben; **Manuelle AppID entfernen** macht es rückgängig. **Spiel-ID-Datei
korrigieren** in Game Health tut dasselbe aus dem Panel heraus.

## Einen Erfolg als freigeschaltet markieren {#mark-an-achievement-as-unlocked}

Einen Erfolg, den keine Quelle sieht (vor der Einrichtung von AW Next geholt oder von einem Emulator
nie gespeichert), markieren Sie mit **Als manuell freigeschaltet markieren** im Rechtsklickmenü.
**Manuelle Freischaltung aufheben** macht es rückgängig. Ein Zurücksetzen löscht es ebenfalls. **Als freigeschaltet markieren am…** fragt zuerst nach Datum und Uhrzeit, und **Freischaltdatum ändern…** korrigiert es später.

## Schritte unter einem Erfolg {#steps-under-an-achievement}

Ein langer Erfolg lässt sich in Schritte teilen, die Sie selbst schreiben und abhaken. Fahren Sie mit
der Maus darüber und öffnen Sie **Schritte**, oder klicken Sie rechts und wählen **Schritte
hinzufügen**, dann tippen Sie einen Schritt und drücken Enter. Die Schritte füllen nur den Balken des
Erfolgs; die Freischaltung kommt weiter vom Spiel. Das Overlay zeigt sie auch. **Schritte** in der
Kopfzeile des Spiels exportiert die Liste zum Teilen oder importiert eine.
**Geteilte Schritte durchsuchen** im selben Menü listet die Schrittlisten, die andere Spieler für
dieses Spiel an die [Schritte-Galerie](../gallery/steps/) geschickt haben, und importiert die gewählte;
**Diese Schritte teilen** sendet Ihre direkt aus der App dorthin, mit Name, Beschreibung und Namensnennung.

## Emulator- und Reparaturwerkzeuge {#emulator-and-repair-tools}

Emulator-Reparaturen liegen in den Tabs **Steam / GBE Fork** und **Ubisoft / Uplay R1/R2** und im Menü
**Emulator & Tools** jedes Spiels. Mit **Auf GBE-Fork-Updates prüfen** wird der von AW Next geladene
GBE-Fork-Build im Hintergrund aktuell gehalten, höchstens einmal am Tag geprüft. Die Anleitungen:

- [Goldberg-/GBE-Einrichtung](emulator-setup.md) - ein emuliertes Steam-Spiel prüfen und reparieren
- [Uplay-Einrichtung, R1 und R2](uplay-r2.md) - das Gegenstück für Ubisoft
- [Goldberg-/GBE-Referenz](../goldberg-gbe.md) - Dateiformate und Erkennungsregeln

**Emulator-Konfiguration von AW Next entfernen** nimmt nur zurück, was AW Next in die
`configs.user.ini` eines Spiels geschrieben hat, nie Ihre eigenen Werte, und zeigt vorher, was es
entfernt.

**GOG-Erfolgskorrektur (UniverseLAN) anwenden…** erscheint bei einem GOG-Spiel mit Galaxy-dll. Es
installiert den passenden UniverseLAN-Build und behält die ursprüngliche dll als Sicherung.

**Emulatorwechsel rückgängig machen** in [Game Health](game-health.md#the-repairs) stellt die
ursprünglichen Dateien des Spiels wieder her, nachdem eine Reparatur sie ersetzt hat.

> [!WARNING]
> Reparaturen legen Sicherungen an, ändern aber trotzdem Spieldateien. Verwenden Sie sie nur mit
> Spielen, die Sie besitzen.

<div align="center">

[← Dokumentation](README.md) · [Fehlerbehebung](troubleshooting.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
