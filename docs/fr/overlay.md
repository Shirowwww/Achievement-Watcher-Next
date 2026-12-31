---
title: "Liste des succès en jeu (overlay)"
description: "La liste des succès en jeu ouverte avec Ctrl+Maj+K : recherche, filtres, rareté, descriptions masquées et personnalisation."
---

# Liste des succès en jeu (overlay)

L'overlay affiche la liste des succès du jeu en cours, par-dessus le jeu : noms, descriptions, état,
dates de déblocage et progression. Faites-le glisser par son en-tête ; il reste au premier plan.

<div align="center">
<picture><source srcset="../assets/shot/overlay-800.webp 800w, ../assets/shot/overlay.webp 900w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/overlay.png" width="360" height="640" alt="Liste des succès de l'overlay en jeu"></picture><br>
<sub>Colonnes d'état, de rareté et de date, avec recherche et filtres</sub>
</div>

## Comment ouvrir la liste des succès dans un jeu ? {#how-do-i-open-the-achievement-list-in-a-game}

Appuyez sur `Ctrl+Maj+K` pendant qu'un jeu pris en charge tourne, et de nouveau pour fermer la liste.
À la manette, le raccourci par défaut est **Back + Start + LB**.

Sous Linux avec Wayland, un jeu qui tourne dans une fenêtre Wayland native ne transmet jamais la
touche à AW Next. Associez plutôt `~/.local/bin/achievement-watcher --toggle-overlay` à une touche
dans les réglages clavier de votre bureau. Voir [Raccourci de l'overlay](linux.md#overlay-shortcut).

## L'overlay est-il la même chose que la popup de déblocage ? {#is-the-overlay-the-same-as-the-unlock-popup}

Non. La popup s'affiche d'elle-même quelques secondes quand quelque chose se débloque, et son
apparence est un preset (voir [Notifications](notifications.md)). L'overlay est la liste complète
d'un jeu, que vous ouvrez et fermez vous-même.

## Ce qu'il affiche {#what-it-shows}

- Le nombre de succès débloqués et le pourcentage de complétion.
- Une ligne par succès avec son état (`Débloqué` ou `Verrouillé`), la date de déblocage, et une
  barre de progression pour les succès à compteur.
- Un badge de rareté (`★ 12.3%`) quand le taux de déblocage est connu, en or, argent ou bronze pour
  les succès rares. **Paramètres > Général > Badges de rareté** change leur classement.
- Les succès épinglés en premier. La petite épingle d'une ligne verrouillée l'épingle ou la
  désépingle ; l'épingle disparaît une fois le succès débloqué.
- Sous **Débloqué**, des boutons pour la capture et le clip pris à ce déblocage, s'il y en a.

## Succès cachés {#hidden-achievements}

Un succès caché que vous n'avez pas débloqué garde sa description masquée : *Masqué - clique pour
révéler*. Cliquez dessus, ou appuyez sur **A** à la manette, pour révéler celle-là. La recherche
ignore les descriptions masquées.

<div align="center">
<picture><source srcset="../assets/shot/overlay-hidden-800.webp 800w, ../assets/shot/overlay-hidden-1280.webp 1280w, ../assets/shot/overlay-hidden.webp 1848w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/overlay-hidden.png" width="560" height="485" alt="La liste de l'overlay deux fois : descriptions cachées masquées, puis une révélée" loading="lazy" decoding="async"></picture><br>
<sub>Avant et après un clic sur « We've all been there before... » : seule cette description est révélée</sub>
</div>

## Recherche et filtres {#search-and-filters}

- Le champ de recherche filtre par nom et description pendant la saisie. `/` y place le curseur,
  `Échap` le vide.
- **Tous**, **Débloqué**, **Verrouillé** et **En cours** filtrent la liste.
- Cliquez sur l'en-tête **Rareté**, **Date** ou **Statut** pour trier ; un deuxième clic inverse
  l'ordre, un troisième revient à l'ordre normal.

## Manette (gamepad) {#controller-gamepad}

Activez **Contrôler l'overlay en jeu à la manette** dans **Paramètres > Manette**. Ensuite
**Back + Start + LB** ouvre ou ferme l'overlay, **LB + X** permet de s'y déplacer, et maintenir
**LB + RB** le déplace avec le stick gauche et fait défiler avec le droit. Chaque raccourci se
modifie. Le [guide de la manette](controller.md) donne les détails.

## Personnalisation {#customization}

Le bouton **⚙** de l'en-tête de l'overlay ouvre ses options :

- **Accent** : cinq couleurs, la vôtre, ou **Utiliser le thème de l'application** pour suivre la
  fenêtre principale.
- **Densité**, **Taille de l'icône** et **Zoom** (80 % à 125 %).
- **Opacité** : de 20 % à 100 % pour le fond du panneau.
- Des interrupteurs pour afficher ou masquer la barre de stats, les barres de progression, les
  badges de rareté et les descriptions.

Les changements s'appliquent tout de suite et sont enregistrés. **Réinitialiser** rétablit
l'apparence d'origine. Les options marchent aussi au clavier.

## Raccourcis clavier (overlay ouvert) {#keyboard-shortcuts-overlay-open}

- `Ctrl+Alt+Maj+Flèches` - déplacer l'overlay.
- `Ctrl+Alt+Maj+1` … `5` - le placer à une position prédéfinie.
- `Ctrl+Alt+Maj+C` - laisser passer les clics jusqu'au jeu ; appuyez de nouveau pour les reprendre.
- `Ctrl+Alt+Maj+F` - lui donner le clavier pour chercher ou utiliser ses menus ; appuyez de nouveau pour rendre le clavier au jeu.

**Raccourci souris de l'overlay** et **Raccourci clavier de l'overlay** dans **Paramètres > Général** changent les deux derniers.

## Remarques {#notes}

- L'overlay utilise la langue de l'application.
- Après la première ouverture, il reste prêt en arrière-plan 5 minutes, et se rouvre donc presque
  instantanément.
- Le texte des succès est seulement affiché, jamais exécuté.

<div align="center">

[← Documentation](README.md) · [Guide des notifications](notifications.md) · [Page du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
