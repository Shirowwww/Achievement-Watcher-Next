---
title: "Documentation"
description: "Guides pour installer, configurer et dépanner Achievement Watcher Next : sources, notifications, presets, overlay et résolution de problèmes."
permalink: /fr/README.html
---

<div align="center">

# Documentation d'AW Next

Guides pour la configuration, l'usage quotidien et la maintenance.

[Accueil](../index.html) · [Télécharger](https://github.com/Shirowwww/Achievement-Watcher-Next/releases/latest) · [Galerie de presets](../gallery/) · [Galerie de thèmes](../gallery/themes/) · [Journal des modifications](../changelog.md) · [Sécurité](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md) · [Signaler un problème](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) · [Discord](https://discord.gg/DjTMrDsXTh)

<picture><source srcset="../assets/shot/home-800.webp 800w, ../assets/shot/home-1280.webp 1280w, ../assets/shot/home-1920.webp 1920w, ../assets/shot/home.webp 2602w" sizes="(max-width: 700px) 100vw, 800px"><img src="../screenshot/home.png" width="800" height="493" alt="La bibliothèque d'AW Next"></picture>

</div>

## Commencez ici {#start-here}

Lisez dans l'ordre ou allez à ce dont vous avez besoin. Chaque page se termine par un lien vers la suivante.

| # | Guide | Ce qu'il couvre |
|---|---|---|
| 1 | [Premiers pas](getting-started.md) | Installation, premier lancement, Simple et Avancé, trouver les jeux, mises à jour |
| 2 | [Sources compatibles](sources.md) | Toutes les sources qu'AW Next lit, les comptes, et ce dont chacune a besoin |
| 3 | [Notifications](notifications.md) | Comment les succès s'affichent, sons, position, captures d'écran |
| 4 | [Presets de notification](presets.md) | L'apparence de la popup, créer la vôtre, partager des fichiers `.awpreset` |
| 5 | [Overlay](overlay.md) | La liste des succès en jeu : recherche, filtres, rareté |
| 6 | [Manette](controller.md) | Utiliser l'application et l'overlay avec une manette |
| 7 | [Game Health](game-health.md) | Le bilan de chaque jeu et ses réparations guidées |
| 8 | [Dépannage](troubleshooting.md) | Jeux manquants, progression, notifications et temps de jeu |

## Quand vous en avez besoin {#when-you-need-it}

| Guide | Ce qu'il couvre |
|---|---|
| [FAQ](faq.md) | Des réponses courtes aux questions habituelles |
| [Linux et Steam Deck](linux.md) | L'AppImage, les bureaux, le raccourci de l'overlay, Steam, Proton et les lanceurs |
| [Outils avancés](advanced.md) | Maintenance, vidage des caches, réinitialisations, jeux manuels, diagnostics |
| [Configuration Goldberg / GBE](emulator-setup.md) | Vérifier ou réparer un jeu Steam émulé |
| [Configuration Uplay, R1 et R2](uplay-r2.md) | La même chose pour les jeux Ubisoft |
| [Popups GOG, Ubisoft, EA et Xbox](../store-achievement-popups.md) | Les popups pour les jeux des boutiques autres que Steam, et ce que chacune demande |
| [Extension Playnite](../playnite.md) | Les succès dans Playnite pour chaque jeu suivi par AW Next |
| [Comparaison](comparison.md) | En quoi AW Next diffère d'Achievement Watcher 2.x et d'Achievements |
| [Galeries communautaires](community-galleries.md) | Les presets et thèmes des autres, et partager les vôtres |

Quand l'application est ouverte, **Paramètres > Aide** est la référence la plus rapide : elle utilise votre propre raccourci, votre manette et vos réglages de notification. **Paramètres > Nouveautés** liste les changements de chaque version.

## Référence pour les développeurs {#developer-reference}

Pour les contributeurs et tous ceux qui compilent AW Next depuis les sources.

| Sujet | Référence |
|---|---|
| Contribuer, branches, tests, style des commits | [CONTRIBUTING.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/CONTRIBUTING.md) |
| Environnement de développement, lancement, empaquetage | [BUILD.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/BUILD.md) |
| Limites entre l'application, le rendu et le Watchdog ; le contrat des parseurs | [Architecture](../architecture.md) |
| Formats de fichiers Goldberg / GBE, détection, règles de réparation | [Référence Goldberg / GBE](../goldberg-gbe.md) |
| Comment les jeux Uplay R1/R2 sont identifiés, réparés et lus | [Référence Uplay R1/R2](../uplay-reference.md) |
| Versions, publication, CI, validation des mises à jour | [Processus de publication](../RELEASE_WORKFLOW.md) |
| L'installateur, le désinstallateur et la mise à jour | [Installateur, désinstallateur et mises à jour](../INSTALLER_AND_UPDATES.md) |
| Traduction, formatage Intl, routage des liens, le linter des langues | [Localisation](../localization.md) |
| Fichiers de langue et parité des clés | [app/locale/README.md](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/app/locale/README.md) |
| Le fichier de thème portable et ses versions | [Format .awtheme](../awtheme-format.md) |

## Où sont vos données {#where-your-data-lives}

Tout ce qu'écrit AW Next est dans **`%APPDATA%\Achievement Watcher Next`** (`~/.config/Achievement Watcher Next` sous Linux, même organisation). Les chemins ci-dessous partent de là. La mise à jour garde tout.

| Quoi | Où |
|---|---|
| Réglages, index et bases de données | `cfg\` (`options.ini` est le fichier des réglages) |
| Journaux | `logs\` |
| Presets créés ou importés, et leurs images | `presets\Users Presets\`, `presets\images\` |
| Sons ajoutés | `sounds\` |
| Thèmes enregistrés ou importés, et leurs images | `theme-packs\`, `theme-images\` |
| Un thème en feuille de style déposé à la main | `themes\` |
| Sauvegardes des succès, et celles faites avant une réparation GBE | `backups\achievements\`, `backups\gbe\` |
| Jaquettes et icônes de jeux | `covers\`, `gameIcons\` |
| Captures d'écran | `Pictures\Achievement Watcher Next` (ou le dossier choisi) |
| Comptes connectés, chiffrés | `steam_session.enc`, `epic_tokens.enc`, et les fichiers `*-auth.json` de `cfg\` |
| **Retéléchargeable :** listes de succès, icônes et rareté | `steam_cache\`, `uplay_cache\` |
| **Retéléchargeable :** outils et résultats d'analyse des dossiers | `cache\` (sauf `cache\uplayR2`, qui contient une DLL que vous avez fournie) |
| Sauvegardes GBE Fork (écrites par l'émulateur) | `%APPDATA%\GSE Saves` |
| Sauvegardes Goldberg classiques (idem) | `%APPDATA%\Goldberg SteamEmu Saves` |

**Paramètres > Avancé > Vider les caches** vide les deux lignes « retéléchargeable » et rien d'autre. Copiez les autres dossiers avant une réinstallation.

### Ce qui quitte ce PC {#what-leaves-this-pc}

AW Next n'a ni statistiques d'usage, ni télémétrie, ni compte à lui. Il n'envoie que les recherches dont il a besoin, et garde chaque réponse pour que la bibliothèque marche hors connexion.

| Il demande | À | Avec |
|---|---|---|
| Listes de succès, icônes, rareté mondiale | Les points d'accès publics de Steam, la page Steam Community, SteamHunters, Exophase | L'AppID d'un jeu et la langue de l'interface |
| Jaquettes et logos | Le CDN Steam, SteamDB, SteamGridDB | L'AppID ou le titre d'un jeu |
| Vérification et téléchargement des mises à jour | Le flux des versions GitHub | Rien d'autre que la requête |
| Outils de réparation, quand vous lancez une réparation | Les projets GBE Fork, Steamless, API-bypass et CrakFiles | Rien d'autre que la requête |
| Votre bibliothèque et vos succès, **seulement si vous connectez un compte** | Steam, Epic, Xbox Network, PlayStation Network, EA ou Rockstar Games | La session du compte ; pour les succès Steam, le Steam ID public |
| Votre bibliothèque et vos succès RetroAchievements, **seulement si vous le connectez** | retroachievements.org | Votre nom d'utilisateur et votre clé Web API, enregistrés chiffrés sur ce PC |
| Les trophées de votre PS3 ou PS4, **seulement si vous les importez** | La console, par FTP sur votre réseau local | Rien ne quitte votre réseau |
| Presets et thèmes de la communauté, **seulement si vous ouvrez la galerie ou y publiez** | Le service de galerie, `aw-gallery.shirow.dedyn.io` | La demande de liste ; un fichier seulement quand vous cliquez sur Publier |

Rien d'autre n'est envoyé : ni votre bibliothèque, ni votre temps de jeu, ni vos dossiers, ni vos captures. La diffusion locale facultative sur le port 8082 n'écoute que sur `127.0.0.1` : seuls les programmes de ce PC peuvent la lire.

Ce site ne pose aucun cookie. Il compte les pages vues avec Cloudflare Web Analytics, qui n'utilise pas de cookie non plus, et charge tout le reste depuis son propre hébergement. Les pages de galerie récupèrent leur liste auprès du service de galerie ci-dessus, et reviennent à une copie enregistrée s'il est injoignable.
