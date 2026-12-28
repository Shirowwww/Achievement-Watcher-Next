---
title: "Suivi de succès pour Linux et Steam Deck"
description: "Installez l'AppImage et gardez-la à jour, associez l'overlay à une touche sous GNOME ou KDE, et lancez vos jeux via Steam, Proton, Lutris, Heroic ou Bottles."
---

# Suivi des succès sous Linux et sur Steam Deck

AW Next tourne nativement sous Linux (x64), pas à travers Wine. Il suit les jeux lancés avec Steam et Proton, Wine, Lutris, Heroic ou Bottles, les jeux Linux natifs et les émulateurs pris en charge, avec la même bibliothèque, les mêmes popups, le même overlay et le même suivi du temps de jeu que sous Windows.

La version Linux est une **bêta** : elle a été testée sous GNOME et KDE Plasma et avec des jeux de test, mais pas sur beaucoup de vraies machines. Si quelque chose ne marche pas, une [issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) avec votre distribution, votre bureau et vos journaux aide le plus.

## Installation {#install}

1. Téléchargez `Achievement.Watcher.<version>.AppImage` depuis la [dernière version](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest).
2. Placez-le dans un dossier à vous, par exemple `~/Applications`, et rendez-le exécutable : dans le gestionnaire de fichiers, **Propriétés > Autoriser l'exécution du fichier comme un programme**, ou dans un terminal :

   ```bash
   chmod +x Achievement.Watcher.*.AppImage
   ```

3. Lancez-le et suivez le guide de premier lancement (voir [Premiers pas](getting-started.md)).

S'il ne démarre pas, installez FUSE 2 : `libfuse2t64` sous Ubuntu 24.04 et suivantes, `libfuse2` sous les Ubuntu et Debian plus anciennes, `fuse-libs` sous Fedora, `fuse2` sous Arch.

AW Next s'ajoute au menu des applications. **Paramètres > Général > Lancer au démarrage** le lance dans la zone de notification à chaque ouverture de session. Vos données sont dans `~/.config/Achievement Watcher Next`.

## Mises à jour {#updates}

L'AppImage se met à jour toute seule depuis les mêmes versions que l'application Windows, après vous avoir demandé. Si un jeu tourne, elle attend qu'il se ferme. Les versions nightly se mettent à jour de la même façon (voir [Versions nightly](getting-started.md#nightly-builds)).

Le nouveau fichier porte la nouvelle version dans son nom. Si vous avez créé votre propre lanceur pour l'AppImage, faites-le pointer vers `~/.local/bin/achievement-watcher`, qui suit toujours le fichier actuel.

## Bureaux pris en charge {#supported-desktops}

Testé sous GNOME et KDE Plasma (Wayland et X11), et sous Hyprland et COSMIC. D'autres bureaux peuvent marcher mais n'ont pas été essayés.

- **Wayland** : AW Next redémarre une fois à travers XWayland pour que ses popups et son overlay restent au-dessus des jeux. Sans XWayland (`xwayland.enabled = false` sous Hyprland), il fonctionne quand même, mais le bureau place les popups comme des fenêtres ordinaires, et une popup prend le clavier au jeu le temps de s'afficher.
- **Zone de notification** : KDE et COSMIC affichent l'icône telle quelle. GNOME a besoin de l'extension AppIndicator (activée par défaut sous Ubuntu). Hyprland a besoin d'une barre avec zone de notification, comme le module `tray` de Waybar.
- Les **notifications** sont celles du bureau. Le mode Ne pas déranger les masque sauf si **Paramètres > Notification > Notifications prioritaires** est activé. Sous Hyprland, lancez un démon de notifications comme mako, dunst ou SwayNC ; mako a besoin de `layer=overlay` dans sa configuration pour s'afficher au-dessus d'un jeu en plein écran. La popup d'AW Next s'affiche au-dessus du jeu dans tous les cas.
- Les options propres à Windows sont signalées comme telles dans les Paramètres.

## Captures d'écran et clips {#screenshots-and-clips}

Les captures et les clips de chaque succès marchent sous X11 et Wayland. Les clips utilisent gpu-screen-recorder s'il est installé.

Sous Wayland, la première capture fait demander par le bureau si les applications peuvent prendre des captures. Cliquez sur **Autoriser** (sous GNOME et Hyprland, Entrée choisit **Refuser**). Si vous avez refusé, lancez ceci pour que la question revienne :

```bash
flatpak permission-remove screenshot screenshot
```

Avec gpu-screen-recorder, le premier clip demande quel écran partager. Le choix est retenu, donc les clips suivants ne redemandent pas, et les captures s'en servent aussi sur un bureau qui n'offre pas d'autorisation de capture d'écran.

## Raccourci de l'overlay {#overlay-shortcut}

`Ctrl+Shift+K` ouvre l'overlay quand un jeu Wine ou Proton a le focus. Sous Wayland, AW Next ne voit pas les touches pressées dans une **fenêtre Wayland native** (un jeu Linux en mode Wayland, ou le pilote Wayland de Proton). Pour ces jeux, créez dans les réglages clavier de votre bureau un raccourci qui lance cette commande, en remplaçant `you` par votre nom d'utilisateur (écrivez le chemin complet, GNOME ne comprend pas `~`) :

