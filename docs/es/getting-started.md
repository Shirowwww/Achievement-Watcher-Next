---
title: "Primeros pasos"
description: "Instala Achievement Watcher Next, sigue la guía del primer inicio, elige entre Simple y Avanzado, encuentra tus juegos y mantén la aplicación actualizada."
---

# Primeros pasos

Instala AW Next, responde a la guía del primer inicio y tus juegos aparecerán con sus logros.

AW Next funciona en Windows 10 y 11 y en Linux (x64). En Linux, instala el AppImage como explica [Linux y Steam Deck](linux.md) y vuelve aquí: todo lo que sigue sirve igual, con `~/.config/Achievement Watcher Next` en lugar de `%APPDATA%\Achievement Watcher Next`.

## Instalación {#install}

En Windows:

1. Descarga `Achievement.Watcher.Setup.<version>.exe` desde la [última versión](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest). Para guardar los datos junto a la aplicación, usa en su lugar `Achievement.Watcher.Portable.<version>.zip`.
2. Ejecuta el instalador y abre AW Next desde el menú Inicio.

En Linux (x64, beta):

1. Descarga `Achievement.Watcher.<version>.AppImage` desde la misma versión.
2. Hazlo ejecutable con `chmod +x` y ejecútalo. Necesita FUSE 2: `libfuse2t64` en Ubuntu 24.04.

Tus datos están aquí:

| Sistema | Carpeta |
|---|---|
| Windows | `%APPDATA%\Achievement Watcher Next` (la versión portable usa una carpeta `data` junto a la aplicación) |
| Linux | `~/.config/Achievement Watcher Next` |

