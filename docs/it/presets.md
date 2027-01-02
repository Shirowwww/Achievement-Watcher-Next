---
title: "Preset notifiche"
description: "L'aspetto del popup di sblocco: i dieci preset inclusi, la scheda Preset notifiche e la condivisione dei tuoi file .awpreset."
---

# Preset notifiche

Un **preset** è l'aspetto del popup che compare sopra il gioco: disposizione, colori, movimento e
come mostra uno sblocco raro o il 100%. Scegline uno in **Impostazioni > Notifiche >
Preimpostazione** (il pulsante a griglia accanto li mostra tutti come immagini), crea il tuo in
**Impostazioni > Preset notifiche**, o importane uno che qualcuno ha condiviso.

> [!NOTE]
> I preset danno stile solo al popup. Con **Tipo di notifica** impostato su *Notifica di Windows* non
> vengono usati e la scheda Preset notifiche è nascosta.

## I preset inclusi {#the-bundled-presets}

| Preset | Che aspetto ha |
| --- | --- |
| **AW Next** | Il predefinito: i colori dell'app, una barra d'accento a sinistra, un'icona rotonda e il nome del gioco sopra l'obiettivo. |
| **Steam Modern** | Una scheda blu notte con il logo Steam dietro il testo, che sale dal basso. |
| **Steam Original** | Una copia del popup che oggi disegna il client Steam. |
| **Epic Games** | Piatto e neutro, con una sola linea sul bordo sinistro. |
| **PlayStation** | Il lungo pannello grigio-nero della console, con il logo PlayStation che pulsa a destra. |
| **Xbox** | Una pillola scura con un anello verde che gira attorno all'icona. |
| **Cover** | L'immagine del gioco come sfondo, con il testo più grande della serie. |
| **Glass** | Trasparente e sobrio, senza colore fino a uno sblocco raro o al 100%. |
| **Arcade** | Verde su nero, come un vecchio terminale. Uno sblocco raro diventa ambra. |
| **Slim** | Alto la metà degli altri, su nero puro, pensato per gli schermi OLED. |

Tutti i preset hanno la stessa larghezza, quindi cambiare non sposta mai il popup di lato.

### I quattro stati che ogni preset disegna {#the-four-states-every-preset-draws}

| Stato | Che aspetto ha |
| --- | --- |
| **Normale** | Il colore proprio del preset. |
| **Raro** | Oro al 5% o meno, argento fino al 10%, bronzo fino al 15% (limiti in **Impostazioni > Generale > Soglie di rarità**), con la percentuale di sblocco sulla scheda. |
| **Completamento 100%** | Un aspetto più luminoso con doppio bordo. |
| **Avanzamento** | Una barra di avanzamento con l'etichetta `attuale/max - %`. |

