---
title: "Einrichtung der Erfolge mit Goldberg und GBE Fork"
description: "Ein emuliertes Steam-Spiel mit Goldberg oder GBE Fork diagnostizieren oder reparieren, mit Sicherung und Bestätigung vor jedem Schreibvorgang."
---

# Einrichtung der Erfolge mit Goldberg und GBE Fork

Goldberg und GBE Fork sind Steam-Emulatoren: Sie ersetzen Steam und schreiben jeden Erfolg in eine Speicherdatei. AW Next liest diese Spielstände und zeigt das Popup über dem Spiel. Es kann außerdem die Emulator-Einrichtung eines Spiels prüfen und reparieren, wenn etwas fehlt.

## Wie bekomme ich Erfolgsbenachrichtigungen mit Goldberg oder GBE Fork? {#how-do-i-get-achievement-notifications-with-goldberg-or-gbe-fork}

1. Füge das Spiel oder seine Bibliothek unter **Einstellungen → Ordner** hinzu, oder starte die **Intelligente Suche**.
2. Bleibt das Spiel bei 0 %, klicke mit rechts darauf und wähle **Emulator diagnostizieren**, oder öffne seinen Bereich [Game Health](game-health.md).
3. Lies den Bericht und nutze dann **Emulator-Fix anwenden…**, wenn er eine Reparatur vorschlägt.
4. Starte das Spiel, schalte einen Erfolg frei und aktualisiere AW Next bei Bedarf.

In einen Spielordner wird nichts geschrieben, bevor du eine Reparatur verlangst.

> [!WARNING]
> Die Reparaturwerkzeuge ändern Dateien im Spielordner. Nutze sie nur mit Spielen, die dir gehören, und behalte eine eigene Sicherung, wenn dir ein Spiel wichtig ist.

## Schema und Spielstand sind verschiedene Dateien {#schema-and-save-files-are-different}

Zwei verschiedene Dateien heißen beide `achievements.json`:

| | Schema-Datei | Spielstand-Datei |
|---|---|---|
| Wo | `<game>\steam_settings\achievements.json` | `%APPDATA%\GSE Saves\<appid>\achievements.json` (oder `Goldberg SteamEmu Saves`) |
| Enthält | Namen, Beschreibungen und Symbole der Erfolge | Welche Erfolge du freigeschaltet hast |
| Wenn sie fehlt | AW Next kann die Liste woanders holen | Das Spiel zeigt 0 % bis zum ersten Erfolg |

Eine Schema-Datei allein bedeutet nicht, dass etwas freigeschaltet ist, und ein Spielstand ohne Erfolg ist ein normales 0 %. Speichert der Emulator woanders (`local_save_path`), folgt AW Next dorthin.

## Reparaturwerkzeuge {#repair-tools}

Klicke mit rechts auf ein Spiel, dann **Emulator & Tools**.

<div align="center">
<picture><source srcset="../assets/shot/emulator-tools-800.webp 800w, ../assets/shot/emulator-tools.webp 1049w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/emulator-tools.png" width="560" height="336" alt="Kontextmenü Emulator & Tools" loading="lazy" decoding="async"></picture><br>
<sub>Rechtsklick auf ein Spiel → Emulator &amp; Tools</sub>
</div>

- **Emulator diagnostizieren** meldet den Emulator, die AppID, die Zahl der Erfolge in Schema und Spielstand sowie alles, was fehlt oder nicht passt. Es ändert nichts.
- **Emulator-Fix anwenden…** installiert die richtige GBE-Fork-Datei (`steam_api.dll` oder `steam_api64.dll`), baut die Erfolgsliste mit ihren Symbolen und schreibt `steam_appid.txt` und die GBE-Einstellungsdateien, falls sie fehlen. Jede ersetzte Datei wird zuerst gesichert. Scheitert ein Schritt, wird alles wiederhergestellt.
- **Steam-DRM entfernen (Steamless)** entfernt SteamStub aus der ausführbaren Datei des Spiels, wenn der Emulator sonst nicht laden kann. Das Original bleibt als `*.steamstub.bak` erhalten. Bei Spielen ohne SteamStub bringt es nichts.
- **GBE/Goldberg-Setup sichern** und **Letzte GBE/Goldberg-Sicherung wiederherstellen** speichern die aktuellen Emulator-Dateien und holen sie zurück.
- **Community-Fix suchen (CrakFiles)…** sucht auf CrakFiles nach einem Fix. Sonst nutzt AW Next CrakFiles nie, außer du schaltest **Community-Fix automatisch anwenden (CrakFiles)** ein.

Unreal-Engine-Spiele, deren Steam-Dateien unter `Engine\Binaries\ThirdParty\Steamworks` liegen, werden genauso repariert.

