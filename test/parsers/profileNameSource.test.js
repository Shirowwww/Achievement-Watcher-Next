'use strict';

/*
  A save folder is labelled by the emulator its path names. The Windows account name is part of that
  path: for a user called Rune or Bruneau, every Goldberg save was filed under the RUNE crack, an
  EMPRESS save was read one folder too high, and a Ubisoft product id was taken for a Steam appid.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const manualUnlock = require('../../app/parser/manualUnlock.js');
const steam = require('../../app/parser/steam.js');
const userDir = require('../../app/parser/userDir.js');

const APPID = '686060';

function profile(name) {
  const home = path.join(fs.realpathSync(makeTempDir('aw-profile-')), 'Users', name);
  return { roaming: path.join(home, 'AppData', 'Roaming'), publicDir: path.join(path.dirname(home), 'Public') };
}

function saveIn(root, file = 'achievements.json', text = '{"A":{"earned":true,"earned_time":1700000000}}') {
  const dir = path.join(root, APPID);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, file), text);
  return root;
}

for (const name of ['Rune', 'Bruneau', 'codex']) {
  test(`a Goldberg save of the account "${name}" is a Goldberg save`, async () => {
    const root = saveIn(path.join(profile(name).roaming, 'GSE Saves'));

    const [game] = await steam.scanAppidRoots([root]);

    assert.equal(game.source, 'Goldberg');
  });
}

test('an EMPRESS save is read from its remote folder whatever the account is called', async () => {
  const root = saveIn(path.join(profile('Rune').roaming, 'EMPRESS'));

  const [game] = await steam.scanAppidRoots([root]);

  assert.equal(game.source, 'Goldberg (EMPRESS)');
  assert.equal(path.basename(path.dirname(game.data.path)), 'remote');
});

test('a real RUNE or CODEX folder keeps its label', async () => {
  const { publicDir } = profile('Bruneau');
  const roots = ['RUNE', 'CODEX'].map((crack) => saveIn(path.join(publicDir, 'Documents', 'Steam', crack), 'achievements.ini', '[A]\nAchieved=1\n'));

  const found = await steam.scanAppidRoots(roots);

  assert.deepEqual(found.map((game) => game.source).sort(), ['Codex', 'Rune']);
});

test('an installed game whose save is under that account is not filed under RUNE either', () => {
  const { roaming } = profile('Rune');
  saveIn(path.join(roaming, 'GSE Saves'));
  const previous = process.env.APPDATA;
  process.env.APPDATA = roaming;
  try {
    const save = userDir.findSceneSaveDir(makeTempDir('aw-game-'), APPID);

    assert.equal(save.source, 'Steam-emulator');
  } finally {
    if (previous === undefined) delete process.env.APPDATA;
    else process.env.APPDATA = previous;
  }
});

/*
  Manual unlocks are filed under the source shown at the time, so correcting the label must not lose
  the ones an affected account already made.
*/
function withAccount(name, map, fn) {
  const home = path.join(makeTempDir('aw-account-'), name);
  const file = path.join(home, 'cfg', 'manual-unlocks.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(map));
  const real = os.homedir;
  os.homedir = () => home;
  manualUnlock.setUserDataPath(home);
  try {
    return fn(() => JSON.parse(fs.readFileSync(file, 'utf8')));
  } finally {
    os.homedir = real;
    manualUnlock.setUserDataPath(null);
  }
}

const MARK = { earned_time: 1600000000, manual: true };
const shownGame = (source) => ({ appid: APPID, source, achievement: { list: ['A', 'B'].map((name) => ({ name, Achieved: false, UnlockTime: 0 })) } });
function manualNames(source) {
  const game = shownGame(source);
  manualUnlock.loadAndApplyToGame(game, APPID, source);
  return game.achievement.list.filter((entry) => entry.manual).map((entry) => entry.name);
}

test('an unlock marked under the wrong label is still shown, changed and cleared', () => {
  withAccount('Rune', { [`${APPID}::Rune`]: { A: MARK }, '20::Rune': { A: MARK } }, (stored) => {
    const before = stored();
    assert.deepEqual(manualNames('Goldberg'), ['A']);
    assert.deepEqual(stored(), before, 'showing it writes nothing');

    manualUnlock.saveUpdate(APPID, 'Goldberg', 'B', 'mark-unlocked');
    assert.deepEqual(manualNames('Goldberg'), ['A', 'B']);
    assert.deepEqual(stored()['20::Rune'], { A: MARK }, 'the other games are untouched');

    manualUnlock.saveUpdate(APPID, 'Goldberg', 'A', 'clear-manual');
    assert.deepEqual(manualNames('Goldberg'), ['B']);
  });
});

test('a reset takes those unlocks with it, and can give them back', () => {
  withAccount('Bruneau', { [`${APPID}::Rune`]: { A: MARK } }, () => {
    const { map, removed } = manualUnlock.clearGame(manualUnlock.readMap(manualUnlock.sidecarFile()), APPID, 'Goldberg');

    assert.deepEqual(removed, { A: MARK });
    assert.deepEqual(manualUnlock.getEntriesForGame(map, APPID, 'Goldberg'), {});
  });
});

test('a real RUNE copy of the game keeps its own marks when the Goldberg one changes', () => {
  withAccount('Brune', { [`${APPID}::Rune`]: { A: MARK } }, (stored) => {
    manualUnlock.saveUpdate(APPID, 'Goldberg', 'B', 'mark-unlocked');
    manualUnlock.saveUpdate(APPID, 'Goldberg', 'A', 'mark-unlocked', 1700000000);
    assert.deepEqual(stored()[`${APPID}::Rune`], { A: MARK });

    manualUnlock.saveUpdate(APPID, 'Goldberg', 'A', 'clear-manual');
    manualUnlock.saveUpdate(APPID, 'Goldberg', 'B', 'clear-manual');
    assert.deepEqual(manualNames('Goldberg'), [], 'cleared marks do not come back');
    assert.deepEqual(manualNames('Rune'), ['A']);
  });
});

test('two real sources of a game stay apart', () => {
  const map = { [`${APPID}::Rune`]: { A: MARK } };
  withAccount('Alice', map, () => assert.deepEqual(manualNames('Goldberg'), [], 'an account that names no emulator'));
  for (const source of ['Steam (Rune)', 'Codex', 'OnlineFix']) {
    withAccount('Rune', map, () => assert.deepEqual(manualNames(source), [], `${source}, whose label never changed`));
  }
});

test('a CPY save an installed game reads keeps the label it had', () => {
  const { publicDir } = profile('Alice');
  saveIn(path.join(publicDir, 'Documents', 'Steam', 'CPY'), 'achievements.ini', '[A]\nAchieved=1\n');
  const previous = process.env.PUBLIC;
  process.env.PUBLIC = publicDir;
  try {
    assert.equal(userDir.findSceneSaveDir(makeTempDir('aw-game-'), APPID).source, 'Steam-emulator');
  } finally {
    process.env.PUBLIC = previous;
  }
});