Ogni console può avere il suo preset e il suo suono in **Impostazioni > Notifiche > Emulatori e
recomp**. Un preset riproduce il suono scelto nella scheda Notifiche, a meno che non porti il suo
(vedi [Condividere un preset](#share-a-preset)). **Opacità**, nella scheda Notifiche, decide quanto è
trasparente il popup.

> [!NOTE]
> I vecchi nomi funzionano ancora: `Shirow`, `Default`, `Midnight` e `xqjan` diventano **AW Next**,
> `Steam` diventa **Steam Modern**, `PS4` e `PS5 enhanced` **PlayStation**, `Xbox 360` e `Xbox One`
> **Xbox**, `Game Cover` e `Sunset` **Cover**, `Clean`, `Modern` e `Smooth Pop` **Glass**,
> `Neon Future` e `LAZ0RBOX` **Arcade**, e i preset della community `ArmsofGod`, `Epic Preset` e
> `mudoss` diventano **Pantheon**, **Onyx** e **Outline**. `Hexagon`, `Indiana` e `TigerDX Award`
> tornano a **AW Next**. Un tuo preset con uno di questi nomi ha la precedenza.

## Crea il tuo {#design-your-own}

L'editor è la scheda **Impostazioni > Preset notifiche**. Tutto si regola con normali controlli: nessun
codice né file da modificare.

1. Scegli un punto di partenza, oppure premi **Sorprendimi**.
2. Cambia i controlli guardando l'anteprima dal vivo.
3. Premi **Crea preimpostazione**. Prima di allora non viene salvato nulla.

<div align="center">
<picture><source srcset="../assets/shot/notification-preset-panel-800.webp 800w, ../assets/shot/notification-preset-panel-1280.webp 1280w, ../assets/shot/notification-preset-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notification-preset-panel.png" width="720" height="529" alt="Preset notifiche"></picture><br>
<sub>Parti da un design completo e modellalo sotto un'anteprima dal vivo del vero popup, che resta visibile mentre i controlli scorrono</sub>
</div>

### Punti di partenza {#starting-points}

La prima riga contiene quattordici design completi (*Classic*, *Aurora*, *Neon*, *Cover*, *Minimal*,
*Console*, *Terminal*, *Slate*, *Paper*, *Ember*, *Frost*, *Poster*, *Pixel* e *Ribbon*). Sceglierne
uno imposta tutti i controlli insieme; tienilo o modificalo. **Sorprendimi** crea un design a caso.
**Duplica** tiene il design attuale con un nuovo nome, così **Crea preimpostazione** aggiunge un preset
invece di sostituire quello di partenza.

### L'anteprima {#the-preview}

L'anteprima è il vero popup, e resta in alto mentre i controlli scorrono.

| Controllo | Cosa mostra |
| --- | --- |
| **Scheda** | Il popup alla sua dimensione. |
| **Confronta** | Tutti gli stati affiancati, compresi i due popup del tempo di gioco. |
| **Schermo** | Il popup su uno schermo finto (da 720p a 4K), alla sua vera dimensione e nella sua posizione. Lì si cambiano **Posizione** e **Scala**. |
| **Normale / Raro / 100% / Avanzamento** | Quale stato mostrare. **Inizio partita** e **Fine partita** mostrano i popup del tempo di gioco, con le tue parole se ne hai scritte (Impostazioni > Notifiche > Tempo di gioco). |
| **Riproduci** | Riproduce una volta entrata, permanenza e uscita del popup. |
| **Sfondo** | Su cosa poggia il popup: niente, una scena scura, una chiara o un'immagine della tua libreria. |

La casella sopra i gruppi filtra i controlli mentre scrivi. **Ctrl+Z** e **Ctrl+Y** annullano e
ripristinano.

### I controlli {#the-controls}

In modalità **Semplice**, la parte **Avanzata** di ogni gruppo è nascosta.

| Gruppo | Cosa regola |
| --- | --- |
| **Layout e dimensioni** | Dove sta l'icona, l'allineamento del testo, la larghezza, gli spazi e se mostrare il nome del gioco. |
| **Testo** | Il carattere (uno di cinque, o un tuo file TTF, OTF, WOFF o WOFF2 fino a 4 MB), dimensioni, numero di righe e colori. In Avanzata: spessore, maiuscole, spaziatura, ombra e contorno. |
| **Colori e sfondo** | Un colore, una sfumatura, l'immagine del gioco (il banner del negozio o l'immagine ampia senza titolo) o una tua, scurita o sfocata dietro il testo, più colore del testo, accento e opacità. In Avanzata, una trama e uno zoom lento sull'immagine finché il popup è visibile. |
| **Icona** | Dimensione e forma (quadrato arrotondato, cerchio, squircle, esagono o rombo), e in Avanzata un bordo e un bagliore. Un **logo** (PNG, JPEG, GIF, WebP o BMP, fino a 5 MB) può stare dietro il testo. |
| **Bordo e angoli** | L'arrotondamento degli angoli, la barra d'accento o il contorno e il suo spessore. |
| **Ombra e bagliore** | La profondità dell'ombra, il bagliore e se pulsa mentre il popup è visibile. |
| **Animazione e durata** | Da dove entra e dove esce il popup, e quanto resta. In Avanzata: distanza, velocità e curve. |
| **Raro e 100%** | Colori per raro e 100%, una tinta su tutta la scheda, la barra di avanzamento e un badge con la percentuale di sblocco. In Avanzata: i livelli argento e bronzo e un lucchetto per gli obiettivi nascosti. |
| **Suono** | Un suono solo per questo preset. Lascia **Impostazione dell'app** per usare quello della scheda Notifiche. |

| Pulsante | Cosa fa |
| --- | --- |
| **Anteprima** | Mostra il design come un vero popup sullo schermo, senza salvarlo. |
| **Crea preimpostazione** | Lo salva e lo seleziona. Quando il nome corrisponde a un tuo preset, diventa **Aggiorna preimpostazione** e lo sostituisce. |
| **Modifica una preimpostazione** | Ricarica uno dei tuoi preset nei controlli. |
| **Ripristina** | Riporta i controlli al design predefinito. Sul disco non cambia nulla. |
| **Rinomina** / **Elimina** | Compaiono quando è caricato uno dei tuoi preset. Le impostazioni che lo usavano seguono il nuovo nome. |
| **Esporta** / **Importa** | Portano un preset su un altro PC: vedi [Condividere un preset](#share-a-preset). |

Solo i preset creati con l'editor si possono modificare o eliminare; quelli inclusi non cambiano mai.
I tuoi preset stanno in `%APPDATA%\Achievement Watcher Next\presets\Users Presets` e sopravvivono agli
aggiornamenti.

### L'editor di layout {#the-layout-editor}

**Editor**, sotto l'anteprima, apre il design a schermo intero: la scheda al centro, i livelli a
sinistra, le impostazioni dell'elemento scelto a destra.

<div align="center">
<picture><source srcset="../assets/shot/preset-editor-800.webp 800w, ../assets/shot/preset-editor-1280.webp 1280w, ../assets/shot/preset-editor-1920.webp 1920w, ../assets/shot/preset-editor.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/preset-editor.png" width="800" height="493" alt="L'editor di layout: in alto gli strumenti per aggiungere elementi, a sinistra i livelli, al centro la scheda con la scelta di stato e sfondo sotto, a destra le impostazioni" loading="lazy" decoding="async"></picture><br>
<sub>L'editor di layout: livelli a sinistra, scheda al centro, impostazioni a destra</sub>
</div>

- Trascina per spostare, tira un angolo per ridimensionare, usa la maniglia rotonda per ruotare.
- **?** elenca tutte le scorciatoie e ripete il breve tour.

| | Cosa fa |
| --- | --- |
| **Aggiungi** | Un testo, un'immagine, un rettangolo, un'ellisse, una linea o un'icona (trofeo, medaglia, corona, stella e altre). Una GIF o una WebP animata (fino a 5 MB) si riproduce sulla scheda. |
| **Immagine del gioco** | Il logo, la copertina, il banner o l'icona del gioco dell'obiettivo sbloccato. Ogni gioco mostra i suoi; se non ha un logo, lo spazio resta vuoto. |
| **Luce in movimento** | Una luce che corre lungo il bordo della scheda, o di qualsiasi rettangolo o ellisse, alla velocità che vuoi. Prende il colore del grado o il tuo, e segue il bordo quando una descrizione lunga rende la scheda più alta. |
| **Parole del popup** | Un testo può contenere `{game}`, `{title}`, `{detail}`, `{rarity}`, `{tier}`, `{unlocked}`, `{total}`, `{dlc}`, `{level}`, `{rank}` e `{xp}`, sostituiti da nome del gioco, obiettivo, descrizione, percentuale, grado, quanti obiettivi hai e quanti ne ha il gioco, il DLC a cui appartiene, livello o rango del tuo profilo, o punti che dà. Gli ultimi tre restano vuoti finché **Livello del profilo** non è attivo nelle impostazioni. |
| **Riempimento ed effetti** | Colore, sfumatura o il colore del livello del popup (bronzo, argento o oro). Ombra, bagliore, angoli arrotondati, linee tratteggiate, specchio. Una forma impostata come **trasparente** apre un buco nella scheda. |
| **Uno stato alla volta** | **Modifica: Tutti** cambia un elemento per ogni stato; **Modifica: solo oro** (o lo stato mostrato) solo per quello. La scelta resta da un elemento all'altro e segue lo stato che mostri, finché non scegli Tutti. **Visibile** funziona allo stesso modo, così una corona può comparire solo sull'oro. |
| **Movimento** | Come entra ogni elemento (dissolvenza, salita, zoom, digitazione e altro), dopo quale ritardo, e se continua a muoversi (pulsazione, fluttuazione, rotazione, riflesso). La **Linea temporale** in basso mostra e regola quando entra ciascuno. |
| **Livelli** | L'occhio nasconde un elemento, il lucchetto lo blocca, le frecce cambiano l'ordine. **Maiusc** o **Ctrl** + clic ne seleziona più d'uno; **Ctrl+C** e **Ctrl+V** li copiano, anche in un altro preset. |

## Personalizzare un preset incluso {#customize-a-bundled-preset}

**Personalizza una preimpostazione** (modalità Avanzata), in cima all'editor, cambia alcune cose di un
preset incluso: **sfondo**, **colore del testo**, **accento**, **bordo**, **bagliore**, **carattere**
e **logo**. Spunta ciò che vuoi cambiare. Vengono salvate solo le tue modifiche, sopra il preset
incluso, così quando un aggiornamento lo migliora, migliora anche la tua versione.

<div align="center">
<picture><source srcset="../assets/shot/preset-customize-panel-800.webp 800w, ../assets/shot/preset-customize-panel-1280.webp 1280w, ../assets/shot/preset-customize-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/preset-customize-panel.png" width="720" height="529" alt="Personalizzazione del preset AW Next con un file di carattere e un logo, in anteprima dal vivo" loading="lazy" decoding="async"></picture><br>
<sub>AW Next con un suo file di carattere e un logo in alto a destra: cambiano solo le sezioni spuntate</sub>
</div>

- Funziona con i preset inclusi che disegnano la scheda standard. I preset della community (Batman,
  Onyx, Outline e altri) hanno un loro layout e non sono proposti.
- Un preset personalizzato non si può esportare. Per condividere un design, crealo nell'editor.
- La sorgente browser OBS mostra il preset incluso senza le tue modifiche.
- Un bagliore grande o un bordo largo possono essere tagliati al bordo del popup.

## Importare un tema da Steam Achievement Notifier {#import-a-theme-from-steam-achievement-notifier}

I temi di **Steam Achievement Notifier** (SAN) arrivano interi e si vedono e si muovono come in SAN.
Due pulsanti della scheda **Preset notifiche** li importano:

- **Importa tema SAN** legge un file `.san`, o lo `usertheme.json` di un tema che SAN ha già
  scompattato.
- **Importa da SAN su questo PC** importa tutti i temi salvati in SAN su questo PC. I quattro temi in
  uso (normale, semi-raro, raro e 100%) diventano un preset, `SAN - <theme name>` (nome del tema), e
  ogni altro tema un preset a sé. Rilanciarlo li aggiorna invece di aggiungere copie.

Il preset porta con sé immagini, carattere e suoni del tema, quindi SAN non serve più, e si può
esportare come `.awpreset`. **Modifica una preimpostazione** mostra le impostazioni proprie del tema
per il livello in anteprima (scheda, sfondo, testo, bagliore, contorno e icona), con **Disegnato da**
per disegnare quel livello con un altro tema SAN importato e **Immagine del trofeo** per seguire il
livello o mostrare sempre un colore. **Torna al tema importato** annulla le tue modifiche.

La scheda SAN usata da una notifica segue le tue impostazioni di rarità in AW Next. Un suono raro o
100% scelto in AW Next vince su quello del tema, e posizione e dimensione vengono dalla scheda
**Notifiche**. Dopo un'importazione, un resoconto elenca ciò che non è stato possibile portare.

### Cosa viene controllato prima di installare {#what-is-checked-before-anything-is-installed}

Un file di tema viene dal PC di qualcun altro, quindi passa gli stessi controlli di un `.awpreset`:
nulla viene eseguito, se ne estraggono solo immagini, caratteri e suoni entro limiti di dimensione, e
un'importazione fallita lascia intatti i tuoi preset.

## Condividere un preset {#share-a-preset}

**Esporta** e **Importa**, nella scheda **Preset notifiche**, spostano un preset come un unico file
`.awpreset`, con le sue immagini, i caratteri e il suono.

La [galleria dei preset](../gallery/) raccoglie questi file: **Galleria dei preset** la apre, e
**Pubblica nella galleria…** invia il tuo dall'app.
Cosa deve essere un invio è spiegato in [Le gallerie della community](community-galleries.md).

**Esporta** salva ciò che mostra la scheda, con il nome del campo **Nome**, anche se non l'hai ancora
creato. Niente del tuo PC lo accompagna: nessun percorso, nessun nome account, nessuna tua
impostazione.

**Importa** controlla il file e lo installa. Se il nome è già usato, scegli **Mantieni entrambe**
(l'importazione diventa `Nome (2)`) o **Sostituisci**. Il preset importato viene selezionato e compare
in **Modifica una preimpostazione**, da dove puoi riesportarlo o eliminarlo.

### Cosa viene controllato prima di installare {#what-is-checked-before-anything-is-installed-1}

Il file intero viene rifiutato, mai installato a metà, quando:

- non è un pacchetto di preset, o il suo file di descrizione manca o è rovinato;
- richiede un AW Next più recente;
- contiene un programma, uno script o qualunque cosa fuori da `preset/` e `sounds/`;
- un percorso interno punta fuori dalla sua cartella.

Nulla di un pacchetto viene eseguito durante il controllo. Il preset viene poi mostrato nella stessa
finestra isolata di un preset incluso.

### Cosa contiene un pacchetto {#what-a-package-contains}

```text
manifest.json     name, description, author, version, tags, format version,
                  minimum AW Next version, and the designer settings
preset/           index.html, style.css, images and fonts (relative paths only)
sounds/           optional audio, added to your sound list on import
```

Un'importazione non cambia mai il suono che hai scelto e non sovrascrive mai uno dei tuoi: un file
diverso con lo stesso nome arriva come `name (2)`. Il campo `author` viene compilato solo se hai messo
tu il tuo nome nel preset.

<div align="center">

[← Documentazione](README.md) · [Notifiche](notifications.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
