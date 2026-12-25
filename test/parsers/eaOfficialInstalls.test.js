'use strict';

/*
  Games installed normally through the EA app are listed like any other EA game, and they stay
  listed once EA Desktop's verbose log has rotated them out: each game is kept under
  steam_cache/ea/<masterTitleId>/, and a fresh <AchievementSet> in the log replaces what was kept.
*/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ea = require(path.join(__dirname, '..', '..', 'app', 'parser', 'ea.js'));

const SET = '196716_1234567_50844';
const OFFICIAL_DIR = 'C:\\\\Program Files\\\\EA Games\\\\Synthetic Game\\\\';
let stamp = 0;

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ea-installs-'));
  t.after(() => {
    ea.setUserDataPath(null);
    fs.rmSync(root, { recursive: true, force: true });
  });
  const logs = path.join(root, 'Electronic Arts', 'EA Desktop', 'Logs');
  const userData = path.join(root, 'userData');
  fs.mkdirSync(logs, { recursive: true });
  ea.setUserDataPath(userData);
  // The parse is cached on mtime and size: each rewrite moves the mtime so it is read again.
  const writeLog = (lines) => {
    const file = path.join(logs, ea.EA_VERBOSE_LOG_NAME);
    fs.writeFileSync(file, lines.join('\n'));
    stamp += 10;
    const when = new Date(Date.UTC(2026, 10, 1) + stamp * 1000);
    fs.utimesSync(file, when, when);
  };
  return { logs, userData, writeLog };
}

const installLine = (dir = OFFICIAL_DIR) => `{"installPath":"${dir}","masterTitleId":"1234567","offerId":"Origin.OFR.50.0001234"}`;
const launchLine = 'Launched game details: titleName[Synthetic Game] offerId[Origin.OFR.50.0001234] masterTitleId[1234567]';
const achievement = (id, name, earned, date = '2026-09-01T10:00:00Z') =>
  `<Achievement Id="${id}" Name="${name}" Count="${earned ? 1 : 0}" GrantDate="${earned ? date : '0000-00-00T00:00:00'}" ImageId="achieve:${SET}-${id}"/>`;
const setLine = (...achievements) => `<AchievementSet Name="${SET}" GameName="Synthetic Game">${achievements.join('')}</AchievementSet>`;
const liveUnlock = (id, name) => `<Response id="9" sender="EbisuSDK"><Achievement Id="${id}" Name="${name}" Count="1" GrantDate="2026-09-02T10:00:00Z" ImageId="achieve:${SET}-${id}"/></Response>`;
const unrelated = (n) => `VERB nothing about the game here ${'x'.repeat(n)}`;

async function unlockedIds(logs) {
  const [game] = await ea.scan({ logsRoot: logs });
  if (!game) return null;
  return Object.keys(await ea.getAchievements(game)).sort();
}

test('a game installed in an EA managed folder is listed by the scan', async (t) => {
  const { logs, writeLog } = setup(t);
  writeLog([installLine(), launchLine, setLine(achievement(1, 'First', true))]);

  const games = await ea.scan({ logsRoot: logs });

  assert.equal(games.length, 1);
  assert.equal(games[0].appid, '1234567');
  assert.equal(games[0].name, 'Synthetic Game');
  assert.deepEqual(await unlockedIds(logs), ['1']);
});

test('a game the rotated log no longer mentions keeps its list and its unlocks from the cache', async (t) => {
  const { logs, writeLog } = setup(t);
  writeLog([installLine(), launchLine, setLine(achievement(1, 'First', true), achievement(2, 'Second', false)), liveUnlock(2, 'Second')]);
  assert.deepEqual(await unlockedIds(logs), ['1', '2']);

  writeLog([unrelated(40)]);

  const [game] = await ea.scan({ logsRoot: logs });
  assert.equal(game && game.appid, '1234567');
  assert.equal(game.name, 'Synthetic Game');
  const schema = await ea.getGameData(game);
  assert.deepEqual(schema.achievement.list.map((a) => a.displayName), ['First', 'Second']);
  assert.deepEqual(await unlockedIds(logs), ['1', '2']);
});

test('a fresh achievement set replaces the cached state, and unlocks seen after it are kept', async (t) => {
  const { logs, writeLog } = setup(t);
  writeLog([installLine(), launchLine, setLine(achievement(1, 'First', true), achievement(2, 'Second', true), achievement(3, 'Third', false))]);
  assert.deepEqual(await unlockedIds(logs), ['1', '2']);

  // The server no longer lists 2 (a reset on EA's side), and 3 unlocks live after the set.
  writeLog([launchLine, setLine(achievement(1, 'First', true), achievement(2, 'Second', false), achievement(3, 'Third', false)), liveUnlock(3, 'Third')]);

  assert.deepEqual(await unlockedIds(logs), ['1', '3']);
});

