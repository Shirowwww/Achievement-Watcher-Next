---
title: "Configuration de Goldberg Uplay, R1 et R2"
description: "Configurez les succès des jeux Ubisoft compatibles avec les chargeurs Uplay R1 et R2, et réparez-les en toute sécurité."
---

# Configuration de Goldberg Uplay (R1 et R2)

Certains jeux Ubisoft passent par le loader Goldberg Uplay au lieu d'Ubisoft Connect. AW Next sait configurer ce loader pour que leurs succès soient enregistrés. Il ne touche jamais aux jeux installés avec l'Ubisoft Connect officiel.

Il existe deux sortes de loader : **R2** pour les jeux sortis à partir de 2019 environ, **R1** pour les plus anciens. AW Next trouve celui qu'utilise un jeu et répare celui-là.

> [!WARNING]
> La réparation modifie des fichiers du jeu. Ne l'utilisez qu'avec des jeux que vous possédez.

## Réparer un jeu {#repair-a-game}

1. Ajoutez la bibliothèque du jeu dans **Paramètres > Dossiers** et laissez l'analyse se faire.
2. Ouvrez le panneau **Game Health** du jeu et lisez **Diagnostiquer la configuration Uplay R1/R2**.
3. Lancez **Appliquer le correctif de succès Ubisoft…**, puis lancez le jeu une fois.

Chaque fichier modifié par la réparation est d'abord sauvegardé dans `<game>\.aw-backups\`, et remis en place si la réparation échoue.

**Paramètres > Ubisoft / Uplay R1/R2** (mode Avancé) propose les mêmes outils pour plusieurs jeux à la fois :

<div align="center">
<picture><source srcset="../assets/shot/uplay-r2-panel-800.webp 800w, ../assets/shot/uplay-r2-panel-1280.webp 1280w, ../assets/shot/uplay-r2-panel.webp 1484w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/uplay-r2-panel.png" width="720" height="535" alt="Paramètres - Ubisoft / Uplay R2"></picture><br>
<sub>Les fichiers du loader sont vérifiés avant de toucher à un jeu</sub>
</div>

- **Corriger automatiquement les nouveaux jeux détectés** : le même interrupteur que dans Steam / GBE Fork. Désactivé par défaut.
- **Réparer les jeux Uplay R1/R2 détectés** : répare tous les jeux détectés d'un coup, après confirmation.
- **Importer ou remplacer des DLL** / **Restaurer les DLL intégrées** : utilisez votre propre loader, ou revenez à celui fourni avec AW Next. Votre fichier doit être un loader Uplay fonctionnel du bon type.

## Associer un jeu inconnu à sa version Steam {#linking-an-unmapped-game-to-its-steam-release}

AW Next se sert de la version Steam d'un jeu Ubisoft pour nommer ses succès, et la trouve seul pour la plupart des jeux. Quand il n'y arrive pas, faites un clic droit sur le jeu et choisissez **Identifier le jeu (AppID Steam)**. Une association qu'il ne peut pas confirmer est refusée, car une mauvaise donnerait au jeu la liste d'un autre jeu. Ouvrir une fois la page des succès du jeu dans Ubisoft Connect peut aider pour certains titres, comme Brawlhalla ou The Crew 2.

## Un jeu qui ne demande jamais de succès {#a-game-that-never-asks-for-an-achievement}

Certains jeux (Avatar: Frontiers of Pandora, par exemple) se croient déconnectés et ne demandent jamais de succès : rien n'est enregistré alors que la configuration semble bonne. Quand Game Health le voit, il propose **Activer les succès hors connexion**. Cela ajoute une clé factice à côté du jeu : aucun compte n'est utilisé et rien n'est envoyé nulle part. Ce n'est jamais ajouté tout seul, car cela peut casser certains jeux.

**Lancez le jeu une fois après l'avoir activé.** **Désactiver les succès hors connexion** retire la clé. Cela ne concerne que les loaders R2.

## Le proxy de succès {#the-achievement-proxy}

Certaines releases ne peuvent pas recevoir le correctif Ubisoft : une copie RELOADED dont le loader Uplay ne fait que transmettre chaque appel au crack, un jeu qui vérifie la signature de son loader, ou une configuration que le correctif laisse cassée. Pour ces cas, AW Next peut installer un proxy de succès, basé sur [Ubisoft_Ach_Hub](https://github.com/Mofi317/Ubisoft_Ach_Hub) de Mofi. Le loader du jeu continue de tourner : le proxy se place devant lui et copie chaque succès que le jeu accorde là où AW Next le lit.

1. Activez **Paramètres > Ubisoft / Uplay R1/R2 > Proxy de succès**. Il est désactivé par défaut.
2. Ouvrez le panneau **Game Health** du jeu et choisissez **Configurer le proxy de succès**. AW Next choisit la bonne version pour le jeu et la télécharge une seule fois.
3. Lancez le jeu et débloquez un succès.

**Retirer le proxy de succès**, dans Game Health ou le menu du jeu, remet les fichiers d'origine à l'identique. Si le jeu ne démarre plus avec le proxy, retirez-le.

## Les succès restent à 0 % {#achievements-remain-at-0}

- Relancez **Diagnostiquer la configuration Uplay R1/R2** après une mise à jour du jeu, car les mises à jour défont souvent la réparation.
- Laissez le **Journal de diagnostic** activé (c'est le défaut) dans **Paramètres > Ubisoft / Uplay R1/R2**. Le loader écrit alors `upc_r2.log` (ou `upc_r1.log`) à côté de sa DLL, que Game Health lit pour savoir ce que le jeu a demandé.
- Consultez `%APPDATA%\Achievement Watcher Next\logs\parser.log`.

Si votre antivirus supprime un fichier du loader, Game Health le signale et propose d'autoriser le dossier et de remettre les fichiers. Voir [les fichiers de l'émulateur sont signalés](troubleshooting.md#the-emulator-files-are-flagged).

Les détails techniques sont dans la [référence Uplay R1/R2](../uplay-reference.md).

<div align="center">

[← Documentation](README.md) · [Dépannage](troubleshooting.md) · [Accueil du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
