---
title: "Come si confronta AW Next"
description: "In cosa Achievement Watcher Next si differenzia da Achievement Watcher 2.x e dall'app Achievements, funzione per funzione."
---

# Come si confronta AW Next

Achievement Watcher Next prosegue [Achievement Watcher](https://github.com/xan105/Achievement-Watcher)
di Xan105, che non è più mantenuto. Questa pagina lo mette accanto agli altri strumenti che mostrano
gli obiettivi dei giochi sul tuo PC, emulati compresi. Ogni progetto è stato verificato sulla propria
pagina il 30 novembre 2026.

| | **AW Next** | [Achievements](https://github.com/PSerban93/Achievements) | [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier) | [Sentinel](https://github.com/RemakeCode/sentinel) | [Achievement Watcher](https://github.com/darktakayanagi/Achievement-Watcher) |
|---|:---:|:---:|:---:|:---:|:---:|
| Funziona su | Windows, Linux | Windows | Windows, Linux | Linux | Windows |
| Stato | Attivo (3.12.9) | Attivo (1.3.3) | Attivo (1.9.48) | Attivo (2.2.0) | Archiviato (ultima 2.0.32, gennaio 2026) |
| Prezzo, licenza | Gratis, LGPL-3.0 | Gratis, MIT | Gratis, nessuna licenza pubblicata | Gratis, MIT | Gratis, LGPL-3.0 |
| Steam | ✅ | ✅ | ✅ | ❌ | ✅ |
| GOG, Epic, Ubisoft, EA, Xbox PC | ✅ più Rockstar | ✅ | ❌ | ❌ | ⚠️ Versioni vecchie di alcuni |
| Salvataggi di emulatori Steam (Goldberg, GBE, CODEX, RUNE...) | ✅ | ✅ | ❌ | ⚠️ Goldberg/GSE, CODEX, RUNE, Uplay R2 | ✅ |
| Emulatori di console (RPCS3, ShadPS4, KytyPS5, Xenia) | ✅ | ✅ | ❌ | ❌ | ⚠️ RPCS3 |
| Porting ricompilati di giochi console | ✅ | ✅ | ❌ | ❌ | ❌ |
| RetroAchievements | ✅ | ✅ | ✅ | ❌ | ❌ |
| Ripara una configurazione di emulatore rotta | ✅ Stato dei giochi | ⚠️ Esegue gli script di Achievement Enabler | ❌ | ⚠️ Configurazione approssimativa | ❌ |
| Popup sopra il gioco | ✅ Sceglie da solo tra popup e notifica di Windows | ✅ | ✅ Non a schermo intero esclusivo | ✅ | ✅ |
| Creare e condividere popup | ✅ Editor e galleria | ✅ Temi e preset | ✅ Temi condivisibili | ❌ | ❌ |
| Screenshot allo sblocco | ✅ | ✅ | ✅ | ❌ | ✅ |
| Clip video allo sblocco | ✅ da 10 a 60 s | ✅ da 10 a 30 s | ❌ | ❌ | ❌ |
| Elenco degli obiettivi sopra il gioco | ✅ | ✅ | ⚠️ Una finestra per software di streaming | ⚠️ Nella modalità Gioco di Steam | ❌ |
| Controller | ✅ | ✅ | ❌ | ⚠️ Nella modalità Gioco di Steam | ❌ |
| Overlay per lo streaming (OBS) | ✅ Sorgente browser | ❌ | ✅ Finestra di streaming | ❌ | ⚠️ Websocket |
| Steam Deck | ⚠️ Plugin Decky, non ancora provato su un Deck reale | ❌ | ❌ | ✅ Plugin Decky | ❌ |

<sub>✅ supportato e documentato · ⚠️ in parte, o in un altro modo · ❌ assente, o non documentato dal
progetto. Versioni e funzioni vengono dal README e dalle release GitHub di ogni progetto al
30 novembre 2026; questi progetti cambiano in fretta, quindi un ❌ può essere superato.</sub>

## Note su ciascuno {#notes-on-each}

**Achievements** di PSerban93 legge quasi le stesse sorgenti di AW Next su Windows, registra clip e ha
il suo overlay, i suoi temi e i suoi backup. Parti di AW Next vengono da lì, sotto la sua licenza MIT
(vedi [NOTICE](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/NOTICE)).

**Steam Achievement Notifier** (SAN) mostra popup personalizzabili per i giochi Steam e
RetroAchievements, su Windows e Linux. Non legge i salvataggi degli emulatori. AW Next può importare i
temi SAN: vedi [Preset](presets.md#import-a-theme-from-steam-achievement-notifier).

**Sentinel** è un'app Linux leggera per i giochi Steam emulati, con pacchetti per le principali
distribuzioni e un plugin Decky per lo Steam Deck.

**Achievement Watcher** è l'origine di AW Next. L'originale di Xan105 si è fermato alla 1.6.8 nel
2022, e la continuazione 2.x di darktakayanagi è stata archiviata nell'ottobre 2026.

## Altri strumenti {#other-tools}

Escono nelle stesse ricerche, ma fanno un'altra cosa.

- [Playnite Achievements](https://github.com/justin-delano/PlayniteAchievements) e
  [SuccessStory](https://github.com/Lacro59/playnite-successstory-plugin) sono estensioni del launcher
  Playnite. Mostrano in Playnite gli obiettivi dei tuoi account (Steam, GOG, Epic, Xbox e altri),
  RetroAchievements e alcuni emulatori di console, ma non i salvataggi degli emulatori Steam. AW Next
  ha una sua estensione Playnite, che vi mostra i dati di AW Next.
- [Hydra](https://github.com/hydralauncher/hydra) è un launcher che scarica giochi e segue obiettivi e
  tempo di gioco di ciò che avvii con lui. AW Next non scarica giochi.
- [Steam Achievement Manager](https://github.com/gibbed/SteamAchievementManager) sblocca e azzera gli
  obiettivi del tuo account Steam. Richiede Steam aperto e collegato. AW Next mostra e annuncia gli
  obiettivi, niente di più.
- [Exophase](https://www.exophase.com/) e [TrueAchievements](https://www.trueachievements.com/) sono
  siti che seguono gli obiettivi dei tuoi account online (Steam, Xbox, PlayStation e altri) e ti
  confrontano con gli altri giocatori. Sono gratuiti con un'opzione a pagamento, e non vedono gli
  sblocchi che non arrivano mai a un account.
- [Lymalink](https://github.com/Morsomus/Lymalink) è un nuovo strumento per Windows e Linux che legge i
  salvataggi degli emulatori Steam e GOG. È ancora in beta (0.11.0).

## In breve {#in-short}

Scegli **AW Next** per una libreria che mescola store, giochi emulati ed emulatori di console, su
Windows o Linux, con riparazioni per una configurazione che non registra nulla. **Achievements** è
l'alternativa più vicina su Windows. **Steam Achievement Notifier** va bene per chi vuole popup curati
solo per i giochi Steam. **Sentinel** va bene per un PC Linux o uno Steam Deck con giochi Steam
emulati.

---

<div align="center">

[← Documentazione](README.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
