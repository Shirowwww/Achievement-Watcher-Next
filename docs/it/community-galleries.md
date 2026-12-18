---
title: "Le gallerie della community"
description: "Prendi un preset di notifica o un tema creato da qualcun altro, oppure invia il tuo alla galleria della community."
---

# Le gallerie della community

Due gallerie, le stesse regole.

| | | |
|---|---|---|
| [Galleria dei preset](../gallery/) | `.awpreset` | Il popup di notifica: disposizione, carattere, colori, movimento e suono |
| [Galleria dei temi](../gallery/themes/) | `.awtheme` | Il resto dell'app: finestra, barra del titolo, libreria, elenchi degli obiettivi, impostazioni e overlay |

Per usarne uno, scarica il file, poi usa **Impostazioni > Preset notifiche > Importa** o
**Impostazioni > Aspetto > Importa**. **Galleria dei preset** nel primo e **Galleria dei temi** nel
secondo aprono queste pagine dall'app. Questa pagina spiega come inviare il tuo.

## Inviarne uno {#sending-one}

Dall'app, **Pubblica nella galleria…** accanto a Esporta invia il file che Esporta salverebbe, dopo
che l'app lo ha controllato con il lettore stesso della galleria: compila nome, descrizione e
crediti, poi premi **Pubblica**. Un tema integrato va prima salvato con un nome tuo. Dal sito, nulla
lascia il tuo browser finché non premi **Pubblica**:

1. **Esportalo**: **Impostazioni > Preset notifiche > Esporta** per un preset, **Impostazioni >
   Aspetto > Esporta** per un tema. Il file porta già nome, descrizione, versione ed etichette.
2. **Scegli il file** nel pannello di invio della pagina della galleria, o trascinalo lì.
3. **Controlla cosa dirà la scheda**: un **nome**, una **descrizione** di una riga, delle
   **etichette** e i **crediti**, compilati dal file. Solo il nome è obbligatorio. Scrivi
   un'etichetta e premi Invio per aggiungerla; cliccala per toglierla.
4. **Premi Pubblica.** Ci vuole qualche secondo, mentre viene creata l'immagine. Niente compare in una
   galleria prima che un manutentore lo approvi.

Un manutentore vede le tue quattro caselle accanto all'immagine prima di pubblicare.

| | Preset | Tema |
|---|---|---|
| File | 4 MB al massimo | 8 MB al massimo |
| Frequenza | Cinque invii all'ora, preset e temi insieme | |

## L'immagine non la invii tu {#the-picture-is-not-yours-to-send}

Non puoi allegare uno screenshot. La galleria crea l'immagine dal tuo file.

Per un **preset**, disegna il popup in ogni stato: uno sblocco normale, bronzo, argento e oro, 100 % e
un passo di avanzamento. La scheda ne mostra uno alla volta, con frecce per scorrerli, quindi
controllali tutti e sei mentre lo crei.

Per un **tema**, disegna lo stesso campione della finestra di AW Next che le Impostazioni mostrano
prima di un'importazione. Il campione usa testo inventato, quindi una scheda non può mai mostrare la
tua libreria, il tuo account o i tuoi file.

## Cosa contiene un file {#what-travels-in-a-file}

Un **`.awpreset`** contiene il preset, le sue immagini, i caratteri e il suono, e le impostazioni
dell'editor. Un **`.awtheme`** contiene colori, sfumature, impostazioni degli effetti e l'eventuale
immagine di sfondo, nient'altro. Nessuno dei due dice qualcosa sul tuo PC. Il formato completo di un
tema è in [il formato `.awtheme`](../awtheme-format.md).

Un **tema a foglio di stile non si può esportare.** Un file `.css` messo in
`%APPDATA%\Achievement Watcher Next\themes` non è un `.awtheme`; condividi il `.css` così com'è.

## Sfondi e altre risorse {#backgrounds-and-other-assets}

Tutto ciò che sta in un file arriva a chi lo scarica, quindi deve essere tuo da condividere:

- Una tua grafica, o qualcosa la cui licenza lo consenta. Uno sfondo trovato in rete o un carattere
  comprato di solito no.
- Niente loghi, filigrane o testo dentro un'immagine.
- Niente che starebbe male come sfondo del desktop in ufficio.

