---
title: "Outils avancés"
description: "Les outils de maintenance de Paramètres, Avancé : vidage des caches, diagnostics, sauvegarde du profil, AppID manuels et réinitialisations."
---

# Outils avancés

Ces outils se trouvent dans **Paramètres > Avancé** ou dans le menu du clic droit sur un jeu. L'onglet
Avancé n'apparaît qu'en mode **Avancé** : changez le réglage **Interface** en haut des Paramètres si
vous ne le voyez pas. Revenir en arrière ne fait rien perdre.

<div align="center">
<picture><source srcset="../assets/shot/advanced-panel-800.webp 800w, ../assets/shot/advanced-panel-1280.webp 1280w, ../assets/shot/advanced-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/advanced-panel.png" width="720" height="528" alt="Paramètres - Avancé, configuration et maintenance"></picture><br>
<sub>Configuration &amp; maintenance ; les autres sections se replient en dessous</sub>
</div>

## Configuration et maintenance {#setup-and-maintenance}

| Outil | Ce qu'il fait |
|---|---|
| **Réparer les données des jeux** | Complète la liste de succès, les icônes et les réglages de l'émulateur de chaque jeu classé **À vérifier**. Ne remplace jamais une DLL du crack ou de l'émulateur. |
| **Réparer tous les jeux détectés** | Lance la réparation qui convient (Steam/GBE Fork ou Ubisoft/Uplay R2) sur chaque jeu compatible dont le dossier est connu, y compris ceux déjà configurés. |
| **Vider les caches** | Supprime seulement les fichiers qu'on peut retélécharger : mises à jour, listes de succès, icônes et outils d'émulateur. Vos réglages, sauvegardes et copies de sécurité ne sont jamais touchés. À essayer d'abord quand une mise à jour échoue sans cesse. |
| **Revérifier les listes de succès** | Cherche les succès ajoutés par une mise à jour d'un jeu. Cela se fait tout seul tous les 3 jours ; le bouton le fait tout de suite. |
| **Mises à jour automatiques des données de succès** | Activé par défaut. Ne le coupez que si vous entretenez vous-même les fichiers `steam_cache`. |

D'autres réglages ont quitté cet onglet : **Désactiver l'accélération matérielle** et **Jeux
retirés** sont dans **Paramètres > Général**, et **Compte Steam principal** est dans **Paramètres >
Comptes**. Les réglages de réparation des émulateurs ont leurs propres onglets, **Steam / GBE Fork**
et **Ubisoft / Uplay R1/R2** (mode Avancé).

## Diagnostics {#diagnostics}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="Paramètres - Avancé, diagnostics" loading="lazy" decoding="async"></picture><br>
<sub>Les versions, et un clic pour accéder aux dossiers des journaux et des données</sub>
</div>

