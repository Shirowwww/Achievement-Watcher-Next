---
title: "Presets de notificación"
description: "El aspecto del popup de desbloqueo: los diez presets incluidos, la pestaña Presets de notificación y cómo compartir tu propio archivo .awpreset."
---

# Presets de notificación

Un **preset** es el aspecto del popup que aparece sobre el juego: su diseño, colores, movimiento y
cómo muestra un desbloqueo raro o el 100 %. Elige uno en **Ajustes > Notificación > Preajuste** (el
botón de cuadrícula a su lado los muestra todos en imagen), crea el tuyo en **Ajustes > Presets de
notificación**, o importa uno que te hayan pasado.

> [!NOTE]
> Los presets solo dan estilo al popup. Con **Tipo de notificación** en *Notificación de Windows*, no
> se usan y la pestaña Presets de notificación se oculta.

## Los presets incluidos {#the-bundled-presets}

| Preset | Cómo se ve |
| --- | --- |
| **AW Next** | El predeterminado: los colores de la app, una barra de acento a la izquierda, un icono redondo y el nombre del juego encima del logro. |
| **Steam Modern** | Una tarjeta azul marino con el logo de Steam detrás del texto, que sube desde abajo. |
| **Steam Original** | Una copia del popup que dibuja hoy el cliente de Steam. |
| **Epic Games** | Plano y neutro, con una sola línea en el borde izquierdo. |
| **PlayStation** | El largo panel gris a negro de la consola, con el logo de PlayStation latiendo a la derecha. |
| **Xbox** | Una píldora oscura con un anillo verde que gira alrededor del icono. |
| **Cover** | La imagen del juego de fondo, con el texto más grande de la serie. |
| **Glass** | Translúcido y discreto, sin color hasta un desbloqueo raro o del 100 %. |
| **Arcade** | Verde sobre negro, como un terminal antiguo. Un desbloqueo raro pasa a ámbar. |
| **Slim** | La mitad de alto que los demás, sobre negro puro, pensado para pantallas OLED. |

Todos los presets tienen el mismo ancho, así que cambiar nunca mueve el popup de lado.

### Los cuatro estados que dibuja cada preset {#the-four-states-every-preset-draws}

| Estado | Cómo se ve |
| --- | --- |
| **Normal** | El color propio del preset. |
| **Raro** | Oro al 5 % o menos, plata hasta el 10 %, bronce hasta el 15 % (límites en **Ajustes > General > Umbrales de rareza**), con el porcentaje de desbloqueo en la tarjeta. |
| **100 % completado** | Un aspecto más brillante con doble borde. |
| **Progreso** | Una barra de progreso con la etiqueta `actual/máx - %`. |

