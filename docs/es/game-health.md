---
title: "Game Health"
description: "El informe por juego que explica por qué un juego se rastrea o no, con las reparaciones guiadas que se aplican a su caso."
---

# Game Health

Cuando un juego falla, abre primero su panel **Game Health**. Dice si AW Next ve el juego, lee sus
logros y anuncia sus desbloqueos, y solo ofrece las reparaciones que sirven.

Ábrelo con el botón de **herramientas** arriba a la derecha de una ficha de juego, o desde el menú del
clic derecho del juego. Tiene tres pestañas: **Estado**, **Ejecutable** (el programa que se vigila
mientras juegas) y **Notificación** (el preset, la posición, el sonido y la escala propios del juego,
consulta [Comportamiento por juego](notifications.md#per-game-behavior)).

<div align="center">
<picture><source srcset="../assets/shot/game-health-800.webp 800w, ../assets/shot/game-health-1280.webp 1280w, ../assets/shot/game-health.webp 1444w" sizes="(max-width: 700px) 100vw, 620px"><img src="../screenshot/game-health.png" width="620" height="559" alt="El panel Game Health con un estado Requiere atención, sus comprobaciones y las reparaciones que sirven"></picture><br>
<sub>Un estado, su motivo, las comprobaciones detrás y las reparaciones que sirven</sub>
</div>

## Los estados {#the-states}

| Estado | Qué significa |
|---|---|
| **Listo** | El juego se encuentra, sus logros se conocen y AW Next vigila los desbloqueos. |
| **Requiere atención** | El juego funciona, pero parte de su configuración está incompleta. Las comprobaciones dicen cuál. |
| **Sin seguimiento** | No se puede registrar ningún desbloqueo: no se encuentra el juego, no tiene lista de logros o le falta el emulador que guarda sus desbloqueos. |
| **Solo tiempo de juego** | Un juego añadido a mano: AW Next cuenta su tiempo de juego, pero nada en este PC guarda todavía sus desbloqueos. En gris, porque nada está roto. Configura una fuente y el estado cambia. |

La frase bajo el estado da la causa, y un botón de reparación arregla justo eso. El modo **Simple** lo
dice con palabras sencillas; **Avanzado** añade cifras exactas y el programa vigilado. **Detalles
técnicos**, abajo, guarda cada valor en bruto: pulsa **Copiar** para un informe de error.

Algunos juegos no guardan nada sin conexión, sea cual sea la configuración: Halo: Campaign Evolved y
The Crew Motorfest reciben sus logros de los servidores del editor. Su panel lo dice.

Una copia sin conexión de Red Dead Redemption o Red Dead Redemption 2 es un caso especial: solo un mod
puede registrar sus logros. Tras una hora de juego sin nada registrado, el panel lo nombra. Consulta
[Fuentes compatibles](sources.md#steam-compatible-saves).

## Las comprobaciones {#the-checks}

| Comprobación | Qué responde | Arreglo habitual |
|---|---|---|
| **Archivos del juego** | ¿Sigue ahí la carpeta del juego? | **Localizar el juego** |
| **Ejecutable** | ¿Qué programa se vigila mientras juegas? | **Localizar el juego** |
| **Identidad del juego** | ¿Con qué juego se emparejó? (modo Avanzado) | **Corregir el archivo de identificación del juego** o **Definir el AppID manualmente** |
| **Datos de logros** | ¿Está la lista de logros, completa y al día? | **Reescribir los datos de logros** |
| **Configuración del emulador** | ¿Un juego que necesita un emulador de Steam tiene uno, y cuál? En un juego de Ubisoft, ¿funciona el loader Uplay? | **Instalar el archivo del emulador**, **Cambiar al emulador compatible**, **Rellenar la lista de logros**, **Completar los ajustes del emulador** o **Reparar los logros de Ubisoft** |
| **Archivos del emulador** | Solo aparece cuando algo falla en una configuración de emulador de Steam. ¿Está el programa elegido dentro de la carpeta que AW Next comprueba? ¿El `steam_api.dll` o `steam_api64.dll` que carga el juego está ahí, no vacío y de la arquitectura del juego (32 o 64 bits)? ¿Sigue en los ajustes del emulador el nombre de cuenta que escribió AW Next? | **Localizar el juego**, **Instalar el archivo del emulador** o **Completar los ajustes del emulador** |
| **Progreso** | ¿Se ha encontrado ya algún desbloqueo o partida? | Jugar y desbloquear algo |
| **Contadores de progreso** | En juegos que cuentan hacia un logro (estilo CODEX/RUNE), ¿se conocen los contadores? | **Obtener contadores de progreso** |
| **Detección del inicio** | ¿Nota AW Next cuando el juego arranca? | **Vigilar este juego** |
| **Notificaciones** | ¿Cómo se entregó la última notificación, y por qué? | **Enviar una notificación de prueba** |

## Las reparaciones {#the-repairs}

El panel solo ofrece las reparaciones que pueden arreglar este juego. Cada una dice qué va a cambiar y
dónde se guardan los archivos anteriores. Nada cambia sin copia de seguridad o sin tu confirmación, y
una reparación que falla a medias devuelve cada archivo a su sitio.

| Reparación | Qué hace |
|---|---|
| **Localizar el juego** | Te deja elegir el programa que vigilar. |
| **Abrir la carpeta del juego** | Abre la carpeta en el Explorador. |
| **Reescribir los datos de logros** | Reescribe solo `achievements.json`, `stats.json` y los iconos que faltan, tras copiarlos en `.aw-backups` dentro de `steam_settings`. |
| **Completar los ajustes del emulador** | Añade solo los archivos de ajustes que le faltan al juego (`steam_appid.txt`, `configs.main.ini`, `configs.user.ini`, y `configs.app.ini` cuando [Gestionar la propiedad de DLC](../goldberg-gbe.md) está activado). Pregunta antes de sustituir un nombre de cuenta. |
| **Instalar el archivo del emulador** | Descarga el emulador compatible en la carpeta del juego y guarda el archivo sustituido como `.bak`. |
| **Cambiar al emulador compatible** | Para un juego cuyo crack no registró nada: instala en su lugar el emulador compatible y lo configura, para poder jugar enseguida. Necesita el AppID de Steam del juego. |
| **Deshacer el cambio de emulador** | Devuelve los archivos propios del juego tras una de las dos reparaciones anteriores. |
| **Rellenar la lista de logros** | Para un juego de RUNE cuyo `achievements.ini` no tiene todos los logros (vacío, o solo los que RUNE conoció por una estadística): añade los que faltan, bloqueados, y conserva lo que ya hay. El crack se queda como está. Cierra antes el juego, porque RUNE reescribe el archivo al salir. Con **Arreglar automáticamente los juegos recién detectados** activado, el análisis lo hace solo mientras no hay ningún juego en marcha. |
| **Deshacer la última reparación** | Devuelve los archivos del último cambio que hizo AW Next en la carpeta del juego. Si un archivo está en uso (a menudo porque el juego está abierto), no cambia nada y puedes volver a intentarlo. |
| **Corregir el archivo de identificación del juego** | Reescribe `steam_appid.txt` con el AppID correcto, propone el que encontró AW Next y guarda el archivo anterior. |
| **Obtener contadores de progreso** | Pregunta a Steam qué contador mueve cada logro. No escribe nada en la carpeta del juego. |
| **Reparar los logros de Ubisoft** | Reescribe los ajustes del loader de un juego de Ubisoft, copiando antes cada archivo. Consulta [Configuración de Uplay](uplay-r2.md). |
| **Activar los logros sin conexión** | Para un juego de Ubisoft que nunca pide sus logros porque cree que no ha iniciado sesión. Pulsa de nuevo para quitarlo. Consulta [Configuración de Uplay](uplay-r2.md#a-game-that-never-asks-for-an-achievement). |
| **Aplicar la corrección de logros de GOG** | Para un juego de GOG cuyos logros no registra nada, o configurado con un emulador de Steam, que nunca usa: instala UniverseLAN, la misma corrección que en el menú del clic derecho, y conserva la dll de Galaxy original. Copia antes tus partidas en un lugar seguro. |
| **Abrir la página del mod** | Abre la página del mod que registra los logros de este juego. AW Next no descarga nada. |
| **Vigilar este juego** | Añade el juego al seguimiento en segundo plano, para registrar tiempo de juego y desbloqueos. |
| **Reactivar notificaciones de progreso** | Vuelve a activar las notificaciones de progreso de un juego que silenciaste. |
| **Enviar una notificación de prueba** | Envía una notificación con el nombre y la imagen de este juego, por el mismo camino que una real. |

> [!IMPORTANT]
> Un ID de juego distinto no siempre es un fallo: si el emulador se configuró así a propósito, déjalo.
> **Definir el AppID manualmente** (clic derecho) arregla para siempre un nombre de carpeta engañoso.
> Consulta [Configuración de Goldberg / GBE](emulator-setup.md#set-appid-manually).

## Estados frecuentes y qué hacer {#common-states-and-what-to-do}

| El panel dice | Qué hacer |
|---|---|
| *No se encontró ninguna lista de logros* | El juego no tiene logros, o su fuente está desactivada. Revisa **Ajustes > Fuente**. |
| *Este juego necesita un emulador de Steam y no hay ninguno* | Usa **Aplicar arreglo de emulador…** en el menú del clic derecho. Consulta [Configuración de Goldberg / GBE](emulator-setup.md). |
| *Falta el archivo de emulador que la lee* | **Instalar el archivo del emulador**. |
| *La lista de logros no coincide con lo que buscará el juego* | **Reescribir los datos de logros**. Suele pasar tras actualizar un repack. |
| *ColdClient sirve este juego, pero…* | `ColdClientLoader.ini` apunta a un archivo que falta o a otro juego. Corrige ese archivo; AW Next solo lo lee. Después, **Iniciar mediante el loader ColdClient** hace que Jugar arranque el loader. |
| *El programa del juego elegido no está dentro de la carpeta que AW Next comprueba* | Probablemente elegiste la carpeta equivocada. Vuelve a usar **Localizar el juego** desde la carpeta que contiene el programa del juego. |
| *steam_api64.dll está vacío, dañado o es de la arquitectura equivocada* | Un antivirus o una mala descarga pueden haber dañado el archivo. **Instalar el archivo del emulador** lo sustituye y guarda el anterior como `.bak`. |
| *Este juego carga steam_api64.dll, pero en su carpeta solo hay el de 32 bits (o ninguno)* | El archivo del emulador es de la arquitectura equivocada o está en otra carpeta. AW Next no ofrece ningún botón aquí: copia el archivo correcto junto al programa del juego, o usa **Cambiar al emulador compatible** si se ofrece. |
| *Falta el nombre de cuenta que AW Next configura* | **Completar los ajustes del emulador** lo vuelve a escribir. Solo aparece en una configuración que AW Next escribió él mismo. |
| *El emulador de Epic aún tiene el AppId de ejemplo* | Pon el id de Epic del juego en `NemirtingasEpicEmu.json`. |
| *Aún no se ha encontrado progreso* | Normal antes de jugar. Abre el juego y desbloquea algo. |
| *AW Next no vigila este juego mientras se ejecuta* | **Vigilar este juego**. |
| *No se pudo enviar la última notificación* | Envía una prueba y consulta [Notificaciones](notifications.md#if-a-test-or-unlock-does-not-appear). |
| *Windows ocultó la última notificación durante el juego* | Activa las [Notificaciones prioritarias](notifications.md#priority-windows-notifications), o usa Automático u Overlay en el juego. |
| *Funciona - respaldo de Windows activo* | No es un fallo: consulta [cómo decide Automático](notifications.md#how-automatic-decides). |
| *El juego nunca ha pedido un logro* | **Activar los logros sin conexión** y abre el juego una vez. No se envía nada a ninguna parte. |
| *Servido por ALI213, OnlineFix, GBE Fork…* | El emulador que de verdad ejecuta el juego. Un juego de Ubisoft servido así no necesita reparación Uplay. En una release de VOICES38 (`steam_api64.v38`), no instales nunca el emulador. Con online-fix, una corrección de logros puede cortar el juego en línea. |
| *Solo faltan algunos iconos* / *Definiciones de progreso o estadísticas ausentes o desfasadas* | **Reescribir los datos de logros**. |
| *Ajustes opcionales sin escribir* | Una nota, no un fallo. **Completar los ajustes del emulador** los añade si quieres. |
| *El nombre de cuenta o el idioma vienen de … `GSE Saves\settings`* | Solo información. Nada que arreglar. |
| *Vigilando X, no Y* | El seguimiento mira otro programa que el elegido. **Vigilar este juego**. *Vigilando X, iniciado por Y* es normal: Y es un lanzador. |
| *No hay fuente de logros configurada* | Aplica un arreglo de emulador, o añade la carpeta donde el juego guarda sus logros. |
| *Gestionado por RUNE, su lista de logros está vacía* | Algunos juegos comprueban la lista de RUNE antes de desbloquear nada y se detienen si está vacía. **Rellenar la lista de logros** y vuelve a jugar. |
| *Más de una hora jugada y ningún logro registrado* | El crack probablemente nunca guarda logros. Usa **Cambiar al emulador compatible** si aparece; si no, comprueba que el juego arranca desde su propia carpeta. |
| *Esta es la versión de GOG del juego* | Envía sus logros a GOG Galaxy, así que un emulador de Steam no registra nada. Copia tus partidas y luego **Aplicar la corrección de logros de GOG**. |
| *Una copia de Red Dead Redemption que no ha iniciado sesión en Rockstar* | Instala el mod indicado en [Fuentes compatibles](sources.md#steam-compatible-saves). |
| *Archivo de identificación del juego*, con un acceso directo de Steam a este juego | **Completar los ajustes del emulador** escribe el `steam_appid.txt` que falta junto al programa que abre el acceso directo. |

<div align="center">

[← Documentación](README.md) · [Página del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
