---
title: "Erfolgsbenachrichtigungen und Popups"
description: "Overlay-Popups oder Windows-Benachrichtigungen: Zustellmodi, Automatisch, Töne, Position, Trophäenmodus, OBS, Screenshot-Erinnerungen und Videoclips."
---

# Erfolgsbenachrichtigungen und Popups

AW Next meldet eine Freischaltung mit einer Windows-Benachrichtigung (Toast), einem Popup über dem
Spiel (dem Overlay) oder beidem. Alles hier steht unter **Einstellungen → Benachrichtigung**, außer Screenshots, Clips und der OBS-Quelle: Sie stehen unter **Einstellungen → Aufnahmen**.

Unter Linux ist die Benachrichtigung die des Desktops (GNOME oder KDE), und das Overlay funktioniert
genauso. Nicht stören und Prioritätsbenachrichtigungen dort behandelt [Unterstützte Desktops](linux.md#supported-desktops).

<div align="center">
<picture><source srcset="../assets/shot/notifications-panel-800.webp 800w, ../assets/shot/notifications-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notifications-panel.png" width="720" height="529" alt="Einstellungen - Benachrichtigung"></picture><br>
<sub>Ein Zustellmodus, ein Preset - Automatisch erledigt den Rest</sub>
</div>

## Einen Zustellmodus wählen {#choose-a-delivery-mode}

| Modus | Was Sie bekommen |
|---|---|
| **Automatisch** (Standard) | Das Popup über dem Spiel, wenn es angezeigt werden kann, sonst eine Windows-Benachrichtigung. |
| **In-Game-Overlay** | Immer das Popup, auch im exklusiven Vollbild, wo es unsichtbar bleiben kann. Kann es gar nicht angezeigt werden, kommt stattdessen eine Windows-Benachrichtigung. |
| **Windows-Benachrichtigung** | Immer die Windows-Benachrichtigung. |
| **Beide** | Beides gleichzeitig. |

Das Bibliotheksfenster kann geschlossen bleiben: Die Hintergrundverfolgung verschickt die
Benachrichtigungen.

<div align="center">
<picture><source srcset="../assets/shot/notification-popup.webp 594w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup.png" width="440" height="126" alt="Ein Freischalt-Popup" loading="lazy" decoding="async"></picture><br>
<sub>Das Overlay-Popup, gezeichnet vom gewählten Preset mit dem Bild des Spiels</sub>
</div>

**Websocket @localhost:8082** (Modus Erweitert) gibt jede Benachrichtigung an andere Programme auf
diesem PC weiter, etwa Stream-Overlays. Es ist standardmäßig an, nur von diesem PC erreichbar und
zeigt selbst nichts. Schalten Sie es aus, wenn Sie es nicht nutzen. Dieselbe Adresse bedient die
[OBS-Browserquelle](#show-unlocks-on-stream-obs).

> [!TIP]
> Nutzen Sie nach einem Moduswechsel die Testschaltflächen. Ein gelungener Test beweist die Anzeige;
> eine echte Freischaltung braucht außerdem ein richtig verfolgtes Spiel.

### Wie Automatisch entscheidet {#how-automatic-decides}

| Lage | Was passiert |
|---|---|
| Nichts verdeckt den Bildschirm, oder das Spiel läuft rahmenlos oder im Fenster | Das Popup über dem Spiel. |
| Das Spiel läuft im normalen **Vollbild** (die meisten Spiele) | Eine Windows-Benachrichtigung über dem Spiel, ohne ihm den Fokus zu nehmen. |
| Das Spiel nutzt **exklusives Vollbild** (ältere Spiele, viele OpenGL-Spiele) | Windows zeichnet nichts darüber. Die Benachrichtigung wartet im Infocenter; Ton und Controller-Vibration kommen trotzdem. Stellen Sie das Spiel auf rahmenlos, um sie zu sehen. |
| Das Popup kann nicht gezeichnet werden oder ist gescheitert | Eine Windows-Benachrichtigung. Nach einem Fehler werden zehn Minuten lang Windows-Benachrichtigungen genutzt, dann wird das Popup erneut versucht. |

Dieselbe Freischaltung wird nie doppelt gemeldet. AW Next schleust nichts in Spiele ein.

Das Panel [Game Health](game-health.md) eines Spiels hat eine Zeile Benachrichtigungen, die sagt, wie
seine letzte Benachrichtigung zugestellt wurde und warum, etwa *Funktioniert - Windows-Ersatz aktiv*,
und ob Windows sie zurückgehalten hat.

## Windows-Prioritätsbenachrichtigungen {#priority-windows-notifications}

Vollbildspiele und automatische Windows-Regeln können **Nicht stören** einschalten, was normale
Benachrichtigungen versteckt. **Prioritätsbenachrichtigungen** lässt Freischaltungen durch. Windows
fragt einmal, ob AW Next solche senden darf; die Antwort lässt sich in den Windows-Einstellungen für
Benachrichtigungen ändern.

Standardmäßig aus, nur für Freischaltungen und Abschlüsse (nicht Fortschritt oder Spielzeit), und
nur unter Windows 11. Unter Windows 10 bewirkt es nichts. Siehe
[Microsofts Dokumentation zu App-Benachrichtigungen](https://learn.microsoft.com/en-us/windows/apps/develop/notifications/app-notifications/app-notifications-content).

## Von Steam gestartete Spiele {#games-steam-runs}

Steam zeigt für die Spiele, die es startet, ein eigenes Popup, daher schweigt AW Next dort
standardmäßig. Schalten Sie **Spiele des Steam-Clients** ein, um auch die Benachrichtigung von AW Next
zu bekommen, mit Ton, Seltenheit und Screenshot. Das gilt auch für Spiele, die über SteamTools,
LuaTools oder GreenLuma hinzugefügt wurden. Um nur die von AW Next zu behalten, schalten Sie
**Steam → Einstellungen → Benachrichtigungen → Ich schalte einen Erfolg frei** aus.

## Aussehen und Ton {#look-and-sound}

Das Aussehen des Popups ist ein **Preset**: zehn liegen der App bei, und Sie können eigene gestalten
und teilen. Siehe [Benachrichtigungs-Presets](presets.md). **Deckkraft** (30 % bis 100 %)
bestimmt, wie durchsichtig das Popup ist.

- **Ton** nimmt Dateien im Format `.wav`, `.mp3`, `.ogg`, `.flac`, `.m4a` oder `.aac`. **Zufällig**
  spielt jedes Mal eine andere Ihrer Dateien.
- **Ton für seltene Erfolge**, **Ton für 100 % Abschluss** und **Ton für Fortschritt** (Modus
  Erweitert) geben diesen Popups einen eigenen Ton, oder **Keine** für Stille. Ein Ton, der für ein
  Spiel in dessen eigenem Panel gewählt ist, hat Vorrang, nur bleibt ein stumm gestelltes Spiel
  stumm.
- **Emulatoren und Recomp** gibt jeder Konsole ein eigenes Preset und einen eigenen Ton: **Xbox 360:
  Xenia, recomp, profiles**, **PlayStation 3: RPCS3, recomp**, **PlayStation 4: shadPS4, recomp** und
  **PlayStation 5: Kyty**. Neu kompilierte PC-Ports folgen der Wahl ihrer Konsole. **Wie
  Haupt-Preset** behält die Haupteinstellungen.
- Die Lautstärke reicht beim Popup von 0 % bis 200 %. Windows-Benachrichtigungen spielen in der
  Systemlautstärke.
- Die Dauer folgt dem Preset oder einer festen Zeit. Spielzeit-Benachrichtigungen sind stumm.

Ein geteiltes Preset kann einen eigenen Ton mitbringen, der den hier gewählten ersetzt. Siehe
[Ein Preset teilen](presets.md#share-a-preset).

## Position und Größe {#position-and-scale}

Wählen Sie eine Ecke, einen Rand oder die Mitte. Die Position wird am ganzen Bildschirm gemessen, ein
Popup unten sitzt also am Bildschirmrand, nicht über der Taskleiste. **Popup neu positionieren** lässt
Sie es beliebig hinziehen; dieser eigene Platz bleibt genau so und wird zurück ins Bild geholt, wenn
sein Monitor fehlt. **Größe** skaliert das ganze Popup.

Bei mehreren Bildschirmen erscheint das Popup auf dem Bildschirm des Spiels, das Sie spielen.
Windows-Benachrichtigungen erscheinen immer auf dem Hauptbildschirm.

Im Modus Erweitert geben **Fortschrittsposition** und **Fortschrittsgröße** den Fortschritts-Popups
(50 Gegner besiegen, 100 km fahren) eigenen Platz und eigene Größe. **Fortschrittsetappen** (Modus
Erweitert) zeigt eine Fortschrittsbenachrichtigung nur, wenn ein Zähler weitere 10, 25 oder 50 %
seines Ziels überschreitet. Die Freischaltung selbst wird immer angezeigt.

Die Overlay-Liste hat eigene Tastenkürzel (siehe die
[Overlay-Anleitung](overlay.md#keyboard-shortcuts-overlay-open)) und lässt sich mit dem Gamepad
steuern (siehe die [Controller-Anleitung](controller.md)).

## Verhalten pro Spiel {#per-game-behavior}

Öffnen Sie das Werkzeug-Panel eines Spiels und wählen Sie **Benachrichtigung**, um ihm eigenes
Preset, eigene Position, eigenen Ton oder eigene Größe zu geben. Was Sie nicht ändern, folgt der
allgemeinen Einstellung. Die Testschaltflächen dort zeigen dieses Spiel mit seinem Bild, ohne Ihren
Fortschritt zu berühren. Ein Rechtsklick auf ein Spiel und **Fortschrittsbenachrichtigungen
stummschalten** bringt seine Fortschritts-Popups zum Schweigen und behält seine Freischaltungen.

Ein seltener Erfolg zeigt seine Freischaltrate und den Selten-Stil des Presets: **Gold** bei 5 % oder
weniger, **Silber** bis 10 %, **Bronze** bis 15 %. Ändern Sie diese Grenzen unter **Einstellungen →
Allgemein → Seltenheitsschwellen** auf Benutzerdefiniert (Modus Erweitert).

### Trophäenmodus {#trophy-mode}

Stellen Sie **Einstellungen → Allgemein → Seltenheitsabzeichen** auf **Alle, im PlayStation-Stil**,
um jeden Erfolg nach seiner Freischaltrate einzustufen, wie PlayStation-Trophäen: Gold unter 20 %,
Silber unter 50 %, sonst Bronze oder wenn die Rate unbekannt ist. **Seltenheitsschwellen** verschiebt
diese Grenzen. Die Stufen erscheinen auf der Spielseite, im Overlay, im Profil und in den
Benachrichtigungen.

Jede Quelle kann das Platin-Popup zeigen, wenn ein Spiel abgeschlossen ist. Der eigene Erfolg „alle
Erfolge holen“ eines Spiels zählt als sein Platin. Mit einem PlayStation-Konto, verbunden unter
**Einstellungen → Konten**, nutzt ein Spiel, das auch für PlayStation erschien, seine echte
Trophäenliste: Jeder Erfolg übernimmt die Stufe der passenden Trophäe, und das echte Platin erscheint
mit Namen und Symbol. PlayStation-Emulatoren behalten ihre eigenen Trophäen.

Standardmäßig kommt das Platin, wenn das Hauptspiel fertig ist, wie auf PlayStation, ohne DLC. In
einem Spiel mit DLC blendet **Nur Platin** auf der Spielseite aus, was das Platin nicht braucht.
**Einstellungen → Benachrichtigung → Platin verlangt** wechselt zwischen **Basisspiel** und **Mit
DLC**.

Erfolge, die Steam aus einem Spiel entfernt hat, zählen nicht mehr: Sie bleiben ausgegraut unten in
der Liste, markiert mit *Nicht mehr auf Steam*. AW Next bemerkt das innerhalb von 3 Tagen, oder sofort
mit **Einstellungen → Erweitert → Erfolgslisten erneut prüfen**.

<div align="center">
<picture><source srcset="../assets/shot/trophy-profile.webp 640w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/trophy-profile.png" width="440" height="148" alt="Die Profilkopfzeile mit der Zahl der Platin-, Gold-, Silber-, Bronze- und gewöhnlichen Trophäen" loading="lazy" decoding="async"></picture><br>
<sub>Das Profil zählt jede Freischaltung nach Stufe, mit Platin für abgeschlossene Spiele</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/trophy-game-panel.webp 800w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/trophy-game-panel.png" width="560" height="672" alt="Eine Spielseite, auf der jeder Erfolg Gold, Silber oder Bronze ist" loading="lazy" decoding="async"></picture><br>
<sub>Auf der Seite eines Spiels trägt jeder Erfolg seine Stufe und den Anteil der Spieler, die ihn haben</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-trophy.webp 594w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup-trophy.png" width="440" height="126" alt="Ein Freischalt-Popup im Gold-Stil" loading="lazy" decoding="async"></picture><br>
<sub>Eine Gold-Freischaltung im Preset AW Next</sub>
</div>

## Freischaltungen im Stream zeigen (OBS) {#show-unlocks-on-stream-obs}

Das Popup als Fenster aufzunehmen funktioniert nicht, weil es nur ein paar Sekunden lebt. Nutzen Sie
stattdessen eine **Browser**-Quelle.

1. Unter **Einstellungen → Aufnahmen → OBS-Browserquelle** (Modus Erweitert) öffnet
   **Vorschau** die Seite im Browser mit einer Beispiel-Freischaltung alle zehn Sekunden, und **Link
   kopieren** kopiert ihre Adresse.
2. In OBS: **+ → Browser**, und die Adresse in **URL** einfügen.
3. Beliebige **Breite** und **Höhe** einstellen. Die Karte füllt den Rahmen.

Die Quelle zeigt dasselbe Preset, Bild und dieselbe Seltenheit wie das Popup, und die
Testschaltflächen erscheinen dort unabhängig vom Zustellmodus.

> [!TIP]
> **Eine größere Quelle ergibt eine schärfere Karte.** Machen Sie die Quelle etwa doppelt so groß wie
> das Preset und verkleinern Sie sie in der Szene um die Hälfte. `http://127.0.0.1:8082/obs/_config`
> nennt beide Größen.

### Optionen {#options}

An die Adresse anhängen, `?first=x&then=y`:

| Option | Wirkung |
|---|---|
| `?test=1` | Alle zehn Sekunden eine Beispiel-Freischaltung, um die Quelle zu platzieren. Danach entfernen. |
| `?scale=2` | Ein fester Zoom, statt die Quelle zu füllen. `?scale=app` nutzt die Größe aus den Einstellungen. |
| `?duration=8000` | Hält jede Karte so viele Millisekunden auf dem Bildschirm. |
| `?sound=1` | Spielt den Benachrichtigungston in der Quelle ab, damit er ohne Desktop-Audio in den Stream kommt. Haken Sie **Audio über OBS steuern** an der Quelle an. |
| `/obs/preset/Xbox/` | Nutzt dieses Preset für den Stream, egal was der Desktop nutzt. Eigene Presets gehen auch. |

### Hinweise {#notes}

- Die Seite bleibt zwischen Freischaltungen leer und kostet nichts, bis eine kommt.
- Nur dieser PC kann sie erreichen.
- Nur die zuerst gestartete Kopie von AW Next bedient die Adresse. Belegt eine zweite Kopie oder ein
  anderes Programm Port 8082, bleibt die Quelle leer: Schließen Sie das andere, dann verbindet sie
  sich in Sekunden neu.
- Bleibt die Quelle bei einer echten Freischaltung leer, prüfen Sie, ob die Testschaltflächen gehen,
  dann ob die Zeile **Websocket** an ist.

## Erfolge auf Steams Bibliotheksseiten {#achievements-on-steams-library-pages}

Steam zeigt für eine Nicht-Steam-Verknüpfung keine Erfolge. Das Millennium-Plugin von AW Next (im
Ordner `millennium/` des Repositorys) fügt sie der Seite der Verknüpfung hinzu: Steams eigenen
Erfolgsbereich, den Zähler, die volle Liste und den Big-Picture-Tab „Ihre Inhalte“. Eine Verknüpfung
wird am besten erkannt, wenn sie dieselbe exe startet wie die **Programmdatei** des Spiels in AW Next.
Die Playnite-Erweiterung in `playnite/` tut dasselbe für eine Playnite-Bibliothek und funktioniert
auch bei geschlossenem AW Next, anhand der Liste des letzten Scans. Die README beider erklärt die
Installation. Unter Windows hält AW Next beide nach der Installation aktuell.

Für ein anderes Plugin verbinden Sie sich mit `ws://127.0.0.1:8082` und fragen nach einem Spiel:

```json
{ "cmd": "bridge-game", "id": "r1", "exe": "D:\\Games\\Pinyon Shift\\pinyon_shift.exe", "launchOptions": "", "steamAppId": 0, "name": "Forza Horizon" }
```

Jedes Feld außer `cmd` ist optional. AW Next versucht die exe, einen Spielordner oder ein ROM in den
Startoptionen, die Steam-AppID, einen Launcher im Spielordner, den exe-Namen und dann den genauen
Titel, und antwortet „nicht gefunden“, wenn ein Schritt zu mehreren Spielen passt. Die Antwort:

```json
{ "cmd": "bridge-game", "id": "r1", "bridge": 1, "found": true,
  "game": { "id": "x360-4D5309C9", "name": "Forza Horizon", "total": 50, "unlocked": 12,
    "achievements": [{ "id": "1", "name": "...", "description": "...", "icon": "https://...", "iconLocked": "https://...",
      "hidden": false, "rarity": 12.5, "unlocked": true, "unlockedAt": 1790000000 }] } }
```

- `unlockedAt` ist in Unix-Sekunden. `rarity` und `progress` (`{ "current": 6, "max": 50 }`) gibt es
  nur, wenn sie bekannt sind. Ein auf diesem PC gespeichertes Symbol kommt als Adresse
  `http://127.0.0.1:8082/bridge/icon/...`.
- Trägt eine Freischaltung im Feed die `id` des Spiels in `appID`, fragen Sie erneut, um zu
  aktualisieren.
- Nur Steams eigene Seiten (`https://steamloopback.host`) und native Programme dürfen sich verbinden;
  Websites werden abgewiesen. Ein gesetztes Websocket-Passwort ist Pflicht.
- Verbinden Sie sich nicht als `?client=decky`: Das sagt AW Next, dass Steam die Benachrichtigungen
  zeigt, und AW Next schaltet dann sein eigenes Popup ab.

## Screenshot-Erinnerungen {#screenshot-souvenirs}

**Screenshot beim Freischalten** (**Einstellungen → Aufnahmen**) speichert kurz nach dem Erscheinen eines Erfolgs ein Bild des
Bildschirms, Popup inklusive, als `<folder>\<game>\<achievement> - <date>.png`. Der Ordner ist
`Pictures\Achievement Watcher Next`, sofern Sie keinen anderen wählen; **Ordner öffnen** öffnet ihn.
Bei mehreren Monitoren wird der des Spiels aufgenommen.

**HDR-Screenshots** (Modus Erweitert, Windows) steht auf **Automatisch**: Ist Windows-HDR auf dem
Bildschirm des Spiels aktiv, werden die Farben umgerechnet, damit das Bild nicht ausgewaschen wirkt.
Scheitert das, wird ein normaler Screenshot gemacht, es geht also nichts verloren.

## Videoclips {#video-clips}

**Videoclip beim Freischalten** (**Einstellungen → Aufnahmen**), aus, bis Sie es einschalten, funktioniert wie das Trophäenvideo
einer Konsole. Während ein verfolgtes Spiel läuft, bleiben die letzten Sekunden im Speicher. Erscheint
ein Erfolg, wird der Abschnitt darum als `<folder>\<game>\<achievement> - <date>.mp4` gespeichert, in
`Videos\Achievement Watcher Next`, sofern Sie keinen anderen Ordner wählen. Kurz nacheinander
freigeschaltete Erfolge teilen sich einen Clip, außer **Kurz nacheinander freigeschaltet** steht auf
**Einer pro Erfolg**.

| Einstellung | Auswahl | Standard |
|---|---|---|
| Clip-Länge | 10 bis 60 Sekunden | 20 s |
| Vor der Freischaltung | Von 0 Sekunden bis zum ganzen Clip. Erhöhen, wenn Benachrichtigungen in schweren Spielen spät kommen | Halber Clip |
| Format | H.264, HEVC oder AV1, als MP4 | H.264 |
| Auflösung | Bildschirm, 2160p, 1440p, 1080p oder 720p, nie über dem Bildschirm | 1080p |
| Bildrate | 30 FPS, 60 FPS oder Frei (die Rate Ihres Bildschirms) | 30 FPS |
| Qualität | Niedrig, Mittel oder Hoch | Mittel |
| Ton | Nur das Spiel oder der ganze PC | Nur Spiel |
| Aufnahmebereich | Das Spielfenster oder der ganze Bildschirm | Spielfenster |
| Kurz nacheinander freigeschaltet | Ein Clip für alle oder einer pro Erfolg | Ein Clip |

<div align="center">
<picture><source srcset="../assets/shot/video-clip-panel-800.webp 800w, ../assets/shot/video-clip-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/video-clip-panel.png" width="720" height="529" alt="Einstellungen, Aufnahmen: der Abschnitt Videoclip mit seinem Schalter" loading="lazy" decoding="async"></picture><br>
<sub>Der Abschnitt Videoclip liegt im Tab Aufnahmen und ist aus, bis Sie ihn einschalten</sub>
</div>

Die meisten Zeilen erscheinen nur im Modus Erweitert. Die darunter angegebene Größe ist das Maximum
eines Clips.

- **Kosten.** Nichts läuft, solange kein Spiel läuft. Die Aufnahme nutzt den Video-Encoder der
  Grafikkarte, deutlich unter 1 % des Prozessors und etwa 70 bis 110 MB Speicher. Vor einer
  Freischaltung wird nichts geschrieben.
- **Format.** H.264 spielt überall, auch auf Discord und Handys. HEVC und AV1 ergeben kleinere
  Dateien; AV1 braucht eine GeForce RTX 40, Radeon RX 7000, Intel Arc oder neuer. Ohne das gewählte
  Format wird in H.264 aufgenommen. Eine Karte ohne H.264-Encoder nimmt mit dem Prozessor auf, mit
  höchstens 1080p und 30 FPS.
- **Spielfenster** filmt nur das Spiel, ohne andere Fenster oder Popups von AW Next. Unter Windows 10
  wird der Bildschirm auf das Spielfenster zugeschnitten, ein Fenster über dem Spiel ist also zu
  sehen. **Ganzer Bildschirm** filmt den Monitor des Spiels, Popups inklusive. Ein sehr altes Spiel im
  exklusiven Vollbild kann schwarze Bilder liefern.
- **Nur Spiel** lässt Sprachchat und Musik weg. Geht das nicht, wird der ganze PC aufgenommen.
- Mit Windows-HDR bekommen Clips dieselbe Farbkorrektur wie Screenshots.
- Antwortet der Recorder nicht mehr, startet AW Next ihn neu und gibt für dieses Spiel nach fünf
  Versuchen auf.

## Eine Erinnerung wieder ansehen {#seeing-a-souvenir-again}

Klicken Sie mit rechts auf einen freigeschalteten Erfolg und wählen Sie **Screenshot anzeigen** oder
**Videoclip anzeigen**, um ihn in einem Betrachter zu öffnen, mit **Im Ordner anzeigen**, um die Datei
zu finden. Im Overlay öffnen die kleinen Schaltflächen unter **Freigeschaltet** denselben Betrachter;
am Controller blättern links und rechts, A spielt einen Clip ab und B schließt. Ein umbenanntes Spiel
oder eine andere App-Sprache lässt die Zuordnung nicht verloren gehen.

## Wenn ein Test oder eine Freischaltung nicht erscheint {#if-a-test-or-unlock-does-not-appear}

1. Prüfen Sie, ob Benachrichtigungen an sind, und lesen Sie die Zeile Benachrichtigungen im Panel
   **[Game Health](game-health.md)** des Spiels.
2. Prüfen Sie, ob die Hintergrundverfolgung läuft.
3. Für das Popup ein gültiges Preset wählen und außerhalb eines Spiels im exklusiven Vollbild erneut
   testen, oder **Automatisch** nutzen.
4. Versteckt ein Vollbildspiel oder Nicht stören die Windows-Benachrichtigungen, schalten Sie
   **Prioritätsbenachrichtigungen** ein und bestätigen Sie die Windows-Anfrage.
5. Prüfen Sie AW Next in den Windows-Einstellungen für Benachrichtigungen.
6. Öffnen Sie **Einstellungen → Erweitert → Diagnose** und sehen Sie sich die Protokolle an.

Hilft das nicht, siehe [Fehlerbehebung](troubleshooting.md#notifications-do-not-appear).

---

**Weiter:** [Benachrichtigungs-Presets](presets.md) - das Aussehen des Popups und wie man ein
eigenes macht.

<div align="center">

[← Dokumentation](README.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
