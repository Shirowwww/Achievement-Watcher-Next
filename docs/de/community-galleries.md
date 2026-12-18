---
title: "Die Community-Galerien"
description: "Ein Benachrichtigungs-Preset oder ein Design von jemand anderem übernehmen oder dein eigenes an die Community-Galerie schicken."
---

# Die Community-Galerien

Zwei Galerien, dieselben Regeln.

| | | |
|---|---|---|
| [Preset-Galerie](../gallery/) | `.awpreset` | Das Benachrichtigungs-Popup: Layout, Schrift, Farben, Bewegung und Ton |
| [Design-Galerie](../gallery/themes/) | `.awtheme` | Der Rest der App: Fenster, Titelleiste, Bibliothek, Erfolgslisten, Einstellungen und Overlay |

Um eines zu nutzen, laden Sie die Datei herunter und verwenden **Einstellungen >
Benachrichtigungs-Presets > Importieren** oder **Einstellungen > Darstellung > Importieren**.
**Preset-Galerie** im ersten und **Design-Galerie** im zweiten öffnen diese Seiten aus der App. Diese
Seite erklärt, wie Sie Ihr eigenes einschicken.

## Eines einschicken {#sending-one}

Aus der App schickt **In der Galerie veröffentlichen…** neben Exportieren die Datei ein, die Exportieren
speichern würde, sobald die App sie mit dem Leser der Galerie geprüft hat: Name, Beschreibung und
Namensnennung ausfüllen, dann **Veröffentlichen** drücken. Ein eingebautes Design muss zuerst unter
einem eigenen Namen gespeichert werden. Von der Website aus verlässt nichts Ihren Browser, bevor Sie
**Veröffentlichen** drücken:

1. **Exportieren**: **Einstellungen > Benachrichtigungs-Presets > Exportieren** für ein Preset,
   **Einstellungen > Darstellung > Exportieren** für ein Design. Die Datei trägt schon Namen,
   Beschreibung, Version und Tags.
2. **Datei wählen** im Einsende-Panel der Galerieseite, oder sie dort ablegen.
3. **Prüfen, was die Karte sagen wird**: ein **Name**, eine einzeilige **Beschreibung**, **Tags** und
   eine **Namensnennung**, aus der Datei ausgefüllt. Nur der Name ist Pflicht. Tippen Sie einen Tag
   und drücken Sie Enter, um ihn hinzuzufügen; ein Klick entfernt ihn.
4. **Veröffentlichen drücken.** Das dauert ein paar Sekunden, während das Bild entsteht. Nichts
   erscheint in einer Galerie, bevor ein Maintainer es freigibt.

Ein Maintainer sieht Ihre vier Felder neben dem Bild, bevor etwas veröffentlicht wird.

| | Preset | Design |
|---|---|---|
| Datei | höchstens 4 MB | höchstens 8 MB |
| Takt | Fünf Einsendungen pro Stunde, Presets und Designs zusammen | |

## Das Bild schicken nicht Sie {#the-picture-is-not-yours-to-send}

Sie können keinen Screenshot anhängen. Die Galerie erstellt das Bild aus Ihrer Datei.

Für ein **Preset** zeichnet sie das Popup in jedem Zustand: eine normale Freischaltung, Bronze,
Silber und Gold, 100 % und einen Fortschrittsschritt. Die Karte zeigt einen nach dem anderen, mit
Pfeilen zum Durchblättern; prüfen Sie also beim Gestalten alle sechs.

Für ein **Design** zeichnet sie denselben Ausschnitt des AW-Next-Fensters, den die Einstellungen vor
einem Import zeigen. Der Ausschnitt nutzt erfundenen Text, eine Karte kann also nie Ihre Bibliothek,
Ihr Konto oder Ihre Dateien zeigen.

## Was in einer Datei steckt {#what-travels-in-a-file}

Ein **`.awpreset`** enthält das Preset selbst, seine Bilder, Schriften und Töne und seine
Designer-Einstellungen. Ein **`.awtheme`** enthält Farben, Verläufe, Effekteinstellungen und ein
gewähltes Hintergrundbild, sonst nichts. Keine von beiden verrät etwas über Ihren PC. Das vollständige
Design-Format steht in [das `.awtheme`-Format](../awtheme-format.md).

Ein **Stylesheet-Design lässt sich nicht exportieren.** Eine `.css`-Datei in
`%APPDATA%\Achievement Watcher Next\themes` ist kein `.awtheme`; teilen Sie die `.css` selbst.

## Hintergründe und andere Inhalte {#backgrounds-and-other-assets}

Alles in einer Datei geht an jeden, der sie herunterlädt, also muss es Ihnen gehören:

- Ihre eigene Grafik, oder etwas, dessen Lizenz das erlaubt. Ein gefundenes Hintergrundbild oder eine
  gekaufte Schrift erlaubt es meist nicht.
- Kein Logo, Wasserzeichen oder eingebrannter Text in einem Bild.
- Nichts, was als Desktop-Hintergrund im Büro unangenehm wäre.

