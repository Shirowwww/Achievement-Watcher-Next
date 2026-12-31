---
title: "Documentación"
description: "Guías para instalar, configurar y reparar Achievement Watcher Next: fuentes, notificaciones, presets, overlay y solución de problemas."
permalink: /es/README.html
---

<div align="center">

# Documentación de AW Next

Guías para la configuración, el uso diario y el mantenimiento.

[Inicio](../index.html) · [Descargar](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest) · [Galería de presets](../gallery/) · [Galería de temas](../gallery/themes/) · [Registro de cambios](../changelog.md) · [Seguridad](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md) · [Informar de un problema](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) · [Discord](https://discord.gg/DjTMrDsXTh)

<picture><source srcset="../assets/shot/home-800.webp 800w, ../assets/shot/home-1280.webp 1280w, ../assets/shot/home-1920.webp 1920w, ../assets/shot/home.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/home.png" width="800" height="493" alt="La biblioteca de AW Next"></picture>

</div>

## Empieza aquí {#start-here}

Lee en orden o ve a lo que necesites. Cada página termina con un enlace a la siguiente.

| # | Guía | Qué cubre |
|---|---|---|
| 1 | [Primeros pasos](getting-started.md) | Instalación, primer inicio, Simple y Avanzado, encontrar juegos, actualizaciones |
| 2 | [Fuentes compatibles](sources.md) | Cada fuente que lee AW Next, las cuentas y lo que necesita cada una |
| 3 | [Notificaciones](notifications.md) | Cómo aparecen los logros, sonidos, posición, capturas |
| 4 | [Presets de notificación](presets.md) | El aspecto de la ventana, diseñar la tuya, compartir archivos `.awpreset` |
| 5 | [Overlay](overlay.md) | La lista de logros en el juego: búsqueda, filtros, rareza |
| 6 | [Mando](controller.md) | Usar la aplicación y el overlay con un mando |
| 7 | [Game Health](game-health.md) | El informe de cada juego y sus reparaciones guiadas |
| 8 | [Solución de problemas](troubleshooting.md) | Juegos que faltan, progreso, notificaciones y tiempo de juego |

## Cuando lo necesites {#when-you-need-it}

| Guía | Qué cubre |
|---|---|
| [Preguntas frecuentes](faq.md) | Respuestas cortas a las preguntas habituales |
| [Linux y Steam Deck](linux.md) | El AppImage, los escritorios, el atajo del overlay, Steam, Proton y los lanzadores |
| [Herramientas avanzadas](advanced.md) | Mantenimiento, vaciar cachés, restablecimientos, juegos manuales, diagnóstico |
| [Configuración de Goldberg / GBE](emulator-setup.md) | Comprobar o reparar un juego de Steam emulado |
| [Configuración de Uplay, R1 y R2](uplay-r2.md) | Lo mismo para los juegos de Ubisoft |
| [Popups de GOG, Ubisoft, EA y Xbox](../store-achievement-popups.md) | Popups para juegos de tiendas distintas de Steam, y lo que necesita cada una |
| [Extensión de Playnite](../playnite.md) | Logros en Playnite para cada juego que sigue AW Next |
| [Comparación](comparison.md) | En qué se diferencia AW Next de Achievement Watcher 2.x y de Achievements |
| [Galerías de la comunidad](community-galleries.md) | Presets y temas de otras personas, y compartir los tuyos |

Con la aplicación abierta, **Ajustes > Ayuda** es la referencia más rápida: usa tu propio atajo, tu mando y tus ajustes de notificación. **Ajustes > Novedades** muestra los cambios de cada versión.

## Referencia para desarrolladores {#developer-reference}

Para quienes contribuyen y para quien compila AW Next desde el código.

| Tema | Referencia |
|---|---|
| Contribuir, ramas, pruebas, estilo de commits | [CONTRIBUTING.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/CONTRIBUTING.md) |
| Entorno de desarrollo, ejecución, empaquetado | [BUILD.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/BUILD.md) |
| Límites entre la aplicación, el renderizador y el Watchdog; el contrato de los parsers | [Arquitectura](../architecture.md) |
| Formatos de archivo de Goldberg / GBE, detección, reglas de reparación | [Referencia de Goldberg / GBE](../goldberg-gbe.md) |
| Cómo se identifican, reparan y leen los juegos Uplay R1/R2 | [Referencia de Uplay R1/R2](../uplay-reference.md) |
| Versiones, publicación, CI, validación de las actualizaciones | [Flujo de publicación](../RELEASE_WORKFLOW.md) |
| El instalador, el desinstalador y el actualizador | [Instalador, desinstalador y actualizaciones](../INSTALLER_AND_UPDATES.md) |
| Traducción, formato Intl, enrutado de enlaces, el linter de idiomas | [Localización](../localization.md) |
| Archivos de idioma y paridad de claves | [app/locale/README.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/app/locale/README.md) |
| El archivo de tema portable y sus versiones | [Formato .awtheme](../awtheme-format.md) |

## Dónde están tus datos {#where-your-data-lives}

Todo lo que escribe AW Next está en **`%APPDATA%\Achievement Watcher Next`** (`~/.config/Achievement Watcher Next` en Linux, con la misma estructura). Las rutas de abajo parten de ahí. Actualizar lo conserva todo.

| Qué | Dónde |
|---|---|
| Ajustes, índices y bases de datos | `cfg\` (`options.ini` es el archivo de ajustes) |
| Registros | `logs\` |
| Presets creados o importados, y sus imágenes | `presets\Users Presets\`, `presets\images\` |
| Sonidos añadidos | `sounds\` |
| Temas guardados o importados, y sus imágenes | `theme-packs\`, `theme-images\` |
| Un tema de hoja de estilos que dejaste tú | `themes\` |
| Copias de los logros, y las hechas antes de una reparación de GBE | `backups\achievements\`, `backups\gbe\` |
| Portadas e iconos de juegos | `covers\`, `gameIcons\` |
| Capturas | `Pictures\Achievement Watcher Next` (o la carpeta que elegiste) |
| Cuentas conectadas, cifradas | `steam_session.enc`, `epic_tokens.enc` y los archivos `*-auth.json` de `cfg\` |
| **Se puede volver a descargar:** listas de logros, iconos y rareza | `steam_cache\`, `uplay_cache\` |
| **Se puede volver a descargar:** herramientas y resultados de análisis de carpetas | `cache\` (salvo `cache\uplayR2`, que contiene una DLL que aportaste) |
| Partidas de GBE Fork (las escribe el emulador) | `%APPDATA%\GSE Saves` |
| Partidas de Goldberg clásico (igual) | `%APPDATA%\Goldberg SteamEmu Saves` |

**Ajustes > Avanzado > Vaciar cachés** vacía las dos filas «se puede volver a descargar» y nada más. Copia las demás carpetas antes de reinstalar.

### Lo que sale de este PC {#what-leaves-this-pc}

AW Next no tiene estadísticas de uso, ni telemetría, ni cuenta propia. Solo envía las consultas que necesita y guarda cada respuesta para que la biblioteca funcione sin conexión.

| Pide | A | Con |
|---|---|---|
| Listas de logros, iconos, rareza mundial | Los puntos de acceso públicos de Steam, la página de Steam Community, SteamHunters, Exophase | El AppID de un juego y el idioma de la interfaz |
| Portadas y logotipos | El CDN de Steam, SteamDB, SteamGridDB | El AppID o el título de un juego |
| Comprobación y descarga de actualizaciones | El canal de versiones de GitHub | Nada más que la petición |
| Herramientas de reparación, cuando ejecutas una reparación | Los proyectos GBE Fork, Steamless, API-bypass y CrakFiles | Nada más que la petición |
| Tu biblioteca y tus logros, **solo si conectas una cuenta** | Steam, Epic, Xbox Network, PlayStation Network, EA o Rockstar Games | La sesión de la cuenta; para los logros de Steam, el Steam ID público |
| Tu biblioteca y tus logros de RetroAchievements, **solo si la conectas** | retroachievements.org | Tu nombre de usuario y tu clave Web API, guardados cifrados en este PC |
| Los trofeos de tu propia PS3 o PS4, **solo si los importas** | La consola, por FTP en tu red doméstica | Nada sale de tu red |
| Presets y temas de la comunidad, **solo si abres la galería o publicas en ella** | El servicio de galería, `aw-gallery.shirow.dedyn.io` | La petición de la lista; un archivo solo cuando pulsas Publicar |

No se sube nada más: ni tu biblioteca, ni el tiempo de juego, ni tus carpetas ni tus capturas. La difusión local opcional en el puerto 8082 solo escucha en `127.0.0.1`, así que solo pueden leerla los programas de este PC.

Este sitio no usa cookies. Cuenta las páginas vistas con Cloudflare Web Analytics, que tampoco usa cookies, y carga todo lo demás desde su propio servidor. Las páginas de la galería piden su lista al servicio de galería de arriba y usan una copia guardada si no responde.
