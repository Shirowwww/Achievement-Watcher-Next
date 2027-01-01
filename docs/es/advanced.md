---
title: "Herramientas avanzadas"
description: "Las herramientas de mantenimiento de Ajustes, Avanzado: vaciado de cachés, diagnóstico, copia de seguridad del perfil, AppID manuales y restablecimientos."
---

# Herramientas avanzadas

Estas herramientas están en **Ajustes > Avanzado** o en el menú del clic derecho de un juego. La
pestaña Avanzado solo aparece en modo **Avanzado**: cambia el control **Interfaz** arriba de los
Ajustes si no la ves. Volver atrás no hace perder nada.

<div align="center">
<picture><source srcset="../assets/shot/advanced-panel-800.webp 800w, ../assets/shot/advanced-panel-1280.webp 1280w, ../assets/shot/advanced-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/advanced-panel.png" width="720" height="528" alt="Ajustes - Avanzado, configuración y mantenimiento"></picture><br>
<sub>Configuración y mantenimiento; las demás secciones se pliegan debajo</sub>
</div>

## Configuración y mantenimiento {#setup-and-maintenance}

| Herramienta | Qué hace |
|---|---|
| **Reparar los datos de los juegos** | Completa la lista de logros, los iconos y los ajustes del emulador de cada juego de **Requiere atención**. Nunca sustituye una DLL del crack o del emulador. |
| **Arreglar todos los juegos detectados** | Aplica la reparación que corresponda (Steam/GBE Fork o Ubisoft/Uplay R2) a cada juego compatible cuya carpeta se conoce, incluidos los ya configurados. |
| **Vaciar cachés** | Borra solo archivos que se pueden volver a descargar: actualizaciones, listas de logros, iconos y herramientas de emulador. Tus ajustes, partidas y copias de seguridad nunca se tocan. Pruébalo primero cuando una actualización falla una y otra vez. |
| **Revisar de nuevo las listas de logros** | Busca logros añadidos por una actualización de un juego. Se hace solo cada 3 días; el botón lo hace ya. |
| **Actualizaciones automáticas de los datos de logros** | Activado por defecto. Desactívalo solo si mantienes tú mismo los archivos `steam_cache`. |

Otros ajustes salieron de esta pestaña: **Desactivar la aceleración por hardware** y **Juegos
quitados** están en **Ajustes > General**, y **Cuenta principal de Steam** está en **Ajustes >
Cuentas**. Las reparaciones de emuladores tienen sus propias pestañas, **Steam / GBE Fork** y
**Ubisoft / Uplay R1/R2** (modo Avanzado).

## Diagnóstico {#diagnostics}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="Ajustes - Avanzado, diagnóstico" loading="lazy" decoding="async"></picture><br>
<sub>Las versiones y un clic hasta las carpetas de registros y de datos</sub>
</div>

