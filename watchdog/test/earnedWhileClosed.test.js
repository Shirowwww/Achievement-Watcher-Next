'use strict';

// Achievements earned while AW Next was closed are taken in at its next start: the first unlock
// after that is announced alone, not in front of all of them.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { test } = require('node:test');
const { makeTempDir } = require('../../test/helpers/tempDir');

const temp = makeTempDir('aw-closed-');
Object.assign(process.env, {
  AW_USER_DATA: path.join(temp, 'userData'),
  APPDATA: path.join(temp, 'Roaming'),
  LOCALAPPDATA: path.join(temp, 'Local'),
  PROGRAMDATA: path.join(temp, 'ProgramData'),
  XDG_DATA_HOME: path.join(temp, 'Roaming'),
});
const { buildGpd } = require('../../test/helpers/x360Profile.js');
const { createBaselineCache } = require('../util/baselineCache.js');

const saves = path.join(temp, 'saves');
const userDirs = path.join(temp, 'userData', 'cfg', 'userdir.db');
fs.mkdirSync(path.dirname(userDirs), { recursive: true });
fs.mkdirSync(saves);
fs.writeFileSync(userDirs, JSON.stringify([{ path: saves, enabled: true, notify: true }]));

const TOTAL = 6;
const DAY_MS = 24 * 3600 * 1000;
const earnedAt = (id) => new Date(Date.now() - (TOTAL - id) * DAY_MS);
const ids = Array.from({ length: TOTAL }, (_, index) => index + 1);

function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
}

function writeXenia(earned) {
  const profile = path.join(saves, 'content', 'E0300000AAAAAAAA', 'FFFE07D1', '00010000', 'E0300000AAAAAAAA');
  const achievements = ids.map((id) => ({ id, name: `N${id}`, earnedAt: id <= earned ? earnedAt(id) : null }));
  write(path.join(profile, '4D5307E6.gpd'), buildGpd({ title: 'Game', achievements }));
}

function writeShadps4(earned) {
  const trophies = ids.map((id) => {
    const state = id <= earned ? `unlockstate="true" timestamp="${Math.floor(earnedAt(id) / 1000)}"` : 'unlockstate="false"';
    return `<trophy id="00${id}" ttype="B" ${state}><name>N${id}</name><detail>d</detail></trophy>`;
  });
  write(path.join(saves, 'user', 'game_data', 'CUSA00001', 'TrophyFiles', 'trophy00', 'Xml', 'TROP.XML'), `<trophyconf><title-name>Game</title-name>${trophies.join('')}</trophyconf>`);
}

function sqlite(file, statements) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(statements);
  db.close();
}

function writeGog(earned) {
  const galaxy = path.join(temp, 'ProgramData', 'GOG.com', 'Galaxy', 'storage', 'galaxy-2.0.db');
  if (!fs.existsSync(galaxy)) {
    sqlite(
      galaxy,
      `CREATE TABLE ProductAuthorizations(productId INTEGER, clientId INTEGER); CREATE TABLE LimitedDetails(productId INTEGER, title TEXT);
       INSERT INTO ProductAuthorizations VALUES(7, 77); INSERT INTO LimitedDetails VALUES(7, 'Game');`
    );
  }
  const rows = ids.map((id) => `('${id}', 'N${id}', ${id <= earned ? `'${earnedAt(id).toISOString()}'` : 'NULL'})`);
  sqlite(
    path.join(temp, 'Local', 'GOG.com', 'Galaxy', 'Applications', '77', 'Gameplay', 'me', 'gameplay.db'),
    `CREATE TABLE IF NOT EXISTS achievement(id INTEGER PRIMARY KEY, key TEXT, name TEXT, description TEXT, unlock_time TEXT, image_url_unlocked TEXT, image_url_locked TEXT);
     DELETE FROM achievement; INSERT INTO achievement(key, name, unlock_time) VALUES ${rows.join(', ')};`
  );
}

function writeEa(earned) {
  const set = '196716_1234567_50844';
  const achievements = ids.map((id) => {
    const state = id <= earned ? `Count="1" GrantDate="${earnedAt(id).toISOString()}"` : 'Count="0"';
    return `<Achievement Id="${id}" Name="N${id}" ${state} ImageId="achieve:${set}-${id}"/>`;
  });
  write(
    path.join(temp, 'Local', 'Electronic Arts', 'EA Desktop', 'Logs', 'EADesktopVerbose.log'),
    `Launched game details: titleName[Game] offerId[Origin.OFR.50.0001234] masterTitleId[1234567]
<AchievementSet Name="${set}" GameName="Game">${achievements.join('')}</AchievementSet>\n`
  );
}

function context() {
  const sent = [];
  const options = {
    achievement: { lang: 'english' },
    notification: { notify: true, rumble: false },
    notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
    notification_toast: { customToastAudio: '0', groupToast: false },
  };
  return { sent, options, notify: async (payload) => sent.push(payload.achievementDisplayName) };
}

// The watcher as a newly started Watchdog loads it.
function freshWatcher(name) {
  const file = require.resolve(`../console/${name}.js`);
  delete require.cache[file];
  return require(file);
}

async function waitFor(condition, ms = 8000) {
  const end = performance.now() + ms;
  while (!condition() && performance.now() < end) await new Promise((resolve) => setTimeout(resolve, 20));
}

for (const [name, writeSave] of Object.entries({ xeniaWatch: writeXenia, shadps4Watch: writeShadps4, gogWatch: writeGog, eaWatch: writeEa })) {
  test(`${name}: only the unlock made since the start is announced`, async (t) => {
    writeSave(1);
    const before = freshWatcher(name);
    await before.start(context());
    before.stop();

    writeSave(TOTAL - 1);
    const watcher = freshWatcher(name);
    const ctx = context();
    t.after(() => watcher.stop());
    await watcher.start(ctx);
    await new Promise((resolve) => setTimeout(resolve, 300));
    writeSave(TOTAL);

    await waitFor(() => ctx.sent.length > 0);
    assert.deepEqual(ctx.sent, [`N${TOTAL}`]);
  });
}

test('a settings reload is no first look, and a save read halfway removes nothing', () => {
  const baseline = createBaselineCache({ prefix: 'unit', dir: path.join(temp, 'unit') });
  assert.deepEqual([baseline.firstLook('g'), baseline.firstLook('g'), baseline.firstLook('g', 'copy')], [true, false, true]);

  baseline.save('g', ['a', 'b']);
  baseline.takeIn('g', ['b', 'c']);
  assert.deepEqual(baseline.load('g').unlocked, ['a', 'b', 'c']);
});
