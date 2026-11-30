---
title: "Configuration des succès Goldberg et GBE Fork"
description: "Diagnostiquez ou réparez un jeu Steam émulé avec Goldberg ou GBE Fork, avec une sauvegarde et une confirmation avant chaque écriture."
---

# Configuration des succès avec Goldberg et GBE Fork

Goldberg et GBE Fork sont des émulateurs Steam : ils remplacent Steam et écrivent chaque succès dans un fichier de sauvegarde. AW Next lit ces sauvegardes et affiche la popup par-dessus le jeu. Il sait aussi vérifier et réparer la configuration de l'émulateur d'un jeu quand il manque quelque chose.

## Comment avoir les notifications de succès avec Goldberg ou GBE Fork ? {#how-do-i-get-achievement-notifications-with-goldberg-or-gbe-fork}

1. Ajoutez le jeu ou sa bibliothèque dans **Paramètres → Dossiers**, ou lancez la **Recherche auto**.
2. Si le jeu reste à 0 %, faites un clic droit dessus et choisissez **Diagnostiquer l'émulateur**, ou ouvrez son panneau [Game Health](game-health.md).
3. Lisez le rapport, puis utilisez **Appliquer le fix émulateur** s'il propose une réparation.
4. Lancez le jeu, débloquez un succès et actualisez AW Next si besoin.

Rien n'est écrit dans le dossier d'un jeu avant que vous demandiez une réparation.

> [!WARNING]
> Les outils de réparation modifient des fichiers dans le dossier du jeu. Ne les utilisez qu'avec des jeux que vous possédez, et gardez votre propre sauvegarde si un jeu compte pour vous.

## Le schéma et la sauvegarde sont deux fichiers différents {#schema-and-save-files-are-different}

Deux fichiers différents s'appellent tous les deux `achievements.json` :

| | Fichier de schéma | Fichier de sauvegarde |
|---|---|---|
| Où | `<game>\steam_settings\achievements.json` | `%APPDATA%\GSE Saves\<appid>\achievements.json` (ou `Goldberg SteamEmu Saves`) |
| Contient | Les noms, descriptions et icônes des succès | Les succès que vous avez débloqués |
| S'il manque | AW Next peut trouver la liste ailleurs | Le jeu affiche 0 % jusqu'au premier succès |

Un fichier de schéma seul ne veut pas dire qu'un succès est débloqué, et une sauvegarde sans succès est un 0 % normal. Si l'émulateur sauvegarde ailleurs (`local_save_path`), AW Next suit.

## Outils de réparation {#repair-tools}

Faites un clic droit sur un jeu, puis **Émulateur et outils**.

<div align="center">
<picture><source srcset="../assets/shot/emulator-tools-800.webp 800w, ../assets/shot/emulator-tools.webp 1049w" sizes="(max-width: 700px) 100vw, 560px"><img src="../screenshot/emulator-tools.png" width="560" height="336" alt="Menu contextuel Émulateur et outils" loading="lazy" decoding="async"></picture><br>
<sub>Clic droit sur un jeu → Émulateur et outils</sub>
</div>

- **Diagnostiquer l'émulateur** indique l'émulateur, l'AppID, le nombre de succès du schéma et de la sauvegarde, et tout ce qui manque ou ne correspond pas. Il ne change rien.
- **Appliquer le fix émulateur** installe le bon fichier GBE Fork (`steam_api.dll` ou `steam_api64.dll`), construit la liste des succès avec ses icônes, et écrit `steam_appid.txt` et les fichiers de réglages GBE s'ils manquent. Chaque fichier remplacé est sauvegardé d'abord. Si une étape échoue, tout est remis comme avant.
- **Retirer le DRM Steam (Steamless)** retire SteamStub de l'exécutable du jeu quand l'émulateur ne peut pas se charger autrement. L'original est gardé sous `*.steamstub.bak`. Cela ne sert à rien pour un jeu sans SteamStub.
- **Sauvegarder GBE/Goldberg** et **Restaurer la dernière sauvegarde GBE/Goldberg** enregistrent et remettent les fichiers actuels de l'émulateur.
- **Chercher un fix communautaire (CrakFiles)…** cherche un correctif sur CrakFiles. AW Next n'utilise jamais CrakFiles autrement, sauf si vous activez **Appliquer auto un fix communautaire (CrakFiles)**.

Les jeux Unreal Engine, dont les fichiers Steam sont sous `Engine\Binaries\ThirdParty\Steamworks`, se réparent de la même façon.

