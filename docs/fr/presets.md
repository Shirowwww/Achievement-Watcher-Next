---
title: "Presets de notification"
description: "L'apparence de la popup de déblocage : les dix presets fournis, l'onglet Presets de notification, et le partage de votre propre fichier .awpreset."
---

# Presets de notification

Un **preset** est l'apparence de la popup qui s'affiche par-dessus le jeu : sa disposition, ses
couleurs, son animation, et la façon dont elle montre un déblocage rare ou une complétion à 100 %.
Choisissez-en un dans **Paramètres > Notification > Preset** (le bouton grille à côté les montre
tous en images), créez le vôtre dans **Paramètres > Presets de notification**, ou importez-en un
qu'on vous a partagé.

> [!NOTE]
> Les presets ne servent qu'à la popup. Avec **Type de notification** réglé sur *Notification
> Windows*, ils ne sont pas utilisés et l'onglet Presets de notification est masqué.

## Les presets fournis {#the-bundled-presets}

| Preset | À quoi il ressemble |
| --- | --- |
| **AW Next** | Celui par défaut : les couleurs de l'application, une barre d'accent à gauche, une icône ronde et le nom du jeu au-dessus du succès. |
| **Steam Modern** | Une carte bleu nuit avec le logo Steam derrière le texte, qui monte depuis le bas. |
| **Steam Original** | Une copie de la popup que dessine aujourd'hui le client Steam. |
| **Epic Games** | Plat et neutre, avec un simple trait sur le bord gauche. |
| **PlayStation** | Le long panneau gris vers noir de la console, avec le logo PlayStation qui pulse à droite. |
| **Xbox** | Une pilule sombre avec un anneau vert qui tourne autour de l'icône. |
| **Cover** | L'image du jeu en fond, avec le plus gros texte de la série. |
| **Glass** | Transparent et discret, sans couleur jusqu'à un déblocage rare ou à 100 %. |
| **Arcade** | Vert sur noir, comme un vieux terminal. Un déblocage rare passe à l'ambre. |
| **Slim** | Deux fois moins haut que les autres, sur noir pur, pensé pour les écrans OLED. |

Tous les presets ont la même largeur, donc en changer ne décale jamais la popup.

### Les quatre états que dessine chaque preset {#the-four-states-every-preset-draws}

| État | À quoi il ressemble |
| --- | --- |
| **Normal** | La couleur propre du preset. |
| **Rare** | Or à 5 % ou moins, argent jusqu'à 10 %, bronze jusqu'à 15 % (limites réglables dans **Paramètres > Général > Seuils de rareté**), avec le taux de déblocage affiché sur la carte. |
| **Complétion à 100 %** | Un rendu plus lumineux avec un double bord. |
| **Progression** | Une barre de progression avec une étiquette `actuel/max - %`. |

