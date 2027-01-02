---
title: "Fuentes compatibles"
description: "Todas las fuentes de juegos que lee Achievement Watcher Next - Steam, GOG, Epic, Ubisoft, EA, Xbox PC, emuladores y RetroAchievements - y lo que necesita cada una."
---

# Fuentes compatibles

Una **fuente** es un sitio donde AW Next lee logros: un lanzador, el archivo de partida de un emulador de Steam, un emulador de consola o un port para PC. Cada una tiene su interruptor:

- **Ajustes > Fuente**: las plataformas oficiales, las partidas compatibles con Steam y la memoria de la biblioteca.
- **Ajustes > Consolas y ports**: emuladores de consola, RetroAchievements, ports recompilados, y arreglos y ports para PC.
- **Ajustes > Cuentas**: todos los inicios de sesión opcionales (consulta [Cuentas conectadas](#connected-accounts)).

No hace falta clave de Steam Web API ni cuenta. Después de activar una fuente, actualiza la biblioteca.

<div align="center">
<picture><source srcset="../assets/shot/sources-panel-800.webp 800w, ../assets/shot/sources-panel-1280.webp 1280w, ../assets/shot/sources-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/sources-panel.png" width="720" height="528" alt="Ajustes - Fuentes de juegos"></picture><br>
<sub>Cada fuente tiene su interruptor; el escudo marca las plataformas oficiales</sub>
</div>

## Bibliotecas de las plataformas oficiales {#official-platform-libraries}

Leen los datos del propio lanzador y llevan un escudo en **Ajustes > Fuente**. Cada fila indica también si su cuenta está conectada, con un enlace a **Ajustes > Cuentas**.

| Fuente | Qué lee AW Next | Qué necesita |
|---|---|---|
| **Steam** | Tus juegos y logros, desde los archivos de Steam en este PC | Steam instalado |
| **GOG Galaxy** | Los datos locales de Galaxy, las partidas antiguas de GOG y UniverseLAN | GOG Galaxy instalado, o un juego con UniverseLAN |
| **Ubisoft Connect** | Los datos locales de Ubisoft Connect y las partidas antiguas de Uplay; con cuenta, tus juegos de Ubisoft | Ubisoft Connect instalado, o una cuenta |
| **Epic Games** | Los juegos instalados; con cuenta, toda tu biblioteca y sus logros | El lanzador de Epic Games, o una cuenta |
| **Xbox PC** | Los juegos de Game Pass y Microsoft Store instalados; con cuenta, tu biblioteca y sus logros | La aplicación Xbox, o una cuenta |
| **EA Desktop** | Los juegos abiertos desde la aplicación EA, según su registro local; con cuenta, tus juegos de EA | La aplicación EA, o una cuenta |
| **Rockstar Games Launcher** | Los juegos que instaló; con cuenta, qué logros desbloqueaste y los juegos que jugaste aquí y desinstalaste | El lanzador; una cuenta para los logros |

**Steam**, **Epic Games** y **Xbox PC** ofrecen **Ninguno**, **Instalados** (los juegos de este PC) o **En propiedad** (todo lo que tiene la cuenta, que necesita la cuenta). **GOG Galaxy** ofrece **Ninguno**, **Instalados** o **Jugados**, que también conserva los juegos desinstalados.

> [!NOTE]
> Los logros de Steam se leen de los archivos de Steam en este PC, así que un perfil privado funciona con todos los juegos jugados aquí, y un recuadro se actualiza en cuanto Steam registra un logro. Los juegos añadidos con LuaTools o SteamTools se leen aunque **Steam** esté en **Ninguno**. Activa **Juegos del cliente de Steam** en Notificación si también quieres la ventana emergente de AW Next para ellos (consulta [Notificaciones](notifications.md#games-steam-runs)).

> [!NOTE]
> Sin cuenta, **EA Desktop** muestra un juego después de su primer inicio desde la aplicación EA, y los juegos del **Rockstar Games Launcher** muestran todos sus logros bloqueados.

### Cuentas conectadas {#connected-accounts}

**Ajustes > Cuentas** reúne todos los inicios de sesión. Todos son opcionales, cada uno añade lo que este PC no ve por sí solo, y cada sesión se guarda cifrada en este PC. Una biblioteca conectada sigue a la cuenta por sí sola, después de cada inicio y cada 6 horas; **Actualizar ahora** la trae al momento.

| Cuenta | Qué añade conectarla |
|---|---|
| **Steam** | Con la fuente Steam en **En propiedad**: **Añadir los juegos que posees** y **Añadir los juegos compartidos contigo a través de Familia de Steam** (desactivados por defecto, porque alargan mucho el primer análisis). La primera también recupera los juegos en los que desbloqueaste logros y que ya no tienes. Un juego del que no hay nada legible en este PC se lee desde tu perfil de Steam, cuyos detalles de juego deben ser públicos. **Ocultar los juegos que ya no están en tu biblioteca de Steam** quita los restos. Inicias sesión en la propia página de Valve. |
| **Epic Games** | Tus logros desbloqueados y, con **En propiedad**, toda tu biblioteca. Los nombres, descripciones y rareza de los juegos instalados funcionan sin cuenta. |
| **Xbox PC** | Logros y rareza desde Xbox Network y, con **En propiedad**, juegos jugados solo en otro sitio. |
| **PlayStation** | Tus juegos y trofeos de PlayStation, con el porcentaje propio de Sony para cada trofeo. La sesión dura semanas y se renueva sola. También puedes añadir por su nombre un juego que no tienes. Un juego de otra tienda que también salió en PlayStation muestra su platino real (consulta el [modo trofeos](notifications.md#trophy-mode)). |
| **EA** | Los logros de los juegos de EA de tu cuenta, incluidos los que la aplicación EA no registra en este PC. |
| **Ubisoft** | Los juegos que posee tu cuenta de Ubisoft, instalados en este PC o no, con sus logros y fechas de desbloqueo; lo que Ubisoft Connect registra en este PC sigue prevaleciendo. AW Next abre la página de inicio de sesión de Ubisoft y nunca ve tu contraseña. Marca **Remember me** allí, o la sesión dura solo unas tres horas. La biblioteca se vuelve a pedir en un análisis cuando tiene 6 horas. |
| **Rockstar Games** | Qué logros desbloqueaste, y cuándo, en los juegos que instaló el Rockstar Games Launcher. Un juego cuya lista falta en `Documents\Rockstar Games\Social Club\Titles` se queda todo bloqueado. |
| **RetroAchievements** | Tus juegos de emulador. Consulta [RetroAchievements](#retroachievements). |

La misma pestaña tiene otras tres tarjetas:

- **Cuenta principal de Steam**: con varias cuentas de Steam en este PC, mostrar solo los logros de una.
- **Bibliotecas de Steam**: cada carpeta de biblioteca de Steam de este PC. Desactiva una para dejar fuera sus juegos, por ejemplo un disco que solo usas como almacén.
- **Importar desde una PS3 o PS4**: para una consola con jailbreak en tu red doméstica, cuando no puedes iniciar sesión en PSN. Escribe la dirección IP de la consola, pulsa **Buscar cuentas**, elige una y luego **Importar trofeos**. Los archivos de trofeos se leen por FTP y nunca se escribe nada en la consola. El puerto FTP es 21 en PS3 y 2121 en PS4, salvo que lo hayas cambiado.

Un recuadro lleva una pequeña insignia con lo que la cuenta le dijo a AW Next: comprado en esa tienda, compartido a través de Familia de Steam o ya no está en tu biblioteca.

## Partidas compatibles con Steam {#steam-compatible-saves}

AW Next lee los archivos que escriben los emuladores de Steam: **Goldberg** y **GBE Fork** (que AW Next también sabe instalar y reparar), **GreenLuma**, **LumaPlay**, **SmartSteamEmu**, **CreamAPI**, los emuladores de **Nemirtingas** y versiones de la scene como **CODEX**, **RUNE** y **CPY**. Si un juego guarda en un sitio poco habitual, añade su carpeta en **Ajustes > Carpetas**.

<div align="center">
<picture><source srcset="../assets/shot/folders-panel-800.webp 800w, ../assets/shot/folders-panel-1280.webp 1280w, ../assets/shot/folders-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/folders-panel.png" width="720" height="528" alt="Ajustes - Carpetas" loading="lazy" decoding="async"></picture><br>
<sub>Las carpetas que AW Next revisa por su cuenta y las que añades tú: las partidas de un juego o toda una biblioteca</sub>
</div>

Una copia portable de CODEX, RUNE o CPY guarda sus partidas dentro de la carpeta del juego: añade esa carpeta y el juego aparece, incluso antes de su primer logro (se muestra al 0 %). También puedes añadir toda una biblioteca de juegos.

Cuando una carpeta no sirve, AW Next dice por qué: no contiene ningún archivo de logros legible, nada relacionado con logros, o una versión de la **aplicación EA**, cuyos logros están en la cuenta de EA y llegan por la fuente EA.

Hay cinco casos con trato propio:

- **Goldberg SocialClub**: la variante de Rockstar, con su propio interruptor. También muestra GTA IV Complete Edition de Razor1911, que no registra logros; Game Health ofrece pasarlo a GBE Fork.
- **Red Dead Redemption 1 y 2**: una copia sin conexión no registra logros, ni siquiera con un emulador de Steam. Un mod los escribe donde AW Next los lee. Para [Red Dead Redemption 2](https://www.nexusmods.com/reddeadredemption2/mods/6054), carga tu partida y pulsa F5 en el juego: también recupera lo que ya habías hecho. El de [Red Dead Redemption](https://www.nexusmods.com/reddeadredemption/mods/555) funciona solo, pero únicamente cuenta los logros conseguidos después de instalarlo, y no lo hemos probado nosotros.
- **anadius (EA)**: los logros del emulador de EA de anadius se leen sin configurar nada y se asocian a los logros de Steam del juego. Un juego que ya no se vende en Steam no se encuentra.
- **RUNE Ubisoft Connect**: se encuentra sin añadir carpetas y sigue el interruptor **RUNE (Uplay R2)**.
- **Uplay R2**: juegos de Ubisoft que usan el cargador Goldberg Uplay. Sus herramientas están en **Ajustes > Ubisoft / Uplay R1/R2**; consulta [Configuración de Uplay R2](uplay-r2.md).

Si uno de estos juegos no muestra logros, su panel **Game Health** nombra la pieza que falta. Consulta [Game Health](game-health.md) y [Configuración de Goldberg / GBE](emulator-setup.md).

## Emuladores de consola {#console-emulators}

Estos interruptores están en **Ajustes > Consolas y ports**, en **Emuladores**. Cada línea indica cuántos juegos ha encontrado.

<div align="center">
<picture><source srcset="../assets/shot/consoles-ports-panel-800.webp 800w, ../assets/shot/consoles-ports-panel-1280.webp 1280w, ../assets/shot/consoles-ports-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/consoles-ports-panel.png" width="720" height="528" alt="Ajustes, Consolas y ports: los interruptores de RPCS3, shadPS4, KytyPS5 y Xenia, cada uno con el número de juegos que ha encontrado" loading="lazy" decoding="async"></picture><br>
<sub>Activa los emuladores que uses; cada línea cuenta los juegos que ha encontrado</sub>
</div>

| Emulador | Consola | Archivo de trofeos / logros |
|---|---|---|
| **RPCS3** | PlayStation 3 | `TROPUSR.DAT` junto a la lista de trofeos |
| **ShadPS4** | PlayStation 4 | `TROP*.XML` en su carpeta `game_data` |
| **KytyPS5** | PlayStation 5 | `_Trophies` junto al emulador |
| **Xenia** | Xbox 360 | Los archivos `.gpd` del perfil |

Los logros se anuncian en directo. AW Next sigue los ajustes de cada emulador cuando mueve sus datos (un disco de RPCS3 reasignado, el `storage_root` de Xenia, las carpetas de juegos del lanzador de KytyPS5), así que una carpeta de datos movida también se puede añadir directamente en **Ajustes > Carpetas**. En KytyPS5 solo cuenta el usuario con el que se ejecuta el juego.

Mientras RPCS3 está abierto, el atajo del [overlay](overlay.md) abre el juego en curso.

## RetroAchievements {#retroachievements}

Los juegos de un emulador conectado a RetroAchievements llegan desde tu cuenta. Activa el interruptor **RetroAchievements** en **Ajustes > Consolas y ports** y después escribe tu nombre de usuario y la **Clave Web API** de retroachievements.org/settings en **Ajustes > Cuentas**.

<div align="center">
<picture><source srcset="../assets/shot/retroachievements-panel-800.webp 800w, ../assets/shot/retroachievements-panel-1280.webp 1280w, ../assets/shot/retroachievements-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/retroachievements-panel.png" width="720" height="528" alt="Ajustes, Fuentes: el interruptor de RetroAchievements sobre las tarjetas de cuenta" loading="lazy" decoding="async"></picture><br>
<sub>La tarjeta de la cuenta de RetroAchievements</sub>
</div>

Cada juego al que jugaste llega solo, con fechas de desbloqueo, puntos y rareza. Los logros nuevos aparecen en segundos mientras está abierto un emulador como RetroArch, DuckStation, PCSX2, PPSSPP o Dolphin, o mientras el juego se ejecuta desde el ejecutable que le asignaste en AW Next (una recompilación o un port para PC con RetroAchievements integrado), y en pocos minutos si no.

Deja RetroAchievements activado en el emulador, porque es quien envía tus logros. Para ver solo la ventana de AW Next, oculta la del emulador: en RetroArch, **Settings > Achievements > Visibility > Unlock Notifications**. RetroBat reescribe `retroarch.cfg` en cada inicio, así que cierra RetroBat y añade esta línea a `RetroBat\emulationstation\.emulationstation\es_settings.cfg`:

```xml
<string name="global.retroarch.cheevos_visibility_unlock" value="false" />
```

Usa `cheevos_visibility_mastery` de la misma forma para la ventana de maestría.

## Ports recompilados y otras fuentes {#recompiled-ports-and-other-sources}

La mayoría los encuentra la **Búsqueda inteligente** en tus bibliotecas de juegos, a menudo antes de su primer logro. Si no, añade su carpeta en **Ajustes > Carpetas**.

| Fuente | Interruptor | Qué cubre |
|---|---|---|
| **Juegos de Xbox 360 recompilados para PC** | **Xbox 360 Recomp** | Ports de ReXGlue y XEXRecomp y similares, como Sonic Unleashed, Blue Dragon, Lost Odyssey, Fable II, Forza Motorsport 4 o Saints Row (se reconocen más de ochenta). La lista sale de los archivos del juego y la rareza de Exophase. Los juegos de XEXRecomp escriben sus logros en una carpeta `hdd` junto al juego: la **Búsqueda inteligente** los detecta; si no, añade la carpeta del juego en **Ajustes > Carpetas**. |
| **Perfil de consola Xbox 360** | **Xenia** | El perfil de una Xbox 360 modificada (RGH o JTAG) con Aurora. En **Ajustes > Consolas y ports > Importar desde una Xbox 360**, activa el servidor FTP de Aurora, escribe la dirección IP de la consola, pulsa **Buscar perfiles** y luego **Importar logros** (el usuario FTP predeterminado de Aurora es xboxftp / xboxftp). El perfil se copia en la carpeta de AW Next y no se escribe nada en la consola. Vuelve a importar después de jugar para tener los logros nuevos. También sirve un perfil copiado a mano: el archivo con el id del perfil como nombre en `Hdd1:\Content\<profile id>\FFFE07D1\00010000\`, cuya carpeta añades en **Ajustes > Carpetas**. |
| **Nintendo Switch modificada** | **TrophyNX / Greeny** | Los juegos que [TrophyNX](https://github.com/Imp3r1us/TrophyNX) o [Greeny](https://github.com/JhondyDario/Greeny) siguen en la consola. Añade la tarjeta SD, o una copia de su carpeta `switch/TrophyNX` o `config/greeny`, en **Ajustes > Carpetas**, o cópialas por tu red local con **Ajustes > Consolas y ports > Importar desde una Nintendo Switch**. No se escribe nada en la tarjeta ni en la consola. Un juego seguido por los dos aparece como dos tarjetas. |
| **Juegos de PS4 portados a PC** | **PS4 Recomp** | Bloodborne, la colección Uncharted, God of War III Remastered, MediEvil, Ratchet & Clank (ReCasted), Crash Team Racing Nitro-Fueled y muchos más, incluidos los ports instalados con Quiver Launcher. La lista de trofeos sale del volcado del juego original al que apunta el port. |
| **Juegos de PS3 portados a PC** | **PS3 Recomp** | Ports de ps3recomp y RACiT, y ports de RecompLauncher como Vajra (*Asura's Wrath*), y ports que guardan sus trofeos en `userdata/trophies`, como God of War Collection PC (una tarjeta por juego). La lista de trofeos sale de tu propia copia del juego (carpeta `PS3_GAME` o `.iso` descifrada). |
| **Juegos de PS5 portados a PC** | **PS5 Recomp** | Ports de AnyPS5 y AnyKyty como Astro's Playroom (PlayroomNative) y Astro Bot (AstroHybrid). Escriben sus logros en una carpeta `_trophy` junto a la carpeta `app0` del juego, y la lista de trofeos sale del propio juego. La **Búsqueda inteligente** detecta estos ports; si no, añade la carpeta del port en **Ajustes > Carpetas**. Demon's Souls PC no registra trofeos de momento, así que no aparece. |
| **Dead Space 2 MarkerPatch, Alice: Madness Returns MadnessPatch** | **Arreglos y ports de juegos**, **MadnessPatch** | Una copia de Steam con el mod se encuentra sola. No se lee nada mientras `AchievementSupport` del mod esté desactivado. |
| **Ports para PC** | **PC Ports** | *Link's Awakening DX HD* (LADXHD Updated) y ports recompilados como *Twilight Princess* (Dusklight), *Super Mario 64* (Ghostship), *Diddy Kong Racing* (DKR-R), *Super Mario Bros. Remastered*, *Super Mario Sunshine* (SMS Launcher), *inFAMOUS Second Son* (ISS-Port), *inFAMOUS First Light* (IFL-Port), *Shadow of the Colossus* (SOTC-Port), *The Last Guardian* (TLG-Port), *Demon's Souls* (Regaliant), *Super Mario All-Stars*, *Road Rash 64 Recompiled*, *F-Zero X* (G-Diffuser) y *Pikmin* 1 y 2 (Open Nectar), *Breath of the Wild* (Savage Wind), *Super Mario Galaxy* 1 y 2 (SuperNova y Nebula). Ghostship, Super Mario All-Stars, G-Diffuser y Open Nectar guardan junto al juego: añade su carpeta o deja que la Búsqueda inteligente los encuentre. Los juegos de Switch recompilados para PC, como *Tears of the Kingdom* y *Super Mario Odyssey*, muestran la lista de logros de [TrophyNX](https://github.com/Imp3r1us/TrophyNX), leída de su partida guardada. Si un port también tiene logros propios, haz clic derecho en el juego y elige cuáles mostrar en **Ajustes del juego > Lista de logros**. |
| **Games for Windows LIVE** | **XLiveLessNess** (en Fuente) | Instalaciones de XLiveLessNess, DLC incluidos. |
| **FINAL FANTASY VII (2013)** | ninguno | Se encuentra solo en Documents. |
| **Recordar logros vistos** | **Memoria de la biblioteca** | Mantiene un juego en la lista cuando su partida ya no está, con los logros que AW Next vio. |
| **Juegos añadidos a mano** | ninguno | Un juego añadido por título y ejecutable. Consulta [Herramientas avanzadas](advanced.md#add-a-game-manually). |

## Listas de un programa complementario {#lists-from-a-companion-program}

Para autores de herramientas que siguen un juego que AW Next no sabe leer. Escribe los desbloqueos como lo hace RUNE, en una carpeta con un número propio, por ejemplo `C:\Users\Public\Documents\Steam\RUNE\1201707`, y pon la lista de logros al lado, en `aw-achievements.json`. AW Next muestra el juego y anuncia sus desbloqueos.

`aw-achievements.json` y luego `achievements.ini`:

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

`name`, `appid` (el mismo número que la carpeta) y al menos un logro son obligatorios. Cada `name` de la lista corresponde a una sección de `achievements.ini`. `type` es opcional: P, G, S o B para platino, oro, plata o bronce. Las imágenes son direcciones web o archivos de esa carpeta. AW Next nunca cambia la lista ni busca el número en Steam.

## Metadatos de Steam sin clave de API {#steam-metadata-without-an-api-key}

AW Next no necesita clave de Steam Web API ni cuenta de Steam para las listas de logros. Salen de fuentes públicas (primero el punto de acceso público de Steam, luego la página de Steam Community y luego SteamHunters), en tu idioma, y se guardan en `%APPDATA%\Achievement Watcher Next\steam_cache\schema`, así que los juegos ya vistos funcionan sin conexión.

Un logro que el desarrollador retiró solo cuenta si lo conseguiste, como en Steam. Los logros de DLC muestran el nombre de su DLC bajo el título.

Una actualización de un juego puede añadir logros sin avisar, así que una lista guardada se vuelve a comprobar cada 3 días. Para comprobarla al momento, usa **Ajustes > Avanzado > Revisar de nuevo las listas de logros**. **Actualizaciones automáticas de los datos de logros**, en el mismo sitio, apaga la comprobación automática; el botón sigue funcionando.

## Fuentes que no ves {#sources-you-do-not-see}

En modo **Simple**, **Ajustes > Fuente** oculta algunas filas poco usadas (GreenLuma, LumaPlay, los emuladores de Nemirtingas, Goldberg SocialClub) mientras ningún juego de tu biblioteca venga de ellas. Vuelven en cuanto hacen falta, y **Avanzado** las muestra siempre todas.

---

*Configuración según la fuente: [Goldberg / GBE](emulator-setup.md) · [Uplay R2](uplay-r2.md) · [Game Health](game-health.md)*

<div align="center">

[← Documentación](README.md) · [Inicio del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