### Réglages du fix {#settings-for-the-fix}

**Paramètres → Steam / GBE Fork** (mode Avancé) regroupe les options. Toutes sont désactivées par défaut.

<div align="center">
<picture><source srcset="../assets/shot/steam-gbe-panel-800.webp 800w, ../assets/shot/steam-gbe-panel.webp 940w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/steam-gbe-panel.png" width="720" height="529" alt="Paramètres - Steam / GBE Fork"></picture><br>
<sub>La réparation automatique, les interrupteurs DLC et identité, et le retrait de SteamStub</sub>
</div>

| Réglage | Ce qu'il fait |
|---|---|
| **Corriger automatiquement les nouveaux jeux détectés** | Répare les nouveaux jeux pendant une analyse. Désactivé, une analyse n'écrit rien dans les dossiers de jeux. |
| **Gérer la propriété des DLC** | L'émulateur déclare tous les DLC comme possédés (`configs.app.ini`). |
| **Écrire le nom de compte et la langue** | Écrit votre nom de compte et votre langue (`configs.user.ini`). |
| **Retirer auto le DRM SteamStub** | Laisse le fix lancer Steamless seul. Désactivé, le fix manuel demande d'abord, et le fix automatique laisse un jeu protégé tel quel. |

Aucun de ces réglages ne touche aux succès. Un jeu qui a déjà son propre nom de compte le garde, sauf si vous acceptez de le remplacer.

La carte **Identité de l'émulateur** règle le **Nom du compte** et le **Steam ID** à écrire (vide garde votre nom de profil et l'ID propre à chaque jeu), et un **Dossier de sauvegarde** pour chaque jeu corrigé à partir de là (vide garde `%APPDATA%\GSE Saves`).

**DLL d'émulateur** vous permet d'utiliser votre propre `steam_api.dll` ou `steam_api64.dll` au lieu du GBE Fork téléchargé. AW Next vérifie que c'est bien un fichier d'émulateur Steam du bon type, et l'ignore sinon. **Utiliser la version officielle** revient au téléchargement.

Pour défaire ce que ces interrupteurs ont écrit, faites un clic droit sur le jeu et choisissez **Retirer la configuration émulateur d'AW Next**. Il montre d'abord ce qu'il va retirer, et garde chaque valeur que vous ou le repack avez mise.

## Définir l'AppID manuellement {#set-appid-manually}

Si un jeu a été associé au mauvais jeu Steam, faites un clic droit dessus et choisissez **Définir l'AppID manuellement…**. L'AppID est écrit dans `steam_appid.txt` et retenu pour ce dossier, donc les réparations suivantes l'utilisent. **Effacer l'AppID manuel**, dans le même menu, le retire.

## Problèmes courants {#common-problems}

**Le jeu n'apparaît pas.** Lancez le jeu une fois pour que l'émulateur crée sa sauvegarde, ou ajoutez le dossier qui contient le jeu (pas un disque entier). Puis lancez **Générer les configs** dans **Paramètres → Dossiers**.

**Tous les succès restent verrouillés.** Vérifiez dans cet ordre :

1. Rien n'est encore débloqué : une sauvegarde vide est normale.
2. Le schéma ne correspond pas à la sauvegarde : lancez **Diagnostiquer l'émulateur**, puis réparez.
3. L'émulateur sauvegarde ailleurs : ajoutez ce dossier.
4. L'AppID est faux : utilisez **Définir l'AppID manuellement…**, puis réparez à nouveau.

**Il manque des descriptions ou des icônes.** Relancez **Appliquer le fix émulateur**. AW Next ne peut pas afficher des descriptions qu'aucune source ne fournit.

**AW Next voit le succès mais pas la popup du jeu lui-même.** Le schéma du jeu est incomplet : vérifiez que `steam_settings\achievements.json` utilise les mêmes noms que le fichier de sauvegarde.

Certains jeux n'utilisent pas du tout les succès Steam, même vendus sur Steam, et ne peuvent pas être suivis ainsi. Les formats de fichiers et les règles de détection sont dans la [référence technique Goldberg/GBE](../goldberg-gbe.md).

---

**Suite :** [Configuration Uplay, R1 et R2](uplay-r2.md), la même chose pour les jeux Ubisoft qui ne chargent pas `steam_api.dll`.

<div align="center">

[← Documentation](README.md) · [Référence technique](../goldberg-gbe.md) · [Accueil du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