> [!WARNING]
> El instalador está firmado con el certificado propio del proyecto (`CN=Shirow`), no con uno comercial, así que Windows SmartScreen puede pedirte confirmación. Consulta [Aviso del antivirus o de SmartScreen](troubleshooting.md#antivirus-or-smartscreen-warning).

## Primer inicio {#first-launch}

Una guía del primer inicio hace unas pocas preguntas en seis pasos.

<div align="center">
<picture><source srcset="../assets/shot/onboarding-dialog-800.webp 800w, ../assets/shot/onboarding-dialog-1280.webp 1280w, ../assets/shot/onboarding-dialog-1920.webp 1920w, ../assets/shot/onboarding-dialog.webp 2204w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-dialog.png" width="720" height="474" alt="Guía del primer inicio: elección del idioma y de la interfaz Simple o Avanzada"></picture><br>
<sub>El primer paso: el idioma y la interfaz Simple o Avanzada</sub>
</div>

1. **Básico**: el idioma (de la interfaz y de los datos de los juegos) y la interfaz, Simple o Avanzada (ver abajo).
2. **Perfil**: el nombre que aparece en la cabecera, un avatar opcional y tu cuenta principal de Steam.
3. **Juegos**: lo que AW Next encontró en este PC. Añade una carpeta solo si falta algo.
4. **Fuentes**: inicios de sesión opcionales. Puedes saltarlos y conectarte más tarde en **Ajustes > Cuentas**. Todo lo instalado ya se lee, así que **Ajustar fuentes** queda plegado.
5. **Aspecto y avisos**: el tema y cómo aparecen los logros, con un botón **Probar notificación**.
6. **Listo**: un resumen con un botón **Cambiar** para cada elección.

<div align="center">
<picture><source srcset="../assets/shot/onboarding-ready-dialog-800.webp 800w, ../assets/shot/onboarding-ready-dialog-1280.webp 1280w, ../assets/shot/onboarding-ready-dialog-1920.webp 1920w, ../assets/shot/onboarding-ready-dialog.webp 2204w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-ready-dialog.png" width="720" height="474" alt="El último paso de la guía del primer inicio, con el resumen y las tarjetas Conviene saber" loading="lazy" decoding="async"></picture><br>
<sub>El último paso: cada elección con su botón Cambiar y después algunas funciones que conviene conocer</sub>
</div>

**Omitir configuración** guarda tus respuestas y empieza el primer análisis. **Ajustes > General** vuelve a abrir la guía.

Los inicios de sesión están en **Ajustes > Cuentas**. Cada uno es opcional y añade lo que este PC no puede ver por sí solo.

<div align="center">
<picture><source srcset="../assets/shot/accounts-panel-800.webp 800w, ../assets/shot/accounts-panel-1280.webp 1280w, ../assets/shot/accounts-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/accounts-panel.png" width="720" height="528" alt="Ajustes, Cuentas: Steam, Epic Games, Xbox PC, RetroAchievements, PlayStation, Rockstar Games y EA, cada uno en su propia fila" loading="lazy" decoding="async"></picture><br>
<sub>Todos los inicios de sesión en una sola página, cada uno opcional</sub>
</div>

## Simple y Avanzado {#simple-and-advanced}

El control **Interfaz**, en la parte superior de **Ajustes**, cambia entre los dos cuando quieras.

<div align="center">
<picture><source srcset="../assets/shot/settings-panel-800.webp 800w, ../assets/shot/settings-panel-1280.webp 1280w, ../assets/shot/settings-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/settings-panel.png" width="720" height="528" alt="Ajustes de AW Next" loading="lazy" decoding="async"></picture><br>
<sub>El control Interfaz está junto al título del panel; el campo de búsqueda recorre todas las pestañas</sub>
</div>

- **Simple** muestra las pestañas del día a día: General, Apariencia, Mando, Notificación, Presets de notificación, Capturas, Fuente, Cuentas, Consolas y ports, Carpetas, Ayuda y Novedades.
- **Avanzado** añade las pestañas **Steam / GBE Fork**, **Ubisoft / Uplay R1/R2** y **Avanzado**, y más opciones en las demás.

Simple solo oculta controles. El seguimiento, los análisis y las notificaciones funcionan igual, y tus valores siguen ahí cuando vuelves. Game Health da un veredicto corto en Simple y los archivos y cifras exactos en Avanzado. Una instalación existente pasa a Avanzado.

### Búsqueda, ayuda y novedades {#search-help-and-whats-new}

- El campo de búsqueda en la parte superior de **Ajustes** busca en todas las pestañas a la vez. `Ctrl+F` lleva a él, `Esc` lo borra.
- **Ajustes > Ayuda** responde a las preguntas habituales con tu propio atajo, tu mando y tus notificaciones.
- **Novedades**, a su lado, muestra las notas de cada versión.

<div align="center">
<picture><source srcset="../assets/shot/whats-new-800.webp 800w, ../assets/shot/whats-new-1280.webp 1280w, ../assets/shot/whats-new-1920.webp 1920w, ../assets/shot/whats-new.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/whats-new.png" width="800" height="493" alt="Ajustes, Novedades: una lista de versiones a la izquierda y las notas de la versión elegida a la derecha, con un campo de búsqueda y un interruptor Estable o Con nightlies" loading="lazy" decoding="async"></picture><br>
<sub>Novedades: elige una versión o busca en las notas</sub>
</div>

## La biblioteca {#the-library}

**Ajustes > Fuente** muestra de dónde salen los logros; el escudo marca las plataformas oficiales. Consulta [Fuentes compatibles](sources.md).

### Vistas y recuadros {#views-and-tiles}

El selector entre la búsqueda y el botón `+` ofrece seis vistas: tarjetas grandes, portadas verticales, una versión compacta de cada una, una lista y una tabla de detalles con el tiempo de juego y la última sesión.

<div align="center">
<picture><source srcset="../assets/shot/library-views-800.webp 800w, ../assets/shot/library-views-1280.webp 1280w, ../assets/shot/library-views-1920.webp 1920w, ../assets/shot/library-views.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/library-views.png" width="800" height="493" alt="La vista Detalles de la biblioteca con el último logro, la última sesión y el tiempo de juego" loading="lazy" decoding="async"></picture><br>
<sub>La vista Detalles: último logro, última sesión y tiempo de juego de cada juego</sub>
</div>

**Ajustes > Apariencia > Recuadros de la biblioteca** fija:

- el tamaño y la separación de los recuadros;
- qué muestra cada uno (nombre, barra de progreso, icono de plataforma, punto de estado, botones);
- **Iconos sobre la ilustración**: lleva el icono de plataforma, el punto de estado y la marca de propiedad a la carátula, siempre o solo en el recuadro bajo el ratón;
- **Etiqueta «Sin logros»**: para un juego sin logros, escribe esas palabras en el recuadro o lo deja vacío;
- **Juegos completados**: un halo platino alrededor de los juegos al 100 %.

### Filtrar la biblioteca {#filter-the-library}

El botón de colecciones, junto al filtro de juegos instalados, abre un menú que reduce la biblioteca: una colección, un nivel de progreso o una plataforma.

Cuando algunos juegos tienen un punto de estado naranja o rojo, el menú ofrece también **Requiere atención**. Muestra solo esos juegos, para que abras el [Estado del juego](game-health.md) de cada uno y lo repares. La entrada desaparece cuando todos los juegos están arreglados.

**Silenciados** muestra los juegos cuyas notificaciones has desactivado (clic derecho > **Ajustes del juego > Mostrar notificaciones**). Su recuadro lleva una campana tachada.

<div align="center">
<picture><source srcset="../assets/shot/library-filter-menu-800.webp 800w, ../assets/shot/library-filter-menu.webp 1080w" sizes="(max-width: 700px) 100vw, 420px"><img src="../screenshot/library-filter-menu.png" width="420" height="519" alt="El menú de filtro de la biblioteca: Todos los juegos, una colección Favoritos, Nueva colección, y luego los filtros de progreso (Sin empezar, En curso, Casi terminado, 100 %, 100 % juego base) y los filtros de plataforma" loading="lazy" decoding="async"></picture><br>
<sub>El menú de filtro: colecciones, progreso y plataforma</sub>
</div>

### La página de un juego {#a-games-page}

Haz clic en un juego para abrir su página. El resumen muestra sus detalles, tu tiempo de juego y botones para **Jugar**, sus logros, **Game Health** y sus ajustes.

<div align="center">
<picture><source srcset="../assets/shot/game-page-800.webp 800w, ../assets/shot/game-page-1280.webp 1280w, ../assets/shot/game-page-1920.webp 1920w, ../assets/shot/game-page.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/game-page.png" width="800" height="493" alt="La página de un juego: los botones Jugar, Logros 31 / 49, Tráiler, Portada y Game Health, la descripción del juego, tráileres y capturas, y la tarjeta del tiempo de juego" loading="lazy" decoding="async"></picture><br>
<sub>El resumen de un juego: detalles, medios y tu tiempo de juego</sub>
</div>

La lista de logros se puede buscar y filtrar: **Todos**, **Desbloqueados**, **Bloqueados** o **En curso**.

<div align="center">
<picture><source srcset="../assets/shot/game-page-achievements-800.webp 800w, ../assets/shot/game-page-achievements-1280.webp 1280w, ../assets/shot/game-page-achievements-1920.webp 1920w, ../assets/shot/game-page-achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/game-page-achievements.png" width="800" height="493" alt="La lista de logros de un juego filtrada por Bloqueados, cada logro con su icono, su descripción y el porcentaje de jugadores que lo tienen" loading="lazy" decoding="async"></picture><br>
<sub>La lista de logros, aquí solo con lo que sigue bloqueado</sub>
</div>

### Renombrar, editar, restablecer {#rename-edit-reset}

- Haz clic derecho en un juego para cambiarle el nombre, editar su tiempo de juego o añadirlo a una colección. Un nombre que elijas se mantiene en los análisis siguientes.
- Para actuar sobre varios juegos, selecciónalos con Ctrl+clic o Mayús+clic (`Esc` vacía la selección), haz clic derecho en uno y elige **Restablecer los logros de N juegos…**. Antes se hace copia de cada juego. Los juegos cuyos logros están en tu cuenta de tienda (Steam, Epic, GOG...) se omiten, y no se restablece nada mientras un juego está abierto.

### Colecciones {#collections}

Las colecciones son tus propios grupos de juegos.

1. Haz clic derecho en un juego y elige **Colecciones**.
2. Marca una colección o crea una nueva.
3. Abre el botón de colecciones, junto al filtro de juegos instalados, para mostrar una colección cada vez. Los números del perfil la siguen.

<div align="center">
<img src="../assets/shot/collections-flow.webp" width="800" height="493" alt="Crear una colección Favoritos, añadirle un juego desde su menú de clic derecho y elegirla en el menú de filtro, de modo que la biblioteca y los totales del perfil se reducen a sus juegos" loading="lazy"><br>
<sub>Crea una colección, añade juegos desde su menú de clic derecho y filtra la biblioteca con ella</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/collections-panel-800.webp 800w, ../assets/shot/collections-panel-1280.webp 1280w, ../assets/shot/collections-panel-1920.webp 1920w, ../assets/shot/collections-panel.webp 2568w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/collections-panel.png" width="800" height="279" alt="La biblioteca filtrada por una colección Favoritos, con los números del perfil contando solo sus juegos" loading="lazy" decoding="async"></picture><br>
<sub>Viendo una colección: el botón toma su icono y su color, y los totales solo cuentan sus juegos</sub>
</div>

**Editar colección…**, en el menú del botón, cambia el nombre, el color, el icono o la imagen, o borra la colección. Sus juegos siguen en la biblioteca.

<div align="center">
<picture><source srcset="../assets/shot/collection-editor.webp 860w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/collection-editor.png" width="360" height="403" alt="El editor de colecciones, con nombre, color, icono e imagen" loading="lazy" decoding="async"></picture><br>
<sub>El editor de colecciones</sub>
</div>

### Estadísticas de la biblioteca {#library-stats}

El botón redondo junto al porcentaje de compleción, en la cabecera del perfil, abre las **Estadísticas de la biblioteca**. La flecha de al lado pliega la cabecera del perfil en una sola línea.

<div align="center">
<picture><source srcset="../assets/shot/stats-overview-800.webp 800w, ../assets/shot/stats-overview-1280.webp 1280w, ../assets/shot/stats-overview.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-overview.png" width="800" height="512" alt="El panel Estadísticas de la biblioteca: compleción global, logros desbloqueados y bloqueados, media por juego y tiempo de juego" loading="lazy" decoding="async"></picture><br>
<sub>El resumen: compleción, contadores, media por juego y tiempo de juego</sub>
</div>

- **Trofeos** cuenta un platino por cada juego terminado y clasifica tus demás logros por rareza (consulta el [modo trofeos](notifications.md#trophy-mode)).
- **Juegos platino** lista lo que terminaste y cuándo.
- **Logros más raros** lista los más difíciles que tienes.
- **Trofeos de PlayStation obtenidos** cuenta los trofeos de platino, oro, plata y bronce de tus juegos de PlayStation y de los juegos vinculados a una lista de PlayStation.
- La lista **Plataforma** de arriba, visible cuando la biblioteca tiene más de una, limita todas las cifras a una plataforma.

<div align="center">
<picture><source srcset="../assets/shot/stats-trophies-800.webp 800w, ../assets/shot/stats-trophies-1280.webp 1280w, ../assets/shot/stats-trophies.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-trophies.png" width="800" height="512" alt="El número de trofeos por categoría, los juegos platino y los logros más raros" loading="lazy" decoding="async"></picture><br>
<sub>Trofeos, juegos platino y tus logros más raros</sub>
</div>

Abajo del todo, **Por plataforma** da una fila por plataforma.

<div align="center">
<picture><source srcset="../assets/shot/stats-platforms-800.webp 800w, ../assets/shot/stats-platforms-1280.webp 1280w, ../assets/shot/stats-platforms.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-platforms.png" width="800" height="512" alt="La tabla Por plataforma: juegos, juegos completados, logros desbloqueados y compleción global de cada plataforma" loading="lazy" decoding="async"></picture><br>
<sub>Juegos, juegos completados y compleción de cada plataforma</sub>
</div>

## Temas {#themes}

**Ajustes > Apariencia** colorea toda la aplicación y el overlay en el juego.

1. Elige uno de los trece temas.
2. Cambia cualquier color en el editor de debajo. Cada parte de la ventana puede llevar un color, un degradado o, en las superficies grandes, una imagen. Los cambios se ven al momento.
3. Pulsa **Guardar tema**. Deja el nombre para reemplazar ese tema o escribe otro nuevo. **Restablecer todo** deshace tus cambios.

Para compartir temas:

- **Exportar tema…** guarda un tema en un único archivo `.awtheme`. Guarda antes un tema integrado con tu propio nombre.
- **Importar tema…** muestra una vista previa antes de instalar uno. **Eliminar tema** lo quita.
- Un archivo de tema solo contiene colores e imágenes, así que no puede ejecutar nada.

Los temas de otras personas están en la [galería de temas](../gallery/themes/) (**Galería de temas** la abre), y **Publicar en la galería…** envía el tuyo; las reglas están en [Galerías de la comunidad](community-galleries.md).

## Encontrar juegos y partidas guardadas {#find-games-and-saves}

AW Next encuentra solo la mayoría de los juegos. Si falta alguno, abre **Ajustes > Carpetas**:

- **Búsqueda inteligente** busca en cada disco bibliotecas de juegos («Games», «Jeux», «Repacks», «Emulators» y las mismas palabras en otros idiomas), las carpetas que anotaron tus lanzadores (`D:\Epic Games`, `D:\XboxGames`...) y tu carpeta Descargas, donde solo conserva las carpetas que de verdad contienen un juego. Muestra lo que encontró y no añade nada sin tu permiso.
- **Añadir una carpeta de biblioteca** es para una carpeta con juegos instalados, **Añadir una carpeta** para una con partidas guardadas.
- **Generar configuraciones** hace un análisis más completo.

Si se rechaza una carpeta, elige la que contiene directamente las carpetas de partidas, las carpetas de AppID, `steam_settings` o la configuración del emulador. [Solución de problemas](troubleshooting.md#a-game-is-missing) enumera las primeras comprobaciones.

Si un juego se asoció al juego de Steam equivocado, haz clic derecho en él y elige **Definir el AppID manualmente…** (consulta [Fijar a mano el AppID de un juego](advanced.md#set-a-games-appid-by-hand)).

No hace falta ninguna clave de Steam Web API: las listas de logros salen de fuentes públicas y se quedan en tu PC, así que después la biblioteca funciona sin conexión ([cómo](sources.md#steam-metadata-without-an-api-key)).

## Notificaciones y Game Health {#notifications-and-game-health}

**Ajustes > Notificación** elige cómo aparecen los logros:

- **Automático** (por defecto): dentro del juego cuando se puede y, si no, como notificación de Windows;
- **Overlay en el juego**;
- **Notificación de Windows**;
- **Ambos**.

Si el modo No molestar de Windows las oculta mientras juegas, activa **Notificaciones prioritarias**. Consulta [Notificaciones](notifications.md).

Cuando un juego da problemas, el botón de **herramientas** de su recuadro abre **Game Health**: dice si AW Next ve el juego y sus logros, y ofrece las reparaciones que sirven (consulta [Game Health](game-health.md)).

Para volver a jugar un juego desde cero, usa [Restablecer los logros](advanced.md#reset-a-games-achievements), que antes hace copia de todo.

## Bandeja e inicio {#tray-and-startup}

Al cerrar la ventana, AW Next se queda en la bandeja del sistema y sigue atento a los logros y al tiempo de juego.

- **Ajustes > General** decide si arranca con Windows.
- Para salir, usa el menú del icono.

## Actualizaciones y datos existentes {#updates-and-existing-data}

AW Next busca versiones nuevas en GitHub, nunca durante una partida.

1. Una versión nueva se anuncia con una notificación y un botón en la barra de título.
2. Haz clic en cualquiera de los dos para ver qué cambia.
3. Elige **Actualizar ahora**, **Más tarde** u **Omitir esta versión**. No se descarga nada antes de que elijas.

Si hay un juego abierto, la instalación espera a que se cierre. **Ajustes > Buscar actualizaciones** comprueba al momento. En Linux, consulta [Actualizaciones en Linux](linux.md#updates).

### Versiones nightly {#nightly-builds}

Las nightlies (`X.Y.Z-nightly.N`) traen correcciones y novedades antes de la próxima versión, pero están menos probadas. Están en la [página de versiones de GitHub](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), marcadas como **Pre-release**, y en el canal #nightly del [servidor de Discord](https://discord.gg/DjTMrDsXTh).

**Ajustes > General > Canal de actualizaciones** cambia entre **Estable** y **Nightly**. Volver a **Estable** ofrece enseguida la última versión, y tus datos se quedan como están.

### Si vienes de una versión anterior {#coming-from-an-older-version}

Actualizar conserva todo lo que hay en `%APPDATA%\Achievement Watcher Next`. En su primer inicio, AW Next importa además una instalación anterior, sin modificarla:

| Vienes de | Se importa desde |
|---|---|
| Achievement Watcher 3.x | `%APPDATA%\Achievement Watcher 3.0` |
| Achievement Watcher 1.6.8 | `%APPDATA%\Achievement Watcher` |

Se traen los ajustes, presets, temas, portadas, tiempo de juego y copias de seguridad, y las capturas pasan a `Pictures\Achievement Watcher Next` salvo que hayas elegido otra carpeta.

### Desinstalar y cachés {#uninstall-and-caches}

- Al desinstalar, una opción (desactivada por defecto) borra también tus ajustes y datos (`--delete-app-data` en una desinstalación silenciosa).
- Si una actualización falla una y otra vez con el mismo archivo, **Ajustes > Avanzado > Vaciar cachés** borra solo archivos que se pueden volver a descargar (archivos de actualización, listas de logros e iconos de Steam y Ubisoft, herramientas de reparación de emuladores). Tus ajustes, partidas y copias de seguridad se quedan.

---

*Para ir más rápido: [Notificaciones](notifications.md) · [Game Health](game-health.md) · [Configuración de Goldberg / GBE](emulator-setup.md) · [Solución de problemas](troubleshooting.md)*

<div align="center">

[← Documentación](README.md) · [Inicio del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
