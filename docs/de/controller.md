---
title: "Controller-Anleitung"
description: "Achievement Watcher Next und sein Overlay im Spiel mit einem Xbox-, PlayStation- oder Switch-Controller bedienen und eine Freischaltung über die Vibration spüren."
---

# Controller-Anleitung (Gamepad)

Ein Gamepad kann das Hauptfenster und das Overlay im Spiel steuern. Beides wird unter
**Einstellungen → Controller** eingerichtet.

<div align="center">
<picture><source srcset="../assets/shot/controller-panel-800.webp 800w, ../assets/shot/controller-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/controller-panel.png" width="720" height="529" alt="Einstellungen - Controller"></picture><br>
<sub>Navigation im Overlay und in der App, Layout und Tastenbelegung pro Tastenkürzel</sub>
</div>

## Die zwei Schalter {#the-two-switches}

| Einstellung | Standard | Was sie abdeckt |
|---|---|---|
| **App mit Controller steuern** | An | Das Hauptfenster: Bibliothek, Spielseiten, Einstellungen und Suche. |
| **In-Game-Overlay mit einem Controller steuern** | Aus | Das Overlay, während Sie spielen. |

## Tastenkürzel auf einen Blick {#shortcuts-at-a-glance}

Die Tasten tragen hier ihre Xbox-Namen; die App zeigt sie im gewählten Layout.

<div align="center">
<img src="../assets/img/controller-map.svg" width="700" height="422" alt="Ein Gamepad mit den Standard-Tastenkürzeln: LT öffnet Game Health, RT startet das Spiel, LB und RB wechseln den Einstellungs-Tab, das Steuerkreuz bewegt den Fokus, A bestätigt, B bricht ab, X sucht, Y und Start öffnen die Einstellungen, dazu die drei Overlay-Kombinationen" loading="lazy">
</div>

| Tastenkürzel | Standard | Wo |
|---|---|---|
| Overlay öffnen / schließen | **Back + Start + LB** | Im Spiel |
| Overlay-Navigation umschalten | **LB + X** | Overlay geöffnet |
| Overlay bewegen und scrollen | **LB + RB** (gehalten) | Overlay geöffnet |
| Bestätigen | **A** | App + Overlay |
| Zurück / abbrechen | **B** | App + Overlay |
| Suchfeld fokussieren | **X** | App + Overlay |
| Einstellungen / Overlay-Optionen öffnen | **Y** | App + Overlay |
| Einstellungen öffnen | **Start** | App |
| Das ausgewählte Spiel starten | **RT** | App, Bibliothek |
| Game Health für das ausgewählte Spiel öffnen | **LT** | App, Bibliothek |
| Vorheriger / nächster Einstellungs-Tab | **LB** / **RB** | App, Einstellungen geöffnet |
| Seite scrollen | **LB** / **RB** | App, Einstellungen geschlossen |

Das Overlay-Kürzel braucht drei Tasten, damit es im Spiel nicht aus Versehen auslöst. Jedes
Overlay-Kürzel lässt sich ändern und nimmt eine bis drei Tasten.

## Optionen {#options}

- **Controller-Layout**: die angezeigten Tastennamen. **Auto** folgt dem angeschlossenen Pad; die
  anderen sind **Xbox**, **PlayStation** und **Switch**.
- **Controller-Backend**: **Auto** wählt selbst, **XInput** funktioniert mit den meisten Pads,
  **GameInput** passt zu neueren Windows-Versionen.
- **Belegung**: eine bis drei Tasten pro Kürzel. Zwei Kürzel dürfen sich eine Taste teilen. Das
  Kürzel zum Öffnen des Overlays nimmt auch die **Guide**-Taste an; die beiden anderen
  Overlay-Kürzel nicht.
- **Overlay beim Öffnen fokussieren**: viele Spiele pausieren, wenn das Overlay den Fokus bekommt.
  Standardmäßig aus.
- **Escape-Taste an das Spiel senden, wenn per Controller geöffnet wird**: drückt Escape im Spiel kurz
  bevor das Overlay aufgeht, damit viele Spiele pausieren oder ihr Menü öffnen. Standardmäßig aus.

## App-Fenster {#app-window}

Drücken Sie im Hauptfenster eine beliebige Taste, und ein Fokusrahmen erscheint. Steuerkreuz oder
linker Stick bewegen ihn, und die Kürzel oben gelten. In der Bibliothek öffnet **A** das gewählte
Spiel. **B** verlässt zuerst ein Textfeld und geht dann zurück. Eine Mausbewegung oder ein
Tastendruck gibt die Steuerung an Maus und Tastatur zurück.

## Overlay im Spiel {#in-game-overlay}

**LB + X** schaltet im geöffneten Overlay die Navigation ein: ein kleines **UI**-Abzeichen erscheint
in der Kopfzeile, Steuerkreuz oder linker Stick bewegen den Fokus, **X** springt zur Suche und **Y**
öffnet die Optionen. Der Rest steht in der [Overlay-Anleitung](overlay.md).

> [!IMPORTANT]
> Windows lässt keine andere App den Controller für sich allein behalten, daher kann das Spiel auf
> Ihre Tasten reagieren, während das Overlay offen ist. Damit das Spiel pausiert, schalten Sie
> **Overlay beim Öffnen fokussieren** oder **Escape-Taste an das Spiel senden, wenn per Controller
> geöffnet wird** ein.

## Unterstützte Controller {#supported-pads}

Xbox-Controller, PlayStation DualShock 4 und DualSense sowie Switch Pro Controller. PlayStation- und
Switch-Pads brauchen keinen zusätzlichen Treiber.

## Wenn ein Controller nicht erkannt wird {#when-a-controller-is-not-detected}

1. Prüfen Sie, ob der richtige Schalter an ist: App und Overlay haben jeweils ihren eigenen.
2. Stellen Sie das Backend auf **XInput**.
3. Prüfen Sie das Pad in der Windows-Systemsteuerung für Gamecontroller (`joy.cpl`). Sieht Windows es
   nicht, sieht AW Next es auch nicht.
4. Für einen Fehlerbericht fügen Sie `debugLogging = true` unter `[controller]` in
   `%APPDATA%\Achievement Watcher Next\cfg\options.ini` hinzu, starten neu und entfernen es danach
   wieder: das Protokoll wächst schnell.

## Unter Linux {#on-linux}

Die Kürzel funktionieren genauso. Solange Steam Input läuft, liest AW Next nur die virtuellen Pads
von Steam, damit ein Druck nicht doppelt zählt. Das Steam Deck behandelt
[Linux und das Steam Deck](linux.md#steam-deck).

---

**Weiter:** [Game Health](game-health.md) - das Panel pro Spiel, das sagt, warum ein Spiel verfolgt wird oder nicht.

<div align="center">

[← Dokumentation](README.md) · [Overlay-Anleitung](overlay.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
