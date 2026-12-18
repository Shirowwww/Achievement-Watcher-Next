---
title: "Las galerías de la comunidad"
description: "Consigue un preset de notificación o un tema hecho por otra persona, o envía el tuyo a la galería de la comunidad."
---

# Las galerías de la comunidad

Dos galerías, las mismas reglas.

| | | |
|---|---|---|
| [Galería de presets](../gallery/) | `.awpreset` | El popup de notificación: diseño, tipografía, colores, movimiento y sonido |
| [Galería de temas](../gallery/themes/) | `.awtheme` | El resto de la aplicación: ventana, barra de título, biblioteca, listas de logros, ajustes y overlay |

Para usar uno, descarga el archivo y usa **Ajustes > Presets de notificación > Importar** o
**Ajustes > Apariencia > Importar**. **Galería de presets** en el primero y **Galería de temas** en el
segundo abren estas páginas desde la app. Esta página explica cómo enviar el tuyo.

## Enviar uno {#sending-one}

Desde la app, **Publicar en la galería…** junto a Exportar envía el archivo que Exportar guardaría,
una vez que la app lo ha revisado con el propio lector de la galería: rellena el nombre, la
descripción y el crédito, y pulsa **Publicar**. Un tema integrado debe guardarse antes con un nombre
propio. Desde la web, nada sale de tu navegador hasta que pulsas **Publicar**:

1. **Expórtalo**: **Ajustes > Presets de notificación > Exportar** para un preset, **Ajustes >
   Apariencia > Exportar** para un tema. El archivo ya lleva su nombre, descripción, versión y
   etiquetas.
2. **Elige el archivo** en el panel de envío de la página de la galería, o suéltalo encima.
3. **Revisa lo que dirá la tarjeta**: un **nombre**, una **descripción** de una línea,
   **etiquetas** y un **crédito**, rellenados a partir del archivo. Solo el nombre es obligatorio.
   Escribe una etiqueta y pulsa Intro para añadirla; haz clic en ella para quitarla.
4. **Pulsa Publicar.** Tarda unos segundos mientras se crea la imagen. Nada aparece en una galería
   antes de que un responsable lo apruebe.

Un responsable ve tus cuatro casillas junto a la imagen antes de publicar nada.

| | Preset | Tema |
|---|---|---|
| Archivo | 4 MB como máximo | 8 MB como máximo |
| Ritmo | Cinco envíos por hora, presets y temas juntos | |

## La imagen no la envías tú {#the-picture-is-not-yours-to-send}

No puedes adjuntar una captura. La galería crea la imagen a partir de tu archivo.

Para un **preset**, dibuja el popup en cada estado: un desbloqueo normal, bronce, plata y oro, 100 % y
un paso de progreso. La tarjeta muestra uno cada vez, con flechas para pasar de uno a otro, así que
revisa los seis al diseñarlo.

Para un **tema**, dibuja la misma muestra de la ventana de AW Next que enseñan los Ajustes antes de
importar. La muestra usa texto inventado, así que una tarjeta nunca puede mostrar tu biblioteca, tu
cuenta ni tus archivos.

## Qué lleva un archivo {#what-travels-in-a-file}

Un **`.awpreset`** contiene el preset, sus imágenes, fuentes y sonido, y sus ajustes del diseñador. Un
**`.awtheme`** contiene colores, degradados, ajustes de efectos y la imagen de fondo que elegiste, nada
más. Ninguno dice nada de tu PC. El formato completo de un tema está en
[el formato `.awtheme`](../awtheme-format.md).

Un **tema de hoja de estilos no se puede exportar.** Un archivo `.css` puesto en
`%APPDATA%\Achievement Watcher Next\themes` no es un `.awtheme`; comparte el `.css` tal cual.

## Fondos y otros recursos {#backgrounds-and-other-assets}

Todo lo que lleva un archivo llega a quien lo descarga, así que tiene que ser tuyo para compartir:

- Tu propio arte, o algo cuya licencia lo permita. Un fondo de pantalla encontrado o una fuente
  comprada normalmente no lo permiten.
