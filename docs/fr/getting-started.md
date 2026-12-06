---
title: "Premiers pas"
description: "Installez Achievement Watcher Next, suivez le guide de premier lancement, choisissez Simple ou Avancé, retrouvez vos jeux et gardez l'application à jour."
---

# Premiers pas

AW Next fonctionne sous Windows 10 et 11 et sous Linux (x64). Sous Linux, installez l'AppImage comme l'explique [Linux et Steam Deck](linux.md), puis revenez ici : tout ce qui suit s'applique, avec `~/.config/Achievement Watcher Next` à la place de `%APPDATA%\Achievement Watcher Next`.

## Installation {#install}

| Étape | Windows 10 et 11 | Linux (x64, bêta) |
|---|---|---|
| **Récupérer** | Depuis la [dernière version](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest) : `Achievement.Watcher.Setup.<version>.exe`, ou `Achievement.Watcher.Portable.<version>.zip` pour garder les données à côté de l'application | Depuis la même version : `Achievement.Watcher.<version>.AppImage` |
| **Lancer** | Lancez l'installateur, puis ouvrez AW Next depuis le menu Démarrer | `chmod +x`, puis lancez-le. Il faut FUSE 2 : `libfuse2t64` sous Ubuntu 24.04 |
| **Données** | `%APPDATA%\Achievement Watcher Next` (la version portable utilise un dossier `data` à côté de l'application) | `~/.config/Achievement Watcher Next` |

> [!WARNING]
> L'installateur est signé avec le certificat du projet (`CN=Shirow`), pas avec un certificat commercial : Windows SmartScreen peut donc vous demander de confirmer. Voir [Alerte d'antivirus ou de SmartScreen](troubleshooting.md#antivirus-or-smartscreen-warning).

## Premier lancement {#first-launch}

<div align="center">
<picture><source srcset="../assets/shot/onboarding-dialog-800.webp 800w, ../assets/shot/onboarding-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-dialog.png" width="720" height="475" alt="Guide de premier lancement : choix de la langue et de l'interface Simple ou Avancée"></picture><br>
<sub>Six étapes : bases, profil, jeux, sources, apparence et alertes, puis un récapitulatif</sub>
</div>

Le guide de premier lancement pose quelques questions :

- **Bases** : la langue (de l'interface et des données de jeu) et l'interface, Simple ou Avancée (voir plus bas).
- **Profil** : le nom affiché dans l'en-tête, un avatar facultatif et votre compte Steam principal.
- **Jeux** : ce qu'AW Next a trouvé sur ce PC. N'ajoutez un dossier que s'il manque quelque chose.
- **Sources** : des connexions facultatives. Vous pouvez les passer et vous connecter plus tard dans **Paramètres → Comptes**. Tout ce qui est installé est déjà lu, donc **Affiner les sources** reste replié.
- **Apparence et alertes** : le thème et la façon dont les succès s'affichent, avec un bouton **Tester la notification**.
- **Prêt** : un récapitulatif avec un bouton **Modifier** pour chaque choix.

<div align="center">
<picture><source srcset="../assets/shot/onboarding-ready-dialog-800.webp 800w, ../assets/shot/onboarding-ready-dialog.webp 1280w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/onboarding-ready-dialog.png" width="720" height="475" alt="La dernière étape du guide de premier lancement, avec le récapitulatif et les cartes Bon à savoir" loading="lazy" decoding="async"></picture><br>
<sub>La dernière étape : chaque choix avec son bouton Modifier, puis quelques fonctions utiles à connaître</sub>
</div>

**Passer la configuration** garde vos réponses et lance la première analyse. **Paramètres → Général** rouvre le guide.

## Simple et Avancé {#simple-and-advanced}

Changez à tout moment avec le réglage **Interface** en haut des **Paramètres**.

<div align="center">
<picture><source srcset="../assets/shot/settings-panel-800.webp 800w, ../assets/shot/settings-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/settings-panel.png" width="720" height="529" alt="Paramètres d'AW Next" loading="lazy" decoding="async"></picture><br>
<sub>Le réglage Interface est à côté du titre ; le champ de recherche parcourt tous les onglets</sub>
</div>

- **Simple** affiche les onglets du quotidien : Général, Apparence, Manette, Notification, Presets de notification, Captures, Sources, Comptes, Consoles et portages, Dossiers, Aide et Nouveautés.
- **Avancé** ajoute les onglets **Steam / GBE Fork**, **Ubisoft / Uplay R1/R2** et **Avancé**, et des options en plus dans les autres onglets.

Simple ne fait que masquer des réglages. Le suivi, les analyses et les notifications fonctionnent pareil, et vos valeurs sont toujours là quand vous revenez en Avancé. Game Health donne un avis court en Simple, et les fichiers et chiffres exacts en Avancé. Une installation existante passe en Avancé.

Le champ de recherche en haut des **Paramètres** cherche dans tous les onglets à la fois (`Ctrl+F` pour y aller, `Échap` pour l'effacer). **Paramètres → Aide** répond aux questions courantes avec votre propre raccourci, votre manette et vos notifications, et **Nouveautés**, juste à côté, présente les notes de chaque version.

## La bibliothèque {#the-library}

**Paramètres → Sources** liste d'où viennent les succès ; le bouclier marque les plateformes officielles. Voir [Sources compatibles](sources.md).

Le sélecteur entre la recherche et le bouton `+` propose six vues : grandes cartes, jaquettes, une version compacte de chacune, une liste, et un tableau détaillé avec le temps de jeu et la dernière session.

<div align="center">
<picture><source srcset="../assets/shot/library-views-800.webp 800w, ../assets/shot/library-views.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/library-views.png" width="800" height="492" alt="La vue Détails de la bibliothèque, avec le dernier succès, la dernière session et le temps de jeu" loading="lazy" decoding="async"></picture><br>
<sub>La vue Détails : dernier succès, dernière session et temps de jeu pour chaque jeu</sub>
</div>

**Paramètres → Apparence → Tuiles de la bibliothèque** règle la taille et l'espacement des tuiles, et ce que chacune affiche (nom, barre de progression, icône de plateforme, pastille de santé, boutons). Pour un jeu sans succès, le réglage **Mention « Pas de succès »** écrit ces mots sur la tuile ou la laisse vide. **Jeux terminés** entoure d'un halo platine les jeux à 100 %.

Faites un clic droit sur un jeu pour le renommer, modifier son temps de jeu ou l'ajouter à une collection. Un nom que vous choisissez survit aux analyses.

Pour agir sur plusieurs jeux, sélectionnez-les avec Ctrl+clic ou Maj+clic (Échap vide la sélection), puis faites un clic droit sur l'un d'eux et choisissez **Réinitialiser les succès de N jeux…**. Chaque jeu est sauvegardé d'abord. Les jeux dont les succès sont liés à votre compte de boutique (Steam, Epic, GOG...) sont ignorés, et rien n'est réinitialisé pendant qu'un jeu tourne.

### Collections {#collections}

Les collections sont vos propres groupes de jeux. Faites un clic droit sur un jeu, choisissez **Collections**, puis cochez-en une ou créez-en une nouvelle. Le bouton des collections, à côté du filtre des jeux installés, affiche une collection à la fois, et les chiffres du profil suivent.

<div align="center">
<img src="../assets/shot/collections-flow.webp" width="800" height="493" alt="Création d'une collection Favoris, ajout d'un jeu depuis son menu clic droit, puis choix de la collection dans le filtre, ce qui réduit la bibliothèque et les totaux du profil à ses jeux" loading="lazy"><br>
<sub>Créez une collection, ajoutez des jeux depuis leur menu clic droit, puis filtrez la bibliothèque</sub>
</div>

<div align="center">
<picture><source srcset="../assets/shot/collections-panel-800.webp 800w, ../assets/shot/collections-panel.webp 1280w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/collections-panel.png" width="800" height="289" alt="La bibliothèque filtrée sur une collection Favoris, les chiffres du profil ne comptant que ses jeux" loading="lazy" decoding="async"></picture><br>
<sub>Une collection affichée : le bouton prend son icône et sa couleur, et les totaux ne comptent que ses jeux</sub>
</div>

**Modifier la collection…**, dans le menu du bouton, change le nom, la couleur, l'icône ou l'image, ou supprime la collection. Ses jeux restent dans la bibliothèque.

<div align="center">
<picture><source srcset="../assets/shot/collection-editor.webp 550w" sizes="(max-width: 700px) 100vw, 360px"><img src="../screenshot/collection-editor.png" width="360" height="337" alt="L'éditeur de collection, avec nom, couleur, icône et image" loading="lazy" decoding="async"></picture><br>
<sub>L'éditeur de collection</sub>
</div>

### Statistiques de la bibliothèque {#library-stats}

Le bouton rond à côté du taux de complétion, dans l'en-tête du profil, ouvre les **Statistiques** : complétion, succès débloqués et restants, moyenne par jeu, temps de jeu, trophées et une ligne par plateforme. La flèche à côté replie l'en-tête du profil sur une ligne.

<div align="center">
<picture><source srcset="../assets/shot/stats-overview-800.webp 800w, ../assets/shot/stats-overview.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-overview.png" width="800" height="514" alt="Le panneau Statistiques : complétion globale, succès débloqués et restants, moyenne par jeu et temps de jeu" loading="lazy" decoding="async"></picture><br>
<sub>La vue d'ensemble : complétion, compteurs, moyenne par jeu et temps de jeu</sub>
</div>

**Trophées** compte un platine pour chaque jeu terminé et classe vos autres succès par rareté (voir le [mode trophées](notifications.md#trophy-mode)). **Jeux platine** liste ce que vous avez terminé et quand, et **Succès les plus rares** les plus difficiles que vous possédez.

<div align="center">
<picture><source srcset="../assets/shot/stats-trophies-800.webp 800w, ../assets/shot/stats-trophies.webp 1228w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/stats-trophies.png" width="800" height="514" alt="Les trophées, les jeux platine, les succès les plus rares et le tableau par plateforme" loading="lazy" decoding="async"></picture><br>
<sub>Trophées, jeux platine, succès les plus rares et totaux par plateforme</sub>
</div>

## Thèmes {#themes}

**Paramètres → Apparence** colore toute l'application et l'overlay en jeu. Choisissez l'un des treize thèmes, puis changez n'importe quelle couleur dans l'éditeur en dessous : chaque partie de la fenêtre peut prendre une couleur, un dégradé ou, pour les grandes surfaces, une image.

Les changements s'affichent tout de suite mais ne sont enregistrés qu'avec **Enregistrer le thème** : gardez le nom pour remplacer ce thème, ou tapez-en un nouveau. **Tout réinitialiser** annule vos modifications.

**Exporter le thème…** enregistre un thème dans un seul fichier `.awtheme` à partager (enregistrez d'abord un thème intégré sous votre propre nom). **Importer un thème…** montre un aperçu avant de l'installer, et **Supprimer le thème** le retire. Un fichier de thème ne contient que des couleurs et des images, il ne peut donc rien exécuter. Les thèmes des autres sont dans la [galerie de thèmes](../gallery/themes/), et le partage du vôtre est expliqué dans [Galeries communautaires](community-galleries.md).

## Trouver les jeux et les sauvegardes {#find-games-and-saves}

AW Next trouve la plupart des jeux tout seul. S'il en manque un, ouvrez **Paramètres → Dossiers** :

- **Recherche auto** cherche sur chaque disque les bibliothèques de jeux (« Games », « Jeux », « Repacks », « Emulators » et les mêmes mots dans d'autres langues), les dossiers notés par vos lanceurs (`D:\Epic Games`, `D:\XboxGames`...) et votre dossier Téléchargements, où elle ne garde que les dossiers qui contiennent vraiment un jeu. Elle montre ce qu'elle a trouvé et n'ajoute rien sans votre accord.
- **Ajouter un dossier** surveille un dossier que vous choisissez.
- **Générer les configs** lance une analyse plus complète.

Si un dossier est refusé, choisissez celui qui contient directement les dossiers de sauvegarde, les dossiers d'AppID, `steam_settings` ou les réglages de l'émulateur. [Dépannage](troubleshooting.md#a-game-is-missing) liste les premières vérifications. Si un jeu a été associé au mauvais jeu Steam, faites un clic droit dessus et choisissez **Définir l'AppID manuellement…** (voir [Définir l'AppID d'un jeu à la main](advanced.md#set-a-games-appid-by-hand)).

Aucune clé Steam Web API n'est nécessaire : les listes de succès viennent de sources publiques et restent sur votre PC, donc la bibliothèque marche ensuite hors connexion ([comment](sources.md#steam-metadata-without-an-api-key)).

## Notifications et Game Health {#notifications-and-game-health}

**Paramètres → Notification** choisit comment les succès s'affichent : **Automatique** (par défaut : dans le jeu quand c'est possible, sinon en notification Windows), **Overlay en jeu**, **Notification Windows** ou **Les deux**. Si le mode Ne pas déranger de Windows les masque pendant que vous jouez, activez **Notifications prioritaires**. Voir [Notifications](notifications.md).

Quand un jeu pose problème, le bouton **outils** de sa tuile ouvre **Game Health** : il dit si AW Next voit le jeu et ses succès, et propose les réparations utiles (voir [Game Health](game-health.md)). Pour rejouer un jeu de zéro, utilisez [Réinitialiser les succès](advanced.md#reset-a-games-achievements), qui sauvegarde tout avant.

## Zone de notification et démarrage {#tray-and-startup}

Fermer la fenêtre laisse AW Next dans la zone de notification, où il continue de surveiller les succès et le temps de jeu. **Paramètres → Général** décide s'il démarre avec Windows. Pour quitter, utilisez le menu de l'icône.

## Mises à jour et données existantes {#updates-and-existing-data}

AW Next cherche les nouvelles versions sur GitHub, jamais pendant une partie. Une nouvelle version s'annonce par une notification et un bouton dans la barre de titre. Cliquez sur l'un des deux pour voir ce qui change, puis choisissez **Mettre à jour**, **Plus tard** ou **Ignorer cette version** ; rien n'est téléchargé avant votre choix. Si un jeu tourne, l'installation attend qu'il se ferme. **Paramètres → Vérifier les mises à jour** vérifie tout de suite. Sous Linux, voir [Mises à jour sous Linux](linux.md#updates).

### Versions nightly {#nightly-builds}

Les nightlies (`X.Y.Z-nightly.N`) apportent des corrections et des nouveautés avant la prochaine version, mais sont moins testées. Elles sont sur la [page des versions GitHub](https://github.com/Shirowwww/Achievement-Watcher-Next/releases), marquées **Pre-release**, et dans le salon #nightly du [serveur Discord](https://discord.gg/DjTMrDsXTh).

**Paramètres → Général → Canal de mise à jour** passe de **Stable** à **Nightly**. Revenir à **Stable** propose aussitôt la dernière version, et vos données restent telles quelles.

La mise à jour garde tout ce qui est dans `%APPDATA%\Achievement Watcher Next`. Au premier lancement, AW Next importe aussi une ancienne installation, sans la modifier :

| Vous venez de | Importé depuis |
|---|---|
| Achievement Watcher 3.x | `%APPDATA%\Achievement Watcher 3.0` |
| Achievement Watcher 1.6.8 | `%APPDATA%\Achievement Watcher` |

Les réglages, presets, thèmes, jaquettes, temps de jeu et sauvegardes sont repris, et les captures d'écran vont dans `Pictures\Achievement Watcher Next` sauf si vous avez choisi un autre dossier.

À la désinstallation, une option (désactivée par défaut) supprime aussi vos réglages et vos données (`--delete-app-data` pour une désinstallation silencieuse). Si une mise à jour échoue sans cesse sur le même fichier, **Paramètres → Avancé → Vider les caches** ne supprime que des fichiers qui peuvent être retéléchargés (fichiers de mise à jour, listes de succès et icônes Steam et Ubisoft, outils de réparation d'émulateur) ; vos réglages, parties et sauvegardes restent.

---

**Suite :** [Sources compatibles](sources.md) : ce qu'AW Next sait lire, et ce dont chaque source a besoin.

*Pour aller plus loin : [Notifications](notifications.md) · [Game Health](game-health.md) · [Configuration Goldberg / GBE](emulator-setup.md) · [Dépannage](troubleshooting.md)*

<div align="center">

[← Documentation](README.md) · [Accueil du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
