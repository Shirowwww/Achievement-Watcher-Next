'use strict';

// #242: Forza Horizon ReImagined detected (runtime\ present) before its first unlock writes
// achievements\. The game must list all its achievements locked, and keep its own name.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const x360 = require('../../app/parser/x360Recomp.js');
const achievements = require('../../app/parser/achievements.js');

const TITLE = '4D5309C9';
const COUNT = 70;

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-x360pending-'));
  const library = path.join(root, 'Games');
  fs.mkdirSync(library, { recursive: true });
  x360.setDataRoot(path.join(root, 'data'));
  x360.setPortFolders({
    documentsFor: () => path.join(root, 'Docs'),
    appDataFor: () => path.join(root, 'Roaming'),
    localAppDataFor: () => path.join(root, 'Local'),
    regValue: () => null,
    env: {},
    platform: 'win32',
    linux: { home: path.join(root, 'home'), env: {} },
  });
  t.after(() => {
    x360.setDataRoot('');
    x360.setPortFolders(null);
    fs.rmSync(root, { recursive: true, force: true });
  });
  const home = path.join(library, 'ForzaReImagined');
  write(path.join(home, 'runtime', 'forza.exe'), 'MZ');
  return x360.scan(library).find((r) => r.appid === `x360-${TITLE}`);
}

const dboxList = () =>
  Array.from({ length: COUNT }, (_, i) => ({
    title_id: TITLE,
    achievement_id: i + 1,
    gamerscore: 10,
    is_secret: false,
    is_revoked: false,
    localizations: [{ locale: { identifier: 'en_US' }, name: `Ach ${i + 1}`, description: 'd', locked_description: 'l' }],
  }));

// The schema answers; every other request (names, pictures, art) is aborted like the user's network did.
function abortingEnrichment() {
  return async (url) => {
    if (url.includes('/achievements/v1/')) return { ok: true, status: 200, json: async () => dboxList() };
    throw Object.assign(new Error('The operation was aborted'), { name: 'AbortError' });
  };
}

test('a ReImagined install with no achievements folder lists every achievement locked', async (t) => {
  const record = setup(t);
  assert.equal(record.data.pending, true);
  const game = await x360.getGameData(record.data, 'english', { fetchImpl: abortingEnrichment() });
  assert.equal(game.achievement.list.length, COUNT);
  assert.equal(game.achievement.total, COUNT);
});

test('an aborted enrichment does not drop the game', async (t) => {
  const record = setup(t);
  await assert.doesNotReject(x360.getGameData(record.data, 'english', { fetchImpl: abortingEnrichment() }));
});

test('the provisional card of a port is named after the port, not its last folder', (t) => {
  const record = setup(t);
  assert.equal(path.basename(record.data.gameDir), 'runtime');
  assert.equal(achievements._internal.resolveLocalGameName(record), 'Forza Horizon');
});

test('a PS4 port key is never a name', () => {
  const record = { appid: 'ps4recomp-CUSA00000_00', data: { port: 'tsv', gameDir: path.join('C:', 'Games', 'Bloodborne') } };
  assert.notEqual(achievements._internal.resolveLocalGameName(record), 'tsv');
});
