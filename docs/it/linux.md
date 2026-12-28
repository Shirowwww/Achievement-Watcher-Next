---
title: "Tracker di obiettivi per Linux e Steam Deck"
description: "Installa l'AppImage e mantienilo aggiornato, associa l'overlay a un tasto su GNOME o KDE e avvia i giochi tramite Steam, Proton, Lutris, Heroic o Bottles."
---

# Tracker di obiettivi per Linux e Steam Deck

AW Next funziona in modo nativo su Linux (x64), non tramite Wine. Segue i giochi avviati con Steam e Proton, Wine, Lutris, Heroic o Bottles, i giochi nativi Linux e gli emulatori supportati, con la stessa libreria, gli stessi popup, lo stesso overlay e lo stesso tempo di gioco di Windows.

La versione Linux è una **beta**: è stata provata su GNOME e KDE Plasma e con giochi di prova, ma non su molti computer reali. Se qualcosa non funziona, una [issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) con la tua distribuzione, il tuo desktop e i log aiuta più di tutto.

## Installazione {#install}

1. Scarica `Achievement.Watcher.<version>.AppImage` dall'[ultima release](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest).
2. Mettilo in una cartella tua, come `~/Applications`, e rendilo eseguibile: nel file manager, **Proprietà > Consenti l'esecuzione del file come programma**, oppure in un terminale:

   ```bash
   chmod +x Achievement.Watcher.*.AppImage
   ```

3. Avvialo e segui la guida al primo avvio (vedi [Per iniziare](getting-started.md)).

Se non parte, installa FUSE 2: `libfuse2t64` su Ubuntu 24.04 e successive, `libfuse2` su Ubuntu e Debian più vecchie, `fuse-libs` su Fedora, `fuse2` su Arch.

AW Next si aggiunge al menu delle applicazioni. **Impostazioni > Generale > Avvia all'avvio del sistema** lo avvia nell'area di notifica a ogni accesso. I tuoi dati sono in `~/.config/Achievement Watcher Next`.

## Aggiornamenti {#updates}

