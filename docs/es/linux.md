---
title: "Rastreador de logros para Linux y Steam Deck"
description: "Instala el AppImage y mantenlo actualizado, asigna el overlay a una tecla en GNOME o KDE y ejecuta tus juegos con Steam, Proton, Lutris, Heroic o Bottles."
---

# Seguimiento de logros en Linux y Steam Deck

AW Next funciona de forma nativa en Linux (x64), no a través de Wine. Sigue los juegos que se ejecutan con Steam y Proton, Wine, Lutris, Heroic o Bottles, los juegos nativos de Linux y los emuladores compatibles, con la misma biblioteca, las mismas ventanas, el mismo overlay y el mismo tiempo de juego que en Windows.

La versión de Linux es una **beta**: se ha probado en GNOME y KDE Plasma y con juegos de prueba, pero no en muchos equipos reales. Si algo no funciona, lo que más ayuda es una [incidencia](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) con tu distribución, tu escritorio y tus registros.

## Instalación {#install}

1. Descarga `Achievement.Watcher.<version>.AppImage` de la [última versión](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest).
2. Ponlo en una carpeta tuya, como `~/Applications`, y hazlo ejecutable: en el gestor de archivos, **Propiedades > Permitir ejecutar el archivo como un programa**, o en una terminal:

   ```bash
   chmod +x Achievement.Watcher.*.AppImage
   ```

3. Ábrelo y sigue la guía del primer inicio (consulta [Primeros pasos](getting-started.md)).

Si no arranca, instala FUSE 2: `libfuse2t64` en Ubuntu 24.04 y posteriores, `libfuse2` en Ubuntu y Debian más antiguos, `fuse-libs` en Fedora, `fuse2` en Arch.

AW Next se añade al menú de aplicaciones. **Ajustes > General > Iniciar con el sistema** lo abre en la bandeja en cada inicio de sesión. Tus datos están en `~/.config/Achievement Watcher Next`.

## Actualizaciones {#updates}

