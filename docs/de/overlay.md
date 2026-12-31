---
title: "Erfolgsliste im Spiel (Overlay)"
description: "Die mit Strg+Umschalt+K geöffnete Erfolgsliste im Spiel: Suche, Filter, Seltenheit, versteckte Beschreibungen und Anpassung."
---

# Erfolgsliste im Spiel (Overlay)

Das Overlay zeigt die Erfolgsliste des laufenden Spiels über dem Spiel: Namen, Beschreibungen,
Status, Freischaltdaten und Fortschritt. Ziehen Sie es an seiner Kopfzeile; es bleibt im
Vordergrund.

<div align="center">
<picture><source srcset="../assets/shot/overlay-800.webp 800w, ../assets/shot/overlay.webp 900w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/overlay.png" width="360" height="640" alt="Erfolgsliste des Overlays im Spiel"></picture><br>
<sub>Spalten für Status, Seltenheit und Datum, mit Suche und Filtern</sub>
</div>

## Wie öffne ich die Erfolgsliste in einem Spiel? {#how-do-i-open-the-achievement-list-in-a-game}

Drücken Sie `Strg+Umschalt+K`, während ein unterstütztes Spiel läuft, und noch einmal, um die Liste
zu schließen. Am Controller ist die Vorgabe **Back + Start + LB**.

Unter Linux mit Wayland gibt ein Spiel, das in einem nativen Wayland-Fenster läuft, die Taste nie an
AW Next weiter. Legen Sie stattdessen `~/.local/bin/achievement-watcher --toggle-overlay` in den
Tastatureinstellungen Ihres Desktops auf eine Taste. Siehe [Overlay-Tastenkürzel](linux.md#overlay-shortcut).

## Ist das Overlay dasselbe wie das Freischalt-Popup? {#is-the-overlay-the-same-as-the-unlock-popup}

Nein. Das Popup erscheint von selbst für ein paar Sekunden, wenn etwas freigeschaltet wird, und sein
Aussehen ist ein Preset (siehe [Benachrichtigungen](notifications.md)). Das Overlay ist die
vollständige Liste eines Spiels, die Sie selbst öffnen und schließen.

## Was es zeigt {#what-it-shows}

- Die Zahl der freigeschalteten Erfolge und den Abschluss in Prozent.
- Eine Zeile pro Erfolg mit seinem Status (`Freigeschaltet` oder `Gesperrt`), dem Freischaltdatum
  und einem Fortschrittsbalken für Erfolge mit Zähler.
- Ein Seltenheitsabzeichen (`★ 12.3%`), wenn die Freischaltrate bekannt ist, in Gold, Silber oder
  Bronze für seltene Erfolge. **Einstellungen > Allgemein > Seltenheitsabzeichen** ändert die Einstufung.
- Angeheftete Erfolge zuerst. Die kleine Nadel einer gesperrten Zeile heftet sie an oder löst sie;
  die Nadel verschwindet, sobald der Erfolg freigeschaltet ist.
- Unter **Freigeschaltet** Schaltflächen für den Screenshot und den Clip dieser Freischaltung, falls
  es welche gibt.

## Versteckte Erfolge {#hidden-achievements}

Ein versteckter Erfolg, den Sie noch nicht haben, behält seine Beschreibung verdeckt: *Versteckt -
zum Anzeigen klicken*. Klicken Sie darauf, oder drücken Sie **A** am Controller, um genau diese
aufzudecken. Die Suche überspringt verdeckte Beschreibungen.

<div align="center">
<picture><source srcset="../assets/shot/overlay-hidden-800.webp 800w, ../assets/shot/overlay-hidden-1280.webp 1280w, ../assets/shot/overlay-hidden.webp 1848w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/overlay-hidden.png" width="560" height="485" alt="Die Overlay-Liste zweimal: versteckte Beschreibungen verdeckt, dann eine aufgedeckt" loading="lazy" decoding="async"></picture><br>
<sub>Vor und nach einem Klick auf „We've all been there before...“: nur diese Beschreibung wird aufgedeckt</sub>
</div>

## Suche und Filter {#search-and-filters}

- Das Suchfeld filtert beim Tippen nach Name und Beschreibung. `/` springt hinein, `Esc` leert es.
- **Alle**, **Freigeschaltet**, **Gesperrt** und **In Arbeit** filtern die Liste.
- Ein Klick auf die Kopfzeile **Seltenheit**, **Datum** oder **Status** sortiert; ein zweiter kehrt
  die Reihenfolge um, ein dritter stellt die normale wieder her.

## Controller (Gamepad) {#controller-gamepad}

Schalten Sie **In-Game-Overlay mit einem Controller steuern** unter **Einstellungen > Controller**
ein. Dann öffnet oder schließt **Back + Start + LB** das Overlay, **LB + X** lässt Sie sich darin
bewegen, und gehaltenes **LB + RB** verschiebt es mit dem linken Stick und scrollt mit dem rechten.
Jedes Kürzel lässt sich ändern. Die [Controller-Anleitung](controller.md) hat die Einzelheiten.

## Anpassung {#customization}

Die Schaltfläche **⚙** in der Kopfzeile des Overlays öffnet seine Optionen:

- **Akzent**: fünf Farben, Ihre eigene, oder **App-Design verwenden**, um dem Hauptfenster zu folgen.
- **Dichte**, **Symbolgröße** und **Zoom** (80 % bis 125 %).
- **Deckkraft**: 20 % bis 100 % für den Hintergrund des Panels.
- Schalter, um Statistikleiste, Fortschrittsbalken, Seltenheitsabzeichen und Beschreibungen ein- oder
  auszublenden.

Änderungen gelten sofort und werden gespeichert. **Zurücksetzen** stellt das ursprüngliche Aussehen
wieder her. Die Optionen funktionieren auch mit der Tastatur.

## Tastenkürzel (Overlay offen) {#keyboard-shortcuts-overlay-open}

- `Strg+Alt+Umschalt+Pfeiltasten` - das Overlay verschieben.
- `Strg+Alt+Umschalt+1` … `5` - es an eine feste Position setzen.
- `Strg+Alt+Umschalt+C` - Klicks zum Spiel durchlassen; noch einmal drücken holt sie zurück.
- `Strg+Alt+Umschalt+F` - ihm die Tastatur geben, um zu suchen oder seine Menüs zu nutzen; noch einmal drücken gibt die Tastatur dem Spiel zurück.

**Maus-Tastenkürzel des Overlays** und **Tastatur-Tastenkürzel des Overlays** in **Einstellungen > Allgemein** ändern die letzten beiden.

## Hinweise {#notes}

- Das Overlay nutzt die Sprache der App.
- Nach dem ersten Öffnen bleibt es 5 Minuten im Hintergrund bereit und öffnet sich deshalb fast
  sofort wieder.
- Erfolgstexte werden nur angezeigt, nie ausgeführt.

<div align="center">

[← Dokumentation](README.md) · [Benachrichtigungs-Anleitung](notifications.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
