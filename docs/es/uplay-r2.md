---
title: "Configuración de Goldberg Uplay, R1 y R2"
description: "Configura los logros de los juegos de Ubisoft compatibles con los cargadores Uplay R1 y R2, y repáralos con seguridad."
---

# Configuración de Goldberg Uplay (R1 y R2)

Algunos juegos de Ubisoft pasan por el cargador Goldberg Uplay en lugar de por Ubisoft Connect. AW Next sabe configurar ese cargador para que sus logros se registren. Nunca toca los juegos instalados con el Ubisoft Connect oficial.

Hay dos tipos de cargador: **R2** para juegos de más o menos 2019 en adelante y **R1** para los anteriores. AW Next averigua cuál usa un juego y repara ese.

> [!WARNING]
> La reparación cambia archivos del juego. Úsala solo con juegos que poseas.

## Reparar un juego {#repair-a-game}

1. Añade la biblioteca del juego en **Ajustes > Carpetas** y deja que se analice.
2. Abre el panel **Game Health** del juego y lee **Diagnosticar configuración de Uplay R1/R2**.
3. Ejecuta **Aplicar la corrección de logros de Ubisoft…** y abre el juego una vez.

Antes se hace copia de cada archivo que cambia la reparación en `<game>\.aw-backups\`, y se devuelve a su sitio si la reparación falla.

**Ajustes > Ubisoft / Uplay R1/R2** (modo Avanzado) ofrece las mismas herramientas para muchos juegos a la vez:

<div align="center">
<picture><source srcset="../assets/shot/uplay-r2-panel-800.webp 800w, ../assets/shot/uplay-r2-panel-1280.webp 1280w, ../assets/shot/uplay-r2-panel.webp 1484w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/uplay-r2-panel.png" width="720" height="535" alt="Ajustes - Ubisoft / Uplay R2"></picture><br>
<sub>Los archivos del cargador se comprueban antes de tocar ningún juego</sub>
</div>

- **Arreglar automáticamente los juegos recién detectados**: el mismo interruptor que en Steam / GBE Fork. Desactivado por defecto.
- **Reparar juegos Uplay R1/R2 detectados**: repara de una vez todos los juegos detectados, tras confirmar.
- **Importar o reemplazar DLL** / **Restaurar DLL integradas**: usa tu propio cargador o vuelve al que trae AW Next. Tu archivo debe ser un cargador Uplay que funcione y del tipo correcto.

## Vincular un juego desconocido con su versión de Steam {#linking-an-unmapped-game-to-its-steam-release}

AW Next usa la versión de Steam de un juego de Ubisoft para dar nombre a sus logros, y la encuentra solo en la mayoría de los juegos. Cuando no puede, haz clic derecho en el juego y elige **Identificar el juego (ID de aplicación de Steam)**. Se rechaza una vinculación que no puede confirmar, porque una equivocada le daría al juego la lista de otro. Abrir una vez la página de logros del juego en Ubisoft Connect puede ayudar con algunos títulos, como Brawlhalla o The Crew 2.

## Un juego que nunca pide un logro {#a-game-that-never-asks-for-an-achievement}

Algunos juegos (Avatar: Frontiers of Pandora, por ejemplo) creen que la sesión está cerrada y nunca piden logros, así que no se registra nada aunque la configuración parezca correcta. Cuando Game Health lo detecta, ofrece **Activar los logros sin conexión**. Esto añade una clave de relleno junto al juego: no interviene ninguna cuenta y no se envía nada a ningún sitio. Nunca se añade sola, porque puede romper algunos juegos.

**Abre el juego una vez después de activarlo.** **Desactivar los logros sin conexión** quita la clave. Esto solo afecta a los cargadores R2.

## El proxy de logros {#the-achievement-proxy}

Algunas versiones no admiten la corrección de Ubisoft: una copia RELOADED cuyo cargador Uplay solo pasa cada llamada al crack, un juego que comprueba la firma de su cargador o una configuración que la corrección deja rota. Para esos casos, AW Next puede instalar un proxy de logros, basado en [Ubisoft_Ach_Hub](https://github.com/Mofi317/Ubisoft_Ach_Hub) de Mofi. El cargador propio del juego sigue funcionando: el proxy se coloca delante y copia cada logro que el juego otorga donde AW Next lo lee.

1. Activa **Ajustes > Ubisoft / Uplay R1/R2 > Proxy de logros**. Viene desactivado.
2. Abre el panel **Game Health** del juego y elige **Configurar el proxy de logros**. AW Next elige la versión adecuada para el juego y la descarga una sola vez.
3. Abre el juego y desbloquea un logro.

**Quitar el proxy de logros**, en Game Health o en el menú del juego, devuelve los archivos originales tal cual. Si el juego deja de arrancar con el proxy, quítalo.

## Los logros siguen al 0 % {#achievements-remain-at-0}

- Vuelve a ejecutar **Diagnosticar configuración de Uplay R1/R2** después de una actualización del juego, porque las actualizaciones suelen deshacer la reparación.
- Deja activado el **Registro de diagnóstico** (viene así) en **Ajustes > Ubisoft / Uplay R1/R2**. El cargador escribe entonces `upc_r2.log` (o `upc_r1.log`) junto a su DLL, y Game Health lo lee para saber qué pidió el juego.
- Revisa `%APPDATA%\Achievement Watcher Next\logs\parser.log`.

Si tu antivirus borra un archivo del cargador, Game Health lo indica y ofrece permitir la carpeta y devolver los archivos. Consulta [los archivos del emulador aparecen como amenaza](troubleshooting.md#the-emulator-files-are-flagged).

Los detalles técnicos están en la [referencia de Uplay R1/R2](../uplay-reference.md).

<div align="center">

[← Documentación](README.md) · [Solución de problemas](troubleshooting.md) · [Inicio del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