```bash
/home/you/.local/bin/achievement-watcher --toggle-overlay
```

Elle ouvre ou ferme l'overlay d'AW Next en cours d'exécution, et continue de marcher après les mises à jour.

- **GNOME :** **Paramètres > Clavier > Afficher et personnaliser les raccourcis > Raccourcis personnalisés > Ajouter un raccourci**.
- **KDE Plasma 6 :** **Configuration du système > Clavier > Raccourcis > Ajouter nouveau > Commande ou script**.
- **KDE Plasma 5 :** **Configuration du système > Raccourcis > Raccourcis personnalisés > Édition > Nouveau > Raccourci global > Commande / URL**.
- **Hyprland** 0.55 et suivantes, dans `~/.config/hypr/hyprland.lua` :

  ```lua
  hl.bind("CTRL + SHIFT + K", hl.dsp.exec_cmd("/home/you/.local/bin/achievement-watcher --toggle-overlay"))
  ```

  Dans un ancien `hyprland.conf` :
  `bind = CTRL SHIFT, K, exec, /home/you/.local/bin/achievement-watcher --toggle-overlay`.
- **COSMIC :** **Paramètres > Périphériques d'entrée > Clavier > Raccourcis clavier > Raccourcis personnalisés > Ajouter un raccourci**.

Sous Hyprland, cette règle de fenêtre garde un jeu en plein écran avec l'overlay par-dessus :

```lua
hl.window_rule({ name = "aw-next-overlay", match = { title = "Achievements Overlay" }, float = true, pin = true })
```

Une manette ouvre aussi l'overlay (voir le [guide de la manette](controller.md)).

## Demande du trousseau {#keyring-prompt}

AW Next chiffre vos connexions avec le trousseau de votre bureau (GNOME Keyring ou KDE Wallet). Avec l'**ouverture de session automatique**, le trousseau est verrouillé au début de la session : le bureau vous demande donc de le déverrouiller (ou d'en créer un) la première fois qu'AW Next en a besoin. Si vous annulez, AW Next continue de fonctionner et redemande au démarrage suivant.

## Jeux et lanceurs {#games-and-launchers}

- **Steam** : trouvé qu'il vienne de votre distribution, de Flathub ou de Snap, avec ses bibliothèques sur d'autres disques et le préfixe Proton de chaque jeu. AW Next n'affiche sa propre popup pour les jeux Steam qu'une fois **Paramètres > Notification > Jeux du client Steam** activé.
- **Lutris** et **Bottles** : leurs jeux sont listés avec leur préfixe.
- **Heroic** : les jeux Epic installés avec Heroic comptent comme des jeux Epic.
- **Xbox** : connectez votre compte Xbox dans **Paramètres > Comptes** pour importer votre bibliothèque Xbox PC avec ses succès débloqués et leur rareté, lus sur Xbox Network. La source **Xbox PC** propose **Possédé(s)** et **Possédé(s) + consoles** ; **Installé(s)** liste ce que l'application Xbox a installé, et n'existe donc que sous Windows.
- **Wine simple** : le préfixe `~/.wine` et tout dossier de préfixe que vous ajoutez.
- Les **jeux Linux natifs** avec Goldberg ou GBE Fork sont lus dans leurs dossiers de sauvegarde Linux.
- **Émulateurs** : RPCS3, shadPS4, RetroArch et Xenia sont trouvés dans leurs dossiers Linux, y compris les versions Flathub de RPCS3 et shadPS4.

Toutes les sources marchent dans le préfixe Wine ou Proton d'un jeu, et la **Recherche auto** parcourt votre dossier personnel, vos autres disques et tous les préfixes connus. **Jouer** lance un jeu par son lanceur. Les réparations de [Game Health](game-health.md) marchent aussi, dans le préfixe du jeu.

## Steam Deck {#steam-deck}

La prise en charge du Steam Deck est en **bêta**. Sur un vrai Deck, le mode Bureau, le retour en mode Jeu et le plugin Decky fonctionnent. La popup propre à AW Next en mode Jeu n'y a pas encore été confirmée.

- En **mode Bureau**, AW Next fonctionne comme sur n'importe quel bureau Linux et trouve les jeux de la carte microSD.
- Avec **Lancer au démarrage** activé, il tourne aussi en **mode Jeu** et affiche chaque succès dans sa propre popup en haut à gauche.
- Le **plugin Decky**, dans le dossier `decky/` du dépôt, envoie plutôt les succès aux notifications de Steam. Téléchargez `aw-next-decky.zip` depuis la [page des versions](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), activez le mode développeur de Decky et choisissez **Install Plugin from ZIP File**.

Si vous l'essayez sur un vrai Deck, une [issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) qui raconte ce que vous avez vu aide.

## Signaler un problème {#reporting-a-problem}

Indiquez votre distribution, votre bureau (GNOME ou KDE, Wayland ou X11), la façon dont le jeu est lancé (Steam avec Proton, Lutris, Heroic, Bottles, Wine) et les fichiers de `~/.config/Achievement Watcher Next/logs`.

<div align="center">

[← Documentation](README.md) · [Premiers pas](getting-started.md) · [Accueil du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
