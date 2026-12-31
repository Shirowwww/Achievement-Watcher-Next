---
title: "Lista de logros en el juego (overlay)"
description: "La lista de logros en el juego que se abre con Ctrl+Mayús+K: búsqueda, filtros, rareza, descripciones ocultas y personalización."
---

# Lista de logros en el juego (overlay)

El overlay muestra la lista de logros del juego en curso, encima del juego: nombres, descripciones,
estado, fechas de desbloqueo y progreso. Arrástralo por su cabecera; se queda por encima.

<div align="center">
<picture><source srcset="../assets/shot/overlay-800.webp 800w, ../assets/shot/overlay.webp 900w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/overlay.png" width="360" height="640" alt="Lista de logros del overlay en el juego"></picture><br>
<sub>Columnas de estado, rareza y fecha, con búsqueda y filtros</sub>
</div>

## ¿Cómo abro la lista de logros en un juego? {#how-do-i-open-the-achievement-list-in-a-game}

Pulsa `Ctrl+Mayús+K` mientras se ejecuta un juego compatible, y otra vez para cerrar la lista. Con
mando, el atajo por defecto es **Back + Start + LB**.

En Linux con Wayland, un juego que se ejecuta en una ventana Wayland nativa nunca pasa la tecla a
AW Next. Asigna en su lugar `~/.local/bin/achievement-watcher --toggle-overlay` a una tecla en los
ajustes de teclado de tu escritorio. Consulta [Atajo del overlay](linux.md#overlay-shortcut).

## ¿El overlay es lo mismo que la ventana emergente de desbloqueo? {#is-the-overlay-the-same-as-the-unlock-popup}

No. La ventana emergente aparece sola unos segundos cuando algo se desbloquea, y su aspecto es un
preset (consulta [Notificaciones](notifications.md)). El overlay es la lista completa de un juego, que
abres y cierras tú.

## Qué muestra {#what-it-shows}

- El número de logros desbloqueados y el porcentaje completado.
- Una fila por logro con su estado (`Desbloqueado` o `Bloqueado`), la fecha de desbloqueo y una
  barra de progreso para los logros con contador.
- Una insignia de rareza (`★ 12.3%`) cuando se conoce el porcentaje de desbloqueo, en oro, plata o
  bronce para los raros. **Ajustes > General > Insignias de rareza** cambia cómo se clasifican.
- Los logros fijados primero. La pequeña chincheta de una fila bloqueada la fija o la suelta; la
  chincheta desaparece cuando el logro se desbloquea.
- Bajo **Desbloqueado**, botones para la captura y el clip tomados en ese desbloqueo, si los hay.

## Logros ocultos {#hidden-achievements}

Un logro oculto que no has desbloqueado mantiene su descripción tapada: *Oculto - haz clic para
revelar*. Haz clic en ella, o pulsa **A** en el mando, para revelar solo esa. La búsqueda ignora las
descripciones tapadas.

<div align="center">
<picture><source srcset="../assets/shot/overlay-hidden-800.webp 800w, ../assets/shot/overlay-hidden-1280.webp 1280w, ../assets/shot/overlay-hidden.webp 1848w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/overlay-hidden.png" width="560" height="485" alt="La lista del overlay dos veces: descripciones ocultas tapadas y luego una revelada" loading="lazy" decoding="async"></picture><br>
<sub>Antes y después de un clic en «We've all been there before...»: solo se revela esa descripción</sub>
</div>

## Búsqueda y filtros {#search-and-filters}

- El cuadro de búsqueda filtra por nombre y descripción mientras escribes. `/` salta a él, `Esc` lo
  vacía.
- **Todos**, **Desbloqueado**, **Bloqueado** y **En curso** filtran la lista.
- Haz clic en la cabecera **Rareza**, **Fecha** o **Estado** para ordenar; un segundo clic invierte el
  orden y un tercero vuelve al orden normal.

## Mando (gamepad) {#controller-gamepad}

Activa **Controlar el overlay en el juego con un mando** en **Ajustes > Mando**. Después
**Back + Start + LB** abre o cierra el overlay, **LB + X** te deja moverte por él, y mantener
**LB + RB** lo desplaza con el stick izquierdo y hace scroll con el derecho. Cada atajo se puede
cambiar. La [guía del mando](controller.md) tiene los detalles.

## Personalización {#customization}

El botón **⚙** de la cabecera del overlay abre sus opciones:

- **Acento**: cinco colores, el tuyo, o **Usar el tema de la app** para seguir la ventana principal.
- **Densidad**, **Tamaño del icono** y **Zoom** (80 % a 125 %).
- **Opacidad**: del 20 % al 100 % para el fondo del panel.
- Interruptores para mostrar u ocultar la barra de estadísticas, las barras de progreso, las
  insignias de rareza y las descripciones.

Los cambios se aplican al momento y se guardan. **Restablecer** recupera el aspecto original. Las
opciones también funcionan con el teclado.

## Atajos de teclado (overlay abierto) {#keyboard-shortcuts-overlay-open}

- `Ctrl+Alt+Mayús+Flechas` - mover el overlay.
- `Ctrl+Alt+Mayús+1` … `5` - llevarlo a una posición fija.
- `Ctrl+Alt+Mayús+C` - dejar pasar los clics al juego; púlsalo otra vez para recuperarlos.
- `Ctrl+Alt+Mayús+F` - darle el teclado para buscar o usar sus menús; púlsalo otra vez para devolver el teclado al juego.

**Atajo de ratón del overlay** y **Atajo de teclado del overlay** en **Ajustes > General** cambian los dos últimos.

## Notas {#notes}

- El overlay usa el idioma de la app.
- Tras la primera apertura queda listo en segundo plano durante 5 minutos, así que se reabre casi al
  instante.
- El texto de los logros solo se muestra, nunca se ejecuta.

<div align="center">

[← Documentación](README.md) · [Guía de notificaciones](notifications.md) · [Página del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
