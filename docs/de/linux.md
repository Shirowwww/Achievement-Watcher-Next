---
title: "Erfolgs-Tracker für Linux und Steam Deck"
description: "Das AppImage installieren und aktuell halten, das Overlay unter GNOME oder KDE an eine Taste binden und Spiele über Steam, Proton, Lutris, Heroic oder Bottles starten."
---

# Erfolgs-Tracker für Linux und Steam Deck

AW Next läuft unter Linux (x64) nativ, nicht über Wine. Es verfolgt Spiele, die mit Steam und Proton, Wine, Lutris, Heroic oder Bottles laufen, native Linux-Spiele und die unterstützten Emulatoren, mit derselben Bibliothek, denselben Popups, demselben Overlay und derselben Spielzeit wie unter Windows.

Die Linux-Version ist eine **Beta**: Sie wurde unter GNOME und KDE Plasma und mit Testspielen geprüft, aber nicht auf vielen echten Rechnern. Funktioniert etwas nicht, hilft ein [Issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) mit deiner Distribution, deinem Desktop und deinen Protokollen am meisten.

## Installation {#install}

1. Lade `Achievement.Watcher.<version>.AppImage` aus dem [neuesten Release](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest) herunter.
2. Lege es in einen eigenen Ordner, etwa `~/Applications`, und mach es ausführbar: im Dateimanager über **Eigenschaften > Datei als Programm ausführen erlauben**, oder im Terminal:

   ```bash
   chmod +x Achievement.Watcher.*.AppImage
   ```

3. Starte es und folge der Einrichtung beim ersten Start (siehe [Erste Schritte](getting-started.md)).

Startet es nicht, installiere FUSE 2: `libfuse2t64` ab Ubuntu 24.04, `libfuse2` bei älteren Ubuntu- und Debian-Versionen, `fuse-libs` unter Fedora, `fuse2` unter Arch.

AW Next trägt sich ins Anwendungsmenü ein. **Einstellungen > Allgemein > Beim Start ausführen** startet es bei jeder Anmeldung im Infobereich. Deine Daten liegen in `~/.config/Achievement Watcher Next`.

## Updates {#updates}

