---
title: "Elenco degli obiettivi in gioco (overlay)"
description: "L'elenco degli obiettivi in gioco aperto con Ctrl+Shift+K: ricerca, filtri, rarità, descrizioni nascoste e personalizzazione."
---

# Elenco degli obiettivi in gioco (overlay)

L'overlay mostra l'elenco degli obiettivi del gioco in corso, sopra il gioco: nomi, descrizioni,
stato, date di sblocco e avanzamento. Trascinalo dall'intestazione; resta in primo piano.

<div align="center">
<picture><source srcset="../assets/shot/overlay-800.webp 800w, ../assets/shot/overlay.webp 900w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/overlay.png" width="360" height="640" alt="Elenco degli obiettivi dell'overlay in gioco"></picture><br>
<sub>Colonne di stato, rarità e data, con ricerca e filtri</sub>
</div>

## Come apro l'elenco degli obiettivi in un gioco? {#how-do-i-open-the-achievement-list-in-a-game}

Premi `Ctrl+Shift+K` mentre è in esecuzione un gioco supportato, e di nuovo per chiudere l'elenco.
Con il controller, la scorciatoia predefinita è **Back + Start + LB**.

Su Linux con Wayland, un gioco che gira in una finestra Wayland nativa non passa mai il tasto ad
AW Next. Assegna invece `~/.local/bin/achievement-watcher --toggle-overlay` a un tasto nelle
impostazioni della tastiera del tuo desktop. Vedi [Scorciatoia dell'overlay](linux.md#overlay-shortcut).

## L'overlay è la stessa cosa del popup di sblocco? {#is-the-overlay-the-same-as-the-unlock-popup}

No. Il popup compare da solo per qualche secondo quando si sblocca qualcosa, e il suo aspetto è un
preset (vedi [Notifiche](notifications.md)). L'overlay è l'elenco completo di un gioco, che apri e
chiudi tu.

## Cosa mostra {#what-it-shows}

- Il numero di obiettivi sbloccati e la percentuale di completamento.
- Una riga per obiettivo con il suo stato (`Sbloccato` o `Bloccato`), la data di sblocco e una barra
  di avanzamento per gli obiettivi a contatore.
- Un badge di rarità (`★ 12.3%`) quando la percentuale di sblocco è nota, in oro, argento o bronzo
  per quelli rari. **Impostazioni > Generale > Badge di rarità** cambia come vengono classificati.
- Gli obiettivi fissati per primi. La piccola puntina di una riga bloccata la fissa o la sgancia; la
  puntina sparisce quando l'obiettivo si sblocca.
- Sotto **Sbloccato**, pulsanti per lo screenshot e la clip presi a quello sblocco, se ci sono.

## Obiettivi nascosti {#hidden-achievements}

Un obiettivo nascosto che non hai sbloccato tiene la descrizione coperta: *Nascosto - clicca per
rivelare*. Cliccaci sopra, o premi **A** sul controller, per rivelare solo quella. La ricerca ignora
le descrizioni coperte.

<div align="center">
<picture><source srcset="../assets/shot/overlay-hidden-800.webp 800w, ../assets/shot/overlay-hidden-1280.webp 1280w, ../assets/shot/overlay-hidden.webp 1848w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/overlay-hidden.png" width="560" height="485" alt="L'elenco dell'overlay due volte: descrizioni nascoste coperte, poi una rivelata" loading="lazy" decoding="async"></picture><br>
<sub>Prima e dopo un clic su «We've all been there before...»: viene rivelata solo quella descrizione</sub>
</div>

## Ricerca e filtri {#search-and-filters}

- La casella di ricerca filtra per nome e descrizione mentre scrivi. `/` ci porta il cursore, `Esc`
  la svuota.
- **Tutti**, **Sbloccato**, **Bloccato** e **In corso** filtrano l'elenco.
- Clicca l'intestazione **Rarità**, **Data** o **Stato** per ordinare; un secondo clic inverte
  l'ordine, un terzo torna all'ordine normale.

## Controller (gamepad) {#controller-gamepad}

Attiva **Controlla l'overlay di gioco con un controller** in **Impostazioni > Controller**. Poi
**Back + Start + LB** apre o chiude l'overlay, **LB + X** ti permette di muoverti al suo interno, e
tenendo premuto **LB + RB** lo sposti con la levetta sinistra e scorri con la destra. Ogni
scorciatoia si può cambiare. La [guida al controller](controller.md) ha i dettagli.

## Personalizzazione {#customization}

Il pulsante **⚙** nell'intestazione dell'overlay apre le sue opzioni:

- **Accento**: cinque colori, il tuo, o **Usa il tema dell'app** per seguire la finestra principale.
- **Densità**, **Dimensione icona** e **Zoom** (dall'80 % al 125 %).
- **Opacità**: dal 20 % al 100 % per lo sfondo del pannello.
- Interruttori per mostrare o nascondere la barra delle statistiche, le barre di avanzamento, i badge
  di rarità e le descrizioni.

Le modifiche valgono subito e vengono salvate. **Ripristina** riporta l'aspetto originale. Le opzioni
funzionano anche da tastiera.

## Scorciatoie da tastiera (overlay aperto) {#keyboard-shortcuts-overlay-open}

- `Ctrl+Alt+Shift+Frecce` - spostare l'overlay.
- `Ctrl+Alt+Shift+1` … `5` - portarlo in una posizione fissa.
- `Ctrl+Alt+Shift+C` - far passare i clic fino al gioco; premilo di nuovo per riaverli.
- `Ctrl+Alt+Shift+F` - dargli la tastiera per cercare o usare i suoi menu; premilo di nuovo per restituire la tastiera al gioco.

**Scorciatoia mouse dell'overlay** e **Scorciatoia tastiera dell'overlay** in **Impostazioni > Generale** cambiano le ultime due.

## Note {#notes}

- L'overlay usa la lingua dell'app.
- Dopo la prima apertura resta pronto in background per 5 minuti, quindi si riapre quasi subito.
- Il testo degli obiettivi viene solo mostrato, mai eseguito.

<div align="center">

[← Documentazione](README.md) · [Guida alle notifiche](notifications.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
