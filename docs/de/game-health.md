---
title: "Game Health"
description: "Der Bericht pro Spiel, der sagt, warum ein Spiel verfolgt wird oder nicht, mit den geführten Reparaturen, die für es gelten."
---

# Game Health

Wenn ein Spiel Probleme macht, öffnen Sie zuerst sein Panel **Game Health**. Es sagt, ob AW Next das
Spiel sieht, seine Erfolge liest und seine Freischaltungen meldet, und bietet nur die passenden
Reparaturen an.

Öffnen Sie es mit der Schaltfläche **Werkzeuge** oben rechts auf einer Spielkachel oder über das
Rechtsklickmenü des Spiels. Es hat drei Tabs: **Zustand**, **Programmdatei** (das Programm, das beim
Spielen überwacht wird) und **Benachrichtigung** (eigenes Preset, Position, Ton und Größe des Spiels,
siehe [Verhalten pro Spiel](notifications.md#per-game-behavior)).

<div align="center">
<picture><source srcset="../assets/shot/game-health-800.webp 800w, ../assets/shot/game-health-1280.webp 1280w, ../assets/shot/game-health.webp 1444w" sizes="(max-width: 700px) 100vw, 620px"><img src="../screenshot/game-health.png" width="620" height="559" alt="Das Panel Game Health mit dem Zustand Erfordert Aufmerksamkeit, seinen Prüfungen und den passenden Reparaturen"></picture><br>
<sub>Ein Zustand, sein Grund, die Prüfungen dahinter und die passenden Reparaturen</sub>
</div>

## Die Zustände {#the-states}

| Zustand | Was er bedeutet |
|---|---|
| **Bereit** | Das Spiel ist gefunden, seine Erfolge sind bekannt, und AW Next achtet auf Freischaltungen. |
| **Erfordert Aufmerksamkeit** | Das Spiel funktioniert, aber ein Teil der Einrichtung ist unvollständig. Die Prüfungen zeigen welcher. |
| **Nicht verfolgt** | Keine Freischaltung kann aufgezeichnet werden: Das Spiel ist nicht auffindbar, hat keine Erfolgsliste, oder ihm fehlt der Emulator, der seine Freischaltungen speichert. |
| **Nur Spielzeit** | Ein von Hand hinzugefügtes Spiel: AW Next zählt die Spielzeit, aber nichts auf diesem PC speichert bisher seine Freischaltungen. Grau, weil nichts kaputt ist. Richten Sie eine Quelle ein, dann ändert sich der Zustand. |

Der Satz unter dem Zustand nennt die Ursache, und eine Reparatur-Schaltfläche behebt genau das. Der
Modus **Einfach** sagt es in klaren Worten; **Erweitert** fügt genaue Zahlen und das überwachte
Programm hinzu. **Technische Details** unten enthält jeden Rohwert: Drücken Sie **Kopieren** für einen
Fehlerbericht.

Manche Spiele speichern offline nichts, egal wie sie eingerichtet sind: Halo: Campaign Evolved und
The Crew Motorfest bekommen ihre Erfolge von den Servern des Publishers. Ihr Panel sagt das.

Eine Offline-Kopie von Red Dead Redemption oder Red Dead Redemption 2 ist ein Sonderfall: Nur ein Mod
kann ihre Erfolge speichern. Nach einer Stunde Spielzeit ohne Aufzeichnung nennt ihn der Bereich. Siehe
[Kompatible Quellen](sources.md#steam-compatible-saves).

## Die Prüfungen {#the-checks}

| Prüfung | Was sie beantwortet | Übliche Lösung |
|---|---|---|
| **Spieldateien** | Ist der Ordner des Spiels noch da? | **Spiel suchen** |
| **Programmdatei** | Welches Programm wird beim Spielen überwacht? | **Spiel suchen** |
| **Spielidentität** | Welchem Spiel wurde es zugeordnet? (Modus Erweitert) | **Spiel-ID-Datei korrigieren** oder **AppID manuell festlegen** |
| **Erfolgsdaten** | Ist die Erfolgsliste da, vollständig und aktuell? | **Erfolgsdaten neu schreiben** |
| **Emulator-Einrichtung** | Hat ein Spiel, das einen Steam-Emulator braucht, einen, und welchen? Funktioniert bei einem Ubisoft-Spiel der Uplay-Loader? | **Emulator-Datei installieren**, **Zum unterstützten Emulator wechseln**, **Erfolgsliste ausfüllen**, **Emulator-Einstellungen vervollständigen** oder **Ubisoft-Erfolge reparieren** |
| **Emulator-Dateien** | Wird nur angezeigt, wenn bei einer Steam-Emulator-Einrichtung etwas nicht stimmt. Liegt das gewählte Programm im Ordner, den AW Next prüft? Ist die `steam_api.dll` oder `steam_api64.dll`, die das Spiel lädt, dort vorhanden, nicht leer und von passender Bitbreite (32 oder 64)? Steht der von AW Next geschriebene Kontoname noch in den Emulator-Einstellungen? | **Spiel suchen**, **Emulator-Datei installieren** oder **Emulator-Einstellungen vervollständigen** |
| **Fortschritt** | Wurde schon eine Freischaltung oder ein Spielstand gefunden? | Spielen und etwas freischalten |
| **Fortschrittszähler** | Sind bei Spielen, die auf einen Erfolg hinzählen (CODEX/RUNE-Art), die Zähler bekannt? | **Fortschrittszähler abrufen** |
| **Starterkennung** | Bemerkt AW Next, wenn das Spiel startet? | **Dieses Spiel überwachen** |
| **Benachrichtigungen** | Wie wurde die letzte Benachrichtigung zugestellt, und warum? | **Testbenachrichtigung senden** |

## Die Reparaturen {#the-repairs}

Das Panel bietet nur Reparaturen an, die dieses Spiel beheben können. Jede sagt, was sie ändert und
wo die alten Dateien bleiben. Nichts wird ohne Sicherung oder Ihre Bestätigung geändert, und eine
Reparatur, die mittendrin scheitert, stellt jede Datei wieder her.

| Reparatur | Was sie tut |
|---|---|
| **Spiel suchen** | Lässt Sie das zu überwachende Programm wählen. |
| **Spielordner öffnen** | Öffnet den Ordner im Explorer. |
| **Erfolgsdaten neu schreiben** | Schreibt nur `achievements.json`, `stats.json` und fehlende Symbole neu, nachdem sie nach `.aw-backups` in `steam_settings` kopiert wurden. |
| **Emulator-Einstellungen vervollständigen** | Fügt nur die Einstellungsdateien hinzu, die dem Spiel fehlen (`steam_appid.txt`, `configs.main.ini`, `configs.user.ini` und `configs.app.ini`, wenn [DLC-Besitz verwalten](../goldberg-gbe.md) an ist). Vor dem Ersetzen eines Kontonamens fragt es nach. |
| **Emulator-Datei installieren** | Lädt den unterstützten Emulator in den Spielordner und behält die ersetzte Datei als `.bak`. |
| **Zum unterstützten Emulator wechseln** | Für ein Spiel, dessen Crack nichts aufgezeichnet hat: installiert den unterstützten Emulator an seiner Stelle und richtet ihn ein, sodass man sofort spielen kann. Braucht die Steam-AppID des Spiels. |
| **Emulatorwechsel rückgängig machen** | Stellt die eigenen Dateien des Spiels nach einer der beiden Reparaturen oben wieder her. |
| **Erfolgsliste ausfüllen** | Für ein RUNE-Spiel, dessen `achievements.ini` Erfolge fehlen (leer, oder nur die, die RUNE über eine Statistik kennt): fügt die fehlenden gesperrt hinzu und behält, was schon da ist. Der Crack bleibt, wie er ist. Schließen Sie zuerst das Spiel, denn RUNE schreibt die Datei beim Beenden neu. Mit **Neu erkannte Spiele automatisch reparieren** erledigt der Scan das selbst, solange kein Spiel läuft. |
| **Letzte Reparatur rückgängig machen** | Stellt die Dateien der letzten Änderung von AW Next im Spielordner wieder her. Ist eine Datei in Benutzung (oft, weil das Spiel läuft), ändert sich nichts und Sie können es erneut versuchen. |
| **Spiel-ID-Datei korrigieren** | Schreibt `steam_appid.txt` mit der richtigen AppID neu, schlägt die Zuordnung von AW Next vor und behält die alte Datei. |
| **Fortschrittszähler abrufen** | Fragt Steam, welcher Zähler jeden Erfolg antreibt. Schreibt nichts in den Spielordner. |
| **Ubisoft-Erfolge reparieren** | Schreibt die Loader-Einstellungen eines Ubisoft-Spiels neu, jede Datei vorher gesichert. Siehe [Uplay-Einrichtung](uplay-r2.md). |
| **Erfolge offline aktivieren** | Für ein Ubisoft-Spiel, das nie nach Erfolgen fragt, weil es sich für abgemeldet hält. Erneut drücken, um es zu entfernen. Siehe [Uplay-Einrichtung](uplay-r2.md#a-game-that-never-asks-for-an-achievement). |
| **GOG-Erfolgskorrektur anwenden** | Für ein GOG-Spiel, dessen Erfolge nichts aufzeichnet oder das mit einem Steam-Emulator eingerichtet ist, den es nie benutzt: installiert UniverseLAN, dieselbe Korrektur wie im Rechtsklick-Menü, und behält die originale Galaxy-dll. Kopieren Sie zuerst Ihre Spielstände an einen sicheren Ort. |
| **Seite des Mods öffnen** | Öffnet die Seite des Mods, der die Erfolge dieses Spiels aufzeichnet. AW Next lädt nichts herunter. |
| **Dieses Spiel überwachen** | Nimmt das Spiel in die Hintergrundverfolgung auf, damit Spielzeit und Freischaltungen erfasst werden. |
| **Fortschrittsbenachrichtigungen aktivieren** | Schaltet die Fortschrittsbenachrichtigungen eines stummgeschalteten Spiels wieder ein. |
| **Testbenachrichtigung senden** | Sendet eine Benachrichtigung mit Namen und Bild dieses Spiels, auf demselben Weg wie eine echte. |

> [!IMPORTANT]
> Eine abweichende Spiel-ID ist nicht immer ein Fehler: Wurde der Emulator absichtlich so
> eingerichtet, lassen Sie es. **AppID manuell festlegen** (Rechtsklick) behebt einen irreführenden
> Ordnernamen dauerhaft. Siehe [Goldberg-/GBE-Einrichtung](emulator-setup.md#set-appid-manually).

## Häufige Zustände und was zu tun ist {#common-states-and-what-to-do}

| Das Panel sagt | Was zu tun ist |
|---|---|
| *Keine Erfolgsliste gefunden* | Das Spiel hat keine Erfolge, oder seine Quelle ist aus. Prüfen Sie **Einstellungen > Quelle**. |
| *Dieses Spiel braucht einen Steam-Emulator, und keiner ist eingerichtet* | Nutzen Sie **Emulator-Fix anwenden…** im Rechtsklickmenü. Siehe [Goldberg-/GBE-Einrichtung](emulator-setup.md). |
| *Die Emulator-Datei, die sie liest, fehlt* | **Emulator-Datei installieren**. |
| *Die Erfolgsliste passt nicht zu dem, was das Spiel suchen wird* | **Erfolgsdaten neu schreiben**. Das folgt meist auf ein Repack-Update. |
| *ColdClient bedient dieses Spiel, aber…* | `ColdClientLoader.ini` zeigt auf eine fehlende Datei oder ein anderes Spiel. Korrigieren Sie diese Datei; AW Next liest sie nur. Danach lässt **Über den ColdClient-Loader starten** Spielen den Loader starten. |
| *Das gewählte Spielprogramm liegt nicht im Ordner, den AW Next prüft* | Wahrscheinlich wurde der falsche Ordner gewählt. Wählen Sie **Spiel suchen** erneut, ausgehend vom Ordner mit dem Spielprogramm. |
| *steam_api64.dll ist leer, beschädigt oder hat die falsche Bitbreite* | Ein Virenscanner oder ein fehlerhafter Download kann die Datei beschädigt haben. **Emulator-Datei installieren** ersetzt sie und behält die alte als `.bak`. |
| *Dieses Spiel lädt steam_api64.dll, aber in seinem Ordner liegt nur die 32-Bit-Datei (oder keine)* | Die Emulator-Datei hat die falsche Bitbreite oder liegt am falschen Ort. AW Next bietet hier keine Schaltfläche an: Kopieren Sie die richtige Datei neben das Spielprogramm, oder nutzen Sie **Zum unterstützten Emulator wechseln**, wenn angeboten. |
| *Der Kontoname, den AW Next einrichtet, fehlt* | **Emulator-Einstellungen vervollständigen** schreibt ihn erneut. Wird nur bei einer Einrichtung angezeigt, die AW Next selbst geschrieben hat. |
| *Der Epic-Emulator hat noch die Beispiel-AppId* | Tragen Sie die Epic-ID des Spiels in `NemirtingasEpicEmu.json` ein. |
| *Noch kein Erfolgsfortschritt gefunden* | Normal, bevor Sie gespielt haben. Starten Sie das Spiel und schalten Sie etwas frei. |
| *AW Next überwacht dieses Spiel nicht, während es läuft* | **Dieses Spiel überwachen**. |
| *Die letzte Benachrichtigung konnte nicht gesendet werden* | Senden Sie einen Test, dann siehe [Benachrichtigungen](notifications.md#if-a-test-or-unlock-does-not-appear). |
| *Windows hat die letzte Benachrichtigung während des Spiels versteckt* | Schalten Sie [Prioritätsbenachrichtigungen](notifications.md#priority-windows-notifications) ein, oder nutzen Sie Automatisch oder Overlay im Spiel. |
| *Funktioniert - Windows-Ersatz aktiv* | Kein Fehler: siehe [wie Automatisch entscheidet](notifications.md#how-automatic-decides). |
| *Das Spiel hat nie nach einem Erfolg gefragt* | **Erfolge offline aktivieren**, dann das Spiel einmal starten. Es wird nichts irgendwohin gesendet. |
| *Bedient von ALI213, OnlineFix, GBE Fork…* | Der Emulator, der das Spiel wirklich ausführt. Ein so bedientes Ubisoft-Spiel braucht keine Uplay-Reparatur. Bei einem VOICES38-Release (`steam_api64.v38`) nie den Emulator installieren. Bei online-fix kann eine Erfolgskorrektur das Online-Spiel stoppen. |
| *Nur einige Symbole fehlen* / *Fortschritts- oder Statistikdefinitionen fehlen oder sind veraltet* | **Erfolgsdaten neu schreiben**. |
| *Optionale Einstellungen nicht geschrieben* | Ein Hinweis, kein Fehler. **Emulator-Einstellungen vervollständigen** fügt sie auf Wunsch hinzu. |
| *Kontoname oder Sprache kommen aus … `GSE Saves\settings`* | Nur zur Information. Nichts zu beheben. |
| *Überwacht X, nicht Y* | Die Verfolgung beobachtet ein anderes Programm als das gewählte. **Dieses Spiel überwachen**. *Überwacht X, gestartet von Y* ist in Ordnung: Y ist ein Launcher. |
| *Keine Erfolgsquelle eingerichtet* | Wenden Sie einen Emulator-Fix an, oder fügen Sie den Ordner hinzu, in dem das Spiel seine Erfolge speichert. |
| *Wird von RUNE bedient, seine Erfolgsliste ist leer* | Manche Spiele prüfen die Liste von RUNE, bevor sie etwas freischalten, und hören auf, wenn sie leer ist. **Erfolgsliste ausfüllen**, dann erneut spielen. |
| *Über eine Stunde gespielt und kein Erfolg aufgezeichnet* | Der Crack speichert wahrscheinlich nie Erfolge. Nutzen Sie **Zum unterstützten Emulator wechseln**, wenn angeboten; sonst prüfen Sie, ob das Spiel aus seinem eigenen Ordner startet. |
| *Das ist die GOG-Version des Spiels* | Sie sendet ihre Erfolge an GOG Galaxy, daher zeichnet ein Steam-Emulator nichts auf. Kopieren Sie Ihre Spielstände, dann **GOG-Erfolgskorrektur anwenden**. |
| *Eine Kopie von Red Dead Redemption, die nicht bei Rockstar angemeldet ist* | Installieren Sie den Mod, der unter [Kompatible Quellen](sources.md#steam-compatible-saves) genannt ist. |
| *Spiel-ID-Datei*, mit einer Steam-Verknüpfung zu diesem Spiel | **Emulator-Einstellungen vervollständigen** schreibt die fehlende `steam_appid.txt` neben das Programm, das die Verknüpfung startet. |

<div align="center">

[← Dokumentation](README.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