test('an unlock seen live for a cached game whose set rotated out is added to it', async (t) => {
  const { logs, writeLog } = setup(t);
  writeLog([installLine(), launchLine, setLine(achievement(1, 'First', true), achievement(2, 'Second', false))]);
  assert.deepEqual(await unlockedIds(logs), ['1']);

  writeLog([unrelated(10), liveUnlock(2, 'Second')]);

  assert.deepEqual(await unlockedIds(logs), ['1', '2']);
});

test('an empty set logged later does not hide the game\'s real set', async (t) => {
  const { logs, writeLog } = setup(t);
  const emptySet = '<AchievementSet Name="196716_1234567_99999" GameName="Synthetic Game"></AchievementSet>';
  writeLog([installLine(), launchLine, setLine(achievement(1, 'First', true)), emptySet]);

  assert.deepEqual(await unlockedIds(logs), ['1']);
});

test('the live watcher keeps seeing a cached game after the log rotated', async (t) => {
  const { logs, writeLog } = setup(t);
  writeLog([installLine(), launchLine, setLine(achievement(1, 'First', true))]);
  assert.equal(ea.readEaAchievementStates(logs).length, 1);

  writeLog([unrelated(25)]);

  const states = ea.readEaAchievementStates(logs);
  assert.equal(states.length, 1);
  assert.equal(states[0].entry.appid, '1234567');
  assert.deepEqual(Object.keys(states[0].snapshot), ['1']);
});

test('without a user data folder nothing is cached and the log alone is read', async (t) => {
  const { logs, userData, writeLog } = setup(t);
  ea.setUserDataPath(null);
  writeLog([installLine(), launchLine, setLine(achievement(1, 'First', true))]);

  assert.deepEqual(await unlockedIds(logs), ['1']);
  assert.equal(fs.existsSync(path.join(userData, 'steam_cache', 'ea')), false);
});

test('the scan names the Steam release that owns the install folder', async (t) => {
  const { logs, writeLog } = setup(t);
  const steamDir = 'D:\\\\SteamLibrary\\\\steamapps\\\\common\\\\Synthetic Game\\\\';
  writeLog([installLine(steamDir), launchLine, setLine(achievement(1, 'First', true))]);
  const installs = new Map([['4242420', { name: 'Synthetic Game', gameDir: 'D:\\SteamLibrary\\steamapps\\common\\Synthetic Game' }]]);

  const [game] = await ea.scan({ logsRoot: logs, scanLocalInstalls: async () => installs });

  assert.equal(game.steamappid, '4242420');
});

test('EA unlocks are moved onto another schema by title', async (t) => {
  const { logs, writeLog } = setup(t);
  writeLog([installLine(), launchLine, setLine(achievement(1, 'First', true), achievement(2, 'Second', false))]);
  const [game] = await ea.scan({ logsRoot: logs });

  const steamList = [
    { name: 'ACH_FIRST', displayName: 'First' },
    { name: 'ACH_SECOND', displayName: 'Second' },
  ];
  const unlocks = await ea.unlocksForSchema(game, steamList);

  assert.deepEqual(Object.keys(unlocks), ['ACH_FIRST']);
  assert.equal(unlocks.ACH_FIRST.earned, true);
});

test('an achievement whose text holds a ">" is read like the others', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ea-gt-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const logs = path.join(root, 'Electronic Arts', 'EA Desktop', 'Logs');
  fs.mkdirSync(logs, { recursive: true });
  const set = '196716_7654321_50844';
  fs.writeFileSync(
    path.join(logs, ea.EA_VERBOSE_LOG_NAME),
    `<AchievementSet Name="${set}" GameName="Game"><Achievement Id="1" Name="First" ImageId="achieve:${set}-1"/><Achievement Id="2" Name="Score > 100" ImageId="achieve:${set}-2"/><Achievement Id="3" Name="Third" ImageId="achieve:${set}-3"/></AchievementSet>\n` +
      `<Response Id="1"><Achievement Id="2" Name="Score > 100" Count="1" GrantDate="2026-09-01T10:00:00Z" ImageId="achieve:${set}-2"/></Response>\n`
  );
  const parsed = ea.readEaDesktopVerboseLog(logs);
  assert.deepEqual(parsed.achievementSets.get(set).achievements.map((a) => a.id), ['1', '2', '3']);
  assert.deepEqual(parsed.completionEventsBySet.get(set).map((event) => event.achievementId), ['2']);
});
