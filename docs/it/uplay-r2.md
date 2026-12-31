---
title: "Configurazione Goldberg Uplay, R1 e R2"
description: "Configura gli obiettivi dei giochi Ubisoft compatibili con i loader Uplay R1 e R2, e ripara tutto in sicurezza."
---

# Configurazione di Goldberg Uplay (R1 e R2)

Alcuni giochi Ubisoft passano dal loader Goldberg Uplay invece che da Ubisoft Connect. AW Next sa configurare questo loader perché i loro obiettivi vengano registrati. Non tocca mai i giochi installati con l'Ubisoft Connect ufficiale.

Esistono due tipi di loader: **R2** per i giochi dal 2019 circa in poi, **R1** per quelli più vecchi. AW Next capisce quale usa un gioco e ripara quello.

> [!WARNING]
> La riparazione modifica file del gioco. Usala solo con giochi che possiedi.

## Riparare un gioco {#repair-a-game}

1. Aggiungi la libreria del gioco in **Impostazioni > Cartelle** e lascia che venga analizzata.
2. Apri il pannello **Game Health** del gioco e leggi **Diagnostica configurazione Uplay R1/R2**.
3. Avvia **Applica la correzione per gli obiettivi Ubisoft…**, poi avvia il gioco una volta.

Ogni file modificato dalla riparazione viene prima salvato in `<game>\.aw-backups\` e rimesso al suo posto se la riparazione fallisce.

**Impostazioni > Ubisoft / Uplay R1/R2** (modalità Avanzata) offre gli stessi strumenti per molti giochi insieme:

<div align="center">
<picture><source srcset="../assets/shot/uplay-r2-panel-800.webp 800w, ../assets/shot/uplay-r2-panel-1280.webp 1280w, ../assets/shot/uplay-r2-panel.webp 1484w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/uplay-r2-panel.png" width="720" height="535" alt="Impostazioni - Ubisoft / Uplay R2"></picture><br>
<sub>I file del loader vengono controllati prima di toccare qualsiasi gioco</sub>
</div>

- **Correggi automaticamente i nuovi giochi rilevati**: lo stesso interruttore di Steam / GBE Fork. Disattivato per impostazione predefinita.
- **Ripara i giochi Uplay R1/R2 rilevati**: ripara tutti i giochi rilevati in un colpo, dopo la tua conferma.
- **Importa o sostituisci DLL** / **Ripristina DLL integrate**: usa il tuo loader oppure torna a quello fornito con AW Next. Il tuo file deve essere un loader Uplay funzionante del tipo giusto.

## Collegare un gioco sconosciuto alla sua versione Steam {#linking-an-unmapped-game-to-its-steam-release}

AW Next usa la versione Steam di un gioco Ubisoft per dare un nome ai suoi obiettivi, e la trova da solo per la maggior parte dei giochi. Quando non ci riesce, fai clic destro sul gioco e scegli **Identifica il gioco (ID app Steam)**. Un abbinamento che non può confermare viene rifiutato, perché uno sbagliato darebbe al gioco l'elenco di un altro gioco. Aprire una volta la pagina degli obiettivi del gioco in Ubisoft Connect può aiutare per alcuni titoli, come Brawlhalla o The Crew 2.

## Un gioco che non chiede mai un obiettivo {#a-game-that-never-asks-for-an-achievement}

Alcuni giochi (Avatar: Frontiers of Pandora, per esempio) si credono disconnessi e non chiedono mai obiettivi, quindi non viene registrato nulla anche se la configurazione sembra giusta. Quando Game Health se ne accorge, propone **Attiva gli obiettivi offline**. Questo aggiunge una chiave segnaposto accanto al gioco: non c'è alcun account di mezzo e nulla viene inviato da nessuna parte. Non viene mai aggiunta da sola, perché può rompere alcuni giochi.

**Avvia il gioco una volta dopo averla attivata.** **Disattiva gli obiettivi offline** toglie la chiave. Vale solo per i loader R2.

## Il proxy degli obiettivi {#the-achievement-proxy}

Alcune release non accettano la correzione Ubisoft: una copia RELOADED il cui loader Uplay passa ogni chiamata al crack, un gioco che verifica la firma del proprio loader o una configurazione che la correzione lascia rotta. In questi casi AW Next può installare un proxy degli obiettivi, basato su [Ubisoft_Ach_Hub](https://github.com/Mofi317/Ubisoft_Ach_Hub) di Mofi. Il loader del gioco continua a funzionare: il proxy gli sta davanti e copia ogni obiettivo che il gioco assegna dove AW Next lo legge.

1. Attiva **Impostazioni > Ubisoft / Uplay R1/R2 > Proxy degli obiettivi**. È disattivato di default.
2. Apri il pannello **Game Health** del gioco e scegli **Configura il proxy degli obiettivi**. AW Next sceglie la versione giusta per il gioco e la scarica una sola volta.
3. Avvia il gioco e sblocca un obiettivo.

**Rimuovi il proxy degli obiettivi**, in Game Health o nel menu del gioco, rimette i file originali identici. Se il gioco non parte più con il proxy, rimuovilo.

## Gli obiettivi restano allo 0% {#achievements-remain-at-0}

- Riavvia **Diagnostica configurazione Uplay R1/R2** dopo un aggiornamento del gioco, perché gli aggiornamenti spesso annullano la riparazione.
- Lascia attivo il **Registro diagnostico** (è il valore predefinito) in **Impostazioni > Ubisoft / Uplay R1/R2**. Il loader scrive allora `upc_r2.log` (o `upc_r1.log`) accanto alla sua DLL, che Game Health legge per sapere cosa ha chiesto il gioco.
- Controlla `%APPDATA%\Achievement Watcher Next\logs\parser.log`.

Se il tuo antivirus elimina un file del loader, Game Health lo segnala e propone di consentire la cartella e rimettere i file. Vedi [i file dell'emulatore vengono segnalati](troubleshooting.md#the-emulator-files-are-flagged).

I dettagli tecnici sono nel [riferimento Uplay R1/R2](../uplay-reference.md).

<div align="center">

[← Documentazione](README.md) · [Risoluzione dei problemi](troubleshooting.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
