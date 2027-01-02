---
title: "Sorgenti compatibili"
description: "Tutte le sorgenti di giochi che Achievement Watcher Next legge - Steam, GOG, Epic, Ubisoft, EA, Xbox PC, emulatori e RetroAchievements - e di che cosa ha bisogno ciascuna."
---

# Sorgenti compatibili

Una **sorgente** è un punto da cui AW Next legge gli obiettivi: un launcher, il file di salvataggio di un emulatore di Steam, un emulatore di console o un porting per PC. Ognuna ha il suo interruttore:

- **Impostazioni > Sorgente**: le piattaforme ufficiali, i salvataggi compatibili con Steam e la memoria della libreria.
- **Impostazioni > Console e porting**: emulatori di console, RetroAchievements, port ricompilati, correzioni e porting per PC.
- **Impostazioni > Account**: tutti gli accessi facoltativi (vedi [Account collegati](#connected-accounts)).

Non servono né una chiave Steam Web API né un account. Dopo aver attivato una sorgente, aggiorna la libreria.

<div align="center">
<picture><source srcset="../assets/shot/sources-panel-800.webp 800w, ../assets/shot/sources-panel-1280.webp 1280w, ../assets/shot/sources-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/sources-panel.png" width="720" height="528" alt="Impostazioni - Sorgenti dei giochi"></picture><br>
<sub>Ogni sorgente ha il suo interruttore; lo scudo indica le piattaforme ufficiali</sub>
</div>

## Librerie delle piattaforme ufficiali {#official-platform-libraries}

Leggono i dati del launcher stesso e hanno uno scudo in **Impostazioni > Sorgente**. Ogni riga indica anche se il suo account è collegato, con un collegamento a **Impostazioni > Account**.

| Sorgente | Cosa legge AW Next | Cosa serve |
|---|---|---|
| **Steam** | I tuoi giochi e obiettivi, dai file di Steam su questo PC | Steam installato |
| **GOG Galaxy** | I dati locali di Galaxy, i vecchi salvataggi GOG e UniverseLAN | GOG Galaxy installato, o un gioco con UniverseLAN |
| **Ubisoft Connect** | I dati locali di Ubisoft Connect e i vecchi salvataggi Uplay; con un account, i tuoi giochi Ubisoft | Ubisoft Connect installato, o un account |
| **Epic Games** | I giochi installati; con un account, tutta la libreria e i suoi obiettivi | Il launcher Epic Games, o un account |
| **Xbox PC** | I giochi Game Pass e Microsoft Store installati; con un account, la libreria e i suoi obiettivi | L'app Xbox, o un account |
| **EA Desktop** | I giochi avviati dall'app EA, dal suo registro locale; con un account, i tuoi giochi EA | L'app EA, o un account |
| **Rockstar Games Launcher** | I giochi che ha installato; con un account, quali obiettivi hai sbloccato e i giochi a cui hai giocato qui e che hai disinstallato | Il launcher; un account per gli obiettivi |

**Steam**, **Epic Games** e **Xbox PC** offrono **Nessuno**, **Installati** (i giochi su questo PC) o **Posseduti** (tutto quello che l'account possiede, che richiede l'account). **GOG Galaxy** offre **Nessuno**, **Installati** o **Giocati**, che tiene anche i giochi disinstallati.

> [!NOTE]
> Gli obiettivi di Steam vengono letti dai file di Steam su questo PC, quindi un profilo privato funziona per ogni gioco giocato qui, e un riquadro si aggiorna appena Steam registra un obiettivo. I giochi aggiunti con LuaTools o SteamTools vengono letti anche con **Steam** su **Nessuno**. Attiva **Giochi del client Steam** in Notifiche se vuoi anche il popup di AW Next per loro (vedi [Notifiche](notifications.md#games-steam-runs)).

> [!NOTE]
> Senza account, **EA Desktop** mostra un gioco dopo il suo primo avvio dall'app EA, e i giochi del **Rockstar Games Launcher** mostrano tutti gli obiettivi bloccati.

### Account collegati {#connected-accounts}

**Impostazioni > Account** raccoglie tutti gli accessi. Sono tutti facoltativi, ognuno aggiunge ciò che questo PC non vede da solo, e ogni sessione viene salvata cifrata su questo PC. Una libreria collegata segue l'account da sola, dopo ogni avvio e ogni 6 ore; **Aggiorna ora** la recupera subito.

| Account | Cosa aggiunge il collegamento |
|---|---|
| **Steam** | Con la sorgente Steam su **Posseduti**: **Aggiungi i giochi che possiedi** e **Aggiungi i giochi condivisi con te tramite Steam Family** (disattivati per impostazione predefinita, perché allungano molto la prima scansione). La prima riporta anche i giochi in cui hai sbloccato obiettivi e che non hai più. Un gioco di cui non c'è nulla di leggibile su questo PC viene letto dal tuo profilo Steam, i cui dettagli di gioco devono essere pubblici. **Nascondi i giochi che non sono più nella tua libreria Steam** toglie gli avanzi. L'accesso avviene sulla pagina di Valve. |
| **Epic Games** | I tuoi obiettivi sbloccati e, con **Posseduti**, tutta la libreria. Nomi, descrizioni e rarità dei giochi installati funzionano senza account. |
| **Xbox PC** | Obiettivi e rarità da Xbox Network e, con **Posseduti**, i giochi giocati solo altrove. |
| **PlayStation** | I tuoi giochi e trofei PlayStation, con la percentuale di Sony per ogni trofeo. L'accesso dura settimane e si rinnova da solo. Puoi anche aggiungere per nome un gioco che non possiedi. Un gioco di un altro negozio uscito anche su PlayStation mostra il suo vero platino (vedi la [modalità trofei](notifications.md#trophy-mode)). |
| **EA** | Gli obiettivi dei giochi EA del tuo account, compresi quelli che l'app EA non registra su questo PC. |
| **Ubisoft** | I giochi del tuo account Ubisoft, installati su questo PC o no, con i loro obiettivi e le date di sblocco; ciò che Ubisoft Connect registra su questo PC ha ancora la precedenza. AW Next apre la pagina di accesso di Ubisoft e non vede mai la tua password. Spunta lì **Remember me**, altrimenti l'accesso dura solo circa tre ore. La libreria viene scaricata di nuovo a una scansione quando ha 6 ore. |
| **Rockstar Games** | Quali obiettivi hai sbloccato, e quando, nei giochi installati dal Rockstar Games Launcher. Un gioco la cui lista manca in `Documents\Rockstar Games\Social Club\Titles` resta tutto bloccato. |
| **RetroAchievements** | I tuoi giochi su emulatore. Vedi [RetroAchievements](#retroachievements). |

La stessa scheda ha altre tre schede:

- **Account Steam principale**: con più account Steam su questo PC, mostrare solo gli obiettivi di uno.
- **Librerie Steam**: ogni cartella di libreria Steam di questo PC. Disattivane una per escluderne i giochi, per esempio un disco usato solo come archivio.
- **Importa da una PS3 o PS4**: per una console con jailbreak sulla tua rete di casa, quando non puoi accedere al PSN. Inserisci l'indirizzo IP della console, premi **Trova gli account**, scegline uno e poi **Importa trofei**. I file dei trofei vengono letti via FTP e sulla console non viene mai scritto nulla. La porta FTP è 21 su PS3 e 2121 su PS4, a meno che tu non l'abbia cambiata.

Un riquadro porta un piccolo badge con ciò che l'account ha detto ad AW Next: acquistato su quel negozio, condiviso tramite Steam Family o non più nella tua libreria.

## Salvataggi compatibili con Steam {#steam-compatible-saves}

AW Next legge i file che scrivono gli emulatori di Steam: **Goldberg** e **GBE Fork** (che AW Next sa anche installare e riparare), **GreenLuma**, **LumaPlay**, **SmartSteamEmu**, **CreamAPI**, gli emulatori di **Nemirtingas** e release della scena come **CODEX**, **RUNE** e **CPY**. Se un gioco salva in un posto insolito, aggiungi la sua cartella in **Impostazioni > Cartelle**.

<div align="center">
<picture><source srcset="../assets/shot/folders-panel-800.webp 800w, ../assets/shot/folders-panel-1280.webp 1280w, ../assets/shot/folders-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/folders-panel.png" width="720" height="528" alt="Impostazioni - Cartelle" loading="lazy" decoding="async"></picture><br>
<sub>Le cartelle che AW Next controlla da solo e quelle che aggiungi tu: i salvataggi di un gioco o un'intera libreria</sub>
</div>

Una copia portable CODEX, RUNE o CPY tiene i salvataggi nella cartella del gioco: aggiungi quella cartella e il gioco viene trovato, anche prima del primo obiettivo (compare allo 0%). Puoi anche aggiungere un'intera libreria di giochi.

Quando una cartella non si può usare, AW Next spiega perché: non contiene file di obiettivi leggibili, niente che riguardi gli obiettivi, oppure una release dell'**app EA**, i cui obiettivi stanno sull'account EA e arrivano dalla sorgente EA.

Cinque casi hanno una gestione a parte:

- **Goldberg SocialClub**: la variante Rockstar, con il suo interruttore. Elenca anche GTA IV Complete Edition di Razor1911, che non registra obiettivi; Game Health propone di passarlo a GBE Fork.
- **Red Dead Redemption 1 e 2**: una copia offline non registra obiettivi, nemmeno con un emulatore Steam. Una mod li scrive dove AW Next li legge. Per [Red Dead Redemption 2](https://www.nexusmods.com/reddeadredemption2/mods/6054), carica il salvataggio e premi F5 nel gioco: recupera anche quello che avevi già fatto. Quella per [Red Dead Redemption](https://www.nexusmods.com/reddeadredemption/mods/555) funziona da sola, ma conta solo gli obiettivi ottenuti dopo l'installazione, e non l'abbiamo provata di persona.
- **anadius (EA)**: gli obiettivi dell'emulatore EA di anadius vengono letti senza configurazione e associati agli obiettivi Steam del gioco. Un gioco non più in vendita su Steam non viene trovato.
- **RUNE Ubisoft Connect**: viene trovato senza aggiungere cartelle e segue l'interruttore **RUNE (Uplay R2)**.
- **Uplay R2**: giochi Ubisoft che usano il loader Goldberg Uplay. I loro strumenti sono in **Impostazioni > Ubisoft / Uplay R1/R2**; vedi [Configurazione di Uplay R2](uplay-r2.md).

Se uno di questi giochi non mostra obiettivi, il suo pannello **Game Health** indica il pezzo mancante. Vedi [Game Health](game-health.md) e [Configurazione Goldberg / GBE](emulator-setup.md).

## Emulatori di console {#console-emulators}

Questi interruttori sono in **Impostazioni > Console e porting**, sotto **Emulatori**. Ogni riga indica quanti giochi ha trovato.

<div align="center">
<picture><source srcset="../assets/shot/consoles-ports-panel-800.webp 800w, ../assets/shot/consoles-ports-panel-1280.webp 1280w, ../assets/shot/consoles-ports-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/consoles-ports-panel.png" width="720" height="528" alt="Impostazioni, Console e porting: gli interruttori di RPCS3, shadPS4, KytyPS5 e Xenia, ciascuno con il numero di giochi trovati" loading="lazy" decoding="async"></picture><br>
<sub>Attiva gli emulatori che usi; ogni riga conta i giochi che ha trovato</sub>
</div>

| Emulatore | Console | File dei trofei / obiettivi |
|---|---|---|
| **RPCS3** | PlayStation 3 | `TROPUSR.DAT` accanto all'elenco dei trofei |
| **ShadPS4** | PlayStation 4 | `TROP*.XML` nella sua cartella `game_data` |
| **KytyPS5** | PlayStation 5 | `_Trophies` accanto all'emulatore |
| **Xenia** | Xbox 360 | I file `.gpd` del profilo |

Gli obiettivi vengono annunciati in diretta. AW Next segue le impostazioni di ogni emulatore quando sposta i suoi dati (un disco RPCS3 rimappato, lo `storage_root` di Xenia, le cartelle dei giochi del launcher KytyPS5), quindi una cartella di dati spostata si può anche aggiungere direttamente in **Impostazioni > Cartelle**. Per KytyPS5 conta solo l'utente con cui gira il gioco.

Mentre RPCS3 è in esecuzione, la scorciatoia dell'[overlay](overlay.md) apre il gioco in corso.

## RetroAchievements {#retroachievements}

I giochi di un emulatore collegato a RetroAchievements arrivano dal tuo account. Attiva l'interruttore **RetroAchievements** in **Impostazioni > Console e porting**, poi inserisci il tuo nome utente e la **Chiave Web API** di retroachievements.org/settings in **Impostazioni > Account**.

<div align="center">
<picture><source srcset="../assets/shot/retroachievements-panel-800.webp 800w, ../assets/shot/retroachievements-panel-1280.webp 1280w, ../assets/shot/retroachievements-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/retroachievements-panel.png" width="720" height="528" alt="Impostazioni, Sorgenti: l'interruttore RetroAchievements sopra le schede degli account" loading="lazy" decoding="async"></picture><br>
<sub>La scheda dell'account RetroAchievements</sub>
</div>

Ogni gioco a cui hai giocato arriva da solo, con date di sblocco, punti e rarità. I nuovi obiettivi compaiono in pochi secondi mentre è aperto un emulatore come RetroArch, DuckStation, PCSX2, PPSSPP o Dolphin, o mentre il gioco gira dall'eseguibile che gli hai assegnato in AW Next (una ricompilazione o un port per PC con RetroAchievements integrato), e in pochi minuti altrimenti.

Lascia RetroAchievements attivo nell'emulatore, perché è lui che invia i tuoi obiettivi. Per vedere solo il popup di AW Next, nascondi quello dell'emulatore: in RetroArch, **Settings > Achievements > Visibility > Unlock Notifications**. RetroBat riscrive `retroarch.cfg` a ogni avvio, quindi chiudi RetroBat e aggiungi questa riga a `RetroBat\emulationstation\.emulationstation\es_settings.cfg`:

```xml
<string name="global.retroarch.cheevos_visibility_unlock" value="false" />
```

Usa `cheevos_visibility_mastery` allo stesso modo per il popup di padronanza.

## Port ricompilati e altre sorgenti {#recompiled-ports-and-other-sources}

La maggior parte la trova la **Ricerca smart** nelle tue librerie di giochi, spesso prima del primo obiettivo. Altrimenti aggiungi la cartella in **Impostazioni > Cartelle**.

| Sorgente | Interruttore | Cosa copre |
|---|---|---|
| **Giochi Xbox 360 ricompilati per PC** | **Xbox 360 Recomp** | Port ReXGlue e XEXRecomp e simili, come Sonic Unleashed, Blue Dragon, Lost Odyssey, Fable II, Forza Motorsport 4 o Saints Row (ne vengono riconosciuti più di ottanta). L'elenco viene dai file del gioco, la rarità da Exophase. I giochi XEXRecomp scrivono gli obiettivi in una cartella `hdd` accanto al gioco: la **Ricerca smart** li individua, oppure aggiungi la cartella del gioco in **Impostazioni > Cartelle**. |
| **Profilo di console Xbox 360** | **Xenia** | Il profilo di una Xbox 360 modificata (RGH o JTAG) con Aurora. In **Impostazioni > Console e porting > Importa da una Xbox 360**, attiva il server FTP di Aurora, inserisci l'indirizzo IP della console, premi **Trova i profili** e poi **Importa obiettivi** (l'accesso FTP predefinito di Aurora è xboxftp / xboxftp). Il profilo viene copiato nella cartella di AW Next e sulla console non viene scritto nulla. Importa di nuovo dopo aver giocato per avere i nuovi obiettivi. Funziona anche un profilo copiato a mano: il file con l'id del profilo come nome in `Hdd1:\Content\<profile id>\FFFE07D1\00010000\`, di cui aggiungi la cartella in **Impostazioni > Cartelle**. |
| **Nintendo Switch modificata** | **TrophyNX / Greeny** | I giochi seguiti sulla console da [TrophyNX](https://github.com/Imp3r1us/TrophyNX) o [Greeny](https://github.com/JhondyDario/Greeny). Aggiungi la scheda SD, o una copia della sua cartella `switch/TrophyNX` o `config/greeny`, in **Impostazioni > Cartelle**, oppure copiale dalla rete di casa con **Impostazioni > Console e porting > Importa da una Nintendo Switch**. Non viene scritto nulla sulla scheda né sulla console. Un gioco seguito da entrambi appare come due schede. |
| **Giochi PS4 portati su PC** | **PS4 Recomp** | Bloodborne, la raccolta Uncharted, God of War III Remastered, MediEvil, Ratchet & Clank (ReCasted), Crash Team Racing Nitro-Fueled e molti altri, compresi i porting installati con Quiver Launcher. L'elenco dei trofei viene dal dump del gioco originale indicato dal porting. |
| **Giochi PS3 portati su PC** | **PS3 Recomp** | Porting ps3recomp e RACiT, e porting di RecompLauncher come Vajra (*Asura's Wrath*), e i porting che salvano i trofei in `userdata/trophies`, come God of War Collection PC (una scheda per gioco). L'elenco dei trofei viene dalla tua copia del gioco (cartella `PS3_GAME` o `.iso` decifrata). |
| **Giochi PS5 portati su PC** | **PS5 Recomp** | Porting AnyPS5 e AnyKyty come Astro's Playroom (PlayroomNative) e Astro Bot (AstroHybrid). Scrivono gli obiettivi in una cartella `_trophy` accanto alla cartella `app0` del gioco, e l'elenco dei trofei viene dal gioco stesso. La **Ricerca smart** individua questi porting, oppure aggiungi la cartella del porting in **Impostazioni > Cartelle**. Demon's Souls PC per ora non registra trofei, quindi non compare. |
| **Dead Space 2 MarkerPatch, Alice: Madness Returns MadnessPatch** | **Correzioni e port di giochi**, **MadnessPatch** | Una copia Steam con la mod viene trovata da sola. Non viene letto nulla finché `AchievementSupport` della mod è disattivato. |
| **Porting per PC** | **PC Ports** | *Link's Awakening DX HD* (LADXHD Updated) e port ricompilati come *Twilight Princess* (Dusklight), *Super Mario 64* (Ghostship), *Diddy Kong Racing* (DKR-R), *Super Mario Bros. Remastered*, *Super Mario Sunshine* (SMS Launcher), *inFAMOUS Second Son* (ISS-Port), *inFAMOUS First Light* (IFL-Port), *Shadow of the Colossus* (SOTC-Port), *The Last Guardian* (TLG-Port), *Demon's Souls* (Regaliant), *Super Mario All-Stars*, *Road Rash 64 Recompiled*, *F-Zero X* (G-Diffuser) e *Pikmin* 1 e 2 (Open Nectar), *Breath of the Wild* (Savage Wind), *Super Mario Galaxy* 1 e 2 (SuperNova e Nebula). Ghostship, Super Mario All-Stars, G-Diffuser e Open Nectar salvano accanto al gioco: aggiungi la loro cartella o lascia che la Ricerca smart li trovi. I giochi Switch ricompilati per PC, come *Tears of the Kingdom* e *Super Mario Odyssey*, mostrano l'elenco degli obiettivi di [TrophyNX](https://github.com/Imp3r1us/TrophyNX), letto dal loro salvataggio. Se un port ha anche obiettivi propri, fai clic destro sul gioco e scegli quali mostrare in **Impostazioni di gioco > Elenco degli obiettivi**. |
| **Games for Windows LIVE** | **XLiveLessNess** (in Sorgente) | Installazioni XLiveLessNess, DLC compresi. |
| **FINAL FANTASY VII (2013)** | nessuno | Trovato da solo in Documents. |
| **Ricorda obiettivi visti** | **Memoria della libreria** | Tiene un gioco nell'elenco quando il suo salvataggio non c'è più, con gli obiettivi che AW Next ha visto. |
| **Giochi aggiunti a mano** | nessuno | Un gioco aggiunto con titolo ed eseguibile. Vedi [Strumenti avanzati](advanced.md#add-a-game-manually). |

## Elenchi di un programma esterno {#lists-from-a-companion-program}

Per gli autori di strumenti che seguono un gioco che AW Next non sa leggere. Scrivi gli sblocchi come fa RUNE, in una cartella con un numero scelto da te, per esempio `C:\Users\Public\Documents\Steam\RUNE\1201707`, e metti accanto l'elenco degli obiettivi in `aw-achievements.json`. AW Next mostra il gioco e annuncia i suoi sblocchi.

`aw-achievements.json`, poi `achievements.ini`:

```json
{
  "name": "My Game",
  "appid": "1201707",
  "img": { "header": "https://example.com/header.jpg", "background": "", "portrait": "", "icon": "art/icon.png" },
  "achievement": {
    "list": [
      { "name": "first_steps", "displayName": "First steps", "description": "Leave the cave", "hidden": 0, "icon": "art/first.png", "type": "B" }
    ]
  }
}
```

```ini
[first_steps]
Achieved=1
UnlockTime=1766300000
```

`name`, `appid` (lo stesso numero della cartella) e almeno un obiettivo sono obbligatori. Ogni `name` dell'elenco corrisponde a una sezione di `achievements.ini`. `type` è facoltativo: P, G, S o B per platino, oro, argento o bronzo. Le immagini sono indirizzi web o file di quella cartella. AW Next non modifica mai l'elenco e non cerca mai il numero su Steam.

## Metadati di Steam senza chiave API {#steam-metadata-without-an-api-key}

AW Next non ha bisogno né di una chiave Steam Web API né di un account Steam per gli elenchi degli obiettivi. Arrivano da fonti pubbliche (prima l'endpoint pubblico di Steam, poi la pagina della Steam Community, poi SteamHunters), nella tua lingua, e vengono salvati in `%APPDATA%\Achievement Watcher Next\steam_cache\schema`, quindi i giochi già visti funzionano offline.

Un obiettivo ritirato dallo sviluppatore conta solo se l'hai ottenuto, come su Steam. Gli obiettivi dei DLC mostrano il nome del loro DLC sotto il titolo.

Un aggiornamento di un gioco può aggiungere obiettivi senza avvisare, quindi un elenco salvato si ricontrolla ogni 3 giorni. Per controllare subito, usa **Impostazioni > Avanzate > Riverifica elenchi obiettivi**. **Aggiornamenti automatici dei dati sugli obiettivi**, nello stesso punto, spegne il controllo automatico; il pulsante funziona comunque.

## Le sorgenti che non vedi {#sources-you-do-not-see}

In modalità **Semplice**, **Impostazioni > Sorgente** nasconde alcune righe poco usate (GreenLuma, LumaPlay, gli emulatori di Nemirtingas, Goldberg SocialClub) finché nessun gioco della tua libreria viene da loro. Tornano appena servono, e **Avanzato** le mostra sempre tutte.

---

*Configurazione per sorgente: [Goldberg / GBE](emulator-setup.md) · [Uplay R2](uplay-r2.md) · [Game Health](game-health.md)*

<div align="center">

[← Documentazione](README.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