Un tema fatto solo di colori è il più facile da accettare.

## Crediti e licenza {#credit-and-licence}

Il nome su una scheda è quello della casella **Crediti**. Parte dall'autore salvato nel file;
cambialo, o svuota la casella per non avere nome. Un manutentore può aggiungere un link al tuo profilo.

**Tutto ciò che è nelle gallerie è pubblicato sotto
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).** Inviando un file lo accetti e confermi
che è un tuo lavoro.

## Cosa viene controllato {#what-is-checked}

Ogni file passa gli stessi controlli di un'importazione nell'app (formato, versione, percorsi, tipi e
dimensioni dei file), quindi non si può pubblicare nulla che l'app rifiuterebbe. In più la galleria
richiede:

| | |
|---|---|
| Nome del file | Ricavato dal nome dato: minuscole, cifre e trattini, da 2 a 48 caratteri |
| File | 4 MB per un preset, 8 MB per un tema |
| Immagine | Creata dalla galleria, 500 KB al massimo per stato |
| Nome | Unico nella sua galleria |

Nulla di un file viene eseguito durante i controlli, e il sito mostra sempre e solo l'immagine.

## Cosa viene rifiutato {#what-gets-refused}

- Il lavoro di qualcun altro, a meno che sia d'accordo e tu gli dia i crediti.
- Immagini o caratteri che non puoi condividere.
- Un popup che si spaccia per altro: una finestra di sistema, una pubblicità, un indirizzo da visitare.
- Una pubblicità, un logo o un invito all'azione dentro un'immagine di sfondo.
- Colori che rendono il testo illeggibile.
- Un quasi duplicato di qualcosa già pubblicato.

Un file rifiutato inviato di nuovo viene riconosciuto e non messo in coda due volte.

## Aggiornare o togliere il tuo {#updating-or-removing-yours}

Invia il file più recente nello stesso modo, con una versione più alta, e scrivi nella descrizione che
sostituisce una scheda precedente. Per far togliere una voce,
[apri una issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues/new/choose) e indica
quale scheda.

## Quando il pannello non c'è {#when-the-panel-is-not-there}

Il server della galleria non risponde. Tutto ciò che è pubblicato si può ancora scaricare; solo
l'invio deve aspettare, riprova più tardi. Non c'è nulla da installare.

## Passaggi degli obiettivi {#achievement-steps}

La [galleria dei passaggi](../gallery/steps/) raccoglie i passaggi che altri giocatori hanno scritto
sotto gli obiettivi di un gioco. In AW Next apri il gioco, poi **Passaggi > Sfoglia passaggi
condivisi** per vedere gli elenchi di quel gioco e importarne uno; **Passaggi > Condividi questi
passaggi** invia i tuoi dall'app, con un nome, una descrizione e i crediti.
Sulla pagina apri un gioco per leggere i passaggi di ogni autore sotto i suoi obiettivi; **Importa
in AW Next** apre l'app, che scarica da sola quell'elenco dalla galleria e chiede prima di aggiungere
qualcosa.

Un elenco è testo semplice: non viene creata nessuna immagine e niente al suo interno viene eseguito.
Passa dallo stesso lettore di **Importa passaggi**, al massimo 512 KB, conta negli stessi cinque invii
all'ora e attende un maintainer come il resto.

## Temi di Steam Achievement Notifier {#themes-from-steam-achievement-notifier}

I temi SAN non vengono pubblicati qui. Le persone si passano i file `.san` direttamente, SAN non offre
un elenco a cui collegarsi, e i temi appartengono a chi li ha fatti.

AW Next può leggere i tuoi: **Impostazioni > Preset notifiche > Importa tema SAN** legge un file
`.san`, e **Importa da SAN su questo PC** legge i temi salvati in SAN. Il tema diventa un preset di
AW Next; vedi [Preset](presets.md#import-a-theme-from-steam-achievement-notifier). Se è un tuo lavoro,
esporta quel preset e invialo come qualsiasi altro.

- [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier)

<div align="center">

[← Documentazione](README.md) · [Galleria dei preset](../gallery/) · [Galleria dei temi](../gallery/themes/) · [Galleria dei passaggi](../gallery/steps/) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
