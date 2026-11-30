---
title: "Guide de la manette"
description: "Pilotez Achievement Watcher Next et son overlay en jeu avec une manette Xbox, PlayStation ou Switch, et sentez un déblocage grâce à la vibration."
---

# Guide de la manette (gamepad)

Une manette peut piloter la fenêtre principale et l'overlay en jeu. Les deux se règlent dans
**Paramètres → Manette**.

<div align="center">
<picture><source srcset="../assets/shot/controller-panel-800.webp 800w, ../assets/shot/controller-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/controller-panel.png" width="720" height="529" alt="Paramètres - Manette"></picture><br>
<sub>Navigation dans l'overlay et dans l'application, disposition, et boutons de chaque raccourci</sub>
</div>

## Les deux interrupteurs {#the-two-switches}

| Réglage | Par défaut | Ce qu'il couvre |
|---|---|---|
| **Contrôler l'app à la manette** | Activé | La fenêtre principale : bibliothèque, pages des jeux, paramètres et recherche. |
| **Contrôler l'overlay en jeu à la manette** | Désactivé | L'overlay, pendant que vous jouez. |

## Les raccourcis en un coup d'œil {#shortcuts-at-a-glance}

Les boutons portent ici leur nom Xbox ; l'application les affiche dans la disposition que vous
choisissez.

<div align="center">
<img src="../assets/img/controller-map.svg" width="700" height="422" alt="Un gamepad avec les raccourcis par défaut : LT ouvre Game Health, RT lance le jeu, LB et RB changent d'onglet des paramètres, la croix directionnelle déplace le focus, A confirme, B annule, X cherche, Y et Start ouvrent les Paramètres, plus les trois combinaisons de l'overlay" loading="lazy">
</div>

| Raccourci | Par défaut | Où |
|---|---|---|
| Ouvrir / fermer l'overlay | **Back + Start + LB** | En jeu |
| Activer la navigation dans l'overlay | **LB + X** | Overlay ouvert |
| Déplacer et faire défiler l'overlay | **LB + RB** (maintenus) | Overlay ouvert |
| Confirmer | **A** | Application + overlay |
| Retour / annuler | **B** | Application + overlay |
| Placer le curseur dans la recherche | **X** | Application + overlay |
| Ouvrir les Paramètres / les options de l'overlay | **Y** | Application + overlay |
| Ouvrir les Paramètres | **Start** | Application |
| Lancer le jeu sélectionné | **RT** | Application, bibliothèque |
| Ouvrir Game Health pour le jeu sélectionné | **LT** | Application, bibliothèque |
| Onglet précédent / suivant des paramètres | **LB** / **RB** | Application, Paramètres ouverts |
| Faire défiler la page | **LB** / **RB** | Application, Paramètres fermés |

Le raccourci de l'overlay demande trois boutons pour ne pas se déclencher par accident en jeu.
Chaque raccourci de l'overlay se modifie et prend de un à trois boutons.

## Options {#options}

- **Type de manette** : les noms de boutons affichés. **Auto** suit la manette branchée ; les autres
  choix sont **Xbox**, **PlayStation** et **Switch**.
- **Backend de la manette** : **Auto** choisit seul, **XInput** marche avec le plus de manettes,
  **GameInput** convient aux versions récentes de Windows.
- **Boutons** : un à trois par raccourci. Deux raccourcis peuvent partager un bouton. Le raccourci
  d'ouverture de l'overlay accepte aussi le bouton **Guide** ; les deux autres raccourcis de
  l'overlay non.
- **Donner le focus à l'overlay à l'ouverture** : beaucoup de jeux se mettent en pause quand
  l'overlay prend le focus. Désactivé par défaut.
- **Envoyer Échap au jeu à l'ouverture par manette** : appuie sur Échap dans le jeu juste avant
  l'ouverture de l'overlay, pour que beaucoup de jeux se mettent en pause ou ouvrent leur menu.
  Désactivé par défaut.

## Fenêtre de l'application {#app-window}

Appuyez sur n'importe quel bouton dans la fenêtre principale et un cadre de focus apparaît. La croix
directionnelle ou le stick gauche le déplace, et les raccourcis ci-dessus s'appliquent. Dans la
bibliothèque, **A** ouvre le jeu sélectionné. **B** quitte d'abord un champ de texte, puis revient en
arrière. Bouger la souris ou taper au clavier rend la main à la souris et au clavier.

## Overlay en jeu {#in-game-overlay}

**LB + X** active la navigation dans l'overlay ouvert : un petit badge **UI** s'affiche dans son
en-tête, la croix ou le stick gauche déplace le focus, **X** va à la recherche et **Y** ouvre les
options. Le reste se trouve dans le [guide de l'overlay](overlay.md).

> [!IMPORTANT]
> Windows ne laisse pas une autre application garder la manette pour elle seule, donc le jeu peut
> encore réagir à vos boutons pendant que l'overlay est ouvert. Pour mettre le jeu en pause, activez
> **Donner le focus à l'overlay à l'ouverture** ou **Envoyer Échap au jeu à l'ouverture par manette**.

## Manettes prises en charge {#supported-pads}

Les manettes Xbox, les PlayStation DualShock 4 et DualSense, et les manettes Switch Pro. Les manettes
PlayStation et Switch n'ont besoin d'aucun pilote supplémentaire.

## Quand une manette n'est pas détectée {#when-a-controller-is-not-detected}

1. Vérifiez que le bon interrupteur est activé : l'application et l'overlay ont chacun le leur.
2. Choisissez le backend **XInput**.
3. Vérifiez la manette dans le panneau des contrôleurs de jeu de Windows (`joy.cpl`). Si Windows ne
   la voit pas, AW Next non plus.
4. Pour un rapport de bug, ajoutez `debugLogging = true` sous `[controller]` dans
   `%APPDATA%\Achievement Watcher Next\cfg\options.ini`, redémarrez, puis retirez-le ensuite : le
   journal grossit vite.

## Sous Linux {#on-linux}

Les raccourcis fonctionnent de la même façon. Tant que Steam Input tourne, AW Next ne lit que les
manettes virtuelles de Steam, pour ne pas compter un appui deux fois. Le Steam Deck est traité dans
[Linux et le Steam Deck](linux.md#steam-deck).

---

**Suite :** [Game Health](game-health.md) - le panneau par jeu qui dit pourquoi un jeu est suivi ou non.

<div align="center">

[← Documentation](README.md) · [Guide de l'overlay](overlay.md) · [Page du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
