---
title: "Solución de problemas"
description: "Soluciones para juegos que faltan, progreso erróneo, notificaciones que no aparecen, tiempo de juego y avisos del antivirus o de SmartScreen."
---

# Solución de problemas

Cada problema de abajo tiene su propia sección, con las comprobaciones en el orden en que conviene probarlas.

## Empieza aquí {#start-here}

- ¿Un solo juego da problemas? Abre primero su panel **[Game Health](game-health.md)**. Indica si AW Next ve el juego, lee sus logros y puede anunciarlos, y ofrece las reparaciones que sirven. La mayoría de los problemas de un solo juego terminan ahí.
- ¿Da problemas toda la aplicación? Sigue leyendo. **Ajustes > Ayuda** también muestra las primeras comprobaciones en *Algo no funciona*.
- ¿Una pregunta? Pregunta en el [servidor de Discord](https://discord.gg/DjTMrDsXTh).

En Linux, los problemas habituales (el AppImage no arranca, la solicitud del depósito de claves, el atajo del overlay en Wayland) se resuelven en [Linux y Steam Deck](linux.md#install), y los registros están en `~/.config/Achievement Watcher Next/logs`.

## Abrir los registros y los datos locales {#open-logs-and-local-data}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="Ajustes - Avanzado, diagnóstico"></picture><br>
<sub>Versiones de la aplicación y acceso rápido a registros, datos y actualizaciones</sub>
</div>

**Ajustes > Avanzado > Diagnóstico** abre la carpeta de registros o de datos. La pestaña **Avanzado** solo aparece en modo Avanzado: cambia el control **Interfaz** en la parte superior de **Ajustes** (consulta [Simple y Avanzado](getting-started.md#simple-and-advanced)).

Los registros están en:

```text
%APPDATA%\Achievement Watcher Next\logs
```

Para un informe de error, usa **Exportar registros (.zip)** en la misma tarjeta. Funciona con la aplicación abierta, añade las versiones de la aplicación y del sistema, y sustituye tu nombre de usuario de Windows, tus claves y contraseñas por marcadores. Aun así, revisa los archivos antes de publicarlos: una carpeta con tu nombre se queda como está.

Cada archivo de registro pasa a `<name>.log.1` al superar 2 MB, así que la sesión anterior sigue ahí después de un cierre inesperado. Cada inicio empieza con un bloque `[diag]` con lo que necesita un informe de error (versiones, rutas, idioma, tema y cada pantalla):

```text
===== session 2026-08-11T00:53:31.890Z pid=19276 =====
[diag] app: Achievement Watcher 3.10.0 (packaged)
[diag] runtime: electron 43.4.0 · chrome 150.0.7871.224 · node 24.18.1 · v8 15.0
[diag] display: 3056414223 1080x1920 @1x work=1080x1872 rotation=270
[diag] display: 3933707034 (primary) 2048x1152 @1.25x work=2048x1104 rotation=0
```

Si la ventana se abre con un tamaño o en un sitio equivocados, las líneas `[MainWindow]` que siguen anotan dónde estaba la ventana cada vez que se mostró, se movió, cambió de tamaño o se cerró.

## Falta un juego {#a-game-is-missing}

1. En **Ajustes > Fuente** (o **Consolas y ports**), comprueba que la fuente del juego está activada.
2. En **Ajustes > Carpetas**, ejecuta la **Búsqueda inteligente** y luego **Generar configuraciones** para un análisis completo.
3. Si el juego está en un sitio poco habitual, añade a mano su biblioteca o su carpeta de partidas.
4. Desactiva **Mostrar solo los juegos instalados**: puede que el juego se conozca pero ya no esté instalado.
5. Si es un juego emulado, ábrelo una vez para que cree su carpeta de partidas.

Un juego cuyo nombre no se encontró en línea aparece igualmente, con su nombre local o su AppID de Steam, y se completa en un análisis posterior.

## Los logros siguen bloqueados o al 0 % {#achievements-stay-locked-or-show-0}

Sin archivo de desbloqueos hay 0 %, aunque la lista de logros esté completa. Abre el panel **[Game Health](game-health.md)** del juego: nombra la pieza que falta y ofrece la reparación. Si jugaste en otro PC, conecta tu cuenta de Steam (consulta [Cuentas conectadas](sources.md#connected-accounts)).

### Se asoció el juego equivocado {#the-wrong-game-was-matched}

Haz clic derecho en él y elige **Definir el AppID manualmente…**; **Borrar el AppID manual** lo deshace. Consulta [Fijar a mano el AppID de un juego](advanced.md#set-a-games-appid-by-hand).

### Funciona con el botón Jugar pero no desde un acceso directo de Steam {#it-works-from-the-play-button-but-not-from-a-steam-shortcut}

Un juego añadido a Steam como juego ajeno a Steam necesita un `steam_appid.txt` en la carpeta de inicio del acceso directo (Iniciar en); si no, sus logros se guardan con otro número. Game Health lo detecta y escribe allí el archivo.

### Un crack de la scene no registra nada {#a-scene-crack-records-nothing}

Algunos cracks nunca registran logros. Tras una hora de juego sin nada registrado, Game Health lo indica y puede instalar en su lugar el emulador compatible, y deshacerlo más tarde.

Con RUNE, la causa habitual es un `achievements.ini` que no nombra todos los logros: RUNE solo registra los que su lista nombra, y algunos juegos leen esa lista antes de desbloquear nada. Con **Arreglar automáticamente los juegos recién detectados** activado, el análisis añade los que faltan mientras no hay ningún juego en marcha; si no, Game Health ofrece **Rellenar la lista de logros**, que conserva el crack.

### Halo: Campaign Evolved y The Crew Motorfest no registran nada sin conexión {#halo-campaign-evolved-and-the-crew-motorfest-record-nothing-offline}

Sus logros los conceden los servidores del editor, así que ningún crack ni emulador puede registrarlos.

### Un juego de Nemirtingas Epic no registra nada {#a-nemirtingas-epic-game-records-nothing}

El panel Game Health del juego tiene una fila **Emulador de Epic**.

1. El `SavePath` del emulador debe ser `"appdata"`.
2. Algunos juegos también necesitan los argumentos de inicio de Epic: la fila ofrece entonces **Añadir los argumentos de inicio de Epic**.
3. Si el juego se cierra al iniciar, desactiva el overlay del emulador (`"Plugins": { "Overlay": { "Enabled": false } }`).

### Un juego de Ubisoft recibe la reparación de Steam {#a-ubisoft-game-gets-the-steam-repair}

Haz un nuevo análisis de carpetas y mira el icono de la fuente. Si sigue mal, infórmalo con `parser.log` y el nombre de la carpeta del juego.

Más pasos: [Configuración de Goldberg y GBE Fork](emulator-setup.md#common-problems) y [Configuración de Goldberg Uplay R2](uplay-r2.md#achievements-remain-at-0).

### La corrección de Ubisoft rechaza un juego RELOADED {#the-ubisoft-fix-refuses-a-reloaded-game}

Su cargador Uplay solo pasa cada llamada al emulador de Ubisoft del propio crack, así que reemplazarlo impediría que el juego arranque, y la corrección no lo toca. Activa en su lugar el proxy de logros y configúralo desde Game Health: consulta [el proxy de logros](uplay-r2.md#the-achievement-proxy).

## Faltan nombres, descripciones o imágenes {#names-descriptions-or-artwork-are-missing}

- Actualiza con conexión para que AW Next lo vuelva a intentar.
- Comprueba que el juego tiene el AppID de Steam correcto: uno equivocado trae los datos de otro juego.
- Usa las opciones de portada del juego para reintentar o elegir tu propia imagen.

Una tarjeta titulada con un número es un AppID de Steam cuyo nombre aún no se encontró; un análisis posterior lo corrige. Las descripciones ocultas siguen ocultas cuando ninguna fuente las tiene.

Si una actualización del juego añadió logros o hay descripciones en otro idioma, haz clic derecho en el juego > **Actualizar datos del juego**. Para toda la biblioteca, usa **Ajustes > Avanzado > Revisar de nuevo las listas de logros**: si no, las listas solo se comprueban cada 3 días.

## Las notificaciones no aparecen {#notifications-do-not-appear}

1. Lee la fila Notificaciones del panel **Game Health** del juego: dice cómo se envió la última notificación y por qué.
2. Prueba los botones de prueba en **Ajustes > Notificación**.
3. Comprueba el modo de aviso y el preset. En **Automático**, una ventana ausente en el juego suele sustituirse a propósito por una notificación de Windows: consulta [Notificaciones](notifications.md#how-automatic-decides).
4. Comprueba que Windows permite las notificaciones de AW Next.
5. Si solo pasa mientras juegas, activa **Notificaciones prioritarias** en **Ajustes > Notificación** y acepta la petición de Windows.
6. Prueba el juego en ventana sin bordes en vez de pantalla completa exclusiva.

Si la biblioteca se actualiza pero no aparece ninguna notificación, el problema está en la notificación. Si la biblioteca tampoco cambia, revisa antes la fuente del juego.

## La fuente de navegador de OBS se queda vacía {#the-obs-browser-source-stays-empty}

1. Pulsa **Vista previa** en **Ajustes > Capturas > Fuente de navegador de OBS**, o abre `http://127.0.0.1:8082/obs/?test=1`. Si aparece una tarjeta de ejemplo cada diez segundos, AW Next funciona y el problema está en los ajustes de la fuente en OBS.
2. Nada de nada: otro programa, o un segundo AW Next, usa el puerto 8082.
3. Una página en blanco entre logros es normal.
4. Comprueba que **Difusión local (port 8082)** está activada en **Ajustes > Notificación > Integraciones**.

Consulta [Mostrar los logros en directo (OBS)](notifications.md#show-unlocks-on-stream-obs).

## Un juego no se abre con el botón Jugar {#a-game-will-not-start-from-the-play-button}

Algunos juegos necesitan permisos de administrador, y Windows se niega a abrirlos de la forma habitual (`EACCES` en los registros). AW Next muestra entonces el aviso de Windows (UAC) solo para el juego; confírmalo y el juego se abre. Si también falla, AW Next ofrece reintentar como administrador. Cerrar el aviso solo cancela el inicio.

## No se cuenta el tiempo de juego {#playtime-is-not-tracked}

AW Next sigue el ejecutable del juego. Si arranca en su lugar un lanzador o un programa con otro nombre, haz clic derecho en el juego, abre sus ajustes, elige el ejecutable que sigue abierto mientras juegas y vuelve a abrir el juego.

Para corregir un total erróneo, usa **Logros y tiempo de juego > Editar tiempo de juego…** (consulta [Editar el tiempo de juego de un juego](advanced.md#editing-a-games-playtime)).

## Los trofeos de PlayStation no se importan {#playstation-trophies-do-not-import}

- *La sesión de PlayStation ha caducado*: vuelve a conectar la cuenta en **Ajustes > Cuentas**.
- *PlayStation pide ir más despacio* o *Pausado por PlayStation*: Sony limita las peticiones. Pulsa **Actualizar ahora** unos minutos después; sigue donde se quedó.
- *Esta cuenta aún no tiene lista de trofeos*: la cuenta no tiene trofeos que importar.

## Una actualización se atasca o se rechaza {#an-update-is-stuck-or-refused}

Si una descarga falla una y otra vez con el mismo archivo, usa **Ajustes > Avanzado > Vaciar cachés** y vuelve a buscar actualizaciones. Solo se borran archivos que se pueden volver a descargar.

### Actualización rechazada {#update-refused}

Cada actualización se comprueba con el certificado de firma del proyecto antes de instalarse. Un rechazo casi siempre significa que el archivo se dañó o se modificó: vacía las cachés como arriba, o vuelve a descargar desde la [página oficial de versiones](https://github.com/Shirowwww/Achievement-Watcher-Next/releases).

## Aviso del antivirus o de SmartScreen {#antivirus-or-smartscreen-warning}

Las versiones se firman con el certificado propio del proyecto (`CN=Shirow`), no con uno de una autoridad pública, así que Windows SmartScreen puede avisar. Nunca necesitas instalar el certificado, y AW Next solo instala una actualización si lleva exactamente esa firma. Descarga solo desde la [página oficial de versiones](https://github.com/Shirowwww/Achievement-Watcher-Next/releases). No desactives nunca la protección del sistema; informa a tu antivirus de un archivo en cuarentena de una versión oficial como falso positivo.

### Comprobar una versión por tu cuenta {#checking-a-release-yourself}

Cada instalador publicado se puede buscar en VirusTotal por su SHA-256:

```powershell
Get-FileHash "Achievement.Watcher.Setup.3.13.3.exe" -Algorithm SHA256
```

Abre `https://www.virustotal.com/gui/file/<the hash it prints>`. Para la versión actual es
[el instalador 3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195)
(`337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195`).

Unas pocas detecciones en una versión que incluye archivos de emulador son el falso positivo descrito abajo. Lo que importa es que el hash coincida con el archivo publicado.

### Los archivos del emulador aparecen como amenaza {#the-emulator-files-are-flagged}

Es un falso positivo. Para registrar logros sin la tienda abierta, un juego necesita un archivo sustituto: el emulador de Steam (GBE Fork) o un cargador de Ubisoft. Justo eso es lo que vigilan los antivirus.

Estos archivos solo se escriben cuando:

| Tú | Qué se escribe |
|---|---|
| Ejecutas una reparación, desde el menú de un juego o desde Ajustes | el emulador o el cargador, en la carpeta de ese juego |
| Abres **Ajustes > Ubisoft / Uplay R1/R2** | los cargadores incluidos, en la caché de AW Next |
| Activas **Arreglar automáticamente los juegos recién detectados** | lo mismo, durante un análisis, para cada juego que lo necesite |
| Configuras el proxy de logros en un juego de Ubisoft | las DLL del proxy, descargadas una vez en la caché de AW Next y luego en la carpeta de ese juego |

Abrir AW Next no escribe ninguno. La reparación automática viene desactivada y avisa antes de empezar, con la opción de añadir una exclusión en Windows Defender.

Si un archivo queda en cuarentena, AW Next lo indica con un botón para permitir la carpeta en Windows Defender y otro para devolver los archivos. **Ajustes > Ubisoft / Uplay R1/R2 > Restaurar DLL integradas** también devuelve los cargadores en cualquier momento.

Permite el archivo que nombra tu antivirus, o excluye `%APPDATA%\Achievement Watcher Next\cache`. Si la copia en una carpeta de juego se sigue borrando, excluye también esa carpeta. Windows Defender puede llamar `Trojan:Win32/Suschil!rfn` a la descarga de GBE Fork: es el mismo falso positivo.

Los dos son proyectos de código abierto: el emulador de Steam sale de las [versiones oficiales de GSE Fork](https://github.com/Detanup01/gbe_fork), y los cargadores de Ubisoft están en `app/resources/uplayR1/` y `app/resources/uplayR2/` del repositorio. AW Next los compara con huellas conocidas antes de que una reparación los use. El proxy de logros se compila desde `tools/uplay-proxy/` (Ubisoft_Ach_Hub de Mofi), se adjunta a las versiones de AW Next y se comprueba igual.

### Un antivirus reacciona mientras AW Next funciona {#an-antivirus-reacts-while-aw-next-runs}

Algunos antivirus (Kaspersky, Bitdefender) juzgan lo que hace un programa. Si el tuyo reacciona, apunta el nombre exacto de la detección e informa del archivo como falso positivo. Para Kaspersky, usa [opentip.kaspersky.com](https://opentip.kaspersky.com): busca el archivo y luego **Submit to reanalyze**.

## La ventana no se abre {#the-window-does-not-open}

- Haz clic en el icono de la bandeja, por si la aplicación arrancó oculta.
- Termina un proceso de AW Next bloqueado en el Administrador de tareas y vuelve a abrirlo.
- Si `ELECTRON_RUN_AS_NODE` está definida en tus variables de entorno (algunas herramientas de desarrollo la definen), quítala: hace que AW Next arranque sin ventana.
- Si la ventana aparece el tiempo suficiente, prueba **Ajustes > General > Desactivar la aceleración por hardware**.
- Mira `renderer.log` y `Achievement Watcher.log` para encontrar el primer error.

## Empezar con un perfil nuevo {#start-with-a-fresh-profile}

Solo después de hacer copia de lo que quieras conservar:

1. Sal de AW Next desde la bandeja.
2. Cambia el nombre de `%APPDATA%\Achievement Watcher Next` a `Achievement Watcher Next.backup`.
3. Abre la aplicación y vuelve a probar.

Si el problema desaparece, copia de vuelta solo lo que necesites. Cambiar el nombre deja un camino de vuelta; borrar, no.

## Informar del problema {#report-the-problem}

Busca primero en las [incidencias existentes](https://github.com/Shirowwww/Achievement-Watcher-Next/issues). Si ninguna encaja, abre una con la versión de la aplicación, tu versión de Windows, la fuente afectada, los pasos y los registros exportados.

---

**Consulta también:** [Preguntas frecuentes](faq.md) para respuestas cortas · [Herramientas avanzadas](advanced.md) para mantenimiento, cachés y restablecimientos · [Game Health](game-health.md) para problemas de un juego.

Para los detalles técnicos: la [referencia de Goldberg/GBE](../goldberg-gbe.md) y la [Arquitectura](../architecture.md).

<div align="center">

[← Documentación](README.md) · [Primeros pasos](getting-started.md) · [Inicio del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