Chaque console peut avoir son propre preset et son propre son dans **Paramètres > Notification >
Émulateurs et recomp**. Un preset joue le son choisi dans l'onglet Notification, sauf s'il apporte le
sien (voir [Partager un preset](#share-a-preset)). **Opacité**, dans l'onglet Notification, règle la
transparence de la popup.

> [!NOTE]
> Les anciens noms de presets marchent toujours : `Shirow`, `Default`, `Midnight` et `xqjan`
> deviennent **AW Next**, `Steam` devient **Steam Modern**, `PS4` et `PS5 enhanced` **PlayStation**,
> `Xbox 360` et `Xbox One` **Xbox**, `Game Cover` et `Sunset` **Cover**, `Clean`, `Modern` et
> `Smooth Pop` **Glass**, `Neon Future` et `LAZ0RBOX` **Arcade**, et les presets communautaires
> `ArmsofGod`, `Epic Preset` et `mudoss` deviennent **Pantheon**, **Onyx** et **Outline**. `Hexagon`,
> `Indiana` et `TigerDX Award` reviennent à **AW Next**. Un preset à vous portant l'un de ces noms
> passe en premier.

## Créer le vôtre {#design-your-own}

Le concepteur est l'onglet **Paramètres > Presets de notification**. Tout se règle avec des contrôles
ordinaires : aucun code ni fichier à modifier.

1. Choisissez un point de départ, ou appuyez sur **Surprends-moi**.
2. Changez les contrôles en regardant l'aperçu en direct.
3. Appuyez sur **Créer le preset**. Rien n'est enregistré avant cela.

<div align="center">
<picture><source srcset="../assets/shot/notification-preset-panel-800.webp 800w, ../assets/shot/notification-preset-panel-1280.webp 1280w, ../assets/shot/notification-preset-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/notification-preset-panel.png" width="720" height="529" alt="Presets de notification"></picture><br>
<sub>Partez d'un design complet, puis façonnez-le sous un aperçu en direct de la vraie popup, qui reste à l'écran pendant que les contrôles défilent</sub>
</div>

### Points de départ {#starting-points}

La première rangée contient quatorze designs complets (*Classic*, *Aurora*, *Neon*, *Cover*,
*Minimal*, *Console*, *Terminal*, *Slate*, *Paper*, *Ember*, *Frost*, *Poster*, *Pixel* et *Ribbon*).
En choisir un règle tous les contrôles d'un coup ; gardez-le ou modifiez-le. **Surprends-moi** crée un
design au hasard. **Dupliquer** garde le design actuel sous un nouveau nom, pour que **Créer le
preset** ajoute un preset au lieu de remplacer celui de départ.

### L'aperçu {#the-preview}

L'aperçu est la vraie popup, et il reste en haut pendant que les contrôles défilent.

| Contrôle | Ce qu'il montre |
| --- | --- |
| **Carte** | La popup à sa taille réelle. |
| **Comparer** | Tous les états côte à côte, avec les deux popups de temps de jeu. |
| **Écran** | La popup sur un faux écran (de 720p à 4K), à sa vraie taille et à sa position. **Position** et **Échelle** s'y modifient. |
| **Normal / Rare / 100 % / Progression** | L'état à afficher. **Début de partie** et **Fin de partie** montrent les popups de temps de jeu, avec tes propres mots si tu en as écrit (Paramètres > Notification > Temps de jeu). |
| **Lire** | Joue une fois l'entrée, la tenue et la sortie de la popup. |
| **Arrière-plan** | Ce sur quoi la popup est posée : rien, une scène sombre, une claire, ou une image de votre bibliothèque. |

Le champ au-dessus des groupes filtre les contrôles pendant la saisie. **Ctrl+Z** et **Ctrl+Y**
annulent et rétablissent.

### Les contrôles {#the-controls}

En mode **Simple**, la partie **Avancé** de chaque groupe est masquée.

| Groupe | Ce qu'il règle |
| --- | --- |
| **Disposition et taille** | La place de l'icône, l'alignement du texte, la largeur, les espacements, et l'affichage du nom du jeu. |
| **Texte** | La police (une parmi cinq, ou votre propre fichier TTF, OTF, WOFF ou WOFF2 de 4 Mo au plus), les tailles, le nombre de lignes et les couleurs. En Avancé : graisse, majuscules, espacement, ombre et contour. |
| **Couleurs et fond** | Une couleur, un dégradé, l'image du jeu (la bannière du magasin, ou la grande image sans le titre) ou votre propre image, assombrie ou floutée derrière le texte, plus la couleur du texte, l'accent et l'opacité. En Avancé, une texture, et un zoom lent sur l'image tant que le popup est affiché. |
| **Icône** | Taille et forme (carré arrondi, cercle, squircle, hexagone ou losange), et en Avancé une bordure et un halo. Un **logo** (PNG, JPEG, GIF, WebP ou BMP, 5 Mo au plus) peut se placer derrière le texte. |
| **Bordure et coins** | L'arrondi des coins, la barre d'accent ou le contour et son épaisseur. |
| **Ombre et halo** | La profondeur de l'ombre, le halo, et s'il pulse pendant l'affichage. |
| **Animation et durée** | D'où la popup arrive et par où elle part, et combien de temps elle reste. En Avancé : distance, vitesse et courbes. |
| **Rare et 100 %** | Les couleurs pour rare et 100 %, une teinte sur toute la carte, la barre de progression, et un badge avec le taux de déblocage. En Avancé : les paliers argent et bronze et un cadenas pour les succès cachés. |
| **Son** | Un son pour ce preset seulement. Laissez **Réglage de l'app** pour utiliser celui de l'onglet Notification. |

| Bouton | Ce qu'il fait |
| --- | --- |
| **Aperçu** | Affiche le design comme une vraie popup à l'écran, sans l'enregistrer. |
| **Créer le preset** | L'enregistre et le sélectionne. Quand le nom est celui d'un preset que vous avez créé, il devient **Mettre à jour le preset** et le remplace. |
| **Modifier un preset** | Recharge l'un de vos presets dans les contrôles. |
| **Réinitialiser** | Remet les contrôles sur le design par défaut. Rien ne change sur le disque. |
| **Renommer** / **Supprimer** | Apparaissent une fois l'un de vos presets chargé. Les réglages qui l'utilisaient suivent le nouveau nom. |
| **Exporter** / **Importer** | Déplacent un preset vers un autre PC : voir [Partager un preset](#share-a-preset). |

Seuls les presets faits avec le concepteur se modifient ou se suppriment ; ceux fournis ne changent
jamais. Vos presets sont dans `%APPDATA%\Achievement Watcher Next\presets\Users Presets` et survivent
aux mises à jour.

### L'éditeur de mise en page {#the-layout-editor}

**Éditeur**, sous l'aperçu, ouvre le design en plein écran : la carte au milieu, ses calques à
gauche, les réglages de l'élément choisi à droite.

<div align="center">
<picture><source srcset="../assets/shot/preset-editor-800.webp 800w, ../assets/shot/preset-editor-1280.webp 1280w, ../assets/shot/preset-editor-1920.webp 1920w, ../assets/shot/preset-editor.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/preset-editor.png" width="800" height="493" alt="L'éditeur de mise en page : les outils pour ajouter des éléments en haut, les calques à gauche, la carte au milieu avec le choix de l'état et de l'arrière-plan en dessous, et les réglages à droite" loading="lazy" decoding="async"></picture><br>
<sub>L'éditeur de mise en page : calques à gauche, carte au milieu, réglages à droite</sub>
</div>

- Faites glisser pour déplacer, tirez un coin pour redimensionner, utilisez la poignée ronde pour tourner.
- **?** liste tous les raccourcis et rejoue la courte visite.

| | Ce qu'il fait |
| --- | --- |
| **Ajouter** | Un texte, une image, un rectangle, une ellipse, une ligne, ou une icône (trophée, médaille, couronne, étoile et d'autres). Un GIF ou un WebP animé (5 Mo au plus) se joue sur la carte. |
| **Image du jeu** | Le logo, la jaquette, la bannière ou l'icône du jeu dont le succès se débloque. Chaque jeu montre ses propres images ; sans logo, la place reste vide. |
| **Lumière qui tourne** | Une lumière qui court le long du bord de la carte, ou de n'importe quel rectangle ou ellipse, à la vitesse choisie. Elle prend la couleur du palier ou la tienne, et suit le bord quand une longue description agrandit la carte. |
| **Mots de la popup** | Un texte peut contenir `{game}`, `{title}`, `{detail}`, `{rarity}`, `{tier}`, `{unlocked}`, `{total}`, `{dlc}`, `{level}`, `{rank}` et `{xp}`, remplacés par le nom du jeu, le succès, sa description, son taux de déblocage, son palier, combien de succès tu as et combien le jeu en compte, le DLC dont il fait partie, le niveau ou le rang de ton profil, ou les points qu'il rapporte. Les trois derniers restent vides tant que **Niveau du profil** n'est pas activé dans les paramètres. |
| **Remplissage et effets** | Couleur, dégradé, ou couleur du palier de la popup (bronze, argent ou or). Ombre, halo, coins arrondis, traits pointillés, miroir. Une forme réglée en **transparente** perce un trou dans la carte. |
| **Un état à la fois** | **Modifier : tous** change un élément pour tous les états ; **Modifier : or seulement** (ou l'état affiché) le change pour cet état seul. Le choix reste d'un élément à l'autre et suit l'état que tu affiches, jusqu'à ce que tu choisisses Tous. **Visible** marche de la même façon : une couronne peut n'apparaître que sur les déblocages or. |
| **Mouvement** | Comment chaque élément arrive (fondu, montée, zoom, frappe et d'autres), après quel délai, et s'il continue de bouger (pulsation, flottement, rotation, reflet). La **Frise** en bas montre et règle le moment où chacun arrive. |
| **Calques** | L'œil masque un élément, le cadenas le fige, les flèches changent l'ordre. **Maj** ou **Ctrl** + clic en sélectionne plusieurs ; **Ctrl+C** et **Ctrl+V** les copient, y compris dans un autre preset. |

## Personnaliser un preset fourni {#customize-a-bundled-preset}

**Personnaliser un preset** (mode Avancé), en haut du concepteur, change quelques éléments d'un preset
fourni avec l'application : **fond**, **couleur du texte**, **accent**, **bordure**, **halo**,
**police** et **logo**. Cochez ce que vous voulez changer. Seuls vos changements sont enregistrés,
par-dessus le preset fourni, donc quand une mise à jour améliore ce preset, votre version en profite.

<div align="center">
<picture><source srcset="../assets/shot/preset-customize-panel-800.webp 800w, ../assets/shot/preset-customize-panel-1280.webp 1280w, ../assets/shot/preset-customize-panel.webp 1500w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/preset-customize-panel.png" width="720" height="529" alt="Personnalisation du preset AW Next avec un fichier de police et un logo, en aperçu direct" loading="lazy" decoding="async"></picture><br>
<sub>AW Next avec son propre fichier de police et un logo en haut à droite : seules les sections cochées changent</sub>
</div>

- Cela marche avec les presets fournis qui dessinent la carte standard. Les presets communautaires
  (Batman, Onyx, Outline et d'autres) ont leur propre disposition et ne sont pas proposés.
- Un preset personnalisé ne s'exporte pas. Pour partager un design, créez-le dans le concepteur.
- La source navigateur OBS affiche le preset fourni sans vos changements.
- Un grand halo ou une large bordure peut être coupé au bord de la popup.

## Importer un thème de Steam Achievement Notifier {#import-a-theme-from-steam-achievement-notifier}

Les thèmes de **Steam Achievement Notifier** (SAN) arrivent entiers et s'affichent et bougent comme
dans SAN. Deux boutons de l'onglet **Presets de notification** les importent :

- **Importer un thème SAN** lit un fichier `.san`, ou le `usertheme.json` d'un thème que SAN a déjà
  décompressé.
- **Importer depuis SAN sur ce PC** importe tous les thèmes enregistrés dans SAN sur ce PC. Les quatre
  thèmes utilisés (normal, semi-rare, rare et 100 %) deviennent un seul preset, `SAN - <theme name>` (nom du thème),
  et chaque autre thème un preset à part. Le relancer met ces presets à jour au lieu d'ajouter des
  copies.

Le preset emporte les images, la police et les sons du thème, donc SAN n'est plus nécessaire ensuite,
et il s'exporte en `.awpreset`. **Modifier un preset** affiche les réglages propres du thème pour le
palier de l'aperçu (carte, fond, texte, halo, contour et icône), avec **Dessiné par** pour dessiner ce
palier avec un autre thème SAN importé et **Image du trophée** pour suivre le palier ou toujours
montrer une couleur. **Revenir au thème importé** annule vos changements.

La carte SAN utilisée par une notification suit vos réglages de rareté dans AW Next. Un son rare ou
100 % choisi dans AW Next l'emporte sur celui du thème, et la position et la taille viennent de
l'onglet **Notification**. Après un import, un rapport liste ce qui n'a pas pu suivre.

### Ce qui est vérifié avant toute installation {#what-is-checked-before-anything-is-installed}

Un fichier de thème vient du PC de quelqu'un d'autre, il passe donc les mêmes vérifications qu'un
`.awpreset` : rien n'y est exécuté, seules les images, polices et sons en sont extraits, dans des
limites de taille, et un import raté laisse vos presets intacts.

## Partager un preset {#share-a-preset}

**Exporter** et **Importer**, dans l'onglet **Presets de notification**, déplacent un preset sous la
forme d'un seul fichier `.awpreset`, avec ses images, polices et son.

La [galerie de presets](../gallery/) réunit ces fichiers : **Galerie de presets** l'ouvre, et
**Publier dans la galerie…** envoie le vôtre depuis l'application. Ce que doit être un envoi est expliqué dans
[Les galeries communautaires](community-galleries.md).

**Exporter** enregistre ce que montre la carte, sous le nom du champ **Nom**, même si vous ne l'avez
pas encore créé. Rien de votre PC ne part avec : aucun chemin, aucun nom de compte, aucun de vos
réglages.

**Importer** vérifie le fichier et l'installe. Si le nom est déjà pris, choisissez **Garder les deux**
(l'import devient `Nom (2)`) ou **Remplacer**. Le preset importé est sélectionné et apparaît dans
**Modifier un preset**, d'où vous pouvez le réexporter ou le supprimer.

### Ce qui est vérifié avant toute installation {#what-is-checked-before-anything-is-installed-1}

Le fichier entier est refusé, jamais installé à moitié, quand :

- ce n'est pas un paquet de preset, ou son fichier de description manque ou est abîmé ;
- il demande une version plus récente d'AW Next ;
- il contient un programme, un script, ou quoi que ce soit hors de `preset/` et `sounds/` ;
- un chemin à l'intérieur pointe hors de son propre dossier.

Rien dans un paquet n'est exécuté pendant la vérification. Le preset s'affiche ensuite dans la même
fenêtre isolée qu'un preset fourni.

### Ce que contient un paquet {#what-a-package-contains}

```text
manifest.json     name, description, author, version, tags, format version,
                  minimum AW Next version, and the designer settings
preset/           index.html, style.css, images and fonts (relative paths only)
sounds/           optional audio, added to your sound list on import
```

Un import ne change jamais le son que vous avez choisi et n'écrase jamais l'un des vôtres : un fichier
différent portant le même nom arrive en `nom (2)`. Le champ `author` n'est rempli que si vous avez mis
votre nom dans le preset vous-même.

<div align="center">

[← Documentation](README.md) · [Notifications](notifications.md) · [Page du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
