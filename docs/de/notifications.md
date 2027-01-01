---
title: "Erfolgsbenachrichtigungen und Popups"
description: "Overlay-Popups oder Windows-Benachrichtigungen: Zustellmodi, Automatisch, Töne, Position, Trophäenmodus, OBS, Screenshot-Erinnerungen und Videoclips."
---

# Erfolgs&shy;benachrichtigungen und Popups

AW Next meldet eine Freischaltung mit einer Windows-Benachrichtigung (Toast), einem Popup über dem Spiel (dem Overlay) oder beidem. Der Standard, **Automatisch**, wählt für jedes Spiel das passende: Die meisten ändern nichts.

Alles hier steht unter **Einstellungen > Benachrichtigung**, außer Screenshots, Clips und der OBS-Quelle: Sie stehen unter **Einstellungen > Aufnahmen**.

Unter Linux ist die Benachrichtigung die des Desktops (GNOME oder KDE), und das Overlay funktioniert genauso. Nicht stören und Prioritätsbenachrichtigungen dort behandelt [Unterstützte Desktops](linux.md#supported-desktops).

<div align="center">
<picture><source srcset="../assets/shot/notifications-panel-800.webp 800w, ../assets/shot/notifications-panel-1280.webp 1280w, ../assets/shot/notifications-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notifications-panel.png" width="720" height="528" alt="Einstellungen - Benachrichtigung"></picture><br>
<sub>Ein Zustellmodus, ein Preset - Automatisch erledigt den Rest</sub>
</div>

## Einen Zustellmodus wählen {#choose-a-delivery-mode}

| Modus | Was Sie bekommen |
|---|---|
| **Automatisch** (Standard) | Das Popup über dem Spiel, wenn es angezeigt werden kann, sonst eine Windows-Benachrichtigung. |
| **In-Game-Overlay** | Immer das Popup, auch im exklusiven Vollbild, wo es unsichtbar bleiben kann. Kann es gar nicht angezeigt werden, kommt stattdessen eine Windows-Benachrichtigung. |
| **Windows-Benachrichtigung** | Immer die Windows-Benachrichtigung. |
| **Beide** | Beides gleichzeitig. |

Das Bibliotheksfenster kann geschlossen bleiben: Die Hintergrundverfolgung verschickt die Benachrichtigungen.

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-800.webp 800w, ../assets/shot/notification-popup.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup.png" width="440" height="126" alt="Ein Freischalt-Popup" loading="lazy" decoding="async"></picture><br>
<sub>Das Overlay-Popup, gezeichnet vom gewählten Preset mit dem Bild des Spiels</sub>
</div>

> [!TIP]
> Nutzen Sie nach einem Moduswechsel die Testschaltflächen. Ein gelungener Test beweist die Anzeige; eine echte Freischaltung braucht außerdem ein richtig verfolgtes Spiel.

### Wie Automatisch entscheidet {#how-automatic-decides}

| Lage | Was passiert |
|---|---|
| Nichts verdeckt den Bildschirm, oder das Spiel läuft rahmenlos oder im Fenster | Das Popup über dem Spiel. |
| Das Spiel läuft im normalen **Vollbild** (die meisten Spiele) | Eine Windows-Benachrichtigung über dem Spiel, ohne ihm den Fokus zu nehmen. |
| Das Spiel nutzt **exklusives Vollbild** (ältere Spiele, viele OpenGL-Spiele) | Windows zeichnet nichts darüber. Die Benachrichtigung wartet im Infocenter; Ton und Controller-Vibration kommen trotzdem. Stellen Sie das Spiel auf rahmenlos, um sie zu sehen. |
| Das Popup kann nicht gezeichnet werden oder ist gescheitert | Eine Windows-Benachrichtigung. Nach einem Fehler werden zehn Minuten lang Windows-Benachrichtigungen genutzt, dann wird das Popup erneut versucht. |

Dieselbe Freischaltung wird nie doppelt gemeldet. AW Next schleust nichts in Spiele ein.

Das Panel [Game Health](game-health.md) eines Spiels hat eine Zeile Benachrichtigungen. Sie sagt, wie die letzte Benachrichtigung zugestellt wurde und warum, etwa *Funktioniert - Windows-Ersatz aktiv*, und ob Windows sie zurückgehalten hat.

### Lokale Übertragung {#local-broadcast}

**Lokale Übertragung (port 8082)** (Modus Erweitert) gibt jede Benachrichtigung an andere Programme auf diesem PC weiter, etwa Stream-Overlays.

- Sie ist standardmäßig an, nur von diesem PC erreichbar und zeigt selbst nichts.
- Schalten Sie sie aus, wenn Sie sie nicht nutzen.
- Dieselbe Adresse bedient die [OBS-Browserquelle](#show-unlocks-on-stream-obs).

### Zustellung unter Linux {#delivery-on-linux}

Unter Linux legt **Zustellung unter Linux** fest, wie jede Art von Benachrichtigung ankommt: Freischaltungen, seltene Freischaltungen, 100 % Abschluss, jeder Emulator, Fortschritt und Spielzeit.

| Auswahl | Was du bekommst |
|---|---|
| **Automatisch** (Standard) | Folgt dem Modus oben und nutzt im Spielmodus die Steam-Benachrichtigung, wenn das Decky-Plugin installiert ist. |
| **Animiertes Popup** | Das eigene Popup von AW Next. |
| **Steam-Benachrichtigung (Decky)** | Die eigene Benachrichtigung von Steam, über das [Decky-Plugin](#the-decky-plugin). |
| **Systembenachrichtigung** | Die Benachrichtigung des Desktops. |

## Windows-Prioritätsbenachrichtigungen {#priority-windows-notifications}

Vollbildspiele und automatische Windows-Regeln können **Nicht stören** einschalten, was normale Benachrichtigungen versteckt. **Prioritätsbenachrichtigungen** lässt Freischaltungen durch.

1. Schalten Sie **Prioritätsbenachrichtigungen** ein.
2. Windows fragt einmal, ob AW Next solche senden darf. Bestätigen Sie.

Die Antwort lässt sich später in den Windows-Einstellungen für Benachrichtigungen ändern. Die Option ist standardmäßig aus, gilt nur für Freischaltungen und Abschlüsse (nicht Fortschritt oder Spielzeit) und braucht Windows 11. Unter Windows 10 bewirkt sie nichts. Siehe [Microsofts Dokumentation zu App-Benachrichtigungen](https://learn.microsoft.com/en-us/windows/apps/develop/notifications/app-notifications/app-notifications-content).

## Von Steam gestartete Spiele {#games-steam-runs}

Steam zeigt für die Spiele, die es startet, ein eigenes Popup, daher schweigt AW Next dort standardmäßig.

- Schalten Sie **Spiele des Steam-Clients** ein, um auch die Benachrichtigung von AW Next zu bekommen, mit Ton, Seltenheit und Screenshot. Das gilt auch für Spiele, die über SteamTools, LuaTools oder GreenLuma hinzugefügt wurden.
- Um nur die von AW Next zu behalten, schalten Sie **Steam > Einstellungen > Benachrichtigungen > Ich schalte einen Erfolg frei** aus.

## Aussehen und Ton {#look-and-sound}

### Das Aussehen des Popups {#the-popups-look}

Das Aussehen des Popups ist ein **Preset**: zehn liegen der App bei, und Sie können eigene gestalten und teilen. Siehe [Benachrichtigungs-Presets](presets.md). **Deckkraft** (30 % bis 100 %) bestimmt, wie durchsichtig das Popup ist.

### Töne {#sounds}

- **Ton** nimmt Dateien im Format `.wav`, `.mp3`, `.ogg`, `.flac`, `.m4a` oder `.aac`. **Zufällig** spielt jedes Mal eine andere Ihrer Dateien.
- **Ton für seltene Erfolge**, **Ton für 100 % Abschluss** und **Ton für Fortschritt** (Modus Erweitert) geben diesen Popups einen eigenen Ton, oder **Keine** für Stille.
- **Ton für Bronze**, **Ton für Silber** und **Ton für Gold** (Modus Erweitert) folgen der Stufe, die das Popup zeigt, in beiden Seltenheitsanzeigen und bei echten Konsolentrophäen. Auf **Wie Freischaltungen** behalten sie den Ton für seltene Erfolge bei, falls er gilt, sonst den üblichen Ton. Jede Stufe hat auch eine eigene Lautstärke.
- Ein Ton, der für ein Spiel in dessen eigenem Panel gewählt ist, hat Vorrang, nur bleibt ein stumm gestelltes Spiel stumm.
- Ein geteiltes Preset kann einen eigenen Ton mitbringen, der den hier gewählten ersetzt. Siehe [Ein Preset teilen](presets.md#share-a-preset).
- Die Lautstärke reicht beim Popup von 0 % bis 200 %. **Lautstärke für seltene**, **Lautstärke für Platin** und **Lautstärke für Fortschritt** (Erweiterter Modus) geben diesen Popups eine eigene Lautstärke; auf dem Standardwert folgen sie der Hauptlautstärke. Windows-Benachrichtigungen spielen in der Systemlautstärke.
- Die Dauer folgt dem Preset oder einer festen Zeit. Spielzeit-Benachrichtigungen sind stumm.

### Emulatoren und Recomp {#emulators-and-recomp}

**Emulatoren und Recomp** gibt jeder Konsole ein eigenes Preset, einen eigenen Ton und eine eigene Lautstärke:

- **Xbox 360: Xenia, recomp, profiles**
- **PlayStation 3: RPCS3, recomp**
- **PlayStation 4: shadPS4, recomp**
- **PlayStation 5: Kyty**

Neu kompilierte PC-Ports folgen der Wahl ihrer Konsole. **Wie Haupt-Preset** behält die Haupteinstellungen.

## Position und Größe {#position-and-scale}

Wählen Sie eine Ecke, einen Rand oder die Mitte. Die Position wird am ganzen Bildschirm gemessen, ein Popup unten sitzt also am Bildschirmrand, nicht über der Taskleiste.

- **Popup neu positionieren** lässt Sie es beliebig hinziehen. Dieser eigene Platz bleibt genau so und wird zurück ins Bild geholt, wenn sein Monitor fehlt.
- **Größe** skaliert das ganze Popup.
- **Position je Vorlage** im Tab **Benachrichtigungs-Presets** gibt einer Vorlage ihre eigene Position und ihren eigenen Abstand zum Rand, damit die Vorlage eines Emulators in einer anderen Ecke stehen kann. **Wie Haupt-Preset** folgt den Einstellungen oben, und eine im eigenen Bereich eines Spiels gewählte Position hat weiterhin Vorrang.
- Bei mehreren Bildschirmen erscheint das Popup auf dem Bildschirm des Spiels, das Sie spielen. Windows-Benachrichtigungen erscheinen immer auf dem Hauptbildschirm.

### Fortschritts-Popups {#progress-popups}

Fortschritts-Popups melden, dass ein Zähler vorrückt (50 Gegner besiegen, 100 km fahren).

- **Fortschrittsposition** und **Fortschrittsgröße** (Modus Erweitert) geben ihnen eigenen Platz und eigene Größe.
- **Fortschrittsetappen** (Modus Erweitert) zeigt eine nur, wenn ein Zähler weitere 10, 25 oder 50 % seines Ziels überschreitet. Die Freischaltung selbst wird immer angezeigt.

Die Overlay-Liste hat eigene Tastenkürzel (siehe die [Overlay-Anleitung](overlay.md#keyboard-shortcuts-overlay-open)) und lässt sich mit dem Gamepad steuern (siehe die [Controller-Anleitung](controller.md)).

### Spielzeit-Popups {#playtime-popups}

Ist **Spielzeit-Benachrichtigungen** an, meldet ein Popup den Start eines Spiels und beim Beenden, wie lange du gespielt hast.

- **Vorlage beim Spielstart** und **Vorlage am Sitzungsende** wählen die Vorlage, die das jeweilige Popup zeichnet, so können beide verschieden aussehen. **Wie Freischaltungen** behält Vorlage und Position der Freischaltungen. Eine andere Vorlage gilt für jedes Spiel, auch für eines mit eigener Vorlage, an der Position, die **Position je Vorlage** ihr gibt, falls vorhanden.
- **Spielstart** und **Sitzungsende** nehmen deinen eigenen Titel und Text: `{game}` ist der Name des Spiels, `{duration}` die gespielte Zeit. Ein leeres Feld behält den üblichen Text. Popup und Systembenachrichtigung zeigen dieselben Worte.
- **Fortschrittsbalken für Erfolge** (standardmäßig aus) ergänzt beide Popups und die Systembenachrichtigungen um einen Balken mit den bisher freigeschalteten Erfolgen, zum Beispiel 12/50. Das Spiel muss in der Bibliothek eine Erfolgsliste haben.
- In **Benachrichtigungs-Presets** zeigen **Spielzeit Start** und **Spielzeit Ende** über der Vorschau, wie eine Vorlage sie zeichnet.

## Verhalten pro Spiel {#per-game-behavior}

Öffnen Sie das Werkzeug-Panel eines Spiels und wählen Sie **Benachrichtigung**, um ihm eigenes Preset, eigene Position, eigenen Ton oder eigene Größe zu geben.

- Was Sie nicht ändern, folgt der allgemeinen Einstellung.
- Die Testschaltflächen dort zeigen dieses Spiel mit seinem Bild, ohne Ihren Fortschritt zu berühren.
- Ein Rechtsklick auf ein Spiel und **Fortschrittsbenachrichtigungen stummschalten** bringt seine Fortschritts-Popups zum Schweigen und behält seine Freischaltungen.
- Für ein Spiel, das eigene Erfolgs-Popups zeigt, klicken Sie es mit der rechten Maustaste an und entfernen den Haken bei **Spieleinstellungen > Benachrichtigungen anzeigen**. AW Next verfolgt es weiter, zeigt dafür aber kein Popup und keine Systembenachrichtigung mehr, auch nicht für die Spielzeit. Screenshots, Clips und die OBS-Browserquelle folgen seinen Freischaltungen weiterhin.

### Seltene Erfolge {#rare-achievements}

Ein seltener Erfolg zeigt seine Freischaltrate und den Selten-Stil des Presets:

| Stufe | Freischaltrate |
|---|---|
| **Gold** | 5 % oder weniger |
| **Silber** | bis 10 % |
| **Bronze** | bis 15 % |

Ändern Sie diese Grenzen unter **Einstellungen > Allgemein > Seltenheitsschwellen** auf Benutzerdefiniert (Modus Erweitert).

### Trophäenmodus {#trophy-mode}

Stellen Sie **Einstellungen > Allgemein > Seltenheitsabzeichen** auf **Alle, im PlayStation-Stil**, um jeden Erfolg nach seiner Freischaltrate einzustufen, wie PlayStation-Trophäen:

| Stufe | Freischaltrate |
|---|---|
| **Gold** | unter 20 % |
| **Silber** | unter 50 % |
| **Bronze** | sonst, oder wenn die Rate unbekannt ist |

**Seltenheitsschwellen** verschiebt diese Grenzen. Die Stufen erscheinen auf der Spielseite, im Overlay, im Profil und in den Benachrichtigungen.

<div align="center">
<picture><source srcset="../assets/shot/trophy-profile-800.webp 800w, ../assets/shot/trophy-profile-1280.webp 1280w, ../assets/shot/trophy-profile.webp 1410w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/trophy-profile.png" width="440" height="95" alt="Die Profilkopfzeile mit der Zahl der Platin-, Gold-, Silber-, Bronze- und gewöhnlichen Trophäen" loading="lazy" decoding="async"></picture><br>
<sub>Das Profil zählt jede Freischaltung nach Stufe, mit Platin für abgeschlossene Spiele</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/trophy-game-panel-800.webp 800w, ../assets/shot/trophy-game-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/trophy-game-panel.png" width="560" height="671" alt="Eine Spielseite, auf der jeder Erfolg Gold, Silber oder Bronze ist" loading="lazy" decoding="async"></picture><br>
<sub>Auf der Seite eines Spiels trägt jeder Erfolg seine Stufe und den Anteil der Spieler, die ihn haben</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-trophy-800.webp 800w, ../assets/shot/notification-popup-trophy.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup-trophy.png" width="440" height="126" alt="Ein Freischalt-Popup im Gold-Stil" loading="lazy" decoding="async"></picture><br>
<sub>Eine Gold-Freischaltung im Preset AW Next</sub>
</div>

### Platin {#platinum}

- Jede Quelle kann das Platin-Popup zeigen, wenn ein Spiel abgeschlossen ist. Der eigene Erfolg „alle Erfolge holen“ eines Spiels zählt als sein Platin. Ein Erfolg „alle Trophäen sammeln“ zählt ebenfalls, wenn Sie ihn als letzten freischalten: Das Platin-Popup zeigt ihn dann einmal, mit seinem Namen und Symbol.
- Mit einem PlayStation-Konto, verbunden unter **Einstellungen > Konten**, nutzt ein Spiel, das auch für PlayStation erschien, seine echte Trophäenliste: Jeder Erfolg übernimmt die Stufe der passenden Trophäe, und das echte Platin erscheint mit Namen und Symbol. PlayStation-Emulatoren behalten ihre eigenen Trophäen.
- Standardmäßig kommt das Platin, wenn das Hauptspiel fertig ist, wie auf PlayStation, ohne DLC. **Einstellungen > Benachrichtigung > Platin verlangt** wechselt zwischen **Basisspiel** und **Mit DLC**. Mit **Mit DLC** erscheint der eigene Platin-Erfolg eines Spiels als gewöhnlicher Erfolg, wenn Sie ihn vor dem Rest der Liste erhalten. Das Platin kommt, wenn alles freigeschaltet ist.
- **Einstellungen > Benachrichtigung > PlayStation-Trophäenbilder** (standardmäßig aus) gibt einer Freischaltung das Bild ihrer PlayStation-Trophäe, wenn dieses Bild keinen Hintergrund hat. Viele Trophäen sind selbst einfache Quadrate: Diese und Spiele ohne PlayStation-Liste behalten ihr übliches Bild.
- In einem Spiel mit DLC blendet **Nur Platin** auf der Spielseite aus, was das Platin nicht braucht.
- **Solo-Platin** auf derselben Seite nimmt die Mehrspieler- und Online-Erfolge eines Spiels vom Platin aus. Mit einem Rechtsklick auf einen Erfolg nimmst du ihn aus oder zählst ihn wieder mit.

Erfolge, die Steam aus einem Spiel entfernt hat, zählen nicht mehr: Sie bleiben ausgegraut unten in der Liste, markiert mit *Nicht mehr auf Steam*. AW Next bemerkt das innerhalb von 3 Tagen, oder sofort mit **Einstellungen > Erweitert > Erfolgslisten erneut prüfen**.

## Freischaltungen im Stream zeigen (OBS) {#show-unlocks-on-stream-obs}

Das Popup als Fenster aufzunehmen funktioniert nicht, weil es nur ein paar Sekunden lebt. Nutzen Sie stattdessen eine **Browser**-Quelle.

1. Unter **Einstellungen > Aufnahmen > OBS-Browserquelle** (Modus Erweitert) öffnet **Vorschau** die Seite im Browser mit einer Beispiel-Freischaltung alle zehn Sekunden, und **Link kopieren** kopiert ihre Adresse.
2. In OBS: **+ > Browser**, und die Adresse in **URL** einfügen.
3. Beliebige **Breite** und **Höhe** einstellen. Die Karte füllt den Rahmen.

Die Quelle zeigt dasselbe Preset, Bild und dieselbe Seltenheit wie das Popup, und die Testschaltflächen erscheinen dort unabhängig vom Zustellmodus.

> [!TIP]
> **Eine größere Quelle ergibt eine schärfere Karte.** Machen Sie die Quelle etwa doppelt so groß wie das Preset und verkleinern Sie sie in der Szene um die Hälfte. `http://127.0.0.1:8082/obs/_config` nennt beide Größen.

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
- Nur die zuerst gestartete Kopie von AW Next bedient die Adresse. Belegt eine zweite Kopie oder ein anderes Programm Port 8082, bleibt die Quelle leer: Schließen Sie das andere, dann verbindet sie sich in Sekunden neu.
- Bleibt die Quelle bei einer echten Freischaltung leer, prüfen Sie, ob die Testschaltflächen gehen, dann ob die Zeile **Lokale Übertragung (port 8082)** an ist.

## Erfolge auf Steams Bibliotheksseiten {#achievements-on-steams-library-pages}

Steam zeigt für eine Nicht-Steam-Verknüpfung keine Erfolge. Zwei Erweiterungen schließen diese Lücke:

- Das Millennium-Plugin (im Ordner `millennium/` des Repositorys) fügt sie der Seite der Verknüpfung hinzu: Steams eigenen Erfolgsbereich, den Zähler, die volle Liste und den Big-Picture-Tab „Ihre Inhalte“. Eine Verknüpfung wird am besten erkannt, wenn sie dieselbe exe startet wie die **Programmdatei** des Spiels in AW Next.
- Die Playnite-Erweiterung in `playnite/` tut dasselbe für eine Playnite-Bibliothek und funktioniert auch bei geschlossenem AW Next, anhand der Liste des letzten Scans.

Die README beider erklärt die Installation. Unter Windows hält AW Next beide nach der Installation aktuell.

### Ein eigenes Plugin schreiben {#write-your-own-plugin}

Verbinden Sie sich mit `ws://127.0.0.1:8082` und fragen Sie nach einem Spiel:

```json
{ "cmd": "bridge-game", "id": "r1", "exe": "D:\\Games\\Pinyon Shift\\pinyon_shift.exe", "launchOptions": "", "steamAppId": 0, "name": "Forza Horizon" }
```

Jedes Feld außer `cmd` ist optional. AW Next versucht die exe, einen Spielordner oder ein ROM in den Startoptionen, die Steam-AppID, einen Launcher im Spielordner, den exe-Namen und dann den genauen Titel, und antwortet „nicht gefunden“, wenn ein Schritt zu mehreren Spielen passt. Die Antwort:

```json
{ "cmd": "bridge-game", "id": "r1", "bridge": 1, "found": true,
  "game": { "id": "x360-4D5309C9", "name": "Forza Horizon", "total": 50, "unlocked": 12,
    "achievements": [{ "id": "1", "name": "...", "description": "...", "icon": "https://...", "iconLocked": "https://...",
      "hidden": false, "rarity": 12.5, "unlocked": true, "unlockedAt": 1790000000 }] } }
```

- `unlockedAt` ist in Unix-Sekunden. `rarity` und `progress` (`{ "current": 6, "max": 50 }`) gibt es nur, wenn sie bekannt sind. Ein auf diesem PC gespeichertes Symbol kommt als Adresse `http://127.0.0.1:8082/bridge/icon/...`.
- Trägt eine Freischaltung im Feed die `id` des Spiels in `appID`, fragen Sie erneut, um zu aktualisieren.
- Nur Steams eigene Seiten (`https://steamloopback.host`) und native Programme dürfen sich verbinden; Websites werden abgewiesen. Ein gesetztes Websocket-Passwort ist Pflicht.
- Verbinde dich nicht als `?client=decky`: Dieser Name bleibt Decky-Plugins bis 0.1.0 vorbehalten und sagt AW Next, dass Steam die Benachrichtigungen zeigt.

## Das Decky-Plugin {#the-decky-plugin}

Unter Linux zeigt das Decky-Plugin die Benachrichtigungen von AW Next im Spielmodus als Steam-Benachrichtigungen und fügt ein Schnellzugriffsmenü mit deinen Erfolgen hinzu, in der Sprache von AW Next. Es spricht mit AW Next über eine lokale Brücke, nie über das Netzwerk.

- AW Next schreibt `aw-next-decky/bridge.json` neben einen Socket in deinem Laufzeitordner (`$XDG_RUNTIME_DIR`). Beide sind nur für deinen Benutzer lesbar, und die Datei enthält ein Token, das für jeden Start von AW Next neu erzeugt wird.
- Das Plugin meldet jede Benachrichtigung zurück: an Steam übergeben, angezeigt, angeklickt oder fehlgeschlagen.
- Wurde Steam die Benachrichtigung nicht innerhalb von 2,5 Sekunden übergeben, oder meldet das Plugin einen Fehler, zeigt AW Next stattdessen sein eigenes Popup. Eine Benachrichtigung erscheint nie zweimal.
- Plugins bis 0.1.0, die die lokale Übertragung lesen, funktionieren vorerst weiter. Aktualisiere das Plugin.

Die [README](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/decky/README.md) des Plugins erklärt, wie man es baut und installiert.

## Screenshot-Erinnerungen {#screenshot-souvenirs}

**Screenshot beim Freischalten** (**Einstellungen > Aufnahmen**) speichert kurz nach dem Erscheinen eines Erfolgs ein Bild des Bildschirms, Popup inklusive.

- Die Datei heißt `<folder>\<game>\<achievement> - <date>.png`.
- Der Ordner ist `Pictures\Achievement Watcher Next`, sofern Sie keinen anderen wählen; **Ordner öffnen** öffnet ihn.
- Bei mehreren Monitoren wird der des Spiels aufgenommen.
- Das Bild wird aufgenommen, sobald der Text des Popups gezeichnet ist und sich nicht mehr bewegt. Ein Popup, das innerhalb von 15 Sekunden nichts zeichnet, bekommt keinen Screenshot; sein Clip wird trotzdem gespeichert.

**HDR-Screenshots** (Modus Erweitert, Windows) steht auf **Automatisch**: Ist Windows-HDR auf dem Bildschirm des Spiels aktiv, werden die Farben umgerechnet, damit das Bild nicht ausgewaschen wirkt. Scheitert das, wird ein normaler Screenshot gemacht, es geht also nichts verloren.

**Für welche Erfolge** gibt es bei den Screenshots und bei den Videoclips in **Einstellungen >
Aufnahmen**: Dort wählst du die Seltenheiten, die aufgenommen werden, zum Beispiel Screenshots für
Bronze und Clips für Silber und Gold. Es zählt die Seltenheit, die deine Popups zeigen, und ohne
Auswahl wird jeder Erfolg aufgenommen.

**Größenwarnung**, weiter unten, ist zunächst aus. Wähle eine Größe, und AW Next meldet sich einmal,
wenn Screenshots und Clips zusammen darüber liegen. Die Seite zeigt auch, wie viel sie gerade
belegen. Gelöscht wird nie etwas für dich.

## Videoclips {#video-clips}

**Videoclip beim Freischalten** (**Einstellungen > Aufnahmen**) funktioniert wie das Trophäenvideo einer Konsole. Er ist aus, bis Sie ihn einschalten.

1. Während ein verfolgtes Spiel läuft, bleiben die letzten Sekunden im Speicher.
2. Erscheint ein Erfolg, wird der Abschnitt darum als `<folder>\<game>\<achievement> - <date>.mp4` gespeichert, in `Videos\Achievement Watcher Next`, sofern Sie keinen anderen Ordner wählen.
3. Kurz nacheinander freigeschaltete Erfolge teilen sich einen Clip, außer **Kurz nacheinander freigeschaltet** steht auf **Einer pro Erfolg**.

<div align="center">
<picture><source srcset="../assets/shot/video-clip-panel-800.webp 800w, ../assets/shot/video-clip-panel-1280.webp 1280w, ../assets/shot/video-clip-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/video-clip-panel.png" width="720" height="528" alt="Einstellungen, Aufnahmen: der Abschnitt Videoclip mit seinem Schalter" loading="lazy" decoding="async"></picture><br>
<sub>Der Abschnitt Videoclip liegt im Tab Aufnahmen und ist aus, bis Sie ihn einschalten</sub>
</div>

### Clip-Einstellungen {#clip-settings}

Die meisten Zeilen erscheinen nur im Modus Erweitert. Die darunter angegebene Größe ist das Maximum eines Clips.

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
| Aufnahme (Windows) | AW Next, NVIDIA Instant Replay oder AMD Instant Replay | AW Next |
| Replay des Treibers löschen | Aktiviert oder Deaktiviert | Deaktiviert |
| Nahe Speicherungen verbinden | Aktiviert oder Deaktiviert | Deaktiviert |

### Gut zu wissen {#good-to-know}

- **Kosten.** Nichts läuft, solange kein Spiel läuft. Die Aufnahme nutzt den Video-Encoder der Grafikkarte, deutlich unter 1 % des Prozessors und etwa 70 bis 110 MB Speicher. Vor einer Freischaltung wird nichts geschrieben.
- **Format.** H.264 spielt überall, auch auf Discord und Handys. HEVC und AV1 ergeben kleinere Dateien; AV1 braucht eine GeForce RTX 40, Radeon RX 7000, Intel Arc oder neuer. Ohne das gewählte Format wird in H.264 aufgenommen. Eine Karte ohne H.264-Encoder nimmt mit dem Prozessor auf, mit höchstens 1080p und 30 FPS.
- **Spielfenster** filmt nur das Spiel, ohne andere Fenster oder Popups von AW Next. Unter Windows 10 wird der Bildschirm auf das Spielfenster zugeschnitten, ein Fenster über dem Spiel ist also zu sehen. **Ganzer Bildschirm** filmt den Monitor des Spiels, Popups inklusive. Ein sehr altes Spiel im exklusiven Vollbild kann schwarze Bilder liefern.
- **Nur Spiel** lässt Sprachchat und Musik weg. Geht das nicht, wird der ganze PC aufgenommen.
- Mit Windows-HDR bekommen Clips dieselbe Farbkorrektur wie Screenshots.
- Antwortet der Recorder nicht mehr, startet AW Next ihn neu und gibt für dieses Spiel nach fünf Versuchen auf.
- Mit **NVIDIA oder AMD Instant Replay** nimmt stattdessen der Grafiktreiber auf. Nach jeder Freischaltung speichert er sein Replay, und die Freischaltung wird ohne Neukodierung aus dieser Datei geschnitten; bei AMD drückt AW Next dein Tastenkürzel zum Speichern von Instant Replay. Schalte vorher Instant Replay und die Desktop-Aufnahme in der NVIDIA App oder in AMD Software ein. **Replay des Treibers löschen** entfernt dann nur die für diesen Clip gespeicherte Datei, und nur, wenn sie inzwischen nicht verändert wurde. **Nahe Speicherungen verbinden** behält jedes Replay bis zu 145 Sekunden (höchstens 32 Dateien oder 16 GB), damit eine Freischaltung kurz nach einer früheren über beide Speicherungen geschnitten werden kann.

## Eine Erinnerung wieder ansehen {#seeing-a-souvenir-again}

- Klicken Sie mit rechts auf einen freigeschalteten Erfolg und wählen Sie **Screenshot anzeigen** oder **Videoclip anzeigen**, um ihn in einem Betrachter zu öffnen, mit **Im Ordner anzeigen**, um die Datei zu finden.
- Im Overlay öffnen die kleinen Schaltflächen unter **Freigeschaltet** denselben Betrachter. Am Controller blättern links und rechts, A spielt einen Clip ab und B schließt.
- Ein umbenanntes Spiel oder eine andere App-Sprache lässt die Zuordnung nicht verloren gehen.

## Wenn ein Test oder eine Freischaltung nicht erscheint {#if-a-test-or-unlock-does-not-appear}

1. Prüfen Sie, ob Benachrichtigungen an sind, und lesen Sie die Zeile Benachrichtigungen im Panel **[Game Health](game-health.md)** des Spiels.
2. Prüfen Sie, ob die Hintergrundverfolgung läuft.
3. Für das Popup ein gültiges Preset wählen und außerhalb eines Spiels im exklusiven Vollbild erneut testen, oder **Automatisch** nutzen.
4. Versteckt ein Vollbildspiel oder Nicht stören die Windows-Benachrichtigungen, schalten Sie **Prioritätsbenachrichtigungen** ein und bestätigen Sie die Windows-Anfrage.
5. Prüfen Sie AW Next in den Windows-Einstellungen für Benachrichtigungen.
6. Öffnen Sie **Einstellungen > Erweitert > Diagnose** und sehen Sie sich die Protokolle an.

Hilft das nicht, siehe [Fehlerbehebung](troubleshooting.md#notifications-do-not-appear).

<div align="center">

[← Dokumentation](README.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
