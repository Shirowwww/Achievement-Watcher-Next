---
title: "Strumenti avanzati"
description: "Gli strumenti di manutenzione in Impostazioni, Avanzate: svuotare le cache, diagnostica, backup del profilo, AppID manuali e reimpostazioni."
---

# Strumenti avanzati

Questi strumenti sono in **Impostazioni > Avanzate** o nel menu del clic destro di un gioco. La scheda
Avanzate compare solo in modalità **Avanzata**: cambia il controllo **Interfaccia** in cima alle
Impostazioni se non la vedi. Tornare indietro non fa perdere nulla.

<div align="center">
<picture><source srcset="../assets/shot/advanced-panel-800.webp 800w, ../assets/shot/advanced-panel-1280.webp 1280w, ../assets/shot/advanced-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/advanced-panel.png" width="720" height="528" alt="Impostazioni - Avanzate, configurazione e manutenzione"></picture><br>
<sub>Configurazione e manutenzione; le altre sezioni si chiudono sotto</sub>
</div>

## Configurazione e manutenzione {#setup-and-maintenance}

| Strumento | Cosa fa |
|---|---|
| **Ripara i dati dei giochi** | Completa l'elenco degli obiettivi, le icone e le impostazioni dell'emulatore di ogni gioco in **Da verificare**. Non sostituisce mai una DLL del crack o dell'emulatore. |
| **Correggi tutti i giochi rilevati** | Esegue la riparazione adatta (Steam/GBE Fork o Ubisoft/Uplay R2) su ogni gioco compatibile di cui si conosce la cartella, compresi quelli già configurati. |
| **Svuota cache** | Elimina solo file che si possono riscaricare: aggiornamenti, elenchi degli obiettivi, icone e strumenti per emulatori. Impostazioni, salvataggi e backup non vengono mai toccati. Provalo per primo quando un aggiornamento continua a fallire. |
| **Riverifica elenchi obiettivi** | Cerca gli obiettivi aggiunti da un aggiornamento del gioco. Succede da solo ogni 3 giorni; il pulsante lo fa subito. |
| **Aggiornamenti automatici dei dati sugli obiettivi** | Attivo per impostazione predefinita. Disattivalo solo se curi tu i file `steam_cache`. |

Altre impostazioni hanno lasciato questa scheda: **Disattiva l'accelerazione hardware** e **Giochi
rimossi** sono in **Impostazioni > Generale**, e **Account Steam principale** è in **Impostazioni >
Account**. Le riparazioni degli emulatori hanno le loro schede, **Steam / GBE Fork** e
**Ubisoft / Uplay R1/R2** (modalità Avanzata).

## Diagnostica {#diagnostics}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="Impostazioni - Avanzate, diagnostica" loading="lazy" decoding="async"></picture><br>
<sub>Le versioni, e un clic per le cartelle dei registri e dei dati</sub>
</div>

