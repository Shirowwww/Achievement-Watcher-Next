---
title: "Guía del mando"
description: "Maneja Achievement Watcher Next y su overlay en el juego con un mando de Xbox, PlayStation o Switch, y siente un desbloqueo mediante la vibración."
---

# Guía del mando (gamepad)

Un mando puede manejar la ventana principal y el overlay en el juego. Ambos se configuran en
**Ajustes → Mando**.

<div align="center">
<picture><source srcset="../assets/shot/controller-panel-800.webp 800w, ../assets/shot/controller-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/controller-panel.png" width="720" height="529" alt="Ajustes - Mando"></picture><br>
<sub>Navegación por el overlay y la aplicación, diseño y asignación de botones por atajo</sub>
</div>

## Los dos interruptores {#the-two-switches}

| Ajuste | Predeterminado | Qué cubre |
|---|---|---|
| **Controlar la app con el mando** | Activado | La ventana principal: biblioteca, páginas de juegos, ajustes y búsqueda. |
| **Controlar el overlay en el juego con un mando** | Desactivado | El overlay, mientras juegas. |

## Los atajos de un vistazo {#shortcuts-at-a-glance}

Los botones llevan aquí su nombre de Xbox; la app los muestra en el diseño que elijas.

<div align="center">
<img src="../assets/img/controller-map.svg" width="700" height="422" alt="Un gamepad con los atajos predeterminados: LT abre Game Health, RT lanza el juego, LB y RB cambian de pestaña de ajustes, la cruceta mueve el foco, A confirma, B cancela, X busca, Y y Start abren los Ajustes, además de las tres combinaciones del overlay" loading="lazy">
</div>

| Atajo | Predeterminado | Dónde |
|---|---|---|
| Abrir / cerrar el overlay | **Back + Start + LB** | En el juego |
| Activar la navegación del overlay | **LB + X** | Overlay abierto |
| Mover y desplazar el overlay | **LB + RB** (mantenidos) | Overlay abierto |
| Confirmar | **A** | Aplicación + overlay |
| Atrás / cancelar | **B** | Aplicación + overlay |
| Poner el foco en el cuadro de búsqueda | **X** | Aplicación + overlay |
| Abrir los Ajustes / las opciones del overlay | **Y** | Aplicación + overlay |
| Abrir los Ajustes | **Start** | Aplicación |
| Lanzar el juego seleccionado | **RT** | Aplicación, biblioteca |
| Abrir Game Health del juego seleccionado | **LT** | Aplicación, biblioteca |
| Pestaña anterior / siguiente de los ajustes | **LB** / **RB** | Aplicación, Ajustes abiertos |
| Desplazar la página | **LB** / **RB** | Aplicación, Ajustes cerrados |

El atajo del overlay usa tres botones para que no salte sin querer en el juego. Cada atajo del
overlay se puede cambiar y admite de uno a tres botones.

## Opciones {#options}

- **Diseño de mando**: los nombres de botones que se muestran. **Auto** sigue al mando conectado; los
  demás son **Xbox**, **PlayStation** y **Switch**.
- **Backend del mando**: **Auto** elige solo, **XInput** funciona con más mandos, **GameInput** va bien
  con versiones recientes de Windows.
- **Asignaciones**: de uno a tres botones por atajo. Dos atajos pueden compartir un botón. El atajo
  para abrir el overlay también acepta el botón **Guide**; los otros dos atajos del overlay no.
- **Enfocar el overlay al abrirlo**: muchos juegos se pausan cuando el overlay toma el foco.
  Desactivado por defecto.
- **Enviar Escape al juego al abrir con el mando**: pulsa Escape en el juego justo antes de que se
  abra el overlay, para que muchos juegos se pausen o abran su menú. Desactivado por defecto.

## Ventana de la aplicación {#app-window}

Pulsa cualquier botón en la ventana principal y aparece un marco de foco. La cruceta o el stick
izquierdo lo mueven, y los atajos de arriba funcionan. En la biblioteca, **A** abre el juego
seleccionado. **B** sale primero de un campo de texto y luego vuelve atrás. Mover el ratón o pulsar
una tecla devuelve el control al ratón y al teclado.

## Overlay en el juego {#in-game-overlay}

**LB + X** activa la navegación en el overlay abierto: aparece una pequeña insignia **UI** en su
cabecera, la cruceta o el stick izquierdo mueven el foco, **X** salta a la búsqueda e **Y** abre las
opciones. El resto está en la [guía del overlay](overlay.md).

> [!IMPORTANT]
> Windows no deja que otra app se quede el mando para ella sola, así que el juego puede seguir
> respondiendo a tus botones mientras el overlay está abierto. Para pausar el juego, activa
> **Enfocar el overlay al abrirlo** o **Enviar Escape al juego al abrir con el mando**.

## Mandos compatibles {#supported-pads}

Mandos de Xbox, PlayStation DualShock 4 y DualSense, y mandos Switch Pro. Los de PlayStation y Switch
no necesitan ningún controlador adicional.

## Cuando no se detecta un mando {#when-a-controller-is-not-detected}

1. Comprueba que esté activado el interruptor correcto: la app y el overlay tienen uno cada uno.
2. Elige el backend **XInput**.
3. Comprueba el mando en el panel de dispositivos de juego de Windows (`joy.cpl`). Si Windows no lo
   ve, AW Next tampoco.
4. Para un informe de error, añade `debugLogging = true` bajo `[controller]` en
   `%APPDATA%\Achievement Watcher Next\cfg\options.ini`, reinicia y quítalo después: el registro
   crece rápido.

## En Linux {#on-linux}

Los atajos funcionan igual. Mientras Steam Input está activo, AW Next lee solo los mandos virtuales de
Steam, para no contar una pulsación dos veces. El Steam Deck se trata en
[Linux y el Steam Deck](linux.md#steam-deck).

---

**Siguiente:** [Game Health](game-health.md) - el panel de cada juego que explica por qué se sigue o no.

<div align="center">

[← Documentación](README.md) · [Guía del overlay](overlay.md) · [Página del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
