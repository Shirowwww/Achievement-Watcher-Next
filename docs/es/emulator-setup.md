---
title: "Configuración de logros con Goldberg y GBE Fork"
description: "Diagnostica o repara un juego de Steam emulado con Goldberg o GBE Fork, con copia de seguridad y confirmación antes de cada escritura."
---

# Configuración de logros con Goldberg y GBE Fork

Goldberg y GBE Fork son emuladores de Steam: sustituyen a Steam y escriben cada logro en un archivo de partida. AW Next lee esas partidas y muestra la ventana del logro sobre el juego. También sabe comprobar y reparar la configuración del emulador de un juego cuando falta algo.

## ¿Cómo recibo notificaciones de logros con Goldberg o GBE Fork? {#how-do-i-get-achievement-notifications-with-goldberg-or-gbe-fork}

1. Añade el juego o su biblioteca en **Ajustes → Carpetas**, o ejecuta la **Búsqueda inteligente**.
2. Si el juego se queda al 0 %, haz clic derecho en él y elige **Diagnosticar emulador**, o abre su panel [Game Health](game-health.md).
3. Lee el informe y usa **Aplicar arreglo de emulador…** si propone una reparación.
4. Abre el juego, desbloquea un logro y actualiza AW Next si hace falta.

No se escribe nada en la carpeta de un juego hasta que pidas una reparación.

> [!WARNING]
> Las herramientas de reparación cambian archivos de la carpeta del juego. Úsalas solo con juegos que poseas, y guarda tu propia copia si un juego te importa.

## El esquema y la partida son archivos distintos {#schema-and-save-files-are-different}

Dos archivos distintos se llaman `achievements.json`:

| | Archivo de esquema | Archivo de partida |
|---|---|---|
| Dónde | `<game>\steam_settings\achievements.json` | `%APPDATA%\GSE Saves\<appid>\achievements.json` (o `Goldberg SteamEmu Saves`) |
| Contiene | Los nombres, descripciones e iconos de los logros | Qué logros desbloqueaste |
| Si falta | AW Next puede sacar la lista de otro sitio | El juego muestra 0 % hasta el primer logro |

Un archivo de esquema solo no significa que haya algo desbloqueado, y una partida sin logros es un 0 % normal. Si el emulador guarda en otro sitio (`local_save_path`), AW Next lo sigue.

## Herramientas de reparación {#repair-tools}

Haz clic derecho en un juego y luego en **Emulador y herramientas**.

<div align="center">
<picture><source srcset="../assets/shot/emulator-tools-800.webp 800w, ../assets/shot/emulator-tools.webp 1049w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/emulator-tools.png" width="560" height="336" alt="Menú contextual Emulador y herramientas" loading="lazy" decoding="async"></picture><br>
<sub>Clic derecho en un juego → Emulador y herramientas</sub>
</div>

- **Diagnosticar emulador** indica el emulador, el AppID, cuántos logros hay en el esquema y en la partida, y todo lo que falta o no encaja. No cambia nada.
- **Aplicar arreglo de emulador…** instala el archivo de GBE Fork correcto (`steam_api.dll` o `steam_api64.dll`), construye la lista de logros con sus iconos y escribe `steam_appid.txt` y los archivos de ajustes de GBE si faltan. Antes se hace copia de cada archivo que reemplaza. Si falla algún paso, todo vuelve a como estaba.
- **Quitar DRM de Steam (Steamless)** quita SteamStub del ejecutable del juego cuando el emulador no puede cargar de otro modo. El original se guarda como `*.steamstub.bak`. No sirve para juegos sin SteamStub.
- **Hacer copia de seguridad de GBE/Goldberg** y **Restaurar la última copia de seguridad de GBE/Goldberg** guardan y recuperan los archivos actuales del emulador.
- **Buscar un parche de la comunidad (CrakFiles)…** busca un arreglo en CrakFiles. AW Next no usa CrakFiles de ninguna otra forma, salvo que actives **Aplicar automáticamente un arreglo de la comunidad (CrakFiles)**.

Los juegos de Unreal Engine, cuyos archivos de Steam están en `Engine\Binaries\ThirdParty\Steamworks`, se reparan igual.

