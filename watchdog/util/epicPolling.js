'use strict';

/*
  Live unlocks of an official Epic game: Epic writes nothing on this PC, so its account is asked
  while the game runs, on the same loop as Xbox (xboxPolling.js). The app holds the sign-in and makes
  the request (epicAccountRequest.js); this module decides what is new and announces it.
*/

const path = require('path');
const { sharedAppModulePath } = require('./sharedAppModule.js');
const { pathKey } = require(sharedAppModulePath('util/winHosts.js'));
const { remapUnlocksOntoSchema, missingAchievements } = require(sharedAppModulePath('util/crossSchemaUnlocks.js'));
const { completionOf } = require('./completionPopup.js');
const { runXboxPoll, matchesActiveXboxPoll, startPollLoop, stopPollLoop, finishPollLoop } = require('./xboxPolling.js');

const EPIC_SOURCE = 'epic-official';
// Epic dates every unlock. One much older than the session is not news even when an earlier reply
// left it out; the day of slack covers a PC whose clock is off.
const OLD_UNLOCK_SLACK_S = 24 * 60 * 60;

// Nothing to follow for this game: the poll ends instead of being tried again.
const endPolling = (reason) => Object.assign(new Error(reason), { endPolling: true });

function isInside(folder, file) {
  const parent = pathKey(folder);
  const child = pathKey(file);
  return child === parent || ['\\', '/'].some((separator) => child.startsWith(parent.endsWith(separator) ? parent : parent + separator));
}

/*
  The Epic namespace of a running game, or ''. The folder Epic installed it in says it whatever tile
  the library shows it under; a game read from the account's own list carries it as its appid.
*/
function epicNamespaceOf(game, listInstalls) {
  if (!game) return '';
  const exePath = String(game.exePath || '');
  if (path.isAbsolute(exePath)) {
    const install = listInstalls().find((entry) => entry && entry.data && entry.data.gameDir && isInside(entry.data.gameDir, exePath));
    if (install) return String(install.data.namespace || '');
  }
  return String(game.source || '') === EPIC_SOURCE ? String(game.appid || '') : '';
}

/*
  What a reply adds to the unlocks already known, and which of them to announce. The first reply is
  the state the session starts from: only what it dates after the start is new.
*/
function readReply(known, unlocks, { startedAt, first }) {
  const snapshot = { ...known };
  const newUnlocked = [];
  for (const [name, entry] of Object.entries(unlocks)) {
    if (!entry.earned || (known[name] && known[name].earned)) continue;
    snapshot[name] = entry;
    const datedAfter = entry.earned_time >= (first ? startedAt : startedAt - OLD_UNLOCK_SLACK_S);
    if (datedAfter || (!first && !entry.earned_time)) newUnlocked.push(name);
  }
  return { snapshot, newUnlocked };
}

function unlockPayload({ game, schemaList, shownList, snapshot, name, shownName, artwork, rarityOf, now }) {
  const ach = schemaList.find((entry) => entry && String(entry.name) === name);
  // The rows the library added to another copy's list are named epic_<id> there.
  const added = new Set(missingAchievements(schemaList, shownList, 'epic').map((entry) => entry.name));
  return {
    source: game.source,
    completion: completionOf(
      schemaList,
      Object.keys(snapshot).filter((id) => snapshot[id] && snapshot[id].earned)
    ),
    appid: String(game.appid),
    gameDisplayName: game.name || String(game.appid),
    achievementName: shownName || (added.has(`epic_${name}`) ? `epic_${name}` : name),
    achievementDisplayName: (ach && ach.displayName) || name,
    achievementDescription: (ach && ach.description) || '',
    ...rarityOf(ach ? ach.rarity : null),
    icon: (ach && ach.icon) || '',
    gameIcon: artwork.gameIcon || '',
    image: artwork.image || '',
    time: now(),
  };
}

