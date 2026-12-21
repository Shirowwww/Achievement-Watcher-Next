'use strict';

/*
  The renderer side of the Ubisoft achievement proxy (app/parser/uplayProxy.js): offering it, setting
  it up and removing it, from the context menu, Game Health and the Ubisoft fix's own refusal. A
  classic page script sharing app.js's global scope, like uplayRepair.js.
*/

const uplayProxyCore = require(path.join(appPath, 'parser/uplayProxy.js'));
const uplayProxyToolCaches = require(path.join(appPath, 'util/toolCaches.js'));

function uplayProxyEnabled() {
  return app.config?.emulator?.uplayProxy === true;
}

// Game Health's signal: offered only while Settings turns the proxy on and the folder's loaders can take it.
// oxlint-disable-next-line no-unused-vars -- called from ui/gameHealthPanel.js through the renderer's shared global scope.
function uplayProxyOfferSignal(gameDir) {
  if (!uplayProxyEnabled() || !gameDir) return null;
  try {
    return { offer: uplayProxyCore.planProxy({ gameDir }).safe };
  } catch {
    return null; // folder gone between the diagnosis and this read
  }
}

function uplayProxyInstalled(gameDir) {
  return !!gameDir && fs.existsSync(gameDir) && uplayProxyCore.installedProxies(gameDir).length > 0;
}

// oxlint-disable-next-line no-unused-vars -- called from app.js and ui/uplayRepair.js through the renderer's shared global scope.
function uplayProxyCanOffer(gameDir) {
  return !!(uplayProxyEnabled() && gameDir && fs.existsSync(gameDir) && uplayProxyCore.planProxy({ gameDir }).safe);
}

// The Steam release and the objective keying, resolved exactly as the Ubisoft fix resolves them.
async function resolveUplayProxyLink({ game, gameDir, appid }) {
  const record = game && typeof game === 'object' ? game : {};
  const identity = uplayR2.resolveGameIdentity({ ...record, appid, gameDir }, appid);
  const mapping = identity.mapping || (await selectUplayR2SteamMapping({ game, gameDir, appid }));
  if (!mapping) return null;
  const schema = await steamParser.getGameData({ appID: mapping.steam_appid, lang: app.config?.achievement?.lang || 'english', showHidden: true });
  const achievementList = (schema && schema.achievement && schema.achievement.list) || [];
  await ubisoftOfficial.ensureAchievementsArchive(mapping.uplay_id).catch(() => '');
  const keying = uplayR2.resolveObjectiveKeying({ achievementList, uplayId: mapping.uplay_id });
  return { mapping, keying, total: achievementList.length };
}

function uplayProxyPlanLines(plan) {
  return plan.targets.map((target) => `${path.basename(target.loader)} (${target.flavour.toUpperCase()}, ${target.arch}) → ${path.basename(target.original)}`);
}

