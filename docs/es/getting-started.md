---
title: "Primeros pasos"
description: "Instala Achievement Watcher Next, sigue la guía del primer inicio, elige entre Simple y Avanzado, encuentra tus juegos y mantén la aplicación actualizada."
---

# Primeros pasos

AW Next funciona en Windows 10 y 11 y en Linux (x64). En Linux, instala el AppImage como explica [Linux y Steam Deck](linux.md) y vuelve aquí: todo lo que sigue sirve igual, con `~/.config/Achievement Watcher Next` en lugar de `%APPDATA%\Achievement Watcher Next`.

## Instalación {#install}

| Paso | Windows 10 y 11 | Linux (x64, beta) |
|---|---|---|
| **Descargar** | Desde la [última versión](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest): `Achievement.Watcher.Setup.<version>.exe`, o `Achievement.Watcher.Portable.<version>.zip` para guardar los datos junto a la aplicación | Desde la misma versión: `Achievement.Watcher.<version>.AppImage` |
| **Iniciar** | Ejecuta el instalador y abre AW Next desde el menú Inicio | `chmod +x` y ejecútalo. Necesita FUSE 2: `libfuse2t64` en Ubuntu 24.04 |
| **Datos** | `%APPDATA%\Achievement Watcher Next` (la versión portable usa una carpeta `data` junto a la aplicación) | `~/.config/Achievement Watcher Next` |

