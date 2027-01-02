---
title: "Benachrichtigungs-Presets"
description: "Das Aussehen des Freischaltungs-Popups: die zehn mitgelieferten Presets, der Tab Benachrichtigungs-Presets und das Teilen deiner eigenen .awpreset-Datei."
---

# Benachrichtigungs-Presets

Ein **Preset** ist das Aussehen des Popups über dem Spiel: Layout, Farben, Bewegung und wie es eine
seltene Freischaltung oder 100 % Abschluss zeigt. Wählen Sie eines unter **Einstellungen >
Benachrichtigung > Vorlage** (die Raster-Schaltfläche daneben zeigt alle als Bilder), gestalten Sie
Ihr eigenes unter **Einstellungen > Benachrichtigungs-Presets**, oder importieren Sie eines, das
jemand geteilt hat.

> [!NOTE]
> Presets gestalten nur das Popup. Steht **Benachrichtigungstyp** auf *Windows-Benachrichtigung*,
> werden sie nicht genutzt und der Tab Benachrichtigungs-Presets ist ausgeblendet.

## Die mitgelieferten Presets {#the-bundled-presets}

| Preset | Wie es aussieht |
| --- | --- |
| **AW Next** | Die Vorgabe: die Farben der App, ein Akzentbalken links, ein rundes Symbol und der Spielname über dem Erfolg. |
| **Steam Modern** | Eine dunkelblaue Karte mit dem Steam-Logo hinter dem Text, die von unten hochgleitet. |
| **Steam Original** | Eine Kopie des Popups, das der Steam-Client heute zeichnet. |
| **Epic Games** | Flach und neutral, mit einer einzelnen Linie am linken Rand. |
| **PlayStation** | Das lange grau-schwarze Panel der Konsole, mit dem pulsierenden PlayStation-Logo rechts. |
| **Xbox** | Eine dunkle Pille mit einem grünen Ring, der um das Symbol läuft. |
| **Cover** | Das Bild des Spiels als Hintergrund, mit der größten Schrift der Reihe. |
| **Glass** | Durchscheinend und ruhig, ohne Farbe bis zu einer seltenen oder 100-%-Freischaltung. |
| **Arcade** | Grün auf Schwarz wie ein altes Terminal. Eine seltene Freischaltung wird bernsteinfarben. |
| **Slim** | Halb so hoch wie die anderen, auf reinem Schwarz, für OLED-Bildschirme gemacht. |

Alle Presets sind gleich breit, ein Wechsel verschiebt das Popup also nie seitlich.

### Die vier Zustände jedes Presets {#the-four-states-every-preset-draws}

| Zustand | Wie es aussieht |
| --- | --- |
| **Normal** | Die eigene Farbe des Presets. |
| **Selten** | Gold bei 5 % oder weniger, Silber bis 10 %, Bronze bis 15 % (Grenzen unter **Einstellungen > Allgemein > Seltenheitsschwellen**), mit der Freischaltrate auf der Karte. |
| **100 % Abschluss** | Ein helleres Aussehen mit doppeltem Rand. |
| **Fortschritt** | Ein Fortschrittsbalken mit der Beschriftung `aktuell/max - %`. |

