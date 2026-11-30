---
title: "Configurazione degli obiettivi Goldberg e GBE Fork"
description: "Diagnostica o ripara un gioco Steam emulato con Goldberg o GBE Fork, con un backup e una conferma prima di ogni scrittura."
---

# Configurazione degli obiettivi con Goldberg e GBE Fork

Goldberg e GBE Fork sono emulatori di Steam: prendono il posto di Steam e scrivono ogni obiettivo in un file di salvataggio. AW Next legge questi salvataggi e mostra il popup sopra il gioco. Sa anche controllare e riparare la configurazione dell'emulatore di un gioco quando manca qualcosa.

## Come ricevo le notifiche degli obiettivi con Goldberg o GBE Fork? {#how-do-i-get-achievement-notifications-with-goldberg-or-gbe-fork}

1. Aggiungi il gioco o la sua libreria in **Impostazioni → Cartelle**, oppure avvia la **Ricerca smart**.
2. Se il gioco resta allo 0%, fai clic destro e scegli **Diagnostica emulatore**, oppure apri il suo pannello [Game Health](game-health.md).
3. Leggi il rapporto, poi usa **Applica fix emulatore…** se propone una riparazione.
4. Avvia il gioco, sblocca un obiettivo e aggiorna AW Next se serve.

Nella cartella di un gioco non viene scritto nulla finché non chiedi una riparazione.

> [!WARNING]
> Gli strumenti di riparazione modificano file nella cartella del gioco. Usali solo con giochi che possiedi, e tieni un tuo backup se un gioco ti sta a cuore.

## Lo schema e il salvataggio sono file diversi {#schema-and-save-files-are-different}

Due file diversi si chiamano entrambi `achievements.json`:

| | File dello schema | File di salvataggio |
|---|---|---|
| Dove | `<game>\steam_settings\achievements.json` | `%APPDATA%\GSE Saves\<appid>\achievements.json` (o `Goldberg SteamEmu Saves`) |
| Contiene | Nomi, descrizioni e icone degli obiettivi | Quali obiettivi hai sbloccato |
| Se manca | AW Next può prendere l'elenco altrove | Il gioco mostra 0% fino al primo obiettivo |

Un file di schema da solo non significa che qualcosa sia sbloccato, e un salvataggio senza obiettivi è uno 0% normale. Se l'emulatore salva altrove (`local_save_path`), AW Next lo segue.

## Strumenti di riparazione {#repair-tools}

Fai clic destro su un gioco, poi **Emulatore e strumenti**.

<div align="center">
<picture><source srcset="../assets/shot/emulator-tools-800.webp 800w, ../assets/shot/emulator-tools.webp 1049w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/emulator-tools.png" width="560" height="336" alt="Menu contestuale Emulatore e strumenti" loading="lazy" decoding="async"></picture><br>
<sub>Clic destro su un gioco → Emulatore e strumenti</sub>
</div>

- **Diagnostica emulatore** indica l'emulatore, l'AppID, quanti obiettivi ci sono nello schema e nel salvataggio, e tutto ciò che manca o non corrisponde. Non cambia nulla.
- **Applica fix emulatore…** installa il file GBE Fork giusto (`steam_api.dll` o `steam_api64.dll`), costruisce l'elenco degli obiettivi con le icone e scrive `steam_appid.txt` e i file di impostazioni GBE se mancano. Ogni file sostituito viene prima salvato. Se un passaggio fallisce, tutto torna com'era.
- **Rimuovi DRM Steam (Steamless)** toglie SteamStub dall'eseguibile del gioco quando l'emulatore non riesce a caricarsi in altro modo. L'originale viene tenuto come `*.steamstub.bak`. Non serve per i giochi senza SteamStub.
- **Esegui il backup di GBE/Goldberg** e **Ripristina l'ultimo backup di GBE/Goldberg** salvano e riportano i file attuali dell'emulatore.
- **Cerca una fix della community (CrakFiles)…** cerca una correzione su CrakFiles. AW Next non usa CrakFiles in nessun altro modo, a meno che tu non attivi **Applica automaticamente un fix della community (CrakFiles)**.

I giochi Unreal Engine, i cui file Steam stanno in `Engine\Binaries\ThirdParty\Steamworks`, si riparano allo stesso modo.

### Impostazioni del fix {#settings-for-the-fix}