### Ajustes del arreglo {#settings-for-the-fix}

**Ajustes → Steam / GBE Fork** (modo Avanzado) reúne las opciones. Todas vienen desactivadas.

<div align="center">
<picture><source srcset="../assets/shot/steam-gbe-panel-800.webp 800w, ../assets/shot/steam-gbe-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/steam-gbe-panel.png" width="720" height="529" alt="Ajustes - Steam / GBE Fork"></picture><br>
<sub>La reparación automática, los interruptores de DLC e identidad, y la eliminación de SteamStub</sub>
</div>

| Ajuste | Qué hace |
|---|---|
| **Arreglar automáticamente los juegos recién detectados** | Repara los juegos nuevos durante un análisis. Desactivado, un análisis no escribe nada en las carpetas de juegos. |
| **Gestionar la propiedad de los DLC** | Hace que el emulador declare todos los DLC como propios (`configs.app.ini`). |
| **Escribir nombre de cuenta e idioma** | Escribe tu nombre de cuenta y tu idioma (`configs.user.ini`). |
| **Quitar automáticamente el DRM SteamStub** | Deja que el arreglo ejecute Steamless por su cuenta. Desactivado, el arreglo manual pregunta antes y el automático deja en paz un juego protegido. |

Ninguno afecta a los logros. Un juego que ya tiene su propio nombre de cuenta lo conserva, salvo que aceptes reemplazarlo.

La tarjeta **Identidad del emulador** fija el **Nombre de la cuenta** y el **Steam ID** que se escriben (vacío conserva tu nombre de perfil y el ID propio de cada juego), y una **Carpeta de partidas guardadas** para cada juego arreglado a partir de entonces (vacío conserva `%APPDATA%\GSE Saves`).

**DLL del emulador** te deja usar tu propio `steam_api.dll` o `steam_api64.dll` en lugar del GBE Fork descargado. AW Next comprueba que de verdad sea un archivo de emulador de Steam del tipo correcto y, si no, lo ignora. **Usar la versión oficial** vuelve a la descarga.

Para deshacer lo que escribieron estos interruptores, haz clic derecho en el juego y elige **Quitar la configuración de emulador de AW Next**. Primero muestra lo que va a quitar, y conserva cada valor que pusiste tú o el repack.

## Definir el AppID manualmente {#set-appid-manually}

Si un juego se asoció al juego de Steam equivocado, haz clic derecho en él y elige **Definir el AppID manualmente…**. El AppID se escribe en `steam_appid.txt` y se recuerda para esa carpeta, así que las reparaciones siguientes lo usan. **Borrar el AppID manual**, en el mismo menú, lo quita.

## Problemas habituales {#common-problems}

**El juego no aparece.** Abre el juego una vez para que el emulador cree su partida, o añade la carpeta que contiene el juego (no un disco entero). Luego ejecuta **Generar configuraciones** en **Ajustes → Carpetas**.

**Todos los logros siguen bloqueados.** Comprueba en este orden:

1. Aún no hay nada desbloqueado: una partida vacía es normal.
2. El esquema no coincide con la partida: ejecuta **Diagnosticar emulador** y repara.
3. El emulador guarda en otro sitio: añade esa carpeta.
4. El AppID es incorrecto: usa **Definir el AppID manualmente…** y vuelve a reparar.

**Faltan descripciones o iconos.** Vuelve a ejecutar **Aplicar arreglo de emulador…**. AW Next no puede mostrar descripciones que ninguna fuente tiene.

**AW Next ve el logro pero el juego no muestra su propia ventana.** El esquema del juego está incompleto: comprueba que `steam_settings\achievements.json` usa los mismos nombres que el archivo de partida.

Algunos juegos no usan los logros de Steam en absoluto, aunque se vendan en Steam, y no se pueden seguir así. Los formatos de archivo y las reglas de detección están en la [referencia técnica de Goldberg/GBE](../goldberg-gbe.md).

---

**Siguiente:** [Configuración de Uplay, R1 y R2](uplay-r2.md), lo mismo para los juegos de Ubisoft que no cargan `steam_api.dll`.

<div align="center">

[← Documentación](README.md) · [Referencia técnica](../goldberg-gbe.md) · [Inicio del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