El AppImage se actualiza solo desde las mismas versiones que la aplicación de Windows, después de preguntarte. Si hay un juego abierto, espera a que se cierre. Las versiones nightly se actualizan igual (consulta [Versiones nightly](getting-started.md#nightly-builds)).

El archivo nuevo lleva la nueva versión en el nombre. Si creaste tu propio lanzador para el AppImage, apúntalo a `~/.local/bin/achievement-watcher`, que siempre sigue al archivo actual.

## Escritorios compatibles {#supported-desktops}

Probado en GNOME y KDE Plasma (Wayland y X11), y en Hyprland y COSMIC. Otros escritorios pueden funcionar, pero no se han probado.

- **Wayland**: AW Next se reinicia una vez a través de XWayland para que sus ventanas y su overlay queden por encima de los juegos. Sin XWayland (`xwayland.enabled = false` en Hyprland) funciona igualmente, pero el escritorio coloca las ventanas como ventanas normales, y una ventana le quita el teclado al juego mientras se muestra.
- **Bandeja**: KDE y COSMIC muestran el icono tal cual. GNOME necesita la extensión AppIndicator (activada por defecto en Ubuntu). Hyprland necesita una barra con bandeja, como el módulo `tray` de Waybar.
- Las **notificaciones** son las del escritorio. El modo No molestar las oculta salvo que **Ajustes > Notificación > Notificaciones prioritarias** esté activado. En Hyprland, ejecuta un servicio de notificaciones como mako, dunst o SwayNC; mako necesita `layer=overlay` en su configuración para mostrarse sobre un juego a pantalla completa. La ventana propia de AW Next aparece sobre el juego en cualquier caso.
- Las opciones que solo existen en Windows están marcadas como tales en Ajustes.

## Capturas y clips {#screenshots-and-clips}

Las capturas y los clips de cada logro funcionan en X11 y Wayland. Los clips usan gpu-screen-recorder si está instalado.

En Wayland, la primera captura hace que el escritorio pregunte si las aplicaciones pueden hacer capturas. Pulsa **Permitir** (en GNOME y Hyprland, Intro elige **Denegar**). Si lo denegaste, ejecuta esto para que vuelva a preguntar:

```bash
flatpak permission-remove screenshot screenshot
```

Con gpu-screen-recorder, el primer clip pregunta qué pantalla compartir. La elección se recuerda, así que los clips siguientes no vuelven a preguntar, y las capturas también la usan en un escritorio que no ofrece permiso de captura.

## Atajo del overlay {#overlay-shortcut}

`Ctrl+Shift+K` abre el overlay cuando un juego de Wine o Proton tiene el foco. En Wayland, AW Next no ve las teclas pulsadas en una **ventana nativa de Wayland** (un juego de Linux en modo Wayland, o el controlador Wayland de Proton). Para esos juegos, crea en los ajustes de teclado de tu escritorio un atajo que ejecute este comando, cambiando `you` por tu nombre de usuario (escribe la ruta completa, GNOME no entiende `~`):

```bash
/home/you/.local/bin/achievement-watcher --toggle-overlay
```

Abre o cierra el overlay de AW Next en marcha, y sigue funcionando tras las actualizaciones.

- **GNOME:** **Configuración > Teclado > Ver y personalizar atajos > Atajos personalizados > Añadir atajo**.
- **KDE Plasma 6:** **Preferencias del sistema > Teclado > Accesos rápidos > Añadir nuevo > Orden o script**.
- **KDE Plasma 5:** **Preferencias del sistema > Accesos rápidos > Accesos rápidos personalizados > Editar > Nuevo > Acceso rápido global > Orden/URL**.
- **Hyprland** 0.55 y posteriores, en `~/.config/hypr/hyprland.lua`:

  ```lua
  hl.bind("CTRL + SHIFT + K", hl.dsp.exec_cmd("/home/you/.local/bin/achievement-watcher --toggle-overlay"))
  ```

  En un `hyprland.conf` antiguo:
  `bind = CTRL SHIFT, K, exec, /home/you/.local/bin/achievement-watcher --toggle-overlay`.
- **COSMIC:** **Configuración > Dispositivos de entrada > Teclado > Atajos de teclado > Atajos personalizados > Añadir atajo**.

En Hyprland, esta regla de ventana mantiene un juego a pantalla completa con el overlay encima:

```lua
hl.window_rule({ name = "aw-next-overlay", match = { title = "Achievements Overlay" }, float = true, pin = true })
```

Un mando también abre el overlay (consulta la [guía del mando](controller.md)).

## Solicitud del depósito de claves {#keyring-prompt}

AW Next cifra tus inicios de sesión con el depósito de claves de tu escritorio (GNOME Keyring o KDE Wallet). Con el **inicio de sesión automático**, el depósito está bloqueado al empezar la sesión, así que el escritorio te pide desbloquearlo (o crear uno) la primera vez que AW Next lo necesita. Si cancelas, AW Next sigue funcionando y vuelve a preguntar en el siguiente inicio.

## Juegos y lanzadores {#games-and-launchers}

- **Steam**: se encuentra venga de tu distribución, de Flathub o de Snap, con sus bibliotecas en otros discos y el prefijo de Proton de cada juego. AW Next solo muestra su propia ventana para los juegos de Steam si **Ajustes > Notificación > Juegos del cliente de Steam** está activado.
- **Lutris** y **Bottles**: sus juegos aparecen con su prefijo.
- **Heroic**: los juegos de Epic instalados con Heroic cuentan como juegos de Epic.
- **Xbox**: conecta tu cuenta de Xbox en **Ajustes > Cuentas** para importar tu biblioteca de Xbox PC con sus logros desbloqueados y su rareza, leídos de Xbox Network. La fuente **Xbox PC** ofrece **En propiedad** y **En propiedad + consolas**; **Instalados** muestra lo que instaló la aplicación Xbox, así que solo existe en Windows.
- **Wine a secas**: el prefijo `~/.wine` y cualquier carpeta de prefijo que añadas.
- Los **juegos nativos de Linux** con Goldberg o GBE Fork se leen desde sus carpetas de partidas de Linux.
- **Emuladores**: RPCS3, shadPS4, RetroArch y Xenia se encuentran en sus carpetas de Linux, incluidas las versiones de Flathub de RPCS3 y shadPS4.

Todas las fuentes funcionan dentro del prefijo de Wine o Proton de un juego, y la **Búsqueda inteligente** recorre tu carpeta personal, tus otros discos y todos los prefijos conocidos. **Jugar** abre un juego con su lanzador. Las reparaciones de [Game Health](game-health.md) también funcionan, dentro del prefijo del juego.

## Steam Deck {#steam-deck}

La compatibilidad con Steam Deck está en **beta**. En un Deck real funcionan el modo Escritorio, la vuelta al modo Juego y el plugin de Decky. La ventana propia de AW Next en modo Juego aún no se ha confirmado ahí.

- En **modo Escritorio**, AW Next funciona como en cualquier escritorio Linux y encuentra los juegos de la tarjeta microSD.
- Con **Iniciar con el sistema** activado, también funciona en **modo Juego** y muestra cada logro en su propia ventana, arriba a la izquierda.
- El **plugin de Decky**, en la carpeta `decky/` del repositorio, envía los logros a las notificaciones propias de Steam. Descarga `aw-next-decky.zip` de la [página de versiones](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), activa el modo de desarrollador en Decky y elige **Install Plugin from ZIP File**.

Si lo pruebas en un Deck real, ayuda una [incidencia](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) que cuente lo que viste.

## Informar de un problema {#reporting-a-problem}

Indica tu distribución, tu escritorio (GNOME o KDE, Wayland o X11), cómo se ejecuta el juego (Steam con Proton, Lutris, Heroic, Bottles, Wine) y los archivos de `~/.config/Achievement Watcher Next/logs`.

<div align="center">

[← Documentación](README.md) · [Primeros pasos](getting-started.md) · [Inicio del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
