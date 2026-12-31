---
title: "Per iniziare"
description: "Installa Achievement Watcher Next, segui la guida del primo avvio, scegli Semplice o Avanzata, trova i tuoi giochi e mantieni l'app aggiornata."
---

# Per iniziare

Installa AW Next, rispondi alla guida del primo avvio e i tuoi giochi compaiono con i loro obiettivi.

AW Next funziona su Windows 10 e 11 e su Linux (x64). Su Linux, installa l'AppImage come spiega [Linux e Steam Deck](linux.md), poi torna qui: tutto quello che segue vale anche lì, con `~/.config/Achievement Watcher Next` al posto di `%APPDATA%\Achievement Watcher Next`.

## Installazione {#install}

Su Windows:

1. Scarica `Achievement.Watcher.Setup.<version>.exe` dall'[ultima release](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest). Per tenere i dati accanto all'app, prendi invece `Achievement.Watcher.Portable.<version>.zip`.
2. Esegui il programma di installazione, poi apri AW Next dal menu Start.

Su Linux (x64, beta):

1. Scarica `Achievement.Watcher.<version>.AppImage` dalla stessa release.
2. Rendilo eseguibile con `chmod +x`, poi avvialo. Serve FUSE 2: `libfuse2t64` su Ubuntu 24.04.

I tuoi dati sono qui:

