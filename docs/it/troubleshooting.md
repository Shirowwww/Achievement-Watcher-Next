---
title: "Risoluzione dei problemi"
description: "Rimedi per giochi mancanti, avanzamento errato, notifiche che non compaiono, tempo di gioco e avvisi dell'antivirus o di SmartScreen."
---

# Risoluzione dei problemi

Ogni problema qui sotto ha la sua sezione, con i controlli nell'ordine in cui conviene provarli.

## Da dove iniziare {#start-here}

- Un solo gioco ha un problema? Apri prima il suo pannello **[Game Health](game-health.md)**. Dice se AW Next vede il gioco, legge i suoi obiettivi e può annunciarli, e propone le riparazioni adatte. La maggior parte dei problemi di un singolo gioco finisce lì.
- Ha un problema tutta l'app? Continua a leggere. **Impostazioni > Aiuto** mostra i primi controlli anche sotto *Qualcosa non funziona*.
- Una domanda? Chiedi sul [server Discord](https://discord.gg/DjTMrDsXTh).

Su Linux, i problemi tipici (l'AppImage non parte, la richiesta del portachiavi, la scorciatoia dell'overlay su Wayland) sono spiegati in [Linux e Steam Deck](linux.md#install), e i log sono in `~/.config/Achievement Watcher Next/logs`.

## Aprire i log e i dati locali {#open-logs-and-local-data}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="Impostazioni - Avanzate, diagnostica"></picture><br>
<sub>Versioni dell'app e accesso rapido a log, dati e aggiornamenti</sub>
</div>

**Impostazioni > Avanzate > Diagnostica** apre la cartella dei log o dei dati. La scheda **Avanzate** compare solo in modalità Avanzata: cambia il controllo **Interfaccia** in cima alle **Impostazioni** (vedi [Semplice e Avanzato](getting-started.md#simple-and-advanced)).

I log sono in:

```text
%APPDATA%\Achievement Watcher Next\logs
```

Per una segnalazione di bug, usa **Esporta i registri (.zip)** nella stessa scheda. Funziona con l'app aperta, aggiunge le versioni dell'app e del sistema, e sostituisce il tuo nome utente di Windows, le chiavi e le password con dei segnaposto. Rileggi comunque i file prima di pubblicarli: una cartella con il tuo nome resta così com'è.

Ogni file di log passa a `<name>.log.1` oltre i 2 MB, quindi la sessione precedente c'è ancora dopo un crash. Ogni avvio inizia con un blocco `[diag]` con ciò che serve a una segnalazione (versioni, percorsi, lingua, tema e ogni schermo):

```text
===== session 2026-08-11T00:53:31.890Z pid=19276 =====
[diag] app: Achievement Watcher 3.10.0 (packaged)
[diag] runtime: electron 43.4.0 · chrome 150.0.7871.224 · node 24.18.1 · v8 15.0
[diag] display: 3056414223 1080x1920 @1x work=1080x1872 rotation=270
[diag] display: 3933707034 (primary) 2048x1152 @1.25x work=2048x1104 rotation=0
```

Se la finestra si apre con la dimensione o nella posizione sbagliata, le righe `[MainWindow]` che seguono registrano dove si trovava la finestra a ogni apertura, spostamento, ridimensionamento o chiusura.

## Manca un gioco {#a-game-is-missing}

1. In **Impostazioni > Sorgente** (o **Console e porting**), controlla che la sorgente del gioco sia attiva.
2. In **Impostazioni > Cartelle**, avvia la **Ricerca smart**, poi **Genera configurazioni** per una scansione completa.
3. Se il gioco è in un posto insolito, aggiungi a mano la sua libreria o la sua cartella dei salvataggi.
4. Disattiva **Mostra solo i giochi installati**: forse il gioco è noto ma non è più installato.
5. Per un gioco emulato, avvialo una volta perché crei la sua cartella dei salvataggi.

Un gioco il cui nome non è stato trovato online compare comunque, con il suo nome locale o il suo AppID Steam, e si completa a una scansione successiva.

## Gli obiettivi restano bloccati o allo 0% {#achievements-stay-locked-or-show-0}

Nessun file di sblocco significa 0%, anche con un elenco di obiettivi completo. Apri il pannello **[Game Health](game-health.md)** del gioco: indica il pezzo mancante e propone la riparazione. Se hai giocato su un altro PC, collega il tuo account Steam (vedi [Account collegati](sources.md#connected-accounts)).

### È stato associato il gioco sbagliato {#the-wrong-game-was-matched}

Fai clic destro e scegli **Imposta AppID manualmente…**; **Cancella l'AppID manuale** lo annulla. Vedi [Impostare a mano l'AppID di un gioco](advanced.md#set-a-games-appid-by-hand).

### Funziona dal pulsante Gioca ma non da un collegamento Steam {#it-works-from-the-play-button-but-not-from-a-steam-shortcut}

Un gioco aggiunto a Steam come gioco non Steam ha bisogno di un `steam_appid.txt` nella cartella di avvio del collegamento (Avvia in), altrimenti i suoi obiettivi vengono salvati sotto un altro numero. Game Health se ne accorge e scrive lì il file.

### Un crack della scena non registra nulla {#a-scene-crack-records-nothing}

Alcuni crack non registrano mai gli obiettivi. Dopo un'ora di gioco senza nulla di registrato, Game Health lo dice e può installare al suo posto l'emulatore supportato, e annullarlo in seguito.

Con RUNE, la causa abituale è un `achievements.ini` che non nomina tutti gli obiettivi: RUNE registra solo quelli che il suo elenco nomina, e alcuni giochi leggono quell'elenco prima di sbloccare qualsiasi cosa. Con **Correggi automaticamente i nuovi giochi rilevati** attivo, la scansione aggiunge quelli mancanti quando nessun gioco è in esecuzione; altrimenti Game Health propone **Compila l'elenco degli obiettivi**, che mantiene il crack.

### Halo: Campaign Evolved e The Crew Motorfest non registrano nulla offline {#halo-campaign-evolved-and-the-crew-motorfest-record-nothing-offline}

I loro obiettivi vengono assegnati dai server dell'editore, quindi nessun crack o emulatore può registrarli.

### Un gioco Nemirtingas Epic non registra nulla {#a-nemirtingas-epic-game-records-nothing}

Il pannello Game Health del gioco ha una riga **Emulatore Epic**.

1. Il `SavePath` dell'emulatore deve essere `"appdata"`.
2. Alcuni giochi hanno bisogno anche degli argomenti di avvio Epic: la riga propone allora **Aggiungi gli argomenti di avvio Epic**.
3. Se il gioco si chiude all'avvio, disattiva l'overlay dell'emulatore (`"Plugins": { "Overlay": { "Enabled": false } }`).

### Un gioco Ubisoft riceve la riparazione Steam {#a-ubisoft-game-gets-the-steam-repair}

Avvia una nuova scansione delle cartelle e controlla l'icona della sorgente. Se è ancora sbagliata, segnalalo con `parser.log` e il nome della cartella del gioco.

Altri passaggi: [Configurazione Goldberg e GBE Fork](emulator-setup.md#common-problems) e [Configurazione Goldberg Uplay R2](uplay-r2.md#achievements-remain-at-0).

### La correzione Ubisoft rifiuta un gioco RELOADED {#the-ubisoft-fix-refuses-a-reloaded-game}

Il suo loader Uplay passa ogni chiamata all'emulatore Ubisoft del crack, quindi sostituirlo impedirebbe al gioco di avviarsi e la correzione non lo tocca. Attiva invece il proxy degli obiettivi e configuralo da Game Health: vedi [il proxy degli obiettivi](uplay-r2.md#the-achievement-proxy).

## Mancano nomi, descrizioni o immagini {#names-descriptions-or-artwork-are-missing}

- Aggiorna con la connessione attiva perché AW Next riprovi.
- Controlla che il gioco abbia l'AppID Steam giusto: uno sbagliato porta i dati di un altro gioco.
- Usa le opzioni della copertina del gioco per riprovare o scegliere un'immagine tua.

Una scheda con un numero come titolo è un AppID Steam il cui nome non è ancora stato trovato; una scansione successiva lo corregge. Le descrizioni nascoste restano nascoste quando nessuna fonte le ha.

Se un aggiornamento del gioco ha aggiunto obiettivi o se alcune descrizioni sono in un'altra lingua, fai clic destro sul gioco > **Aggiorna dati del gioco**. Per tutta la libreria usa **Impostazioni > Avanzate > Riverifica elenchi obiettivi**: altrimenti gli elenchi si ricontrollano solo ogni 3 giorni.

## Le notifiche non compaiono {#notifications-do-not-appear}

1. Leggi la riga Notifiche del pannello **Game Health** del gioco: dice come è stata inviata l'ultima notifica, e perché.
2. Prova i pulsanti di test in **Impostazioni > Notifiche**.
3. Controlla la modalità di avviso e il preset. In **Automatico**, un popup mancante nel gioco viene spesso sostituito apposta da una notifica di Windows: vedi [Notifiche](notifications.md#how-automatic-decides).
4. Controlla che Windows consenta le notifiche di AW Next.
5. Se succede solo mentre giochi, attiva **Notifiche prioritarie** in **Impostazioni > Notifiche** e accetta la richiesta di Windows.
6. Prova il gioco in finestra senza bordi invece che a schermo intero esclusivo.

Se la libreria si aggiorna ma non compare nessuna notifica, il problema è la notifica. Se anche la libreria non cambia, controlla prima la sorgente del gioco.

## La sorgente browser OBS resta vuota {#the-obs-browser-source-stays-empty}

1. Premi **Anteprima** in **Impostazioni > Catture > Sorgente browser OBS**, oppure apri `http://127.0.0.1:8082/obs/?test=1`. Se compare una scheda di esempio ogni dieci secondi, AW Next funziona e il problema sono le impostazioni della sorgente in OBS.
2. Niente del tutto: un altro programma, o un secondo AW Next, usa la porta 8082.
3. Una pagina vuota tra due obiettivi è normale.
4. Controlla che **Trasmissione locale (port 8082)** sia attiva in **Impostazioni > Notifiche > Integrazioni**.

Vedi [Mostrare gli obiettivi in diretta (OBS)](notifications.md#show-unlocks-on-stream-obs).

## Un gioco non parte dal pulsante Gioca {#a-game-will-not-start-from-the-play-button}

Alcuni giochi richiedono i diritti di amministratore, e Windows rifiuta di avviarli nel modo normale (`EACCES` nei log). AW Next mostra allora la richiesta di Windows (UAC) solo per il gioco; conferma e il gioco parte. Se anche questo fallisce, AW Next propone di riprovare come amministratore. Chiudere la richiesta annulla semplicemente l'avvio.

## Il tempo di gioco non viene registrato {#playtime-is-not-tracked}

AW Next segue l'eseguibile del gioco. Se al suo posto parte un launcher o un programma con un altro nome, fai clic destro sul gioco, apri le sue impostazioni, scegli l'eseguibile che resta aperto mentre giochi e riavvia il gioco.

Per correggere un totale sbagliato, usa **Obiettivi e tempo di gioco > Modifica il tempo di gioco…** (vedi [Modificare il tempo di gioco di un gioco](advanced.md#editing-a-games-playtime)).

## I trofei PlayStation non vengono importati {#playstation-trophies-do-not-import}

- *La sessione PlayStation è scaduta*: ricollega l'account in **Impostazioni > Account**.
- *PlayStation chiede di rallentare* o *In pausa da PlayStation*: Sony limita le richieste. Premi **Aggiorna ora** qualche minuto dopo; riprende da dove si era fermato.
- *Ancora nessun elenco di trofei su questo account*: l'account non ha trofei da importare.

## Un aggiornamento si blocca o viene rifiutato {#an-update-is-stuck-or-refused}

Se un download fallisce sempre sullo stesso file, usa **Impostazioni > Avanzate > Svuota cache**, poi controlla di nuovo gli aggiornamenti. Vengono eliminati solo file che si possono riscaricare.

### Aggiornamento rifiutato {#update-refused}

Ogni aggiornamento viene controllato con il certificato di firma del progetto prima dell'installazione. Un rifiuto significa quasi sempre che il file è danneggiato o modificato: svuota le cache come sopra, oppure scarica di nuovo dalla [pagina ufficiale delle release](https://github.com/Shirowwww/Achievement-Watcher-Next/releases).

## Avviso dell'antivirus o di SmartScreen {#antivirus-or-smartscreen-warning}

Le release sono firmate con il certificato del progetto (`CN=Shirow`), non con quello di un'autorità pubblica, quindi Windows SmartScreen può avvisare. Non devi mai installare il certificato, e AW Next installa un aggiornamento solo se porta esattamente questa firma. Scarica solo dalla [pagina ufficiale delle release](https://github.com/Shirowwww/Achievement-Watcher-Next/releases). Non disattivare mai la protezione del sistema; segnala al produttore del tuo antivirus come falso positivo un file in quarantena preso da una release ufficiale.

### Controllare una release da sé {#checking-a-release-yourself}

Ogni programma di installazione pubblicato si può cercare su VirusTotal tramite il suo SHA-256:

```powershell
Get-FileHash "Achievement.Watcher.Setup.3.13.3.exe" -Algorithm SHA256
```

Apri `https://www.virustotal.com/gui/file/<the hash it prints>`. Per la release attuale è
[il programma di installazione 3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195)
(`337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195`).

Qualche rilevamento su una build che contiene file di emulatore è il falso positivo descritto qui sotto. Conta che l'hash corrisponda al file pubblicato.

### I file dell'emulatore vengono segnalati {#the-emulator-files-are-flagged}

È un falso positivo. Per registrare obiettivi senza che il negozio sia aperto, un gioco ha bisogno di un file sostitutivo: l'emulatore di Steam (GBE Fork) o un loader Ubisoft. Gli antivirus sorvegliano proprio questo.

Questi file vengono scritti solo quando:

| Tu | Cosa viene scritto |
|---|---|
| Avvii una riparazione, dal menu di un gioco o dalle Impostazioni | l'emulatore o il loader, nella cartella di quel gioco |
| Apri **Impostazioni > Ubisoft / Uplay R1/R2** | i loader inclusi, nella cache di AW Next |
| Attivi **Correggi automaticamente i nuovi giochi rilevati** | lo stesso, durante una scansione, per ogni gioco che ne ha bisogno |
| Configuri il proxy degli obiettivi su un gioco Ubisoft | le DLL del proxy, scaricate una volta nella cache di AW Next e poi nella cartella di quel gioco |

Avviare AW Next non ne scrive nessuno. La riparazione automatica è disattivata per impostazione predefinita e avvisa prima di iniziare, con la possibilità di aggiungere un'esclusione in Windows Defender.

Se un file finisce in quarantena, AW Next lo segnala con un pulsante per consentire la cartella in Windows Defender e un altro per rimettere i file. **Impostazioni > Ubisoft / Uplay R1/R2 > Ripristina DLL integrate** rimette i loader in qualsiasi momento.

Consenti il file indicato dal tuo antivirus, oppure escludi `%APPDATA%\Achievement Watcher Next\cache`. Se la copia in una cartella di gioco continua a sparire, escludi anche quella cartella. Windows Defender può chiamare `Trojan:Win32/Suschil!rfn` il download di GBE Fork: è lo stesso falso positivo.

Entrambi sono progetti open source: l'emulatore di Steam viene dalle [release ufficiali di GSE Fork](https://github.com/Detanup01/gbe_fork), e i loader Ubisoft sono in `app/resources/uplayR1/` e `app/resources/uplayR2/` nel repository. AW Next li confronta con impronte note prima che una riparazione li usi. Il proxy degli obiettivi è compilato da `tools/uplay-proxy/` (Ubisoft_Ach_Hub di Mofi), allegato alle release di AW Next e verificato allo stesso modo.

### Un antivirus reagisce mentre AW Next è in esecuzione {#an-antivirus-reacts-while-aw-next-runs}

Alcuni antivirus (Kaspersky, Bitdefender) giudicano ciò che un programma fa. Se il tuo reagisce, annota il nome esatto del rilevamento e segnala il file come falso positivo. Per Kaspersky, usa [opentip.kaspersky.com](https://opentip.kaspersky.com): cerca il file, poi **Submit to reanalyze**.

## La finestra non si apre {#the-window-does-not-open}

- Fai clic sull'icona nell'area di notifica, nel caso l'app sia partita nascosta.
- Termina un processo di AW Next bloccato in Gestione attività, poi riavvialo.
- Se `ELECTRON_RUN_AS_NODE` è impostata nelle tue variabili d'ambiente (alcuni strumenti di sviluppo lo fanno), rimuovila: fa partire AW Next senza finestra.
- Se la finestra resta visibile abbastanza a lungo, prova **Impostazioni > Generale > Disattiva l'accelerazione hardware**.
- Guarda `renderer.log` e `Achievement Watcher.log` per trovare il primo errore.

## Ripartire con un profilo nuovo {#start-with-a-fresh-profile}

Solo dopo aver fatto un backup di ciò che vuoi tenere:

1. Chiudi AW Next dall'area di notifica.
2. Rinomina `%APPDATA%\Achievement Watcher Next` in `Achievement Watcher Next.backup`.
3. Avvia l'app e riprova.

Se il problema sparisce, ricopia solo ciò che ti serve. Rinominare lascia una via di ritorno; eliminare no.

## Segnalare il problema {#report-the-problem}

Cerca prima tra le [issue esistenti](https://github.com/Shirowwww/Achievement-Watcher-Next/issues). Se nessuna corrisponde, aprine una con la versione dell'app, la tua versione di Windows, la sorgente coinvolta, i passaggi e i log esportati.

---

**Vedi anche:** [FAQ](faq.md) per risposte brevi · [Strumenti avanzati](advanced.md) per manutenzione, cache e ripristini · [Game Health](game-health.md) per i problemi di un singolo gioco.

Per i dettagli tecnici: il [riferimento Goldberg/GBE](../goldberg-gbe.md) e l'[Architettura](../architecture.md).

<div align="center">

[← Documentazione](README.md) · [Per iniziare](getting-started.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
