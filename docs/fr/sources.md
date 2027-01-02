---
title: "Sources compatibles"
description: "Toutes les sources de jeux qu'Achievement Watcher Next lit - Steam, GOG, Epic, Ubisoft, EA, Xbox PC, émulateurs et RetroAchievements - et ce dont chacune a besoin."
---

# Sources compatibles

Une **source** est un endroit où AW Next lit les succès : un lanceur, le fichier de sauvegarde d'un émulateur Steam, un émulateur de console ou un portage PC. Chacune a son interrupteur :

- **Paramètres > Sources** : les plateformes officielles, les sauvegardes compatibles Steam et la mémoire de la bibliothèque.
- **Paramètres > Consoles et portages** : les émulateurs de console, RetroAchievements, les portages recompilés, et les correctifs et portages PC.
- **Paramètres > Comptes** : toutes les connexions facultatives (voir [Comptes connectés](#connected-accounts)).

Ni clé Steam Web API ni compte ne sont nécessaires. Après avoir activé une source, actualisez la bibliothèque.

<div align="center">
<picture><source srcset="../assets/shot/sources-panel-800.webp 800w, ../assets/shot/sources-panel-1280.webp 1280w, ../assets/shot/sources-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/sources-panel.png" width="720" height="528" alt="Paramètres - Sources de jeux"></picture><br>
<sub>Chaque source a son propre interrupteur ; le bouclier marque les plateformes officielles</sub>
</div>

## Bibliothèques des plateformes officielles {#official-platform-libraries}

Elles lisent les données du lanceur lui-même et portent un bouclier dans **Paramètres > Sources**. Chaque ligne indique aussi si son compte est connecté, avec un lien vers **Paramètres > Comptes**.

| Source | Ce qu'AW Next lit | Ce qu'il faut |
|---|---|---|
| **Steam** | Vos jeux et succès, depuis les fichiers de Steam sur ce PC | Steam installé |
| **GOG Galaxy** | Les données locales de Galaxy, les anciennes sauvegardes GOG et UniverseLAN | GOG Galaxy installé, ou un jeu qui utilise UniverseLAN |
| **Ubisoft Connect** | Les données locales d'Ubisoft Connect et les anciennes sauvegardes Uplay ; avec un compte, vos jeux Ubisoft | Ubisoft Connect installé, ou un compte |
| **Epic Games** | Les jeux installés ; avec un compte, toute votre bibliothèque et ses succès | Le lanceur Epic Games, ou un compte |
| **Xbox PC** | Les jeux Game Pass et Microsoft Store installés ; avec un compte, votre bibliothèque et ses succès | L'application Xbox, ou un compte |
| **EA Desktop** | Les jeux lancés depuis l'application EA, d'après son journal local ; avec un compte, vos jeux EA | L'application EA, ou un compte |
| **Rockstar Games Launcher** | Les jeux qu'il a installés ; avec un compte, les succès que vous avez débloqués et les jeux désinstallés auxquels vous avez joué ici | Le lanceur ; un compte pour les succès |

**Steam**, **Epic Games** et **Xbox PC** proposent **Aucun**, **Installé(s)** (les jeux de ce PC) ou **Possédé(s)** (tout ce que possède le compte, ce qui demande le compte). **GOG Galaxy** propose **Aucun**, **Installé(s)** ou **Joué(s)**, qui garde aussi les jeux désinstallés.

> [!NOTE]
> Les succès Steam sont lus dans les fichiers de Steam sur ce PC : un profil privé fonctionne donc pour tous les jeux joués ici, et une tuile se met à jour dès que Steam enregistre un succès. Les jeux ajoutés avec LuaTools ou SteamTools sont lus même avec **Steam** réglé sur **Aucun**. Activez **Jeux du client Steam** dans Notification si vous voulez aussi la popup d'AW Next pour eux (voir [Notifications](notifications.md#games-steam-runs)).

> [!NOTE]
> Sans compte, **EA Desktop** affiche un jeu après son premier lancement depuis l'application EA, et les jeux du **Rockstar Games Launcher** montrent tous leurs succès verrouillés.

### Comptes connectés {#connected-accounts}

**Paramètres > Comptes** regroupe toutes les connexions. Toutes sont facultatives, chacune ajoute ce que ce PC ne voit pas seul, et chaque session est enregistrée chiffrée sur ce PC. Une bibliothèque connectée suit le compte toute seule, après chaque démarrage et toutes les 6 heures ; **Actualiser maintenant** la récupère tout de suite.

| Compte | Ce que la connexion ajoute |
|---|---|
| **Steam** | Avec la source Steam sur **Possédé(s)** : **Ajouter les jeux que tu possèdes** et **Ajouter les jeux partagés avec toi via la famille Steam** (désactivés par défaut, car ils rallongent beaucoup la première analyse). La première ramène aussi les jeux où vous avez débloqué des succès et que vous n'avez plus. Un jeu dont rien n'est lisible sur ce PC est lu sur votre profil Steam, dont les détails de jeu doivent être publics. **Masquer les jeux qui ne sont plus dans ta bibliothèque Steam** retire les restes. Vous vous connectez sur la page de Valve. |
| **Epic Games** | Vos succès débloqués, et avec **Possédé(s)** toute votre bibliothèque. Les noms, descriptions et raretés des jeux installés marchent sans compte. |
| **Xbox PC** | Succès et rareté depuis le Xbox Network, et avec **Possédé(s)** les jeux joués seulement ailleurs. |
| **PlayStation** | Vos jeux et trophées PlayStation, avec le taux de Sony pour chaque trophée. La connexion dure des semaines et se renouvelle seule. Vous pouvez aussi ajouter par son nom un jeu que vous ne possédez pas. Un jeu d'une autre boutique sorti aussi sur PlayStation affiche son vrai platine (voir le [mode trophées](notifications.md#trophy-mode)). |
| **EA** | Les succès des jeux EA de votre compte, y compris ceux que l'application EA n'enregistre pas sur ce PC. |
| **Ubisoft** | Les jeux que possède votre compte Ubisoft, installés sur ce PC ou non, avec leurs succès et leurs dates de déblocage ; ce qu'Ubisoft Connect enregistre sur ce PC garde la priorité. AW Next ouvre la page de connexion d'Ubisoft et ne voit jamais votre mot de passe. Cochez **Remember me** sur cette page, sinon la connexion ne dure qu'environ trois heures. La bibliothèque est récupérée de nouveau lors d'une analyse dès qu'elle a 6 heures. |
| **Rockstar Games** | Les succès que vous avez débloqués, et quand, dans les jeux installés par le Rockstar Games Launcher. Un jeu dont la liste manque dans `Documents\Rockstar Games\Social Club\Titles` reste tout verrouillé. |
| **RetroAchievements** | Vos jeux sur émulateur. Voir [RetroAchievements](#retroachievements). |

Le même onglet a trois autres cartes :

- **Compte Steam principal** : avec plusieurs comptes Steam sur ce PC, n'afficher que les succès d'un seul.
- **Bibliothèques Steam** : chaque dossier de bibliothèque Steam de ce PC. Désactivez-en un pour écarter ses jeux, par exemple un disque qui sert seulement de stockage.
- **Importer depuis une PS3 ou PS4** : pour une console jailbreakée sur votre réseau local, quand vous ne pouvez pas vous connecter au PSN. Saisissez l'adresse IP de la console, cliquez sur **Trouver les comptes**, choisissez-en un, puis **Importer les trophées**. Les fichiers de trophées sont lus par FTP et rien n'est écrit sur la console. Le port FTP est 21 sur PS3 et 2121 sur PS4, sauf si vous l'avez changé.

Une tuile porte un petit badge pour ce que le compte a appris à AW Next : acheté sur cette boutique, partagé via la famille Steam, ou plus dans votre bibliothèque.

## Sauvegardes compatibles Steam {#steam-compatible-saves}

AW Next lit les fichiers que les émulateurs Steam écrivent : **Goldberg** et **GBE Fork** (qu'AW Next sait aussi installer et réparer), **GreenLuma**, **LumaPlay**, **SmartSteamEmu**, **CreamAPI**, les émulateurs de **Nemirtingas**, et les releases de la scène comme **CODEX**, **RUNE** et **CPY**. Si un jeu sauvegarde dans un endroit inhabituel, ajoutez son dossier dans **Paramètres > Dossiers**.

<div align="center">
<picture><source srcset="../assets/shot/folders-panel-800.webp 800w, ../assets/shot/folders-panel-1280.webp 1280w, ../assets/shot/folders-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/folders-panel.png" width="720" height="528" alt="Paramètres - Dossiers" loading="lazy" decoding="async"></picture><br>
<sub>Les dossiers qu'AW Next vérifie seul, et ceux que vous ajoutez : les sauvegardes d'un jeu ou toute une bibliothèque</sub>
</div>

Une copie portable CODEX, RUNE ou CPY garde ses sauvegardes dans le dossier du jeu : ajoutez ce dossier et le jeu est trouvé, même avant son premier succès (il s'affiche à 0 %). Vous pouvez aussi ajouter toute une bibliothèque de jeux.

Quand un dossier ne peut pas servir, AW Next dit pourquoi : il ne contient aucun fichier de succès lisible, rien qui concerne les succès, ou une version de l'**application EA**, dont les succès vivent sur le compte EA et passent par la source EA.

Cinq cas sont traités à part :

- **Goldberg SocialClub** : la variante Rockstar, avec son propre interrupteur. Elle liste aussi GTA IV Complete Edition de Razor1911, qui n'enregistre aucun succès ; Game Health propose de le passer à GBE Fork.
- **Red Dead Redemption 1 et 2** : une copie hors ligne n'enregistre aucun succès, même avec un émulateur Steam. Un mod les écrit là où AW Next les lit. Pour [Red Dead Redemption 2](https://www.nexusmods.com/reddeadredemption2/mods/6054), chargez votre sauvegarde et appuyez sur F5 en jeu : il récupère aussi ce que vous aviez déjà fait. Celui de [Red Dead Redemption](https://www.nexusmods.com/reddeadredemption/mods/555) fonctionne tout seul, mais ne compte que les succès obtenus après son installation, et nous ne l'avons pas testé nous-mêmes.
- **anadius (EA)** : les succès de l'émulateur EA d'anadius sont lus sans configuration et associés aux succès Steam du jeu. Un jeu qui n'est plus vendu sur Steam n'est pas trouvé.
- **RUNE Ubisoft Connect** : trouvé sans ajouter de dossier, et suit l'interrupteur **RUNE (Uplay R2)**.
- **Uplay R2** : les jeux Ubisoft qui utilisent le loader Goldberg Uplay. Leurs outils sont dans **Paramètres > Ubisoft / Uplay R1/R2** ; voir [Configuration Uplay R2](uplay-r2.md).

Si l'un de ces jeux n'affiche aucun succès, son panneau **Game Health** nomme la pièce manquante. Voir [Game Health](game-health.md) et [Configuration Goldberg / GBE](emulator-setup.md).

## Émulateurs de console {#console-emulators}

Ces interrupteurs sont dans **Paramètres > Consoles et portages**, sous **Émulateurs**. Chaque ligne indique combien de jeux elle a trouvés.

<div align="center">
<picture><source srcset="../assets/shot/consoles-ports-panel-800.webp 800w, ../assets/shot/consoles-ports-panel-1280.webp 1280w, ../assets/shot/consoles-ports-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/consoles-ports-panel.png" width="720" height="528" alt="Paramètres, Consoles et portages : les interrupteurs RPCS3, shadPS4, KytyPS5 et Xenia, chacun avec le nombre de jeux trouvés" loading="lazy" decoding="async"></picture><br>
<sub>Activez les émulateurs que vous utilisez ; chaque ligne compte les jeux qu'elle a trouvés</sub>
</div>

| Émulateur | Console | Fichier de trophées / succès |
|---|---|---|
| **RPCS3** | PlayStation 3 | `TROPUSR.DAT` à côté de la liste des trophées |
| **ShadPS4** | PlayStation 4 | `TROP*.XML` dans son dossier `game_data` |
| **KytyPS5** | PlayStation 5 | `_Trophies` à côté de l'émulateur |
| **Xenia** | Xbox 360 | Les fichiers `.gpd` du profil |

Les succès s'affichent en direct. AW Next suit les réglages de chaque émulateur quand il déplace ses données (un disque RPCS3 remappé, le `storage_root` de Xenia, les dossiers de jeux du lanceur KytyPS5) ; un dossier de données déplacé peut donc aussi être ajouté directement dans **Paramètres > Dossiers**. Pour KytyPS5, seul l'utilisateur avec lequel le jeu tourne compte.

Pendant que RPCS3 tourne, le raccourci de l'[overlay](overlay.md) ouvre le jeu en cours.

## RetroAchievements {#retroachievements}

Les jeux joués sur un émulateur relié à RetroAchievements viennent de votre compte. Activez l'interrupteur **RetroAchievements** dans **Paramètres > Consoles et portages**, puis saisissez votre nom d'utilisateur et la **Clé Web API** de retroachievements.org/settings dans **Paramètres > Comptes**.

<div align="center">
<picture><source srcset="../assets/shot/retroachievements-panel-800.webp 800w, ../assets/shot/retroachievements-panel-1280.webp 1280w, ../assets/shot/retroachievements-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/retroachievements-panel.png" width="720" height="528" alt="Paramètres, Sources : l'interrupteur RetroAchievements au-dessus des cartes de compte" loading="lazy" decoding="async"></picture><br>
<sub>La carte du compte RetroAchievements</sub>
</div>

Chaque jeu auquel vous avez joué arrive tout seul, avec les dates de déblocage, les points et la rareté. Les nouveaux succès s'affichent en quelques secondes pendant qu'un émulateur comme RetroArch, DuckStation, PCSX2, PPSSPP ou Dolphin tourne, ou pendant que le jeu tourne depuis l'exécutable que vous lui avez choisi dans AW Next (une recompilation ou un portage PC avec RetroAchievements intégré), et en quelques minutes sinon.

Laissez RetroAchievements activé dans l'émulateur : c'est lui qui envoie vos succès. Pour ne voir que la popup d'AW Next, masquez celle de l'émulateur : dans RetroArch, **Settings > Achievements > Visibility > Unlock Notifications**. RetroBat réécrit `retroarch.cfg` à chaque lancement : fermez RetroBat et ajoutez cette ligne à `RetroBat\emulationstation\.emulationstation\es_settings.cfg` :

```xml
<string name="global.retroarch.cheevos_visibility_unlock" value="false" />
```

Faites de même avec `cheevos_visibility_mastery` pour la popup de maîtrise.

## Portages recompilés et autres sources {#recompiled-ports-and-other-sources}

La plupart sont trouvés par la **Recherche auto** dans vos bibliothèques de jeux, souvent avant leur premier succès. Sinon, ajoutez leur dossier dans **Paramètres > Dossiers**.

| Source | Interrupteur | Ce qu'elle couvre |
|---|---|---|
| **Jeux Xbox 360 recompilés pour PC** | **Xbox 360 Recomp** | Les portages ReXGlue, XEXRecomp et similaires, comme Sonic Unleashed, Blue Dragon, Lost Odyssey, Fable II, Forza Motorsport 4 ou Saints Row (plus de quatre-vingts sont reconnus). La liste vient des fichiers du jeu, la rareté d'Exophase. Les jeux XEXRecomp écrivent leurs succès dans un dossier `hdd` à côté du jeu : la **Recherche auto** les repère, sinon ajoutez le dossier du jeu dans **Paramètres > Dossiers**. |
| **Profil de console Xbox 360** | **Xenia** | Le profil d'une Xbox 360 modifiée (RGH ou JTAG) qui fait tourner Aurora. Dans **Paramètres > Consoles et portages > Importer depuis une Xbox 360**, activez le serveur FTP d'Aurora, saisissez l'adresse IP de la console, cliquez sur **Trouver les profils**, puis sur **Importer les succès** (l'identifiant FTP par défaut d'Aurora est xboxftp / xboxftp). Le profil est copié dans le dossier d'AW Next et rien n'est écrit sur la console. Importez à nouveau après avoir joué pour obtenir les nouveaux succès. Un profil copié à la main marche aussi : le fichier nommé d'après l'id du profil dans `Hdd1:\Content\<profile id>\FFFE07D1\00010000\`, dont vous ajoutez le dossier dans **Paramètres > Dossiers**. |
| **Nintendo Switch modifiée** | **TrophyNX / Greeny** | Les jeux suivis sur la console par [TrophyNX](https://github.com/Imp3r1us/TrophyNX) ou [Greeny](https://github.com/JhondyDario/Greeny). Ajoutez la carte SD, ou une copie de son dossier `switch/TrophyNX` ou `config/greeny`, dans **Paramètres > Dossiers**, ou copiez-les par votre réseau local avec **Paramètres > Consoles et portages > Importer depuis une Nintendo Switch**. Rien n'est écrit sur la carte ni sur la console. Un jeu suivi par les deux donne deux cartes. |
| **Jeux PS4 portés sur PC** | **PS4 Recomp** | Bloodborne, la collection Uncharted, God of War III Remastered, MediEvil, Ratchet & Clank (ReCasted), Crash Team Racing Nitro-Fueled et beaucoup d'autres, y compris les portages installés par Quiver Launcher. La liste des trophées vient du dump du jeu original indiqué par le portage. |
| **Jeux PS3 portés sur PC** | **PS3 Recomp** | Les portages ps3recomp et RACiT, et ceux de RecompLauncher comme Vajra (*Asura's Wrath*), ainsi que les portages qui rangent leurs trophées dans `userdata/trophies`, comme God of War Collection PC (une carte par jeu). La liste des trophées vient de votre propre copie du jeu (dossier `PS3_GAME` ou `.iso` déchiffré). |
| **Jeux PS5 portés sur PC** | **PS5 Recomp** | Les portages AnyPS5 et AnyKyty comme Astro's Playroom (PlayroomNative) et Astro Bot (AstroHybrid). Ils écrivent leurs succès dans un dossier `_trophy` à côté du dossier `app0` du jeu, et la liste des trophées vient du jeu lui-même. La **Recherche auto** repère ces portages, sinon ajoutez le dossier du portage dans **Paramètres > Dossiers**. Demon's Souls PC n'enregistre aucun trophée pour l'instant, il n'apparaît donc pas. |
| **Dead Space 2 MarkerPatch, Alice: Madness Returns MadnessPatch** | **Correctifs et portages de jeux**, **MadnessPatch** | Une copie Steam avec le mod est trouvée seule. Rien n'est lu tant que `AchievementSupport` du mod est désactivé. |
| **Portages PC** | **PC Ports** | *Link's Awakening DX HD* (LADXHD Updated) et des portages recompilés comme *Twilight Princess* (Dusklight), *Super Mario 64* (Ghostship), *Diddy Kong Racing* (DKR-R), *Super Mario Bros. Remastered*, *Super Mario Sunshine* (SMS Launcher), *inFAMOUS Second Son* (ISS-Port), *inFAMOUS First Light* (IFL-Port), *Shadow of the Colossus* (SOTC-Port), *The Last Guardian* (TLG-Port), *Demon's Souls* (Regaliant), *Super Mario All-Stars*, *Road Rash 64 Recompiled*, *F-Zero X* (G-Diffuser) et *Pikmin* 1 et 2 (Open Nectar), *Breath of the Wild* (Savage Wind), *Super Mario Galaxy* 1 et 2 (SuperNova et Nebula). Ghostship, Super Mario All-Stars, G-Diffuser et Open Nectar gardent leurs sauvegardes à côté du jeu : ajoutez leur dossier ou laissez la Recherche auto les trouver. Les jeux Switch recompilés pour PC, comme *Tears of the Kingdom* et *Super Mario Odyssey*, affichent la liste de succès de [TrophyNX](https://github.com/Imp3r1us/TrophyNX), lue dans leur sauvegarde. Si le portage a aussi ses propres succès, faites un clic droit sur le jeu et choisissez ceux à afficher dans **Réglages du jeu > Liste de succès**. |
| **Games for Windows LIVE** | **XLiveLessNess** (dans Sources) | Les installations XLiveLessNess, DLC compris. |
| **FINAL FANTASY VII (2013)** | aucun | Trouvé seul dans Documents. |
| **Mémoire des succès vus** | **Mémoire de la bibliothèque** | Garde un jeu dans la liste quand sa sauvegarde a disparu, avec les succès qu'AW Next a vus. |
| **Jeux ajoutés à la main** | aucun | Un jeu ajouté par son titre et son exécutable. Voir [Outils avancés](advanced.md#add-a-game-manually). |

## Listes d'un programme compagnon {#lists-from-a-companion-program}

Pour les auteurs d'outils qui suivent un jeu qu'AW Next ne sait pas lire. Écrivez les déblocages comme le fait RUNE, dans un dossier nommé d'après un numéro de votre choix, par exemple `C:\Users\Public\Documents\Steam\RUNE\1201707`, et placez la liste des succès à côté, dans `aw-achievements.json`. AW Next affiche le jeu et annonce ses déblocages.

`aw-achievements.json`, puis `achievements.ini` :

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

`name`, `appid` (le même numéro que le dossier) et au moins un succès sont obligatoires. Chaque `name` de la liste correspond à une section de `achievements.ini`. `type` est facultatif : P, G, S ou B pour platine, or, argent ou bronze. Les images sont des adresses web ou des fichiers de ce dossier. AW Next ne modifie jamais la liste et ne cherche jamais le numéro sur Steam.

## Métadonnées Steam, sans clé API {#steam-metadata-without-an-api-key}

AW Next n'a besoin ni de clé Steam Web API ni de compte Steam pour les listes de succès. Elles viennent de sources publiques (d'abord le point d'accès public de Steam, puis la page Steam Community, puis SteamHunters), dans votre langue, et sont gardées dans `%APPDATA%\Achievement Watcher Next\steam_cache\schema` : les jeux déjà vus marchent donc hors connexion.

Un succès retiré par le développeur ne compte que si vous l'avez obtenu, comme sur Steam. Les succès de DLC affichent le nom de leur DLC sous le titre.

Une mise à jour de jeu peut ajouter des succès sans prévenir, alors une liste en cache se revérifie tous les 3 jours. Pour vérifier tout de suite, utilisez **Paramètres > Avancé > Revérifier les listes de succès**. **Mises à jour automatiques des données de succès**, au même endroit, coupe la vérification automatique ; le bouton marche toujours.

## Les sources que vous ne voyez pas {#sources-you-do-not-see}

En mode **Simple**, **Paramètres > Sources** masque quelques lignes peu utilisées (GreenLuma, LumaPlay, les émulateurs de Nemirtingas, Goldberg SocialClub) tant qu'aucun jeu de votre bibliothèque n'en vient. Elles reviennent dès qu'elles servent, et **Avancé** les montre toujours toutes.

---

*Configuration selon la source : [Goldberg / GBE](emulator-setup.md) · [Uplay R2](uplay-r2.md) · [Game Health](game-health.md)*

<div align="center">

[← Documentation](README.md) · [Accueil du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