La carte Diagnostics affiche les versions de l'application et ouvre le dossier des journaux ou celui
des données. **Exporter les journaux (.zip)** réunit tous les journaux dans un seul fichier, avec
votre nom d'utilisateur et toute clé, jeton ou mot de passe masqués. Joignez-le à un rapport de bug ;
voir [Dépannage](troubleshooting.md#open-logs-and-local-data).

## Sauvegarde du profil {#profile-backup}

<div align="center">
<picture><source srcset="../assets/shot/profile-backup-panel-800.webp 800w, ../assets/shot/profile-backup-panel-1280.webp 1280w, ../assets/shot/profile-backup-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/profile-backup-panel.png" width="720" height="528" alt="Paramètres - Avancé, sauvegarde du profil" loading="lazy" decoding="async"></picture><br>
<sub>Exporter le profil et Restaurer le profil, sous Paramètres → Avancé</sub>
</div>

**Exporter le profil…** enregistre vos réglages, vos choix de bibliothèque, presets, thèmes,
jaquettes, fonds, points de restauration GBE et temps de jeu dans un seul fichier `.awbackup`, pour
une réinstallation ou un nouveau PC. Les connexions ne sont jamais enregistrées : reconnectez-vous
ensuite dans **Paramètres > Comptes**. **Restaurer le profil…** vérifie tout le fichier, puis
l'applique au démarrage suivant. Si la restauration échoue, tout est remis comme avant.

**Inclure les copies de restauration** (activé par défaut) garde les copies qui permettent d'annuler un correctif d'émulateur ou une
réinitialisation des succès. Désactivez-le pour un fichier plus léger : une restauration laisse alors
intactes les copies déjà présentes sur le PC.

**Inclure les sauvegardes d’émulateur** (désactivé par défaut) ajoute ce que gardent les émulateurs PC : vos succès, et les parties
que certains jeux rangent avec eux (GSE Saves, Goldberg, CODEX, RUNE, OnlineFix, EMPRESS...). Une
restauration les remet dans les mêmes dossiers, sauf pour un jeu dont la partie est plus récente sur ce
PC, qui reste comme il est. Le fichier peut devenir gros, car certains jeux y gardent des centaines de
mégaoctets. Les parties rangées ailleurs, par exemple dans Documents ou dans le dossier du jeu, ne sont
pas incluses : un outil comme [Ludusavi](https://github.com/mtkennerly/ludusavi) s'en charge.

**Sauvegardes automatiques** écrit le même fichier selon un calendrier : chaque jour, chaque semaine ou toutes les quelques heures, à l'heure choisie, dans un dossier que vous choisissez. **Sauvegardes conservées** (7 par défaut) supprime les plus anciens fichiers automatiques, jamais un fichier que vous avez exporté vous-même. **Attendre la fin du jeu en cours** retient une sauvegarde jusqu'à la fermeture du jeu, et **Sauvegarder maintenant** en fait une tout de suite. La ligne en dessous indique quand la dernière a eu lieu et quand la suivante est prévue.

## Sauvegardes de jeux {#game-saves}

**Sauvegarder à la fermeture d’un jeu** (désactivé par défaut, dans Paramètres > Avancé > Sauvegardes de jeux) sauvegarde les parties du jeu PC que vous venez de fermer, où
qu'elles soient rangées. Il faut [Ludusavi](https://github.com/mtkennerly/ludusavi), un outil gratuit que vous
installez vous-même : AW Next le trouve s'il vient de WinGet, Scoop, Cargo ou Flatpak, et **Choisir…** indique
le fichier que vous avez téléchargé. Ouvrez Ludusavi une première fois pour qu'il trouve vos dossiers de jeux.
L'emplacement des sauvegardes, leur nombre et leur restauration se règlent là-bas. Le dernier résultat
s'affiche sous le réglage. Les jeux console sont ignorés, car leurs parties appartiennent à l'émulateur.

## Réinitialiser les succès d'un jeu {#reset-a-games-achievements}

Ouvrez le menu du jeu, par l'engrenage de sa page ou un clic droit, puis choisissez **Réinitialiser les
succès…**. Chaque succès redevient verrouillé pour que vous puissiez rejouer le jeu, et il est annoncé
comme nouveau quand vous l'obtenez.

<div align="center">
<picture><source srcset="../assets/shot/achievements-800.webp 800w, ../assets/shot/achievements-1280.webp 1280w, ../assets/shot/achievements-1920.webp 1920w, ../assets/shot/achievements.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/achievements.png" width="800" height="493" alt="Une page de jeu avec l'engrenage qui ouvre son menu" loading="lazy" decoding="async"></picture><br>
<sub>L'engrenage à côté du compteur de complétion ouvre le menu du jeu</sub>
</div>

La confirmation liste d'abord les fichiers, et chacun est copié dans
`%APPDATA%\Achievement Watcher Next\backups\achievements\<appid>\<date>\`. Un fichier qui ne peut pas
être copié est laissé tel quel. Les compteurs de progression (`stats.ini`, `stats.bin` et
semblables) sont remis à zéro aussi.

| Source | Réinitialisation |
|---|---|
| Émulateurs Steam (Goldberg / GBE et semblables, Goldberg SocialClub, Uplay R2) | Oui |
| RPCS3, ShadPS4, KytyPS5, Xenia | Oui ; la liste des trophées ou des succès elle-même est gardée |
| Émulateurs Switch, TrophyNX, Greeny, profils Xbox 360, la plupart des portages PC | **Non.** AW Next ne fait que lire la sauvegarde du jeu ou la console. |
| Steam, GOG Galaxy, Ubisoft Connect, EA, Epic, Xbox | **Non.** Votre compte garde ces déblocages ; seul le compte peut les effacer. |

**Restaurer une sauvegarde de succès**, dans le même menu, annule une réinitialisation.

## Reverrouiller un seul succès {#re-lock-a-single-achievement}

Faites un clic droit sur un succès débloqué et choisissez **Reverrouiller ce succès** pour l'obtenir de
nouveau. Les fichiers sont d'abord copiés, comme pour une réinitialisation. Fermez le jeu avant : un
émulateur réécrit ses déblocages quand le jeu se ferme, ce qui annulerait le changement, donc AW Next
refuse tant que le jeu tourne.

Cela marche avec les sauvegardes texte des émulateurs Steam (Goldberg et GSE, CODEX, RUNE, OnlineFix,
RLD!, 3DM, ALI213, TENOKE, Hoodlum, RAZOR1911, CreamAPI), UniverseLAN, Nemirtingas, Uplay R1 et R2,
GreenLuma et LumaPlay, et avec RPCS3, ShadPS4, Xenia, KytyPS5, les portages Xbox 360 et XLLN. Pour les
sauvegardes SmartSteamEmu et SKIDROW, utilisez **Réinitialiser les succès…**.

## Masquer, retirer ou effacer un jeu {#hide-remove-or-clear-a-game}

| Entrée | Ce qui se passe | Comment l'annuler |
|---|---|---|
| **Masquer de l'affichage** | Le jeu quitte les vues de la bibliothèque et les stats, mais reste suivi et notifie toujours. | Dans le menu Collections, ouvrez **Masqués**, faites un clic droit sur le jeu et choisissez **Réafficher**. |
| **Retirer d'AW Next** | Le scan l'ignore. Prévu pour les outils et dossiers qui ne sont pas des jeux. | **Paramètres > Général > Jeux retirés**, tout en bas. |
| **Effacer les infos du jeu…** | Efface tout ce qu'AW Next garde sur le jeu : sauvegardes de succès (copiées d'abord), temps de jeu, cache, réglages propres au jeu et réglages d'émulateur écrits par AW Next. | Rien à annuler : le scan suivant le retrouve comme un nouveau jeu. |

## Renommer un jeu {#renaming-a-game}

**Réglages du jeu > Renommer…** dans le menu du clic droit change le nom sous lequel un jeu
s'affiche, y compris dans les notifications et les dossiers des captures et des clips. La recherche
trouve toujours le nom d'origine. **Rétablir le nom d'origine** revient en arrière.
**Réglages du jeu > Trier comme…** change seulement l'endroit où le jeu se range, par exemple « The Witcher 3 » à W.

**Paramètres > Général > Titres des jeux dans ma langue**, activé par défaut, affiche les jeux Steam
sous leur titre dans votre langue des succès. Un nom que vous avez choisi l'emporte toujours.

## Modifier le temps de jeu d'un jeu {#editing-a-games-playtime}

**Succès et temps de jeu > Modifier le temps de jeu…** dans le menu du clic droit remplace le temps de
jeu total d'un jeu. Tapez des heures (`12.5`) ou des heures et minutes (`12h30` ou `12:30`). Les
sessions suivantes s'y ajoutent. Un jeu que vous possédez sur Steam ne descend jamais sous le temps de
jeu que Steam indique.

## Une autre langue des succès pour un jeu {#a-different-achievement-language-for-one-game}

**Réglages du jeu > Langue des succès** dans le menu du clic droit affiche les succès et notifications
d'un jeu dans une autre langue. **Comme l'application** revient au choix général.

## Ajouter un jeu à la main {#add-a-game-manually}

Le `+` à côté de la recherche de la bibliothèque ajoute un jeu à partir de son titre et de son
exécutable, avec une plateforme et un AppID Steam facultatifs. Servez-vous-en pour un jeu que rien ne
détecte. Il se lance et compte son temps de jeu ; sans succès, il affiche **Pas de succès** et reste
hors des stats de complétion. Ajouter l'AppID plus tard apporte ses succès.

## Définir l'AppID d'un jeu à la main {#set-a-games-appid-by-hand}

Quand un nom de dossier correspond à plusieurs jeux Steam et que le mauvais a été choisi, faites un
clic droit sur le jeu et choisissez **Définir l'AppID manuellement…**. Le choix est gardé pour ce
dossier et écrit dans `steam_appid.txt` ; **Effacer l'AppID manuel** l'annule. **Corriger le fichier
d'identification** dans Game Health fait la même chose depuis le panneau.

## Marquer un succès comme débloqué {#mark-an-achievement-as-unlocked}

Un succès qu'aucune source ne voit (obtenu avant d'installer AW Next, ou jamais enregistré par un
émulateur) peut être marqué avec **Marquer comme débloqué manuellement** dans son menu du clic droit.
**Annuler le déblocage manuel** l'annule. Une réinitialisation l'efface aussi. **Marquer comme débloqué le…** demande d'abord la date et l'heure, et **Changer la date de déblocage…** la corrige ensuite.

## Étapes sous un succès {#steps-under-an-achievement}

Un long succès peut être découpé en étapes que vous écrivez et cochez vous-même. Survolez-le et ouvrez
**Étapes**, ou faites un clic droit et choisissez **Ajouter des étapes**, puis tapez une étape et
appuyez sur Entrée. Les étapes remplissent seulement la barre du succès ; le déblocage vient toujours
du jeu. L'overlay les affiche aussi. **Étapes** dans l'en-tête du jeu exporte la liste pour la
partager, ou en importe une.
**Parcourir les étapes partagées**, dans le même menu, liste les jeux d'étapes envoyés par d'autres
joueurs à la [galerie d'étapes](../gallery/steps/) pour ce jeu et importe celui que vous choisissez ;
**Partager ces étapes** y envoie les vôtres depuis l'app, avec un nom, une description et un crédit.

## Outils d'émulateur et de réparation {#emulator-and-repair-tools}

Les réparations d'émulateur sont dans les onglets **Steam / GBE Fork** et **Ubisoft / Uplay R1/R2** et
dans le menu **Émulateur et outils** de chaque jeu. Avec **Vérifier les mises à jour de GBE Fork**
activé, la version de GBE Fork téléchargée par AW Next est tenue à jour en arrière-plan, vérifiée une
fois par jour au plus. Les guides :

- [Configuration Goldberg / GBE](emulator-setup.md) - diagnostiquer et réparer un jeu Steam émulé
- [Configuration Uplay, R1 et R2](uplay-r2.md) - l'équivalent pour Ubisoft
- [Référence Goldberg / GBE](../goldberg-gbe.md) - formats de fichiers et règles de détection

**Retirer la configuration émulateur d'AW Next** annule seulement ce qu'AW Next a écrit dans le
`configs.user.ini` d'un jeu, jamais vos propres valeurs, et montre d'abord ce qu'il va retirer.

**Appliquer le correctif de succès GOG (UniverseLAN)…** apparaît pour un jeu GOG qui contient une dll
Galaxy. Il installe la version d'UniverseLAN qui correspond et garde la dll d'origine en copie.

**Annuler le changement d'émulateur** dans [Game Health](game-health.md#the-repairs) remet les fichiers
d'origine du jeu après une réparation qui les a remplacés.

> [!WARNING]
> Les réparations font des copies de sécurité, mais elles modifient quand même des fichiers du jeu.
> Ne les utilisez qu'avec des jeux que vous possédez.

<div align="center">

[← Documentation](README.md) · [Dépannage](troubleshooting.md) · [Page du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