// oxlint-disable-next-line no-unused-vars -- called from app.js, ui/gameHealthPanel.js and ui/uplayRepair.js through the renderer's shared global scope.
async function applyUplayProxy({ game, gameDir, appid, box = null } = {}) {
  if (!gameDir || !fs.existsSync(gameDir)) throw new Error(`Game folder not found: ${gameDir || '(missing)'}`);
  const plan = uplayProxyCore.planProxy({ gameDir });
  if (!plan.safe) throw new Error(`No safe place for the achievement proxy: ${plan.issues.map((issue) => issue.code).join(', ')}`);
  setGameBoxBusy(box, t('resolving-the-steam-equivalent', 'Resolving the Steam equivalent…', 'Résolution du jeu Steam…'));
  const link = await resolveUplayProxyLink({ game, gameDir, appid });
  if (!link) {
    remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
      type: 'warning',
      title: t('no-steam-equivalent-found', 'No Steam equivalent found', 'Jeu Steam introuvable'),
      message: t('uplay-no-steam-match', 'This Ubisoft game has no known match in uplay-steam.json.', "Ce jeu Ubisoft n'a pas de correspondance connue dans uplay-steam.json."),
      noLink: true,
    });
    return null;
  }
  const ini = uplayProxyCore.buildIni({ mapping: link.mapping, keying: link.keying });
  const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'question',
    title: t('uplay-proxy-confirm-title', 'Set up the achievement proxy?', 'Installer le proxy de succès ?'),
    message: t(
      'uplay-proxy-confirm-message',
      'The game’s own Uplay loader keeps running. The proxy takes its name and copies every achievement it accepts to where AW Next reads it.',
      'Le loader Uplay du jeu continue de tourner. Le proxy prend son nom et copie chaque succès qu’il accepte là où AW Next le lit.'
    ),
    detail: [
      ...uplayProxyPlanLines(plan),
      t('diagnosis-steam-appid', 'Steam AppID: {appid} ({name})', 'Steam AppID : {appid} ({name})', { appid: link.mapping.steam_appid, name: link.mapping.steam_name }),
      '',
      t(
        'uplay-proxy-confirm-detail',
        '{mapped} of {total} achievements are linked by name; the others are kept by number and linked when AW Next learns them. If the game no longer starts, remove the proxy from the same place: the original loader is put back exactly as it was.',
        '{mapped} succès sur {total} sont liés par leur nom ; les autres sont gardés par numéro et liés dès qu’AW Next les connaît. Si le jeu ne démarre plus, retire le proxy depuis le même endroit : le loader d’origine est remis exactement tel quel.',
        { mapped: ini.mapped, total: link.total }
      ),
    ].join('\n'),
    buttons: [t('cancel', 'Cancel', 'Annuler'), t('gh-action-install-uplay-proxy', 'Set up the achievement proxy', 'Installer le proxy de succès')],
    defaultId: 1,
    cancelId: 0,
    noLink: true,
  });
  if (confirmed !== 1) return null;

  setGameBoxBusy(box, t('gh-progress-runtime', 'Downloading and installing the emulator…', 'Téléchargement et installation de l’émulateur…'));
  const dlls = await uplayProxyCore.ensureProxyDlls({
    cacheDir: uplayProxyToolCaches.toolCacheDir(getUserDataPath(), 'uplayProxy'),
    names: plan.targets.map((target) => target.proxyFile),
    log: debug,
  });
  const result = uplayProxyCore.install({ plan, dlls, iniText: ini.text, log: debug });
  // The Watchdog maps bare objective ids through this table, and it marks the appid as a Ubisoft release.
  if (link.keying) uplayR2.saveObjectiveMap({ steamAppid: ini.steamAppid, prefix: link.keying.prefix || '', objectiveIds: link.keying.objectiveIds });
  if (link.mapping.pendingOverride) {
    uplayR2.saveSteamMappingOverride({ gameDir, uplayId: link.mapping.uplay_id, steamAppid: link.mapping.steam_appid, steamName: link.mapping.steam_name });
  }
  remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'info',
    title: t('uplay-proxy-installed', 'Achievement proxy set up', 'Proxy de succès installé'),
    message: t('uplay-proxy-installed-message', '{mapped} achievement(s) linked to Steam AppID {appid}', '{mapped} succès lié(s) à l’AppID Steam {appid}', { mapped: ini.mapped, appid: ini.steamAppid }),
    detail: uplayProxyPlanLines(plan).join('\n'),
    noLink: true,
  });
  return result;
}

// oxlint-disable-next-line no-unused-vars -- called from app.js and ui/gameHealthPanel.js through the renderer's shared global scope.
async function removeUplayProxy({ gameDir } = {}) {
  if (!uplayProxyInstalled(gameDir)) return false;
  const confirmed = remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'question',
    title: t('gh-action-remove-uplay-proxy', 'Remove the achievement proxy', 'Retirer le proxy de succès'),
    message: t(
      'uplay-proxy-remove-message',
      'The original Uplay loader is put back exactly as it was. Achievements already recorded are kept.',
      'Le loader Uplay d’origine est remis exactement tel quel. Les succès déjà enregistrés sont conservés.'
    ),
    buttons: [t('cancel', 'Cancel', 'Annuler'), t('gh-action-remove-uplay-proxy', 'Remove the achievement proxy', 'Retirer le proxy de succès')],
    defaultId: 1,
    cancelId: 0,
    noLink: true,
  });
  if (confirmed !== 1) return false;
  return !!uplayProxyCore.remove({ gameDir, log: debug });
}

// oxlint-disable-next-line no-unused-vars -- called from app.js, ui/gameHealthPanel.js and ui/uplayRepair.js through the renderer's shared global scope.
function reportUplayProxyFailure(err) {
  const code = err && err.code;
  const detail =
    code === 'PROXY_NOT_PUBLISHED'
      ? t('uplay-proxy-not-published', 'This version of AW Next has no achievement proxy to download yet.', 'Cette version d’AW Next n’a pas encore de proxy de succès à télécharger.')
      : code === 'PROXY_HASH_MISMATCH'
        ? t(
            'uplay-proxy-hash-mismatch',
            'The downloaded proxy did not match its expected fingerprint, so it was deleted. Nothing was changed in the game folder.',
            'Le proxy téléchargé ne correspondait pas à son empreinte attendue : il a été supprimé. Rien n’a été modifié dans le dossier du jeu.'
          )
        : formatErr(err);
  remote.dialog.showMessageBoxSync(remote.getCurrentWindow(), {
    type: 'error',
    title: t('uplay-proxy-failed', 'The achievement proxy could not be set up', 'Le proxy de succès n’a pas pu être installé'),
    message: detail,
    noLink: true,
  });
}
