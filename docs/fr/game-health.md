---
title: "Game Health"
description: "Le rapport par jeu qui dit pourquoi un jeu est ou n'est pas suivi, avec les réparations guidées qui s'appliquent à son cas."
---

# Game Health

Quand un jeu se comporte mal, ouvrez d'abord son panneau **Game Health**. Il dit si AW Next voit le
jeu, lit ses succès et annonce ses déblocages, et ne propose que les réparations qui s'appliquent.

Ouvrez-le avec le bouton **outils** en haut à droite d'une tuile de jeu, ou depuis le menu du clic
droit sur le jeu. Il a trois onglets : **État**, **Exécutable** (le programme surveillé pendant que
vous jouez) et **Notification** (le preset, la position, le son et l'échelle propres au jeu, voir
[Comportement par jeu](notifications.md#per-game-behavior)).

<div align="center">
<picture><source srcset="../assets/shot/game-health-800.webp 800w, ../assets/shot/game-health-1280.webp 1280w, ../assets/shot/game-health.webp 1444w" sizes="(max-width: 700px) 100vw, 620px"><img src="../screenshot/game-health.png" width="620" height="559" alt="Le panneau Game Health avec un état Attention requise, ses vérifications et les réparations qui s'appliquent"></picture><br>
<sub>Un état, sa raison, les vérifications derrière, et les réparations qui s'appliquent</sub>
</div>

## Les états {#the-states}

| État | Ce qu'il veut dire |
|---|---|
| **Prêt** | Le jeu est trouvé, ses succès sont connus, et AW Next surveille les déblocages. |
| **Attention requise** | Le jeu fonctionne, mais une partie de sa configuration est incomplète. Les vérifications disent laquelle. |
| **Non suivi** | Aucun déblocage ne peut être enregistré : le jeu est introuvable, n'a pas de liste de succès, ou il lui manque l'émulateur qui enregistre ses déblocages. |
| **Temps de jeu seulement** | Un jeu ajouté à la main : AW Next compte son temps de jeu, mais rien sur ce PC n'enregistre encore ses déblocages. En gris, car rien n'est cassé. Configurez une source et l'état change. |

La phrase sous l'état donne la cause, et un bouton de réparation corrige exactement cela. Le mode
**Simple** le dit en mots simples ; le mode **Avancé** ajoute les chiffres exacts et le programme
surveillé. **Détails techniques**, en bas, contient chaque valeur brute : appuyez sur **Copier** pour
un rapport de bug.

Certains jeux n'enregistrent rien hors ligne, quelle que soit la configuration : Halo: Campaign
Evolved et The Crew Motorfest reçoivent leurs succès des serveurs de l'éditeur. Leur panneau le dit.

Une copie hors ligne de Red Dead Redemption ou de Red Dead Redemption 2 est un cas à part : seul un mod
peut enregistrer ses succès. Après une heure de jeu sans rien d'enregistré, le panneau le nomme. Voir
[Sources compatibles](sources.md#steam-compatible-saves).

## Les vérifications {#the-checks}

| Vérification | Ce qu'elle dit | Correction habituelle |
|---|---|---|
| **Fichiers du jeu** | Le dossier du jeu est-il toujours là ? | **Localiser le jeu** |
| **Exécutable** | Quel programme est surveillé pendant que vous jouez ? | **Localiser le jeu** |
| **Identité du jeu** | À quel jeu a-t-il été associé ? (mode Avancé) | **Corriger le fichier d'identification** ou **Définir l'AppID manuellement** |
| **Données de succès** | La liste des succès est-elle là, complète et à jour ? | **Réécrire les données de succès** |
| **Configuration de l'émulateur** | Un jeu qui a besoin d'un émulateur Steam en a-t-il un, et lequel ? Pour un jeu Ubisoft, le loader Uplay fonctionne-t-il ? | **Installer le fichier d'émulateur**, **Passer à l'émulateur pris en charge**, **Remplir la liste des succès**, **Compléter les réglages de l'émulateur** ou **Réparer la prise en charge des succès Ubisoft** |
| **Fichiers de l’émulateur** | Affiché seulement quand quelque chose cloche dans une configuration d'émulateur Steam. Le programme choisi se trouve-t-il dans le dossier que AW Next vérifie ? Le `steam_api.dll` ou `steam_api64.dll` que le jeu charge est-il bien là, non vide, et de la bonne architecture (32 ou 64 bits) ? Le nom de compte écrit par AW Next est-il toujours dans les réglages de l'émulateur ? | **Localiser le jeu**, **Installer le fichier d’émulateur** ou **Compléter les réglages de l’émulateur** |
| **Progression** | Un déblocage ou une sauvegarde a-t-il déjà été trouvé ? | Jouer et débloquer quelque chose |
| **Compteurs de progression** | Pour les jeux qui comptent vers un succès (style CODEX/RUNE), les compteurs sont-ils connus ? | **Récupérer les compteurs de progression** |
| **Détection du lancement** | AW Next remarque-t-il quand le jeu démarre ? | **Surveiller ce jeu** |
| **Notifications** | Comment la dernière notification a-t-elle été envoyée, et pourquoi ? | **Envoyer une notification de test** |

## Les réparations {#the-repairs}

Le panneau ne propose que les réparations qui peuvent régler ce jeu. Chacune dit ce qu'elle va
changer et où les anciens fichiers sont gardés. Rien n'est changé sans copie de sécurité ou sans
votre accord, et une réparation qui échoue en cours de route remet tous les fichiers en place.

| Réparation | Ce qu'elle fait |
|---|---|
| **Localiser le jeu** | Vous laisse choisir le programme à surveiller. |
| **Ouvrir le dossier du jeu** | Ouvre le dossier dans l'Explorateur. |
| **Réécrire les données de succès** | Réécrit seulement `achievements.json`, `stats.json` et les icônes manquantes, après les avoir copiés dans `.aw-backups` dans `steam_settings`. |
| **Compléter les réglages de l'émulateur** | Ajoute seulement les fichiers de réglages qui manquent au jeu (`steam_appid.txt`, `configs.main.ini`, `configs.user.ini`, et `configs.app.ini` quand [Gérer la possession des DLC](../goldberg-gbe.md) est activé). Il demande avant de remplacer un nom de compte. |
| **Installer le fichier d'émulateur** | Télécharge l'émulateur pris en charge dans le dossier du jeu et garde le fichier remplacé en `.bak`. |
| **Passer à l'émulateur pris en charge** | Pour un jeu dont le crack n'a rien enregistré : installe l'émulateur pris en charge à sa place et le configure, pour qu'on puisse jouer tout de suite. Il faut l'AppID Steam du jeu. |
| **Annuler le changement d'émulateur** | Remet les fichiers d'origine du jeu après l'une des deux réparations ci-dessus. |
| **Remplir la liste des succès** | Pour un jeu RUNE dont `achievements.ini` n'a pas tous les succès (vide, ou seulement ceux que RUNE a appris par une statistique) : ajoute les manquants, verrouillés, et garde ce qui s'y trouve déjà. Le crack reste tel quel. Fermez d'abord le jeu, car RUNE réécrit le fichier à sa fermeture. Avec **Corriger automatiquement les nouveaux jeux détectés** activé, l'analyse le fait seule quand aucun jeu ne tourne. |
| **Annuler la dernière réparation** | Remet les fichiers du dernier changement fait par AW Next dans le dossier du jeu. Si un fichier est utilisé (souvent parce que le jeu tourne), rien ne change et vous pouvez réessayer. |
| **Corriger le fichier d'identification** | Réécrit `steam_appid.txt` avec le bon AppID, en proposant celui trouvé par AW Next, et garde l'ancien fichier. |
| **Récupérer les compteurs de progression** | Demande à Steam quel compteur fait avancer chaque succès. N'écrit rien dans le dossier du jeu. |
| **Réparer la prise en charge des succès Ubisoft** | Réécrit les réglages du loader d'un jeu Ubisoft, chaque fichier étant copié d'abord. Voir [Configuration Uplay](uplay-r2.md). |
| **Activer les succès hors connexion** | Pour un jeu Ubisoft qui ne demande jamais ses succès parce qu'il se croit déconnecté. Appuyez de nouveau pour l'enlever. Voir [Configuration Uplay](uplay-r2.md#a-game-that-never-asks-for-an-achievement). |
| **Appliquer le correctif de succès GOG** | Pour un jeu GOG dont rien n'enregistre les succès, ou configuré avec un émulateur Steam, qu'il n'utilise jamais : installe UniverseLAN, le même correctif que dans le menu clic droit, et garde la dll Galaxy d'origine. Copiez d'abord vos sauvegardes en lieu sûr. |
| **Ouvrir la page du mod** | Ouvre la page du mod qui enregistre les succès de ce jeu. AW Next ne télécharge rien. |
| **Surveiller ce jeu** | Ajoute le jeu au suivi en arrière-plan, pour enregistrer le temps de jeu et les déblocages. |
| **Réactiver les notifications de progression** | Rallume les notifications de progression d'un jeu que vous aviez coupé. |
| **Envoyer une notification de test** | Envoie une notification avec le nom et l'image de ce jeu, par le même chemin qu'une vraie. |

> [!IMPORTANT]
> Un AppID différent n'est pas toujours une erreur : si l'émulateur a été réglé ainsi exprès,
> laissez-le. **Définir l'AppID manuellement** (clic droit) règle pour de bon un nom de dossier
> trompeur. Voir [Configuration Goldberg / GBE](emulator-setup.md#set-appid-manually).

## États fréquents et quoi faire {#common-states-and-what-to-do}

| Le panneau dit | Quoi faire |
|---|---|
| *Aucune liste de succès trouvée* | Le jeu n'a pas de succès, ou sa source est désactivée. Vérifiez **Paramètres > Sources**. |
| *Ce jeu a besoin d'un émulateur Steam et aucun n'est configuré* | Utilisez **Appliquer le fix émulateur…** dans le menu du clic droit. Voir [Configuration Goldberg / GBE](emulator-setup.md). |
| *Le fichier d'émulateur qui la lit manque* | **Installer le fichier d'émulateur**. |
| *La liste des succès ne correspond pas à ce que le jeu cherchera* | **Réécrire les données de succès**. Cela suit souvent une mise à jour de repack. |
| *ColdClient sert ce jeu, mais…* | `ColdClientLoader.ini` pointe vers un fichier manquant ou un autre jeu. Corrigez ce fichier ; AW Next ne fait que le lire. Ensuite **Jouer par le loader ColdClient** fait démarrer le loader par Jouer. |
| *Le programme du jeu choisi n'est pas dans le dossier que AW Next vérifie* | Vous avez sans doute choisi le mauvais dossier. Refaites **Localiser le jeu** depuis le dossier qui contient le programme du jeu. |
| *steam_api64.dll est vide, abîmé ou de la mauvaise architecture* | Un antivirus ou un mauvais téléchargement a pu abîmer le fichier. **Installer le fichier d’émulateur** le remplace et garde l'ancien en `.bak`. |
| *Ce jeu charge steam_api64.dll mais seule la version 32 bits (ou aucune) est dans son dossier* | Le fichier d'émulateur n'a pas la bonne architecture ou n'est pas au bon endroit. AW Next ne propose aucun bouton ici : copiez le bon fichier à côté du programme du jeu, ou utilisez **Passer à l’émulateur pris en charge** s'il est proposé. |
| *Le nom de compte que AW Next configure est absent* | **Compléter les réglages de l’émulateur** l'écrit de nouveau. Affiché seulement pour une configuration que AW Next a écrite lui-même. |
| *L'émulateur Epic a toujours l'AppId d'exemple* | Mettez l'id Epic du jeu dans `NemirtingasEpicEmu.json`. |
| *Aucune progression trouvée pour l'instant* | Normal avant d'avoir joué. Lancez le jeu et débloquez quelque chose. |
| *AW Next ne surveille pas ce jeu pendant qu'il tourne* | **Surveiller ce jeu**. |
| *La dernière notification n'a pas pu être envoyée* | Envoyez un test, puis voyez [Notifications](notifications.md#if-a-test-or-unlock-does-not-appear). |
| *Windows a caché la dernière notification pendant le jeu* | Activez les [Notifications prioritaires](notifications.md#priority-windows-notifications), ou utilisez Automatique ou Overlay en jeu. |
| *Fonctionne - repli Windows actif* | Pas une panne : voir [comment Automatique décide](notifications.md#how-automatic-decides). |
| *Le jeu n'a jamais demandé de succès* | **Activer les succès hors connexion**, puis lancez le jeu une fois. Rien n'est envoyé nulle part. |
| *Servi par ALI213, OnlineFix, GBE Fork…* | L'émulateur qui fait vraiment tourner le jeu. Un jeu Ubisoft servi ainsi n'a pas besoin de réparation Uplay. Sur une release VOICES38 (`steam_api64.v38`), n'installez jamais l'émulateur. Avec online-fix, un correctif de succès peut couper le jeu en ligne. |
| *Seules quelques icônes manquent* / *Définitions de progression ou de stats manquantes ou dépassées* | **Réécrire les données de succès**. |
| *Réglages facultatifs non écrits* | Une remarque, pas une panne. **Compléter les réglages de l'émulateur** les ajoute si vous voulez. |
| *Le nom de compte ou la langue vient de … `GSE Saves\settings`* | Simple information. Rien à corriger. |
| *Surveille X, pas Y* | Le suivi regarde un autre programme que celui choisi. **Surveiller ce jeu**. *Surveille X, lancé par Y* est normal : Y est un lanceur. |
| *Aucune source de succès configurée* | Appliquez un fix émulateur, ou ajoutez le dossier où le jeu enregistre ses succès. |
| *Pris en charge par RUNE, sa liste de succès est vide* | Certains jeux vérifient la liste de RUNE avant de débloquer quoi que ce soit et s'arrêtent si elle est vide. **Remplir la liste des succès**, puis rejouez. |
| *Plus d'une heure de jeu et aucun succès enregistré* | Le crack n'enregistre probablement jamais les succès. Utilisez **Passer à l'émulateur pris en charge** s'il est proposé ; sinon vérifiez que le jeu démarre depuis son propre dossier. |
| *C'est la version GOG du jeu* | Elle envoie ses succès à GOG Galaxy, donc un émulateur Steam n'enregistre rien. Copiez vos sauvegardes, puis **Appliquer le correctif de succès GOG**. |
| *Une copie de Red Dead Redemption qui n'est pas connectée à Rockstar* | Installez le mod indiqué dans [Sources compatibles](sources.md#steam-compatible-saves). |
| *Fichier d'identification*, avec un raccourci Steam vers ce jeu | **Compléter les réglages de l'émulateur** écrit le `steam_appid.txt` manquant à côté du programme que lance le raccourci. |

<div align="center">

[← Documentation](README.md) · [Page du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