### Einstellungen für den Fix {#settings-for-the-fix}

**Einstellungen → Steam / GBE Fork** (Modus Erweitert) enthält die Optionen. Alle sind standardmäßig aus.

<div align="center">
<picture><source srcset="../assets/shot/steam-gbe-panel-800.webp 800w, ../assets/shot/steam-gbe-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/steam-gbe-panel.png" width="720" height="529" alt="Einstellungen - Steam / GBE Fork"></picture><br>
<sub>Automatische Reparatur, die Schalter für DLC und Identität und das Entpacken von SteamStub</sub>
</div>

| Einstellung | Was sie tut |
|---|---|
| **Neu erkannte Spiele automatisch reparieren** | Repariert neue Spiele während eines Scans. Aus, schreibt ein Scan nichts in Spielordner. |
| **DLC-Besitz verwalten** | Der Emulator meldet jedes DLC als besessen (`configs.app.ini`). |
| **Kontoname und Sprache schreiben** | Schreibt deinen Kontonamen und deine Sprache (`configs.user.ini`). |
| **SteamStub-DRM automatisch entpacken** | Lässt den Fix Steamless selbst starten. Aus, fragt der manuelle Fix zuerst, und der automatische Fix lässt ein geschütztes Spiel in Ruhe. |

Keine davon beeinflusst Erfolge. Ein Spiel, das schon einen eigenen Kontonamen hat, behält ihn, außer du stimmst dem Ersetzen zu.

Die Karte **Emulator-Identität** legt den zu schreibenden **Kontoname** und die **Steam ID** fest (leer behält deinen Profilnamen und die eigene ID jedes Spiels) sowie einen **Speicherordner** für jedes ab dann reparierte Spiel (leer behält `%APPDATA%\GSE Saves`).

Mit **Emulator-DLL** nutzt du deine eigene `steam_api.dll` oder `steam_api64.dll` statt des heruntergeladenen GBE Fork. AW Next prüft, ob es wirklich eine Steam-Emulator-Datei des richtigen Typs ist, und ignoriert sie sonst. **Offizielle Version verwenden** kehrt zum Download zurück.

Um rückgängig zu machen, was diese Schalter geschrieben haben, klicke mit rechts auf das Spiel und wähle **Emulator-Konfiguration von AW Next entfernen**. Es zeigt zuerst, was es entfernt, und behält jeden Wert, den du oder das Repack gesetzt haben.

## AppID manuell festlegen {#set-appid-manually}

Wurde ein Spiel dem falschen Steam-Spiel zugeordnet, klicke mit rechts darauf und wähle **AppID manuell festlegen…**. Die AppID wird in `steam_appid.txt` geschrieben und für diesen Ordner gemerkt, damit spätere Reparaturen sie nutzen. **Manuelle AppID entfernen** im selben Menü nimmt sie wieder weg.

## Häufige Probleme {#common-problems}

**Das Spiel fehlt.** Starte das Spiel einmal, damit der Emulator seinen Spielstand anlegt, oder füge den Ordner hinzu, der das Spiel enthält (nicht ein ganzes Laufwerk). Starte dann **Konfigurationen generieren** unter **Einstellungen → Ordner**.

**Alle Erfolge bleiben gesperrt.** Prüfe in dieser Reihenfolge:

1. Es ist noch nichts freigeschaltet: Ein leerer Spielstand ist normal.
2. Das Schema passt nicht zum Spielstand: Starte **Emulator diagnostizieren** und repariere dann.
3. Der Emulator speichert woanders: Füge diesen Ordner hinzu.
4. Die AppID ist falsch: Nutze **AppID manuell festlegen…** und repariere erneut.

**Beschreibungen oder Symbole fehlen.** Starte **Emulator-Fix anwenden…** erneut. AW Next kann keine Beschreibungen zeigen, die keine Quelle hat.

**AW Next sieht den Erfolg, aber das Spiel zeigt sein eigenes Popup nicht.** Das Schema des Spiels ist unvollständig: Prüfe, ob `steam_settings\achievements.json` dieselben Namen wie die Spielstand-Datei verwendet.

Manche Spiele nutzen gar keine Steam-Erfolge, selbst wenn sie auf Steam verkauft werden, und lassen sich so nicht erfassen. Dateiformate und Erkennungsregeln stehen in der [technischen Goldberg/GBE-Referenz](../goldberg-gbe.md).

---

**Weiter:** [Uplay-Einrichtung, R1 und R2](uplay-r2.md), dasselbe für Ubisoft-Spiele, die `steam_api.dll` nicht laden.

<div align="center">

[← Dokumentation](README.md) · [Technische Referenz](../goldberg-gbe.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
