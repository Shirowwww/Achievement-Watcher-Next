---
title: "Les galeries communautaires"
description: "Récupérez un preset de notification ou un thème créé par quelqu'un d'autre, ou envoyez le vôtre à la galerie de la communauté."
---

# Les galeries communautaires

Deux galeries, les mêmes règles.

| | | |
|---|---|---|
| [Galerie de presets](../gallery/) | `.awpreset` | La popup de notification : disposition, typographie, couleurs, animations et son |
| [Galerie de thèmes](../gallery/themes/) | `.awtheme` | Le reste de l'application : fenêtre, barre de titre, bibliothèque, listes de succès, paramètres et overlay |

Pour en utiliser un, téléchargez le fichier, puis passez par **Paramètres > Presets de notification >
Importer** ou **Paramètres > Apparence > Importer**. **Galerie de presets** dans le premier et
**Galerie de thèmes** dans le second ouvrent ces pages depuis l'application. Cette page explique
comment envoyer le vôtre.

## En envoyer un {#sending-one}

Depuis l'application, **Publier dans la galerie…** à côté d'Exporter envoie le fichier qu'Exporter
enregistrerait, une fois vérifié par le lecteur de la galerie elle-même : remplissez le nom, la
description et le crédit, puis appuyez sur **Publier**. Un thème intégré doit d'abord être enregistré
sous votre propre nom. Depuis le site, rien ne quitte votre navigateur avant que vous appuyiez sur
**Publier** :

1. **Exportez-le** : **Paramètres > Presets de notification > Exporter** pour un preset,
   **Paramètres > Apparence > Exporter** pour un thème. Le fichier porte déjà son nom, sa
   description, sa version et ses tags.
2. **Choisissez le fichier** dans le panneau d'envoi de la page de la galerie, ou déposez-le dessus.
3. **Vérifiez ce que dira la carte** : un **nom**, une **description** d'une ligne, des **tags** et un
   **crédit**, remplis d'après le fichier. Seul le nom est obligatoire. Tapez un tag et appuyez sur
   Entrée pour l'ajouter ; cliquez dessus pour le retirer.
4. **Appuyez sur Publier.** Il faut quelques secondes, le temps de fabriquer l'image. Rien n'apparaît
   dans une galerie avant qu'un mainteneur l'approuve.

Un mainteneur voit vos quatre cases à côté de l'image avant toute publication.

| | Preset | Thème |
|---|---|---|
| Fichier | 4 Mo au plus | 8 Mo au plus |
| Rythme | Cinq envois par heure, presets et thèmes confondus | |

## L'image n'est pas à vous d'envoyer {#the-picture-is-not-yours-to-send}

Vous ne pouvez pas joindre de capture d'écran. La galerie fabrique l'image à partir de votre fichier.

Pour un **preset**, elle dessine la popup dans chaque état : un déblocage ordinaire, bronze, argent et
or, 100 % et une étape de progression. La carte en montre un à la fois, avec des flèches pour passer
de l'un à l'autre ; vérifiez donc les six en le créant.

Pour un **thème**, elle dessine le même échantillon de la fenêtre d'AW Next que les Paramètres
montrent avant un import. L'échantillon utilise un texte inventé, donc une carte ne peut jamais montrer
votre bibliothèque, votre compte ou vos fichiers.

## Ce que contient un fichier {#what-travels-in-a-file}

Un **`.awpreset`** contient le preset lui-même, ses images, polices et son, et ses réglages de
l'éditeur. Un **`.awtheme`** contient des couleurs, des dégradés, des réglages d'effets et l'image de
fond éventuelle, rien d'autre. Aucun des deux ne dit quoi que ce soit de votre PC. Le format complet
d'un thème est dans [le format `.awtheme`](../awtheme-format.md).

Un **thème en feuille de style ne s'exporte pas.** Un fichier `.css` posé dans
`%APPDATA%\Achievement Watcher Next\themes` n'est pas un `.awtheme` ; partagez le `.css` lui-même.

## Fonds et autres ressources {#backgrounds-and-other-assets}

Tout ce que contient un fichier part chez tous ceux qui le téléchargent, il doit donc être à vous de
le partager :

- Votre propre création, ou quelque chose dont la licence le permet. Un fond d'écran trouvé en ligne
  ou une police achetée ne le permet généralement pas.
- Pas de logo, de filigrane ni de texte incrusté dans une image.
- Rien qui ferait mauvais effet en fond d'écran au bureau.

