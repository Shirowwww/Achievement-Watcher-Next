'use strict';

/*
  The achievement tags of the open game page and its "Solo platinum" button. The tags come from Steam
  Hunters by the game's Steam release, whatever store or console this copy comes from. The button
  leaves the multiplayer and online ones out of this game's platinum and counts (parser/soloPlatinum.js); a
  right-click on a row corrects one, or starts the choice on a game nobody tagged.
  A classic page script: it shares app.js's scope.
*/

const achievementTags = require(path.join(appPath, 'util/achievementTags.js'));

// What each opened game gave this session: { steamappid, tags }. A known game is painted at once, so
// a live unlock does not make the rows jump.
const tagsOfGames = new Map();
const STEAM_TAG_ICONS = { missable: 'exclamation-triangle', story: 'flag', choice: 'code-branch', difficulty: 'tachometer-alt', multiplayer: 'users', online: 'globe', collectible: 'gem' };

const openGameId = () => String($('#achievement .wrapper > .header').attr('data-appid'));
const achievementsOf = (game) => (Array.isArray(game?.achievement?.list) ? game.achievement.list.filter(Boolean) : []);

const achievementTagsShown = (achieved) => achievementTags.tagsShown(app.config?.achievement?.achievementTags, achieved);

function paintAchievementTags(tags) {
  const labels = {
    missable: t('ra-type-missable', 'Missable', 'Manquable'),
    story: t('ach-tag-story', 'Story', 'Histoire'),
    choice: t('ach-tag-choice', 'Depends on a choice', "Dépend d'un choix"),
    difficulty: t('ach-tag-difficulty', 'Difficulty', 'Difficulté'),
    multiplayer: t('ach-tag-multiplayer', 'Multiplayer', 'Multijoueur'),
    online: t('ach-tag-online', 'Online', 'En ligne'),
    collectible: t('ach-tag-collectible', 'Collectible', 'À collecter'),
  };
  $('#achievement .achievement[data-name]:not(.removed)').each(function () {
    const row = tags.get(this.getAttribute('data-name'));
    if (!row || !achievementTagsShown(this.getAttribute('data-achieved') === '1') || $(this).find('.ach-ra-tags').length) return;
    const html = row.map((tag) => achievementRowTag(`ach-ra-${tag}`, labels[tag], STEAM_TAG_ICONS[tag])).join('');
    $(this).find('.content .description').first().after(`<div class="ach-ra-tags" title="Steam Hunters">${html}</div>`);
  });
}

// Steam's list in the language of this copy's texts, to pair a list Steam Hunters only has in English.
async function steamListIn(lang, steamappid) {
  if (lang === 'english') return null;
  const game = await require(path.join(appPath, 'parser/steam.js'))
    .getGameData({ appID: steamappid, lang, disableAutoRefresh: true })
    .catch(() => null);
  return achievementsOf(game);
}

async function findAchievementTags(game, rarityContext) {
  const sameNames = Boolean(rarityContext && rarityContext.kind === 'steam');
  const known = [sameNames ? rarityContext.appid : '', game.steamappid].map(String).find((id) => /^\d+$/.test(id));
  const steamappid = known || String((await require(path.join(appPath, 'parser/steam.js')).findAppidByName(game.detailsTitle || game.name).catch(() => '')) || '');
  if (!steamappid) return null;
  const tagged = await ipcRenderer.invoke('get-achievement-tags', steamappid).catch(() => null);
  if (!tagged) return null;
  const own = achievementsOf(game).map(machineTranslation.sourceTextsOf);
  const localizedList = sameNames ? null : await steamListIn(uiLang(), steamappid);
  return { steamappid, tagged, tags: achievementTags.tagsForList(own, tagged, { sameNames, localizedList }) };
}

// The game's own platinum asks for every achievement, online ones included: a solo platinum cannot wait for it.
function ownPlatinumsOf(game) {
  const list = achievementsOf(game);
  const english = new Map((cachedEnglishList(String(game.steamappid || game.appid)) || []).filter(Boolean).map((entry) => [String(entry.name), entry]));
  return list
    .filter((entry) => ownTrophyType(game, entry) === 'P' || entry.type === 'P' || platinumLike.isFinalCollectAll(machineTranslation.sourceTextsOf(entry), list, { completesGame: true, english: english.get(String(entry.name)) || null }))
    .map((entry) => String(entry.name));
}

function onlineNamesOf(found) {
  return found ? [...found.tags].filter(([, tags]) => achievementTags.needsOthers(tags)).map(([name]) => name) : [];
}