/*
  `epic` is parser/epicOfficial.js, `account` asks the app (status() and fetchJson()), `shownListOf`
  gives the list of the tile another copy of the game holds, `announcedLocally` and `recordUnlock`
  are the baseline a save watched for the same game shares (accountUnlockDedupe.js).
*/
function createEpicPolling({ ready = Promise.resolve(), epic, account, lang, isEnabled, shownListOf, announcedLocally, recordUnlock, artworkOf, rarityOf, notify, log, now = () => Math.floor(Date.now() / 1000) }) {
  let current = null;

  async function openSession(state) {
    if (state.auth) return state.auth;
    // A game already running is found before the settings are loaded.
    await ready;
    if (!isEnabled()) throw endPolling('the Epic Games source is off');
    const status = await account.status();
    if (!status || !status.connected) throw endPolling('no Epic account connected');
    const schema = await epic.getSchemaByNamespace(state.namespace, lang());
    if (!schema || !schema.productId) {
      if ((schema && !schema.unanswered) || epic.noAchievementsSince(state.namespace, lang())) throw endPolling('Epic lists no achievements for it');
      throw new Error('its achievement list could not be read');
    }
    state.schemaList = schema.list;
    state.snapshot = epic.readAccountUnlocks(state.namespace, status.accountId);
    return { accountId: status.accountId, productId: schema.productId };
  }

  async function announce(state, name) {
    const { game, schemaList } = state;
    if (!state.shownList) state.shownList = await shownListOf(game);
    const shownList = state.shownList;
    const shownName = shownList.length ? Object.keys(remapUnlocksOntoSchema({ [name]: { Achieved: true } }, schemaList, shownList))[0] || '' : '';
    const payload = unlockPayload({ game, schemaList, shownList, snapshot: state.snapshot, name, shownName, artwork: artworkOf(game) || {}, rarityOf, now });
    if (await announcedLocally(game.appid, payload.achievementName)) {
      log.log(`[epic] ${game.name}: ${payload.achievementName} already announced from the save`);
      return;
    }
    await notify(payload);
    await recordUnlock(game.appid, payload.achievementName, payload.time);
  }

  function poll(state) {
    return runXboxPoll({
      state,
      getCurrentState: () => current,
      ensureSession: () => openSession(state),
      pollOnce: async ({ auth }) => {
        const unlocks = await epic.fetchAccountUnlocks({ ...auth, fetchJson: account.fetchJson });
        const reply = readReply(state.snapshot, unlocks, { startedAt: state.startedAt, first: !state.answered });
        state.answered = true;
        return reply;
      },
      writeState: (_, snapshot) => epic.writeAccountUnlocks(state.namespace, state.auth.accountId, snapshot),
      beforeNotifications: (names) => log.log(`[epic] ${names.length} new unlock(s) for ${state.game.name}`),
      notifyUnlock: (name) => announce(state, name),
      onError: (err) => {
        const reason = err && err.message ? err.message : err;
        if (err && err.endPolling) {
          log.log(`[epic] ${state.game.name} is not followed live: ${reason}`);
          stopPollLoop(state);
          current = null;
          return;
        }
        log.warn(`[epic] poll failed${state.failures > 1 ? ` (${state.failures} in a row)` : ''}: ${reason}`);
      },
    });
  }

  // `exitedGame` is the game that closed; without one (another game takes the slot), polling just ends.
  function stop(exitedGame, { lastPoll = false } = {}) {
    const state = current;
    if (!state || !matchesActiveXboxPoll(state, exitedGame)) return;
    if (lastPoll && exitedGame) {
      finishPollLoop(state, () => poll(state), () => {
        if (current === state) current = null;
      });
      return;
    }
    stopPollLoop(state);
    current = null;
  }

  function start(game) {
    let namespace = '';
    try {
      namespace = epicNamespaceOf(game, epic.scan);
    } catch (err) {
      log.warn(`[epic] could not tell whether ${game && game.name} is an Epic game: ${err.message || err}`);
    }
    if (!namespace) return false;
    stop();
    log.log(`[epic] live polling started for ${game.name} (${namespace})`);
    const state = { appid: namespace, namespace, game, auth: null, snapshot: {}, schemaList: [], shownList: null, startedAt: now(), answered: false, timer: null, polling: false, failures: 0 };
    current = state;
    startPollLoop(state, () => poll(state));
    return true;
  }

  return { start, stop };
}

module.exports = { createEpicPolling, epicNamespaceOf, readReply };