- Nada de logos, marcas de agua ni texto metido en una imagen.
- Nada que quedara mal como fondo de escritorio en el trabajo.

Un tema hecho solo de colores es el más fácil de aceptar.

## Crédito y licencia {#credit-and-licence}

El nombre de una tarjeta es lo que diga la casilla **Crédito**. Empieza con el autor guardado en el
archivo; cámbialo, o vacíala para no poner nombre. Un responsable puede añadir un enlace a tu perfil.

**Todo lo que aparece en las galerías se publica bajo
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).** Al enviar un archivo lo aceptas y
confirmas que es trabajo tuyo.

## Qué se comprueba {#what-is-checked}

Cada archivo pasa las mismas comprobaciones que una importación en la app (formato, versión, rutas,
tipos y tamaños de archivo), así que no se puede publicar nada que la app rechazaría. Además, la
galería exige:

| | |
|---|---|
| Nombre de archivo | Sacado del nombre que diste: minúsculas, cifras y guiones, de 2 a 48 caracteres |
| Archivo | 4 MB para un preset, 8 MB para un tema |
| Imagen | Creada por la galería, 500 KB como máximo por estado |
| Nombre | Único en su galería |

Nada de un archivo se ejecuta durante la comprobación, y la web solo muestra siempre la imagen.

## Qué se rechaza {#what-gets-refused}

- El trabajo de otra persona, salvo que esté de acuerdo y le des el crédito.
- Imágenes o fuentes que no puedes compartir.
- Un popup que se hace pasar por otra cosa: una ventana del sistema, un anuncio, una dirección que
  visitar.
- Un anuncio, logo o llamada a la acción dentro de una imagen de fondo.
- Colores que hacen ilegible el texto.
- Una casi copia de algo ya publicado.

Un archivo rechazado que se vuelve a enviar se reconoce y no entra dos veces en la cola.

## Actualizar o quitar el tuyo {#updating-or-removing-yours}

Envía el archivo nuevo de la misma forma, con una versión más alta, y di en la descripción que
sustituye a una tarjeta anterior. Para que se quite una entrada,
[abre un issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues/new/choose) y di qué
tarjeta es.

## Cuando el panel no aparece {#when-the-panel-is-not-there}

El servidor de la galería no responde. Todo lo publicado se puede seguir descargando; solo el envío
tiene que esperar, inténtalo más tarde. No hay nada que instalar.

## Pasos de logros {#achievement-steps}

La [galería de pasos](../gallery/steps/) reúne pasos que otros jugadores escribieron bajo los logros de
un juego. En AW Next, abre el juego, luego **Pasos > Explorar pasos compartidos** para ver las listas
de ese juego e importar una; **Pasos > Compartir estos pasos** envía los tuyos desde la app, con un
nombre, una descripción y créditos.
En la página, abre un juego para leer los pasos de cada autor bajo sus logros; **Importar en AW
Next** abre la app, que descarga esa lista de la galería por sí misma y pregunta antes de añadir nada.

Una lista es texto plano: no se hace ninguna imagen y nada en ella se ejecuta. Pasa por el mismo
lector que **Importar pasos**, 512 KB como máximo, cuenta en los mismos cinco envíos por hora y espera
a un mantenedor como el resto.

## Temas de Steam Achievement Notifier {#themes-from-steam-achievement-notifier}

Los temas de SAN no se publican aquí. La gente se pasa los archivos `.san` directamente, SAN no ofrece
ninguna lista a la que enlazar, y los temas pertenecen a quienes los hicieron.

AW Next puede leer los tuyos: **Ajustes > Presets de notificación > Importar tema SAN** lee un archivo
`.san`, e **Importar desde SAN en este PC** lee los temas guardados en SAN. El tema se convierte en un
preset de AW Next; consulta [Presets](presets.md#import-a-theme-from-steam-achievement-notifier). Si
es trabajo tuyo, exporta ese preset y envíalo como cualquier otro.

- [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier)

<div align="center">

[← Documentación](README.md) · [Galería de presets](../gallery/) · [Galería de temas](../gallery/themes/) · [Galería de pasos](../gallery/steps/) · [Página del proyecto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