Cada consola puede tener su propio preset y sonido en **Ajustes > Notificación > Emuladores y recomp**.
Un preset reproduce el sonido elegido en la pestaña Notificación salvo que traiga el suyo (consulta
[Compartir un preset](#share-a-preset)). **Opacidad**, en la pestaña Notificación, decide lo
transparente que es el popup.

> [!NOTE]
> Los nombres antiguos siguen funcionando: `Shirow`, `Default`, `Midnight` y `xqjan` pasan a
> **AW Next**, `Steam` a **Steam Modern**, `PS4` y `PS5 enhanced` a **PlayStation**, `Xbox 360` y
> `Xbox One` a **Xbox**, `Game Cover` y `Sunset` a **Cover**, `Clean`, `Modern` y `Smooth Pop` a
> **Glass**, `Neon Future` y `LAZ0RBOX` a **Arcade**, y los de la comunidad `ArmsofGod`,
> `Epic Preset` y `mudoss` a **Pantheon**, **Onyx** y **Outline**. `Hexagon`, `Indiana` y
> `TigerDX Award` vuelven a **AW Next**. Un preset tuyo con uno de esos nombres tiene prioridad.

## Crear el tuyo {#design-your-own}

El diseñador es la pestaña **Ajustes > Presets de notificación**. Todo se ajusta con controles
normales: no hay código ni archivo que editar.

1. Elige un punto de partida o pulsa **Sorpréndeme**.
2. Cambia los controles mientras miras la vista previa en vivo.
3. Pulsa **Crear preajuste**. No se guarda nada antes de eso.

<div align="center">
<picture><source srcset="../assets/shot/notification-preset-panel-800.webp 800w, ../assets/shot/notification-preset-panel-1280.webp 1280w, ../assets/shot/notification-preset-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notification-preset-panel.png" width="720" height="529" alt="Presets de notificación"></picture><br>
<sub>Parte de un diseño completo y dale forma bajo una vista previa en vivo del popup real, que sigue en pantalla mientras los controles se desplazan</sub>
</div>

### Puntos de partida {#starting-points}

La primera fila tiene catorce diseños completos (*Classic*, *Aurora*, *Neon*, *Cover*, *Minimal*,
*Console*, *Terminal*, *Slate*, *Paper*, *Ember*, *Frost*, *Poster*, *Pixel* y *Ribbon*). Elegir uno
ajusta todos los controles a la vez; quédatelo o cámbialo. **Sorpréndeme** crea un diseño al azar.
**Duplicar** guarda el diseño actual con un nombre nuevo, para que **Crear preajuste** añada un preset
en vez de sustituir el de partida.

### La vista previa {#the-preview}

La vista previa es el popup real, y se queda arriba mientras los controles se desplazan.

| Control | Qué muestra |
| --- | --- |
| **Tarjeta** | El popup a su tamaño real. |
| **Comparar** | Todos los estados uno al lado de otro, incluidos los dos popups de tiempo de juego. |
| **Pantalla** | El popup en una pantalla simulada (de 720p a 4K), a su tamaño real y en su posición. Ahí se cambian **Posición** y **Escala**. |
| **Normal / Raro / 100 % / Progreso** | Qué estado mostrar. **Inicio de partida** y **Fin de partida** muestran los popups de tiempo de juego, con tus propias palabras si escribiste alguna (Ajustes > Notificación > Tiempo de juego). |
| **Reproducir** | Reproduce una vez la entrada, la espera y la salida del popup. |
| **Fondo** | Sobre qué se ve el popup: nada, una escena oscura, una clara o una imagen de tu biblioteca. |

El cuadro sobre los grupos filtra los controles mientras escribes. **Ctrl+Z** y **Ctrl+Y** deshacen y
rehacen.

### Los controles {#the-controls}

En modo **Simple**, la parte **Avanzado** de cada grupo está oculta.

| Grupo | Qué ajusta |
| --- | --- |
| **Diseño y tamaño** | Dónde va el icono, la alineación del texto, el ancho, los espacios y si se muestra el nombre del juego. |
| **Texto** | La fuente (una de cinco, o tu propio archivo TTF, OTF, WOFF o WOFF2 de hasta 4 MB), tamaños, número de líneas y colores. En Avanzado: grosor, mayúsculas, espaciado, sombra y contorno. |
| **Colores y fondo** | Un color, un degradado, la imagen del juego (el banner de la tienda o la imagen amplia sin título) o una tuya, oscurecida o desenfocada tras el texto, además del color del texto, el acento y la opacidad. En Avanzado, una textura y un zoom lento en la imagen mientras se ve el popup. |
| **Icono** | Tamaño y forma (cuadrado redondeado, círculo, squircle, hexágono o rombo), y en Avanzado un borde y un brillo. Un **logo** (PNG, JPEG, GIF, WebP o BMP, hasta 5 MB) puede ir detrás del texto. |
| **Borde y esquinas** | El redondeo de las esquinas, la barra de acento o el contorno y su grosor. |
| **Sombra y brillo** | La profundidad de la sombra, el brillo y si late mientras se ve el popup. |
| **Animación y duración** | Por dónde entra y sale el popup y cuánto tiempo se queda. En Avanzado: distancia, velocidad y curvas. |
| **Raro y 100 %** | Colores para raro y 100 %, un tinte sobre toda la tarjeta, la barra de progreso y una insignia con el porcentaje. En Avanzado: los niveles plata y bronce y un candado para los logros ocultos. |
| **Sonido** | Un sonido solo para este preset. Déjalo en **Ajuste de la app** para usar el de la pestaña Notificación. |

| Botón | Qué hace |
| --- | --- |
| **Vista previa** | Muestra el diseño como un popup real en pantalla, sin guardarlo. |
| **Crear preajuste** | Lo guarda y lo selecciona. Cuando el nombre coincide con un preset tuyo, pasa a **Actualizar preajuste** y lo sustituye. |
| **Editar un preajuste** | Vuelve a cargar uno de tus presets en los controles. |
| **Restablecer** | Devuelve los controles al diseño por defecto. No cambia nada en el disco. |
| **Renombrar** / **Eliminar** | Aparecen al cargar uno de tus presets. Los ajustes que lo usaban siguen el nombre nuevo. |
| **Exportar** / **Importar** | Llevan un preset a otro PC: consulta [Compartir un preset](#share-a-preset). |

Solo los presets hechos con el diseñador se pueden editar o borrar; los incluidos nunca cambian. Tus
presets están en `%APPDATA%\Achievement Watcher Next\presets\Users Presets` y sobreviven a las
actualizaciones.

### El editor de diseño {#the-layout-editor}

**Editor**, bajo la vista previa, abre el diseño a pantalla completa: la tarjeta en el centro, sus
capas a la izquierda y los ajustes de lo seleccionado a la derecha.

<div align="center">
<picture><source srcset="../assets/shot/preset-editor-800.webp 800w, ../assets/shot/preset-editor-1280.webp 1280w, ../assets/shot/preset-editor-1920.webp 1920w, ../assets/shot/preset-editor.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/preset-editor.png" width="800" height="493" alt="El editor de diseño: las herramientas para añadir elementos arriba, las capas a la izquierda, la tarjeta en el centro con la elección de estado y fondo debajo, y los ajustes a la derecha" loading="lazy" decoding="async"></picture><br>
<sub>El editor de diseño: capas a la izquierda, tarjeta en el centro, ajustes a la derecha</sub>
</div>

- Arrastra para mover, tira de una esquina para cambiar el tamaño y usa el tirador redondo para girar.
- **?** lista todos los atajos y repite la breve visita.

| | Qué hace |
| --- | --- |
| **Añadir** | Un texto, una imagen, un rectángulo, una elipse, una línea o un icono (trofeo, medalla, corona, estrella y más). Un GIF o WebP animado (hasta 5 MB) se reproduce en la tarjeta. |
| **Imagen del juego** | El logo, la portada, el banner o el icono del juego cuyo logro se desbloquea. Cada juego muestra el suyo; si no tiene logo, el hueco queda vacío. |
| **Luz en movimiento** | Una luz que recorre el borde de la tarjeta, o de cualquier rectángulo o elipse, a la velocidad que elijas. Toma el color del rango o el tuyo, y sigue el borde cuando una descripción larga hace la tarjeta más alta. |
| **Palabras del popup** | Un texto puede llevar `{game}`, `{title}`, `{detail}`, `{rarity}`, `{tier}`, `{unlocked}`, `{total}`, `{dlc}`, `{level}`, `{rank}` y `{xp}`, sustituidos por el nombre del juego, el logro, su descripción, su porcentaje, su rango, cuántos logros tienes y cuántos tiene el juego, el DLC al que pertenece, el nivel o el rango de tu perfil, o los puntos que da. Los tres últimos quedan vacíos hasta activar **Nivel del perfil** en los ajustes. |
| **Relleno y efectos** | Color, degradado o el color del nivel del popup (bronce, plata u oro). Sombra, brillo, esquinas redondeadas, líneas discontinuas, espejo. Una forma puesta en **transparente** abre un hueco en la tarjeta. |
| **Un estado cada vez** | **Editar: Todos** cambia un elemento en todos los estados; **Editar: solo oro** (o el estado mostrado) solo en ese. La elección se mantiene de un elemento a otro y sigue al estado que muestres, hasta que elijas Todos. **Visible** funciona igual, así que una corona puede salir solo en el oro. |
| **Movimiento** | Cómo entra cada elemento (fundido, subida, zoom, tecleo y más), tras qué retraso, y si sigue moviéndose (latido, flotar, girar, destello). La **Línea de tiempo** de abajo muestra y ajusta cuándo entra cada uno. |
| **Capas** | El ojo oculta un elemento, el candado lo fija y las flechas cambian el orden. **Mayús** o **Ctrl** + clic selecciona varios; **Ctrl+C** y **Ctrl+V** los copian, también a otro preset. |

## Personalizar un preset incluido {#customize-a-bundled-preset}

**Personalizar un preajuste** (modo Avanzado), arriba del diseñador, cambia algunas cosas de un preset
incluido: **fondo**, **color del texto**, **acento**, **borde**, **brillo**, **fuente** y **logo**.
Marca lo que quieras cambiar. Solo se guardan tus cambios, encima del preset incluido, así que cuando
una actualización lo mejora, tu versión también mejora.

<div align="center">
<picture><source srcset="../assets/shot/preset-customize-panel-800.webp 800w, ../assets/shot/preset-customize-panel-1280.webp 1280w, ../assets/shot/preset-customize-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/preset-customize-panel.png" width="720" height="529" alt="Personalizando el preset AW Next con un archivo de fuente y un logo, en vista previa en vivo" loading="lazy" decoding="async"></picture><br>
<sub>AW Next con su propio archivo de fuente y un logo arriba a la derecha: solo cambian las secciones marcadas</sub>
</div>

- Funciona con los presets incluidos que dibujan la tarjeta estándar. Los de la comunidad (Batman,
  Onyx, Outline y otros) tienen su propio diseño y no se ofrecen.
- Un preset personalizado no se puede exportar. Para compartir un diseño, créalo en el diseñador.
- La fuente de navegador de OBS muestra el preset incluido sin tus cambios.
- Un brillo grande o un borde ancho pueden cortarse en el borde del popup.

## Importar un tema de Steam Achievement Notifier {#import-a-theme-from-steam-achievement-notifier}

Los temas de **Steam Achievement Notifier** (SAN) llegan completos y se ven y se mueven como en SAN.
Dos botones de la pestaña **Presets de notificación** los importan:

- **Importar tema SAN** lee un archivo `.san`, o el `usertheme.json` de un tema que SAN ya
  descomprimió.
- **Importar desde SAN en este PC** importa todos los temas guardados en SAN en este PC. Los cuatro
  temas en uso (normal, semirraro, raro y 100 %) pasan a ser un preset, `SAN - <theme name>` (nombre
  del tema), y cada otro tema un preset propio. Volver a ejecutarlo los actualiza en vez de añadir
  copias.

El preset lleva las imágenes, la fuente y los sonidos del tema, así que SAN ya no hace falta, y se
puede exportar como `.awpreset`. **Editar un preajuste** muestra los ajustes propios del tema para el
nivel de la vista previa (tarjeta, fondo, texto, brillo, contorno e icono), con **Dibujado por** para
dibujar ese nivel con otro tema SAN importado e **Imagen del trofeo** para seguir el nivel o mostrar
siempre un color. **Volver al tema importado** deshace tus cambios.

La tarjeta de SAN que usa una notificación sigue tus ajustes de rareza en AW Next. Un sonido raro o de
100 % elegido en AW Next manda sobre el del tema, y la posición y el tamaño vienen de la pestaña
**Notificación**. Tras importar, un informe lista lo que no pudo venir.

### Qué se comprueba antes de instalar nada {#what-is-checked-before-anything-is-installed}

Un archivo de tema viene del PC de otra persona, así que pasa las mismas comprobaciones que un
`.awpreset`: no se ejecuta nada de él, solo se extraen imágenes, fuentes y sonidos con límites de
tamaño, y una importación fallida deja tus presets intactos.

## Compartir un preset {#share-a-preset}

**Exportar** e **Importar**, en la pestaña **Presets de notificación**, mueven un preset como un único
archivo `.awpreset`, con sus imágenes, fuentes y sonido.

La [galería de presets](../gallery/) reúne estos archivos: **Galería de presets** la abre, y
**Publicar en la galería…** envía el tuyo desde la app.
Lo que debe ser un envío está en [Las galerías de la comunidad](community-galleries.md).

**Exportar** guarda lo que muestra la tarjeta, con el nombre del campo **Nombre**, aunque aún no lo
hayas creado. Nada de tu PC va con él: ninguna ruta, ningún nombre de cuenta, ningún ajuste tuyo.

**Importar** comprueba el archivo y lo instala. Si el nombre ya existe, elige **Conservar ambos** (la
importación pasa a llamarse `Nombre (2)`) o **Reemplazar**. El preset importado queda seleccionado y
aparece en **Editar un preajuste**, desde donde puedes volver a exportarlo o borrarlo.

### Qué se comprueba antes de instalar nada {#what-is-checked-before-anything-is-installed-1}

El archivo entero se rechaza, nunca se instala a medias, cuando:

- no es un paquete de preset, o su archivo de descripción falta o está dañado;
- necesita un AW Next más reciente;
- contiene un programa, un script o cualquier cosa fuera de `preset/` y `sounds/`;
- una ruta interna apunta fuera de su propia carpeta.

Nada de un paquete se ejecuta durante la comprobación. Después, el preset se muestra en la misma
ventana aislada que un preset incluido.

### Qué contiene un paquete {#what-a-package-contains}

```text
manifest.json     name, description, author, version, tags, format version,
                  minimum AW Next version, and the designer settings
preset/           index.html, style.css, images and fonts (relative paths only)
sounds/           optional audio, added to your sound list on import
```

Importar nunca cambia el sonido que elegiste ni sobrescribe uno tuyo: un archivo distinto con el
mismo nombre llega como `name (2)`. El campo `author` solo se rellena si pusiste tu nombre en el
preset tú mismo.

<div align="center">

[← Documentación](README.md) · [Notificaciones](notifications.md) · [Página del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