Jede Konsole kann ihr eigenes Preset und ihren eigenen Ton unter **Einstellungen > Benachrichtigung >
Emulatoren und Recomp** haben. Ein Preset spielt den im Tab Benachrichtigung gewählten Ton, außer es
bringt einen eigenen mit (siehe [Ein Preset teilen](#share-a-preset)). **Deckkraft** im Tab
Benachrichtigung bestimmt, wie durchsichtig das Popup ist.

> [!NOTE]
> Ältere Preset-Namen funktionieren weiter: `Shirow`, `Default`, `Midnight` und `xqjan` werden zu
> **AW Next**, `Steam` zu **Steam Modern**, `PS4` und `PS5 enhanced` zu **PlayStation**, `Xbox 360`
> und `Xbox One` zu **Xbox**, `Game Cover` und `Sunset` zu **Cover**, `Clean`, `Modern` und
> `Smooth Pop` zu **Glass**, `Neon Future` und `LAZ0RBOX` zu **Arcade**, und die Community-Presets
> `ArmsofGod`, `Epic Preset` und `mudoss` zu **Pantheon**, **Onyx** und **Outline**. `Hexagon`,
> `Indiana` und `TigerDX Award` fallen auf **AW Next** zurück. Ein eigenes Preset mit einem dieser
> Namen hat Vorrang.

## Ein eigenes gestalten {#design-your-own}

Der Designer ist der Tab **Einstellungen > Benachrichtigungs-Presets**. Alles wird mit normalen
Bedienelementen eingestellt: kein Code und keine Datei zu bearbeiten.

1. Wählen Sie einen Ausgangspunkt oder drücken Sie **Überrasch mich**.
2. Ändern Sie die Bedienelemente, während Sie die Live-Vorschau beobachten.
3. Drücken Sie **Vorlage erstellen**. Vorher wird nichts gespeichert.

<div align="center">
<picture><source srcset="../assets/shot/notification-preset-panel-800.webp 800w, ../assets/shot/notification-preset-panel-1280.webp 1280w, ../assets/shot/notification-preset-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notification-preset-panel.png" width="720" height="529" alt="Benachrichtigungs-Presets"></picture><br>
<sub>Von einem fertigen Entwurf ausgehen und ihn unter einer Live-Vorschau des echten Popups formen, die beim Scrollen sichtbar bleibt</sub>
</div>

### Ausgangspunkte {#starting-points}

Die erste Reihe enthält vierzehn fertige Entwürfe (*Classic*, *Aurora*, *Neon*, *Cover*, *Minimal*,
*Console*, *Terminal*, *Slate*, *Paper*, *Ember*, *Frost*, *Poster*, *Pixel* und *Ribbon*). Einen zu
wählen stellt alle Regler auf einmal; behalten oder anpassen. **Überrasch mich** baut einen zufälligen
Entwurf. **Duplizieren** behält den aktuellen Entwurf unter neuem Namen, sodass **Vorlage erstellen**
ein Preset hinzufügt, statt das Ausgangspreset zu ersetzen.

### Die Vorschau {#the-preview}

Die Vorschau ist das echte Popup und bleibt oben, während die Regler scrollen.

| Element | Was es zeigt |
| --- | --- |
| **Karte** | Das Popup in seiner eigenen Größe. |
| **Vergleich** | Alle Zustände nebeneinander, die beiden Spielzeit-Popups eingeschlossen. |
| **Bildschirm** | Das Popup auf einem Schein-Bildschirm (720p bis 4K), in echter Größe und an seiner Position. **Position** und **Größe** lassen sich dort ändern. |
| **Normal / Selten / 100 % / Fortschritt** | Welcher Zustand gezeigt wird. **Spielzeit Start** und **Spielzeit Ende** zeigen die Spielzeit-Popups, mit deinen eigenen Worten, falls du welche geschrieben hast (Einstellungen > Benachrichtigung > Spielzeit). |
| **Abspielen** | Spielt Eingang, Halten und Ausgang des Popups einmal ab. |
| **Hintergrund** | Worauf das Popup liegt: nichts, eine dunkle Szene, eine helle oder ein Bild aus Ihrer Bibliothek. |

Das Feld über den Gruppen filtert die Regler beim Tippen. **Strg+Z** und **Strg+Y** machen rückgängig
und wiederholen.

### Die Regler {#the-controls}

Im Modus **Einfach** ist der Teil **Erweitert** jeder Gruppe ausgeblendet.

| Gruppe | Was sie abdeckt |
| --- | --- |
| **Layout & Größe** | Wo das Symbol sitzt, Textausrichtung, Breite, Abstände und ob der Spielname gezeigt wird. |
| **Text** | Schrift (eine von fünf oder Ihre eigene TTF-, OTF-, WOFF- oder WOFF2-Datei bis 4 MB), Größen, Zeilenzahl und Farben. Unter Erweitert: Stärke, Großbuchstaben, Abstand, Schatten und Kontur. |
| **Farben & Hintergrund** | Eine Farbe, ein Verlauf, das Spielbild (Shop-Banner oder breites Bild ohne Titel) oder ein eigenes Bild, abgedunkelt oder unscharf hinter dem Text, dazu Textfarbe, Akzent und Deckkraft. Unter Erweitert eine Textur und ein langsamer Zoom auf das Bild, solange das Popup zu sehen ist. |
| **Symbol** | Größe und Form (abgerundetes Quadrat, Kreis, Squircle, Sechseck oder Raute), unter Erweitert Rahmen und Leuchten. Ein **Logo** (PNG, JPEG, GIF, WebP oder BMP, bis 5 MB) kann hinter dem Text sitzen. |
| **Rahmen & Ecken** | Eckenrundung, Akzentbalken oder Kontur und deren Stärke. |
| **Schatten & Leuchten** | Schattentiefe, Leuchten und ob es während der Anzeige pulsiert. |
| **Animation & Dauer** | Woher das Popup kommt und wohin es geht und wie lange es bleibt. Unter Erweitert: Weg, Tempo und Kurven. |
| **Selten & Abschluss** | Farben für selten und 100 %, eine Tönung der ganzen Karte, der Fortschrittsbalken und ein Abzeichen mit der Freischaltrate. Unter Erweitert: die Stufen Silber und Bronze und ein Schloss für versteckte Erfolge. |
| **Ton** | Ein Ton nur für dieses Preset. Auf **App-Einstellung** lassen, um den des Tabs Benachrichtigung zu nutzen. |

| Schaltfläche | Was sie tut |
| --- | --- |
| **Vorschau** | Zeigt den Entwurf als echtes Popup auf dem Bildschirm, ohne ihn zu speichern. |
| **Vorlage erstellen** | Speichert und wählt ihn. Passt der Name zu einem Ihrer Presets, heißt sie **Vorlage aktualisieren** und ersetzt es. |
| **Vorlage bearbeiten** | Lädt eines Ihrer Presets zurück in die Regler. |
| **Zurücksetzen** | Stellt die Regler auf den Standardentwurf zurück. Auf der Festplatte ändert sich nichts. |
| **Umbenennen** / **Löschen** | Erscheinen, sobald eines Ihrer Presets geladen ist. Einstellungen, die es nutzten, folgen dem neuen Namen. |
| **Exportieren** / **Importieren** | Bringen ein Preset auf einen anderen PC: siehe [Ein Preset teilen](#share-a-preset). |

Nur mit dem Designer erstellte Presets lassen sich bearbeiten oder löschen; mitgelieferte ändern sich
nie. Ihre Presets liegen in `%APPDATA%\Achievement Watcher Next\presets\Users Presets` und überstehen
Updates.

### Der Layout-Editor {#the-layout-editor}

**Editor** unter der Vorschau öffnet den Entwurf im Vollbild: die Karte in der Mitte, ihre Ebenen
links, die Einstellungen des gewählten Elements rechts.

<div align="center">
<picture><source srcset="../assets/shot/preset-editor-800.webp 800w, ../assets/shot/preset-editor-1280.webp 1280w, ../assets/shot/preset-editor-1920.webp 1920w, ../assets/shot/preset-editor.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/preset-editor.png" width="800" height="493" alt="Der Layout-Editor: oben die Werkzeuge zum Hinzufügen von Elementen, links die Ebenen, in der Mitte die Karte mit der Wahl von Zustand und Hintergrund darunter, rechts die Einstellungen" loading="lazy" decoding="async"></picture><br>
<sub>Der Layout-Editor: Ebenen links, Karte in der Mitte, Einstellungen rechts</sub>
</div>

- Ziehen zum Verschieben, an einer Ecke ziehen zum Skalieren, den runden Griff zum Drehen.
- **?** listet alle Kürzel und zeigt die kurze Tour erneut.

| | Was es tut |
| --- | --- |
| **Hinzufügen** | Ein Text, ein Bild, ein Rechteck, eine Ellipse, eine Linie oder ein Symbol (Pokal, Medaille, Krone, Stern und mehr). Ein GIF oder animiertes WebP (bis 5 MB) läuft auf der Karte. |
| **Spielbild** | Das Logo, das Cover, das Banner oder das Symbol des Spiels, dessen Erfolg freigeschaltet wurde. Jedes Spiel zeigt sein eigenes; ohne Logo bleibt der Platz leer. |
| **Laufendes Licht** | Ein Licht, das am Rand der Karte oder eines beliebigen Rechtecks oder einer Ellipse entlangläuft, so schnell du willst. Es nimmt die Farbe der Stufe oder deine eigene an und bleibt am Kartenrand, wenn eine lange Beschreibung die Karte höher macht. |
| **Popup-Wörter** | Ein Text kann `{game}`, `{title}`, `{detail}`, `{rarity}`, `{tier}`, `{unlocked}`, `{total}`, `{dlc}`, `{level}`, `{rank}` und `{xp}` enthalten, ersetzt durch Spielname, Erfolg, Beschreibung, Freischaltrate, Stufe, wie viele Erfolge du hast und wie viele das Spiel hat, den DLC, zu dem er gehört, dein Profillevel, dein Profilrang oder die Punkte, die er bringt. Die letzten drei bleiben leer, bis **Profillevel** in den Einstellungen aktiviert ist. |
| **Füllung und Effekte** | Farbe, Verlauf oder die Farbe der Popup-Stufe (Bronze, Silber oder Gold). Schatten, Leuchten, runde Ecken, gestrichelte Linien, Spiegeln. Eine auf **durchsichtig** gestellte Form schneidet ein Loch in die Karte. |
| **Ein Zustand nach dem anderen** | **Bearbeiten: Alle** ändert ein Element für jeden Zustand; **Bearbeiten: nur Gold** (oder der gezeigte Zustand) nur für diesen. Die Wahl gilt von Element zu Element und folgt dem gezeigten Zustand, bis du Alle wählst. **Sichtbar** funktioniert genauso, so kann eine Krone nur bei Gold erscheinen. |
| **Bewegung** | Wie jedes Element erscheint (Einblenden, Aufsteigen, Zoom, Tippen und mehr), nach welcher Verzögerung und ob es sich weiter bewegt (Pulsieren, Schweben, Drehen, Glanz). Die **Zeitleiste** unten zeigt und regelt, wann jedes erscheint. |
| **Ebenen** | Das Auge blendet ein Element aus, das Schloss hält es fest, die Pfeile ändern die Reihenfolge. **Umschalt** oder **Strg** + Klick wählt mehrere; **Strg+C** und **Strg+V** kopieren sie, auch in ein anderes Preset. |

## Ein mitgeliefertes Preset anpassen {#customize-a-bundled-preset}

**Vorlage anpassen** (Modus Erweitert) oben im Designer ändert ein paar Dinge an einem mitgelieferten
Preset: **Hintergrund**, **Textfarbe**, **Akzent**, **Rahmen**, **Leuchten**, **Schrift** und
**Logo**. Haken Sie an, was Sie ändern wollen. Nur Ihre Änderungen werden gespeichert, über dem
mitgelieferten Preset, sodass Ihre Version mitwächst, wenn ein Update das Preset verbessert.

<div align="center">
<picture><source srcset="../assets/shot/preset-customize-panel-800.webp 800w, ../assets/shot/preset-customize-panel-1280.webp 1280w, ../assets/shot/preset-customize-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/preset-customize-panel.png" width="720" height="529" alt="Anpassen des AW-Next-Presets mit eigener Schriftdatei und Logo, live in der Vorschau" loading="lazy" decoding="async"></picture><br>
<sub>AW Next mit eigener Schriftdatei und einem Logo oben rechts: nur angehakte Abschnitte ändern sich</sub>
</div>

- Es funktioniert mit den mitgelieferten Presets, die die Standardkarte zeichnen. Community-Presets
  (Batman, Onyx, Outline und andere) haben eigene Layouts und werden nicht angeboten.
- Ein angepasstes Preset lässt sich nicht exportieren. Um einen Entwurf zu teilen, bauen Sie ihn im
  Designer.
- Die OBS-Browserquelle zeigt das mitgelieferte Preset ohne Ihre Änderungen.
- Ein großes Leuchten oder ein breiter Rahmen kann am Popup-Rand abgeschnitten werden.

## Ein Design aus Steam Achievement Notifier importieren {#import-a-theme-from-steam-achievement-notifier}

Designs aus **Steam Achievement Notifier** (SAN) kommen vollständig herüber und sehen aus und bewegen
sich wie in SAN. Zwei Schaltflächen im Tab **Benachrichtigungs-Presets** importieren sie:

- **SAN-Theme importieren** liest eine `.san`-Datei oder die `usertheme.json` eines Designs, das SAN
  bereits entpackt hat.
- **Von SAN auf diesem PC importieren** importiert jedes in SAN auf diesem PC gespeicherte Design. Die
  vier genutzten Designs (normal, halb selten, selten und 100 %) werden ein Preset,
  `SAN - <theme name>` (Name des Designs), jedes andere Design ein eigenes Preset. Ein erneuter Lauf
  aktualisiert sie, statt Kopien anzulegen.

Das Preset enthält Bilder, Schrift und Töne des Designs, SAN wird danach also nicht mehr gebraucht,
und es lässt sich als `.awpreset` exportieren. **Vorlage bearbeiten** zeigt die eigenen Einstellungen
des Designs für die Stufe in der Vorschau (Karte, Hintergrund, Text, Leuchten, Kontur und Symbol),
mit **Gezeichnet von**, um diese Stufe mit einem anderen importierten SAN-Design zu zeichnen, und
**Pokalbild**, um der Stufe zu folgen oder immer eine Farbe zu zeigen. **Zurück zum importierten
Theme** macht Ihre Änderungen rückgängig.

Welche SAN-Karte eine Benachrichtigung nutzt, folgt Ihren Seltenheitseinstellungen in AW Next. Ein in
AW Next gewählter Ton für selten oder 100 % hat Vorrang vor dem des Designs, und Position und Größe
kommen aus dem Tab **Benachrichtigung**. Nach einem Import listet ein Bericht auf, was nicht
mitkommen konnte.

### Was vor der Installation geprüft wird {#what-is-checked-before-anything-is-installed}

Eine Designdatei kommt vom PC eines anderen und durchläuft daher dieselben Prüfungen wie ein
`.awpreset`: Nichts darin wird ausgeführt, nur Bilder, Schriften und Töne werden entnommen, innerhalb
von Größengrenzen, und ein gescheiterter Import lässt Ihre Presets unberührt.

## Ein Preset teilen {#share-a-preset}

**Exportieren** und **Importieren** im Tab **Benachrichtigungs-Presets** bewegen ein Preset als eine
`.awpreset`-Datei, mit seinen Bildern, Schriften und seinem Ton.

Die [Preset-Galerie](../gallery/) sammelt diese Dateien: **Preset-Galerie** öffnet sie, und **In der
Galerie veröffentlichen…** schickt Ihre aus der App ein. Was eine Einsendung sein muss, steht in
[Die Community-Galerien](community-galleries.md).

**Exportieren** speichert, was die Karte zeigt, unter dem Namen im Feld **Name**, auch wenn Sie es
noch nicht erstellt haben. Nichts von Ihrem PC kommt mit: kein Pfad, kein Kontoname, keine Ihrer
Einstellungen.

**Importieren** prüft die Datei und installiert sie. Ist der Name vergeben, wählen Sie **Beide
behalten** (der Import heißt dann `Name (2)`) oder **Ersetzen**. Das importierte Preset wird gewählt
und erscheint unter **Vorlage bearbeiten**, wo Sie es erneut exportieren oder löschen können.

### Was vor der Installation geprüft wird {#what-is-checked-before-anything-is-installed-1}

Die ganze Datei wird abgelehnt, nie halb installiert, wenn:

- sie kein Preset-Paket ist oder ihre Beschreibungsdatei fehlt oder defekt ist;
- sie ein neueres AW Next braucht;
- sie ein Programm, ein Skript oder irgendetwas außerhalb von `preset/` und `sounds/` enthält;
- ein Pfad darin aus dem eigenen Ordner herauszeigt.

Nichts in einem Paket wird bei der Prüfung ausgeführt. Das Preset wird später im selben abgeschirmten
Fenster gezeigt wie ein mitgeliefertes.

### Was ein Paket enthält {#what-a-package-contains}

```text
manifest.json     name, description, author, version, tags, format version,
                  minimum AW Next version, and the designer settings
preset/           index.html, style.css, images and fonts (relative paths only)
sounds/           optional audio, added to your sound list on import
```

Ein Import ändert nie den gewählten Ton und überschreibt nie einen Ihrer Töne: Eine andere Datei
gleichen Namens kommt als `name (2)` an. Das Feld `author` wird nur gefüllt, wenn Sie Ihren Namen
selbst ins Preset geschrieben haben.

<div align="center">

[← Dokumentation](README.md) · [Benachrichtigungen](notifications.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
