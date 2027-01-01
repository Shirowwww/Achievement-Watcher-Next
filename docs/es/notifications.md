---
title: "Notificaciones y popups de logros"
description: "Popups en overlay o notificaciones de Windows: modos de entrega, Automático, sonidos, posición, modo trofeos, OBS, capturas de recuerdo y clips de vídeo."
---

# Notificaciones y popups de logros

AW Next anuncia un desbloqueo con una notificación de Windows (toast), un popup sobre el juego (el overlay) o ambos. El modo por defecto, **Automático**, elige el adecuado para cada juego, así que la mayoría de la gente no cambia nada.

Todo lo que sigue está en **Ajustes > Notificación**, salvo las capturas, los clips y la fuente de OBS, que están en **Ajustes > Capturas**.

En Linux la notificación es la del escritorio (GNOME o KDE) y el overlay funciona igual. No molestar y las notificaciones prioritarias allí se explican en [Escritorios compatibles](linux.md#supported-desktops).

<div align="center">
<picture><source srcset="../assets/shot/notifications-panel-800.webp 800w, ../assets/shot/notifications-panel-1280.webp 1280w, ../assets/shot/notifications-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notifications-panel.png" width="720" height="528" alt="Ajustes - Notificación"></picture><br>
<sub>Un modo de entrega, un preset - Automático se encarga del resto</sub>
</div>

## Elegir un modo de entrega {#choose-a-delivery-mode}

| Modo | Qué obtienes |
|---|---|
| **Automático** (predeterminado) | El popup sobre el juego cuando se puede mostrar, y si no, una notificación de Windows. |
| **Overlay en el juego** | Siempre el popup, incluso en pantalla completa exclusiva, donde puede quedar invisible. Si no puede mostrarse en absoluto, se envía una notificación de Windows. |
| **Notificación de Windows** | Siempre la notificación de Windows. |
| **Ambos** | Las dos cosas a la vez. |

La ventana de la biblioteca puede quedarse cerrada: el seguimiento en segundo plano envía las notificaciones.

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-800.webp 800w, ../assets/shot/notification-popup.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup.png" width="440" height="126" alt="Un popup de desbloqueo" loading="lazy" decoding="async"></picture><br>
<sub>El popup del overlay, dibujado por el preset elegido con la imagen del juego</sub>
</div>

> [!TIP]
> Usa los botones de prueba después de cambiar el modo. Una prueba que funciona demuestra que se ve; un desbloqueo real además necesita que el juego se siga bien.

### Cómo decide Automático {#how-automatic-decides}

| Situación | Qué pasa |
|---|---|
| Nada tapa la pantalla, o el juego está en ventana o sin bordes | El popup sobre el juego. |
| El juego está en **pantalla completa** normal (la mayoría) | Una notificación de Windows, sobre el juego y sin quitarle el foco. |
| El juego usa **pantalla completa exclusiva** (juegos antiguos, muchos de OpenGL) | Windows no dibuja nada encima. La notificación espera en el Centro de notificaciones; el sonido y la vibración del mando sí suenan. Pon el juego sin bordes para verla. |
| El popup no puede dibujarse, o falló | Una notificación de Windows. Tras un fallo, se usan notificaciones de Windows durante diez minutos antes de volver a probar el popup. |

El mismo desbloqueo nunca se anuncia dos veces. AW Next no inyecta nada en los juegos.

El panel [Game Health](game-health.md) de un juego tiene una fila Notificaciones. Dice cómo se entregó su última notificación y por qué, por ejemplo *Funciona - respaldo de Windows activo*, y si Windows la retuvo.

### Difusión local {#local-broadcast}

**Difusión local (port 8082)** (modo Avanzado) pasa cada notificación a otros programas de este PC, como los overlays de streaming.

- Está activada por defecto, solo se puede alcanzar desde este PC y no muestra nada.
- Desactívala si no la usas.
- La misma dirección sirve la [fuente de navegador de OBS](#show-unlocks-on-stream-obs).

### Entrega en Linux {#delivery-on-linux}

En Linux, **Entrega en Linux** define cómo llega cada tipo de notificación: desbloqueos, desbloqueos raros, 100 % completado, cada emulador, progreso y tiempo de juego.

| Opción | Lo que obtienes |
|---|---|
| **Automático** (predeterminado) | Sigue el modo de arriba y usa la notificación de Steam en el modo Juego cuando el plugin de Decky está instalado. |
| **Ventana emergente animada** | El popup propio de AW Next. |
| **Notificación de Steam (Decky)** | La notificación propia de Steam, a través del [plugin de Decky](#the-decky-plugin). |
| **Notificación del sistema** | La notificación del escritorio. |

## Notificaciones prioritarias de Windows {#priority-windows-notifications}

Los juegos a pantalla completa y las reglas automáticas de Windows pueden activar **No molestar**, que oculta las notificaciones normales. **Notificaciones prioritarias** deja pasar los desbloqueos.

1. Activa **Notificaciones prioritarias**.
2. Windows pregunta una vez si AW Next puede enviarlas. Acepta.

Puedes cambiar la respuesta más tarde en los ajustes de notificaciones de Windows. La opción viene desactivada, solo cubre desbloqueos y 100 % (no progreso ni tiempo de juego) y necesita Windows 11. En Windows 10 no hace nada. Consulta [la documentación de Microsoft sobre notificaciones de aplicaciones](https://learn.microsoft.com/en-us/windows/apps/develop/notifications/app-notifications/app-notifications-content).

## Juegos que abre Steam {#games-steam-runs}

Steam muestra su propio popup en los juegos que abre, así que AW Next calla por defecto en ellos.

- Activa **Juegos del cliente de Steam** para tener también la notificación de AW Next, con su sonido, rareza y captura. También cubre los juegos añadidos con SteamTools, LuaTools o GreenLuma.
- Para quedarte solo con la de AW Next, desactiva **Steam > Parámetros > Notificaciones > Desbloqueo un logro**.

## Aspecto y sonido {#look-and-sound}

### El aspecto del popup {#the-popups-look}

El aspecto del popup es un **preset**: la app trae diez y puedes crear y compartir los tuyos. Consulta [Presets de notificación](presets.md). **Opacidad** (30 % a 100 %) decide lo transparente que es el popup.

### Sonidos {#sounds}

- **Sonido** acepta archivos `.wav`, `.mp3`, `.ogg`, `.flac`, `.m4a` o `.aac`. **Aleatorio** reproduce uno de los tuyos distinto cada vez.
- **Sonido de logro raro**, **Sonido de completado al 100%** y **Sonido del progreso** (modo Avanzado) dan a esos popups su propio sonido, o **Ninguno** para silencio.
- **Sonido de bronce**, **Sonido de plata** y **Sonido de oro** (modo Avanzado) siguen el nivel que muestra el popup, en los dos modos de rareza y con los trofeos reales de consola. Con **Igual que los desbloqueos** conservan el sonido de los raros si corresponde; si no, el habitual. Cada nivel tiene también su propio volumen.
- Un sonido elegido para un juego en su propio panel manda, salvo que un juego en silencio sigue en silencio.
- Un preset compartido puede traer su propio sonido, que sustituye al elegido aquí. Consulta [Compartir un preset](presets.md#share-a-preset).
- El volumen del popup va de 0 % a 200 %. **Volumen de raros**, **Volumen de platino** y **Volumen de progreso** (modo Avanzado) dan a esos popups su propio volumen; con su valor predeterminado siguen el volumen principal. Las notificaciones de Windows suenan al volumen del sistema.
- La duración sigue al preset o a un tiempo fijo que elijas. Las notificaciones de tiempo de juego no tienen sonido.

### Emuladores y recomp {#emulators-and-recomp}

**Emuladores y recomp** da a cada consola su propio preset, sonido y volumen:

- **Xbox 360: Xenia, recomp, profiles**
- **PlayStation 3: RPCS3, recomp**
- **PlayStation 4: shadPS4, recomp**
- **PlayStation 5: Kyty**

Los ports de PC recompilados siguen la elección de su consola. **Igual que el principal** conserva los ajustes principales.

## Posición y tamaño {#position-and-scale}

Elige una esquina, un borde o el centro. La posición se mide sobre toda la pantalla, así que un popup abajo toca el borde de la pantalla, no la parte de arriba de la barra de tareas.

- **Reposiciona el popup** te deja arrastrarlo a cualquier sitio. Ese lugar se guarda tal cual y vuelve a la vista si su monitor ya no está.
- **Tamaño** cambia la escala de todo el popup.
- **Posición por preajuste**, en la pestaña **Presets de notificación**, da a un preajuste su propia posición y distancia al borde, para que el preajuste de un emulador pueda ir en otra esquina. **Igual que el principal** sigue los ajustes de arriba, y una posición elegida en el panel propio de un juego sigue teniendo prioridad.
- Con varias pantallas, el popup aparece en la pantalla del juego al que juegas. Las notificaciones de Windows siempre salen en la pantalla principal.

### Popups de progreso {#progress-popups}

Los popups de progreso anuncian un contador que avanza (matar 50 enemigos, recorrer 100 km).

- **Posición del progreso** y **Tamaño del progreso** (modo Avanzado) les dan su propio sitio y tamaño.
- **Hitos de progreso** (modo Avanzado) solo muestra uno cuando un contador pasa otro 10, 25 o 50 % de su objetivo. El desbloqueo en sí siempre se muestra.

La lista del overlay tiene sus propios atajos de teclado (consulta la [guía del overlay](overlay.md#keyboard-shortcuts-overlay-open)) y se puede manejar con mando (consulta la [guía del mando](controller.md)).

### Popups de tiempo de juego {#playtime-popups}

Con **Notificaciones de tiempo de juego** activado, un popup avisa cuando un juego empieza y, al cerrarlo, cuánto tiempo jugaste.

- **Preajuste al iniciar el juego** y **Preajuste al final de la sesión** eligen el preajuste que dibuja cada popup, así los dos pueden verse distintos. **Igual que los desbloqueos** mantiene el preajuste y la posición de los desbloqueos. Otro preajuste se usa para todos los juegos, incluso los que tienen su propio preajuste, en la posición que le da **Posición por preajuste**, si tiene una.
- **Inicio del juego** y **Fin de la sesión** aceptan tu propio título y texto: `{game}` es el nombre del juego, `{duration}` el tiempo jugado. Un campo vacío mantiene el texto habitual. El popup y las notificaciones del sistema muestran las mismas palabras.
- **Barra de progreso de los logros** (desactivada por defecto) añade a los dos popups y a las notificaciones del sistema una barra con los logros desbloqueados hasta ahora, por ejemplo 12/50. El juego debe tener una lista de logros en la biblioteca.
- En **Presets de notificación**, **Inicio de partida** y **Fin de partida** sobre la vista previa muestran cómo los dibuja un preajuste.

## Comportamiento por juego {#per-game-behavior}

Abre el panel de herramientas de un juego y elige **Notificación** para darle su propio preset, posición, sonido o tamaño.

- Lo que no toques sigue el ajuste general.
- Los botones de prueba de ahí previsualizan ese juego con su imagen sin tocar tu progreso.
- Haz clic derecho en un juego y elige **Silenciar notificaciones de progreso** para callar sus popups de progreso sin tocar sus desbloqueos.
- Para un juego que ya muestra sus propios popups de logros, haz clic derecho en él y desmarca **Ajustes del juego > Mostrar notificaciones**. AW Next lo sigue registrando, pero no muestra ningún popup ni notificación del sistema para él, tampoco de tiempo de juego. Las capturas, los clips y la fuente de navegador de OBS siguen sus desbloqueos.

### Logros raros {#rare-achievements}

Un logro raro muestra su porcentaje de desbloqueo y el estilo raro del preset:

| Categoría | Porcentaje de desbloqueo |
|---|---|
| **Oro** | 5 % o menos |
| **Plata** | hasta el 10 % |
| **Bronce** | hasta el 15 % |

Cambia estos límites con **Ajustes > General > Umbrales de rareza** en Personalizado (modo Avanzado).

### Modo trofeos {#trophy-mode}

Pon **Ajustes > General > Insignias de rareza** en **Todos, estilo PlayStation** para clasificar cada logro por su porcentaje de desbloqueo, como los trofeos de PlayStation:

| Categoría | Porcentaje de desbloqueo |
|---|---|
| **Oro** | por debajo del 20 % |
| **Plata** | por debajo del 50 % |
| **Bronce** | en otro caso, o cuando no se conoce el porcentaje |

**Umbrales de rareza** mueve esos límites. Las categorías aparecen en la página del juego, el overlay, el perfil y las notificaciones.

<div align="center">
<picture><source srcset="../assets/shot/trophy-profile-800.webp 800w, ../assets/shot/trophy-profile-1280.webp 1280w, ../assets/shot/trophy-profile.webp 1410w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/trophy-profile.png" width="440" height="95" alt="La cabecera del perfil con el número de trofeos platino, oro, plata, bronce y comunes" loading="lazy" decoding="async"></picture><br>
<sub>El perfil cuenta cada desbloqueo por categoría, con platino para los juegos terminados</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/trophy-game-panel-800.webp 800w, ../assets/shot/trophy-game-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/trophy-game-panel.png" width="560" height="671" alt="Una página de juego donde cada logro es oro, plata o bronce" loading="lazy" decoding="async"></picture><br>
<sub>En la página de un juego, cada logro lleva su categoría y el porcentaje de jugadores que lo tienen</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-trophy-800.webp 800w, ../assets/shot/notification-popup-trophy.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup-trophy.png" width="440" height="126" alt="Un popup de desbloqueo con el estilo oro" loading="lazy" decoding="async"></picture><br>
<sub>Un desbloqueo de oro con el preset AW Next</sub>
</div>

### Platino {#platinum}

- Todas las fuentes pueden mostrar el popup de platino cuando terminas un juego. El logro propio de un juego de «conseguir todos los logros» cuenta como su platino. Un logro de «conseguir todos los trofeos» también cuenta cuando es el último que desbloqueas: el popup de platino lo muestra entonces una sola vez, con su nombre y su icono.
- Con una cuenta de PlayStation conectada en **Ajustes > Cuentas**, un juego que también salió en PlayStation usa su lista real de trofeos: cada logro toma la categoría del trofeo correspondiente y el platino real aparece con su nombre e icono. Los emuladores de PlayStation conservan sus propios trofeos.
- Por defecto, el platino llega al terminar el juego base, como en PlayStation, sin los DLC. **Ajustes > Notificación > El platino requiere** cambia entre **Juego base** y **Todo, DLC incluidos**. Con **Todo, DLC incluidos**, el logro de platino propio de un juego conseguido antes que el resto de la lista aparece como un logro normal. El platino llega cuando todo está desbloqueado.
- **Ajustes > Notificación > Imágenes de trofeos de PlayStation** (desactivado por defecto) da a un desbloqueo la imagen de su trofeo de PlayStation cuando esa imagen no tiene fondo. Muchos trofeos también son simples cuadrados: esos, y los juegos sin lista de PlayStation, conservan su imagen habitual.
- En un juego con DLC, **Solo platino** en la página del juego oculta lo que el platino no necesita.
- **Platino en solitario**, en la misma página, deja fuera del platino los logros multijugador y en línea de un juego. Haz clic derecho en un logro para excluirlo o volver a contarlo.

Los logros que Steam quitó de un juego dejan de contar: quedan en gris al final de su lista, marcados *Ya no está en Steam*. AW Next lo nota en 3 días, o al momento con **Ajustes > Avanzado > Revisar de nuevo las listas de logros**.

## Mostrar desbloqueos en directo (OBS) {#show-unlocks-on-stream-obs}

Capturar el popup como ventana no funciona, porque solo dura unos segundos. Usa una fuente **Navegador**.

1. En **Ajustes > Capturas > Fuente de navegador de OBS** (modo Avanzado), **Vista previa** abre la página en tu navegador con un desbloqueo de ejemplo cada diez segundos, y **Copiar enlace** copia su dirección.
2. En OBS: **+ > Navegador**, y pega la dirección en **URL**.
3. Pon cualquier **Ancho** y **Alto**. La tarjeta llena el cuadro.

La fuente muestra el mismo preset, la misma imagen y la misma rareza que el popup, y los botones de prueba salen ahí sea cual sea el modo de entrega.

> [!TIP]
> **Una fuente más grande da una tarjeta más nítida.** Haz la fuente el doble de grande que el preset y redúcela a la mitad en tu escena. `http://127.0.0.1:8082/obs/_config` da los dos tamaños.

### Opciones {#options}

Añádelas a la dirección, `?first=x&then=y`:

| Opción | Efecto |
|---|---|
| `?test=1` | Un desbloqueo de ejemplo cada diez segundos, para colocar la fuente. Quítalo después. |
| `?scale=2` | Un zoom fijo en vez de llenar la fuente. `?scale=app` usa el tamaño de los Ajustes. |
| `?duration=8000` | Mantiene cada tarjeta en pantalla esa cantidad de milisegundos. |
| `?sound=1` | Reproduce el sonido de la notificación en la fuente, para que llegue al directo sin capturar el audio del escritorio. Marca **Controlar audio vía OBS** en la fuente. |
| `/obs/preset/Xbox/` | Usa ese preset para el directo, sea cual sea el del escritorio. También sirven tus propios presets. |

### Notas {#notes}

- La página queda en blanco entre desbloqueos y no cuesta nada hasta que llega uno.
- Solo este PC puede acceder a ella.
- Solo la primera copia de AW Next sirve la dirección. Si otra copia, u otro programa, ocupa el puerto 8082, la fuente queda vacía: cierra el otro y se reconecta en segundos.
- Si la fuente sigue en blanco en un desbloqueo real, comprueba que los botones de prueba funcionan y luego que la fila **Difusión local (port 8082)** está activada.

## Logros en las páginas de la biblioteca de Steam {#achievements-on-steams-library-pages}

Steam no muestra logros para un acceso directo que no es de Steam. Dos extensiones llenan ese hueco:

- El plugin de Millennium (en la carpeta `millennium/` del repositorio) los añade a la página del acceso directo: la sección de logros de Steam, el contador, la lista completa y la pestaña «Tu contenido» de Big Picture. Un acceso directo se reconoce mejor cuando abre el mismo exe que el **Ejecutable** del juego en AW Next.
- La extensión de Playnite en `playnite/` hace lo mismo para una biblioteca de Playnite, y también funciona con AW Next cerrado, a partir de la lista de su último escaneo.

El README de cada uno explica la instalación. En Windows, AW Next los mantiene al día una vez instalados.

### Escribe tu propio plugin {#write-your-own-plugin}

Conéctate a `ws://127.0.0.1:8082` y pide un juego:

```json
{ "cmd": "bridge-game", "id": "r1", "exe": "D:\\Games\\Pinyon Shift\\pinyon_shift.exe", "launchOptions": "", "steamAppId": 0, "name": "Forza Horizon" }
```

Todos los campos salvo `cmd` son opcionales. AW Next prueba el exe, una carpeta de juego o ROM en las opciones de lanzamiento, el AppID de Steam, un lanzador en la carpeta del juego, el nombre del exe y luego el título exacto, y responde «no encontrado» si un paso encaja con varios juegos. La respuesta:

```json
{ "cmd": "bridge-game", "id": "r1", "bridge": 1, "found": true,
  "game": { "id": "x360-4D5309C9", "name": "Forza Horizon", "total": 50, "unlocked": 12,
    "achievements": [{ "id": "1", "name": "...", "description": "...", "icon": "https://...", "iconLocked": "https://...",
      "hidden": false, "rarity": 12.5, "unlocked": true, "unlockedAt": 1790000000 }] } }
```

- `unlockedAt` va en segundos Unix. `rarity` y `progress` (`{ "current": 6, "max": 50 }`) solo aparecen si se conocen. Un icono guardado en este PC llega como una dirección `http://127.0.0.1:8082/bridge/icon/...`.
- Cuando un desbloqueo del flujo lleva el `id` del juego en `appID`, vuelve a preguntar para actualizar.
- Solo las páginas de Steam (`https://steamloopback.host`) y los programas nativos pueden conectarse; las webs se rechazan. Si hay una contraseña de websocket, se exige.
- No te conectes como `?client=decky`: ese nombre se reserva a los plugins de Decky hasta la 0.1.0 y le dice a AW Next que Steam muestra las notificaciones.

## El plugin de Decky {#the-decky-plugin}

En Linux, el plugin de Decky muestra las notificaciones de AW Next como notificaciones de Steam en el modo Juego, y añade un panel de acceso rápido con tus logros, en el idioma de AW Next. Habla con AW Next mediante un puente local, nunca por la red.

- AW Next escribe `aw-next-decky/bridge.json` junto a un socket en tu carpeta de ejecución (`$XDG_RUNTIME_DIR`). Solo tu usuario puede leer ambos, y el archivo contiene un token creado para cada ejecución de AW Next.
- El plugin informa de cada notificación: entregada a Steam, mostrada, pulsada o fallida.
- Si Steam no recibió la notificación en 2,5 segundos, o el plugin dice que falló, AW Next muestra su propio popup en su lugar. Una notificación nunca se muestra dos veces.
- Los plugins hasta la 0.1.0, que leen la difusión local, siguen funcionando por ahora. Actualiza el plugin.

El [README](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/decky/README.md) del plugin explica cómo compilarlo e instalarlo.

## Capturas de recuerdo {#screenshot-souvenirs}

**Captura al desbloquear** (**Ajustes > Capturas**) guarda una imagen de la pantalla justo después de que aparezca un logro, popup incluido.

- El archivo es `<folder>\<game>\<achievement> - <date>.png`.
- La carpeta es `Pictures\Achievement Watcher Next` salvo que elijas otra; **Abrir carpeta** la abre.
- Con varios monitores, se captura el del juego.
- La imagen se toma cuando el texto del popup está dibujado y ha dejado de moverse. Un popup que no dibuja nada en 15 segundos no tiene captura; su clip se guarda igualmente.

**Capturas HDR** (modo Avanzado, Windows) está en **Automático**: cuando el HDR de Windows está activo en la pantalla del juego, los colores se convierten para que la imagen no se vea lavada. Si eso falla, se hace una captura normal, así que no se pierde nada.

**Para qué logros**, en la sección de capturas de pantalla y en la de clips de **Ajustes >
Capturas**, elige las rarezas que merecen una captura: por ejemplo, capturas de pantalla para los
bronces y clips para las platas y los oros. Las rarezas son las que muestran tus avisos, y mientras
no elijas se captura todo.

**Aviso de tamaño**, más abajo, está desactivado al principio. Elige un tamaño y AW Next te avisa
una vez cuando tus capturas de pantalla y clips juntos lo superan. La página también muestra cuánto
ocupan ahora. Nunca se borra nada por ti.

## Clips de vídeo {#video-clips}

**Videoclip al desbloquear** (**Ajustes > Capturas**) funciona como el vídeo de trofeo de una consola. Está desactivado hasta que lo actives.

1. Mientras un juego seguido está abierto, los últimos segundos se guardan en memoria.
2. Cuando aparece un logro, el tramo de alrededor se guarda como `<folder>\<game>\<achievement> - <date>.mp4`, en `Videos\Achievement Watcher Next` salvo que elijas otra carpeta.
3. Los logros desbloqueados muy seguidos comparten un clip, salvo que **Desbloqueos cercanos** esté en **Uno por logro**.

<div align="center">
<picture><source srcset="../assets/shot/video-clip-panel-800.webp 800w, ../assets/shot/video-clip-panel-1280.webp 1280w, ../assets/shot/video-clip-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/video-clip-panel.png" width="720" height="528" alt="Ajustes, Capturas: la sección Videoclip con su interruptor" loading="lazy" decoding="async"></picture><br>
<sub>La sección Videoclip está en la pestaña Capturas y viene desactivada hasta que la actives</sub>
</div>

### Ajustes de los clips {#clip-settings}

La mayoría de las filas solo aparecen en modo Avanzado. El tamaño indicado debajo es lo máximo que puede ocupar un clip.

| Ajuste | Opciones | Predeterminado |
|---|---|---|
| Duración del clip | De 10 a 60 segundos | 20 s |
| Antes del desbloqueo | De 0 segundos al clip entero. Súbelo si las notificaciones llegan tarde en juegos pesados | La mitad del clip |
| Formato | H.264, HEVC o AV1, en MP4 | H.264 |
| Resolución | Pantalla, 2160p, 1440p, 1080p o 720p, nunca por encima de la pantalla | 1080p |
| Fotogramas por segundo | 30 FPS, 60 FPS o Libre (la frecuencia de tu pantalla) | 30 FPS |
| Calidad | Baja, Media o Alta | Media |
| Sonido | Solo el juego, o todo el PC | Solo el juego |
| Zona grabada | La ventana del juego, o la pantalla completa | Ventana del juego |
| Desbloqueos cercanos | Un clip para todos, o uno por logro | Un clip |
| Grabador (Windows) | AW Next, NVIDIA Instant Replay o AMD Instant Replay | AW Next |
| Eliminar la repetición del controlador | Activado o Desactivado | Desactivado |
| Unir guardados cercanos | Activado o Desactivado | Desactivado |

### Conviene saber {#good-to-know}

- **Coste.** No funciona nada mientras no haya un juego abierto. La grabación usa el codificador de vídeo de la tarjeta gráfica, muy por debajo del 1 % del procesador y unos 70 a 110 MB de memoria. No se escribe nada hasta un desbloqueo.
- **Formato.** H.264 se reproduce en todas partes, Discord y móviles incluidos. HEVC y AV1 hacen archivos más pequeños; AV1 necesita una GeForce RTX 40, Radeon RX 7000, Intel Arc o más reciente. Sin el formato elegido, el clip se graba en H.264. Una tarjeta sin codificador H.264 graba con el procesador, a 1080p y 30 FPS como máximo.
- **Ventana del juego** graba solo el juego, sin otras ventanas ni los popups de AW Next. En Windows 10 la pantalla se recorta a la ventana del juego, así que una ventana encima del juego sí se ve. **Pantalla completa** graba el monitor del juego, popups incluidos. Un juego muy antiguo en pantalla completa exclusiva puede dar imágenes negras.
- **Solo el juego** deja fuera el chat de voz y la música. Si no es posible, se graba todo el PC.
- Con el HDR de Windows activo, los clips reciben la misma corrección de color que las capturas.
- Si el grabador deja de responder, AW Next lo reinicia, y se rinde con ese juego tras cinco intentos.
- Con **NVIDIA o AMD Instant Replay** graba el controlador gráfico. Tras cada desbloqueo guarda su repetición, y el desbloqueo se recorta de ese archivo sin volver a codificar; con AMD, AW Next pulsa tu atajo para guardar Instant Replay. Activa antes Instant Replay y la captura de escritorio en la NVIDIA App o en AMD Software. **Eliminar la repetición del controlador** borra entonces solo el archivo guardado para ese clip, y solo si nada lo cambió. **Unir guardados cercanos** conserva cada repetición hasta 145 segundos (32 archivos o 16 GB como máximo), para que un desbloqueo cercano a otro anterior se recorte entre ambos.

## Volver a ver un recuerdo {#seeing-a-souvenir-again}

- Haz clic derecho en un logro desbloqueado y elige **Ver captura** o **Ver videoclip** para abrirlo en un visor, con **Mostrar en la carpeta** para encontrar el archivo.
- En el overlay, los botoncitos bajo **Desbloqueado** abren el mismo visor. Con mando, izquierda y derecha pasan, A reproduce un clip y B cierra.
- Renombrar el juego o cambiar el idioma de la app no pierde el vínculo.

## Si una prueba o un desbloqueo no aparece {#if-a-test-or-unlock-does-not-appear}

1. Comprueba que las notificaciones están activadas y lee la fila Notificaciones del panel **[Game Health](game-health.md)** del juego.
2. Comprueba que el seguimiento en segundo plano está en marcha.
3. Para el popup, elige un preset válido y prueba de nuevo fuera de un juego a pantalla completa exclusiva, o usa **Automático**.
4. Si un juego a pantalla completa o No molestar ocultan las notificaciones de Windows, activa **Notificaciones prioritarias** y acepta la petición de Windows.
5. Revisa AW Next en los ajustes de notificaciones de Windows.
6. Abre **Ajustes > Avanzado > Diagnóstico** y mira los registros.

Si sigue sin funcionar, consulta [Solución de problemas](troubleshooting.md#notifications-do-not-appear).

<div align="center">

[← Documentación](README.md) · [Página del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