L'AppImage si aggiorna da sola dalle stesse release dell'app Windows, dopo avertelo chiesto. Se un gioco è in esecuzione, aspetta che si chiuda. Le build nightly si aggiornano allo stesso modo (vedi [Build nightly](getting-started.md#nightly-builds)).

Il nuovo file ha la nuova versione nel nome. Se hai creato un tuo launcher per l'AppImage, fallo puntare a `~/.local/bin/achievement-watcher`, che segue sempre il file attuale.

## Desktop supportati {#supported-desktops}

Provato su GNOME e KDE Plasma (Wayland e X11), e su Hyprland e COSMIC. Altri desktop possono funzionare ma non sono stati provati.

- **Wayland**: AW Next si riavvia una volta tramite XWayland perché i suoi popup e il suo overlay restino sopra i giochi. Senza XWayland (`xwayland.enabled = false` su Hyprland) funziona comunque, ma il desktop posiziona i popup come finestre normali, e un popup toglie la tastiera al gioco finché è visibile.
- **Area di notifica**: KDE e COSMIC mostrano l'icona così com'è. GNOME ha bisogno dell'estensione AppIndicator (attiva per impostazione predefinita su Ubuntu). Hyprland ha bisogno di una barra con area di notifica, come il modulo `tray` di Waybar.
- Le **notifiche** sono quelle del desktop. Il Non disturbare le nasconde a meno che **Impostazioni > Notifiche > Notifiche prioritarie** sia attivo. Su Hyprland, avvia un servizio di notifiche come mako, dunst o SwayNC; mako ha bisogno di `layer=overlay` nella sua configurazione per comparire sopra un gioco a schermo intero. Il popup di AW Next compare sopra il gioco in ogni caso.
- Le opzioni che esistono solo su Windows sono segnalate come tali nelle Impostazioni.

## Screenshot e clip {#screenshots-and-clips}

Screenshot e clip di ogni obiettivo funzionano su X11 e Wayland. Le clip usano gpu-screen-recorder se è installato.

Su Wayland, al primo screenshot il desktop chiede se le app possono fare screenshot. Fai clic su **Consenti** (su GNOME e Hyprland, Invio sceglie **Nega**). Se hai negato, esegui questo per ricevere di nuovo la domanda:

```bash
flatpak permission-remove screenshot screenshot
```

Con gpu-screen-recorder, il primo clip chiede quale schermo condividere. La scelta viene ricordata, quindi i clip successivi non chiedono più, e anche gli screenshot la usano su un desktop che non offre il permesso per gli screenshot.

## Scorciatoia dell'overlay {#overlay-shortcut}

`Ctrl+Shift+K` apre l'overlay quando un gioco Wine o Proton ha il focus. Su Wayland, AW Next non vede i tasti premuti in una **finestra Wayland nativa** (un gioco Linux in modalità Wayland, o il driver Wayland di Proton). Per quei giochi, crea nelle impostazioni della tastiera del tuo desktop una scorciatoia che esegue questo comando, sostituendo `you` con il tuo nome utente (scrivi il percorso completo, GNOME non capisce `~`):

```bash
/home/you/.local/bin/achievement-watcher --toggle-overlay
```

Apre o chiude l'overlay di AW Next in esecuzione, e continua a funzionare dopo gli aggiornamenti.

- **GNOME:** **Impostazioni > Tastiera > Visualizza e personalizza scorciatoie > Scorciatoie personalizzate > Aggiungi scorciatoia**.
- **KDE Plasma 6:** **Impostazioni di sistema > Tastiera > Scorciatoie > Aggiungi nuovo > Comando o script**.
- **KDE Plasma 5:** **Impostazioni di sistema > Scorciatoie > Scorciatoie personalizzate > Modifica > Nuovo > Scorciatoia globale > Comando/URL**.
- **Hyprland** 0.55 e successive, in `~/.config/hypr/hyprland.lua`:

  ```lua
  hl.bind("CTRL + SHIFT + K", hl.dsp.exec_cmd("/home/you/.local/bin/achievement-watcher --toggle-overlay"))
  ```

  In un vecchio `hyprland.conf`:
  `bind = CTRL SHIFT, K, exec, /home/you/.local/bin/achievement-watcher --toggle-overlay`.
- **COSMIC:** **Impostazioni > Dispositivi di input > Tastiera > Scorciatoie da tastiera > Scorciatoie personalizzate > Aggiungi scorciatoia**.

Su Hyprland, questa regola di finestra tiene un gioco a schermo intero con l'overlay sopra:

```lua
hl.window_rule({ name = "aw-next-overlay", match = { title = "Achievements Overlay" }, float = true, pin = true })
```

Anche un controller apre l'overlay (vedi la [guida del controller](controller.md)).

## Richiesta del portachiavi {#keyring-prompt}

AW Next cifra i tuoi accessi con il portachiavi del desktop (GNOME Keyring o KDE Wallet). Con l'**accesso automatico**, il portachiavi è bloccato all'inizio della sessione, quindi il desktop ti chiede di sbloccarlo (o di crearne uno) la prima volta che AW Next ne ha bisogno. Se annulli, AW Next continua a funzionare e chiede di nuovo al prossimo avvio.

## Giochi e launcher {#games-and-launchers}

- **Steam**: viene trovato sia che arrivi dalla tua distribuzione, da Flathub o da Snap, con le sue librerie su altri dischi e il prefisso Proton di ogni gioco. AW Next mostra il proprio popup per i giochi Steam solo con **Impostazioni > Notifiche > Giochi del client Steam** attivo.
- **Lutris** e **Bottles**: i loro giochi vengono elencati con il loro prefisso.
- **Heroic**: i giochi Epic installati con Heroic contano come giochi Epic.
- **Xbox**: collega il tuo account Xbox in **Impostazioni > Account** per importare la libreria Xbox PC con gli obiettivi sbloccati e la loro rarità, letti da Xbox Network. La sorgente **Xbox PC** offre **Posseduti** e **Posseduti + console**; **Installati** elenca ciò che ha installato l'app Xbox, quindi esiste solo su Windows.
- **Wine semplice**: il prefisso `~/.wine` e qualsiasi cartella di prefisso che aggiungi.
- I **giochi nativi Linux** con Goldberg o GBE Fork vengono letti dalle loro cartelle di salvataggio Linux.
- **Emulatori**: RPCS3, shadPS4, RetroArch e Xenia vengono trovati nelle loro cartelle Linux, comprese le versioni Flathub di RPCS3 e shadPS4.

Ogni sorgente funziona dentro il prefisso Wine o Proton di un gioco, e la **Ricerca smart** esplora la tua cartella home, gli altri dischi e ogni prefisso noto. **Gioca** avvia un gioco tramite il suo launcher. Anche le riparazioni di [Game Health](game-health.md) funzionano, dentro il prefisso del gioco.

## Steam Deck {#steam-deck}

Il supporto per Steam Deck è in **beta**. Su un Deck vero funzionano la modalità Desktop, il ritorno in modalità Gioco e il plugin Decky. Il popup di AW Next in modalità Gioco non è ancora stato confermato lì.

- In **modalità Desktop**, AW Next funziona come su qualsiasi desktop Linux e trova i giochi sulla scheda microSD.
- Con **Avvia all'avvio del sistema** attivo, gira anche in **modalità Gioco** e mostra ogni obiettivo in un suo popup in alto a sinistra.
- Il **plugin Decky**, nella cartella `decky/` del repository, invia invece gli obiettivi alle notifiche di Steam. Scarica `aw-next-decky.zip` dalla [pagina delle versioni](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), attiva la modalità sviluppatore in Decky e scegli **Install Plugin from ZIP File**.

Se lo provi su un Deck vero, una [issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) che racconta cosa hai visto aiuta.

## Segnalare un problema {#reporting-a-problem}

Indica la tua distribuzione, il desktop (GNOME o KDE, Wayland o X11), come gira il gioco (Steam con Proton, Lutris, Heroic, Bottles, Wine) e i file in `~/.config/Achievement Watcher Next/logs`.

<div align="center">

[← Documentazione](README.md) · [Per iniziare](getting-started.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
