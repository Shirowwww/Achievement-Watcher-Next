---
title: "FAQ sul tracker di obiettivi"
description: "Risposte brevi su account, sorgenti, notifiche, sicurezza, backup e piattaforme supportate da Achievement Watcher Next."
---

# FAQ sul tracker di obiettivi

Risposte brevi alle domande più comuni, ognuna con un collegamento alla guida che ne parla.

## Per iniziare {#getting-set-up}

### Serve una chiave Steam Web API o un account? {#do-i-need-a-steam-web-api-key-or-an-account}
No. Gli elenchi degli obiettivi arrivano da fonti pubbliche senza chiave. I tuoi obiettivi Steam vengono letti dai file di Steam su questo PC, quindi un profilo privato funziona per ogni gioco giocato qui. Gli account sono facoltativi: **Impostazioni > Account** collega Steam, Epic, Xbox PC, PlayStation, EA, Rockstar Games o RetroAchievements per aggiungere ciò che questo PC non vede, come i giochi giocati altrove. Le sessioni vengono salvate cifrate su questo PC. Vedi [Account collegati](sources.md#connected-accounts).

### Su quali sistemi funziona? {#which-platforms-does-it-run-on}
Windows 10 e 11, e Linux (x64). Non serve installare nient'altro.

### Funziona su Linux o su Steam Deck? {#does-it-run-on-linux-or-the-steam-deck}
Su Linux sì, in beta: un'AppImage nativa per GNOME e KDE Plasma, con Wayland o X11. Trova i giochi avviati con Steam e Proton, Wine, Lutris, Heroic o Bottles, e si aggiorna da sola. Funziona anche su Steam Deck, in beta: in modalità Desktop e, con il plugin Decky, in modalità Gioco. Vedi [Linux e Steam Deck](linux.md).

### Supporta RetroAchievements? {#does-it-support-retroachievements}
Sì. Attiva **RetroAchievements** in **Impostazioni > Console e porting**, poi inserisci nome utente e chiave Web API in **Impostazioni > Account**. I tuoi giochi arrivano da soli, e i nuovi obiettivi vengono annunciati mentre l'emulatore è aperto. Vedi [RetroAchievements](sources.md#retroachievements).

### Mostra i trofei PlayStation? {#does-it-show-playstation-trophies}
Sì. Collega il tuo account PlayStation in **Impostazioni > Account** (l'accesso avviene sulla pagina di Sony) e arrivano i tuoi giochi e trofei, con la percentuale di Sony per ogni trofeo. L'accesso dura settimane e si rinnova da solo. Una PS3 o PS4 con jailbreak si può anche leggere via FTP dalla stessa scheda. Vedi [Account collegati](sources.md#connected-accounts).

### Funziona offline? {#does-it-work-offline}
Sì, per i giochi locali e tutto ciò che è già stato visto. Nomi, descrizioni e immagini vengono scaricati una volta e salvati in `%APPDATA%\Achievement Watcher Next\steam_cache` (`~/.config/Achievement Watcher Next/steam_cache` su Linux).

### Perdo qualcosa con la modalità Semplice? {#do-i-lose-anything-by-choosing-simple-mode}
No. Semplice nasconde dei controlli e non disattiva nulla. Tornando ad Avanzato ricompare ogni controllo con il suo valore. Vedi [Per iniziare](getting-started.md#simple-and-advanced).

### Può mostrare giochi che possiedo ma non ho mai installato, o obiettivi di un altro PC? {#can-it-show-games-i-own-but-never-installed-or-unlocks-from-another-pc}
Sì. Imposta la sorgente Steam su **Posseduti** e collega il tuo account Steam, poi attiva **Aggiungi i giochi che possiedi** o **Aggiungi i giochi condivisi con te tramite Steam Family** in **Impostazioni > Account**. Entrambi sono disattivati per impostazione predefinita perché una libreria grande allunga molto la prima scansione. Un gioco senza nulla su questo PC viene allora letto dal tuo profilo Steam, i cui dettagli di gioco devono essere pubblici. Vedi [Account collegati](sources.md#connected-accounts).

## La libreria {#the-library}

### Manca un gioco {#a-game-is-missing}
Controlla che la sua sorgente sia attiva in **Impostazioni > Sorgente** (o **Console e porting**), avvia la **Ricerca smart** in **Impostazioni > Cartelle** e disattiva **Mostra solo i giochi installati**. L'elenco completo è in [Risoluzione dei problemi](troubleshooting.md#a-game-is-missing).

### Un gioco mostra «Nessun obiettivo» {#a-game-shows-no-achievements}
Il gioco non ha obiettivi. Resta nella libreria, il suo tempo di gioco viene contato ed è escluso dalle statistiche di completamento. L'impostazione **Etichetta «Nessun obiettivo»** in **Impostazioni > Aspetto > Riquadri della libreria** scrive queste parole sul riquadro o lo lascia vuoto.

### Un gioco mostra 0% anche se ho sbloccato obiettivi {#a-game-shows-0-although-i-have-unlocked-achievements}
AW Next trova l'elenco degli obiettivi ma nessun file di sblocco. Apri il pannello [Game Health](game-health.md) del gioco: indica il pezzo mancante e propone le riparazioni adatte.

### Un gioco aggiunto a mano dice «Solo tempo di gioco» {#a-game-i-added-by-hand-says-playtime-only}
AW Next conta il suo tempo di gioco, ma niente su questo PC registra ancora i suoi obiettivi. Applica un fix emulatore, oppure aggiungi la cartella dove il gioco salva i suoi obiettivi. Vedi [Game Health](game-health.md#the-states).

### Una cartella di repack o «QuickSFV» compare come gioco {#a-repack-folder-or-quicksfv-shows-up-as-a-game}
Le versioni precedenti scambiavano per giochi gli installer e gli strumenti dei repack. AW Next ora li salta. Nascondi o rimuovi una volta le vecchie voci; non tornano.

### Un gioco aggiunto a Steam con LuaTools o SteamTools non mostra obiettivi {#a-game-i-added-to-steam-with-luatools-or-steamtools-shows-no-achievements}
Avvialo da Steam e sblocca qualcosa: Steam registra l'obiettivo, e AW Next lo legge qualunque sia l'impostazione di Steam in **Impostazioni > Sorgente**. Anche i giochi GreenLuma vengono letti: con i giochi Steam disattivati, possono restare nascosti solo quelli posseduti dal tuo account Steam collegato.

### Perché lo stesso gioco compare due volte? {#why-does-the-same-game-appear-twice}
L'hanno trovato due sorgenti. **Unisci duplicati** in **Impostazioni > Generale** le riunisce. Se una voce è una vecchia cartella di salvataggio, rimuovila (i giochi rimossi sono elencati in fondo a **Impostazioni > Generale**).

### Un aggiornamento del gioco ha aggiunto obiettivi che non vedo {#a-game-update-added-achievements-and-i-do-not-see-them}
Un elenco si ricontrolla ogni 3 giorni. Per controllare ora, usa **Impostazioni > Avanzate > Riverifica elenchi obiettivi**.

### Un gioco è stato associato alla versione Steam sbagliata {#a-game-was-matched-to-the-wrong-steam-release}
Fai clic destro e scegli **Imposta AppID manualmente…**. Vedi [Impostare a mano l'AppID di un gioco](advanced.md#set-a-games-appid-by-hand).

## Notifiche {#notifications}

### Non compare nulla quando sblocco qualcosa {#nothing-appears-when-i-unlock-something}
Inizia dalla riga Notifiche del pannello [Game Health](game-health.md) del gioco, poi segui [Se un test o un obiettivo non compare](notifications.md#if-a-test-or-unlock-does-not-appear).

### Il popup dell'overlay non compare in un gioco preciso {#the-overlay-popup-does-not-show-in-one-particular-game}
Probabilmente il gioco è a schermo intero esclusivo, dove il popup non può essere disegnato. In **Automatico**, AW Next mostra invece una notifica di Windows. Se non passa nulla, metti il gioco in finestra senza bordi. Vedi [come decide Automatico](notifications.md#how-automatic-decides).

### Le notifiche sono nascoste mentre gioco {#notifications-are-hidden-while-i-play}
È il Non disturbare di Windows. Attiva **Notifiche prioritarie** e accetta la richiesta di Windows. Vedi [Notifiche prioritarie di Windows](notifications.md#priority-windows-notifications).

### Posso cambiare l'aspetto del popup o condividere un design? {#can-i-change-how-the-popup-looks-or-share-a-design}
Sì. Dieci preset sono inclusi, la scheda **Preset notifiche** crea i tuoi, e ogni preset si esporta in un unico file `.awpreset`. Vedi [Preset notifiche](presets.md).

### Posso mostrare gli obiettivi in diretta? {#can-i-put-unlocks-on-my-stream}
Sì, con una sorgente browser in OBS. L'indirizzo è in **Impostazioni > Catture > Sorgente browser OBS**. Vedi [Mostrare gli obiettivi in diretta (OBS)](notifications.md#show-unlocks-on-stream-obs).

### L'overlay e il popup sono la stessa cosa? {#is-the-overlay-the-same-thing-as-the-popup}
No. Il popup annuncia un obiettivo. L'**overlay** è l'elenco completo degli obiettivi che apri con `Ctrl+Shift+K` mentre un gioco è in esecuzione. Vedi la [guida dell'overlay](overlay.md).

### Su Linux, Ctrl+Shift+K non fa nulla nel mio gioco {#on-linux-ctrlshiftk-does-nothing-in-my-game}
Su Wayland, AW Next non vede i tasti premuti in un gioco Wayland nativo. Assegna un tasto, nelle impostazioni della tastiera del tuo desktop, a `/home/you/.local/bin/achievement-watcher --toggle-overlay`, con il tuo nome utente al posto di `you`. Vedi [Scorciatoia dell'overlay](linux.md#overlay-shortcut).

## Sicurezza e dati {#safety-and-data}

### AW Next modifica i miei giochi o invia qualcosa fuori dal mio PC? {#does-aw-next-modify-my-games-or-send-anything-off-my-pc}
Leggere gli obiettivi non cambia nulla. Gli strumenti di riparazione (il menu del clic destro **Emulatore e strumenti** di un gioco e le schede degli emulatori nelle Impostazioni) scrivono nella cartella di un gioco, sempre dopo la tua conferma e con un backup; la riparazione automatica è disattivata per impostazione predefinita. Usali solo con giochi che possiedi. A parte le ricerche di dati e gli account che colleghi, nulla lascia questo PC. Vedi [Cosa lascia questo PC](README.md#what-leaves-this-pc).

### Il mio antivirus ha segnalato o eliminato un file {#my-antivirus-flagged-or-removed-a-file}
Quasi certamente è l'emulatore di Steam o un loader Ubisoft, e un falso positivo: questi file prendono il posto di Steam o di Ubisoft Connect, proprio ciò che gli antivirus sorvegliano. Vengono scritti solo se avvii una riparazione, apri la scheda Ubisoft o attivi la riparazione automatica. Il proxy degli obiettivi Ubisoft, che configuri tu, è lo stesso caso. Consenti il file, oppure escludi `%APPDATA%\Achievement Watcher Next\cache`. Non spegnere mai la protezione. Vedi [Risoluzione dei problemi → Antivirus](troubleshooting.md#antivirus-or-smartscreen-warning).

### Windows SmartScreen avverte sul programma di installazione {#windows-smartscreen-warns-about-the-installer}
Le release sono firmate con il certificato del progetto invece che con uno commerciale, quindi SmartScreen può chiederti di confermare. Non devi mai installare quel certificato, e l'aggiornamento integrato installa solo file firmati con esso. Scarica solo dalla [pagina ufficiale delle release](https://github.com/Shirowwww/Achievement-Watcher-Next/releases). Per controllare tu stesso un programma di installazione, esegui `Get-FileHash <installer> -Algorithm SHA256` e apri `https://www.virustotal.com/gui/file/<hash>`. La release attuale è
[3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195).
Vedi [Risoluzione dei problemi → Controllare una release da sé](troubleshooting.md#checking-a-release-yourself).

### Su Linux, perché compare una richiesta del portachiavi? {#on-linux-why-does-a-keyring-prompt-appear}
AW Next cifra i tuoi accessi con il portachiavi del desktop. Con l'accesso automatico il portachiavi resta bloccato, quindi il desktop ti chiede di sbloccarlo. Annullare non è un problema: l'app continua a funzionare e chiede di nuovo al prossimo avvio. Vedi [Richiesta del portachiavi](linux.md#keyring-prompt).

### Dove sono i miei dati, e un aggiornamento li cancella? {#where-is-my-data-and-does-updating-lose-it}
Tutto è in `%APPDATA%\Achievement Watcher Next` (`~/.config/Achievement Watcher Next` su Linux), e aggiornare lo conserva. Il primo avvio importa anche una vecchia cartella di Achievement Watcher senza modificarla. Gli aggiornamenti scaricano solo ciò che è cambiato. Vedi [Aggiornamenti e dati esistenti](getting-started.md#updates-and-existing-data).

### Posso avere una correzione prima della prossima release? {#can-i-get-a-fix-before-the-next-release}
Sì, con una build nightly, pubblicata nella pagina delle release di GitHub e nel canale #nightly su Discord. Le nightly sono più recenti ma meno testate. Scegli **Impostazioni > Generale > Canale di aggiornamento > Nightly**, e torna a **Stabile** quando vuoi. Vedi [Build nightly](getting-started.md#nightly-builds).

### Come passo a un nuovo PC, o faccio il backup della mia configurazione? {#how-do-i-move-to-a-new-pc-or-back-up-my-setup}
**Impostazioni > Avanzate > Backup del profilo > Esporta profilo…** salva impostazioni, scelte della libreria, preset, temi, copertine e tempo di gioco in un unico file `.awbackup`. Sul nuovo PC, scegli **Ripristina profilo…**; si applica al prossimo avvio. Gli accessi non vengono salvati, quindi ricollega i tuoi account. Attiva **Includi i salvataggi emulatore** prima di esportare per portare con te anche gli obiettivi e i salvataggi dei tuoi giochi emulati. Vedi [Backup del profilo](advanced.md#profile-backup).

### Esiste una versione portable? {#is-there-a-portable-version}
Sì. Lo ZIP portable tiene l'app e i suoi dati in un'unica cartella. Quando esce una nuova versione, apre la pagina della release invece di installarla; estrai il nuovo archivio sopra la vecchia cartella e i tuoi dati restano.

### Come chiudo del tutto? {#how-do-i-quit-completely}
Chiudendo la finestra, AW Next resta nell'area di notifica perché il monitoraggio continui. Esci dal menu dell'icona.

## Il progetto {#the-project}

### Funziona con i giochi Goldberg, GBE Fork e CODEX? {#does-it-work-with-goldberg-gbe-fork-and-codex-games}
Sì. AW Next legge i file scritti da Goldberg, GBE Fork, CODEX, RUNE e CPY, e sa installare e riparare GBE Fork per un gioco. Vedi [Sorgenti compatibili](sources.md) e [Configurazione Goldberg e GBE Fork](emulator-setup.md).

### È la stessa app dell'Achievement Watcher di Xan105? {#is-this-the-same-app-as-xan105s-achievement-watcher}
Ne è la continuazione, dopo il ramo 2.x di darktakayanagi, con un runtime attuale, supporto a Linux, più sorgenti e un rapporto sullo stato di ogni gioco con riparazioni guidate. Vedi il [Confronto](comparison.md).

### Può procurarmi giochi, chiavi o account? {#can-it-get-me-games-keys-or-accounts}
No, e nemmeno il tracker delle issue può aiutare in questo. AW Next non contiene file di gioco e non aggira i controlli di proprietà online.

### Ho trovato un bug o ho un'idea {#i-found-a-bug-or-have-an-idea}
[Apri una issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) con la versione dell'app, la tua versione di Windows (o distribuzione Linux e desktop), la sorgente coinvolta e i log. Segnala un problema di sicurezza in privato tramite la [politica di sicurezza](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md). Per le domande, chiedi sul [server Discord](https://discord.gg/DjTMrDsXTh).

---

**Ancora bloccato?** [Risoluzione dei problemi](troubleshooting.md) passa in rassegna ogni problema in ordine.

<div align="center">

[← Documentazione](README.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