Das AppImage aktualisiert sich aus denselben Releases wie die Windows-App, nachdem es gefragt hat. Läuft ein Spiel, wartet es, bis das Spiel beendet ist. Nightly-Builds aktualisieren sich genauso (siehe [Nightly-Builds](getting-started.md#nightly-builds)).

Die neue Datei trägt die neue Version im Namen. Hast du einen eigenen Starter für das AppImage angelegt, lass ihn auf `~/.local/bin/achievement-watcher` zeigen, das immer der aktuellen Datei folgt.

## Unterstützte Desktops {#supported-desktops}

Getestet unter GNOME und KDE Plasma (Wayland und X11) sowie unter Hyprland und COSMIC. Andere Desktops können funktionieren, wurden aber nicht ausprobiert.

- **Wayland**: AW Next startet sich einmal über XWayland neu, damit seine Popups und sein Overlay über den Spielen bleiben. Ohne XWayland (`xwayland.enabled = false` unter Hyprland) funktioniert es trotzdem, aber der Desktop platziert die Popups wie normale Fenster, und ein Popup nimmt dem Spiel die Tastatur, solange es angezeigt wird.
- **Infobereich**: KDE und COSMIC zeigen das Symbol direkt. GNOME braucht die Erweiterung AppIndicator (unter Ubuntu standardmäßig an). Hyprland braucht eine Leiste mit Infobereich, etwa das Modul `tray` von Waybar.
- **Benachrichtigungen** sind die des Desktops. „Nicht stören“ blendet sie aus, außer **Einstellungen > Benachrichtigung > Prioritätsbenachrichtigungen** ist eingeschaltet. Unter Hyprland starte einen Benachrichtigungsdienst wie mako, dunst oder SwayNC; mako braucht `layer=overlay` in seiner Konfiguration, um über einem Vollbildspiel zu erscheinen. Das Popup von AW Next erscheint in jedem Fall über dem Spiel.
- Optionen, die es nur unter Windows gibt, sind in den Einstellungen gekennzeichnet.

## Screenshots und Clips {#screenshots-and-clips}

Screenshots und Clips jedes Erfolgs funktionieren unter X11 und Wayland. Clips nutzen gpu-screen-recorder, wenn es installiert ist.

Unter Wayland fragt der Desktop beim ersten Screenshot, ob Apps Bildschirmfotos machen dürfen. Klicke auf **Erlauben** (unter GNOME und Hyprland wählt Enter **Ablehnen**). Hast du abgelehnt, führe dies aus, um erneut gefragt zu werden:

```bash
flatpak permission-remove screenshot screenshot
```

Mit gpu-screen-recorder fragt der erste Clip, welcher Bildschirm geteilt werden soll. Die Wahl wird gespeichert, sodass spätere Clips nicht mehr fragen, und Screenshots nutzen sie ebenfalls auf einem Desktop, der keine Screenshot-Berechtigung anbietet.

## Overlay-Tastenkürzel {#overlay-shortcut}

`Strg+Umschalt+K` öffnet das Overlay, wenn ein Wine- oder Proton-Spiel den Fokus hat. Unter Wayland sieht AW Next keine Tasten, die in einem **nativen Wayland-Fenster** gedrückt werden (ein Linux-Spiel im Wayland-Modus oder Protons Wayland-Treiber). Lege für diese Spiele in den Tastatureinstellungen deines Desktops ein Kürzel an, das diesen Befehl ausführt, und ersetze `you` durch deinen Benutzernamen (schreibe den vollen Pfad, GNOME versteht `~` nicht):

```bash
/home/you/.local/bin/achievement-watcher --toggle-overlay
```

Er öffnet oder schließt das Overlay des laufenden AW Next und funktioniert auch nach Updates weiter.

- **GNOME:** **Einstellungen > Tastatur > Tastenkürzel anzeigen und anpassen > Eigene Tastenkürzel > Tastenkürzel hinzufügen**.
- **KDE Plasma 6:** **Systemeinstellungen > Tastatur > Kurzbefehle > Neu hinzufügen > Befehl oder Skript**.
- **KDE Plasma 5:** **Systemeinstellungen > Kurzbefehle > Eigene Kurzbefehle > Bearbeiten > Neu > Globaler Kurzbefehl > Befehl/Adresse**.
- **Hyprland** ab 0.55, in `~/.config/hypr/hyprland.lua`:

  ```lua
  hl.bind("CTRL + SHIFT + K", hl.dsp.exec_cmd("/home/you/.local/bin/achievement-watcher --toggle-overlay"))
  ```

  In einer älteren `hyprland.conf`:
  `bind = CTRL SHIFT, K, exec, /home/you/.local/bin/achievement-watcher --toggle-overlay`.
- **COSMIC:** **Einstellungen > Eingabegeräte > Tastatur > Tastenkürzel > Eigene Tastenkürzel > Tastenkürzel hinzufügen**.

Unter Hyprland hält diese Fensterregel ein Vollbildspiel im Vollbild, mit dem Overlay darüber:

```lua
hl.window_rule({ name = "aw-next-overlay", match = { title = "Achievements Overlay" }, float = true, pin = true })
```

Auch ein Controller öffnet das Overlay (siehe [Controller-Anleitung](controller.md)).

## Schlüsselbund-Abfrage {#keyring-prompt}

AW Next verschlüsselt deine Anmeldungen mit dem Schlüsselbund deines Desktops (GNOME Keyring oder KDE Wallet). Mit **automatischer Anmeldung** ist der Schlüsselbund beim Sitzungsstart gesperrt, deshalb bittet dich der Desktop, ihn zu entsperren (oder einen anzulegen), sobald AW Next ihn zum ersten Mal braucht. Brichst du ab, läuft AW Next weiter und fragt beim nächsten Start erneut.

## Spiele und Launcher {#games-and-launchers}

- **Steam**: wird gefunden, egal ob es aus deiner Distribution, von Flathub oder als Snap kommt, mit seinen Bibliotheken auf anderen Laufwerken und dem Proton-Präfix jedes Spiels. Sein eigenes Popup zeigt AW Next für Steam-Spiele erst, wenn **Einstellungen > Benachrichtigung > Spiele des Steam-Clients** eingeschaltet ist.
- **Lutris** und **Bottles**: ihre Spiele werden mit ihrem Präfix aufgeführt.
- **Heroic**: über Heroic installierte Epic-Spiele zählen als Epic-Spiele.
- **Xbox**: Verbinde dein Xbox-Konto unter **Einstellungen > Konten**, um deine Xbox-PC-Bibliothek mit Freischaltungen und Seltenheit aus Xbox Network zu importieren. Die Quelle **Xbox PC** bietet **Im Besitz** und **Im Besitz + Konsolen**; **Installiert** listet, was die Xbox-App installiert hat, und gibt es daher nur unter Windows.
- **Reines Wine**: das Präfix `~/.wine` und jeder Präfix-Ordner, den du hinzufügst.
- **Native Linux-Spiele** mit Goldberg oder GBE Fork werden aus ihren Linux-Speicherordnern gelesen.
- **Emulatoren**: RPCS3, shadPS4, RetroArch und Xenia werden in ihren Linux-Ordnern gefunden, bei RPCS3 und shadPS4 auch die Flathub-Versionen.

Jede Quelle funktioniert im Wine- oder Proton-Präfix eines Spiels, und die **Intelligente Suche** durchsucht deinen Home-Ordner, deine anderen Laufwerke und jedes bekannte Präfix. **Spielen** startet ein Spiel über seinen Launcher. Die Reparaturen von [Game Health](game-health.md) funktionieren ebenfalls, im Präfix des Spiels.

## Steam Deck {#steam-deck}

Die Unterstützung für das Steam Deck ist eine **Beta**. Auf einem echten Deck funktionieren der Desktop-Modus, die Rückkehr in den Spielmodus und das Decky-Plugin. Das eigene Popup von AW Next im Spielmodus wurde dort noch nicht bestätigt.

- Im **Desktop-Modus** arbeitet AW Next wie auf jedem Linux-Desktop und findet Spiele auf der microSD-Karte.
- Mit eingeschaltetem **Beim Start ausführen** läuft es auch im **Spielmodus** und zeigt jeden Erfolg als eigenes Popup oben links.
- Das **Decky-Plugin** im Ordner `decky/` des Repositorys schickt Erfolge stattdessen an Steams eigene Benachrichtigungen. Lade `aw-next-decky.zip` von der [Release-Seite](https://github.com/Shirowwww/Achievement-Watcher-Next/releases) herunter, schalte in Decky den Entwicklermodus ein und wähle **Install Plugin from ZIP File**.

Wenn du es auf einem echten Deck ausprobierst, hilft ein [Issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues), das beschreibt, was du gesehen hast.

## Ein Problem melden {#reporting-a-problem}

Gib deine Distribution an, deinen Desktop (GNOME oder KDE, Wayland oder X11), wie das Spiel läuft (Steam mit Proton, Lutris, Heroic, Bottles, Wine) und die Dateien in `~/.config/Achievement Watcher Next/logs`.

<div align="center">

[← Dokumentation](README.md) · [Erste Schritte](getting-started.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
