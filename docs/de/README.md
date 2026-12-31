---
title: "Dokumentation"
description: "Anleitungen zum Installieren, Einrichten und Reparieren von Achievement Watcher Next: Quellen, Benachrichtigungen, Presets, Overlay und Fehlerbehebung."
permalink: /de/README.html
---

<div align="center">

# Dokumentation zu AW Next

Anleitungen für Einrichtung, Alltag und Wartung.

[Start](../index.html) · [Download](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest) · [Preset-Galerie](../gallery/) · [Design-Galerie](../gallery/themes/) · [Änderungsprotokoll](../changelog.md) · [Sicherheit](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md) · [Problem melden](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) · [Discord](https://discord.gg/DjTMrDsXTh)

<picture><source srcset="../assets/shot/home-800.webp 800w, ../assets/shot/home-1280.webp 1280w, ../assets/shot/home-1920.webp 1920w, ../assets/shot/home.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/home.png" width="800" height="493" alt="Die Bibliothek von AW Next"></picture>

</div>

## Hier beginnen {#start-here}

Lies der Reihe nach oder spring zu dem, was du brauchst. Jede Seite endet mit einem Link zur nächsten.

| # | Anleitung | Inhalt |
|---|---|---|
| 1 | [Erste Schritte](getting-started.md) | Installation, erster Start, Einfach und Erweitert, Spiele finden, Updates |
| 2 | [Kompatible Quellen](sources.md) | Jede Quelle, die AW Next liest, die Konten und was jede braucht |
| 3 | [Benachrichtigungen](notifications.md) | Wie Erfolge erscheinen, Töne, Position, Screenshots |
| 4 | [Benachrichtigungs-Presets](presets.md) | Das Aussehen des Popups, eigene entwerfen, `.awpreset`-Dateien teilen |
| 5 | [Overlay](overlay.md) | Die Erfolgsliste im Spiel: Suche, Filter, Seltenheit |
| 6 | [Controller](controller.md) | App und Overlay mit einem Gamepad bedienen |
| 7 | [Game Health](game-health.md) | Der Bericht pro Spiel und seine geführten Reparaturen |
| 8 | [Fehlerbehebung](troubleshooting.md) | Fehlende Spiele, Fortschritt, Benachrichtigungen und Spielzeit |

## Bei Bedarf {#when-you-need-it}

| Anleitung | Inhalt |
|---|---|
| [FAQ](faq.md) | Kurze Antworten auf die üblichen Fragen |
| [Linux und Steam Deck](linux.md) | Das AppImage, Desktops, das Overlay-Tastenkürzel, Steam, Proton und Launcher |
| [Erweiterte Werkzeuge](advanced.md) | Wartung, Caches leeren, Zurücksetzen, manuelle Spiele, Diagnose |
| [Goldberg-/GBE-Einrichtung](emulator-setup.md) | Ein emuliertes Steam-Spiel prüfen oder reparieren |
| [Uplay-Einrichtung, R1 und R2](uplay-r2.md) | Dasselbe für Ubisoft-Spiele |
| [Popups für GOG, Ubisoft, EA und Xbox](../store-achievement-popups.md) | Popups für Spiele aus anderen Stores als Steam, und was jeder Store braucht |
| [Playnite-Erweiterung](../playnite.md) | Erfolge in Playnite für jedes Spiel, das AW Next verfolgt |
| [Vergleich](comparison.md) | Was AW Next von Achievement Watcher 2.x und Achievements unterscheidet |
| [Community-Galerien](community-galleries.md) | Presets und Designs von anderen, und deine eigenen teilen |

Bei geöffneter App ist **Einstellungen > Hilfe** die schnellste Referenz: Sie nutzt dein eigenes Tastenkürzel, deinen Controller und deine Benachrichtigungseinstellungen. **Einstellungen > Neuigkeiten** listet die Änderungen jeder Version.

## Referenz für Entwickler {#developer-reference}

Für Mitwirkende und alle, die AW Next aus dem Quellcode bauen.

| Thema | Referenz |
|---|---|
| Mitwirken, Branches, Tests, Commit-Stil | [CONTRIBUTING.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/CONTRIBUTING.md) |
| Entwicklungsumgebung, Ausführen, Paketieren | [BUILD.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/BUILD.md) |
| Grenzen zwischen App, Renderer und Watchdog; der Parser-Vertrag | [Architektur](../architecture.md) |
| Goldberg-/GBE-Dateiformate, Erkennung, Reparaturregeln | [Goldberg-/GBE-Referenz](../goldberg-gbe.md) |
| Wie Uplay-R1/R2-Spiele erkannt, repariert und gelesen werden | [Uplay-R1/R2-Referenz](../uplay-reference.md) |
| Versionierung, Veröffentlichung, CI, Prüfung der Updates | [Release-Ablauf](../RELEASE_WORKFLOW.md) |
| Installer, Deinstaller und Updater | [Installer, Deinstaller und Updates](../INSTALLER_AND_UPDATES.md) |
| Übersetzung, Intl-Formatierung, Link-Routing, der Sprach-Linter | [Lokalisierung](../localization.md) |
| Sprachdateien und Schlüsselparität | [app/locale/README.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/app/locale/README.md) |
| Die portable Design-Datei und ihre Versionen | [.awtheme-Format](../awtheme-format.md) |

## Wo deine Daten liegen {#where-your-data-lives}

Alles, was AW Next schreibt, liegt in **`%APPDATA%\Achievement Watcher Next`** (`~/.config/Achievement Watcher Next` unter Linux, gleicher Aufbau). Die Pfade unten gehen von dort aus. Ein Update behält alles.

| Was | Wo |
|---|---|
| Einstellungen, Indizes und Datenbanken | `cfg\` (`options.ini` ist die Einstellungsdatei) |
| Protokolle | `logs\` |
| Erstellte oder importierte Presets und ihre Bilder | `presets\Users Presets\`, `presets\images\` |
| Hinzugefügte Töne | `sounds\` |
| Gespeicherte oder importierte Designs und ihre Bilder | `theme-packs\`, `theme-images\` |
| Ein selbst abgelegtes Stylesheet-Design | `themes\` |
| Erfolgssicherungen, auch die vor einer GBE-Reparatur | `backups\achievements\`, `backups\gbe\` |
| Cover und Spielsymbole | `covers\`, `gameIcons\` |
| Screenshots | `Pictures\Achievement Watcher Next` (oder der gewählte Ordner) |
| Angemeldete Konten, verschlüsselt | `steam_session.enc`, `epic_tokens.enc` und die `*-auth.json`-Dateien in `cfg\` |
| **Erneut ladbar:** Erfolgslisten, Symbole und Seltenheit | `steam_cache\`, `uplay_cache\` |
| **Erneut ladbar:** Werkzeuge und Ergebnisse von Ordnerscans | `cache\` (außer `cache\uplayR2`, das eine von dir gelieferte DLL enthält) |
| GBE-Fork-Spielstände (vom Emulator geschrieben) | `%APPDATA%\GSE Saves` |
| Klassische Goldberg-Spielstände (ebenso) | `%APPDATA%\Goldberg SteamEmu Saves` |

**Einstellungen > Erweitert > Caches leeren** leert die beiden „erneut ladbar“-Zeilen und sonst nichts. Kopiere die anderen Ordner vor einer Neuinstallation.

### Was diesen PC verlässt {#what-leaves-this-pc}

AW Next hat keine Nutzungsstatistik, keine Telemetrie und kein eigenes Konto. Es sendet nur die Abfragen, die es braucht, und speichert jede Antwort, damit die Bibliothek offline funktioniert.

| Es fragt nach | Bei | Mit |
|---|---|---|
| Erfolgslisten, Symbole, weltweite Seltenheit | Steams öffentliche Endpunkte, die Steam-Community-Seite, SteamHunters, Exophase | Der AppID eines Spiels und der Sprache der Oberfläche |
| Cover und Logos | Das Steam-CDN, SteamDB, SteamGridDB | Der AppID oder dem Titel eines Spiels |
| Update-Prüfung und Downloads | Der GitHub-Releasefeed | Nur der Anfrage |
| Reparaturwerkzeuge, wenn du eine Reparatur startest | Die Projekte GBE Fork, Steamless, API-bypass und CrakFiles | Nur der Anfrage |
| Deiner Bibliothek und deinen Erfolgen, **nur wenn du ein Konto verbindest** | Steam, Epic, Xbox Network, PlayStation Network, EA oder Rockstar Games | Der Sitzung des Kontos; bei Steam-Erfolgen der öffentlichen Steam ID |
| Deiner RetroAchievements-Bibliothek und deinen Erfolgen, **nur wenn du sie verbindest** | retroachievements.org | Deinem Benutzernamen und Web-API-Schlüssel, verschlüsselt auf diesem PC gespeichert |
| Den Trophäen deiner eigenen PS3 oder PS4, **nur wenn du sie importierst** | Der Konsole, per FTP in deinem Heimnetz | Nichts verlässt dein Netz |
| Presets und Designs der Community, **nur wenn du die Galerie öffnest oder dort veröffentlichst** | Der Galeriedienst, `aw-gallery.shirow.dedyn.io` | Der Listenabfrage; eine Datei nur, wenn du auf Veröffentlichen klickst |

Sonst wird nichts hochgeladen: weder deine Bibliothek noch Spielzeit, Ordner oder Screenshots. Die optionale lokale Übertragung auf Port 8082 lauscht nur auf `127.0.0.1`, also können nur Programme auf diesem PC sie lesen.

Diese Website setzt keine Cookies. Sie zählt Seitenaufrufe mit Cloudflare Web Analytics, das ebenfalls keine Cookies nutzt, und lädt alles andere von ihrem eigenen Host. Die Galerieseiten holen ihre Liste vom Galeriedienst oben und greifen auf eine gespeicherte Kopie zurück, wenn er nicht erreichbar ist.
