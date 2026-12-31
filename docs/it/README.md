---
title: "Documentazione"
description: "Guide per installare, configurare e riparare Achievement Watcher Next: sorgenti, notifiche, preset, overlay e risoluzione dei problemi."
permalink: /it/README.html
---

<div align="center">

# Documentazione di AW Next

Guide per la configurazione, l'uso quotidiano e la manutenzione.

[Home](../index.html) · [Scarica](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest) · [Galleria dei preset](../gallery/) · [Galleria dei temi](../gallery/themes/) · [Registro delle modifiche](../changelog.md) · [Sicurezza](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md) · [Segnala un problema](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) · [Discord](https://discord.gg/DjTMrDsXTh)

<picture><source srcset="../assets/shot/home-800.webp 800w, ../assets/shot/home-1280.webp 1280w, ../assets/shot/home-1920.webp 1920w, ../assets/shot/home.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/home.png" width="800" height="493" alt="La libreria di AW Next"></picture>

</div>

## Da dove iniziare {#start-here}

Leggi in ordine o vai a ciò che ti serve. Ogni pagina finisce con un collegamento alla successiva.

| # | Guida | Cosa copre |
|---|---|---|
| 1 | [Per iniziare](getting-started.md) | Installazione, primo avvio, Semplice e Avanzato, trovare i giochi, aggiornamenti |
| 2 | [Sorgenti compatibili](sources.md) | Ogni sorgente che AW Next legge, gli account e cosa serve a ognuna |
| 3 | [Notifiche](notifications.md) | Come compaiono gli obiettivi, suoni, posizione, screenshot |
| 4 | [Preset notifiche](presets.md) | L'aspetto del popup, crearne uno tuo, condividere file `.awpreset` |
| 5 | [Overlay](overlay.md) | L'elenco degli obiettivi in gioco: ricerca, filtri, rarità |
| 6 | [Controller](controller.md) | Usare l'app e l'overlay con un gamepad |
| 7 | [Game Health](game-health.md) | Il rapporto su ogni gioco e le sue riparazioni guidate |
| 8 | [Risoluzione dei problemi](troubleshooting.md) | Giochi mancanti, avanzamento, notifiche e tempo di gioco |

## Quando ti serve {#when-you-need-it}

| Guida | Cosa copre |
|---|---|
| [FAQ](faq.md) | Risposte brevi alle domande più comuni |
| [Linux e Steam Deck](linux.md) | L'AppImage, i desktop, la scorciatoia dell'overlay, Steam, Proton e i launcher |
| [Strumenti avanzati](advanced.md) | Manutenzione, svuotare le cache, ripristini, giochi manuali, diagnostica |
| [Configurazione Goldberg / GBE](emulator-setup.md) | Controllare o riparare un gioco Steam emulato |
| [Configurazione di Uplay, R1 e R2](uplay-r2.md) | Lo stesso per i giochi Ubisoft |
| [Popup per GOG, Ubisoft, EA e Xbox](../store-achievement-popups.md) | Popup per i giochi degli store diversi da Steam, e cosa serve a ciascuno |
| [Estensione per Playnite](../playnite.md) | Obiettivi in Playnite per ogni gioco che AW Next segue |
| [Confronto](comparison.md) | In cosa AW Next differisce da Achievement Watcher 2.x e da Achievements |
| [Gallerie della community](community-galleries.md) | Preset e temi di altre persone, e condividere i tuoi |

Con l'app aperta, **Impostazioni > Aiuto** è il riferimento più rapido: usa la tua scorciatoia, il tuo controller e le tue impostazioni di notifica. **Impostazioni > Novità** elenca le modifiche di ogni versione.

## Riferimento per sviluppatori {#developer-reference}

Per chi contribuisce e per chi compila AW Next dal codice sorgente.

| Argomento | Riferimento |
|---|---|
| Contribuire, branch, test, stile dei commit | [CONTRIBUTING.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/CONTRIBUTING.md) |
| Ambiente di sviluppo, esecuzione, pacchettizzazione | [BUILD.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/BUILD.md) |
| Confini tra app, renderer e Watchdog; il contratto dei parser | [Architettura](../architecture.md) |
| Formati dei file Goldberg / GBE, rilevamento, regole di riparazione | [Riferimento Goldberg / GBE](../goldberg-gbe.md) |
| Come i giochi Uplay R1/R2 vengono identificati, riparati e letti | [Riferimento Uplay R1/R2](../uplay-reference.md) |
| Versioni, pubblicazione, CI, verifica degli aggiornamenti | [Flusso di rilascio](../RELEASE_WORKFLOW.md) |
| Programma di installazione, disinstallazione e aggiornamento | [Installazione, disinstallazione e aggiornamenti](../INSTALLER_AND_UPDATES.md) |
| Traduzione, formattazione Intl, instradamento dei link, il linter delle lingue | [Localizzazione](../localization.md) |
| File di lingua e parità delle chiavi | [app/locale/README.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/app/locale/README.md) |
| Il file di tema portabile e le sue versioni | [Formato .awtheme](../awtheme-format.md) |

## Dove sono i tuoi dati {#where-your-data-lives}

Tutto ciò che AW Next scrive è in **`%APPDATA%\Achievement Watcher Next`** (`~/.config/Achievement Watcher Next` su Linux, stessa struttura). I percorsi qui sotto partono da lì. Aggiornare conserva tutto.

| Cosa | Dove |
|---|---|
| Impostazioni, indici e database | `cfg\` (`options.ini` è il file delle impostazioni) |
| Log | `logs\` |
| Preset creati o importati, e le loro immagini | `presets\Users Presets\`, `presets\images\` |
| Suoni aggiunti | `sounds\` |
| Temi salvati o importati, e le loro immagini | `theme-packs\`, `theme-images\` |
| Un tema a foglio di stile messo da te | `themes\` |
| Backup degli obiettivi, anche quelli fatti prima di una riparazione GBE | `backups\achievements\`, `backups\gbe\` |
| Copertine e icone dei giochi | `covers\`, `gameIcons\` |
| Screenshot | `Pictures\Achievement Watcher Next` (o la cartella scelta) |
| Account collegati, cifrati | `steam_session.enc`, `epic_tokens.enc` e i file `*-auth.json` in `cfg\` |
| **Riscaricabile:** elenchi di obiettivi, icone e rarità | `steam_cache\`, `uplay_cache\` |
| **Riscaricabile:** strumenti e risultati delle scansioni delle cartelle | `cache\` (tranne `cache\uplayR2`, che contiene una DLL fornita da te) |
| Salvataggi GBE Fork (scritti dall'emulatore) | `%APPDATA%\GSE Saves` |
| Salvataggi Goldberg classici (idem) | `%APPDATA%\Goldberg SteamEmu Saves` |

**Impostazioni > Avanzate > Svuota cache** svuota le due righe «riscaricabile» e nient'altro. Copia le altre cartelle prima di reinstallare.

### Cosa lascia questo PC {#what-leaves-this-pc}

AW Next non ha statistiche d'uso, telemetria né un proprio account. Invia solo le richieste che gli servono e salva ogni risposta, così la libreria funziona offline.

| Chiede | A | Con |
|---|---|---|
| Elenchi di obiettivi, icone, rarità mondiale | Gli endpoint pubblici di Steam, la pagina della Steam Community, SteamHunters, Exophase | L'AppID di un gioco e la lingua dell'interfaccia |
| Copertine e loghi | Il CDN di Steam, SteamDB, SteamGridDB | L'AppID o il titolo di un gioco |
| Controllo e download degli aggiornamenti | Il feed delle release di GitHub | Nient'altro che la richiesta |
| Strumenti di riparazione, quando avvii una riparazione | I progetti GBE Fork, Steamless, API-bypass e CrakFiles | Nient'altro che la richiesta |
| La tua libreria e i tuoi obiettivi, **solo se colleghi un account** | Steam, Epic, Xbox Network, PlayStation Network, EA o Rockstar Games | La sessione dell'account; per gli obiettivi Steam, lo Steam ID pubblico |
| La tua libreria e i tuoi obiettivi RetroAchievements, **solo se lo colleghi** | retroachievements.org | Il tuo nome utente e la tua chiave Web API, salvati cifrati su questo PC |
| I trofei della tua PS3 o PS4, **solo se li importi** | La console, via FTP sulla tua rete di casa | Nulla lascia la tua rete |
| Preset e temi della community, **solo se apri la galleria o ci pubblichi** | Il servizio della galleria, `aw-gallery.shirow.dedyn.io` | La richiesta dell'elenco; un file solo quando premi Pubblica |

Nient'altro viene caricato: né la tua libreria, né il tempo di gioco, né le cartelle, né gli screenshot. La trasmissione locale facoltativa sulla porta 8082 ascolta solo su `127.0.0.1`, quindi possono leggerla solo i programmi di questo PC.

Questo sito non usa cookie. Conta le pagine viste con Cloudflare Web Analytics, che non usa cookie neanche lui, e carica tutto il resto dal proprio server. Le pagine della galleria prendono il loro elenco dal servizio della galleria qui sopra, e usano una copia salvata se non risponde.
