---
title: "Goldberg-Uplay-Einrichtung, R1 und R2"
description: "Erfolge für kompatible Ubisoft-Spiele mit den Uplay-Loadern R1 und R2 einrichten und sicher reparieren."
---

# Goldberg-Uplay-Einrichtung (R1 und R2)

Manche Ubisoft-Spiele laufen über den Goldberg-Uplay-Loader statt über Ubisoft Connect. AW Next kann diesen Loader so einrichten, dass ihre Erfolge gespeichert werden. Spiele, die mit dem offiziellen Ubisoft Connect installiert wurden, fasst es nie an.

Es gibt zwei Arten von Loader: **R2** für Spiele ab etwa 2019, **R1** für ältere. AW Next erkennt, welchen ein Spiel nutzt, und repariert genau diesen.

> [!WARNING]
> Die Reparatur ändert Spieldateien. Nutze sie nur mit Spielen, die dir gehören.

## Ein Spiel reparieren {#repair-a-game}

1. Füge die Bibliothek des Spiels unter **Einstellungen > Ordner** hinzu und lass sie scannen.
2. Öffne den **Game-Health**-Bereich des Spiels und lies **Uplay-R1/R2-Einrichtung diagnostizieren**.
3. Starte **Ubisoft-Erfolgskorrektur anwenden…** und dann einmal das Spiel.

Jede Datei, die die Reparatur ändert, wird vorher unter `<game>\.aw-backups\` gesichert und zurückgespielt, wenn die Reparatur scheitert.

**Einstellungen > Ubisoft / Uplay R1/R2** (Modus Erweitert) bietet dieselben Werkzeuge für viele Spiele auf einmal:

<div align="center">
<picture><source srcset="../assets/shot/uplay-r2-panel-800.webp 800w, ../assets/shot/uplay-r2-panel-1280.webp 1280w, ../assets/shot/uplay-r2-panel.webp 1484w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/uplay-r2-panel.png" width="720" height="535" alt="Einstellungen - Ubisoft / Uplay R2"></picture><br>
<sub>Die Loader-Dateien werden geprüft, bevor ein Spiel angefasst wird</sub>
</div>

- **Neu erkannte Spiele automatisch reparieren**: derselbe Schalter wie unter Steam / GBE Fork. Standardmäßig aus.
- **Erkannte Uplay-R1/R2-Spiele reparieren**: repariert alle erkannten Spiele auf einmal, nach deiner Bestätigung.
- **DLLs importieren oder ersetzen** / **Integrierte DLLs wiederherstellen**: deinen eigenen Loader nutzen oder zu dem zurückkehren, den AW Next mitbringt. Deine Datei muss ein funktionierender Uplay-Loader des richtigen Typs sein.

## Ein unbekanntes Spiel mit seinem Steam-Release verknüpfen {#linking-an-unmapped-game-to-its-steam-release}

AW Next nutzt das Steam-Release eines Ubisoft-Spiels, um seine Erfolge zu benennen, und findet es bei den meisten Spielen selbst. Wenn nicht, klicke mit rechts auf das Spiel und wähle **Spiel identifizieren (Steam-AppID)**. Eine Zuordnung, die sich nicht bestätigen lässt, wird abgelehnt, denn eine falsche gäbe dem Spiel die Liste eines anderen Spiels. Die Erfolgsseite des Spiels einmal in Ubisoft Connect zu öffnen, kann bei manchen Titeln helfen, etwa Brawlhalla oder The Crew 2.

## Ein Spiel, das nie nach einem Erfolg fragt {#a-game-that-never-asks-for-an-achievement}

Manche Spiele (zum Beispiel Avatar: Frontiers of Pandora) halten sich für abgemeldet und fragen nie nach Erfolgen; es wird nichts gespeichert, obwohl die Einrichtung richtig aussieht. Wenn Game Health das erkennt, bietet es **Erfolge offline aktivieren** an. Das legt einen Platzhalter-Schlüssel neben das Spiel: Kein Konto ist beteiligt, und nichts wird irgendwohin gesendet. Er wird nie von selbst hinzugefügt, weil er manche Spiele stören kann.

**Starte das Spiel nach dem Einschalten einmal.** **Erfolge offline abschalten** entfernt den Schlüssel wieder. Das gilt nur für R2-Loader.

## Der Erfolgs-Proxy {#the-achievement-proxy}

Manche Releases vertragen die Ubisoft-Reparatur nicht: eine RELOADED-Kopie, deren Uplay-Loader jeden Aufruf nur an den Crack weiterreicht, ein Spiel, das die Signatur seines Loaders prüft, oder eine Einrichtung, die die Reparatur kaputt zurücklässt. Für diese Fälle kann AW Next einen Erfolgs-Proxy einrichten, der auf Mofis [Ubisoft_Ach_Hub](https://github.com/Mofi317/Ubisoft_Ach_Hub) beruht. Der eigene Loader des Spiels läuft weiter: Der Proxy steht davor und kopiert jeden Erfolg, den das Spiel vergibt, dorthin, wo AW Next ihn liest.

1. Schalte **Einstellungen > Ubisoft / Uplay R1/R2 > Erfolgs-Proxy** ein. Standardmäßig ist er aus.
2. Öffne den **Game-Health**-Bereich des Spiels und wähle **Erfolgs-Proxy einrichten**. AW Next wählt die passende Version für das Spiel und lädt sie einmal herunter.
3. Starte das Spiel und schalte einen Erfolg frei.

**Erfolgs-Proxy entfernen**, in Game Health oder im Menü des Spiels, legt die Originaldateien unverändert zurück. Startet das Spiel mit dem Proxy nicht mehr, entferne ihn.

## Erfolge bleiben bei 0 % {#achievements-remain-at-0}

- Starte **Uplay-R1/R2-Einrichtung diagnostizieren** nach einem Spiel-Update erneut, denn Updates machen die Reparatur oft rückgängig.
- Lass das **Diagnoseprotokoll** unter **Einstellungen > Ubisoft / Uplay R1/R2** eingeschaltet (Standard). Der Loader schreibt dann `upc_r2.log` (oder `upc_r1.log`) neben seine DLL, und Game Health liest daraus, was das Spiel angefragt hat.
- Sieh in `%APPDATA%\Achievement Watcher Next\logs\parser.log` nach.

Entfernt dein Virenscanner eine Loader-Datei, meldet Game Health das und bietet an, den Ordner zuzulassen und die Dateien zurückzulegen. Siehe [die Emulator-Dateien werden gemeldet](troubleshooting.md#the-emulator-files-are-flagged).

Die technischen Details stehen in der [Uplay-R1/R2-Referenz](../uplay-reference.md).

<div align="center">

[← Dokumentation](README.md) · [Fehlerbehebung](troubleshooting.md) · [Projektseite](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
