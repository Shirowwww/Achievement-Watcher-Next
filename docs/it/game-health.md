---
title: "Stato dei giochi"
description: "Il rapporto per ogni gioco che dice perché un gioco è o non è tracciato, con le riparazioni guidate che si applicano."
---

# Stato dei giochi

Quando un gioco non va, apri per primo il suo pannello **Stato dei giochi**. Dice se AW Next vede il
gioco, legge i suoi obiettivi e annuncia gli sblocchi, e propone solo le riparazioni che servono.

Aprilo con il pulsante **strumenti** in alto a destra di una scheda di gioco, o dal menu del clic
destro del gioco. Ha tre schede: **Stato**, **Eseguibile** (il programma osservato mentre giochi) e
**Notifiche** (preset, posizione, suono e scala propri del gioco, vedi
[Comportamento per gioco](notifications.md#per-game-behavior)).

<div align="center">
<picture><source srcset="../assets/shot/game-health-800.webp 800w, ../assets/shot/game-health-1280.webp 1280w, ../assets/shot/game-health.webp 1444w" sizes="(max-width: 700px) 100vw, 620px"><img src="../screenshot/game-health.png" width="620" height="559" alt="Il pannello Stato dei giochi con uno stato Richiede attenzione, i suoi controlli e le riparazioni adatte"></picture><br>
<sub>Uno stato, il suo motivo, i controlli dietro e le riparazioni adatte</sub>
</div>

## Gli stati {#the-states}

| Stato | Cosa significa |
|---|---|
| **Pronto** | Il gioco è trovato, i suoi obiettivi sono noti, e AW Next osserva gli sblocchi. |
| **Richiede attenzione** | Il gioco funziona, ma una parte della configurazione è incompleta. I controlli dicono quale. |
| **Non monitorato** | Nessuno sblocco può essere registrato: il gioco non si trova, non ha un elenco di obiettivi, o manca l'emulatore che salva gli sblocchi. |
| **Solo tempo di gioco** | Un gioco aggiunto a mano: AW Next conta il tempo di gioco, ma niente su questo PC salva ancora i suoi sblocchi. Grigio, perché nulla è rotto. Configura una sorgente e lo stato cambia. |

La frase sotto lo stato dà la causa, e un pulsante di riparazione corregge proprio quella. La modalità
**Semplice** lo dice a parole semplici; **Avanzata** aggiunge numeri esatti e il programma osservato.
**Dettagli tecnici**, in fondo, contiene ogni valore grezzo: premi **Copia** per una segnalazione.

Alcuni giochi non salvano nulla offline, comunque siano configurati: Halo: Campaign Evolved e
The Crew Motorfest ricevono gli obiettivi dai server dell'editore. Il loro pannello lo dice.

Una copia offline di Red Dead Redemption o Red Dead Redemption 2 è un caso particolare: solo una mod
può registrare i suoi obiettivi. Dopo un'ora di gioco senza nulla di registrato, il pannello la indica. Vedi
[Sorgenti compatibili](sources.md#steam-compatible-saves).

## I controlli {#the-checks}

| Controllo | Cosa risponde | Correzione abituale |
|---|---|---|
| **File del gioco** | La cartella del gioco c'è ancora? | **Individua il gioco** |
| **Eseguibile** | Quale programma viene osservato mentre giochi? | **Individua il gioco** |
| **Identità del gioco** | A quale gioco è stato abbinato? (modalità Avanzata) | **Correggi il file identificativo del gioco** o **Imposta AppID manualmente** |
| **Dati degli obiettivi** | L'elenco degli obiettivi c'è, è completo e aggiornato? | **Riscrivi i dati degli obiettivi** |
| **Configurazione dell'emulatore** | Un gioco che ha bisogno di un emulatore Steam ne ha uno, e quale? Per un gioco Ubisoft, il loader Uplay funziona? | **Installa il file dell'emulatore**, **Passa all'emulatore supportato**, **Compila l'elenco degli obiettivi**, **Completa le impostazioni dell'emulatore** o **Ripara il supporto agli obiettivi Ubisoft** |
| **File dell’emulatore** | Mostrato solo quando qualcosa non va in una configurazione di emulatore Steam. Il programma scelto è dentro la cartella che AW Next controlla? Il `steam_api.dll` o `steam_api64.dll` che il gioco carica è presente, non vuoto e dell'architettura del gioco (32 o 64 bit)? Il nome account scritto da AW Next è ancora nelle impostazioni dell'emulatore? | **Individua il gioco**, **Installa il file dell’emulatore** o **Completa le impostazioni dell’emulatore** |
| **Avanzamento** | È già stato trovato uno sblocco o un salvataggio? | Gioca e sblocca qualcosa |
| **Contatori di avanzamento** | Per i giochi che contano verso un obiettivo (stile CODEX/RUNE), i contatori sono noti? | **Recupera i contatori di progresso** |
| **Rilevamento dell'avvio** | AW Next si accorge quando il gioco parte? | **Monitora questo gioco** |
| **Notifiche** | Come è stata consegnata l'ultima notifica, e perché? | **Invia una notifica di prova** |

## Le riparazioni {#the-repairs}

Il pannello propone solo le riparazioni che possono sistemare questo gioco. Ognuna dice cosa cambierà
e dove vengono tenuti i file precedenti. Niente cambia senza backup o senza la tua conferma, e una
riparazione che fallisce a metà rimette ogni file al suo posto.

| Riparazione | Cosa fa |
|---|---|
| **Individua il gioco** | Ti fa scegliere il programma da osservare. |
| **Apri la cartella del gioco** | Apre la cartella in Esplora file. |
| **Riscrivi i dati degli obiettivi** | Riscrive solo `achievements.json`, `stats.json` e le icone mancanti, dopo averli copiati in `.aw-backups` dentro `steam_settings`. |
| **Completa le impostazioni dell'emulatore** | Aggiunge solo i file di impostazioni che mancano al gioco (`steam_appid.txt`, `configs.main.ini`, `configs.user.ini`, e `configs.app.ini` quando [Gestisci il possesso dei DLC](../goldberg-gbe.md) è attivo). Chiede prima di sostituire un nome account. |
| **Installa il file dell'emulatore** | Scarica l'emulatore supportato nella cartella del gioco e tiene il file sostituito come `.bak`. |
| **Passa all'emulatore supportato** | Per un gioco il cui crack non ha registrato nulla: installa al suo posto l'emulatore supportato e lo configura, così si può giocare subito. Serve l'AppID Steam del gioco. |
| **Annulla il cambio di emulatore** | Rimette i file propri del gioco dopo una delle due riparazioni sopra. |
| **Compila l'elenco degli obiettivi** | Per un gioco RUNE il cui `achievements.ini` non ha tutti gli obiettivi (vuoto, o solo quelli che RUNE ha appreso da una statistica): aggiunge quelli mancanti, bloccati, e mantiene quelli già presenti. Il crack resta com'è. Chiudi prima il gioco, perché RUNE riscrive il file quando esce. Con **Correggi automaticamente i nuovi giochi rilevati** attivo, la scansione lo fa da sola quando nessun gioco è in esecuzione. |
| **Annulla l'ultima riparazione** | Rimette i file dell'ultima modifica fatta da AW Next nella cartella del gioco. Se un file è in uso (spesso perché il gioco è aperto), non cambia nulla e puoi riprovare. |
| **Correggi il file identificativo del gioco** | Riscrive `steam_appid.txt` con l'AppID giusto, proponendo quello trovato da AW Next, e tiene il file precedente. |
| **Recupera i contatori di progresso** | Chiede a Steam quale contatore fa avanzare ogni obiettivo. Non scrive nulla nella cartella del gioco. |
| **Ripara il supporto agli obiettivi Ubisoft** | Riscrive le impostazioni del loader di un gioco Ubisoft, copiando prima ogni file. Vedi [Configurazione Uplay](uplay-r2.md). |
| **Attiva gli obiettivi offline** | Per un gioco Ubisoft che non chiede mai gli obiettivi perché crede di essere disconnesso. Premilo di nuovo per toglierlo. Vedi [Configurazione Uplay](uplay-r2.md#a-game-that-never-asks-for-an-achievement). |
| **Applica la correzione per gli obiettivi GOG** | Per un gioco GOG i cui obiettivi non vengono registrati da nulla, o configurato con un emulatore Steam, che non usa mai: installa UniverseLAN, la stessa correzione del menu del tasto destro, e conserva la dll Galaxy originale. Prima copia i salvataggi in un posto sicuro. |
| **Apri la pagina della mod** | Apre la pagina della mod che registra gli obiettivi di questo gioco. AW Next non scarica nulla. |
| **Monitora questo gioco** | Aggiunge il gioco al monitoraggio in background, per registrare tempo di gioco e sblocchi. |
| **Riattiva le notifiche di progresso** | Riaccende le notifiche di progresso di un gioco che avevi silenziato. |
| **Invia una notifica di prova** | Invia una notifica con nome e immagine di questo gioco, per la stessa strada di una vera. |

> [!IMPORTANT]
> Un ID diverso non è sempre un errore: se l'emulatore è stato configurato così di proposito,
> lascialo. **Imposta AppID manualmente** (clic destro) corregge per sempre un nome di cartella
> ingannevole. Vedi [Configurazione Goldberg / GBE](emulator-setup.md#set-appid-manually).

## Stati frequenti e cosa fare {#common-states-and-what-to-do}

| Il pannello dice | Cosa fare |
|---|---|
| *Nessun elenco di obiettivi trovato* | Il gioco non ha obiettivi, o la sua sorgente è spenta. Controlla **Impostazioni > Sorgente**. |
| *Questo gioco ha bisogno di un emulatore Steam e non ce n'è nessuno* | Usa **Applica fix emulatore…** nel menu del clic destro. Vedi [Configurazione Goldberg / GBE](emulator-setup.md). |
| *Manca il file dell'emulatore che la legge* | **Installa il file dell'emulatore**. |
| *L'elenco degli obiettivi non corrisponde a ciò che il gioco cercherà* | **Riscrivi i dati degli obiettivi**. Di solito segue un aggiornamento del repack. |
| *ColdClient serve questo gioco, ma…* | `ColdClientLoader.ini` punta a un file mancante o a un altro gioco. Correggi quel file; AW Next lo legge soltanto. Poi **Avvia tramite il loader ColdClient** fa partire il loader con Gioca. |
| *Il programma del gioco scelto non è dentro la cartella che AW Next controlla* | Probabilmente hai scelto la cartella sbagliata. Usa di nuovo **Individua il gioco** partendo dalla cartella che contiene il programma del gioco. |
| *steam_api64.dll è vuoto, danneggiato o dell'architettura sbagliata* | Un antivirus o un download difettoso può aver danneggiato il file. **Installa il file dell’emulatore** lo sostituisce e tiene il vecchio come `.bak`. |
| *Questo gioco carica steam_api64.dll ma nella sua cartella c'è solo quello a 32 bit (o nessuno)* | Il file dell'emulatore ha l'architettura sbagliata o si trova nella cartella sbagliata. AW Next qui non offre nessun pulsante: copia il file giusto accanto al programma del gioco, oppure usa **Passa all’emulatore supportato** se è proposto. |
| *Manca il nome account che AW Next imposta* | **Completa le impostazioni dell’emulatore** lo scrive di nuovo. Mostrato solo per una configurazione scritta da AW Next stesso. |
| *L'emulatore Epic ha ancora l'AppId di esempio* | Metti l'id Epic del gioco in `NemirtingasEpicEmu.json`. |
| *Nessun avanzamento trovato finora* | Normale prima di giocare. Avvia il gioco e sblocca qualcosa. |
| *AW Next non osserva questo gioco mentre è in esecuzione* | **Monitora questo gioco**. |
| *Impossibile inviare l'ultima notifica* | Invia una prova, poi vedi [Notifiche](notifications.md#if-a-test-or-unlock-does-not-appear). |
| *Windows ha nascosto l'ultima notifica durante il gioco* | Attiva le [Notifiche prioritarie](notifications.md#priority-windows-notifications), o usa Automatico o Overlay in gioco. |
| *Funziona - ripiego su Windows attivo* | Non è un guasto: vedi [come decide Automatico](notifications.md#how-automatic-decides). |
| *Il gioco non ha mai chiesto un obiettivo* | **Attiva gli obiettivi offline**, poi avvia il gioco una volta. Non viene inviato nulla da nessuna parte. |
| *Servito da ALI213, OnlineFix, GBE Fork…* | L'emulatore che fa davvero girare il gioco. Un gioco Ubisoft servito così non ha bisogno di riparazioni Uplay. Su una release VOICES38 (`steam_api64.v38`), non installare mai l'emulatore. Con online-fix, una correzione degli obiettivi può fermare il gioco online. |
| *Mancano solo alcune icone* / *Definizioni di avanzamento o statistiche mancanti o vecchie* | **Riscrivi i dati degli obiettivi**. |
| *Impostazioni facoltative non scritte* | Una nota, non un guasto. **Completa le impostazioni dell'emulatore** le aggiunge se vuoi. |
| *Il nome account o la lingua vengono da … `GSE Saves\settings`* | Solo un'informazione. Niente da correggere. |
| *Osserva X, non Y* | Il monitoraggio guarda un programma diverso da quello scelto. **Monitora questo gioco**. *Osserva X, avviato da Y* va bene: Y è un launcher. |
| *Nessuna sorgente di obiettivi configurata* | Applica un fix emulatore, o aggiungi la cartella dove il gioco salva gli obiettivi. |
| *Gestito da RUNE, il suo elenco degli obiettivi è vuoto* | Alcuni giochi controllano l'elenco di RUNE prima di sbloccare qualsiasi cosa e si fermano se è vuoto. **Compila l'elenco degli obiettivi**, poi gioca di nuovo. |
| *Oltre un'ora di gioco e nessun obiettivo registrato* | Il crack probabilmente non salva mai obiettivi. Usa **Passa all'emulatore supportato** se proposto; altrimenti controlla che il gioco parta dalla sua cartella. |
| *Questa è la versione GOG del gioco* | Invia i suoi obiettivi a GOG Galaxy, quindi un emulatore Steam non registra nulla. Copia i salvataggi, poi **Applica la correzione per gli obiettivi GOG**. |
| *Una copia di Red Dead Redemption che non ha effettuato l'accesso a Rockstar* | Installa la mod indicata in [Sorgenti compatibili](sources.md#steam-compatible-saves). |
| *File identificativo*, con un collegamento Steam a questo gioco | **Completa le impostazioni dell'emulatore** scrive il `steam_appid.txt` mancante accanto al programma che avvia il collegamento. |

<div align="center">

[← Documentazione](README.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
