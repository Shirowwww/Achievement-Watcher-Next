---
title: "FAQ del rastreador de logros"
description: "Respuestas breves sobre cuentas, fuentes, notificaciones, seguridad, copias de seguridad y plataformas compatibles de Achievement Watcher Next."
---

# Preguntas frecuentes sobre el seguimiento de logros

Respuestas cortas a las preguntas habituales, cada una con un enlace a la guía que trata el tema.

## Para empezar {#getting-set-up}

### ¿Necesito una clave de Steam Web API o una cuenta? {#do-i-need-a-steam-web-api-key-or-an-account}
No. Las listas de logros salen de fuentes públicas sin clave. Tus logros de Steam se leen de los archivos de Steam en este PC, así que un perfil privado funciona con todos los juegos jugados aquí. Las cuentas son opcionales: **Ajustes > Cuentas** conecta Steam, Epic, Xbox PC, PlayStation, EA, Rockstar Games o RetroAchievements para añadir lo que este PC no ve, como los juegos jugados en otro sitio. Las sesiones se guardan cifradas en este PC. Consulta [Cuentas conectadas](sources.md#connected-accounts).

### ¿En qué sistemas funciona? {#which-platforms-does-it-run-on}
Windows 10 y 11, y Linux (x64). No hace falta instalar nada más.

### ¿Funciona en Linux o en Steam Deck? {#does-it-run-on-linux-or-the-steam-deck}
En Linux, sí, como beta: un AppImage nativo para GNOME y KDE Plasma, con Wayland o X11. Encuentra los juegos que se ejecutan con Steam y Proton, Wine, Lutris, Heroic o Bottles, y se actualiza solo. En Steam Deck también funciona, en beta: en modo Escritorio y, con el plugin de Decky, en modo Juego. Consulta [Linux y Steam Deck](linux.md).

### ¿Es compatible con RetroAchievements? {#does-it-support-retroachievements}
Sí. Activa **RetroAchievements** en **Ajustes > Consolas y ports** y luego escribe tu nombre de usuario y tu clave Web API en **Ajustes > Cuentas**. Tus juegos llegan solos, y los logros nuevos se anuncian mientras el emulador está abierto. Consulta [RetroAchievements](sources.md#retroachievements).

### ¿Muestra los trofeos de PlayStation? {#does-it-show-playstation-trophies}
Sí. Conecta tu cuenta de PlayStation en **Ajustes > Cuentas** (inicias sesión en la página de Sony) y llegan tus juegos y trofeos, con el porcentaje de Sony para cada trofeo. La sesión dura semanas y se renueva sola. Una PS3 o PS4 con jailbreak también se puede leer por FTP desde la misma pestaña. Consulta [Cuentas conectadas](sources.md#connected-accounts).

### ¿Funciona sin conexión? {#does-it-work-offline}
Sí, para los juegos locales y todo lo que ya se vio. Los nombres, descripciones e imágenes se descargan una vez y se guardan en `%APPDATA%\Achievement Watcher Next\steam_cache` (`~/.config/Achievement Watcher Next/steam_cache` en Linux).

### ¿Pierdo algo con el modo Simple? {#do-i-lose-anything-by-choosing-simple-mode}
No. Simple oculta controles y no desactiva nada. Al volver a Avanzado reaparece cada control con su valor. Consulta [Primeros pasos](getting-started.md#simple-and-advanced).

### ¿Puede mostrar juegos que tengo pero nunca instalé, o logros de otro PC? {#can-it-show-games-i-own-but-never-installed-or-unlocks-from-another-pc}
Sí. Pon la fuente Steam en **En propiedad** y conecta tu cuenta de Steam; después activa **Añadir los juegos que posees** o **Añadir los juegos compartidos contigo a través de Familia de Steam** en **Ajustes > Cuentas**. Los dos vienen desactivados porque una biblioteca grande alarga mucho el primer análisis. Un juego sin nada en este PC se lee entonces desde tu perfil de Steam, cuyos detalles de juego deben ser públicos. Consulta [Cuentas conectadas](sources.md#connected-accounts).

## La biblioteca {#the-library}

### Falta un juego {#a-game-is-missing}
Comprueba que su fuente está activada en **Ajustes > Fuente** (o **Consolas y ports**), ejecuta la **Búsqueda inteligente** en **Ajustes > Carpetas** y desactiva **Mostrar solo los juegos instalados**. La lista completa está en [Solución de problemas](troubleshooting.md#a-game-is-missing).

### Un juego muestra «Sin logros» {#a-game-shows-no-achievements}
El juego no tiene logros. Se queda en la biblioteca, se cuenta su tiempo de juego y no entra en las estadísticas de compleción. El ajuste **Etiqueta «Sin logros»** en **Ajustes > Apariencia > Recuadros de la biblioteca** escribe esas palabras en su recuadro o lo deja vacío.

### Un juego muestra 0 % aunque he desbloqueado logros {#a-game-shows-0-although-i-have-unlocked-achievements}
AW Next encuentra la lista de logros pero ningún archivo de desbloqueos. Abre el panel [Game Health](game-health.md) del juego: nombra la pieza que falta y ofrece las reparaciones que sirven.

### Un juego añadido a mano dice «Solo tiempo de juego» {#a-game-i-added-by-hand-says-playtime-only}
AW Next cuenta su tiempo de juego, pero nada en este PC registra todavía sus logros. Aplica un arreglo de emulador o añade la carpeta donde el juego guarda sus logros. Consulta [Game Health](game-health.md#the-states).

### Una carpeta de repack o «QuickSFV» aparece como juego {#a-repack-folder-or-quicksfv-shows-up-as-a-game}
Las versiones antiguas tomaban por juegos los instaladores y herramientas de los repacks. AW Next ahora los omite. Oculta o quita una vez las entradas antiguas; no vuelven.

### Un juego añadido a Steam con LuaTools o SteamTools no muestra logros {#a-game-i-added-to-steam-with-luatools-or-steamtools-shows-no-achievements}
Ábrelo desde Steam y desbloquea algo: Steam registra el logro y AW Next lo lee sea cual sea el ajuste de Steam en **Ajustes > Fuente**. Los juegos de GreenLuma también se leen: con los juegos de Steam desactivados, solo pueden quedar ocultos los que posee tu cuenta de Steam conectada.

### ¿Por qué aparece el mismo juego dos veces? {#why-does-the-same-game-appear-twice}
Lo encontraron dos fuentes. **Combinar duplicados** en **Ajustes > General** los junta. Si una entrada es una carpeta de partidas antigua, quítala (los juegos quitados aparecen al final de **Ajustes > General**).

### Una actualización del juego añadió logros que no veo {#a-game-update-added-achievements-and-i-do-not-see-them}
Una lista se vuelve a comprobar cada 3 días. Para comprobarla ahora, usa **Ajustes > Avanzado > Revisar de nuevo las listas de logros**.

### Un juego se asoció a la versión de Steam equivocada {#a-game-was-matched-to-the-wrong-steam-release}
Haz clic derecho en él y elige **Definir el AppID manualmente…**. Consulta [Fijar a mano el AppID de un juego](advanced.md#set-a-games-appid-by-hand).

## Notificaciones {#notifications}

### No aparece nada al desbloquear algo {#nothing-appears-when-i-unlock-something}
Empieza por la fila Notificaciones del panel [Game Health](game-health.md) del juego y luego sigue [Si una prueba o un logro no aparece](notifications.md#if-a-test-or-unlock-does-not-appear).

### La ventana del overlay no aparece en un juego concreto {#the-overlay-popup-does-not-show-in-one-particular-game}
Probablemente el juego está en pantalla completa exclusiva, donde no se puede dibujar la ventana. En **Automático**, AW Next muestra en su lugar una notificación de Windows. Si no pasa nada, pon el juego en ventana sin bordes. Consulta [cómo decide Automático](notifications.md#how-automatic-decides).

### Las notificaciones se ocultan mientras juego {#notifications-are-hidden-while-i-play}
Es el modo No molestar de Windows. Activa **Notificaciones prioritarias** y acepta la petición de Windows. Consulta [Notificaciones prioritarias de Windows](notifications.md#priority-windows-notifications).

### ¿Puedo cambiar el aspecto de la ventana o compartir un diseño? {#can-i-change-how-the-popup-looks-or-share-a-design}
Sí. Vienen diez presets, la pestaña **Presets de notificación** crea los tuyos y cualquier preset se exporta a un único archivo `.awpreset`. Consulta [Presets de notificación](presets.md).

### ¿Puedo mostrar mis logros en directo? {#can-i-put-unlocks-on-my-stream}
Sí, con una fuente de navegador en OBS. La dirección está en **Ajustes > Capturas > Fuente de navegador de OBS**. Consulta [Mostrar los logros en directo (OBS)](notifications.md#show-unlocks-on-stream-obs).

### ¿El overlay es lo mismo que la ventana emergente? {#is-the-overlay-the-same-thing-as-the-popup}
No. La ventana anuncia un logro. El **overlay** es la lista completa de logros que abres con `Ctrl+Shift+K` mientras un juego está abierto. Consulta la [guía del overlay](overlay.md).

### En Linux, Ctrl+Shift+K no hace nada en mi juego {#on-linux-ctrlshiftk-does-nothing-in-my-game}
En Wayland, AW Next no ve las teclas pulsadas en un juego nativo de Wayland. Asigna una tecla, en los ajustes de teclado de tu escritorio, a `/home/you/.local/bin/achievement-watcher --toggle-overlay`, con tu nombre de usuario en lugar de `you`. Consulta [Atajo del overlay](linux.md#overlay-shortcut).

## Seguridad y datos {#safety-and-data}

### ¿AW Next modifica mis juegos o envía algo fuera de mi PC? {#does-aw-next-modify-my-games-or-send-anything-off-my-pc}
Leer logros no cambia nada. Las herramientas de reparación (el menú de clic derecho **Emulador y herramientas** de un juego y las pestañas de emuladores de Ajustes) escriben en la carpeta de un juego, siempre tras tu confirmación y con copia de seguridad; la reparación automática viene desactivada. Úsalas solo con juegos que poseas. Aparte de las consultas y las cuentas que conectas, nada sale de este PC. Consulta [Lo que sale de este PC](README.md#what-leaves-this-pc).

### Mi antivirus marcó o borró un archivo {#my-antivirus-flagged-or-removed-a-file}
Casi seguro es el emulador de Steam o un cargador de Ubisoft, y un falso positivo: estos archivos sustituyen a Steam o a Ubisoft Connect, justo lo que vigilan los antivirus. Solo se escriben si ejecutas una reparación, abres la pestaña de Ubisoft o activas la reparación automática. El proxy de logros de Ubisoft, que instalas tú mismo, es el mismo caso. Permite el archivo o excluye `%APPDATA%\Achievement Watcher Next\cache`. No apagues nunca tu protección. Consulta [Solución de problemas → Antivirus](troubleshooting.md#antivirus-or-smartscreen-warning).

### Windows SmartScreen avisa sobre el instalador {#windows-smartscreen-warns-about-the-installer}
Las versiones se firman con el certificado propio del proyecto en lugar de uno comercial, así que SmartScreen puede pedirte confirmación. Nunca necesitas instalar ese certificado, y la actualización integrada solo instala archivos firmados con él. Descarga solo desde la [página oficial de versiones](https://github.com/Shirowwww/Achievement-Watcher-Next/releases). Para comprobar tú un instalador, ejecuta `Get-FileHash <installer> -Algorithm SHA256` y abre `https://www.virustotal.com/gui/file/<hash>`. La versión actual es
[3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195).
Consulta [Solución de problemas → Comprobar una versión por tu cuenta](troubleshooting.md#checking-a-release-yourself).

### En Linux, ¿por qué aparece una solicitud del depósito de claves? {#on-linux-why-does-a-keyring-prompt-appear}
AW Next cifra tus inicios de sesión con el depósito de claves de tu escritorio. Con el inicio de sesión automático, el depósito sigue bloqueado, así que el escritorio te pide desbloquearlo. Cancelar no es un problema: la aplicación sigue funcionando y vuelve a preguntar en el siguiente inicio. Consulta [Solución del depósito de claves](linux.md#keyring-prompt).

### ¿Dónde están mis datos y se pierden al actualizar? {#where-is-my-data-and-does-updating-lose-it}
Todo está en `%APPDATA%\Achievement Watcher Next` (`~/.config/Achievement Watcher Next` en Linux), y actualizar lo conserva. El primer inicio importa además una carpeta antigua de Achievement Watcher sin modificarla. Las actualizaciones solo descargan lo que cambió. Consulta [Actualizaciones y datos existentes](getting-started.md#updates-and-existing-data).

### ¿Puedo tener una corrección antes de la próxima versión? {#can-i-get-a-fix-before-the-next-release}
Sí, con una versión nightly, publicada en la página de versiones de GitHub y en el canal #nightly de Discord. Las nightlies son más recientes pero están menos probadas. Elige **Ajustes > General > Canal de actualizaciones > Nightly** y vuelve a **Estable** cuando quieras. Consulta [Versiones nightly](getting-started.md#nightly-builds).

### ¿Cómo paso a un PC nuevo o hago copia de mi configuración? {#how-do-i-move-to-a-new-pc-or-back-up-my-setup}
**Ajustes > Avanzado > Copia de seguridad del perfil > Exportar perfil…** guarda tus ajustes, elecciones de biblioteca, presets, temas, portadas y tiempo de juego en un único archivo `.awbackup`. En el PC nuevo, elige **Restaurar perfil…**; se aplica en el siguiente inicio. Los inicios de sesión no se guardan, así que vuelve a conectar tus cuentas. Activa **Incluir partidas de emulador** antes de exportar para llevarte también los logros y las partidas de tus juegos emulados. Consulta [Copia de seguridad del perfil](advanced.md#profile-backup).

### ¿Hay una versión portable? {#is-there-a-portable-version}
Sí. El ZIP portable guarda la aplicación y sus datos en una sola carpeta. Cuando sale una versión nueva, abre la página de la versión en lugar de instalarla; extrae el archivo nuevo sobre la carpeta antigua y tus datos se quedan.

### ¿Cómo salgo del todo? {#how-do-i-quit-completely}
Al cerrar la ventana, AW Next se queda en la bandeja del sistema para seguir con el seguimiento. Sal desde el menú del icono.

## El proyecto {#the-project}

### ¿Funciona con juegos de Goldberg, GBE Fork y CODEX? {#does-it-work-with-goldberg-gbe-fork-and-codex-games}
Sí. AW Next lee los archivos que escriben Goldberg, GBE Fork, CODEX, RUNE y CPY, y sabe instalar y reparar GBE Fork para un juego. Consulta [Fuentes compatibles](sources.md) y [Configuración de Goldberg y GBE Fork](emulator-setup.md).

### ¿Es la misma aplicación que el Achievement Watcher de Xan105? {#is-this-the-same-app-as-xan105s-achievement-watcher}
Es su continuación, después de la rama 2.x de darktakayanagi, con un entorno actual, soporte para Linux, más fuentes y un informe de salud por juego con reparaciones guiadas. Consulta la [Comparación](comparison.md).

### ¿Puede conseguirme juegos, claves o cuentas? {#can-it-get-me-games-keys-or-accounts}
No, y el sistema de incidencias tampoco puede ayudar con eso. AW Next no contiene archivos de juegos ni se salta las comprobaciones de propiedad en línea.

### Encontré un error o tengo una idea {#i-found-a-bug-or-have-an-idea}
[Abre una incidencia](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) con la versión de la aplicación, tu versión de Windows (o tu distribución Linux y escritorio), la fuente afectada y los registros. Informa en privado de un problema de seguridad a través de la [política de seguridad](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md). Para preguntas, pregunta en el [servidor de Discord](https://discord.gg/DjTMrDsXTh).

---

**¿Sigues atascado?** [Solución de problemas](troubleshooting.md) repasa cada problema en orden.

<div align="center">

[← Documentación](README.md) · [Inicio del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
