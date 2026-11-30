---
title: "So schneidet AW Next im Vergleich ab"
description: "Wie sich Achievement Watcher Next von Achievement Watcher 2.x und von der App Achievements unterscheidet, Funktion für Funktion."
---

# So schneidet AW Next im Vergleich ab

Achievement Watcher Next führt [Achievement Watcher](https://github.com/xan105/Achievement-Watcher)
von Xan105 fort, das nicht mehr gepflegt wird. Diese Seite stellt es neben die anderen Werkzeuge, die
Erfolge der Spiele auf Ihrem PC anzeigen, emulierte eingeschlossen. Jedes Projekt wurde am 30. November
2026 auf seiner eigenen Seite geprüft.

| | **AW Next** | [Achievements](https://github.com/PSerban93/Achievements) | [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier) | [Sentinel](https://github.com/RemakeCode/sentinel) | [Achievement Watcher](https://github.com/darktakayanagi/Achievement-Watcher) |
|---|:---:|:---:|:---:|:---:|:---:|
| Läuft unter | Windows, Linux | Windows | Windows, Linux | Linux | Windows |
| Stand | Aktiv (3.12.9) | Aktiv (1.3.3) | Aktiv (1.9.48) | Aktiv (2.2.0) | Archiviert (zuletzt 2.0.32, Januar 2026) |
| Preis, Lizenz | Kostenlos, LGPL-3.0 | Kostenlos, MIT | Kostenlos, keine Lizenz veröffentlicht | Kostenlos, MIT | Kostenlos, LGPL-3.0 |
| Steam | ✅ | ✅ | ✅ | ❌ | ✅ |
| GOG, Epic, Ubisoft, EA, Xbox PC | ✅ dazu Rockstar | ✅ | ❌ | ❌ | ⚠️ Ältere Versionen einiger |
| Spielstände von Steam-Emulatoren (Goldberg, GBE, CODEX, RUNE...) | ✅ | ✅ | ❌ | ⚠️ Goldberg/GSE, CODEX, RUNE, Uplay R2 | ✅ |
| Konsolenemulatoren (RPCS3, ShadPS4, KytyPS5, Xenia) | ✅ | ✅ | ❌ | ❌ | ⚠️ RPCS3 |
| Neu kompilierte Konsolen-Ports | ✅ | ✅ | ❌ | ❌ | ❌ |
| RetroAchievements | ✅ | ✅ | ✅ | ❌ | ❌ |
| Repariert eine defekte Emulator-Einrichtung | ✅ Game Health | ⚠️ Startet die Achievement-Enabler-Skripte | ❌ | ⚠️ Einrichtung nach bestem Bemühen | ❌ |
| Popup über dem Spiel | ✅ Wählt selbst zwischen Popup und Windows-Benachrichtigung | ✅ | ✅ Nicht im exklusiven Vollbild | ✅ | ✅ |
| Popups gestalten und teilen | ✅ Designer und Galerie | ✅ Designs und Presets | ✅ Teilbare Designs | ❌ | ❌ |
| Screenshot beim Freischalten | ✅ | ✅ | ✅ | ❌ | ✅ |
| Videoclip beim Freischalten | ✅ 10 bis 60 s | ✅ 10 bis 30 s | ❌ | ❌ | ❌ |
| Erfolgsliste über dem Spiel | ✅ | ✅ | ⚠️ Ein Fenster für Streaming-Software | ⚠️ Im Spielmodus von Steam | ❌ |
| Controller | ✅ | ✅ | ❌ | ⚠️ Im Spielmodus von Steam | ❌ |
| Stream-Overlay (OBS) | ✅ Browserquelle | ❌ | ✅ Stream-Fenster | ❌ | ⚠️ Websocket |
| Steam Deck | ⚠️ Decky-Plugin, noch nicht auf einem echten Deck ausprobiert | ❌ | ❌ | ✅ Decky-Plugin | ❌ |

<sub>✅ unterstützt und dokumentiert · ⚠️ teilweise oder auf andere Weise · ❌ nicht vorhanden oder vom
Projekt nicht dokumentiert. Versionen und Funktionen stammen aus README und GitHub-Releases jedes
Projekts am 30. November 2026; diese Projekte ändern sich schnell, ein ❌ kann also veraltet sein.</sub>

## Anmerkungen zu jedem {#notes-on-each}

**Achievements** von PSerban93 liest unter Windows fast dieselben Quellen wie AW Next, nimmt Clips auf
und hat eigenes Overlay, eigene Designs und Sicherungen. Teile von AW Next stammen daraus, unter
seiner MIT-Lizenz (siehe [NOTICE](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/NOTICE)).

**Steam Achievement Notifier** (SAN) zeigt anpassbare Popups für Steam-Spiele und RetroAchievements,
unter Windows und Linux. Spielstände von Emulatoren liest es nicht. AW Next kann SAN-Designs
importieren: siehe [Presets](presets.md#import-a-theme-from-steam-achievement-notifier).

**Sentinel** ist eine schlanke Linux-App für emulierte Steam-Spiele, mit Paketen für die großen
Distributionen und einem Decky-Plugin für das Steam Deck.

**Achievement Watcher** ist der Ursprung von AW Next. Das Original von Xan105 endete 2022 mit 1.6.8,
die 2.x-Fortsetzung von darktakayanagi wurde im Oktober 2026 archiviert.

## Andere Werkzeuge {#other-tools}

Sie tauchen bei denselben Suchen auf, erledigen aber etwas anderes.

- [Playnite Achievements](https://github.com/justin-delano/PlayniteAchievements) und
  [SuccessStory](https://github.com/Lacro59/playnite-successstory-plugin) sind Erweiterungen für den
  Launcher Playnite. Sie zeigen in Playnite die Erfolge Ihrer Konten (Steam, GOG, Epic, Xbox und
  weitere), RetroAchievements und einige Konsolenemulatoren, aber keine Spielstände von
  Steam-Emulatoren. AW Next hat eine eigene Playnite-Erweiterung, die dort die Daten von AW Next zeigt.
- [Hydra](https://github.com/hydralauncher/hydra) ist ein Launcher, der Spiele herunterlädt und
  Erfolge und Spielzeit für das verfolgt, was Sie darüber starten. AW Next lädt keine Spiele herunter.
- [Steam Achievement Manager](https://github.com/gibbed/SteamAchievementManager) schaltet Erfolge
  Ihres Steam-Kontos frei oder setzt sie zurück. Steam muss laufen und angemeldet sein. AW Next zeigt
  und meldet Erfolge nur.
- [Exophase](https://www.exophase.com/) und [TrueAchievements](https://www.trueachievements.com/) sind
  Websites, die die Erfolge Ihrer Online-Konten verfolgen (Steam, Xbox, PlayStation und weitere) und
  Sie mit anderen Spielern vergleichen. Sie sind kostenlos mit einem bezahlten Angebot und sehen keine
  Freischaltungen, die nie bei einem Konto ankommen.
- [Lymalink](https://github.com/Morsomus/Lymalink) ist ein neues Werkzeug für Windows und Linux, das
  Spielstände von Steam- und GOG-Emulatoren liest. Es ist noch in der Beta (0.11.0).

## Kurz gesagt {#in-short}

Nehmen Sie **AW Next** für eine Bibliothek aus Stores, emulierten Spielen und Konsolenemulatoren,
unter Windows oder Linux, mit Reparaturen für eine Einrichtung, die nichts aufzeichnet.
**Achievements** ist die nächste Alternative unter Windows. **Steam Achievement Notifier** passt zu
allen, die gestaltete Popups nur für Steam-Spiele wollen. **Sentinel** passt zu einem Linux-PC oder
Steam Deck mit emulierten Steam-Spielen.

---

<div align="center">

[← Dokumentation](README.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
