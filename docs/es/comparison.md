---
title: "Cómo se compara AW Next"
description: "En qué se diferencia Achievement Watcher Next de Achievement Watcher 2.x y de la aplicación Achievements, función por función."
---

# Cómo se compara AW Next

Achievement Watcher Next continúa [Achievement Watcher](https://github.com/xan105/Achievement-Watcher),
de Xan105, que ya no se mantiene. Esta página lo pone junto a las demás herramientas que muestran los
logros de los juegos de tu PC, emulados incluidos. Cada proyecto se comprobó en su propia página el
30 de noviembre de 2026.

| | **AW Next** | [Achievements](https://github.com/PSerban93/Achievements) | [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier) | [Sentinel](https://github.com/RemakeCode/sentinel) | [Achievement Watcher](https://github.com/darktakayanagi/Achievement-Watcher) |
|---|:---:|:---:|:---:|:---:|:---:|
| Funciona en | Windows, Linux | Windows | Windows, Linux | Linux | Windows |
| Estado | Activo (3.12.9) | Activo (1.3.3) | Activo (1.9.48) | Activo (2.2.0) | Archivado (última 2.0.32, enero de 2026) |
| Precio, licencia | Gratis, LGPL-3.0 | Gratis, MIT | Gratis, sin licencia publicada | Gratis, MIT | Gratis, LGPL-3.0 |
| Steam | ✅ | ✅ | ✅ | ❌ | ✅ |
| GOG, Epic, Ubisoft, EA, Xbox PC | ✅ y Rockstar | ✅ | ❌ | ❌ | ⚠️ Versiones antiguas de algunos |
| Partidas de emuladores de Steam (Goldberg, GBE, CODEX, RUNE...) | ✅ | ✅ | ❌ | ⚠️ Goldberg/GSE, CODEX, RUNE, Uplay R2 | ✅ |
| Emuladores de consola (RPCS3, ShadPS4, KytyPS5, Xenia) | ✅ | ✅ | ❌ | ❌ | ⚠️ RPCS3 |
| Ports recompilados de juegos de consola | ✅ | ✅ | ❌ | ❌ | ❌ |
| RetroAchievements | ✅ | ✅ | ✅ | ❌ | ❌ |
| Repara una configuración de emulador rota | ✅ Game Health | ⚠️ Ejecuta los scripts de Achievement Enabler | ❌ | ⚠️ Configuración aproximada | ❌ |
| Ventana emergente sobre el juego | ✅ Elige sola entre ventana emergente y notificación de Windows | ✅ | ✅ No en pantalla completa exclusiva | ✅ | ✅ |
| Diseñar y compartir ventanas emergentes | ✅ Diseñador y galería | ✅ Temas y presets | ✅ Temas compartibles | ❌ | ❌ |
| Captura al desbloquear | ✅ | ✅ | ✅ | ❌ | ✅ |
| Videoclip al desbloquear | ✅ 10 a 60 s | ✅ 10 a 30 s | ❌ | ❌ | ❌ |
| Lista de logros sobre el juego | ✅ | ✅ | ⚠️ Una ventana para software de streaming | ⚠️ En el modo Juego de Steam | ❌ |
| Mando | ✅ | ✅ | ❌ | ⚠️ En el modo Juego de Steam | ❌ |
| Overlay para streaming (OBS) | ✅ Fuente de navegador | ❌ | ✅ Ventana de streaming | ❌ | ⚠️ Websocket |
| Steam Deck | ⚠️ Plugin de Decky, aún sin probar en un Deck real | ❌ | ❌ | ✅ Plugin de Decky | ❌ |

<sub>✅ compatible y documentado · ⚠️ en parte, o de otra forma · ❌ no disponible, o no documentado por
el proyecto. Las versiones y funciones salen del README y de las versiones de GitHub de cada proyecto
el 30 de noviembre de 2026; estos proyectos cambian rápido, así que un ❌ puede estar desfasado.</sub>

## Notas sobre cada uno {#notes-on-each}

**Achievements**, de PSerban93, lee casi las mismas fuentes que AW Next en Windows, graba clips y tiene
su propio overlay, temas y copias de seguridad. Partes de AW Next vienen de él, bajo su licencia MIT
(consulta [NOTICE](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/NOTICE)).

**Steam Achievement Notifier** (SAN) muestra ventanas emergentes personalizables para juegos de Steam
y RetroAchievements, en Windows y Linux. No lee partidas de emuladores. AW Next puede importar temas de
SAN: consulta [Presets](presets.md#import-a-theme-from-steam-achievement-notifier).

**Sentinel** es una app ligera de Linux para juegos de Steam emulados, con paquetes para las
principales distribuciones y un plugin de Decky para el Steam Deck.

**Achievement Watcher** es el origen de AW Next. El original de Xan105 se quedó en la 1.6.8 en 2022, y
la continuación 2.x de darktakayanagi se archivó en octubre de 2026.

## Otras herramientas {#other-tools}

Salen en las mismas búsquedas, pero hacen otra cosa.

- [Playnite Achievements](https://github.com/justin-delano/PlayniteAchievements) y
  [SuccessStory](https://github.com/Lacro59/playnite-successstory-plugin) son extensiones del lanzador
  Playnite. Muestran en Playnite los logros de tus cuentas (Steam, GOG, Epic, Xbox y otras),
  RetroAchievements y algunos emuladores de consola, pero no partidas de emuladores de Steam. AW Next
  tiene su propia extensión de Playnite, que muestra allí los datos de AW Next.
- [Hydra](https://github.com/hydralauncher/hydra) es un lanzador que descarga juegos y sigue los
  logros y el tiempo de juego de lo que abres con él. AW Next no descarga juegos.
- [Steam Achievement Manager](https://github.com/gibbed/SteamAchievementManager) desbloquea y
  reinicia logros de tu cuenta de Steam. Necesita Steam abierto y con sesión iniciada. AW Next solo
  muestra y anuncia logros.
- [Exophase](https://www.exophase.com/) y [TrueAchievements](https://www.trueachievements.com/) son
  sitios web que siguen los logros de tus cuentas en línea (Steam, Xbox, PlayStation y otras) y te
  comparan con otros jugadores. Son gratis con una opción de pago, y no ven los desbloqueos que nunca
  llegan a una cuenta.
- [Lymalink](https://github.com/Morsomus/Lymalink) es una herramienta nueva para Windows y Linux que
  lee partidas de emuladores de Steam y GOG. Sigue en beta (0.11.0).

## En resumen {#in-short}

Elige **AW Next** para una biblioteca que mezcla tiendas, juegos emulados y emuladores de consola, en
Windows o Linux, con reparaciones para una configuración que no registra nada. **Achievements** es la
alternativa más cercana en Windows. **Steam Achievement Notifier** encaja si quieres ventanas
emergentes cuidadas solo para juegos de Steam. **Sentinel** encaja en un PC con Linux o un Steam Deck
con juegos de Steam emulados.

---

<div align="center">

[← Documentación](README.md) · [Página del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