La tarjeta Diagnóstico muestra las versiones de la app y abre la carpeta de registros o la de datos.
**Exportar registros (.zip)** reúne todos los registros en un archivo, con tu nombre de usuario y
cualquier clave, token o contraseña ocultos. Adjúntalo a un informe de error; consulta
[Solución de problemas](troubleshooting.md#open-logs-and-local-data).

## Copia de seguridad del perfil {#profile-backup}

<div align="center">
<picture><source srcset="../assets/shot/profile-backup-panel-800.webp 800w, ../assets/shot/profile-backup-panel-1280.webp 1280w, ../assets/shot/profile-backup-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/profile-backup-panel.png" width="720" height="528" alt="Ajustes - Avanzado, copia de seguridad del perfil" loading="lazy" decoding="async"></picture><br>
<sub>Exportar perfil y Restaurar perfil, en Ajustes → Avanzado</sub>
</div>

**Exportar perfil…** guarda tus ajustes, elecciones de biblioteca, presets, temas, portadas, fondos,
puntos de restauración de GBE y tiempo de juego en un archivo `.awbackup`, para una reinstalación o un
PC nuevo. Las sesiones nunca se guardan: vuelve a iniciar sesión en **Ajustes > Cuentas** después.
**Restaurar perfil…** comprueba todo el archivo y lo aplica en el siguiente inicio. Si la restauración
falla, todo vuelve a como estaba.

**Incluir copias para deshacer** (activado por defecto) guarda las copias que deshacen un arreglo de emulador o un
restablecimiento de logros. Desactívalo para un archivo más pequeño: al restaurar, las copias que ya
están en el PC no se tocan.

**Incluir partidas de emulador** (desactivado por defecto) añade lo que guardan los emuladores de PC: tus logros y las partidas
que algunos juegos guardan junto a ellos (GSE Saves, Goldberg, CODEX, RUNE, OnlineFix, EMPRESS...). Al
restaurar vuelven a las mismas carpetas, salvo en un juego cuya partida sea más reciente en este PC, que
se queda como está. El archivo puede crecer mucho, porque algunos juegos guardan ahí cientos de
megabytes. Las partidas guardadas en otro sitio, por ejemplo en Documentos o en la carpeta del juego, no
se incluyen: para eso hay herramientas como [Ludusavi](https://github.com/mtkennerly/ludusavi).

**Copias automáticas** escribe el mismo archivo según un horario: cada día, cada semana o cada pocas horas, a la hora que elijas, en una carpeta que tú escoges. **Copias conservadas** (7 por defecto) borra los archivos automáticos más antiguos, nunca uno que exportaste tú. **Esperar mientras haya un juego abierto** retrasa la copia hasta que el juego se cierra, y **Hacer copia ahora** crea una al momento. La línea de debajo dice cuándo se hizo la última y cuándo toca la siguiente.

## Partidas guardadas {#game-saves}

**Copiar al cerrar un juego** (desactivado por defecto, en Ajustes > Avanzado > Partidas guardadas) guarda una copia de las partidas del juego de PC que acabas de
cerrar, estén donde estén. Necesita [Ludusavi](https://github.com/mtkennerly/ludusavi), una herramienta gratuita
que instalas tú: AW Next la encuentra si viene de WinGet, Scoop, Cargo o Flatpak, y **Elegir…** indica el
archivo que descargaste. Abre Ludusavi una vez antes, para que encuentre tus carpetas de juegos. Dónde van las
copias, cuántas se conservan y cómo restaurarlas se ajusta allí. El último resultado aparece bajo el ajuste.
Los juegos de consola se omiten, porque sus partidas son del emulador.

## Restablecer los logros de un juego {#reset-a-games-achievements}

Abre el menú del juego, con el engranaje de su página o con un clic derecho, y elige **Restablecer los
logros…**. Todos los logros vuelven a bloquearse para que puedas jugarlo otra vez, y se anuncian como
nuevos cuando los consigues.

<div align="center">
<picture><source srcset="../assets/shot/achievements-800.webp 800w, ../assets/shot/achievements-1280.webp 1280w, ../assets/shot/achievements-1920.webp 1920w, ../assets/shot/achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/achievements.png" width="800" height="493" alt="Una página de juego con el engranaje que abre su menú" loading="lazy" decoding="async"></picture><br>
<sub>El engranaje junto al contador de progreso abre el menú del juego</sub>
</div>

La confirmación lista primero los archivos, y cada uno se copia en
`%APPDATA%\Achievement Watcher Next\backups\achievements\<appid>\<date>\`. Un archivo que no se puede
copiar se deja como está. Los contadores de progreso (`stats.ini`, `stats.bin` y similares) también
se ponen a cero.

| Fuente | Restablecer |
|---|---|
| Emuladores de Steam (Goldberg / GBE y similares, Goldberg SocialClub, Uplay R2) | Sí |
| RPCS3, ShadPS4, KytyPS5, Xenia | Sí; la lista de trofeos o logros se conserva |
| Emuladores de Switch, TrophyNX, Greeny, perfiles de Xbox 360, la mayoría de los ports de PC | **No.** AW Next solo lee la partida guardada o la consola. |
| Steam, GOG Galaxy, Ubisoft Connect, EA, Epic, Xbox | **No.** Tu cuenta guarda esos desbloqueos; solo la cuenta puede borrarlos. |

**Restaurar una copia de seguridad de logros**, en el mismo menú, deshace un restablecimiento.

## Volver a bloquear un solo logro {#re-lock-a-single-achievement}

Haz clic derecho en un logro desbloqueado y elige **Volver a bloquear este logro** para conseguirlo de
nuevo. Los archivos se copian antes, como en un restablecimiento. Cierra el juego primero: un
emulador vuelve a escribir sus desbloqueos al cerrarse el juego, lo que desharía el cambio, así que
AW Next se niega mientras el juego está abierto.

Funciona con las partidas de texto de los emuladores de Steam (Goldberg y GSE, CODEX, RUNE, OnlineFix,
RLD!, 3DM, ALI213, TENOKE, Hoodlum, RAZOR1911, CreamAPI), UniverseLAN, Nemirtingas, Uplay R1 y R2,
GreenLuma y LumaPlay, y con RPCS3, ShadPS4, Xenia, KytyPS5, los ports de Xbox 360 y XLLN. Para las
partidas de SmartSteamEmu y SKIDROW, usa **Restablecer los logros…**.

## Ocultar, quitar o borrar un juego {#hide-remove-or-clear-a-game}

| Entrada | Qué pasa | Cómo deshacerlo |
|---|---|---|
| **Ocultar de la vista** | El juego sale de las vistas de la biblioteca y de las estadísticas, pero se sigue siguiendo y sigue notificando. | En el menú Colecciones, abre **Ocultos**, haz clic derecho en el juego y elige **Volver a mostrar**. |
| **Quitar de AW Next** | El escaneo lo ignora. Pensado para herramientas y carpetas que no son juegos. | **Ajustes > General > Juegos quitados**, al final. |
| **Borrar los datos de este juego…** | Borra todo lo que AW Next guarda del juego: partidas de logros (copiadas antes), tiempo de juego, caché, ajustes del juego y los ajustes de emulador que escribió AW Next. | Nada que deshacer: el siguiente escaneo lo encuentra como un juego nuevo. |

## Renombrar un juego {#renaming-a-game}

**Ajustes del juego > Renombrar…** en el menú del clic derecho cambia el nombre con el que aparece un
juego, también en las notificaciones y en las carpetas de capturas y clips. La búsqueda sigue
encontrando el nombre original. **Restaurar el nombre original** lo deshace. **Ajustes del juego >
Ordenar como…** cambia solo dónde se ordena, por ejemplo «The Witcher 3» en la W.

**Ajustes > General > Títulos de juegos en mi idioma**, activado por defecto, muestra los juegos de
Steam con su título en tu idioma de logros. Un nombre que pongas tú siempre manda.

## Editar el tiempo de juego de un juego {#editing-a-games-playtime}

**Logros y tiempo de juego > Editar tiempo de juego…** en el menú del clic derecho sustituye el tiempo
total de un juego. Escribe horas (`12.5`) u horas y minutos (`12h30` o `12:30`). Las sesiones
siguientes se suman. Un juego que tienes en Steam nunca baja del tiempo que indica Steam.

## Otro idioma de logros para un juego {#a-different-achievement-language-for-one-game}

**Ajustes del juego > Idioma de los logros** en el menú del clic derecho muestra los logros y
notificaciones de un juego en otro idioma. **El mismo que la aplicación** vuelve a la elección
general.

## Añadir un juego a mano {#add-a-game-manually}

El `+` junto a la búsqueda de la biblioteca añade un juego a partir de su título y su ejecutable, con
plataforma y AppID de Steam opcionales. Úsalo para un juego que nada detecta. Se puede lanzar y cuenta
el tiempo de juego; sin logros muestra **Sin logros** y queda fuera de las estadísticas de progreso.
Añadir el AppID más tarde trae sus logros.

## Definir a mano el AppID de un juego {#set-a-games-appid-by-hand}

Cuando un nombre de carpeta encaja con varios juegos de Steam y se eligió el equivocado, haz clic
derecho en el juego y elige **Definir el AppID manualmente…**. La elección se guarda para esa carpeta
y se escribe en `steam_appid.txt`; **Borrar el AppID manual** la deshace. **Corregir el archivo de
identificación del juego** en Game Health hace lo mismo desde el panel.

## Marcar un logro como desbloqueado {#mark-an-achievement-as-unlocked}

Un logro que ninguna fuente ve (conseguido antes de instalar AW Next, o que un emulador nunca guardó)
se puede marcar con **Marcar como desbloqueado manualmente** en su menú del clic derecho. **Anular
desbloqueo manual** lo deshace. Un restablecimiento también lo borra. **Marcar como desbloqueado el…** pide antes la fecha y la hora, y **Cambiar la fecha de desbloqueo…** la corrige después.

## Pasos dentro de un logro {#steps-under-an-achievement}

Un logro largo se puede dividir en pasos que escribes y marcas tú. Pasa el ratón por encima y abre
**Pasos**, o haz clic derecho y elige **Añadir pasos**, luego escribe un paso y pulsa Intro. Los pasos
solo llenan la barra del logro; el desbloqueo sigue viniendo del juego. El overlay también los
muestra. **Pasos** en la cabecera del juego exporta la lista para compartirla, o importa una.
**Explorar pasos compartidos**, en el mismo menú, lista las listas que otros jugadores enviaron a la
[galería de pasos](../gallery/steps/) para este juego e importa la que elijas; **Compartir estos
pasos** envía los tuyos desde la app, con un nombre, una descripción y créditos.

## Herramientas de emulador y reparación {#emulator-and-repair-tools}

Las reparaciones de emulador están en las pestañas **Steam / GBE Fork** y **Ubisoft / Uplay R1/R2** y
en el menú **Emulador y herramientas** de cada juego. Con **Buscar actualizaciones de GBE Fork**
activado, la versión de GBE Fork que descargó AW Next se mantiene al día en segundo plano, comprobada
como mucho una vez al día. Las guías:

- [Configuración de Goldberg / GBE](emulator-setup.md) - diagnosticar y reparar un juego de Steam emulado
- [Configuración de Uplay, R1 y R2](uplay-r2.md) - el equivalente para Ubisoft
- [Referencia de Goldberg / GBE](../goldberg-gbe.md) - formatos de archivo y reglas de detección

**Quitar la configuración de emulador de AW Next** deshace solo lo que AW Next escribió en el
`configs.user.ini` de un juego, nunca tus propios valores, y muestra antes lo que va a quitar.

**Aplicar la corrección de logros de GOG (UniverseLAN)…** aparece en un juego de GOG que trae una dll
de Galaxy. Instala la versión de UniverseLAN que corresponde y guarda la dll original como copia.

**Deshacer el cambio de emulador** en [Game Health](game-health.md#the-repairs) devuelve los archivos
originales del juego después de una reparación que los sustituyó.

> [!WARNING]
> Las reparaciones hacen copias de seguridad, pero aun así cambian archivos del juego. Úsalas solo
> con juegos que tengas.

<div align="center">

[← Documentación](README.md) · [Solución de problemas](troubleshooting.md) · [Página del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
