---
title: "Dépannage"
description: "Solutions pour les jeux manquants, la progression erronée, les notifications qui n'apparaissent pas, le temps de jeu et les alertes de l'antivirus ou de SmartScreen."
---

# Dépannage

Chaque problème ci-dessous a sa propre section, avec les vérifications dans l'ordre où les essayer.

## Commencer ici {#start-here}

- Un seul jeu pose problème ? Ouvrez d'abord son panneau **[Game Health](game-health.md)**. Il dit si AW Next voit le jeu, lit ses succès et peut les annoncer, et propose les réparations utiles. La plupart des problèmes d'un seul jeu s'arrêtent là.
- Toute l'application pose problème ? Lisez la suite. **Paramètres > Aide** donne aussi les premières vérifications sous *Quelque chose ne va pas*.
- Une question ? Demandez sur le [serveur Discord](https://discord.gg/DjTMrDsXTh).

Sous Linux, les problèmes habituels (l'AppImage ne démarre pas, la demande du trousseau, le raccourci de l'overlay sous Wayland) sont traités dans [Linux et Steam Deck](linux.md#install), et les journaux sont dans `~/.config/Achievement Watcher Next/logs`.

## Ouvrir les journaux et les données locales {#open-logs-and-local-data}

<div align="center">
<picture><source srcset="../assets/shot/diagnostics-panel-800.webp 800w, ../assets/shot/diagnostics-panel-1280.webp 1280w, ../assets/shot/diagnostics-panel.webp 1502w" sizes="(max-width: 700px) 100vw, 720px"><img src="../screenshot/diagnostics-panel.png" width="720" height="528" alt="Paramètres - Avancé, diagnostics"></picture><br>
<sub>Versions de l'application et accès rapide aux journaux, aux données et aux mises à jour</sub>
</div>

**Paramètres > Avancé > Diagnostics** ouvre le dossier des journaux ou des données. L'onglet **Avancé** n'apparaît qu'en mode Avancé : changez le réglage **Interface** en haut des **Paramètres** (voir [Simple et Avancé](getting-started.md#simple-and-advanced)).

Les journaux sont dans :

```text
%APPDATA%\Achievement Watcher Next\logs
```

Pour un rapport de bug, utilisez **Exporter les journaux (.zip)** dans la même carte. Cela marche pendant que l'application tourne, ajoute les versions de l'application et du système, et remplace votre nom d'utilisateur Windows, vos clés et vos mots de passe par des marqueurs. Relisez quand même les fichiers avant de les publier : un dossier qui porte votre nom reste tel quel.

Chaque journal bascule vers `<name>.log.1` au-delà de 2 Mo, donc la session précédente est encore là après un plantage. Chaque lancement commence par un bloc `[diag]` avec ce dont un rapport de bug a besoin (versions, chemins, langue, thème et chaque écran) :

```text
===== session 2026-08-11T00:53:31.890Z pid=19276 =====
[diag] app: Achievement Watcher 3.10.0 (packaged)
[diag] runtime: electron 43.4.0 · chrome 150.0.7871.224 · node 24.18.1 · v8 15.0
[diag] display: 3056414223 1080x1920 @1x work=1080x1872 rotation=270
[diag] display: 3933707034 (primary) 2048x1152 @1.25x work=2048x1104 rotation=0
```

Pour une fenêtre qui s'ouvre à la mauvaise taille ou au mauvais endroit, les lignes `[MainWindow]` qui suivent notent où était la fenêtre à chaque affichage, déplacement, redimensionnement ou fermeture.

## Un jeu manque {#a-game-is-missing}

1. Dans **Paramètres > Sources** (ou **Consoles et portages**), vérifiez que la source du jeu est activée.
2. Dans **Paramètres > Dossiers**, lancez la **Recherche auto**, puis **Générer les configs** pour une analyse complète.
3. Si le jeu est dans un endroit inhabituel, ajoutez à la main sa bibliothèque ou son dossier de sauvegarde.
4. Désactivez **Afficher uniquement les jeux installés** : le jeu est peut-être connu mais plus installé.
5. Pour un jeu émulé, lancez-le une fois pour qu'il crée son dossier de sauvegarde.

Un jeu dont le nom n'a pas été trouvé en ligne apparaît quand même, sous son nom local ou son AppID Steam, et se complète à une analyse suivante.

## Les succès restent verrouillés ou à 0 % {#achievements-stay-locked-or-show-0}

Pas de fichier de déblocage veut dire 0 %, même avec une liste de succès complète. Ouvrez le panneau **[Game Health](game-health.md)** du jeu : il nomme la pièce manquante et propose la réparation. Si vous avez joué sur un autre PC, connectez votre compte Steam (voir [Comptes connectés](sources.md#connected-accounts)).

### Le mauvais jeu a été associé {#the-wrong-game-was-matched}

Faites un clic droit dessus et choisissez **Définir l'AppID manuellement…** ; **Effacer l'AppID manuel** l'annule. Voir [Définir l'AppID d'un jeu à la main](advanced.md#set-a-games-appid-by-hand).

### Cela marche avec le bouton Jouer mais pas depuis un raccourci Steam {#it-works-from-the-play-button-but-not-from-a-steam-shortcut}

Un jeu ajouté à Steam comme jeu non-Steam a besoin d'un `steam_appid.txt` dans le dossier de démarrage du raccourci (Démarrer dans), sinon ses succès sont enregistrés sous un autre numéro. Game Health le repère et y écrit le fichier.

### Un crack de la scène n'enregistre rien {#a-scene-crack-records-nothing}

Certains cracks n'enregistrent jamais les succès. Après une heure de jeu sans rien d'enregistré, Game Health le dit et peut installer l'émulateur pris en charge à la place, puis l'annuler plus tard.

Avec RUNE, la cause habituelle est un `achievements.ini` qui ne nomme pas tous les succès : RUNE n'enregistre que ceux que sa liste nomme, et certains jeux lisent cette liste avant de débloquer quoi que ce soit. Avec **Corriger automatiquement les nouveaux jeux détectés** activé, l'analyse ajoute les manquants quand aucun jeu ne tourne ; sinon Game Health propose **Remplir la liste des succès**, qui garde le crack.

### Halo: Campaign Evolved et The Crew Motorfest n'enregistrent rien hors ligne {#halo-campaign-evolved-and-the-crew-motorfest-record-nothing-offline}

Leurs succès sont attribués par les serveurs de l'éditeur, donc aucun crack ni émulateur ne peut les enregistrer.

### Un jeu Nemirtingas Epic n'enregistre rien {#a-nemirtingas-epic-game-records-nothing}

Le panneau Game Health du jeu a une ligne **Émulateur Epic**.

1. Le `SavePath` de l'émulateur doit valoir `"appdata"`.
2. Certains jeux ont aussi besoin des arguments de lancement Epic : la ligne propose alors **Ajouter les arguments de lancement Epic**.
3. Si le jeu plante au lancement, désactivez l'overlay de l'émulateur (`"Plugins": { "Overlay": { "Enabled": false } }`).

### Un jeu Ubisoft reçoit la réparation Steam {#a-ubisoft-game-gets-the-steam-repair}

Relancez une analyse des dossiers et regardez l'icône de la source. Si c'est toujours faux, signalez-le avec `parser.log` et le nom du dossier du jeu.

Plus d'étapes : [Configuration Goldberg et GBE Fork](emulator-setup.md#common-problems) et [Configuration Goldberg Uplay R2](uplay-r2.md#achievements-remain-at-0).

### Le correctif Ubisoft refuse un jeu RELOADED {#the-ubisoft-fix-refuses-a-reloaded-game}

Son loader Uplay ne fait que transmettre chaque appel à l'émulateur Ubisoft du crack : le remplacer empêcherait le jeu de démarrer, donc le correctif n'y touche pas. Activez plutôt le proxy de succès et installez-le depuis Game Health : voir [le proxy de succès](uplay-r2.md#the-achievement-proxy).

## Il manque des noms, des descriptions ou des images {#names-descriptions-or-artwork-are-missing}

- Actualisez en étant connecté pour qu'AW Next réessaie.
- Vérifiez que le jeu a le bon AppID Steam : un mauvais ramène les données d'un autre jeu.
- Utilisez les options de jaquette du jeu pour réessayer ou choisir votre propre image.

Une carte titrée avec un nombre est un AppID Steam dont le nom n'a pas encore été trouvé ; une analyse suivante corrige cela. Les descriptions cachées restent cachées quand aucune source ne les a.

Si une mise à jour du jeu a ajouté des succès ou si des descriptions sont dans une autre langue, faites un clic droit sur le jeu > **Actualiser les données du jeu**. Pour toute la bibliothèque, utilisez **Paramètres > Avancé > Revérifier les listes de succès** : sinon les listes ne se revérifient que tous les 3 jours.

## Les notifications n'apparaissent pas {#notifications-do-not-appear}

1. Lisez la ligne Notifications du panneau **Game Health** du jeu : elle dit comment la dernière notification a été envoyée, et pourquoi.
2. Essayez les boutons de test dans **Paramètres > Notification**.
3. Vérifiez le mode d'affichage et le preset. En **Automatique**, une popup absente en jeu est souvent remplacée exprès par une notification Windows : voir [Notifications](notifications.md#how-automatic-decides).
4. Vérifiez que Windows autorise les notifications d'AW Next.
5. Si cela n'arrive qu'en jouant, activez **Notifications prioritaires** dans **Paramètres > Notification** et acceptez la demande de Windows.
6. Essayez le jeu en fenêtré sans bordure plutôt qu'en plein écran exclusif.

Si la bibliothèque se met à jour mais qu'aucune notification n'apparaît, le problème vient de la notification. Si la bibliothèque ne bouge pas non plus, vérifiez d'abord la source du jeu.

## La source navigateur OBS reste vide {#the-obs-browser-source-stays-empty}

1. Cliquez sur **Aperçu** dans **Paramètres > Captures > Source navigateur OBS**, ou ouvrez `http://127.0.0.1:8082/obs/?test=1`. Si une carte d'exemple s'affiche toutes les dix secondes, AW Next marche et le problème vient des réglages de la source dans OBS.
2. Rien du tout : un autre programme, ou un deuxième AW Next, utilise le port 8082.
3. Une page vide entre deux succès est normale.
4. Vérifiez que **Diffusion locale (port 8082)** est activé dans **Paramètres > Notification > Intégrations**.

Voir [Afficher les succès en stream (OBS)](notifications.md#show-unlocks-on-stream-obs).

## Un jeu ne se lance pas avec le bouton Jouer {#a-game-will-not-start-from-the-play-button}

Certains jeux demandent les droits administrateur, et Windows refuse de les lancer normalement (`EACCES` dans les journaux). AW Next affiche alors la demande Windows (UAC) pour le jeu seul ; confirmez et le jeu démarre. Si cela échoue aussi, AW Next propose de réessayer en administrateur. Fermer la demande annule simplement le lancement.

## Le temps de jeu n'est pas suivi {#playtime-is-not-tracked}

AW Next suit l'exécutable du jeu. Si un lanceur ou un programme au nom différent démarre à la place, faites un clic droit sur le jeu, ouvrez ses réglages, choisissez l'exécutable qui reste ouvert pendant que vous jouez, et relancez le jeu.

Pour corriger un total faux, utilisez **Succès et temps de jeu > Modifier le temps de jeu…** (voir [Modifier le temps de jeu d'un jeu](advanced.md#editing-a-games-playtime)).

## Les trophées PlayStation ne s'importent pas {#playstation-trophies-do-not-import}

- *La session PlayStation a expiré* : reconnectez le compte dans **Paramètres > Comptes**.
- *PlayStation demande de ralentir* ou *Mis en pause par PlayStation* : Sony limite les requêtes. Cliquez sur **Actualiser maintenant** quelques minutes plus tard ; l'import reprend là où il s'était arrêté.
- *Pas encore de liste de trophées sur ce compte* : le compte n'a aucun trophée à importer.

## Une mise à jour bloque ou est refusée {#an-update-is-stuck-or-refused}

Si un téléchargement échoue sans cesse sur le même fichier, utilisez **Paramètres > Avancé > Vider les caches**, puis vérifiez à nouveau les mises à jour. Seuls les fichiers qui peuvent être retéléchargés sont supprimés.

### Mise à jour refusée {#update-refused}

Chaque mise à jour est vérifiée avec le certificat de signature du projet avant de s'installer. Un refus veut presque toujours dire que le fichier a été abîmé ou modifié : videz les caches comme ci-dessus, ou téléchargez à nouveau depuis la [page officielle des versions](https://github.com/Shirowwww/Achievement-Watcher-Next/releases).

## Alerte d'antivirus ou de SmartScreen {#antivirus-or-smartscreen-warning}

Les versions sont signées avec le certificat du projet (`CN=Shirow`), pas avec un certificat d'une autorité publique, donc Windows SmartScreen peut avertir. Vous n'avez jamais besoin d'installer le certificat, et AW Next n'installe une mise à jour que si elle porte exactement cette signature. Ne téléchargez que depuis la [page officielle des versions](https://github.com/Shirowwww/Achievement-Watcher-Next/releases). Ne désactivez jamais la protection du système ; signalez un fichier mis en quarantaine depuis une version officielle comme faux positif à l'éditeur de votre antivirus.

### Vérifier une version vous-même {#checking-a-release-yourself}

Chaque installateur publié peut être retrouvé sur VirusTotal par son SHA-256 :

```powershell
Get-FileHash "Achievement.Watcher.Setup.3.13.3.exe" -Algorithm SHA256
```

Ouvrez `https://www.virustotal.com/gui/file/<the hash it prints>`. Pour la version actuelle, c'est
[l'installateur 3.13.3](https://www.virustotal.com/gui/file/337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195)
(`337dd0fc3a6ebb95ff89bd58fe1fc5b8a63104636f02da6b678d215389277195`).

Quelques détections sur une version qui contient des fichiers d'émulateur sont le faux positif décrit ci-dessous. Ce qui compte, c'est que l'empreinte corresponde au fichier publié.

### Les fichiers de l'émulateur sont signalés {#the-emulator-files-are-flagged}

C'est un faux positif. Pour enregistrer des succès sans que la boutique tourne, un jeu a besoin d'un fichier de remplacement : l'émulateur Steam (GBE Fork) ou un loader Ubisoft. Les antivirus surveillent justement cela.

Ces fichiers ne sont écrits que quand :

| Vous | Ce qui est écrit |
|---|---|
| Lancez une réparation, depuis le menu d'un jeu ou les Paramètres | l'émulateur ou le loader, dans le dossier de ce jeu |
| Ouvrez **Paramètres > Ubisoft / Uplay R1/R2** | les loaders fournis, dans le cache d'AW Next |
| Activez **Corriger automatiquement les nouveaux jeux détectés** | la même chose, pendant une analyse, pour chaque jeu qui en a besoin |
| Installez le proxy de succès sur un jeu Ubisoft | les DLL du proxy, téléchargées une fois dans le cache d'AW Next, puis dans le dossier de ce jeu |

Démarrer AW Next n'en écrit aucun. La réparation automatique est désactivée par défaut et vous prévient avant de commencer, avec une option pour ajouter une exclusion Windows Defender.

Si un fichier est mis en quarantaine, AW Next le signale avec un bouton pour autoriser le dossier dans Windows Defender et un autre pour remettre les fichiers. **Paramètres > Ubisoft / Uplay R1/R2 > Restaurer les DLL intégrées** remet aussi les loaders à tout moment.

Autorisez le fichier nommé par votre antivirus, ou excluez `%APPDATA%\Achievement Watcher Next\cache`. Si la copie dans un dossier de jeu est sans cesse supprimée, excluez aussi ce dossier. Windows Defender peut appeler le téléchargement de GBE Fork `Trojan:Win32/Suschil!rfn` : c'est le même faux positif.

Les deux sont des projets open source : l'émulateur Steam vient des [versions officielles de GSE Fork](https://github.com/Detanup01/gbe_fork), et les loaders Ubisoft sont dans `app/resources/uplayR1/` et `app/resources/uplayR2/` du dépôt. AW Next les compare à des empreintes connues avant qu'une réparation les utilise. Le proxy de succès est compilé depuis `tools/uplay-proxy/` (Ubisoft_Ach_Hub de Mofi), joint aux versions d'AW Next et vérifié de la même façon.

### Un antivirus réagit pendant qu'AW Next tourne {#an-antivirus-reacts-while-aw-next-runs}

Certains antivirus (Kaspersky, Bitdefender) jugent ce que fait un programme. Si le vôtre réagit, notez le nom exact de la détection et signalez le fichier comme faux positif. Pour Kaspersky, utilisez [opentip.kaspersky.com](https://opentip.kaspersky.com) : recherchez le fichier, puis **Submit to reanalyze**.

## La fenêtre ne s'ouvre pas {#the-window-does-not-open}

- Cliquez sur l'icône de la zone de notification, au cas où l'application a démarré cachée.
- Terminez un processus AW Next bloqué dans le Gestionnaire des tâches, puis relancez-le.
- Si `ELECTRON_RUN_AS_NODE` est défini dans vos variables d'environnement (certains outils de développement le font), retirez-le : il fait démarrer AW Next sans fenêtre.
- Si la fenêtre s'affiche assez longtemps, essayez **Paramètres > Général > Désactiver l'accélération matérielle**.
- Regardez `renderer.log` et `Achievement Watcher.log` pour la première erreur.

## Repartir d'un profil neuf {#start-with-a-fresh-profile}

Seulement après avoir sauvegardé ce que vous voulez garder :

1. Quittez AW Next depuis la zone de notification.
2. Renommez `%APPDATA%\Achievement Watcher Next` en `Achievement Watcher Next.backup`.
3. Lancez l'application et réessayez.

Si le problème a disparu, recopiez seulement ce dont vous avez besoin. Renommer garde un retour possible ; supprimer non.

## Signaler le problème {#report-the-problem}

Cherchez d'abord dans les [issues existantes](https://github.com/Shirowwww/Achievement-Watcher-Next/issues). Si aucune ne correspond, ouvrez-en une avec la version de l'application, votre version de Windows, la source concernée, les étapes et les journaux exportés.

---

**Voir aussi :** [FAQ](faq.md) pour des réponses courtes · [Outils avancés](advanced.md) pour la maintenance, le vidage des caches et les réinitialisations · [Game Health](game-health.md) pour les problèmes d'un seul jeu.

Pour les détails techniques : la [référence Goldberg/GBE](../goldberg-gbe.md) et l'[Architecture](../architecture.md).

<div align="center">

[← Documentation](README.md) · [Premiers pas](getting-started.md) · [Accueil du projet](https://github.com/Shirowwww/Achievement-Watcher-Next)

</div>
