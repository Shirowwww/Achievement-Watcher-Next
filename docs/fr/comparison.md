---
title: "Comparaison d'AW Next"
description: "En quoi Achievement Watcher Next diffère d'Achievement Watcher 2.x et de l'application Achievements, fonctionnalité par fonctionnalité."
---

# Comparaison d'AW Next

Achievement Watcher Next prend la suite d'[Achievement Watcher](https://github.com/xan105/Achievement-Watcher),
de Xan105, qui n'est plus maintenu. Cette page le compare aux autres outils qui affichent les succès
des jeux de votre PC, jeux émulés compris. Chaque projet a été vérifié sur sa propre page le
30 novembre 2026.

| | **AW Next** | [Achievements](https://github.com/PSerban93/Achievements) | [Steam Achievement Notifier](https://github.com/SteamAchievementNotifier/SteamAchievementNotifier) | [Sentinel](https://github.com/RemakeCode/sentinel) | [Achievement Watcher](https://github.com/darktakayanagi/Achievement-Watcher) |
|---|:---:|:---:|:---:|:---:|:---:|
| Fonctionne sous | Windows, Linux | Windows | Windows, Linux | Linux | Windows |
| État | Actif (3.12.9) | Actif (1.3.3) | Actif (1.9.48) | Actif (2.2.0) | Archivé (dernière 2.0.32, janvier 2026) |
| Prix, licence | Gratuit, LGPL-3.0 | Gratuit, MIT | Gratuit, aucune licence publiée | Gratuit, MIT | Gratuit, LGPL-3.0 |
| Steam | ✅ | ✅ | ✅ | ❌ | ✅ |
| GOG, Epic, Ubisoft, EA, Xbox PC | ✅ plus Rockstar | ✅ | ❌ | ❌ | ⚠️ Anciennes versions de certains |
| Sauvegardes d'émulateurs Steam (Goldberg, GBE, CODEX, RUNE...) | ✅ | ✅ | ❌ | ⚠️ Goldberg/GSE, CODEX, RUNE, Uplay R2 | ✅ |
| Émulateurs de console (RPCS3, ShadPS4, KytyPS5, Xenia) | ✅ | ✅ | ❌ | ❌ | ⚠️ RPCS3 |
| Portages recompilés de jeux console | ✅ | ✅ | ❌ | ❌ | ❌ |
| RetroAchievements | ✅ | ✅ | ✅ | ❌ | ❌ |
| Répare une configuration d'émulateur cassée | ✅ Game Health | ⚠️ Lance les scripts Achievement Enabler | ❌ | ⚠️ Configuration au mieux | ❌ |
| Popup par-dessus le jeu | ✅ Choisit seul entre popup et notification Windows | ✅ | ✅ Pas en plein écran exclusif | ✅ | ✅ |
| Créer et partager des popups | ✅ Éditeur et galerie | ✅ Thèmes et presets | ✅ Thèmes partageables | ❌ | ❌ |
| Capture au déblocage | ✅ | ✅ | ✅ | ❌ | ✅ |
| Clip vidéo au déblocage | ✅ 10 à 60 s | ✅ 10 à 30 s | ❌ | ❌ | ❌ |
| Liste des succès par-dessus le jeu | ✅ | ✅ | ⚠️ Une fenêtre pour logiciel de stream | ⚠️ Dans le mode Jeu de Steam | ❌ |
| Manette | ✅ | ✅ | ❌ | ⚠️ Dans le mode Jeu de Steam | ❌ |
| Overlay de stream (OBS) | ✅ Source navigateur | ❌ | ✅ Fenêtre de stream | ❌ | ⚠️ Websocket |
| Steam Deck | ⚠️ Plugin Decky, pas encore essayé sur un vrai Deck | ❌ | ❌ | ✅ Plugin Decky | ❌ |

<sub>✅ pris en charge et documenté · ⚠️ en partie, ou autrement · ❌ absent, ou non documenté par le
projet. Les versions et fonctions viennent du README et des versions GitHub de chaque projet au
30 novembre 2026 ; ces projets évoluent vite, un ❌ peut donc être dépassé.</sub>

## Notes sur chacun {#notes-on-each}

**Achievements**, de PSerban93, lit presque les mêmes sources qu'AW Next sous Windows, enregistre des
clips et a son propre overlay, ses thèmes et ses sauvegardes. Des parties d'AW Next en viennent, sous
sa licence MIT (voir [NOTICE](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/NOTICE)).

**Steam Achievement Notifier** (SAN) affiche des popups personnalisables pour les jeux Steam et
RetroAchievements, sous Windows et Linux. Il ne lit pas les sauvegardes d'émulateurs. AW Next sait
importer les thèmes SAN : voir [Presets](presets.md#import-a-theme-from-steam-achievement-notifier).

**Sentinel** est une application Linux légère pour les jeux Steam émulés, avec des paquets pour les
principales distributions et un plugin Decky pour le Steam Deck.

**Achievement Watcher** est l'origine d'AW Next. L'original de Xan105 s'est arrêté à la 1.6.8 en 2022,
et la suite 2.x de darktakayanagi a été archivée en octobre 2026.

## Autres outils {#other-tools}

Ils sortent dans les mêmes recherches mais font autre chose.

- [Playnite Achievements](https://github.com/justin-delano/PlayniteAchievements) et
  [SuccessStory](https://github.com/Lacro59/playnite-successstory-plugin) sont des extensions du
  lanceur Playnite. Elles affichent dans Playnite les succès de vos comptes (Steam, GOG, Epic, Xbox et
  d'autres), RetroAchievements et certains émulateurs de console, mais pas les sauvegardes
  d'émulateurs Steam. AW Next a sa propre extension Playnite, qui y affiche les données d'AW Next.
- [Hydra](https://github.com/hydralauncher/hydra) est un lanceur qui télécharge des jeux, et suit les
  succès et le temps de jeu de ce que vous lancez par lui. AW Next ne télécharge pas de jeux.
- [Steam Achievement Manager](https://github.com/gibbed/SteamAchievementManager) débloque et
  réinitialise les succès de votre compte Steam. Il lui faut Steam lancé et connecté. AW Next ne fait
  qu'afficher et annoncer les succès.
- [Exophase](https://www.exophase.com/) et [TrueAchievements](https://www.trueachievements.com/) sont
  des sites qui suivent les succès de vos comptes en ligne (Steam, Xbox, PlayStation et d'autres) et
  vous classent parmi les autres joueurs. Ils sont gratuits avec une formule payante, et ne voient pas
  les déblocages qui n'arrivent jamais sur un compte.
- [Lymalink](https://github.com/Morsomus/Lymalink) est un nouvel outil pour Windows et Linux qui lit
  les sauvegardes d'émulateurs Steam et GOG. Il est encore en bêta (0.11.0).

## En bref {#in-short}

Choisissez **AW Next** pour une bibliothèque qui mêle boutiques, jeux émulés et émulateurs de console,
sous Windows ou Linux, avec des réparations pour une configuration qui n'enregistre rien.
**Achievements** est l'alternative la plus proche sous Windows. **Steam Achievement Notifier** convient
à qui veut des popups soignées pour les seuls jeux Steam. **Sentinel** convient à un PC Linux ou un
Steam Deck avec des jeux Steam émulés.

---

<div align="center">

[← Documentation](README.md) · [Page du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
