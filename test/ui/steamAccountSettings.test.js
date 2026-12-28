'use strict';

/*
  What the optional Steam account is worth once it is connected: the ghost-game switch, the playtime
  Steam already knows about, and the two links that should open in the client when it is running.

  Every one of these is a wire between files - markup to renderer to main process - so what is
  checked here is that the wire exists. Each of them has been disconnected at least once without a
  single unit test noticing, because each half was perfectly correct on its own.
*/

const assert = require('node:assert/strict');
// The main process is init.js plus the other electron/*.js files that register handlers.
const { mainProcessSource } = require('../helpers/mainProcessSource.js');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const root = path.join(__dirname, '..', '..');
const appDir = path.join(root, 'app');

const settings = fs.readFileSync(path.join(appDir, 'ui', 'settings.js'), 'utf8');
const appSource = fs.readFileSync(path.join(appDir, 'app.js'), 'utf8');
const achievements = fs.readFileSync(path.join(appDir, 'parser', 'achievements.js'), 'utf8');

test('the switch only exists for a connected account, and hides nothing without one', () => {
  // The card is shown by the account state, never by the setting.
  assert.match(settings, /\$\('#steam-stale-card'\)\.toggle\(!!s\.connected\)/);

  const sort = fs.readFileSync(path.join(appDir, 'ui', 'sort.js'), 'utf8');
  const enabled = sort.slice(sort.indexOf('function hideStaleEnabled()'));
  assert.match(enabled.slice(0, enabled.indexOf('\n}')), /readChoice\('showStaleSteamGames'\) !== 'true'/, 'the default is on');

  /*
    Nothing is marked stale without a positive ownership list, so with no account the class the
    filter applies matches nothing. That is the invariant that makes "on by default" safe.
  */
  const { classify } = require(path.join(appDir, 'parser', 'steamAccount.js'));
  const nothingKnown = classify({ owned: [], family: [], installed: [], listed: ['440', '570'] });
  assert.deepEqual([...nothingKnown.values()], ['owned', 'owned'], 'an empty owned list must mark nothing stale');
});

test('the playtime Steam knows about reaches the local counter on every refresh', () => {
  // Seeded before the rows are built, or the value only appears on the next scan.
  const refresh = achievements.slice(achievements.indexOf('async function refreshSteamOwnership'));
  assert.match(refresh.slice(0, refresh.indexOf('\n}')), /await seedPlaytimeFromSteamLibrary\(library\.playtime\)/);
  const seedAt = achievements.indexOf('await refreshSteamOwnership(appidList)');
  const buildAt = achievements.indexOf('gameIndex.beginBatch()');
  assert.ok(seedAt > -1 && buildAt > -1 && seedAt < buildAt);
  // Only ever upwards: a machine that played more than Steam saw keeps its own figure.
  const playtime = fs.readFileSync(path.join(appDir, 'parser', 'playtime.js'), 'utf8');
  assert.match(playtime, /const total = Math\.max\(localSeconds, steamSeconds\)/);
});

test('a connected account without a steamid repairs itself instead of going quiet', () => {
  const init = mainProcessSource();
  const handler = init.slice(init.indexOf("ipcMain.handle('steam:account'"));
  assert.match(handler.slice(0, handler.indexOf('\n});')), /steamAuth\.recoverSteamId\(/, 'the library call is refused without one');

  const status = init.slice(init.indexOf("ipcMain.handle('steam:auth-status'"));
  assert.match(status.slice(0, status.indexOf('\n});')), /steamAuth\.refreshPersona\(/, 'a nameless card should not stay nameless');
});

/*
  Steam stopped giving web pages a Web API token on 2026-12-02: the sign-in waited for one forever.
  The account is now the cookie session, and the library is asked through the store's /um/ calls.
*/
test('the Steam sign-in and library need no token, only the session the store accepts', () => {
  const init = mainProcessSource();
  const login = init.slice(init.indexOf('async function captureSteamSignIn('));
  const loginBody = login.slice(0, login.indexOf('// Xbox PC connection'));
  assert.match(loginBody, /await steamSessionProbe\(steamAuth, steamSession, steamid\)/, 'the sign-in counts once the store takes the cookie');
  assert.doesNotMatch(loginBody, /webapi_token|fetchWebApiToken/);

  const library = init.slice(init.indexOf("ipcMain.handle('steam:library'"));
  const libraryBody = library.slice(0, library.indexOf('\n});'));
  assert.match(libraryBody, /steamAuth\.runSignedIn\(/, 'a refused session is renewed before giving up');
  assert.match(libraryBody, /steamAccount\.fetchLibraryFromSite\(/);
  assert.match(achievements, /ipcInvoke\('steam:library'\)/, 'the scan asks the main process, which holds the session');
});

test('the store and hub links ask whether Steam is running, and say so in the option it reads', () => {
  const opener = appSource.slice(appSource.indexOf('async function openSteamTarget'));
  const body = opener.slice(0, opener.indexOf('\n}'));
  assert.match(body, /invoke\('steam:is-running'\)/);
  assert.match(body, /build\(appid, \{ clientRunning: running \}\)/);
});