**Impostazioni → Steam / GBE Fork** (modalità Avanzata) raccoglie le opzioni. Sono tutte disattivate per impostazione predefinita.

<div align="center">
<picture><source srcset="../assets/shot/steam-gbe-panel-800.webp 800w, ../assets/shot/steam-gbe-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/steam-gbe-panel.png" width="720" height="529" alt="Impostazioni - Steam / GBE Fork"></picture><br>
<sub>La riparazione automatica, gli interruttori per DLC e identità e la rimozione di SteamStub</sub>
</div>

| Impostazione | Cosa fa |
|---|---|
| **Correggi automaticamente i nuovi giochi rilevati** | Ripara i nuovi giochi durante una scansione. Disattivata, una scansione non scrive nulla nelle cartelle dei giochi. |
| **Gestisci la proprietà dei DLC** | Fa dichiarare all'emulatore tutti i DLC come posseduti (`configs.app.ini`). |
| **Scrivi nome account e lingua** | Scrive il nome del tuo account e la tua lingua (`configs.user.ini`). |
| **Rimuovi automaticamente il DRM SteamStub** | Lascia che il fix avvii Steamless da solo. Disattivata, il fix manuale chiede prima, e quello automatico lascia stare un gioco protetto. |

Nessuna di queste tocca gli obiettivi. Un gioco che ha già un proprio nome account lo tiene, a meno che tu non accetti di sostituirlo.

La scheda **Identità dell'emulatore** imposta il **Nome account** e lo **Steam ID** da scrivere (vuoto tiene il nome del tuo profilo e l'ID proprio di ogni gioco), e una **Cartella dei salvataggi** per ogni gioco corretto da quel momento (vuoto tiene `%APPDATA%\GSE Saves`).

**DLL dell'emulatore** ti permette di usare il tuo `steam_api.dll` o `steam_api64.dll` al posto del GBE Fork scaricato. AW Next controlla che sia davvero un file di emulatore di Steam del tipo giusto, altrimenti lo ignora. **Usa la versione ufficiale** torna al download.

Per annullare ciò che questi interruttori hanno scritto, fai clic destro sul gioco e scegli **Rimuovi la configurazione dell'emulatore di AW Next**. Mostra prima cosa rimuoverà, e tiene ogni valore impostato da te o dal repack.

## Imposta AppID manualmente {#set-appid-manually}

Se un gioco è stato associato al gioco Steam sbagliato, fai clic destro e scegli **Imposta AppID manualmente…**. L'AppID viene scritto in `steam_appid.txt` e ricordato per quella cartella, così le riparazioni successive lo usano. **Cancella l'AppID manuale**, nello stesso menu, lo toglie.

## Problemi comuni {#common-problems}

**Il gioco non compare.** Avvia il gioco una volta perché l'emulatore crei il salvataggio, oppure aggiungi la cartella che contiene il gioco (non un intero disco). Poi avvia **Genera configurazioni** in **Impostazioni → Cartelle**.

**Tutti gli obiettivi restano bloccati.** Controlla in quest'ordine:

1. Non hai ancora sbloccato nulla: un salvataggio vuoto è normale.
2. Lo schema non corrisponde al salvataggio: avvia **Diagnostica emulatore**, poi ripara.
3. L'emulatore salva altrove: aggiungi quella cartella.
4. L'AppID è sbagliato: usa **Imposta AppID manualmente…**, poi ripara di nuovo.

**Mancano descrizioni o icone.** Riavvia **Applica fix emulatore…**. AW Next non può mostrare descrizioni che nessuna fonte ha.

**AW Next vede l'obiettivo ma il gioco non mostra il proprio popup.** Lo schema del gioco è incompleto: controlla che `steam_settings\achievements.json` usi gli stessi nomi del file di salvataggio.

Alcuni giochi non usano affatto gli obiettivi di Steam, anche se venduti su Steam, e non si possono seguire così. Formati dei file e regole di rilevamento sono nel [riferimento tecnico Goldberg/GBE](../goldberg-gbe.md).

---

**Avanti:** [Configurazione di Uplay, R1 e R2](uplay-r2.md), lo stesso per i giochi Ubisoft che non caricano `steam_api.dll`.

<div align="center">

[← Documentazione](README.md) · [Riferimento tecnico](../goldberg-gbe.md) · [Pagina del progetto](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