// The Watchdog may read the same game under Steam's names: both go in the file.
function soloKnowledge(game) {
  const found = tagsOfGames.get(String(game.appid));
  const steamNames = found ? found.tagged.filter((entry) => achievementTags.needsOthers(entry.tags)).map((entry) => entry.name) : [];
  const online = onlineNamesOf(found);
  return {
    steamappid: found ? found.steamappid : String(game.steamappid || ''),
    online: online.length ? [...new Set([...online, ...steamNames])] : [],
    own: ownPlatinumsOf(game),
  };
}

function paintSoloPlatinum(game) {
  const appid = String(game.appid);
  const online = onlineNamesOf(tagsOfGames.get(appid)).length;
  const available = soloPlatinum.hasRecord(appid) || (online > 0 && online < achievementsOf(game).length);
  const on = available && soloPlatinum.isOn(appid);
  const button = $('#btn-platinum-solo');
  button.prop('hidden', !available).toggleClass('active', on).attr('aria-pressed', on ? 'true' : 'false');
  button.attr(
    'title',
    t(
      'platinum-solo-hint',
      "The platinum, the total and the percentage leave out this game's multiplayer and online achievements. Right-click an achievement to correct it.",
      "Le platine, le total et le pourcentage laissent de côté les succès multijoueur et en ligne de ce jeu. Clic droit sur un succès pour corriger."
    )
  );
  button.find('span').text(t('platinum-solo', 'Solo platinum', 'Platine solo'));
}

function soloPlatinumChanged(game) {
  repaintGameView(game.appid);
  paintTileProgress(game);
  paintPerfectTile(game);
  // The progress filter reads the new count too; this also refreshes the profile stats.
  window.awCollections.refresh();
}

window.showAchievementTags = async (game, rarityContext) => {
  const appid = String(game.appid);
  const known = tagsOfGames.get(appid);
  paintSoloPlatinum(game);
  if (known) {
    paintAchievementTags(known.tags);
    return;
  }
  // RetroAchievements writes its own tags, and its old games share titles with newer Steam ones.
  if (isRetroAchievementsGame(game) || achievementsOf(game).length === 0) return;
  const found = await findAchievementTags(game, rarityContext);
  if (!found) return;
  tagsOfGames.set(appid, found);
  const changed = soloPlatinum.isOn(appid) && soloPlatinum.refresh(appid, soloKnowledge(game));
  // Back in the library, the header still carries the game: repainting would open its page again.
  if (openGameId() !== appid || !$('#achievement').is(':visible')) return;
  if (changed) {
    soloPlatinumChanged(game);
    return;
  }
  paintAchievementTags(found.tags);
  paintSoloPlatinum(game);
};

const openGame = () => gameList.find((game) => game && String(game.appid) === openGameId());

// Settings > Achievement tags changed: the open page follows in place, its scroll and filters kept.
window.repaintAchievementTags = () => {
  const game = openGame();
  if (!game) return;
  $('#achievement .achievement .ach-ra-tags').remove();
  if (!isRetroAchievementsGame(game)) {
    const known = tagsOfGames.get(String(game.appid));
    if (known) paintAchievementTags(known.tags);
    return;
  }
  const byName = new Map(achievementsOf(game).map((achievement) => [String(achievement.name), achievement]));
  $('#achievement .achievement[data-name]:not(.removed)').each(function () {
    const achievement = byName.get(this.getAttribute('data-name'));
    if (achievement) $(this).find('.content .description').first().after(retroAchievementsRowTags(achievement));
  });
};

function changeSoloPlatinum(change) {
  const game = openGame();
  if (!game) return;
  try {
    change(game);
  } catch (err) {
    debug.error(`[solo-platinum] could not save the choice for ${game.appid}: ${err.message || err}`);
    return;
  }
  soloPlatinumChanged(game);
}

$(document).on('click keydown', '#btn-platinum-solo', function (event) {
  if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
  event.preventDefault();
  changeSoloPlatinum((game) => (soloPlatinum.isOn(game.appid) ? soloPlatinum.turnOff(game.appid) : soloPlatinum.turnOn(game.appid, soloKnowledge(game))));
});

// The right-click entry of a row, or null: offered once the choice is on, or where nobody tagged the game.
window.soloPlatinumMenuItem = (name) => {
  const game = openGame();
  if (!game || ownPlatinumsOf(game).includes(name)) return null;
  const on = soloPlatinum.isOn(game.appid);
  if (!on && onlineNamesOf(tagsOfGames.get(String(game.appid))).length > 0) return null;
  const leftOut = on && Boolean(soloPlatinum.asideFor(game.appid)?.has(name));
  return {
    label: leftOut
      ? t('platinum-solo-count', 'Count for the solo platinum', 'Compter pour le platine solo')
      : t('platinum-solo-leave', 'Leave out of the solo platinum', 'Exclure du platine solo'),
    click: () => changeSoloPlatinum(() => soloPlatinum.mark(game.appid, name, !leftOut, soloKnowledge(game))),
  };
};