Un thème fait seulement de couleurs est le plus facile à accepter.

## Crédit et licence {#credit-and-licence}

Le nom sur une carte est celui de la case **Crédit**. Elle part de l'auteur enregistré dans le
fichier ; changez-le, ou videz la case pour ne mettre aucun nom. Un mainteneur peut ajouter un lien
vers votre profil.

**Tout ce qui figure dans les galeries est publié sous
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).** En envoyant un fichier, vous l'acceptez
et confirmez qu'il s'agit de votre propre travail.

## Ce qui est vérifié {#what-is-checked}

Chaque fichier passe les mêmes vérifications qu'un import dans l'application (format, version,
chemins, types et tailles de fichiers), donc rien ne peut être publié que l'application refuserait.
La galerie demande en plus :

| | |
|---|---|
| Nom de fichier | Tiré du nom donné : minuscules, chiffres et tirets, de 2 à 48 caractères |
| Fichier | 4 Mo pour un preset, 8 Mo pour un thème |
| Image | Fabriquée par la galerie, 500 Ko au plus par état |
| Nom | Unique dans sa galerie |

Rien dans un fichier n'est exécuté pendant les vérifications, et le site ne montre jamais que l'image.

## Ce qui est refusé {#what-gets-refused}

- Le travail de quelqu'un d'autre, sauf s'il est d'accord et que vous le créditez.
- Des images ou polices que vous n'avez pas le droit de partager.
- Une popup qui se fait passer pour autre chose : une fenêtre système, une publicité, une adresse à
  visiter.
- Une publicité, un logo ou un appel à l'action dans une image de fond.
- Des couleurs qui rendent le texte illisible.
- Un quasi-doublon de quelque chose déjà publié.

Un fichier refusé renvoyé est reconnu et n'est pas mis deux fois en attente.

## Mettre à jour ou retirer le vôtre {#updating-or-removing-yours}

Envoyez le nouveau fichier de la même façon, avec une version plus élevée, et indiquez dans la
description qu'il remplace une carte précédente. Pour faire retirer une entrée,
[ouvrez une issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues/new/choose) en
indiquant de quelle carte il s'agit.

## Quand le panneau n'apparaît pas {#when-the-panel-is-not-there}

Le serveur de la galerie ne répond pas. Tout ce qui est publié reste téléchargeable ; seul l'envoi doit
attendre, réessayez plus tard. Il n'y a rien à installer.

## Étapes de succès {#achievement-steps}

La [galerie d'étapes](../gallery/steps/) réunit les étapes que d'autres joueurs ont écrites sous les
succès d'un jeu. Dans AW Next, ouvrez le jeu, puis **Étapes > Parcourir les étapes partagées** pour
voir les jeux d'étapes de ce jeu et en importer un ; **Étapes > Partager ces étapes** envoie les
vôtres depuis l'app, avec un nom, une description et un crédit.
Sur la page, ouvrez un jeu pour lire les étapes de chaque auteur sous ses succès ; **Importer dans
AW Next** ouvre l'app, qui récupère elle-même ce jeu d'étapes dans la galerie et demande avant
d'ajouter quoi que ce soit.

Un jeu d'étapes est du texte brut : aucune image n'est faite et rien ne s'y exécute. Il passe par le
même lecteur que **Importer des étapes**, 512 Ko au plus, compte dans les mêmes cinq envois par heure,
et attend un mainteneur comme le reste.

## Thèmes de Steam Achievement Notifier {#themes-from-steam-achievement-notifier}

Les thèmes SAN ne sont pas publiés ici. Les gens s'échangent les fichiers `.san` directement, SAN
n'offre aucune liste vers laquelle pointer, et les thèmes appartiennent à ceux qui les ont faits.

AW Next peut lire les vôtres : **Paramètres > Presets de notification > Importer un thème SAN** lit un
fichier `.san`, et **Importer depuis SAN sur ce PC** lit les thèmes enregistrés dans SAN. Le thème
devient un preset AW Next ; voir [Presets](presets.md#import-a-theme-from-steam-achievement-notifier).
S'il s'agit de votre propre travail, exportez ce preset et envoyez-le comme n'importe quel autre.

- [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier)

<div align="center">

[← Documentation](README.md) · [Galerie de presets](../gallery/) · [Galerie de thèmes](../gallery/themes/) · [Galerie d'étapes](../gallery/steps/) · [Page du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
