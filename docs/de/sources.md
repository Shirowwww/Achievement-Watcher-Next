---
title: "Kompatible Quellen"
description: "Alle Spielquellen, die Achievement Watcher Next liest - Steam, GOG, Epic, Ubisoft, EA, Xbox PC, Emulatoren und RetroAchievements - und was jede davon braucht."
---

# Kompatible Quellen

Eine **Quelle** ist ein Ort, an dem AW Next Erfolge liest: ein Launcher, die Speicherdatei eines Steam-Emulators, ein Konsolen-Emulator oder ein PC-Port. Jede hat ihren eigenen Schalter:

- **Einstellungen > Quelle**: die offiziellen Plattformen, Steam-kompatible Spielstände und das Bibliotheksgedächtnis.
- **Einstellungen > Konsolen und Ports**: Konsolen-Emulatoren, RetroAchievements, neu kompilierte Ports sowie Spiel-Fixes und PC-Ports.
- **Einstellungen > Konten**: alle optionalen Anmeldungen (siehe [Verbundene Konten](#connected-accounts)).

Weder ein Steam-Web-API-Schlüssel noch ein Konto ist nötig. Aktualisiere die Bibliothek, nachdem du eine Quelle eingeschaltet hast.

<div align="center">
<picture><source srcset="../assets/shot/sources-panel-800.webp 800w, ../assets/shot/sources-panel-1280.webp 1280w, ../assets/shot/sources-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/sources-panel.png" width="720" height="528" alt="Einstellungen - Spielquellen"></picture><br>
<sub>Jede Quelle hat ihren eigenen Schalter; das Schild markiert die offiziellen Plattformen</sub>
</div>

## Bibliotheken der offiziellen Plattformen {#official-platform-libraries}

Sie lesen die Daten des Launchers selbst und tragen in **Einstellungen > Quelle** ein Schild. Jede Zeile zeigt auch, ob ihr Konto verbunden ist, mit einem Link zu **Einstellungen > Konten**.

| Quelle | Was AW Next liest | Was es braucht |
|---|---|---|
| **Steam** | Deine Spiele und Erfolge aus den Steam-Dateien auf diesem PC | Installiertes Steam |
| **GOG Galaxy** | Die lokalen Daten von Galaxy, ältere GOG-Spielstände und UniverseLAN | Installiertes GOG Galaxy oder ein Spiel mit UniverseLAN |
| **Ubisoft Connect** | Die lokalen Daten von Ubisoft Connect und ältere Uplay-Spielstände; mit Konto deine Ubisoft-Spiele | Installiertes Ubisoft Connect oder ein Konto |
| **Epic Games** | Installierte Spiele; mit Konto deine ganze Bibliothek und ihre Erfolge | Den Epic Games Launcher oder ein Konto |
| **Xbox PC** | Installierte Game-Pass- und Microsoft-Store-Spiele; mit Konto deine Bibliothek und ihre Erfolge | Die Xbox-App oder ein Konto |
| **EA Desktop** | Aus der EA-App gestartete Spiele, aus ihrem lokalen Protokoll; mit Konto deine EA-Spiele | Die EA-App oder ein Konto |
| **Rockstar Games Launcher** | Die Spiele, die er installiert hat; mit Konto, welche Erfolge du freigeschaltet hast, und die hier gespielten Spiele, die du deinstalliert hast | Den Launcher; ein Konto für die Erfolge |

**Steam**, **Epic Games** und **Xbox PC** bieten **Keine**, **Installiert** (Spiele auf diesem PC) oder **Im Besitz** (alles, was das Konto besitzt; braucht das Konto). **GOG Galaxy** bietet **Keine**, **Installiert** oder **Gespielt**, das auch deinstallierte Spiele behält.

> [!NOTE]
> Steam-Erfolge werden aus den Steam-Dateien auf diesem PC gelesen. Ein privates Profil funktioniert daher für jedes hier gespielte Spiel, und eine Kachel aktualisiert sich, sobald Steam einen Erfolg speichert. Mit LuaTools oder SteamTools hinzugefügte Spiele werden auch gelesen, wenn **Steam** auf **Keine** steht. Schalte unter Benachrichtigung **Spiele des Steam-Clients** ein, wenn du für sie auch das Popup von AW Next willst (siehe [Benachrichtigungen](notifications.md#games-steam-runs)).

> [!NOTE]
> Ohne Konto zeigt **EA Desktop** ein Spiel erst nach seinem ersten Start aus der EA-App, und Spiele des **Rockstar Games Launcher** zeigen alle Erfolge gesperrt.

### Verbundene Konten {#connected-accounts}

**Einstellungen > Konten** sammelt alle Anmeldungen. Alle sind optional, jede ergänzt, was dieser PC allein nicht sieht, und jede Sitzung wird verschlüsselt auf diesem PC gespeichert. Eine verbundene Bibliothek folgt dem Konto von selbst, nach jedem Start und alle 6 Stunden; **Jetzt aktualisieren** holt sie sofort.

| Konto | Was die Verbindung hinzufügt |
|---|---|
| **Steam** | Mit der Steam-Quelle auf **Im Besitz**: **Die Spiele hinzufügen, die dir gehören** und **Die Spiele hinzufügen, die über Steam Family mit dir geteilt werden** (standardmäßig aus, weil sie den ersten Scan deutlich verlängern). Die erste Option bringt auch Spiele zurück, in denen du Erfolge freigeschaltet hast und die du nicht mehr hast. Ein Spiel, von dem auf diesem PC nichts lesbar ist, wird aus deinem Steam-Profil gelesen; dessen Spieldetails müssen öffentlich sein. **Spiele ausblenden, die nicht mehr in deiner Steam-Bibliothek sind** entfernt Reste. Die Anmeldung läuft über Valves eigene Seite. |
| **Epic Games** | Deine freigeschalteten Erfolge und mit **Im Besitz** deine ganze Bibliothek. Namen, Beschreibungen und Seltenheit installierter Spiele funktionieren ohne Konto. |
| **Xbox PC** | Erfolge und Seltenheit aus dem Xbox Network und mit **Im Besitz** Spiele, die du nur anderswo gespielt hast. |
| **PlayStation** | Deine PlayStation-Spiele und Trophäen, mit Sonys eigener Quote für jede Trophäe. Die Anmeldung hält wochenlang und erneuert sich selbst. Du kannst auch ein Spiel, das du nicht besitzt, per Name hinzufügen. Ein Spiel aus einem anderen Shop, das auch für PlayStation erschienen ist, zeigt sein echtes Platin (siehe [Trophäenmodus](notifications.md#trophy-mode)). |
| **EA** | Die Erfolge der EA-Spiele auf deinem Konto, auch die, die die EA-App auf diesem PC nicht speichert. |
| **Ubisoft** | Die Spiele deines Ubisoft-Kontos, auf diesem PC installiert oder nicht, mit ihren Erfolgen und Freischaltdaten; was Ubisoft Connect auf diesem PC speichert, gilt weiterhin. AW Next öffnet die eigene Anmeldeseite von Ubisoft und sieht dein Passwort nie. Setze dort den Haken bei **Remember me**, sonst hält die Anmeldung nur etwa drei Stunden. Die Bibliothek wird bei einem Scan neu geladen, sobald sie 6 Stunden alt ist. |
| **Rockstar Games** | Welche Erfolge du wann freigeschaltet hast, in den Spielen, die der Rockstar Games Launcher installiert hat. Ein Spiel, dessen Liste in `Documents\Rockstar Games\Social Club\Titles` fehlt, bleibt komplett gesperrt. |
| **RetroAchievements** | Deine Emulator-Spiele. Siehe [RetroAchievements](#retroachievements). |

Derselbe Reiter hat drei weitere Karten:

- **Steam-Hauptkonto**: Bei mehreren Steam-Konten auf diesem PC nur die Erfolge eines Kontos zeigen.
- **Steam-Bibliotheken**: jeder Steam-Bibliotheksordner auf diesem PC. Schalte einen aus, um seine Spiele auszulassen, etwa ein Laufwerk, das nur als Ablage dient.
- **Von einer PS3 oder PS4 importieren**: für eine gejailbreakte Konsole in deinem Heimnetz, wenn du dich nicht beim PSN anmelden kannst. Gib die IP-Adresse der Konsole ein, klicke auf **Konten suchen**, wähle eines und dann **Trophäen importieren**. Die Trophäendateien werden per FTP gelesen, auf die Konsole wird nie geschrieben. Der FTP-Port ist 21 bei der PS3 und 2121 bei der PS4, außer du hast ihn geändert.

Eine Kachel trägt ein kleines Abzeichen für das, was das Konto AW Next mitgeteilt hat: in diesem Shop gekauft, über Steam Family geteilt oder nicht mehr in deiner Bibliothek.

## Steam-kompatible Spielstände {#steam-compatible-saves}

AW Next liest die Dateien, die Steam-Emulatoren schreiben: **Goldberg** und **GBE Fork** (die AW Next auch installieren und reparieren kann), **GreenLuma**, **LumaPlay**, **SmartSteamEmu**, **CreamAPI**, die Emulatoren von **Nemirtingas** und Scene-Releases wie **CODEX**, **RUNE** und **CPY**. Speichert ein Spiel an einem ungewöhnlichen Ort, füge seinen Ordner unter **Einstellungen > Ordner** hinzu.

<div align="center">
<picture><source srcset="../assets/shot/folders-panel-800.webp 800w, ../assets/shot/folders-panel-1280.webp 1280w, ../assets/shot/folders-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/folders-panel.png" width="720" height="528" alt="Einstellungen - Ordner" loading="lazy" decoding="async"></picture><br>
<sub>Die Ordner, die AW Next selbst prüft, und die, die du hinzufügst: die Spielstände eines Spiels oder eine ganze Bibliothek</sub>
</div>

Eine portable CODEX-, RUNE- oder CPY-Kopie behält ihre Spielstände im Spielordner: Füge diesen Ordner hinzu, und das Spiel wird gefunden, auch vor seinem ersten Erfolg (es steht dann bei 0 %). Du kannst auch eine ganze Spielebibliothek hinzufügen.

Kann ein Ordner nicht genutzt werden, sagt AW Next warum: Er enthält keine lesbare Erfolgsdatei, nichts, was mit Erfolgen zu tun hat, oder ein Release der **EA-App**, dessen Erfolge auf dem EA-Konto liegen und über die EA-Quelle kommen.

Fünf Fälle werden gesondert behandelt:

- **Goldberg SocialClub**: die Rockstar-Variante mit eigenem Schalter. Sie listet auch GTA IV Complete Edition von Razor1911, das keine Erfolge speichert; Game Health bietet an, es auf GBE Fork umzustellen.
- **Red Dead Redemption 1 und 2**: Eine Offline-Kopie zeichnet keine Erfolge auf, auch nicht mit einem Steam-Emulator. Ein Mod schreibt sie dorthin, wo AW Next sie liest. Bei [Red Dead Redemption 2](https://www.nexusmods.com/reddeadredemption2/mods/6054) laden Sie Ihren Spielstand und drücken im Spiel F5: Damit kommt auch zurück, was Sie schon geschafft hatten. Der Mod für [Red Dead Redemption](https://www.nexusmods.com/reddeadredemption/mods/555) arbeitet von selbst, zählt aber nur Erfolge, die Sie nach der Installation verdienen, und wir haben ihn nicht selbst getestet.
- **anadius (EA)**: Erfolge aus anadius' EA-Emulator werden ohne Einrichtung gelesen und den Steam-Erfolgen des Spiels zugeordnet. Ein Spiel, das nicht mehr auf Steam verkauft wird, wird nicht gefunden.
- **RUNE Ubisoft Connect**: wird ohne Ordner gefunden und folgt dem Schalter **RUNE (Uplay R2)**.
- **Uplay R2**: Ubisoft-Spiele mit dem Goldberg-Uplay-Loader. Ihre Werkzeuge liegen unter **Einstellungen > Ubisoft / Uplay R1/R2**; siehe [Uplay-R2-Einrichtung](uplay-r2.md).

Zeigt eines dieser Spiele keine Erfolge, nennt sein **Game-Health**-Bereich das fehlende Teil. Siehe [Game Health](game-health.md) und [Goldberg-/GBE-Einrichtung](emulator-setup.md).

## Konsolen-Emulatoren {#console-emulators}

Diese Schalter liegen unter **Einstellungen > Konsolen und Ports**, im Bereich **Emulatoren**. Jede Zeile nennt, wie viele Spiele sie gefunden hat.

<div align="center">
<picture><source srcset="../assets/shot/consoles-ports-panel-800.webp 800w, ../assets/shot/consoles-ports-panel-1280.webp 1280w, ../assets/shot/consoles-ports-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/consoles-ports-panel.png" width="720" height="528" alt="Einstellungen, Konsolen und Ports: die Schalter für RPCS3, shadPS4, KytyPS5 und Xenia, jeder mit der Zahl der gefundenen Spiele" loading="lazy" decoding="async"></picture><br>
<sub>Schalte die Emulatoren ein, die du nutzt; jede Zeile zählt die Spiele, die sie gefunden hat</sub>
</div>

| Emulator | Konsole | Trophäen-/Erfolgsdatei |
|---|---|---|
| **RPCS3** | PlayStation 3 | `TROPUSR.DAT` neben der Trophäenliste |
| **ShadPS4** | PlayStation 4 | `TROP*.XML` in seinem Ordner `game_data` |
| **KytyPS5** | PlayStation 5 | `_Trophies` neben dem Emulator |
| **Xenia** | Xbox 360 | Die `.gpd`-Dateien des Profils |

Erfolge werden live angezeigt. AW Next folgt den Einstellungen jedes Emulators, wenn er seine Daten verschiebt (eine umgeleitete RPCS3-Platte, Xenias `storage_root`, die Spielordner des KytyPS5-Launchers); ein verschobener Datenordner lässt sich also auch direkt unter **Einstellungen > Ordner** hinzufügen. Bei KytyPS5 zählt nur der Benutzer, unter dem das Spiel läuft.

Während RPCS3 läuft, öffnet das Tastenkürzel des [Overlays](overlay.md) das laufende Spiel.

## RetroAchievements {#retroachievements}

Spiele auf einem Emulator, der an RetroAchievements meldet, kommen aus deinem Konto. Schalte **RetroAchievements** unter **Einstellungen > Konsolen und Ports** ein und gib dann unter **Einstellungen > Konten** deinen Benutzernamen und den **Web-API-Schlüssel** von retroachievements.org/settings ein.

<div align="center">
<picture><source srcset="../assets/shot/retroachievements-panel-800.webp 800w, ../assets/shot/retroachievements-panel-1280.webp 1280w, ../assets/shot/retroachievements-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/retroachievements-panel.png" width="720" height="528" alt="Einstellungen, Quellen: der Schalter RetroAchievements über den Kontokarten" loading="lazy" decoding="async"></picture><br>
<sub>Die Kontokarte von RetroAchievements</sub>
</div>

Jedes Spiel, das du gespielt hast, kommt von selbst, mit Freischaltdaten, Punkten und Seltenheit. Neue Erfolge erscheinen innerhalb von Sekunden, solange ein Emulator wie RetroArch, DuckStation, PCSX2, PPSSPP oder Dolphin läuft oder das Spiel über die ausführbare Datei läuft, die du ihm in AW Next zugewiesen hast (eine PC-Rekompilierung oder ein PC-Port mit eingebautem RetroAchievements), sonst innerhalb weniger Minuten.

Lass RetroAchievements im Emulator eingeschaltet, denn er schickt deine Erfolge. Um nur das Popup von AW Next zu sehen, blende das des Emulators aus: in RetroArch unter **Settings > Achievements > Visibility > Unlock Notifications**. RetroBat schreibt `retroarch.cfg` bei jedem Start neu; schließe also RetroBat und füge diese Zeile in `RetroBat\emulationstation\.emulationstation\es_settings.cfg` ein:

```xml
<string name="global.retroarch.cheevos_visibility_unlock" value="false" />
```

Nutze `cheevos_visibility_mastery` genauso für das Meisterschafts-Popup.

## Neu kompilierte Ports und weitere Quellen {#recompiled-ports-and-other-sources}

Die meisten findet die **Intelligente Suche** in deinen Spielebibliotheken, oft schon vor dem ersten Erfolg. Sonst füge ihren Ordner unter **Einstellungen > Ordner** hinzu.

| Quelle | Schalter | Was sie abdeckt |
|---|---|---|
| **Für PC neu kompilierte Xbox-360-Spiele** | **Xbox 360 Recomp** | ReXGlue- und XEXRecomp-Ports und ähnliche, etwa Sonic Unleashed, Blue Dragon, Lost Odyssey, Fable II, Forza Motorsport 4 oder Saints Row (über achtzig werden erkannt). Die Liste kommt aus den Dateien des Spiels, die Seltenheit von Exophase. XEXRecomp-Spiele schreiben ihre Erfolge in einen Ordner `hdd` neben dem Spiel: Die **Intelligente Suche** findet sie, oder du fügst den Ordner des Spiels unter **Einstellungen > Ordner** hinzu. |
| **Xbox-360-Konsolenprofil** | **Xenia** | Das Profil einer modifizierten Xbox 360 (RGH oder JTAG) mit Aurora. Schalte unter **Einstellungen > Konsolen und Ports > Von einer Xbox 360 importieren** den FTP-Server von Aurora ein, gib die IP-Adresse der Konsole ein, klicke auf **Profile suchen** und dann auf **Erfolge importieren** (Auroras Standard-FTP-Anmeldung ist xboxftp / xboxftp). Das Profil wird in den Ordner von AW Next kopiert, auf die Konsole wird nichts geschrieben. Importiere nach dem Spielen erneut, um die neuen Erfolge zu bekommen. Ein von Hand kopiertes Profil geht auch: die Datei mit der Profil-ID als Namen in `Hdd1:\Content\<profile id>\FFFE07D1\00010000\`, deren Ordner du unter **Einstellungen > Ordner** hinzufügst. |
| **Modifizierte Nintendo Switch** | **TrophyNX / Greeny** | Spiele, die [TrophyNX](https://github.com/Imp3r1us/TrophyNX) oder [Greeny](https://github.com/JhondyDario/Greeny) auf der Konsole verfolgt. Füge die SD-Karte oder eine Kopie ihres Ordners `switch/TrophyNX` oder `config/greeny` unter **Einstellungen > Ordner** hinzu, oder kopiere sie über dein Heimnetz mit **Einstellungen > Konsolen und Ports > Von einer Nintendo Switch importieren**. Auf die Karte und die Konsole wird nichts geschrieben. Ein Spiel, das beide verfolgen, erscheint als zwei Karten. |
| **Auf PC portierte PS4-Spiele** | **PS4 Recomp** | Bloodborne, die Uncharted-Sammlung, God of War III Remastered, MediEvil, Ratchet & Clank (ReCasted), Crash Team Racing Nitro-Fueled und viele andere, auch von Quiver Launcher installierte Ports. Die Trophäenliste kommt aus dem Dump des Originalspiels, auf den der Port zeigt. |
| **Auf PC portierte PS3-Spiele** | **PS3 Recomp** | Ports mit ps3recomp und RACiT sowie RecompLauncher-Ports wie Vajra (*Asura's Wrath*) und Ports, die ihre Trophäen in `userdata/trophies` ablegen, etwa God of War Collection PC (eine Karte pro Spiel). Die Trophäenliste kommt aus deiner eigenen Kopie des Spiels (Ordner `PS3_GAME` oder entschlüsselte `.iso`). |
| **Auf PC portierte PS5-Spiele** | **PS5 Recomp** | AnyPS5- und AnyKyty-Ports wie Astro's Playroom (PlayroomNative) und Astro Bot (AstroHybrid). Sie schreiben ihre Erfolge in einen Ordner `_trophy` neben dem Ordner `app0` des Spiels, und die Trophäenliste kommt aus dem Spiel selbst. Die **Intelligente Suche** findet diese Ports, oder du fügst den Ordner des Ports unter **Einstellungen > Ordner** hinzu. Demon's Souls PC speichert derzeit keine Trophäen und erscheint deshalb nicht. |
| **Dead Space 2 MarkerPatch, Alice: Madness Returns MadnessPatch** | **Spiel-Fixes und Ports**, **MadnessPatch** | Eine Steam-Kopie mit dem Mod wird von selbst gefunden. Solange `AchievementSupport` des Mods aus ist, wird nichts gelesen. |
| **PC-Ports** | **PC Ports** | *Link's Awakening DX HD* (LADXHD Updated) und neu kompilierte Ports wie *Twilight Princess* (Dusklight), *Super Mario 64* (Ghostship), *Diddy Kong Racing* (DKR-R), *Super Mario Bros. Remastered*, *Super Mario Sunshine* (SMS Launcher), *inFAMOUS Second Son* (ISS-Port), *inFAMOUS First Light* (IFL-Port), *Shadow of the Colossus* (SOTC-Port), *The Last Guardian* (TLG-Port), *Demon's Souls* (Regaliant), *Super Mario All-Stars*, *Road Rash 64 Recompiled*, *F-Zero X* (G-Diffuser) und *Pikmin* 1 und 2 (Open Nectar), *Breath of the Wild* (Savage Wind), *Super Mario Galaxy* 1 und 2 (SuperNova und Nebula). Ghostship, Super Mario All-Stars, G-Diffuser und Open Nectar speichern neben dem Spiel: Füge ihren Ordner hinzu oder lass die Intelligente Suche sie finden. Für PC neu kompilierte Switch-Spiele wie *Tears of the Kingdom* und *Super Mario Odyssey* zeigen die Erfolgsliste von [TrophyNX](https://github.com/Imp3r1us/TrophyNX), gelesen aus ihrem Spielstand. Hat ein Port auch eigene Erfolge, klicke mit der rechten Maustaste auf das Spiel und wähle unter **Spieleinstellungen > Erfolgsliste**, welche angezeigt werden. |
| **Games for Windows LIVE** | **XLiveLessNess** (unter Quelle) | XLiveLessNess-Installationen, DLC eingeschlossen. |
| **FINAL FANTASY VII (2013)** | keiner | Wird in Documents von selbst gefunden. |
| **Gesehene Erfolge merken** | **Bibliotheksgedächtnis** | Behält ein Spiel in der Liste, wenn sein Spielstand weg ist, mit den Erfolgen, die AW Next gesehen hat. |
| **Von Hand hinzugefügte Spiele** | keiner | Ein Spiel, das per Titel und ausführbarer Datei hinzugefügt wurde. Siehe [Erweiterte Werkzeuge](advanced.md#add-a-game-manually). |

## Listen eines Begleitprogramms {#lists-from-a-companion-program}

Für Autoren von Werkzeugen, die ein Spiel verfolgen, das AW Next nicht lesen kann. Schreibe die Freischaltungen wie RUNE in einen Ordner mit einer eigenen Nummer, etwa `C:\Users\Public\Documents\Steam\RUNE\1201707`, und lege die Erfolgsliste als `aw-achievements.json` daneben. AW Next zeigt das Spiel und meldet seine Freischaltungen.

`aw-achievements.json`, dann `achievements.ini`:

```json
{
  "name": "My Game",
  "appid": "1201707",
  "img": { "header": "https://example.com/header.jpg", "background": "", "portrait": "", "icon": "art/icon.png" },
  "achievement": {
    "list": [
      { "name": "first_steps", "displayName": "First steps", "description": "Leave the cave", "hidden": 0, "icon": "art/first.png", "type": "B" }
    ]
  }
}
```

```ini
[first_steps]
Achieved=1
UnlockTime=1766300000
```

`name`, `appid` (dieselbe Nummer wie der Ordner) und mindestens ein Erfolg sind Pflicht. Jeder `name` der Liste entspricht einem Abschnitt von `achievements.ini`. `type` ist optional: P, G, S oder B für Platin, Gold, Silber oder Bronze. Bilder sind Webadressen oder Dateien in diesem Ordner. AW Next ändert die Liste nie und sucht die Nummer nie bei Steam.

## Steam-Metadaten ohne API-Schlüssel {#steam-metadata-without-an-api-key}

AW Next braucht für Erfolgslisten weder einen Steam-Web-API-Schlüssel noch ein Steam-Konto. Sie kommen aus öffentlichen Quellen (zuerst Steams öffentlicher Endpunkt, dann die Steam-Community-Seite, dann SteamHunters), in deiner Sprache, und werden in `%APPDATA%\Achievement Watcher Next\steam_cache\schema` gespeichert; schon gesehene Spiele funktionieren also offline.

Ein vom Entwickler zurückgezogener Erfolg zählt nur, wenn du ihn erhalten hast, wie bei Steam. DLC-Erfolge zeigen den Namen ihres DLCs unter dem Titel.

Ein Spiel-Update kann Erfolge hinzufügen, ohne es anzukündigen, deshalb prüft sich eine gespeicherte Liste alle 3 Tage neu. Um sofort zu prüfen, nutze **Einstellungen > Erweitert > Erfolgslisten erneut prüfen**. **Automatische Aktualisierungen der Erfolgsdaten** an derselben Stelle schaltet die automatische Prüfung ab; die Schaltfläche funktioniert weiterhin.

## Quellen, die du nicht siehst {#sources-you-do-not-see}

Im Modus **Einfach** blendet **Einstellungen > Quelle** einige selten genutzte Zeilen aus (GreenLuma, LumaPlay, die Emulatoren von Nemirtingas, Goldberg SocialClub), solange kein Spiel deiner Bibliothek von ihnen stammt. Sie kehren zurück, sobald sie gebraucht werden, und **Erweitert** zeigt immer alle.

---

*Einrichtung je nach Quelle: [Goldberg / GBE](emulator-setup.md) · [Uplay R2](uplay-r2.md) · [Game Health](game-health.md)*

<div align="center">

[← Dokumentation](README.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