La scheda Diagnostica mostra le versioni dell'app e apre la cartella dei registri o quella dei dati.
**Esporta i registri (.zip)** raccoglie tutti i registri in un file, con il tuo nome utente e ogni
chiave, token o password nascosti. Allegalo a una segnalazione di bug; vedi
[Risoluzione dei problemi](troubleshooting.md#open-logs-and-local-data).

## Backup del profilo {#profile-backup}

<div align="center">
<picture><source srcset="../assets/shot/profile-backup-panel-800.webp 800w, ../assets/shot/profile-backup-panel-1280.webp 1280w, ../assets/shot/profile-backup-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/profile-backup-panel.png" width="720" height="528" alt="Impostazioni - Avanzate, backup del profilo" loading="lazy" decoding="async"></picture><br>
<sub>Esporta profilo e Ripristina profilo, in Impostazioni → Avanzate</sub>
</div>

**Esporta profilo…** salva impostazioni, scelte della libreria, preset, temi, copertine, sfondi, punti
di ripristino GBE e tempo di gioco in un file `.awbackup`, per una reinstallazione o un PC nuovo. Gli
accessi non vengono mai salvati: accedi di nuovo in **Impostazioni > Account** dopo. **Ripristina
profilo…** controlla tutto il file e lo applica all'avvio successivo. Se il ripristino fallisce, tutto
torna com'era.

**Includi le copie di annullamento** (attivo di default) conserva le copie che annullano una correzione dell'emulatore o un
ripristino degli obiettivi. Disattivalo per un file più piccolo: il ripristino del profilo lascia
intatte le copie già sul PC.

**Includi i salvataggi emulatore** (disattivo di default) aggiunge ciò che conservano gli emulatori per PC: i tuoi obiettivi e i
salvataggi che alcuni giochi tengono insieme a loro (GSE Saves, Goldberg, CODEX, RUNE, OnlineFix,
EMPRESS...). Il ripristino li rimette nelle stesse cartelle, tranne per un gioco il cui salvataggio è più
recente su questo PC, che resta com'è. Il file può diventare grande, perché alcuni giochi tengono lì
centinaia di megabyte. I salvataggi tenuti altrove, per esempio in Documenti o nella cartella del gioco,
non sono inclusi: per quelli c'è uno strumento come [Ludusavi](https://github.com/mtkennerly/ludusavi).

**Backup automatici** scrive lo stesso file secondo un programma: ogni giorno, ogni settimana o ogni poche ore, all'ora che scegli, in una cartella a tua scelta. **Backup conservati** (7 di base) elimina i file automatici più vecchi, mai uno che hai esportato tu. **Attendi mentre un gioco è in esecuzione** rimanda un backup finché il gioco non si chiude, e **Esegui backup ora** ne fa uno subito. La riga sotto dice quando è stato fatto l'ultimo e quando è previsto il prossimo.

## Salvataggi dei giochi {#game-saves}

**Backup alla chiusura di un gioco** (disattivato di base, in Impostazioni > Avanzate > Salvataggi dei giochi) salva una copia delle partite del gioco PC che hai appena chiuso,
ovunque si trovino. Serve [Ludusavi](https://github.com/mtkennerly/ludusavi), uno strumento gratuito che
installi tu: AW Next lo trova se viene da WinGet, Scoop, Cargo o Flatpak, e **Scegli…** indica il file che hai
scaricato. Apri Ludusavi una volta prima, così trova le cartelle dei tuoi giochi. Dove vanno i backup, quanti
tenerne e come ripristinarli si decide lì. L'ultimo risultato appare sotto l'impostazione. I giochi per console
vengono saltati, perché i loro salvataggi sono dell'emulatore.

## Reimpostare gli obiettivi di un gioco {#reset-a-games-achievements}

Apri il menu del gioco, con l'ingranaggio nella sua pagina o con il clic destro, e scegli **Reimposta i
successi…**. Ogni obiettivo torna bloccato così puoi rigiocare il gioco, e viene annunciato come nuovo
quando lo ottieni.

<div align="center">
<picture><source srcset="../assets/shot/achievements-800.webp 800w, ../assets/shot/achievements-1280.webp 1280w, ../assets/shot/achievements-1920.webp 1920w, ../assets/shot/achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/achievements.png" width="800" height="493" alt="Una pagina di gioco con l'ingranaggio che apre il suo menu" loading="lazy" decoding="async"></picture><br>
<sub>L'ingranaggio accanto al conteggio di completamento apre il menu del gioco</sub>
</div>

La conferma elenca prima i file, e ognuno viene copiato in
`%APPDATA%\Achievement Watcher Next\backups\achievements\<appid>\<date>\`. Un file che non si può
copiare resta com'è. Anche i contatori di avanzamento (`stats.ini`, `stats.bin` e simili) vengono
azzerati.

| Sorgente | Reimpostazione |
|---|---|
| Emulatori Steam (Goldberg / GBE e simili, Goldberg SocialClub, Uplay R2) | Sì |
| RPCS3, ShadPS4, KytyPS5, Xenia | Sì; l'elenco dei trofei o degli obiettivi resta |
| Emulatori Switch, TrophyNX, Greeny, profili Xbox 360, la maggior parte dei port PC | **No.** AW Next legge soltanto il salvataggio del gioco o la console. |
| Steam, GOG Galaxy, Ubisoft Connect, EA, Epic, Xbox | **No.** Il tuo account conserva questi sblocchi; solo l'account può cancellarli. |

**Ripristina un backup dei successi**, nello stesso menu, annulla una reimpostazione.

## Ribloccare un solo obiettivo {#re-lock-a-single-achievement}

Fai clic destro su un obiettivo sbloccato e scegli **Blocca di nuovo questo successo** per ottenerlo
di nuovo. I file vengono copiati prima, come per una reimpostazione. Chiudi prima il gioco: un
emulatore riscrive i suoi sblocchi quando il gioco si chiude, annullando la modifica, quindi AW Next
rifiuta finché il gioco è aperto.

Funziona con i salvataggi testuali degli emulatori Steam (Goldberg e GSE, CODEX, RUNE, OnlineFix,
RLD!, 3DM, ALI213, TENOKE, Hoodlum, RAZOR1911, CreamAPI), UniverseLAN, Nemirtingas, Uplay R1 e R2,
GreenLuma e LumaPlay, e con RPCS3, ShadPS4, Xenia, KytyPS5, i porting Xbox 360 e XLLN. Per i
salvataggi SmartSteamEmu e SKIDROW, usa **Reimposta i successi…**.

## Nascondere, rimuovere o cancellare un gioco {#hide-remove-or-clear-a-game}

| Voce | Cosa succede | Come annullarlo |
|---|---|---|
| **Nascondi dalla vista** | Il gioco esce dalle viste della libreria e dalle statistiche, ma resta monitorato e continua a notificare. | Nel menu Raccolte apri **Nascosti**, fai clic destro sul gioco e scegli **Mostra di nuovo**. |
| **Rimuovi da AW Next** | La scansione lo salta. Pensato per strumenti e cartelle che non sono giochi. | **Impostazioni > Generale > Giochi rimossi**, in fondo. |
| **Cancella i dati di questo gioco…** | Cancella tutto ciò che AW Next tiene sul gioco: salvataggi degli obiettivi (copiati prima), tempo di gioco, cache, impostazioni del gioco e le impostazioni dell'emulatore scritte da AW Next. | Niente da annullare: la scansione successiva lo trova come gioco nuovo. |

## Rinominare un gioco {#renaming-a-game}

**Impostazioni di gioco > Rinomina…** nel menu del clic destro cambia il nome con cui appare un gioco,
anche nelle notifiche e nelle cartelle di screenshot e clip. La ricerca trova sempre il nome
originale. **Ripristina il nome originale** torna indietro. **Impostazioni di gioco > Ordina come…**
cambia solo dove il gioco viene ordinato, per esempio «The Witcher 3» sotto la W.

**Impostazioni > Generale > Titoli dei giochi nella mia lingua**, attivo per impostazione predefinita,
mostra i giochi Steam col titolo nella tua lingua degli obiettivi. Un nome scelto da te vince sempre.

## Modificare il tempo di gioco {#editing-a-games-playtime}

**Obiettivi e tempo di gioco > Modifica il tempo di gioco…** nel menu del clic destro sostituisce il
tempo totale di un gioco. Scrivi ore (`12.5`) oppure ore e minuti (`12h30` o `12:30`). Le sessioni
successive si sommano. Un gioco che possiedi su Steam non scende mai sotto il tempo che indica Steam.

## Un'altra lingua degli obiettivi per un gioco {#a-different-achievement-language-for-one-game}

**Impostazioni di gioco > Lingua degli obiettivi** nel menu del clic destro mostra gli obiettivi e le
notifiche di un gioco in un'altra lingua. **Come l'app** torna alla scelta generale.

## Aggiungere un gioco a mano {#add-a-game-manually}

Il `+` accanto alla ricerca della libreria aggiunge un gioco dal titolo e dall'eseguibile, con
piattaforma e AppID Steam facoltativi. Usalo per un gioco che nulla rileva. Si può avviare e conta il
tempo di gioco; senza obiettivi mostra **Nessun obiettivo** e resta fuori dalle statistiche di
completamento. Aggiungere l'AppID più tardi porta i suoi obiettivi.

## Impostare a mano l'AppID di un gioco {#set-a-games-appid-by-hand}

Quando il nome di una cartella corrisponde a più giochi Steam ed è stato scelto quello sbagliato, fai
clic destro sul gioco e scegli **Imposta AppID manualmente…**. La scelta resta per quella cartella e
viene scritta in `steam_appid.txt`; **Cancella l'AppID manuale** la annulla. **Correggi il file
identificativo del gioco** in Stato dei giochi fa lo stesso dal pannello.

## Segnare un obiettivo come sbloccato {#mark-an-achievement-as-unlocked}

Un obiettivo che nessuna sorgente vede (ottenuto prima di installare AW Next, o mai salvato da un
emulatore) si segna con **Segna come sbloccato manualmente** nel suo menu del clic destro. **Annulla
sblocco manuale** lo annulla. Anche una reimpostazione lo cancella. **Segna come sbloccato il…** chiede prima data e ora, e **Cambia data di sblocco…** la corregge in seguito.

## Passaggi sotto un obiettivo {#steps-under-an-achievement}

Un obiettivo lungo si può dividere in passaggi che scrivi e spunti tu. Passaci sopra col mouse e apri
**Passaggi**, oppure fai clic destro e scegli **Aggiungi passaggi**, poi scrivi un passaggio e premi
Invio. I passaggi riempiono solo la barra dell'obiettivo; lo sblocco viene sempre dal gioco. Anche
l'overlay li mostra. **Passaggi** nell'intestazione del gioco esporta l'elenco per condividerlo, o ne
importa uno.
**Sfoglia passaggi condivisi**, nello stesso menu, elenca gli elenchi che altri giocatori hanno
inviato alla [galleria dei passaggi](../gallery/steps/) per questo gioco e importa quello che scegli;
**Condividi questi passaggi** vi invia i tuoi dall'app, con un nome, una descrizione e i crediti.

## Strumenti per emulatori e riparazioni {#emulator-and-repair-tools}

Le riparazioni degli emulatori sono nelle schede **Steam / GBE Fork** e **Ubisoft / Uplay R1/R2** e
nel menu **Emulatore e strumenti** di ogni gioco. Con **Controlla aggiornamenti di GBE Fork** attivo,
la build di GBE Fork scaricata da AW Next resta aggiornata in background, controllata al massimo una
volta al giorno. Le guide:

- [Configurazione Goldberg / GBE](emulator-setup.md) - diagnosticare e riparare un gioco Steam emulato
- [Configurazione Uplay, R1 e R2](uplay-r2.md) - l'equivalente per Ubisoft
- [Riferimento Goldberg / GBE](../goldberg-gbe.md) - formati dei file e regole di rilevamento

**Rimuovi la configurazione dell'emulatore di AW Next** annulla solo ciò che AW Next ha scritto nel
`configs.user.ini` di un gioco, mai i tuoi valori, e mostra prima cosa toglierà.

**Applica la correzione per gli obiettivi GOG (UniverseLAN)…** compare per un gioco GOG che contiene
una dll Galaxy. Installa la build di UniverseLAN adatta e tiene la dll originale come copia.

**Annulla il cambio di emulatore** in [Stato dei giochi](game-health.md#the-repairs) rimette i file
originali del gioco dopo una riparazione che li ha sostituiti.

> [!WARNING]
> Le riparazioni fanno dei backup, ma modificano comunque i file del gioco. Usale solo con giochi che
> possiedi.

<div align="center">

[← Documentazione](README.md) · [Risoluzione dei problemi](troubleshooting.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
