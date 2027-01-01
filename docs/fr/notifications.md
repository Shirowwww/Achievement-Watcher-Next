---
title: "Notifications et popups de succès"
description: "Popups en overlay ou notifications Windows : modes de diffusion, Automatique, sons, position, mode trophées, OBS, captures d'écran souvenirs et clips vidéo."
---

# Notifications et popups de succès

AW Next annonce un déblocage par une notification Windows (toast), par une popup par-dessus le jeu (l'overlay), ou les deux. Le mode par défaut, **Automatique**, choisit le bon pour chaque jeu : la plupart des gens ne changent rien.

Tout ce qui suit se trouve dans **Paramètres > Notification**, sauf les captures d'écran, les clips et la source OBS, qui sont dans **Paramètres > Captures**.

Sous Linux, la notification est celle du bureau (GNOME ou KDE) et l'overlay fonctionne de la même façon. Ne pas déranger et les notifications prioritaires y sont traités dans [Bureaux pris en charge](linux.md#supported-desktops).

<div align="center">
<picture><source srcset="../assets/shot/notifications-panel-800.webp 800w, ../assets/shot/notifications-panel-1280.webp 1280w, ../assets/shot/notifications-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notifications-panel.png" width="720" height="528" alt="Paramètres - Notification"></picture><br>
<sub>Un mode de diffusion, un preset - Automatique s'occupe du reste</sub>
</div>

## Choisir un mode de diffusion {#choose-a-delivery-mode}

| Mode | Ce que vous obtenez |
|---|---|
| **Automatique** (par défaut) | La popup par-dessus le jeu quand elle peut s'afficher, une notification Windows sinon. |
| **Overlay en jeu** | Toujours la popup, même en plein écran exclusif, où elle peut rester invisible. Si elle ne peut pas s'afficher du tout, une notification Windows part à la place. |
| **Notification Windows** | Toujours la notification Windows. |
| **Les deux** | Les deux à la fois. |

La fenêtre de la bibliothèque peut rester fermée : c'est le suivi en arrière-plan qui envoie les notifications.

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-800.webp 800w, ../assets/shot/notification-popup.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup.png" width="440" height="126" alt="Une popup de déblocage" loading="lazy" decoding="async"></picture><br>
<sub>La popup de l'overlay, dessinée par le preset choisi avec l'image du jeu</sub>
</div>

> [!TIP]
> Utilisez les boutons de test après avoir changé de mode. Un test qui marche prouve l'affichage ; un vrai déblocage demande aussi que le jeu soit bien suivi.

### Comment Automatique décide {#how-automatic-decides}

| Situation | Ce qui se passe |
|---|---|
| Rien ne couvre l'écran, ou le jeu est en fenêtré ou en fenêtré sans bordure | La popup par-dessus le jeu. |
| Le jeu est en **plein écran** ordinaire (la plupart des jeux) | Une notification Windows, affichée par-dessus le jeu sans lui prendre le focus. |
| Le jeu est en **plein écran exclusif** (vieux jeux, beaucoup de jeux OpenGL) | Windows n'affiche rien par-dessus. La notification attend dans le Centre de notifications ; son son et la vibration de la manette jouent quand même. Passez le jeu en fenêtré sans bordure pour la voir. |
| La popup ne peut pas être dessinée, ou a échoué | Une notification Windows. Après un échec, les notifications Windows servent pendant dix minutes avant un nouvel essai de la popup. |

Un même déblocage n'est jamais annoncé deux fois. AW Next n'injecte rien dans les jeux.

Le panneau [Game Health](game-health.md) d'un jeu a une ligne Notifications. Elle dit comment la dernière notification a été envoyée et pourquoi, par exemple *Fonctionne - repli Windows actif*, et si Windows l'a retenue.

### Diffusion locale {#local-broadcast}

**Diffusion locale (port 8082)** (mode Avancé) transmet chaque notification à d'autres programmes de ce PC, comme les overlays de stream.

- Elle est activée par défaut, n'est joignable que depuis ce PC et n'affiche rien elle-même.
- Coupez-la si vous ne vous en servez pas.
- La même adresse sert la [source navigateur OBS](#show-unlocks-on-stream-obs).

### Affichage sous Linux {#delivery-on-linux}

Sous Linux, **Affichage sous Linux** règle comment arrive chaque type de notification : déblocages, déblocages rares, 100 % de complétion, chaque émulateur, progression et temps de jeu.

| Choix | Ce que vous obtenez |
|---|---|
| **Automatique** (par défaut) | Suit le mode ci-dessus, et utilise la notification Steam en mode Jeu quand le plugin Decky est installé. |
| **Popup animée** | La popup d'AW Next. |
| **Notification Steam (Decky)** | La notification de Steam elle-même, via le [plugin Decky](#the-decky-plugin). |
| **Notification système** | La notification du bureau. |

## Notifications Windows prioritaires {#priority-windows-notifications}

Les jeux en plein écran et les règles automatiques de Windows peuvent activer **Ne pas déranger**, qui cache les notifications ordinaires. **Notifications prioritaires** laisse passer les déblocages.

1. Activez **Notifications prioritaires**.
2. Windows demande une fois si AW Next a le droit d'en envoyer. Acceptez.

Vous pouvez changer la réponse plus tard dans les paramètres de notification de Windows. Le réglage est désactivé par défaut, ne concerne que les déblocages et complétions (pas la progression ni le temps de jeu) et demande Windows 11. Sous Windows 10, il ne fait rien. Voir [la documentation de Microsoft sur les notifications d'application](https://learn.microsoft.com/en-us/windows/apps/develop/notifications/app-notifications/app-notifications-content).

## Jeux lancés par Steam {#games-steam-runs}

Steam affiche sa propre popup pour les jeux qu'il lance, donc AW Next se tait pour eux par défaut.

- Activez **Jeux du client Steam** pour avoir aussi la notification d'AW Next, avec son son, sa rareté et sa capture. Cela couvre aussi les jeux ajoutés avec SteamTools, LuaTools ou GreenLuma.
- Pour ne garder que celle d'AW Next, désactivez **Steam > Paramètres > Notifications > Je débloque un succès**.

## Apparence et son {#look-and-sound}

### L'apparence de la popup {#the-popups-look}

L'apparence de la popup est un **preset** : dix sont fournis avec l'application, et vous pouvez créer et partager les vôtres. Voir [Presets de notification](presets.md). **Opacité** (30 % à 100 %) règle la transparence de la popup.

### Sons {#sounds}

- **Son** accepte les fichiers `.wav`, `.mp3`, `.ogg`, `.flac`, `.m4a` ou `.aac`. **Aléatoire** joue un des vôtres différent à chaque fois.
- **Son du succès rare**, **Son de complétion à 100 %** et **Son des progressions** (mode Avancé) donnent leur propre son à ces popups, ou **Aucun** pour le silence.
- **Son du bronze**, **Son de l’argent** et **Son de l’or** (mode Avancé) suivent le niveau affiché par la popup, dans les deux affichages de rareté et pour les vrais trophées de console. Laissés sur **Comme les succès**, ils gardent le son des rares s’il s’applique, sinon le son habituel. Chaque niveau a aussi son propre volume.
- Un son choisi pour un jeu dans son propre panneau l'emporte, sauf qu'un jeu réglé en silence reste silencieux.
- Un preset partagé peut apporter son propre son, qui remplace celui choisi ici. Voir [Partager un preset](presets.md#share-a-preset).
- Le volume va de 0 % à 200 % pour la popup. **Volume des rares**, **Volume des platines** et **Volume de la progression** (mode Avancé) donnent à ces popups leur propre volume ; laissés par défaut, ils suivent le volume principal. Les notifications Windows jouent au volume du système.
- La durée suit le preset ou un temps fixe que vous réglez. Les notifications de temps de jeu sont silencieuses.

### Émulateurs et recomp {#emulators-and-recomp}

**Émulateurs et recomp** donne à chaque console son propre preset, son son et son volume :

- **Xbox 360: Xenia, recomp, profiles**
- **PlayStation 3: RPCS3, recomp**
- **PlayStation 4: shadPS4, recomp**
- **PlayStation 5: Kyty**

Les portages PC recompilés suivent le choix de leur console. **Comme le principal** garde les réglages principaux.

## Position et échelle {#position-and-scale}

Choisissez un coin, un bord ou le centre. La position se mesure par rapport à tout l'écran, donc une popup en bas touche le bord de l'écran, pas le haut de la barre des tâches.

- **Repositionner le popup** permet de la faire glisser n'importe où. Cette place personnalisée est gardée telle quelle, et ramenée à l'écran si son moniteur a disparu.
- **Échelle** redimensionne toute la popup.
- **Position par preset**, dans l'onglet **Presets de notification**, donne à un preset sa propre position et sa propre distance au bord, pour qu'un preset d'émulateur se place dans un autre coin. **Comme le principal** suit les réglages ci-dessus, et une position choisie dans le panneau d'un jeu reste prioritaire.
- Avec plusieurs écrans, la popup s'affiche sur l'écran du jeu auquel vous jouez. Les notifications Windows s'affichent toujours sur l'écran principal.

### Popups de progression {#progress-popups}

Les popups de progression annoncent un compteur qui avance (tuer 50 ennemis, parcourir 100 km).

- **Position de la progression** et **Échelle de la progression** (mode Avancé) leur donnent leur propre place et taille.
- **Étapes de progression** (mode Avancé) n'en affiche une que lorsqu'un compteur franchit un nouveau palier de 10, 25 ou 50 % de son objectif. Le déblocage lui-même est toujours affiché.

La liste de l'overlay a ses propres raccourcis clavier (voir le [guide de l'overlay](overlay.md#keyboard-shortcuts-overlay-open)) et se pilote à la manette (voir le [guide de la manette](controller.md)).

### Popups de temps de jeu {#playtime-popups}

Avec **Notifications de temps de jeu** activé, un popup annonce le lancement d'un jeu, puis le temps joué quand il se ferme.

- **Preset au lancement du jeu** et **Preset en fin de session** choisissent le preset de chaque popup : les deux peuvent donc avoir un look différent. **Comme les succès** garde le preset et la position des succès. Un autre preset sert pour tous les jeux, même ceux qui ont leur propre preset, à la position que lui donne **Position par preset**, s'il en a une.
- **Lancement du jeu** et **Fin de session** acceptent ton propre titre et ton propre texte : `{game}` est le nom du jeu, `{duration}` le temps joué. Une case laissée vide garde le texte habituel. Les mêmes mots s'affichent dans le popup et dans les notifications du système.
- **Barre de progression des succès** (éteinte par défaut) ajoute aux deux popups et aux notifications du système une barre avec les succès déjà débloqués, par exemple 12/50. Il faut un jeu dont la bibliothèque a la liste de succès.
- Dans **Presets de notification**, **Début de partie** et **Fin de partie** au-dessus de l'aperçu montrent comment un preset les dessine.

## Comportement par jeu {#per-game-behavior}

Ouvrez le panneau d'outils d'un jeu et choisissez **Notification** pour lui donner son propre preset, sa position, son son ou son échelle.

- Ce que vous ne touchez pas suit le réglage général.
- Les boutons de test y prévisualisent ce jeu avec son image, sans toucher à votre progression.
- Faites un clic droit sur un jeu et choisissez **Couper les notifications de progression** pour faire taire ses popups de progression tout en gardant ses déblocages.
- Pour un jeu qui affiche déjà ses propres popups de succès, faites un clic droit dessus et décochez **Réglages du jeu > Afficher les notifications**. AW Next le suit toujours mais n'affiche plus aucune popup ni notification système pour lui, temps de jeu compris. Les captures, les clips et la source navigateur OBS suivent toujours ses déblocages.

### Succès rares {#rare-achievements}

Un succès rare affiche son taux de déblocage et le style rare du preset :

| Rang | Taux de déblocage |
|---|---|
| **Or** | 5 % ou moins |
| **Argent** | jusqu'à 10 % |
| **Bronze** | jusqu'à 15 % |

Changez ces limites avec **Paramètres > Général > Seuils de rareté** réglé sur Personnalisés (mode Avancé).

### Mode trophées {#trophy-mode}

Réglez **Paramètres > Général > Badges de rareté** sur **Tous, façon trophées PlayStation** pour classer chaque succès selon son taux de déblocage, comme les trophées PlayStation :

| Rang | Taux de déblocage |
|---|---|
| **Or** | moins de 20 % |
| **Argent** | moins de 50 % |
| **Bronze** | sinon, ou quand le taux est inconnu |

**Seuils de rareté** déplace ces limites. Les rangs s'affichent sur la page du jeu, dans l'overlay, le profil et les notifications.

<div align="center">
<picture><source srcset="../assets/shot/trophy-profile-800.webp 800w, ../assets/shot/trophy-profile-1280.webp 1280w, ../assets/shot/trophy-profile.webp 1410w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/trophy-profile.png" width="440" height="95" alt="L'en-tête du profil avec le nombre de trophées platine, or, argent, bronze et communs" loading="lazy" decoding="async"></picture><br>
<sub>Le profil compte chaque déblocage par rang, avec le platine pour les jeux finis</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/trophy-game-panel-800.webp 800w, ../assets/shot/trophy-game-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/trophy-game-panel.png" width="560" height="671" alt="Une page de jeu où chaque succès a un rang or, argent ou bronze" loading="lazy" decoding="async"></picture><br>
<sub>Sur la page d'un jeu, chaque succès porte son rang et la part des joueurs qui l'ont</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/notification-popup-trophy-800.webp 800w, ../assets/shot/notification-popup-trophy.webp 948w" sizes="(max-width: 700px) 100vw, 440px"><img src="../screenshot/notification-popup-trophy.png" width="440" height="126" alt="Une popup de déblocage dans le style or" loading="lazy" decoding="async"></picture><br>
<sub>Un déblocage or avec le preset AW Next</sub>
</div>

### Platine {#platinum}

- Toutes les sources peuvent afficher la popup de platine quand un jeu est fini. Le succès « obtenir tous les succès » d'un jeu compte comme son platine. Un succès « collecter tous les trophées » compte aussi quand c'est le dernier que vous débloquez : la popup de platine le montre alors une seule fois, avec son nom et son icône.
- Avec un compte PlayStation connecté dans **Paramètres > Comptes**, un jeu sorti aussi sur PlayStation utilise sa vraie liste de trophées : chaque succès prend le rang du trophée correspondant, et le vrai platine s'affiche avec son nom et son icône. Les émulateurs PlayStation gardent leurs propres trophées.
- Par défaut, le platine arrive quand le jeu de base est terminé, comme sur PlayStation, sans les DLC. **Paramètres > Notification > Le platine exige** passe de **Jeu de base** à **Tout, DLC compris**. Avec **Tout, DLC compris**, le succès platine propre à un jeu, obtenu avant le reste de la liste, s'affiche comme un succès ordinaire. Le platine arrive quand tout est débloqué.
- **Paramètres > Notification > Images des trophées PlayStation** (désactivé par défaut) donne à un déblocage l'image de son trophée PlayStation quand cette image n'a pas de fond. Beaucoup de trophées sont eux aussi de simples carrés : ceux-là, et les jeux sans liste PlayStation, gardent leur image habituelle.
- Dans un jeu avec DLC, **Platine seulement** sur la page du jeu cache ce dont le platine n'a pas besoin.
- **Platine solo**, sur la même page, laisse les succès multijoueur et en ligne d'un jeu hors de son platine. Clic droit sur un succès pour l'exclure ou le compter à nouveau.

Les succès que Steam a retirés d'un jeu ne comptent plus : ils restent grisés en bas de sa liste, marqués *Retiré de Steam*. AW Next le remarque sous 3 jours, ou tout de suite avec **Paramètres > Avancé > Revérifier les listes de succès**.

## Afficher les déblocages en stream (OBS) {#show-unlocks-on-stream-obs}

Capturer la popup comme une fenêtre ne marche pas, car elle ne vit que quelques secondes. Utilisez plutôt une source **Navigateur**.

1. Dans **Paramètres > Captures > Source navigateur OBS** (mode Avancé), **Aperçu** ouvre la page dans votre navigateur avec un déblocage d'exemple toutes les dix secondes, et **Copier le lien** copie son adresse.
2. Dans OBS : **+ > Navigateur**, puis collez l'adresse dans **URL**.
3. Choisissez n'importe quelles **Largeur** et **Hauteur**. La carte remplit le cadre.

La source montre le même preset, la même image et la même rareté que la popup, et les boutons de test s'y affichent quel que soit le mode de diffusion.

> [!TIP]
> **Une source plus grande donne une carte plus nette.** Faites la source environ deux fois plus grande que le preset et réduisez-la de moitié dans votre scène. `http://127.0.0.1:8082/obs/_config` donne les deux tailles.

### Options {#options}

Ajoutez-les à l'adresse, `?first=x&then=y` :

| Option | Effet |
|---|---|
| `?test=1` | Un déblocage d'exemple toutes les dix secondes, pour placer la source. Retirez-le ensuite. |
| `?scale=2` | Un zoom fixe au lieu de remplir la source. `?scale=app` utilise l'échelle réglée dans les Paramètres. |
| `?duration=8000` | Garde chaque carte à l'écran ce nombre de millisecondes. |
| `?sound=1` | Joue le son de la notification dans la source, pour qu'il arrive au stream sans capturer le son du bureau. Cochez **Contrôler l'audio via OBS** sur la source. |
| `/obs/preset/Xbox/` | Utilise ce preset pour le stream, quel que soit celui du bureau. Vos propres presets marchent aussi. |

### Remarques {#notes}

- La page reste vide entre deux déblocages et ne coûte rien tant qu'aucun n'arrive.
- Seul ce PC peut y accéder.
- Seule la première copie d'AW Next sert l'adresse. Si une deuxième copie, ou un autre programme, occupe le port 8082, la source reste vide : fermez l'intrus et elle se reconnecte en quelques secondes.
- Si la source reste vide lors d'un vrai déblocage, vérifiez que les boutons de test marchent, puis que la ligne **Diffusion locale (port 8082)** est activée.

## Les succès sur les pages de la bibliothèque Steam {#achievements-on-steams-library-pages}

Steam n'affiche aucun succès pour un raccourci non-Steam. Deux extensions comblent ce manque :

- Le plugin Millennium (dans le dossier `millennium/` du dépôt) les ajoute à la page du raccourci : la section Succès de Steam, le compteur, la liste complète et l'onglet « Votre contenu » de Big Picture. Un raccourci est mieux reconnu quand il lance le même exe que l'**Exécutable** du jeu dans AW Next.
- L'extension Playnite dans `playnite/` fait de même pour une bibliothèque Playnite, et marche aussi quand AW Next est fermé, à partir de la liste de son dernier scan.

Le README de chacun explique l'installation. Sous Windows, AW Next tient les deux à jour une fois installés.

### Écrire votre propre plugin {#write-your-own-plugin}

Connectez-vous à `ws://127.0.0.1:8082` et demandez un jeu :

```json
{ "cmd": "bridge-game", "id": "r1", "exe": "D:\\Games\\Pinyon Shift\\pinyon_shift.exe", "launchOptions": "", "steamAppId": 0, "name": "Forza Horizon" }
```

Tous les champs sauf `cmd` sont facultatifs. AW Next essaie l'exe, un dossier de jeu ou une ROM dans les options de lancement, l'AppID Steam, un lanceur dans le dossier du jeu, le nom de l'exe, puis le titre exact, et répond « introuvable » quand une étape correspond à plusieurs jeux. La réponse :

```json
{ "cmd": "bridge-game", "id": "r1", "bridge": 1, "found": true,
  "game": { "id": "x360-4D5309C9", "name": "Forza Horizon", "total": 50, "unlocked": 12,
    "achievements": [{ "id": "1", "name": "...", "description": "...", "icon": "https://...", "iconLocked": "https://...",
      "hidden": false, "rarity": 12.5, "unlocked": true, "unlockedAt": 1790000000 }] } }
```

- `unlockedAt` est en secondes Unix. `rarity` et `progress` (`{ "current": 6, "max": 50 }`) n'apparaissent que s'ils sont connus. Une icône stockée sur ce PC arrive sous la forme d'une adresse `http://127.0.0.1:8082/bridge/icon/...`.
- Quand un déblocage du flux porte l'`id` du jeu dans `appID`, redemandez pour actualiser.
- Seules les pages de Steam (`https://steamloopback.host`) et les programmes natifs peuvent se connecter ; les sites web sont refusés. Un mot de passe websocket, s'il est défini, est exigé.
- Ne vous connectez pas en `?client=decky` : ce nom est réservé aux plugins Decky jusqu'à la 0.1.0, et dit à AW Next que Steam affiche les notifications.

## Le plugin Decky {#the-decky-plugin}

Sous Linux, le plugin Decky affiche les notifications d'AW Next comme des notifications Steam en mode Jeu, et ajoute un panneau d'accès rapide avec vos succès, dans la langue d'AW Next. Il parle à AW Next par un pont local, jamais par le réseau.

- AW Next écrit `aw-next-decky/bridge.json` à côté d'un socket dans votre dossier d'exécution (`$XDG_RUNTIME_DIR`). Seul votre utilisateur peut lire les deux, et le fichier contient un jeton créé à chaque lancement d'AW Next.
- Le plugin rend compte de chaque notification : remise à Steam, affichée, cliquée ou en échec.
- Si Steam n'a pas reçu la notification en 2,5 secondes, ou si le plugin signale un échec, AW Next affiche sa propre popup à la place. Une notification n'apparaît jamais deux fois.
- Les plugins jusqu'à la 0.1.0, qui lisent la diffusion locale, fonctionnent encore pour l'instant. Mettez le plugin à jour.

Le [README](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/decky/README.md) du plugin explique comment le compiler et l'installer.

## Captures souvenirs {#screenshot-souvenirs}

**Capture au déblocage** (**Paramètres > Captures**) enregistre une image de l'écran juste après l'apparition d'un succès, popup comprise.

- Le fichier est `<folder>\<game>\<achievement> - <date>.png`.
- Le dossier est `Pictures\Achievement Watcher Next` sauf si vous en choisissez un autre ; **Ouvrir le dossier** l'ouvre.
- Avec plusieurs écrans, c'est l'écran du jeu qui est capturé.
- L'image est prise une fois le texte de la popup dessiné et immobile. Une popup qui ne dessine rien en 15 secondes n'a pas de capture ; son clip est quand même enregistré.

**Captures HDR** (mode Avancé, Windows) est réglé sur **Automatique** : quand le HDR de Windows est actif sur l'écran du jeu, les couleurs sont converties pour que l'image ne paraisse pas délavée. Si cela échoue, une capture normale est prise, donc rien n'est perdu.

**Pour quels succès**, dans la partie captures d’écran comme dans la partie clips de **Paramètres >
Captures**, choisit les raretés à capturer : des captures d’écran pour les bronzes et des clips pour
les argents et les ors, par exemple. Les raretés sont celles que montrent vos notifications, et tout
est capturé tant que vous n’avez rien choisi.

**Alerte de taille**, plus bas, est désactivée au départ. Choisissez une taille et AW Next vous
prévient une fois quand vos captures d’écran et vos clips la dépassent ensemble. La page montre
aussi la place qu’ils prennent en ce moment. Rien n’est jamais supprimé à votre place.

## Clips vidéo {#video-clips}

**Clip vidéo au déblocage** (**Paramètres > Captures**) marche comme la vidéo de trophée d'une console. Il est désactivé tant que vous ne l'activez pas.

1. Pendant qu'un jeu suivi tourne, les dernières secondes de jeu sont gardées en mémoire.
2. Quand un succès apparaît, le passage autour est enregistré sous `<folder>\<game>\<achievement> - <date>.mp4`, dans `Videos\Achievement Watcher Next` sauf si vous choisissez un autre dossier.
3. Des succès débloqués à peu d'intervalle partagent un clip, sauf si **Succès rapprochés** est réglé sur **Un par succès**.

<div align="center">
<picture><source srcset="../assets/shot/video-clip-panel-800.webp 800w, ../assets/shot/video-clip-panel-1280.webp 1280w, ../assets/shot/video-clip-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/video-clip-panel.png" width="720" height="528" alt="Paramètres, Captures : la section Clip vidéo avec son interrupteur" loading="lazy" decoding="async"></picture><br>
<sub>La section Clip vidéo se trouve dans l'onglet Captures et reste désactivée tant que vous ne l'activez pas</sub>
</div>

### Réglages des clips {#clip-settings}

La plupart des lignes n'apparaissent qu'en mode Avancé. La taille indiquée en dessous est le maximum qu'un clip peut prendre.

| Réglage | Choix | Par défaut |
|---|---|---|
| Durée du clip | 10 à 60 secondes | 20 s |
| Avant le succès | De 0 seconde au clip entier. Augmentez-le si les notifications arrivent tard dans les jeux lourds | La moitié du clip |
| Format | H.264, HEVC ou AV1, en MP4 | H.264 |
| Résolution | Écran, 2160p, 1440p, 1080p ou 720p, jamais au-dessus de l'écran | 1080p |
| Images par seconde | 30 FPS, 60 FPS ou Libre (la fréquence de votre écran) | 30 FPS |
| Qualité | Basse, Moyenne ou Haute | Moyenne |
| Son | Le jeu seulement, ou tout le PC | Jeu seulement |
| Zone filmée | La fenêtre du jeu, ou l'écran entier | Fenêtre du jeu |
| Succès rapprochés | Un clip pour tous, ou un par succès | Un clip |
| Enregistreur (Windows) | AW Next, NVIDIA Instant Replay ou AMD Instant Replay | AW Next |
| Supprimer le replay du pilote | Activé ou Désactivé | Désactivé |
| Relier les sauvegardes proches | Activé ou Désactivé | Désactivé |

### Bon à savoir {#good-to-know}

- **Coût.** Rien ne tourne tant qu'aucun jeu ne tourne. L'enregistrement utilise l'encodeur vidéo de la carte graphique, bien moins de 1 % du processeur et environ 70 à 110 Mo de mémoire. Rien n'est écrit avant un déblocage.
- **Format.** H.264 se lit partout, Discord et téléphones compris. HEVC et AV1 font des fichiers plus petits ; AV1 demande une GeForce RTX 40, une Radeon RX 7000, une Intel Arc ou plus récente. Sans le format choisi, le clip est enregistré en H.264. Une carte sans encodeur H.264 enregistre avec le processeur, en 1080p et 30 FPS au plus.
- **Fenêtre du jeu** filme le jeu seul, sans les autres fenêtres ni les popups d'AW Next. Sous Windows 10, l'écran est recadré sur la fenêtre du jeu, donc une fenêtre posée sur le jeu apparaît. **Écran entier** filme l'écran du jeu, popups comprises. Un très vieux jeu en plein écran exclusif peut donner des images noires.
- **Jeu seulement** laisse de côté le chat vocal et la musique. Quand ce n'est pas possible, tout le PC est enregistré.
- Avec le HDR de Windows actif, les clips reçoivent la même correction de couleurs que les captures.
- Si l'enregistreur ne répond plus, AW Next le relance, et abandonne pour ce jeu après cinq essais.
- Avec **NVIDIA ou AMD Instant Replay**, c'est le pilote graphique qui enregistre. Après chaque déblocage, il enregistre son replay, et le déblocage est découpé dans ce fichier sans réencodage ; pour AMD, AW Next appuie sur votre raccourci d'enregistrement d'Instant Replay. Activez d'abord Instant Replay et la capture du bureau dans la NVIDIA App ou AMD Software. **Supprimer le replay du pilote** efface ensuite seulement le fichier enregistré pour ce clip, et seulement si rien ne l'a modifié. **Relier les sauvegardes proches** garde chaque replay jusqu'à 145 secondes (32 fichiers ou 16 Go au plus), pour qu'un déblocage proche d'un précédent soit découpé à cheval sur les deux.

## Revoir un souvenir {#seeing-a-souvenir-again}

- Faites un clic droit sur un succès débloqué et choisissez **Voir la capture** ou **Voir le clip** pour l'ouvrir dans une visionneuse, avec **Afficher dans le dossier** pour trouver le fichier.
- Dans l'overlay en jeu, les petits boutons sous **Débloqué** ouvrent la même visionneuse. À la manette, gauche et droite font défiler, A lit un clip et B ferme.
- Renommer le jeu ou changer la langue de l'application ne perd pas le lien.

## Si un test ou un déblocage n'apparaît pas {#if-a-test-or-unlock-does-not-appear}

1. Vérifiez que les notifications sont activées, et lisez la ligne Notifications du panneau **[Game Health](game-health.md)** du jeu.
2. Vérifiez que le suivi en arrière-plan tourne.
3. Pour la popup, choisissez un preset valide et testez de nouveau hors d'un jeu en plein écran exclusif, ou utilisez **Automatique**.
4. Si un jeu en plein écran ou Ne pas déranger cache les notifications Windows, activez **Notifications prioritaires** et acceptez la demande de Windows.
5. Vérifiez AW Next dans les paramètres de notification de Windows.
6. Ouvrez **Paramètres > Avancé > Diagnostics** et regardez les journaux.

Si cela ne suffit pas, voir [Dépannage](troubleshooting.md#notifications-do-not-appear).

<div align="center">

[← Documentation](README.md) · [Page du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