Ein Design nur aus Farben lässt sich am leichtesten annehmen.

## Namensnennung und Lizenz {#credit-and-licence}

Der Name auf einer Karte ist, was im Feld **Namensnennung** steht. Es beginnt mit dem in der Datei
gespeicherten Autor; ändern Sie ihn, oder leeren Sie das Feld für keinen Namen. Ein Maintainer kann
einen Link zu Ihrem Profil ergänzen.

**Alles in beiden Galerien wird unter
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) veröffentlicht.** Mit dem Einschicken
stimmen Sie dem zu und bestätigen, dass es Ihre eigene Arbeit ist.

## Was geprüft wird {#what-is-checked}

Jede Datei durchläuft dieselben Prüfungen wie ein Import in der App (Format, Version, Pfade,
Dateitypen und Größen), also kann nichts gelistet werden, was die App ablehnen würde. Dazu verlangt
die Galerie:

| | |
|---|---|
| Dateiname | Aus dem angegebenen Namen gebildet: Kleinbuchstaben, Ziffern und Bindestriche, 2 bis 48 Zeichen |
| Datei | 4 MB für ein Preset, 8 MB für ein Design |
| Bild | Von der Galerie erstellt, höchstens 500 KB pro Zustand |
| Name | Eindeutig in seiner Galerie |

Nichts in einer Datei wird bei der Prüfung ausgeführt, und die Website zeigt immer nur das Bild.

## Was abgelehnt wird {#what-gets-refused}

- Die Arbeit anderer, außer sie haben zugestimmt und Sie nennen sie.
- Bilder oder Schriften, die Sie nicht weitergeben dürfen.
- Ein Popup, das sich als etwas anderes ausgibt: ein Systemfenster, eine Werbung, eine Adresse zum
  Aufrufen.
- Werbung, ein Logo oder ein Aufruf in einem Hintergrundbild.
- Farben, die Text unlesbar machen.
- Ein Beinahe-Duplikat von etwas, das schon gelistet ist.

Eine abgelehnte Datei, die erneut geschickt wird, wird erkannt und nicht zweimal eingereiht.

## Ihres aktualisieren oder entfernen {#updating-or-removing-yours}

Schicken Sie die neuere Datei auf demselben Weg, mit höherer Version, und schreiben Sie in die
Beschreibung, dass sie eine frühere Karte ersetzt. Um einen Eintrag entfernen zu lassen,
[eröffnen Sie ein Issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues/new/choose) und
nennen Sie die Karte.

## Wenn das Panel fehlt {#when-the-panel-is-not-there}

Der Galerie-Server antwortet nicht. Alles Gelistete lässt sich weiter herunterladen; nur das
Einschicken muss warten, versuchen Sie es später. Es gibt nichts zu installieren.

## Schritte für Erfolge {#achievement-steps}

Die [Schritte-Galerie](../gallery/steps/) sammelt Schritte, die andere Spieler unter die Erfolge eines
Spiels geschrieben haben. Öffnen Sie in AW Next das Spiel, dann **Schritte > Geteilte Schritte
durchsuchen**, um die Listen für dieses Spiel zu sehen und eine zu importieren; **Schritte > Diese
Schritte teilen** sendet Ihre direkt aus der App, mit Name, Beschreibung und Namensnennung.
Öffnen Sie auf der Seite ein Spiel, um die Schritte jedes Autors unter seinen Erfolgen zu lesen;
**In AW Next importieren** öffnet die App, die diese Liste selbst aus der Galerie lädt und vor dem
Hinzufügen nachfragt.

Eine Schrittliste ist reiner Text: Es wird kein Bild erstellt und nichts darin läuft. Sie geht durch
denselben Leser wie **Schritte importieren**, höchstens 512 KB, zählt zu denselben fünf Einsendungen
pro Stunde und wartet wie alles andere auf einen Maintainer.

## Designs aus Steam Achievement Notifier {#themes-from-steam-achievement-notifier}

SAN-Designs werden hier nicht gelistet. Leute tauschen `.san`-Dateien direkt untereinander, SAN bietet
keine Liste, auf die man verweisen könnte, und die Designs gehören denen, die sie gemacht haben.

AW Next kann Ihre eigenen lesen: **Einstellungen > Benachrichtigungs-Presets > SAN-Theme importieren**
liest eine `.san`-Datei, und **Von SAN auf diesem PC importieren** liest die in SAN gespeicherten
Designs. Das Design wird ein AW-Next-Preset; siehe
[Presets](presets.md#import-a-theme-from-steam-achievement-notifier). Ist es Ihre eigene Arbeit,
exportieren Sie dieses Preset und schicken Sie es ein wie jedes andere.

- [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier)

<div align="center">

[← Dokumentation](README.md) · [Preset-Galerie](../gallery/) · [Design-Galerie](../gallery/themes/) · [Schritte-Galerie](../gallery/steps/) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
