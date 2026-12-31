---
title: "FAQ du suivi de succès"
description: "Réponses courtes sur les comptes, les sources, les notifications, la sécurité, les sauvegardes et les plateformes prises en charge par Achievement Watcher Next."
---

# FAQ du suivi des succès

Des réponses courtes aux questions habituelles, chacune avec un lien vers le guide qui en parle.

## Pour commencer {#getting-set-up}

### Faut-il une clé Steam Web API, ou un compte ? {#do-i-need-a-steam-web-api-key-or-an-account}
Non. Les listes de succès viennent de sources publiques sans clé. Vos succès Steam sont lus dans les fichiers de Steam sur ce PC, donc un profil privé marche pour tous les jeux joués ici. Les comptes sont facultatifs : **Paramètres > Comptes** connecte Steam, Epic, Xbox PC, PlayStation, EA, Rockstar Games ou RetroAchievements pour ajouter ce que ce PC ne voit pas, comme les jeux joués ailleurs. Les sessions sont enregistrées chiffrées sur ce PC. Voir [Comptes connectés](sources.md#connected-accounts).

### Sur quels systèmes fonctionne-t-il ? {#which-platforms-does-it-run-on}
Windows 10 et 11, et Linux (x64). Rien d'autre n'est à installer.

### Fonctionne-t-il sous Linux ou sur Steam Deck ? {#does-it-run-on-linux-or-the-steam-deck}
Sous Linux, oui, en bêta : une AppImage native pour GNOME et KDE Plasma, sous Wayland ou X11. Elle trouve les jeux lancés avec Steam et Proton, Wine, Lutris, Heroic ou Bottles, et se met à jour toute seule. Sur Steam Deck, il fonctionne aussi, en bêta : en mode Bureau et, avec le plugin Decky, en mode Jeu. Voir [Linux et Steam Deck](linux.md).

### Gère-t-il RetroAchievements ? {#does-it-support-retroachievements}
Oui. Activez **RetroAchievements** dans **Paramètres > Consoles et portages**, puis saisissez votre nom d'utilisateur et votre clé Web API dans **Paramètres > Comptes**. Vos jeux arrivent tout seuls, et les nouveaux succès s'affichent pendant que l'émulateur tourne. Voir [RetroAchievements](sources.md#retroachievements).

### Affiche-t-il les trophées PlayStation ? {#does-it-show-playstation-trophies}
Oui. Connectez votre compte PlayStation dans **Paramètres > Comptes** (vous vous connectez sur la page de Sony) et vos jeux et trophées arrivent, avec le taux de Sony pour chaque trophée. La connexion dure des semaines et se renouvelle seule. Une PS3 ou PS4 jailbreakée peut aussi être lue par FTP depuis le même onglet. Voir [Comptes connectés](sources.md#connected-accounts).

### Fonctionne-t-il hors connexion ? {#does-it-work-offline}
Oui, pour les jeux locaux et tout ce qui a déjà été vu. Les noms, descriptions et images sont téléchargés une fois et gardés dans `%APPDATA%\Achievement Watcher Next\steam_cache` (`~/.config/Achievement Watcher Next/steam_cache` sous Linux).

### Est-ce que je perds quelque chose en mode Simple ? {#do-i-lose-anything-by-choosing-simple-mode}
Non. Simple masque des réglages et ne désactive rien. Revenir en Avancé réaffiche chaque réglage avec sa valeur. Voir [Premiers pas](getting-started.md#simple-and-advanced).

### Peut-il afficher des jeux possédés mais jamais installés, ou des succès obtenus sur un autre PC ? {#can-it-show-games-i-own-but-never-installed-or-unlocks-from-another-pc}
Oui. Réglez la source Steam sur **Possédé(s)** et connectez votre compte Steam, puis activez **Ajouter les jeux que tu possèdes** ou **Ajouter les jeux partagés avec toi via la famille Steam** dans **Paramètres > Comptes**. Les deux sont désactivés par défaut, car une grande bibliothèque rallonge beaucoup la première analyse. Un jeu sans rien sur ce PC est alors lu sur votre profil Steam, dont les détails de jeu doivent être publics. Voir [Comptes connectés](sources.md#connected-accounts).

## La bibliothèque {#the-library}

### Un jeu manque {#a-game-is-missing}
Vérifiez que sa source est activée dans **Paramètres > Sources** (ou **Consoles et portages**), lancez la **Recherche auto** dans **Paramètres > Dossiers**, et désactivez **Afficher uniquement les jeux installés**. La liste complète est dans le [Dépannage](troubleshooting.md#a-game-is-missing).

### Un jeu affiche « Pas de succès » {#a-game-shows-no-achievements}
Le jeu n'a pas de succès. Il reste dans la bibliothèque, son temps de jeu est compté, et il est exclu des statistiques de complétion. Le réglage **Mention « Pas de succès »** dans **Paramètres > Apparence > Tuiles de la bibliothèque** écrit ces mots sur sa tuile ou la laisse vide.

### Un jeu affiche 0 % alors que j'ai débloqué des succès {#a-game-shows-0-although-i-have-unlocked-achievements}
AW Next trouve la liste des succès mais pas de fichier de déblocage. Ouvrez le panneau [Game Health](game-health.md) du jeu : il nomme la pièce manquante et propose les réparations utiles.

### Un jeu ajouté à la main indique « Temps de jeu seulement » {#a-game-i-added-by-hand-says-playtime-only}
AW Next compte son temps de jeu, mais rien sur ce PC n'enregistre encore ses succès. Appliquez un fix émulateur, ou ajoutez le dossier où le jeu sauvegarde ses succès. Voir [Game Health](game-health.md#the-states).

### Un dossier de repack ou « QuickSFV » apparaît comme un jeu {#a-repack-folder-or-quicksfv-shows-up-as-a-game}
Les anciennes versions prenaient les installateurs et outils des repacks pour des jeux. AW Next les ignore désormais. Masquez ou retirez une fois les anciennes entrées ; elles ne reviennent pas.

### Un jeu ajouté à Steam avec LuaTools ou SteamTools n'affiche aucun succès {#a-game-i-added-to-steam-with-luatools-or-steamtools-shows-no-achievements}
Lancez-le depuis Steam et débloquez quelque chose : Steam enregistre le succès, et AW Next le lit quel que soit le réglage Steam dans **Paramètres > Sources**. Les jeux GreenLuma sont lus aussi : avec les jeux Steam désactivés, seuls ceux que possède votre compte Steam connecté peuvent rester masqués.

### Pourquoi le même jeu apparaît-il deux fois ? {#why-does-the-same-game-appear-twice}
Deux sources l'ont trouvé. **Fusionner les doublons** dans **Paramètres > Général** les réunit. Si une entrée est un vieux dossier de sauvegarde, retirez-la (les jeux retirés sont listés en bas de **Paramètres > Général**).

### Une mise à jour du jeu a ajouté des succès que je ne vois pas {#a-game-update-added-achievements-and-i-do-not-see-them}
Une liste se revérifie tous les 3 jours. Pour vérifier maintenant, utilisez **Paramètres > Avancé > Revérifier les listes de succès**.

### Un jeu a été associé à la mauvaise version Steam {#a-game-was-matched-to-the-wrong-steam-release}
Faites un clic droit dessus et choisissez **Définir l'AppID manuellement…**. Voir [Définir l'AppID d'un jeu à la main](advanced.md#set-a-games-appid-by-hand).

## Notifications {#notifications}

### Rien ne s'affiche quand je débloque un succès {#nothing-appears-when-i-unlock-something}
Commencez par la ligne Notifications du panneau [Game Health](game-health.md) du jeu, puis suivez [Si un test ou un succès ne s'affiche pas](notifications.md#if-a-test-or-unlock-does-not-appear).

### La popup de l'overlay ne s'affiche pas dans un jeu précis {#the-overlay-popup-does-not-show-in-one-particular-game}
Le jeu est sans doute en plein écran exclusif, où la popup ne peut pas être dessinée. En **Automatique**, AW Next affiche une notification Windows à la place. Si rien ne passe, mettez le jeu en mode fenêtré sans bordure. Voir [comment Automatique décide](notifications.md#how-automatic-decides).

### Les notifications sont masquées pendant que je joue {#notifications-are-hidden-while-i-play}
C'est le mode Ne pas déranger de Windows. Activez **Notifications prioritaires** et acceptez la demande de Windows. Voir [Notifications Windows prioritaires](notifications.md#priority-windows-notifications).

### Puis-je changer l'apparence de la popup, ou partager un design ? {#can-i-change-how-the-popup-looks-or-share-a-design}
Oui. Dix presets sont fournis, l'onglet **Presets de notification** crée les vôtres, et chaque preset s'exporte en un seul fichier `.awpreset`. Voir [Presets de notification](presets.md).

### Puis-je montrer mes succès en stream ? {#can-i-put-unlocks-on-my-stream}
Oui, avec une source Navigateur dans OBS. L'adresse est dans **Paramètres > Captures > Source navigateur OBS**. Voir [Afficher les succès en stream (OBS)](notifications.md#show-unlocks-on-stream-obs).

### L'overlay et la popup, c'est la même chose ? {#is-the-overlay-the-same-thing-as-the-popup}
Non. La popup annonce un succès. L'**overlay** est la liste complète des succès que vous ouvrez avec `Ctrl+Shift+K` pendant qu'un jeu tourne. Voir le [guide de l'overlay](overlay.md).

### Sous Linux, Ctrl+Shift+K ne fait rien dans mon jeu {#on-linux-ctrlshiftk-does-nothing-in-my-game}
Sous Wayland, AW Next ne voit pas les touches pressées dans un jeu Wayland natif. Associez une touche, dans les réglages clavier de votre bureau, à `/home/you/.local/bin/achievement-watcher --toggle-overlay`, avec votre nom d'utilisateur à la place de `you`. Voir [Raccourci de l'overlay](linux.md#overlay-shortcut).

## Sécurité et données {#safety-and-data}

### AW Next modifie-t-il mes jeux, ou envoie-t-il quelque chose hors de mon PC ? {#does-aw-next-modify-my-games-or-send-anything-off-my-pc}
Lire les succès ne change rien. Les outils de réparation (le menu clic droit **Émulateur et outils** d'un jeu, et les onglets d'émulateurs des Paramètres) écrivent dans le dossier d'un jeu, toujours après votre confirmation et avec une sauvegarde ; la réparation automatique est désactivée par défaut. Ne les utilisez qu'avec des jeux que vous possédez. À part les recherches de données et les comptes que vous connectez, rien ne quitte ce PC. Voir [Ce qui quitte ce PC](README.md#what-leaves-this-pc).

### Mon antivirus a signalé ou supprimé un fichier {#my-antivirus-flagged-or-removed-a-file}
C'est presque sûrement l'émulateur Steam ou un loader Ubisoft, et un faux positif : ces fichiers remplacent Steam ou Ubisoft Connect, ce que les antivirus surveillent justement. Ils ne sont écrits que si vous lancez une réparation, ouvrez l'onglet Ubisoft ou activez la réparation automatique. Le proxy de succès Ubisoft, que vous installez vous-même, est le même cas. Autorisez le fichier, ou excluez `%APPDATA%\Achievement Watcher Next\cache`. Ne coupez jamais votre protection. Voir [Dépannage → Antivirus](troubleshooting.md#antivirus-or-smartscreen-warning).

### Windows SmartScreen avertit à propos de l'installateur {#windows-smartscreen-warns-about-the-installer}
Les versions sont signées avec le certificat du projet plutôt qu'avec un certificat commercial, donc SmartScreen peut vous demander de confirmer. Vous n'avez jamais besoin d'installer ce certificat, et la mise à jour intégrée n'installe que des fichiers signés avec lui. Ne téléchargez que depuis la [page officielle des versions](https://github.com/Shirowwww/Achievement-Watcher-Next/releases). Pour vérifier un installateur vous-même, lancez `Get-FileHash <installer> -Algorithm SHA256` et ouvrez `https://www.virustotal.com/gui/file/<hash>`. La version actuelle est
[3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195).
Voir [Dépannage → Vérifier une version vous-même](troubleshooting.md#checking-a-release-yourself).

### Sous Linux, pourquoi une demande du trousseau apparaît-elle ? {#on-linux-why-does-a-keyring-prompt-appear}
AW Next chiffre vos connexions avec le trousseau de votre bureau. Avec l'ouverture de session automatique, le trousseau reste verrouillé, donc le bureau vous demande de le déverrouiller. Annuler ne pose pas de problème : l'application continue de fonctionner et redemande au démarrage suivant. Voir [Demande du trousseau](linux.md#keyring-prompt).

### Où sont mes données, et une mise à jour les efface-t-elle ? {#where-is-my-data-and-does-updating-lose-it}
Tout est dans `%APPDATA%\Achievement Watcher Next` (`~/.config/Achievement Watcher Next` sous Linux), et la mise à jour le garde. Le premier lancement importe aussi un ancien dossier Achievement Watcher sans le modifier. Les mises à jour ne téléchargent que ce qui a changé. Voir [Mises à jour et données existantes](getting-started.md#updates-and-existing-data).

### Puis-je avoir une correction avant la prochaine version ? {#can-i-get-a-fix-before-the-next-release}
Oui, avec une version nightly, publiée sur la page des versions GitHub et dans le salon #nightly sur Discord. Les nightlies sont plus récentes mais moins testées. Choisissez **Paramètres > Général > Canal de mise à jour > Nightly**, et revenez à **Stable** quand vous voulez. Voir [Versions nightly](getting-started.md#nightly-builds).

### Comment passer à un nouveau PC, ou sauvegarder ma configuration ? {#how-do-i-move-to-a-new-pc-or-back-up-my-setup}
**Paramètres > Avancé > Sauvegarde du profil > Exporter le profil…** enregistre vos réglages, choix de bibliothèque, presets, thèmes, jaquettes et temps de jeu dans un seul fichier `.awbackup`. Sur le nouveau PC, choisissez **Restaurer le profil…** ; il s'applique au démarrage suivant. Les connexions ne sont pas enregistrées : reconnectez vos comptes. Activez **Inclure les sauvegardes d’émulateur** avant l'export pour emporter aussi les succès et les parties de vos jeux émulés. Voir [Sauvegarde du profil](advanced.md#profile-backup).

### Existe-t-il une version portable ? {#is-there-a-portable-version}
Oui. Le ZIP portable garde l'application et ses données dans un seul dossier. Quand une nouvelle version sort, il ouvre la page de la version au lieu de l'installer ; extrayez la nouvelle archive par-dessus l'ancien dossier et vos données restent.

### Comment quitter complètement ? {#how-do-i-quit-completely}
Fermer la fenêtre laisse AW Next dans la zone de notification pour que le suivi continue. Quittez depuis le menu de l'icône.

## Le projet {#the-project}

### Fonctionne-t-il avec les jeux Goldberg, GBE Fork et CODEX ? {#does-it-work-with-goldberg-gbe-fork-and-codex-games}
Oui. AW Next lit les fichiers que Goldberg, GBE Fork, CODEX, RUNE et CPY écrivent, et sait installer et réparer GBE Fork pour un jeu. Voir [Sources compatibles](sources.md) et [Configuration Goldberg et GBE Fork](emulator-setup.md).

### Est-ce la même application que l'Achievement Watcher de Xan105 ? {#is-this-the-same-app-as-xan105s-achievement-watcher}
C'en est la suite, après la branche 2.x de darktakayanagi, avec un environnement récent, la prise en charge de Linux, plus de sources et un bilan de santé par jeu avec des réparations guidées. Voir la [Comparaison](comparison.md).

### Peut-il me procurer des jeux, des clés ou des comptes ? {#can-it-get-me-games-keys-or-accounts}
Non, et le suivi des issues ne peut pas aider pour ça non plus. AW Next ne contient aucun fichier de jeu et ne contourne pas les vérifications de propriété en ligne.

### J'ai trouvé un bug ou j'ai une idée {#i-found-a-bug-or-have-an-idea}
[Ouvrez une issue](https://github.com/Shirowwww/Achievement-Watcher-Next/issues) avec la version de l'application, votre version de Windows (ou votre distribution Linux et votre bureau), la source concernée et les journaux. Signalez un problème de sécurité en privé via la [politique de sécurité](https://github.com/Shirowwww/Achievement-Watcher-Next/blob/main/SECURITY.md). Pour les questions, demandez sur le [serveur Discord](https://discord.gg/DjTMrDsXTh).

---

**Toujours bloqué ?** Le [Dépannage](troubleshooting.md) passe chaque problème en revue dans l'ordre.

<div align="center">

[← Documentation](README.md) · [Accueil du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
