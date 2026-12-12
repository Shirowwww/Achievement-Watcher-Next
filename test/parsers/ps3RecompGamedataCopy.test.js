'use strict';

/*
  inFAMOUS 2 port (#280): <port>/game/gamedata holds the runtime's trophies/<NPWR>.json and a copy of
  the set in dev_hdd0/home/<user>/trophy/<NPWR>_00 with a TROPUSR.DAT. The JSON is the source of
  truth (the runtime rewrites the copy from it), so the set is listed and read from the JSON.
  Every file is built here.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const fixture = require('../helpers/ps3Recomp.js');

const parser = require('../../app/parser/ps3Recomp.js');
const relock = require('../../app/parser/achievementRelock.js');
const achievementReset = require('../../app/parser/achievementReset.js');
const manualUnlock = require('../../app/parser/manualUnlock.js');

parser.setDataRoot(makeTempDir('aw-ps3recomp-copy-data-'));
const SET = fixture.NPCOMMID;

// The port folder the user adds: recomplauncher.json (as the port ships it) over game/gamedata.
function makePort(library, { unlocks = [[1, 1797090920]], launcher = true } = {}) {
  const root = path.join(library, 'inFAMOUS 2 port');
  const gamedata = path.join(root, 'game', 'gamedata');
  const copy = fixture.makeGamedataCopy(gamedata, { unlocks });
  if (launcher) {
    const manifest = { format: 1, name: 'Port', inputs: [{ id: 'game', check: { ids: [fixture.TITLE_ID] } }], start: { program: ['Setup.exe'] } };
    fixture.write(path.join(root, 'recomplauncher.json'), JSON.stringify(manifest));
  }
  return { root, gamedata, ...copy };
}

test('the folder holding game/ is read: the set lists its trophies and the JSON gives the unlock', async () => {
  const library = makeTempDir('aw-ps3copy-');
  const { root, trophies, dir } = makePort(library);

  const [found] = parser.scan(root);
  assert.equal(found.appid, `ps3recomp-${SET}`);
  assert.equal(found.data.trophyDir, dir);
  assert.equal(found.data.progressFile, path.join(trophies, 'NPWR00104.json'));
  assert.equal(found.data.path, trophies, 'the folder a relock or the watcher uses holds the JSON');
  assert.equal(parser.isPortFolder(root), true);

  const data = await parser.getGameData(found.data, 'english');
  assert.equal(data.achievement.total, 3);
  assert.ok(data.achievement.list.every((entry) => entry.displayName && /^file:\/\/\/.+\.png$/i.test(entry.icon)));
  assert.deepEqual(parser.getAchievements(found.data).map((u) => [u.id, u.earned_time]), [['1', 1797090920]]);
});

test('game/ itself, or a library above the port, finds the same game; a copy without JSON stays RPCS3 only', () => {
  const library = makeTempDir('aw-ps3copy-levels-');
  const { root } = makePort(library);
  assert.deepEqual(parser.scan(path.join(root, 'game')).map((g) => g.appid), [`ps3recomp-${SET}`]);
  assert.deepEqual(parser.discover(library).map((g) => g.appid), [`ps3recomp-${SET}`]);

  const rpcs3 = makeTempDir('aw-ps3copy-rpcs3-');
  const bare = makePort(rpcs3, { unlocks: null, launcher: false });
  assert.deepEqual(parser.scan(bare.root), [], 'a TROPUSR.DAT set with no JSON and no port evidence is left to RPCS3');
});

test('a launcher port is listed before its first unlock, and a new unlock shows on the next read', () => {
  const library = makeTempDir('aw-ps3copy-fresh-');
  const { root, trophies } = makePort(library, { unlocks: null });
  const [found] = parser.scan(root);
  assert.equal(found.appid, `ps3recomp-${SET}`);
  assert.deepEqual(parser.getAchievements(found.data), []);
  fixture.writeUnlocks(path.join(trophies, 'NPWR00104.json'), [{ id: 2, timestamp: 1797091000 }]);
  assert.deepEqual(parser.getAchievements(found.data).map((u) => u.id), ['2']);
});

test("the library's reset and relock edit the JSON, never the copy", (t) => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ps3copy-relock-'));
  t.after(() => fs.rmSync(profile, { recursive: true, force: true }));
  achievementReset.setUserDataPath(profile);
  manualUnlock.setUserDataPath(profile);
  const { root, trophies, dir } = makePort(profile, { unlocks: [[1, 1797090920], [2, 1797091000]] });
  const [found] = parser.scan(root);
  const game = { appid: found.appid, name: 'Test Odyssey', source: 'PS3 Recomp', dataPath: found.data.path, dataPaths: [{ source: 'PS3 Recomp', path: found.data.path }] };

  const plan = relock.plan(game, '1', { gameRunning: false });
  assert.equal(plan.refusal || null, null, JSON.stringify(plan.refusal));
  assert.deepEqual(relock.run(plan, { gameRunning: false }).errors, []);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(trophies, 'NPWR00104.json'), 'utf8')), { trophies: [{ id: 2, timestamp: 1797091000 }] });
  assert.equal(fs.readFileSync(path.join(dir, 'TROPUSR.DAT')).length, 16, 'the RPCS3-style copy is the runtime\'s to rewrite');
});
