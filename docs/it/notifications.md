---
title: "Notifiche e popup degli obiettivi"
description: "Popup dell'overlay o notifiche di Windows: modalità di consegna, Automatico, suoni, posizione, modalità trofei, OBS, screenshot ricordo e clip video."
---

# Notifiche e popup degli obiettivi

AW Next annuncia uno sblocco con una notifica di Windows (toast), un popup sopra il gioco (l'overlay) o entrambi. La modalità predefinita, **Automatico**, sceglie quella giusta per ogni gioco, quindi la maggior parte delle persone non cambia nulla.

Tutto ciò che segue è in **Impostazioni > Notifiche**, tranne screenshot, clip e sorgente OBS, che sono in **Impostazioni > Catture**.

Su Linux la notifica è quella del desktop (GNOME o KDE) e l'overlay funziona allo stesso modo. Non disturbare e le notifiche prioritarie lì sono spiegati in [Desktop supportati](linux.md#supported-desktops).

<div align="center">
<picture><source srcset="../assets/shot/notifications-panel-800.webp 800w, ../assets/shot/notifications-panel-1280.webp 1280w, ../assets/shot/notifications-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notifications-panel.png" width="720" height="528" alt="Impostazioni - Notifiche"></picture><br>
<sub>Una modalità di consegna, un preset - Automatico pensa al resto</sub>
</div>

## Scegliere una modalità di consegna {#choose-a-delivery-mode}

| Modalità | Cosa ottieni |
|---|---|
| **Automatico** (predefinito) | Il popup sopra il gioco quando può essere mostrato, altrimenti una notifica di Windows. |
| **Overlay di gioco** | Sempre il popup, anche a schermo intero esclusivo, dove può restare invisibile. Se non può essere mostrato affatto, parte una notifica di Windows. |
| **Notifica di Windows** | Sempre la notifica di Windows. |
| **Entrambi** | Tutti e due insieme. |

La finestra della libreria può restare chiusa: è il monitoraggio in background a inviare le notifiche.

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-800.webp 800w, ../assets/shot/notification-popup.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup.png" width="440" height="126" alt="Un popup di sblocco" loading="lazy" decoding="async"></picture><br>
<sub>Il popup dell'overlay, disegnato dal preset scelto con l'immagine del gioco</sub>
</div>

> [!TIP]
> Usa i pulsanti di prova dopo aver cambiato modalità. Una prova riuscita dimostra la visualizzazione; uno sblocco reale richiede anche che il gioco sia monitorato bene.

### Come decide Automatico {#how-automatic-decides}

| Situazione | Cosa succede |
|---|---|
| Niente copre lo schermo, o il gioco è in finestra o senza bordi | Il popup sopra il gioco. |
| Il gioco è a **schermo intero** normale (la maggior parte) | Una notifica di Windows, sopra il gioco senza togliergli il focus. |
| Il gioco usa lo **schermo intero esclusivo** (giochi vecchi, molti giochi OpenGL) | Windows non disegna nulla sopra. La notifica aspetta nel Centro notifiche; il suono e la vibrazione del controller ci sono comunque. Metti il gioco senza bordi per vederla. |
| Il popup non può essere disegnato, o è fallito | Una notifica di Windows. Dopo un errore si usano notifiche di Windows per dieci minuti, poi si riprova il popup. |

Lo stesso sblocco non viene mai annunciato due volte. AW Next non inietta nulla nei giochi.

Il pannello [Stato dei giochi](game-health.md) di un gioco ha una riga Notifiche. Dice come è stata consegnata l'ultima notifica e perché, per esempio *Funziona - ripiego su Windows attivo*, e se Windows l'ha trattenuta.

### Trasmissione locale {#local-broadcast}

**Trasmissione locale (port 8082)** (modalità Avanzata) passa ogni notifica ad altri programmi su questo PC, come gli overlay per lo streaming.

- È attiva per impostazione predefinita, raggiungibile solo da questo PC e non mostra nulla.
- Spegnila se non la usi.
- Lo stesso indirizzo serve la [sorgente browser OBS](#show-unlocks-on-stream-obs).

### Consegna su Linux {#delivery-on-linux}

Su Linux, **Consegna su Linux** stabilisce come arriva ogni tipo di notifica: sblocchi, sblocchi rari, completamento al 100%, ogni emulatore, progressi e tempo di gioco.

| Scelta | Cosa ottieni |
|---|---|
| **Automatico** (predefinito) | Segue la modalità sopra e usa la notifica di Steam in modalità Gioco quando il plugin Decky è installato. |
| **Popup animato** | Il popup di AW Next. |
| **Notifica di Steam (Decky)** | La notifica di Steam stessa, tramite il [plugin Decky](#the-decky-plugin). |
| **Notifica di sistema** | La notifica del desktop. |

## Notifiche prioritarie di Windows {#priority-windows-notifications}

I giochi a schermo intero e le regole automatiche di Windows possono attivare **Non disturbare**, che nasconde le notifiche normali. **Notifiche prioritarie** lascia passare gli sblocchi.

1. Attiva **Notifiche prioritarie**.
2. Windows chiede una volta se AW Next può inviarle. Accetta.

Puoi cambiare la risposta più tardi nelle impostazioni di notifica di Windows. L'opzione è disattivata per impostazione predefinita, vale solo per sblocchi e completamenti (non avanzamento o tempo di gioco) e richiede Windows 11. Su Windows 10 non fa nulla. Vedi [la documentazione Microsoft sulle notifiche delle app](https://learn.microsoft.com/en-us/windows/apps/develop/notifications/app-notifications/app-notifications-content).

## Giochi avviati da Steam {#games-steam-runs}

Steam mostra il proprio popup per i giochi che avvia, quindi AW Next tace per loro per impostazione predefinita.

- Attiva **Giochi del client Steam** per avere anche la notifica di AW Next, con suono, rarità e screenshot. Vale anche per i giochi aggiunti con SteamTools, LuaTools o GreenLuma.
- Per tenere solo quella di AW Next, disattiva **Steam > Impostazioni > Notifiche > Sblocco un obiettivo**.

## Aspetto e suono {#look-and-sound}

### L'aspetto del popup {#the-popups-look}

L'aspetto del popup è un **preset**: dieci sono inclusi nell'app, e puoi crearne e condividerne di tuoi. Vedi [Preset notifiche](presets.md). **Opacità** (dal 30% al 100%) decide quanto è trasparente il popup.

### Suoni {#sounds}

- **Suono** accetta file `.wav`, `.mp3`, `.ogg`, `.flac`, `.m4a` o `.aac`. **Casuale** riproduce ogni volta uno dei tuoi diverso.
- **Suono per obiettivo raro**, **Suono di completamento al 100%** e **Suono dell'avanzamento** (modalità Avanzata) danno a quei popup un suono proprio, o **Nessuno** per il silenzio.
- **Suono bronzo**, **Suono argento** e **Suono oro** (modalità Avanzata) seguono il livello mostrato dal popup, in entrambe le visualizzazioni della rarità e per i veri trofei delle console. Lasciati su **Come gli sblocchi**, mantengono il suono dei rari se si applica, altrimenti quello abituale. Ogni livello ha anche un volume proprio.
- Un suono scelto per un gioco nel suo pannello vince, ma un gioco impostato in silenzio resta in silenzio.
- Un preset condiviso può portare un suo suono, che sostituisce quello scelto qui. Vedi [Condividere un preset](presets.md#share-a-preset).
- Il volume del popup va dallo 0% al 200%. **Volume rari**, **Volume platino** e **Volume progressi** (modalità Avanzata) danno a quei popup un volume proprio; lasciati sul valore predefinito seguono il volume principale. Le notifiche di Windows suonano al volume di sistema.
- La durata segue il preset o un tempo fisso che imposti. Le notifiche del tempo di gioco sono silenziose.

### Emulatori e recomp {#emulators-and-recomp}

**Emulatori e recomp** dà a ogni console il suo preset, il suo suono e il suo volume:

- **Xbox 360: Xenia, recomp, profiles**
- **PlayStation 3: RPCS3, recomp**
- **PlayStation 4: shadPS4, recomp**
- **PlayStation 5: Kyty**

I porting PC ricompilati seguono la scelta della loro console. **Come il principale** mantiene le impostazioni principali.

## Posizione e dimensione {#position-and-scale}

Scegli un angolo, un bordo o il centro. La posizione si misura su tutto lo schermo, quindi un popup in basso tocca il bordo dello schermo, non la cima della barra delle applicazioni.

- **Riposiziona il popup** ti permette di trascinarlo ovunque. Quel posto personalizzato resta com'è, e torna in vista se il suo monitor non c'è più.
- **Dimensione** ridimensiona tutto il popup.
- **Posizione per preimpostazione**, nella scheda **Preset notifiche**, dà a una preimpostazione la sua posizione e la sua distanza dal bordo, così la preimpostazione di un emulatore può stare in un altro angolo. **Come il principale** segue le impostazioni qui sopra, e una posizione scelta nel pannello di un gioco ha comunque la precedenza.
- Con più schermi, il popup compare sullo schermo del gioco a cui stai giocando. Le notifiche di Windows compaiono sempre sullo schermo principale.

### Popup di avanzamento {#progress-popups}

I popup di avanzamento annunciano un contatore che procede (uccidi 50 nemici, percorri 100 km).

- **Posizione progresso** e **Dimensione avanzamento** (modalità Avanzata) danno loro un posto e una dimensione propri.
- **Tappe di avanzamento** (modalità Avanzata) ne mostra uno solo quando un contatore supera un altro 10, 25 o 50% del suo obiettivo. Lo sblocco vero e proprio viene sempre mostrato.

L'elenco dell'overlay ha le sue scorciatoie da tastiera (vedi la [guida all'overlay](overlay.md#keyboard-shortcuts-overlay-open)) e si può usare con un gamepad (vedi la [guida al controller](controller.md)).

### Popup del tempo di gioco {#playtime-popups}

Con **Notifiche del tempo di gioco** attivo, un popup annuncia l'avvio di un gioco e, alla chiusura, quanto hai giocato.

- **Preimpostazione all'avvio del gioco** e **Preimpostazione a fine sessione** scelgono la preimpostazione che disegna ciascun popup, così i due possono avere un aspetto diverso. **Come gli sblocchi** mantiene preimpostazione e posizione degli sblocchi. Un'altra preimpostazione vale per ogni gioco, anche per uno con una preimpostazione propria, nella posizione che le dà **Posizione per preimpostazione**, se ne ha una.
- **Avvio del gioco** e **Fine sessione** accettano un titolo e un testo tuoi: `{game}` è il nome del gioco, `{duration}` quanto hai giocato. Un campo lasciato vuoto mantiene il testo abituale. Il popup e le notifiche di sistema mostrano le stesse parole.
- **Barra di avanzamento degli obiettivi** (disattivata per impostazione predefinita) aggiunge ai due popup e alle notifiche di sistema una barra con gli obiettivi sbloccati finora, per esempio 12/50. Il gioco deve avere un elenco di obiettivi nella libreria.
- In **Preset notifiche**, **Inizio partita** e **Fine partita** sopra l'anteprima mostrano come una preimpostazione li disegna.

## Comportamento per gioco {#per-game-behavior}

Apri il pannello strumenti di un gioco e scegli **Notifiche** per dargli preset, posizione, suono o dimensione propri.

- Ciò che non tocchi segue l'impostazione generale.
- I pulsanti di prova lì mostrano quel gioco con la sua immagine senza toccare i tuoi progressi.
- Fai clic destro su un gioco e scegli **Silenzia le notifiche di progresso** per zittire i suoi popup di avanzamento mantenendo gli sblocchi.
- Per un gioco che mostra già i propri popup degli obiettivi, fai clic destro su di esso e togli la spunta a **Impostazioni di gioco > Mostra le notifiche**. AW Next continua a seguirlo ma non mostra più popup né notifiche di sistema per quel gioco, tempo di gioco compreso. Screenshot, clip e la sorgente browser di OBS seguono ancora i suoi sblocchi.

### Obiettivi rari {#rare-achievements}

Un obiettivo raro mostra la sua percentuale di sblocco e lo stile raro del preset:

| Grado | Percentuale di sblocco |
|---|---|
| **Oro** | 5% o meno |
| **Argento** | fino al 10% |
| **Bronzo** | fino al 15% |

Cambia questi limiti con **Impostazioni > Generale > Soglie di rarità** su Personalizzato (modalità Avanzata).

### Modalità trofei {#trophy-mode}

Imposta **Impostazioni > Generale > Badge di rarità** su **Tutti, stile PlayStation** per classificare ogni obiettivo in base alla percentuale di sblocco, come i trofei PlayStation:

| Grado | Percentuale di sblocco |
|---|---|
| **Oro** | sotto il 20% |
| **Argento** | sotto il 50% |
| **Bronzo** | altrimenti, o quando la percentuale non è nota |

**Soglie di rarità** sposta quei limiti. I gradi compaiono nella pagina del gioco, nell'overlay, nel profilo e nelle notifiche.

<div align="center">
<picture><source srcset="../assets/shot/trophy-profile-800.webp 800w, ../assets/shot/trophy-profile-1280.webp 1280w, ../assets/shot/trophy-profile.webp 1410w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/trophy-profile.png" width="440" height="95" alt="L'intestazione del profilo con il numero di trofei platino, oro, argento, bronzo e comuni" loading="lazy" decoding="async"></picture><br>
<sub>Il profilo conta ogni sblocco per grado, con il platino per i giochi finiti</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/trophy-game-panel-800.webp 800w, ../assets/shot/trophy-game-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/trophy-game-panel.png" width="560" height="671" alt="Una pagina di gioco in cui ogni obiettivo è oro, argento o bronzo" loading="lazy" decoding="async"></picture><br>
<sub>Nella pagina di un gioco ogni obiettivo porta il suo grado e la quota di giocatori che lo hanno</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-trophy-800.webp 800w, ../assets/shot/notification-popup-trophy.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup-trophy.png" width="440" height="126" alt="Un popup di sblocco in stile oro" loading="lazy" decoding="async"></picture><br>
<sub>Uno sblocco oro con il preset AW Next</sub>
</div>

### Platino {#platinum}

- Ogni sorgente può mostrare il popup del platino quando un gioco è finito. L'obiettivo «ottieni tutti gli obiettivi» di un gioco conta come il suo platino. Anche un obiettivo «raccogli tutti i trofei» conta quando è l'ultimo che sblocchi: il popup del platino lo mostra allora una sola volta, con il suo nome e la sua icona.
- Con un account PlayStation collegato in **Impostazioni > Account**, un gioco uscito anche su PlayStation usa il suo vero elenco di trofei: ogni obiettivo prende il grado del trofeo corrispondente, e il vero platino compare con nome e icona. Gli emulatori PlayStation tengono i propri trofei.
- Per impostazione predefinita il platino arriva quando il gioco base è finito, come su PlayStation, senza DLC. **Impostazioni > Notifiche > Il platino richiede** passa da **Gioco base** a **Tutto, DLC inclusi**. Con **Tutto, DLC inclusi**, l'obiettivo platino proprio di un gioco ottenuto prima del resto dell'elenco compare come un obiettivo normale. Il platino arriva quando tutto è sbloccato.
- **Impostazioni > Notifiche > Immagini dei trofei PlayStation** (disattivato per impostazione predefinita) dà a uno sblocco l'immagine del suo trofeo PlayStation quando quell'immagine non ha sfondo. Anche molti trofei sono semplici quadrati: quelli, e i giochi senza elenco PlayStation, tengono l'immagine solita.
- In un gioco con DLC, **Solo platino** nella pagina del gioco nasconde ciò che al platino non serve.
- **Platino in solitaria**, nella stessa pagina, esclude dal platino gli obiettivi multigiocatore e online di un gioco. Fai clic destro su un obiettivo per escluderlo o contarlo di nuovo.

Gli obiettivi che Steam ha tolto da un gioco non contano più: restano in grigio in fondo all'elenco, segnati *Non più su Steam*. AW Next se ne accorge entro 3 giorni, o subito con **Impostazioni > Avanzate > Riverifica elenchi obiettivi**.

## Mostrare gli sblocchi in diretta (OBS) {#show-unlocks-on-stream-obs}

Catturare il popup come finestra non funziona, perché dura pochi secondi. Usa invece una sorgente **Browser**.

1. In **Impostazioni > Catture > Sorgente browser OBS** (modalità Avanzata), **Anteprima** apre la pagina nel browser con uno sblocco di esempio ogni dieci secondi, e **Copia collegamento** copia l'indirizzo.
2. In OBS: **+ > Browser**, e incolla l'indirizzo in **URL**.
3. Imposta qualsiasi **Larghezza** e **Altezza**. La scheda riempie il riquadro.

La sorgente mostra lo stesso preset, la stessa immagine e la stessa rarità del popup, e i pulsanti di prova arrivano anche lì, qualunque sia la modalità di consegna.

> [!TIP]
> **Una sorgente più grande dà una scheda più nitida.** Rendi la sorgente circa il doppio del preset e riducila della metà nella scena. `http://127.0.0.1:8082/obs/_config` indica entrambe le dimensioni.

### Opzioni {#options}

Aggiungile all'indirizzo, `?first=x&then=y`:

| Opzione | Effetto |
|---|---|
| `?test=1` | Uno sblocco di esempio ogni dieci secondi, per posizionare la sorgente. Toglilo dopo. |
| `?scale=2` | Uno zoom fisso invece di riempire la sorgente. `?scale=app` usa la dimensione delle Impostazioni. |
| `?duration=8000` | Tiene ogni scheda sullo schermo per quei millisecondi. |
| `?sound=1` | Riproduce il suono della notifica nella sorgente, così arriva alla diretta senza catturare l'audio del desktop. Spunta **Controlla l'audio tramite OBS** sulla sorgente. |
| `/obs/preset/Xbox/` | Usa quel preset per la diretta, qualunque sia quello del desktop. Funzionano anche i tuoi preset. |

### Note {#notes}

- La pagina resta vuota tra uno sblocco e l'altro e non costa nulla finché non ne arriva uno.
- Solo questo PC può raggiungerla.
- Solo la prima copia di AW Next serve l'indirizzo. Se una seconda copia, o un altro programma, occupa la porta 8082, la sorgente resta vuota: chiudi l'altro e si ricollega in pochi secondi.
- Se la sorgente resta vuota con uno sblocco reale, controlla che i pulsanti di prova funzionino, poi che la riga **Trasmissione locale (port 8082)** sia attiva.

## Obiettivi nelle pagine della libreria di Steam {#achievements-on-steams-library-pages}

Steam non mostra obiettivi per un collegamento non Steam. Due estensioni colmano questa lacuna:

- Il plugin Millennium (nella cartella `millennium/` del repository) li aggiunge alla pagina del collegamento: la sezione Obiettivi di Steam, il contatore, l'elenco completo e la scheda «I tuoi contenuti» di Big Picture. Un collegamento viene riconosciuto meglio quando avvia lo stesso exe dell'**Eseguibile** del gioco in AW Next.
- L'estensione Playnite in `playnite/` fa lo stesso per una libreria Playnite, e funziona anche con AW Next chiuso, dall'elenco della sua ultima scansione.

Il README di ciascuno spiega l'installazione. Su Windows, AW Next li tiene aggiornati una volta installati.

### Scrivi il tuo plugin {#write-your-own-plugin}

Collegati a `ws://127.0.0.1:8082` e chiedi un gioco:

```json
{ "cmd": "bridge-game", "id": "r1", "exe": "D:\\Games\\Pinyon Shift\\pinyon_shift.exe", "launchOptions": "", "steamAppId": 0, "name": "Forza Horizon" }
```

Ogni campo tranne `cmd` è facoltativo. AW Next prova l'exe, una cartella di gioco o una ROM nelle opzioni di avvio, l'AppID Steam, un launcher nella cartella del gioco, il nome dell'exe e poi il titolo esatto, e risponde «non trovato» quando un passaggio corrisponde a più giochi. La risposta:

```json
{ "cmd": "bridge-game", "id": "r1", "bridge": 1, "found": true,
  "game": { "id": "x360-4D5309C9", "name": "Forza Horizon", "total": 50, "unlocked": 12,
    "achievements": [{ "id": "1", "name": "...", "description": "...", "icon": "https://...", "iconLocked": "https://...",
      "hidden": false, "rarity": 12.5, "unlocked": true, "unlockedAt": 1790000000 }] } }
```

- `unlockedAt` è in secondi Unix. `rarity` e `progress` (`{ "current": 6, "max": 50 }`) ci sono solo se noti. Un'icona salvata su questo PC arriva come indirizzo `http://127.0.0.1:8082/bridge/icon/...`.
- Quando uno sblocco nel flusso porta l'`id` del gioco in `appID`, richiedi di nuovo per aggiornare.
- Solo le pagine di Steam (`https://steamloopback.host`) e i programmi nativi possono collegarsi; i siti web sono rifiutati. Una password websocket, se impostata, è obbligatoria.
- Non collegarti come `?client=decky`: quel nome resta ai plugin Decky fino alla 0.1.0 e dice ad AW Next che le notifiche le mostra Steam.

## Il plugin Decky {#the-decky-plugin}

Su Linux, il plugin Decky mostra le notifiche di AW Next come notifiche di Steam in modalità Gioco e aggiunge un pannello di accesso rapido con i tuoi obiettivi, nella lingua di AW Next. Parla con AW Next attraverso un ponte locale, mai attraverso la rete.

- AW Next scrive `aw-next-decky/bridge.json` accanto a un socket nella tua cartella di runtime (`$XDG_RUNTIME_DIR`). Entrambi sono leggibili solo dal tuo utente, e il file contiene un token creato a ogni avvio di AW Next.
- Il plugin riferisce ogni notifica: consegnata a Steam, mostrata, cliccata o fallita.
- Se Steam non ha ricevuto la notifica entro 2,5 secondi, o il plugin dice che è fallita, AW Next mostra invece il suo popup. Una notifica non compare mai due volte.
- I plugin fino alla 0.1.0, che leggono la trasmissione locale, per ora funzionano ancora. Aggiorna il plugin.

Il [README](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/decky/README.md) del plugin spiega come compilarlo e installarlo.

## Screenshot ricordo {#screenshot-souvenirs}

**Screenshot allo sblocco** (**Impostazioni > Catture**) salva un'immagine dello schermo subito dopo la comparsa di un obiettivo, popup compreso.

- Il file è `<folder>\<game>\<achievement> - <date>.png`.
- La cartella è `Pictures\Achievement Watcher Next` se non ne scegli un'altra; **Apri cartella** la apre.
- Con più monitor viene catturato quello del gioco.
- L'immagine viene scattata quando il testo del popup è disegnato e ha smesso di muoversi. Un popup che non disegna nulla entro 15 secondi non ha screenshot; il suo clip viene comunque salvato.

**Screenshot HDR** (modalità Avanzata, Windows) è su **Automatico**: quando l'HDR di Windows è attivo sullo schermo del gioco, i colori vengono convertiti perché l'immagine non sembri sbiadita. Se non riesce, viene fatto uno screenshot normale, quindi non si perde nulla.

**Per quali obiettivi**, sia nella sezione degli screenshot sia in quella dei clip di **Impostazioni
> Catture**, sceglie le rarità da catturare: per esempio screenshot per i bronzi e clip per argenti
e ori. Le rarità sono quelle mostrate dai tuoi popup e, finché non scegli, viene catturato tutto.

**Avviso dimensione**, più in basso, all’inizio è disattivato. Scegli una dimensione e AW Next ti
avvisa una volta quando screenshot e clip insieme la superano. La pagina mostra anche quanto
occupano adesso. Non viene mai eliminato nulla al posto tuo.

## Clip video {#video-clips}

**Clip video allo sblocco** (**Impostazioni > Catture**) funziona come il video dei trofei di una console. È spento finché non lo accendi.

1. Mentre un gioco monitorato è in esecuzione, gli ultimi secondi restano in memoria.
2. Quando compare un obiettivo, il tratto attorno viene salvato come `<folder>\<game>\<achievement> - <date>.mp4`, in `Videos\Achievement Watcher Next` se non scegli un'altra cartella.
3. Obiettivi sbloccati a breve distanza condividono una clip, a meno che **Sblocchi ravvicinati** sia su **Una per obiettivo**.

<div align="center">
<picture><source srcset="../assets/shot/video-clip-panel-800.webp 800w, ../assets/shot/video-clip-panel-1280.webp 1280w, ../assets/shot/video-clip-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/video-clip-panel.png" width="720" height="528" alt="Impostazioni, Catture: la sezione Clip video con il suo interruttore" loading="lazy" decoding="async"></picture><br>
<sub>La sezione Clip video è nella scheda Catture ed è spenta finché non la accendi</sub>
</div>

### Impostazioni delle clip {#clip-settings}

La maggior parte delle righe compare solo in modalità Avanzata. La dimensione indicata sotto è il massimo che una clip può occupare.

| Impostazione | Scelte | Predefinito |
|---|---|---|
| Durata della clip | Da 10 a 60 secondi | 20 s |
| Prima dello sblocco | Da 0 secondi all'intera clip. Alzalo se le notifiche arrivano tardi nei giochi pesanti | Metà della clip |
| Formato | H.264, HEVC o AV1, salvato in MP4 | H.264 |
| Risoluzione | Schermo, 2160p, 1440p, 1080p o 720p, mai sopra lo schermo | 1080p |
| Frequenza fotogrammi | 30 FPS, 60 FPS o Libera (la frequenza del tuo schermo) | 30 FPS |
| Qualità | Bassa, Media o Alta | Media |
| Suono | Solo il gioco, o tutto il PC | Solo gioco |
| Area registrata | La finestra del gioco, o lo schermo intero | Finestra del gioco |
| Sblocchi ravvicinati | Una clip per tutti, o una per obiettivo | Una clip |
| Registratore (Windows) | AW Next, NVIDIA Instant Replay o AMD Instant Replay | AW Next |
| Elimina il replay del driver | Attivato o Disattivato | Disattivato |
| Unisci salvataggi vicini | Attivato o Disattivato | Disattivato |

### Buono a sapersi {#good-to-know}

- **Costo.** Non gira nulla finché non gira un gioco. La registrazione usa il codificatore video della scheda grafica, ben sotto l'1% del processore e circa 70-110 MB di memoria. Nulla viene scritto prima di uno sblocco.
- **Formato.** H.264 si riproduce ovunque, Discord e telefoni compresi. HEVC e AV1 fanno file più piccoli; AV1 richiede una GeForce RTX 40, Radeon RX 7000, Intel Arc o più recente. Senza il formato scelto, la clip viene registrata in H.264. Una scheda senza codificatore H.264 registra con il processore, al massimo a 1080p e 30 FPS.
- **Finestra del gioco** riprende solo il gioco, senza altre finestre né i popup di AW Next. Su Windows 10 lo schermo viene ritagliato sulla finestra del gioco, quindi una finestra sopra il gioco si vede. **Schermo intero** riprende il monitor del gioco, popup compresi. Un gioco molto vecchio a schermo intero esclusivo può dare fotogrammi neri.
- **Solo gioco** lascia fuori chat vocale e musica. Se non è possibile, viene registrato tutto il PC.
- Con l'HDR di Windows attivo, le clip ricevono la stessa correzione dei colori degli screenshot.
- Se il registratore smette di rispondere, AW Next lo riavvia, e rinuncia per quel gioco dopo cinque tentativi.
- Con **NVIDIA o AMD Instant Replay** registra il driver grafico. Dopo ogni sblocco salva il suo replay, e lo sblocco viene tagliato da quel file senza ricodifica; per AMD, AW Next preme la tua scorciatoia per salvare Instant Replay. Attiva prima Instant Replay e la cattura del desktop nella NVIDIA App o in AMD Software. **Elimina il replay del driver** cancella poi solo il file salvato per quel clip, e solo se nulla lo ha modificato. **Unisci salvataggi vicini** conserva ogni replay fino a 145 secondi (al massimo 32 file o 16 GB), così uno sblocco vicino a uno precedente viene tagliato a cavallo di entrambi.

## Rivedere un ricordo {#seeing-a-souvenir-again}

- Fai clic destro su un obiettivo sbloccato e scegli **Mostra screenshot** o **Mostra clip** per aprirlo in un visualizzatore, con **Mostra nella cartella** per trovare il file.
- Nell'overlay, i pulsantini sotto **Sbloccato** aprono lo stesso visualizzatore. Con il controller, sinistra e destra scorrono, A riproduce una clip e B chiude.
- Rinominare il gioco o cambiare lingua all'app non perde il collegamento.

## Se una prova o uno sblocco non compare {#if-a-test-or-unlock-does-not-appear}

1. Controlla che le notifiche siano attive e leggi la riga Notifiche del pannello **[Stato dei giochi](game-health.md)** del gioco.
2. Controlla che il monitoraggio in background sia in esecuzione.
3. Per il popup, scegli un preset valido e riprova fuori da un gioco a schermo intero esclusivo, o usa **Automatico**.
4. Se un gioco a schermo intero o Non disturbare nascondono le notifiche di Windows, attiva **Notifiche prioritarie** e accetta la richiesta di Windows.
5. Controlla AW Next nelle impostazioni di notifica di Windows.
6. Apri **Impostazioni > Avanzate > Diagnostica** e guarda i registri.

Se non basta, vedi [Risoluzione dei problemi](troubleshooting.md#notifications-do-not-appear).

<div align="center">

[← Documentazione](README.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