| Sistema | Cartella |
|---|---|
| Windows | `%APPDATA%\Achievement Watcher Next` (la versione portable usa una cartella `data` accanto all'app) |
| Linux | `~/.config/Achievement Watcher Next` |

> [!WARNING]
> Il programma di installazione è firmato con il certificato del progetto (`CN=Shirow`), non con uno commerciale, quindi Windows SmartScreen può chiederti di confermare. Vedi [Avviso dell'antivirus o di SmartScreen](troubleshooting.md#antivirus-or-smartscreen-warning).

## Primo avvio {#first-launch}

Una guida al primo avvio fa poche domande in sei passi.

<div align="center">
<picture><source srcset="../assets/shot/onboarding-dialog-800.webp 800w, ../assets/shot/onboarding-dialog-1280.webp 1280w, ../assets/shot/onboarding-dialog-1920.webp 1920w, ../assets/shot/onboarding-dialog.webp 2204w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-dialog.png" width="720" height="474" alt="Guida al primo avvio: scelta della lingua e dell'interfaccia Semplice o Avanzata"></picture><br>
<sub>Il primo passo: la lingua e l'interfaccia Semplice o Avanzata</sub>
</div>

1. **Base**: la lingua (dell'interfaccia e dei dati dei giochi) e l'interfaccia, Semplice o Avanzata (vedi sotto).
2. **Profilo**: il nome mostrato nell'intestazione, un avatar facoltativo e il tuo account Steam principale.
3. **Giochi**: quello che AW Next ha trovato su questo PC. Aggiungi una cartella solo se manca qualcosa.
4. **Sorgenti**: accessi facoltativi. Puoi saltarli e collegarti più tardi in **Impostazioni > Account**. Tutto ciò che è installato viene già letto, quindi **Regola le sorgenti** resta chiuso.
5. **Aspetto e avvisi**: il tema e come compaiono gli obiettivi, con un pulsante **Prova notifica**.
6. **Pronto**: un riepilogo con un pulsante **Modifica** per ogni scelta.

<div align="center">
<picture><source srcset="../assets/shot/onboarding-ready-dialog-800.webp 800w, ../assets/shot/onboarding-ready-dialog-1280.webp 1280w, ../assets/shot/onboarding-ready-dialog-1920.webp 1920w, ../assets/shot/onboarding-ready-dialog.webp 2204w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-ready-dialog.png" width="720" height="474" alt="L'ultimo passo della guida al primo avvio, con il riepilogo e le schede Buono a sapersi" loading="lazy" decoding="async"></picture><br>
<sub>L'ultimo passo: ogni scelta con il suo pulsante Modifica, poi alcune funzioni utili da conoscere</sub>
</div>

**Salta la configurazione** tiene le tue risposte e avvia la prima scansione. **Impostazioni > Generale** riapre la guida.

Gli accessi si trovano in **Impostazioni > Account**. Ognuno è facoltativo e aggiunge ciò che questo PC non può vedere da solo.

<div align="center">
<picture><source srcset="../assets/shot/accounts-panel-800.webp 800w, ../assets/shot/accounts-panel-1280.webp 1280w, ../assets/shot/accounts-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/accounts-panel.png" width="720" height="528" alt="Impostazioni, Account: Steam, Epic Games, Xbox PC, RetroAchievements, PlayStation, Rockstar Games ed EA, ciascuno nella sua riga" loading="lazy" decoding="async"></picture><br>
<sub>Tutti gli accessi in una sola pagina, ciascuno facoltativo</sub>
</div>

## Semplice e Avanzato {#simple-and-advanced}

Il controllo **Interfaccia** in cima alle **Impostazioni** passa dall'uno all'altro quando vuoi.

<div align="center">
<picture><source srcset="../assets/shot/settings-panel-800.webp 800w, ../assets/shot/settings-panel-1280.webp 1280w, ../assets/shot/settings-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/settings-panel.png" width="720" height="528" alt="Impostazioni di AW Next" loading="lazy" decoding="async"></picture><br>
<sub>Il controllo Interfaccia è accanto al titolo del pannello; il campo di ricerca cerca in tutte le schede</sub>
</div>

- **Semplice** mostra le schede di tutti i giorni: Generale, Aspetto, Controller, Notifiche, Preset notifiche, Catture, Sorgente, Account, Console e porting, Cartelle, Aiuto e Novità.
- **Avanzato** aggiunge le schede **Steam / GBE Fork**, **Ubisoft / Uplay R1/R2** e **Avanzate**, più altre opzioni nelle altre schede.

Semplice nasconde solo dei controlli. Monitoraggio, scansioni e notifiche funzionano allo stesso modo, e i tuoi valori restano lì quando torni indietro. Game Health dà un giudizio breve in Semplice e i file e i numeri esatti in Avanzato. Un'installazione esistente passa ad Avanzato.

### Ricerca, aiuto e novità {#search-help-and-whats-new}

- Il campo di ricerca in cima alle **Impostazioni** cerca in tutte le schede insieme. `Ctrl+F` ci porta lì, `Esc` lo svuota.
- **Impostazioni > Aiuto** risponde alle domande comuni con la tua scorciatoia, il tuo controller e le tue notifiche.
- **Novità**, lì accanto, mostra le note di ogni versione.

<div align="center">
<picture><source srcset="../assets/shot/whats-new-800.webp 800w, ../assets/shot/whats-new-1280.webp 1280w, ../assets/shot/whats-new-1920.webp 1920w, ../assets/shot/whats-new.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/whats-new.png" width="800" height="493" alt="Impostazioni, Novità: un elenco di versioni a sinistra e le note della versione scelta a destra, con un campo di ricerca e un interruttore Stabile o Con nightly" loading="lazy" decoding="async"></picture><br>
<sub>Novità: scegli una versione, oppure cerca nelle note</sub>
</div>

## La libreria {#the-library}

**Impostazioni > Sorgente** elenca da dove arrivano gli obiettivi; lo scudo indica le piattaforme ufficiali. Vedi [Sorgenti compatibili](sources.md).

### Viste e riquadri {#views-and-tiles}

Il selettore tra la ricerca e il pulsante `+` offre sei viste: schede grandi, copertine verticali, una versione compatta di ciascuna, un elenco e una tabella dettagliata con tempo di gioco e ultima sessione.

<div align="center">
<picture><source srcset="../assets/shot/library-views-800.webp 800w, ../assets/shot/library-views-1280.webp 1280w, ../assets/shot/library-views-1920.webp 1920w, ../assets/shot/library-views.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/library-views.png" width="800" height="493" alt="La vista Dettagli della libreria con ultimo obiettivo, ultima sessione e tempo di gioco" loading="lazy" decoding="async"></picture><br>
<sub>La vista Dettagli: ultimo obiettivo, ultima sessione e tempo di gioco di ogni gioco</sub>
</div>

**Impostazioni > Aspetto > Riquadri della libreria** imposta:

- la dimensione e la spaziatura dei riquadri;
- cosa mostra ciascuno (nome, barra di avanzamento, icona della piattaforma, pallino di stato, pulsanti);
- **Icone sulla grafica**: sposta l'icona della piattaforma, il pallino di stato e l'indicatore di possesso sulla copertina, sempre o solo sul riquadro sotto il mouse;
- **Etichetta «Nessun obiettivo»**: per un gioco senza obiettivi, scrive queste parole sul riquadro o lo lascia vuoto;
- **Giochi completati**: un alone platino intorno ai giochi al 100%.

### Filtrare la libreria {#filter-the-library}

Il pulsante delle raccolte, accanto al filtro dei giochi installati, apre un menu che restringe la libreria: una raccolta, un livello di avanzamento o una piattaforma.

Quando alcuni giochi hanno un punto di stato arancione o rosso, il menu offre anche **Da verificare**. Mostra solo quei giochi, così puoi aprire lo [Stato dei giochi](game-health.md) di ciascuno e ripararlo. La voce sparisce quando tutti i giochi sono sistemati.

**Silenziati** mostra i giochi di cui hai disattivato le notifiche (clic destro > **Impostazioni di gioco > Mostra le notifiche**). Il loro riquadro porta una campanella barrata.

<div align="center">
<picture><source srcset="../assets/shot/library-filter-menu-800.webp 800w, ../assets/shot/library-filter-menu.webp 1080w" sizes="(max-width: 700px) 100vw, 420px"><img src="../screenshot/library-filter-menu.png" width="420" height="519" alt="Il menu del filtro della libreria: Tutti i giochi, una raccolta Preferiti, Nuova raccolta, poi i filtri di avanzamento (Non iniziato, In corso, Quasi finito, 100%, 100% gioco base) e i filtri di piattaforma" loading="lazy" decoding="async"></picture><br>
<sub>Il menu del filtro: raccolte, avanzamento e piattaforma</sub>
</div>

### La pagina di un gioco {#a-games-page}

Fai clic su un gioco per aprire la sua pagina. Il riepilogo mostra i suoi dettagli, il tuo tempo di gioco e i pulsanti per **Gioca**, i suoi obiettivi, **Game Health** e le sue impostazioni.

<div align="center">
<picture><source srcset="../assets/shot/game-page-800.webp 800w, ../assets/shot/game-page-1280.webp 1280w, ../assets/shot/game-page-1920.webp 1920w, ../assets/shot/game-page.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/game-page.png" width="800" height="493" alt="La pagina di un gioco: i pulsanti Gioca, Obiettivi 31 / 49, Trailer, Copertina e Game Health, la descrizione del gioco, trailer e screenshot, e la scheda del tempo di gioco" loading="lazy" decoding="async"></picture><br>
<sub>Il riepilogo di un gioco: dettagli, contenuti multimediali e il tuo tempo di gioco</sub>
</div>

L'elenco degli obiettivi si può cercare e filtrare: **Tutti**, **Sbloccati**, **Bloccati** o **In corso**.

<div align="center">
<picture><source srcset="../assets/shot/game-page-achievements-800.webp 800w, ../assets/shot/game-page-achievements-1280.webp 1280w, ../assets/shot/game-page-achievements-1920.webp 1920w, ../assets/shot/game-page-achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/game-page-achievements.png" width="800" height="493" alt="L'elenco degli obiettivi di un gioco filtrato su Bloccati, ogni obiettivo con la sua icona, la descrizione e la quota di giocatori che lo hanno" loading="lazy" decoding="async"></picture><br>
<sub>L'elenco degli obiettivi, qui con solo ciò che resta bloccato</sub>
</div>

### Rinominare, modificare, reimpostare {#rename-edit-reset}

- Fai clic destro su un gioco per rinominarlo, modificarne il tempo di gioco o aggiungerlo a una raccolta. Un nome scelto da te resta anche dopo le scansioni.
- Per agire su più giochi, selezionali con Ctrl+clic o Maiusc+clic (`Esc` svuota la selezione), poi fai clic destro su uno e scegli **Reimposta i successi di N giochi…**. Prima viene fatto un backup di ogni gioco. I giochi i cui obiettivi stanno sul tuo account del negozio (Steam, Epic, GOG...) vengono saltati, e nulla viene reimpostato mentre un gioco è in esecuzione.

### Raccolte {#collections}

Le raccolte sono i tuoi gruppi di giochi.

1. Fai clic destro su un gioco e scegli **Raccolte**.
2. Spunta una raccolta, oppure creane una nuova.
3. Apri il pulsante delle raccolte, accanto al filtro dei giochi installati, per mostrare una raccolta alla volta. I numeri del profilo seguono.

<div align="center">
<img src="../assets/shot/collections-flow.webp" width="800" height="493" alt="Creazione di una raccolta Preferiti, aggiunta di un gioco dal suo menu del clic destro, poi scelta della raccolta nel menu del filtro, così la libreria e i totali del profilo si riducono ai suoi giochi" loading="lazy"><br>
<sub>Crea una raccolta, aggiungi giochi dal loro menu del clic destro, poi filtra la libreria</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/collections-panel-800.webp 800w, ../assets/shot/collections-panel-1280.webp 1280w, ../assets/shot/collections-panel-1920.webp 1920w, ../assets/shot/collections-panel.webp 2568w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/collections-panel.png" width="800" height="279" alt="La libreria filtrata su una raccolta Preferiti, con i numeri del profilo che contano solo i suoi giochi" loading="lazy" decoding="async"></picture><br>
<sub>Una raccolta aperta: il pulsante prende la sua icona e il suo colore, e i totali contano solo i suoi giochi</sub>
</div>

**Modifica raccolta…**, nel menu del pulsante, cambia nome, colore, icona o immagine, oppure elimina la raccolta. I suoi giochi restano nella libreria.

<div align="center">
<picture><source srcset="../assets/shot/collection-editor.webp 860w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/collection-editor.png" width="360" height="403" alt="L'editor delle raccolte, con nome, colore, icona e immagine" loading="lazy" decoding="async"></picture><br>
<sub>L'editor delle raccolte</sub>
</div>

### Statistiche della libreria {#library-stats}

Il pulsante rotondo accanto alla percentuale di completamento, nell'intestazione del profilo, apre le **Statistiche della libreria**. La freccia accanto riduce l'intestazione del profilo a una riga.

<div align="center">
<picture><source srcset="../assets/shot/stats-overview-800.webp 800w, ../assets/shot/stats-overview-1280.webp 1280w, ../assets/shot/stats-overview.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-overview.png" width="800" height="512" alt="Il pannello Statistiche della libreria: completamento totale, obiettivi sbloccati e bloccati, media per gioco e tempo di gioco" loading="lazy" decoding="async"></picture><br>
<sub>Il riepilogo: completamento, contatori, media per gioco e tempo di gioco</sub>
</div>

- **Trofei** conta un platino per ogni gioco finito e classifica gli altri obiettivi per rarità (vedi la [modalità trofei](notifications.md#trophy-mode)).
- **Giochi platino** elenca cosa hai finito e quando.
- **Obiettivi più rari** elenca i più difficili che possiedi.
- **Trofei PlayStation ottenuti** conta i trofei di platino, oro, argento e bronzo dei tuoi giochi PlayStation e dei giochi collegati a un elenco PlayStation.
- L'elenco **Piattaforma** in alto, visibile quando la libreria ne ha più di una, limita tutti i numeri a una piattaforma.

<div align="center">
<picture><source srcset="../assets/shot/stats-trophies-800.webp 800w, ../assets/shot/stats-trophies-1280.webp 1280w, ../assets/shot/stats-trophies.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-trophies.png" width="800" height="512" alt="Il numero di trofei per grado, i giochi platino e gli obiettivi più rari" loading="lazy" decoding="async"></picture><br>
<sub>Trofei, giochi platino e i tuoi sblocchi più rari</sub>
</div>

In fondo, **Per piattaforma** dà una riga per ogni piattaforma.

<div align="center">
<picture><source srcset="../assets/shot/stats-platforms-800.webp 800w, ../assets/shot/stats-platforms-1280.webp 1280w, ../assets/shot/stats-platforms.webp 1964w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-platforms.png" width="800" height="512" alt="La tabella Per piattaforma: giochi, giochi completati, obiettivi sbloccati e completamento totale per ogni piattaforma" loading="lazy" decoding="async"></picture><br>
<sub>Giochi, giochi completati e completamento per ogni piattaforma</sub>
</div>

## Temi {#themes}

**Impostazioni > Aspetto** colora tutta l'app e l'overlay di gioco.

1. Scegli uno dei tredici temi.
2. Cambia qualsiasi colore nell'editor sottostante. Ogni parte della finestra può avere un colore, una sfumatura o, per le superfici grandi, un'immagine. Le modifiche si vedono subito.
3. Premi **Salva tema**. Tieni il nome per sostituire quel tema, oppure scrivine uno nuovo. **Reimposta tutto** annulla le modifiche.

Per condividere i temi:

- **Esporta tema…** salva un tema in un unico file `.awtheme`. Salva prima un tema integrato con un nome tuo.
- **Importa tema…** mostra un'anteprima prima di installarne uno. **Elimina tema** lo rimuove.
- Un file di tema contiene solo colori e immagini, quindi non può eseguire nulla.

I temi degli altri sono nella [galleria dei temi](../gallery/themes/) (**Galleria dei temi** la apre), e **Pubblica nella galleria…** invia il tuo; le regole sono in [Gallerie della community](community-galleries.md).

## Trovare giochi e salvataggi {#find-games-and-saves}

AW Next trova da solo la maggior parte dei giochi. Se ne manca uno, apri **Impostazioni > Cartelle**:

- **Ricerca smart** cerca su ogni disco le librerie di giochi («Games», «Jeux», «Repacks», «Emulators» e le stesse parole in altre lingue), le cartelle annotate dai tuoi launcher (`D:\Epic Games`, `D:\XboxGames`...) e la tua cartella Download, dove tiene solo le cartelle che contengono davvero un gioco. Mostra cosa ha trovato e non aggiunge nulla senza il tuo consenso.
- **Aggiungi una cartella libreria** serve per una cartella con giochi installati, **Aggiungi una cartella** per una con i salvataggi.
- **Genera configurazioni** avvia una scansione più completa.

Se una cartella viene rifiutata, scegli quella che contiene direttamente le cartelle dei salvataggi, le cartelle degli AppID, `steam_settings` o le impostazioni dell'emulatore. [Risoluzione dei problemi](troubleshooting.md#a-game-is-missing) elenca i primi controlli.

Se un gioco è stato associato al gioco Steam sbagliato, fai clic destro e scegli **Imposta AppID manualmente…** (vedi [Impostare a mano l'AppID di un gioco](advanced.md#set-a-games-appid-by-hand)).

Non serve una chiave Steam Web API: gli elenchi degli obiettivi arrivano da fonti pubbliche e restano sul tuo PC, così poi la libreria funziona anche offline ([come](sources.md#steam-metadata-without-an-api-key)).

## Notifiche e Game Health {#notifications-and-game-health}

**Impostazioni > Notifiche** sceglie come compaiono gli obiettivi:

- **Automatico** (predefinito): nel gioco quando possibile, altrimenti come notifica di Windows;
- **Overlay di gioco**;
- **Notifica di Windows**;
- **Entrambi**.

Se il Non disturbare di Windows le nasconde mentre giochi, attiva **Notifiche prioritarie**. Vedi [Notifiche](notifications.md).

Quando un gioco dà problemi, il pulsante **strumenti** del suo riquadro apre **Game Health**: dice se AW Next vede il gioco e i suoi obiettivi e propone le riparazioni adatte (vedi [Game Health](game-health.md)).

Per rigiocare un gioco da zero, usa [Reimposta gli obiettivi](advanced.md#reset-a-games-achievements), che prima fa un backup di tutto.

## Area di notifica e avvio {#tray-and-startup}

Chiudendo la finestra, AW Next resta nell'area di notifica e continua a seguire obiettivi e tempo di gioco.

- **Impostazioni > Generale** decide se si avvia con Windows.
- Per uscire, usa il menu dell'icona.

## Aggiornamenti e dati esistenti {#updates-and-existing-data}

AW Next cerca le nuove versioni su GitHub, mai durante una partita.

1. Una nuova versione si annuncia con una notifica e un pulsante nella barra del titolo.
2. Fai clic su uno dei due per vedere le novità.
3. Scegli **Aggiorna ora**, **Più tardi** o **Salta questa versione**. Nulla viene scaricato prima della tua scelta.

Se un gioco è in esecuzione, l'installazione aspetta che si chiuda. **Impostazioni > Controlla aggiornamenti** controlla subito. Su Linux, vedi [Aggiornamenti su Linux](linux.md#updates).

### Build nightly {#nightly-builds}

Le nightly (`X.Y.Z-nightly.N`) portano correzioni e novità prima della prossima release, ma sono meno testate. Sono nella [pagina delle release di GitHub](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), segnate come **Pre-release**, e nel canale #nightly del [server Discord](https://discord.gg/DjTMrDsXTh).

**Impostazioni > Generale > Canale di aggiornamento** passa da **Stabile** a **Nightly**. Tornare a **Stabile** propone subito l'ultima release, e i tuoi dati restano come sono.

### Se arrivi da una versione precedente {#coming-from-an-older-version}

Aggiornare conserva tutto ciò che è in `%APPDATA%\Achievement Watcher Next`. Al primo avvio, AW Next importa anche un'installazione precedente, senza modificarla:

| Arrivi da | Importato da |
|---|---|
| Achievement Watcher 3.x | `%APPDATA%\Achievement Watcher 3.0` |
| Achievement Watcher 1.6.8 | `%APPDATA%\Achievement Watcher` |

Impostazioni, preset, temi, copertine, tempo di gioco e backup vengono ripresi, e gli screenshot passano in `Pictures\Achievement Watcher Next`, a meno che tu non abbia scelto un'altra cartella.

### Disinstallazione e cache {#uninstall-and-caches}

- Durante la disinstallazione, un'opzione (disattivata per impostazione predefinita) elimina anche impostazioni e dati (`--delete-app-data` per una disinstallazione silenziosa).
- Se un aggiornamento fallisce sempre sullo stesso file, **Impostazioni > Avanzate > Svuota cache** elimina solo file che si possono riscaricare (file di aggiornamento, elenchi di obiettivi e icone di Steam e Ubisoft, strumenti di riparazione degli emulatori). Impostazioni, salvataggi e backup restano.

---

*Per andare oltre: [Notifiche](notifications.md) · [Game Health](game-health.md) · [Configurazione Goldberg / GBE](emulator-setup.md) · [Risoluzione dei problemi](troubleshooting.md)*

<div align="center">

[← Documentazione](README.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
