---
title: "Guida al controller"
description: "Usa un controller Xbox, PlayStation o Switch per guidare Achievement Watcher Next e il suo overlay di gioco, e senti uno sblocco attraverso la vibrazione."
---

# Guida al controller (gamepad)

Un gamepad può guidare la finestra principale e l'overlay di gioco. Entrambi si impostano in
**Impostazioni → Controller**.

<div align="center">
<picture><source srcset="../assets/shot/controller-panel-800.webp 800w, ../assets/shot/controller-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/controller-panel.png" width="720" height="529" alt="Impostazioni - Controller"></picture><br>
<sub>Navigazione dell'overlay e dell'app, layout e associazioni dei pulsanti per ogni scorciatoia</sub>
</div>

## I due interruttori {#the-two-switches}

| Impostazione | Predefinito | Cosa copre |
|---|---|---|
| **Controlla l'app con il controller** | Attivo | La finestra principale: libreria, pagine dei giochi, impostazioni e ricerca. |
| **Controlla l'overlay di gioco con un controller** | Disattivo | L'overlay, mentre giochi. |

## Le scorciatoie a colpo d'occhio {#shortcuts-at-a-glance}

Qui i pulsanti hanno il nome Xbox; l'app li mostra nel layout che scegli.

<div align="center">
<img src="../assets/img/controller-map.svg" width="700" height="422" alt="Un gamepad con le scorciatoie predefinite: LT apre Stato dei giochi, RT avvia il gioco, LB e RB cambiano scheda delle impostazioni, la croce direzionale sposta la selezione, A conferma, B annulla, X cerca, Y e Start aprono le Impostazioni, più le tre combinazioni dell'overlay" loading="lazy">
</div>

| Scorciatoia | Predefinito | Dove |
|---|---|---|
| Apri / chiudi l'overlay | **Back + Start + LB** | In gioco |
| Attiva la navigazione dell'overlay | **LB + X** | Overlay aperto |
| Sposta e scorri l'overlay | **LB + RB** (tenuti premuti) | Overlay aperto |
| Conferma | **A** | App + overlay |
| Indietro / annulla | **B** | App + overlay |
| Metti a fuoco la casella di ricerca | **X** | App + overlay |
| Apri le Impostazioni / le opzioni dell'overlay | **Y** | App + overlay |
| Apri le Impostazioni | **Start** | App |
| Avvia il gioco selezionato | **RT** | App, libreria |
| Apri Stato dei giochi per il gioco selezionato | **LT** | App, libreria |
| Scheda precedente / successiva delle impostazioni | **LB** / **RB** | App, Impostazioni aperte |
| Scorri la pagina | **LB** / **RB** | App, Impostazioni chiuse |

La scorciatoia dell'overlay usa tre pulsanti perché non scatti per sbaglio in gioco. Ogni
scorciatoia dell'overlay si può cambiare e accetta da uno a tre pulsanti.

## Opzioni {#options}

- **Layout controller**: i nomi dei pulsanti mostrati. **Auto** segue il controller collegato; gli
  altri sono **Xbox**, **PlayStation** e **Switch**.
- **Backend del controller**: **Auto** sceglie da solo, **XInput** funziona con più controller,
  **GameInput** è adatto alle versioni recenti di Windows.
- **Associazioni**: da uno a tre pulsanti per scorciatoia. Due scorciatoie possono condividere un
  pulsante. La scorciatoia che apre l'overlay accetta anche il pulsante **Guide**; le altre due
  scorciatoie dell'overlay no.
- **Metti a fuoco l'overlay all'apertura**: molti giochi vanno in pausa quando l'overlay prende il
  focus. Disattivo per impostazione predefinita.
- **Invia Esc al gioco all'apertura con il controller**: preme Esc nel gioco subito prima che si apra
  l'overlay, così molti giochi vanno in pausa o aprono il loro menu. Disattivo per impostazione
  predefinita.

## Finestra dell'app {#app-window}

Premi un pulsante qualsiasi nella finestra principale e compare un riquadro di selezione. La croce
direzionale o la levetta sinistra lo spostano, e valgono le scorciatoie sopra. Nella libreria, **A**
apre il gioco selezionato. **B** esce prima da un campo di testo, poi torna indietro. Muovere il mouse
o premere un tasto restituisce il controllo a mouse e tastiera.

## Overlay di gioco {#in-game-overlay}

**LB + X** attiva la navigazione nell'overlay aperto: compare un piccolo badge **UI** nella sua
intestazione, la croce o la levetta sinistra spostano la selezione, **X** va alla ricerca e **Y** apre
le opzioni. Il resto è nella [guida all'overlay](overlay.md).

> [!IMPORTANT]
> Windows non permette a un'altra app di tenere il controller solo per sé, quindi il gioco può ancora
> reagire ai tuoi pulsanti mentre l'overlay è aperto. Per mettere in pausa il gioco, attiva
> **Metti a fuoco l'overlay all'apertura** o **Invia Esc al gioco all'apertura con il controller**.

## Controller supportati {#supported-pads}

Controller Xbox, PlayStation DualShock 4 e DualSense, e controller Switch Pro. Quelli PlayStation e
Switch non richiedono driver aggiuntivi.

## Quando un controller non viene rilevato {#when-a-controller-is-not-detected}

1. Controlla che sia attivo l'interruttore giusto: app e overlay hanno ciascuno il proprio.
2. Scegli il backend **XInput**.
3. Controlla il controller nel pannello dei controller di gioco di Windows (`joy.cpl`). Se Windows non
   lo vede, non lo vede nemmeno AW Next.
4. Per una segnalazione di bug, aggiungi `debugLogging = true` sotto `[controller]` in
   `%APPDATA%\Achievement Watcher Next\cfg\options.ini`, riavvia e poi toglilo: il log cresce in fretta.

## Su Linux {#on-linux}

Le scorciatoie funzionano allo stesso modo. Mentre Steam Input è attivo, AW Next legge solo i
controller virtuali di Steam, così una pressione non conta due volte. Lo Steam Deck è trattato in
[Linux e Steam Deck](linux.md#steam-deck).

---

**Avanti:** [Stato dei giochi](game-health.md) - il pannello di ogni gioco che dice perché è monitorato o no.

<div align="center">

[← Documentazione](README.md) · [Guida all'overlay](overlay.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