> [!WARNING]
> El instalador está firmado con el certificado propio del proyecto (`CN=Shirow`), no con uno comercial, así que Windows SmartScreen puede pedirte confirmación. Consulta [Aviso del antivirus o de SmartScreen](troubleshooting.md#antivirus-or-smartscreen-warning).

## Primer inicio {#first-launch}

<div align="center">
<picture><source srcset="../assets/shot/onboarding-dialog-800.webp 800w, ../assets/shot/onboarding-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-dialog.png" width="720" height="475" alt="Guía del primer inicio: elección del idioma y de la interfaz Simple o Avanzada"></picture><br>
<sub>Seis pasos: básico, perfil, juegos, fuentes, aspecto y avisos, y un resumen final</sub>
</div>

La guía del primer inicio hace unas pocas preguntas:

- **Básico**: el idioma (de la interfaz y de los datos de los juegos) y la interfaz, Simple o Avanzada (ver abajo).
- **Perfil**: el nombre que aparece en la cabecera, un avatar opcional y tu cuenta principal de Steam.
- **Juegos**: lo que AW Next encontró en este PC. Añade una carpeta solo si falta algo.
- **Fuentes**: inicios de sesión opcionales. Puedes saltarlos y conectarte más tarde en **Ajustes → Cuentas**. Todo lo instalado ya se lee, así que **Ajustar fuentes** queda plegado.
- **Aspecto y avisos**: el tema y cómo aparecen los logros, con un botón **Probar notificación**.
- **Listo**: un resumen con un botón **Cambiar** para cada elección.

<div align="center">
<picture><source srcset="../assets/shot/onboarding-ready-dialog-800.webp 800w, ../assets/shot/onboarding-ready-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-ready-dialog.png" width="720" height="475" alt="El último paso de la guía del primer inicio, con el resumen y las tarjetas Conviene saber" loading="lazy" decoding="async"></picture><br>
<sub>El último paso: cada elección con su botón Cambiar y después algunas funciones que conviene conocer</sub>
</div>

**Omitir configuración** guarda tus respuestas y empieza el primer análisis. **Ajustes → General** vuelve a abrir la guía.

## Simple y Avanzado {#simple-and-advanced}

Cambia cuando quieras con el control **Interfaz** en la parte superior de **Ajustes**.

<div align="center">
<picture><source srcset="../assets/shot/settings-panel-800.webp 800w, ../assets/shot/settings-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/settings-panel.png" width="720" height="529" alt="Ajustes de AW Next" loading="lazy" decoding="async"></picture><br>
<sub>El control Interfaz está junto al título; el campo de búsqueda recorre todas las pestañas</sub>
</div>

- **Simple** muestra las pestañas del día a día: General, Apariencia, Mando, Notificación, Presets de notificación, Capturas, Fuente, Cuentas, Consolas y ports, Carpetas, Ayuda y Novedades.
- **Avanzado** añade las pestañas **Steam / GBE Fork**, **Ubisoft / Uplay R1/R2** y **Avanzado**, y más opciones en las demás.

Simple solo oculta controles. El seguimiento, los análisis y las notificaciones funcionan igual, y tus valores siguen ahí cuando vuelves. Game Health da un veredicto corto en Simple y los archivos y cifras exactos en Avanzado. Una instalación existente pasa a Avanzado.

El campo de búsqueda en la parte superior de **Ajustes** busca en todas las pestañas a la vez (`Ctrl+F` para ir a él, `Esc` para borrarlo). **Ajustes → Ayuda** responde a las preguntas habituales con tu propio atajo, tu mando y tus notificaciones, y **Novedades**, a su lado, muestra las notas de cada versión.

## La biblioteca {#the-library}

**Ajustes → Fuente** muestra de dónde salen los logros; el escudo marca las plataformas oficiales. Consulta [Fuentes compatibles](sources.md).

El selector entre la búsqueda y el botón `+` ofrece seis vistas: tarjetas grandes, portadas verticales, una versión compacta de cada una, una lista y una tabla de detalles con el tiempo de juego y la última sesión.

<div align="center">
<picture><source srcset="../assets/shot/library-views-800.webp 800w, ../assets/shot/library-views.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/library-views.png" width="800" height="492" alt="La vista Detalles de la biblioteca con el último logro, la última sesión y el tiempo de juego" loading="lazy" decoding="async"></picture><br>
<sub>La vista Detalles: último logro, última sesión y tiempo de juego de cada juego</sub>
</div>

**Ajustes → Apariencia → Recuadros de la biblioteca** fija el tamaño y la separación de los recuadros, y qué muestra cada uno (nombre, barra de progreso, icono de plataforma, punto de estado, botones). Para un juego sin logros, el ajuste **Etiqueta «Sin logros»** escribe esas palabras en el recuadro o lo deja vacío. **Juegos completados** pone un halo platino alrededor de los juegos al 100 %.

Haz clic derecho en un juego para cambiarle el nombre, editar su tiempo de juego o añadirlo a una colección. Un nombre que elijas se mantiene en los análisis siguientes.

Para actuar sobre varios juegos, selecciónalos con Ctrl+clic o Mayús+clic (Esc vacía la selección), haz clic derecho en uno y elige **Restablecer los logros de N juegos…**. Antes se hace copia de cada juego. Los juegos cuyos logros están en tu cuenta de tienda (Steam, Epic, GOG...) se omiten, y no se restablece nada mientras un juego está abierto.

### Colecciones {#collections}

Las colecciones son tus propios grupos de juegos. Haz clic derecho en un juego, elige **Colecciones** y marca una o crea una nueva. El botón de colecciones, junto al filtro de juegos instalados, muestra una colección cada vez, y los números del perfil la siguen.

<div align="center">
<img src="../assets/shot/collections-flow.webp" width="800" height="493" alt="Crear una colección Favoritos, añadirle un juego desde su menú de clic derecho y elegirla en el menú de filtro, de modo que la biblioteca y los totales del perfil se reducen a sus juegos" loading="lazy"><br>
<sub>Crea una colección, añade juegos desde su menú de clic derecho y filtra la biblioteca con ella</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/collections-panel-800.webp 800w, ../assets/shot/collections-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/collections-panel.png" width="800" height="289" alt="La biblioteca filtrada por una colección Favoritos, con los números del perfil contando solo sus juegos" loading="lazy" decoding="async"></picture><br>
<sub>Viendo una colección: el botón toma su icono y su color, y los totales solo cuentan sus juegos</sub>
</div>

**Editar colección…**, en el menú del botón, cambia el nombre, el color, el icono o la imagen, o borra la colección. Sus juegos siguen en la biblioteca.

<div align="center">
<picture><source srcset="../assets/shot/collection-editor.webp 550w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/collection-editor.png" width="360" height="337" alt="El editor de colecciones, con nombre, color, icono e imagen" loading="lazy" decoding="async"></picture><br>
<sub>El editor de colecciones</sub>
</div>

### Estadísticas de la biblioteca {#library-stats}

El botón redondo junto al porcentaje de compleción, en la cabecera del perfil, abre las **Estadísticas de la biblioteca**: compleción, logros desbloqueados y bloqueados, media por juego, tiempo de juego, trofeos y una fila por plataforma. La flecha de al lado pliega la cabecera del perfil en una sola línea.

<div align="center">
<picture><source srcset="../assets/shot/stats-overview-800.webp 800w, ../assets/shot/stats-overview.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-overview.png" width="800" height="514" alt="El panel Estadísticas de la biblioteca: compleción global, logros desbloqueados y bloqueados, media por juego y tiempo de juego" loading="lazy" decoding="async"></picture><br>
<sub>El resumen: compleción, contadores, media por juego y tiempo de juego</sub>
</div>

**Trofeos** cuenta un platino por cada juego terminado y clasifica tus demás logros por rareza (consulta el [modo trofeos](notifications.md#trophy-mode)). **Juegos platino** lista lo que terminaste y cuándo, y **Logros más raros** los más difíciles que tienes.

<div align="center">
<picture><source srcset="../assets/shot/stats-trophies-800.webp 800w, ../assets/shot/stats-trophies.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-trophies.png" width="800" height="514" alt="Los trofeos, los juegos platino, los logros más raros y la tabla por plataforma" loading="lazy" decoding="async"></picture><br>
<sub>Trofeos, juegos platino, logros más raros y totales por plataforma</sub>
</div>

## Temas {#themes}

**Ajustes → Apariencia** colorea toda la aplicación y el overlay en el juego. Elige uno de los trece temas y cambia cualquier color en el editor de debajo: cada parte de la ventana puede llevar un color, un degradado o, en las superficies grandes, una imagen.

Los cambios se ven al momento, pero no se guardan hasta pulsar **Guardar tema**: deja el nombre para reemplazar ese tema o escribe otro nuevo. **Restablecer todo** deshace tus cambios.

**Exportar tema…** guarda un tema en un único archivo `.awtheme` para compartirlo (guarda antes un tema integrado con tu propio nombre). **Importar tema…** muestra una vista previa antes de instalarlo, y **Eliminar tema** lo quita. Un archivo de tema solo contiene colores e imágenes, así que no puede ejecutar nada. Los temas de otras personas están en la [galería de temas](../gallery/themes/), y cómo compartir el tuyo se explica en [Galerías de la comunidad](community-galleries.md).

## Encontrar juegos y partidas guardadas {#find-games-and-saves}

AW Next encuentra solo la mayoría de los juegos. Si falta alguno, abre **Ajustes → Carpetas**:

- **Búsqueda inteligente** busca en cada disco bibliotecas de juegos («Games», «Jeux», «Repacks», «Emulators» y las mismas palabras en otros idiomas), las carpetas que anotaron tus lanzadores (`D:\Epic Games`, `D:\XboxGames`...) y tu carpeta Descargas, donde solo conserva las carpetas que de verdad contienen un juego. Muestra lo que encontró y no añade nada sin tu permiso.
- **Añadir una carpeta** vigila la carpeta que elijas.
- **Generar configuraciones** hace un análisis más completo.

Si se rechaza una carpeta, elige la que contiene directamente las carpetas de partidas, las carpetas de AppID, `steam_settings` o la configuración del emulador. [Solución de problemas](troubleshooting.md#a-game-is-missing) enumera las primeras comprobaciones. Si un juego se asoció al juego de Steam equivocado, haz clic derecho en él y elige **Definir el AppID manualmente…** (consulta [Fijar a mano el AppID de un juego](advanced.md#set-a-games-appid-by-hand)).

No hace falta ninguna clave de Steam Web API: las listas de logros salen de fuentes públicas y se quedan en tu PC, así que después la biblioteca funciona sin conexión ([cómo](sources.md#steam-metadata-without-an-api-key)).

## Notificaciones y Game Health {#notifications-and-game-health}

**Ajustes → Notificación** elige cómo aparecen los logros: **Automático** (por defecto: dentro del juego cuando se puede y, si no, como notificación de Windows), **Overlay en el juego**, **Notificación de Windows** o **Ambos**. Si el modo No molestar de Windows las oculta mientras juegas, activa **Notificaciones prioritarias**. Consulta [Notificaciones](notifications.md).

Cuando un juego da problemas, el botón de **herramientas** de su recuadro abre **Game Health**: dice si AW Next ve el juego y sus logros, y ofrece las reparaciones que sirven (consulta [Game Health](game-health.md)). Para volver a jugar un juego desde cero, usa [Restablecer los logros](advanced.md#reset-a-games-achievements), que antes hace copia de todo.

## Bandeja e inicio {#tray-and-startup}

Al cerrar la ventana, AW Next se queda en la bandeja del sistema y sigue atento a los logros y al tiempo de juego. **Ajustes → General** decide si arranca con Windows. Para salir, usa el menú del icono.

## Actualizaciones y datos existentes {#updates-and-existing-data}

AW Next busca versiones nuevas en GitHub, nunca durante una partida. Una versión nueva se anuncia con una notificación y un botón en la barra de título. Haz clic en cualquiera de los dos para ver qué cambia y elige **Actualizar ahora**, **Más tarde** u **Omitir esta versión**; no se descarga nada antes de que elijas. Si hay un juego abierto, la instalación espera a que se cierre. **Ajustes → Buscar actualizaciones** comprueba al momento. En Linux, consulta [Actualizaciones en Linux](linux.md#updates).

### Versiones nightly {#nightly-builds}

Las nightlies (`X.Y.Z-nightly.N`) traen correcciones y novedades antes de la próxima versión, pero están menos probadas. Están en la [página de versiones de GitHub](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), marcadas como **Pre-release**, y en el canal #nightly del [servidor de Discord](https://discord.gg/DjTMrDsXTh).

**Ajustes → General → Canal de actualizaciones** cambia entre **Estable** y **Nightly**. Volver a **Estable** ofrece enseguida la última versión, y tus datos se quedan como están.

Actualizar conserva todo lo que hay en `%APPDATA%\Achievement Watcher Next`. En su primer inicio, AW Next importa además una instalación anterior, sin modificarla:

| Vienes de | Se importa desde |
|---|---|
| Achievement Watcher 3.x | `%APPDATA%\Achievement Watcher 3.0` |
| Achievement Watcher 1.6.8 | `%APPDATA%\Achievement Watcher` |

Se traen los ajustes, presets, temas, portadas, tiempo de juego y copias de seguridad, y las capturas pasan a `Pictures\Achievement Watcher Next` salvo que hayas elegido otra carpeta.

Al desinstalar, una opción (desactivada por defecto) borra también tus ajustes y datos (`--delete-app-data` en una desinstalación silenciosa). Si una actualización falla una y otra vez con el mismo archivo, **Ajustes → Avanzado → Vaciar cachés** borra solo archivos que se pueden volver a descargar (archivos de actualización, listas de logros e iconos de Steam y Ubisoft, herramientas de reparación de emuladores); tus ajustes, partidas y copias de seguridad se quedan.

---

**Siguiente:** [Fuentes compatibles](sources.md): qué puede leer AW Next y qué necesita cada fuente.

*Para ir más rápido: [Notificaciones](notifications.md) · [Game Health](game-health.md) · [Configuración de Goldberg / GBE](emulator-setup.md) · [Solución de problemas](troubleshooting.md)*

<div align="center">

[← Documentación](README.md) · [Inicio del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
