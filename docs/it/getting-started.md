---
title: "Per iniziare"
description: "Installa Achievement Watcher Next, segui la guida del primo avvio, scegli Semplice o Avanzata, trova i tuoi giochi e mantieni l'app aggiornata."
---

# Per iniziare

AW Next funziona su Windows 10 e 11 e su Linux (x64). Su Linux, installa l'AppImage come spiega [Linux e Steam Deck](linux.md), poi torna qui: tutto quello che segue vale anche lì, con `~/.config/Achievement Watcher Next` al posto di `%APPDATA%\Achievement Watcher Next`.

## Installazione {#install}

| Passo | Windows 10 e 11 | Linux (x64, beta) |
|---|---|---|
| **Scarica** | Dall'[ultima release](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest): `Achievement.Watcher.Setup.<version>.exe`, oppure `Achievement.Watcher.Portable.<version>.zip` per tenere i dati accanto all'app | Dalla stessa release: `Achievement.Watcher.<version>.AppImage` |
| **Avvia** | Esegui il programma di installazione, poi apri AW Next dal menu Start | `chmod +x`, poi avvialo. Serve FUSE 2: `libfuse2t64` su Ubuntu 24.04 |
| **Dati** | `%APPDATA%\Achievement Watcher Next` (la versione portable usa una cartella `data` accanto all'app) | `~/.config/Achievement Watcher Next` |

> [!WARNING]
> Il programma di installazione è firmato con il certificato del progetto (`CN=Shirow`), non con uno commerciale, quindi Windows SmartScreen può chiederti di confermare. Vedi [Avviso dell'antivirus o di SmartScreen](troubleshooting.md#antivirus-or-smartscreen-warning).

## Primo avvio {#first-launch}

<div align="center">
<picture><source srcset="../assets/shot/onboarding-dialog-800.webp 800w, ../assets/shot/onboarding-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-dialog.png" width="720" height="475" alt="Guida al primo avvio: scelta della lingua e dell'interfaccia Semplice o Avanzata"></picture><br>
<sub>Sei passi: base, profilo, giochi, sorgenti, aspetto e avvisi, e un riepilogo finale</sub>
</div>

La guida al primo avvio fa poche domande:

- **Base**: la lingua (dell'interfaccia e dei dati dei giochi) e l'interfaccia, Semplice o Avanzata (vedi sotto).
- **Profilo**: il nome mostrato nell'intestazione, un avatar facoltativo e il tuo account Steam principale.
- **Giochi**: quello che AW Next ha trovato su questo PC. Aggiungi una cartella solo se manca qualcosa.
- **Sorgenti**: accessi facoltativi. Puoi saltarli e collegarti più tardi in **Impostazioni → Account**. Tutto ciò che è installato viene già letto, quindi **Regola le sorgenti** resta chiuso.
- **Aspetto e avvisi**: il tema e come compaiono gli obiettivi, con un pulsante **Prova notifica**.
- **Pronto**: un riepilogo con un pulsante **Modifica** per ogni scelta.

<div align="center">
<picture><source srcset="../assets/shot/onboarding-ready-dialog-800.webp 800w, ../assets/shot/onboarding-ready-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-ready-dialog.png" width="720" height="475" alt="L'ultimo passo della guida al primo avvio, con il riepilogo e le schede Buono a sapersi" loading="lazy" decoding="async"></picture><br>
<sub>L'ultimo passo: ogni scelta con il suo pulsante Modifica, poi alcune funzioni utili da conoscere</sub>
</div>

**Salta la configurazione** tiene le tue risposte e avvia la prima scansione. **Impostazioni → Generale** riapre la guida.

## Semplice e Avanzato {#simple-and-advanced}

Cambia quando vuoi con il controllo **Interfaccia** in cima alle **Impostazioni**.

<div align="center">
<picture><source srcset="../assets/shot/settings-panel-800.webp 800w, ../assets/shot/settings-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/settings-panel.png" width="720" height="529" alt="Impostazioni di AW Next" loading="lazy" decoding="async"></picture><br>
<sub>Il controllo Interfaccia è accanto al titolo; il campo di ricerca cerca in tutte le schede</sub>
</div>

- **Semplice** mostra le schede di tutti i giorni: Generale, Aspetto, Controller, Notifiche, Preset notifiche, Catture, Sorgente, Account, Console e porting, Cartelle, Aiuto e Novità.
- **Avanzato** aggiunge le schede **Steam / GBE Fork**, **Ubisoft / Uplay R1/R2** e **Avanzate**, più altre opzioni nelle altre schede.

Semplice nasconde solo dei controlli. Monitoraggio, scansioni e notifiche funzionano allo stesso modo, e i tuoi valori restano lì quando torni indietro. Game Health dà un giudizio breve in Semplice e i file e i numeri esatti in Avanzato. Un'installazione esistente passa ad Avanzato.

Il campo di ricerca in cima alle **Impostazioni** cerca in tutte le schede insieme (`Ctrl+F` per arrivarci, `Esc` per svuotarlo). **Impostazioni → Aiuto** risponde alle domande comuni con la tua scorciatoia, il tuo controller e le tue notifiche, e **Novità**, lì accanto, mostra le note di ogni versione.

## La libreria {#the-library}

**Impostazioni → Sorgente** elenca da dove arrivano gli obiettivi; lo scudo indica le piattaforme ufficiali. Vedi [Sorgenti compatibili](sources.md).

Il selettore tra la ricerca e il pulsante `+` offre sei viste: schede grandi, copertine verticali, una versione compatta di ciascuna, un elenco e una tabella dettagliata con tempo di gioco e ultima sessione.

<div align="center">
<picture><source srcset="../assets/shot/library-views-800.webp 800w, ../assets/shot/library-views.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/library-views.png" width="800" height="492" alt="La vista Dettagli della libreria con ultimo obiettivo, ultima sessione e tempo di gioco" loading="lazy" decoding="async"></picture><br>
<sub>La vista Dettagli: ultimo obiettivo, ultima sessione e tempo di gioco di ogni gioco</sub>
</div>

**Impostazioni → Aspetto → Riquadri della libreria** imposta la dimensione e la spaziatura dei riquadri e cosa mostra ciascuno (nome, barra di avanzamento, icona della piattaforma, pallino di stato, pulsanti). Per un gioco senza obiettivi, l'impostazione **Etichetta «Nessun obiettivo»** scrive queste parole sul riquadro o lo lascia vuoto. **Giochi completati** mette un alone platino intorno ai giochi al 100%.

Fai clic destro su un gioco per rinominarlo, modificarne il tempo di gioco o aggiungerlo a una raccolta. Un nome scelto da te resta anche dopo le scansioni.

Per agire su più giochi, selezionali con Ctrl+clic o Maiusc+clic (Esc svuota la selezione), poi fai clic destro su uno e scegli **Reimposta i successi di N giochi…**. Prima viene fatto un backup di ogni gioco. I giochi i cui obiettivi stanno sul tuo account del negozio (Steam, Epic, GOG...) vengono saltati, e nulla viene reimpostato mentre un gioco è in esecuzione.

### Raccolte {#collections}

Le raccolte sono i tuoi gruppi di giochi. Fai clic destro su un gioco, scegli **Raccolte** e spunta una raccolta o creane una nuova. Il pulsante delle raccolte, accanto al filtro dei giochi installati, mostra una raccolta alla volta, e i numeri del profilo seguono.

<div align="center">
<img src="../assets/shot/collections-flow.webp" width="800" height="493" alt="Creazione di una raccolta Preferiti, aggiunta di un gioco dal suo menu del clic destro, poi scelta della raccolta nel menu del filtro, così la libreria e i totali del profilo si riducono ai suoi giochi" loading="lazy"><br>
<sub>Crea una raccolta, aggiungi giochi dal loro menu del clic destro, poi filtra la libreria</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/collections-panel-800.webp 800w, ../assets/shot/collections-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/collections-panel.png" width="800" height="289" alt="La libreria filtrata su una raccolta Preferiti, con i numeri del profilo che contano solo i suoi giochi" loading="lazy" decoding="async"></picture><br>
<sub>Una raccolta aperta: il pulsante prende la sua icona e il suo colore, e i totali contano solo i suoi giochi</sub>
</div>

**Modifica raccolta…**, nel menu del pulsante, cambia nome, colore, icona o immagine, oppure elimina la raccolta. I suoi giochi restano nella libreria.

<div align="center">
<picture><source srcset="../assets/shot/collection-editor.webp 550w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/collection-editor.png" width="360" height="337" alt="L'editor delle raccolte, con nome, colore, icona e immagine" loading="lazy" decoding="async"></picture><br>
<sub>L'editor delle raccolte</sub>
</div>

### Statistiche della libreria {#library-stats}

Il pulsante rotondo accanto alla percentuale di completamento, nell'intestazione del profilo, apre le **Statistiche della libreria**: completamento, obiettivi sbloccati e bloccati, media per gioco, tempo di gioco, trofei e una riga per piattaforma. La freccia accanto riduce l'intestazione del profilo a una riga.

<div align="center">
<picture><source srcset="../assets/shot/stats-overview-800.webp 800w, ../assets/shot/stats-overview.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-overview.png" width="800" height="514" alt="Il pannello Statistiche della libreria: completamento totale, obiettivi sbloccati e bloccati, media per gioco e tempo di gioco" loading="lazy" decoding="async"></picture><br>
<sub>Il riepilogo: completamento, contatori, media per gioco e tempo di gioco</sub>
</div>

**Trofei** conta un platino per ogni gioco finito e classifica gli altri obiettivi per rarità (vedi la [modalità trofei](notifications.md#trophy-mode)). **Giochi platino** elenca cosa hai finito e quando, e **Obiettivi più rari** i più difficili che possiedi.

<div align="center">
<picture><source srcset="../assets/shot/stats-trophies-800.webp 800w, ../assets/shot/stats-trophies.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-trophies.png" width="800" height="514" alt="I trofei, i giochi platino, gli obiettivi più rari e la tabella per piattaforma" loading="lazy" decoding="async"></picture><br>
<sub>Trofei, giochi platino, obiettivi più rari e totali per piattaforma</sub>
</div>

## Temi {#themes}

**Impostazioni → Aspetto** colora tutta l'app e l'overlay di gioco. Scegli uno dei tredici temi e cambia qualsiasi colore nell'editor sottostante: ogni parte della finestra può avere un colore, una sfumatura o, per le superfici grandi, un'immagine.

Le modifiche si vedono subito ma vengono salvate solo con **Salva tema**: tieni il nome per sostituire quel tema, oppure scrivine uno nuovo. **Reimposta tutto** annulla le modifiche.

**Esporta tema…** salva un tema in un unico file `.awtheme` da condividere (salva prima un tema integrato con un nome tuo). **Importa tema…** mostra un'anteprima prima di installarlo, e **Elimina tema** lo rimuove. Un file di tema contiene solo colori e immagini, quindi non può eseguire nulla. I temi degli altri sono nella [galleria dei temi](../gallery/themes/), e come condividere il tuo è spiegato in [Gallerie della community](community-galleries.md).

## Trovare giochi e salvataggi {#find-games-and-saves}

AW Next trova da solo la maggior parte dei giochi. Se ne manca uno, apri **Impostazioni → Cartelle**:

- **Ricerca smart** cerca su ogni disco le librerie di giochi («Games», «Jeux», «Repacks», «Emulators» e le stesse parole in altre lingue), le cartelle annotate dai tuoi launcher (`D:\Epic Games`, `D:\XboxGames`...) e la tua cartella Download, dove tiene solo le cartelle che contengono davvero un gioco. Mostra cosa ha trovato e non aggiunge nulla senza il tuo consenso.
- **Aggiungi una cartella** controlla una cartella a tua scelta.
- **Genera configurazioni** avvia una scansione più completa.

Se una cartella viene rifiutata, scegli quella che contiene direttamente le cartelle dei salvataggi, le cartelle degli AppID, `steam_settings` o le impostazioni dell'emulatore. [Risoluzione dei problemi](troubleshooting.md#a-game-is-missing) elenca i primi controlli. Se un gioco è stato associato al gioco Steam sbagliato, fai clic destro e scegli **Imposta AppID manualmente…** (vedi [Impostare a mano l'AppID di un gioco](advanced.md#set-a-games-appid-by-hand)).

Non serve una chiave Steam Web API: gli elenchi degli obiettivi arrivano da fonti pubbliche e restano sul tuo PC, così poi la libreria funziona anche offline ([come](sources.md#steam-metadata-without-an-api-key)).

## Notifiche e Game Health {#notifications-and-game-health}

**Impostazioni → Notifiche** sceglie come compaiono gli obiettivi: **Automatico** (predefinito: nel gioco quando possibile, altrimenti come notifica di Windows), **Overlay di gioco**, **Notifica di Windows** o **Entrambi**. Se il Non disturbare di Windows le nasconde mentre giochi, attiva **Notifiche prioritarie**. Vedi [Notifiche](notifications.md).

Quando un gioco dà problemi, il pulsante **strumenti** del suo riquadro apre **Game Health**: dice se AW Next vede il gioco e i suoi obiettivi e propone le riparazioni adatte (vedi [Game Health](game-health.md)). Per rigiocare un gioco da zero, usa [Reimposta gli obiettivi](advanced.md#reset-a-games-achievements), che prima fa un backup di tutto.

## Area di notifica e avvio {#tray-and-startup}

Chiudendo la finestra, AW Next resta nell'area di notifica e continua a seguire obiettivi e tempo di gioco. **Impostazioni → Generale** decide se si avvia con Windows. Per uscire, usa il menu dell'icona.

## Aggiornamenti e dati esistenti {#updates-and-existing-data}

AW Next cerca le nuove versioni su GitHub, mai durante una partita. Una nuova versione si annuncia con una notifica e un pulsante nella barra del titolo. Fai clic su uno dei due per vedere le novità, poi scegli **Aggiorna ora**, **Più tardi** o **Salta questa versione**; nulla viene scaricato prima della tua scelta. Se un gioco è in esecuzione, l'installazione aspetta che si chiuda. **Impostazioni → Controlla aggiornamenti** controlla subito. Su Linux, vedi [Aggiornamenti su Linux](linux.md#updates).

### Build nightly {#nightly-builds}

Le nightly (`X.Y.Z-nightly.N`) portano correzioni e novità prima della prossima release, ma sono meno testate. Sono nella [pagina delle release di GitHub](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), segnate come **Pre-release**, e nel canale #nightly del [server Discord](https://discord.gg/DjTMrDsXTh).

**Impostazioni → Generale → Canale di aggiornamento** passa da **Stabile** a **Nightly**. Tornare a **Stabile** propone subito l'ultima release, e i tuoi dati restano come sono.

Aggiornare conserva tutto ciò che è in `%APPDATA%\Achievement Watcher Next`. Al primo avvio, AW Next importa anche un'installazione precedente, senza modificarla:

| Arrivi da | Importato da |
|---|---|
| Achievement Watcher 3.x | `%APPDATA%\Achievement Watcher 3.0` |
| Achievement Watcher 1.6.8 | `%APPDATA%\Achievement Watcher` |

Impostazioni, preset, temi, copertine, tempo di gioco e backup vengono ripresi, e gli screenshot passano in `Pictures\Achievement Watcher Next`, a meno che tu non abbia scelto un'altra cartella.

Durante la disinstallazione, un'opzione (disattivata per impostazione predefinita) elimina anche impostazioni e dati (`--delete-app-data` per una disinstallazione silenziosa). Se un aggiornamento fallisce sempre sullo stesso file, **Impostazioni → Avanzate → Svuota cache** elimina solo file che si possono riscaricare (file di aggiornamento, elenchi di obiettivi e icone di Steam e Ubisoft, strumenti di riparazione degli emulatori); impostazioni, salvataggi e backup restano.

---

**Avanti:** [Sorgenti compatibili](sources.md): cosa sa leggere AW Next e cosa serve a ogni sorgente.

*Per andare oltre: [Notifiche](notifications.md) · [Game Health](game-health.md) · [Configurazione Goldberg / GBE](emulator-setup.md) · [Risoluzione dei problemi](troubleshooting.md)*

<div align="center">

[← Documentazione](README.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
