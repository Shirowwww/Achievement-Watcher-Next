'use strict';

/*
  God of War: Ascension recomp (#263): no disc on hand, the decrypted trophy set sits beside the
  runtime's unlock file, in <gamedata>/trophies/NPWR00802_00 next to NPWR00802.json. The two
  SFM files are the game's own set (game data, no personal data); the icons are synthetic.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const fixture = require('../helpers/ps3Recomp.js');

const parser = require('../../app/parser/ps3Recomp.js');

parser.setDataRoot(makeTempDir('aw-ps3recomp-gamedata-data-'));
const SET = 'NPWR00802_00';
const SOURCE_DIR = path.join(__dirname, '..', 'fixtures', 'ps3recomp-ascension');
const UNLOCKS = [[2, 1796543194], [3, 1796543810], [5, 1796546326], [7, 1796545852], [16, 1796545337], [20, 1796544674], [21, 1796545467]];

// The port as the user has it: <root>/ascension/gamedata/trophies/{NPWR00802.json, NPWR00802_00/}.
function makePort(library, { name = 'NPWR00802.json', unlocks = UNLOCKS } = {}) {
  const root = path.join(library, 'ascension-recomp', 'ascension');
  const trophies = path.join(root, 'gamedata', 'trophies');
  const dir = path.join(trophies, SET);
  for (const file of ['TROPCONF.SFM', 'TROP.SFM']) fixture.write(path.join(dir, file), fs.readFileSync(path.join(SOURCE_DIR, file)));
  for (let id = 0; id < 36; id++) fixture.write(path.join(dir, `TROP${String(id).padStart(3, '0')}.PNG`), fixture.png());
  if (unlocks) fixture.writeUnlocks(path.join(trophies, name), unlocks.map(([id, timestamp]) => ({ id, timestamp })));
  return { root, trophies, dir };
}

test('a set beside its unlock file is a game on its own: 36 trophies with names, 7 unlocked with their dates', async () => {
  const library = makeTempDir('aw-gow-ascension-');
  const { root, trophies, dir } = makePort(library);

  const [game] = parser.scan(library).map((found) => found.data);
  assert.equal(game.appid, `ps3recomp-${SET}`);
  assert.equal(game.installRoot, root);
  assert.equal(game.progressFile, path.join(trophies, 'NPWR00802.json'));
  assert.equal(game.trophyDir, dir);
  assert.equal(parser.isPortFolder(root), true);

  const data = await parser.getGameData(game, 'english');
  assert.equal(data.name, 'God of War: Ascension');
  assert.equal(data.achievement.total, 36);
  assert.ok(data.achievement.list.every((entry) => entry.displayName), 'every trophy has a name');
  const champion = data.achievement.list.find((entry) => entry.name === '2');
  assert.equal(champion.displayName, 'Prison Break');
  assert.match(champion.icon, /^file:\/\/\/.+\.png$/);

  const unlocked = parser.getAchievements(game);
  assert.equal(unlocked.length, 7);
  assert.deepEqual(unlocked.map((u) => [Number(u.id), u.earned_time]), UNLOCKS);
});

test('the list is read before the first unlock, and a new unlock shows on the next read', () => {
  const library = makeTempDir('aw-gow-ascension-fresh-');
  const { trophies } = makePort(library, { unlocks: null });
  const [game] = parser.scan(library).map((found) => found.data);
  assert.equal(game.appid, `ps3recomp-${SET}`, 'listed with no unlock file yet');
  assert.deepEqual(parser.getAchievements(game), []);
  fixture.writeUnlocks(path.join(trophies, 'NPWR00802.json'), [{ id: 3, timestamp: 1796543810 }]);
  assert.deepEqual(parser.getAchievements(game).map((u) => u.id), ['3']);
});

test('an unlock file named after the whole set is the one read', () => {
  const library = makeTempDir('aw-gow-ascension-whole-');
  makePort(library, { name: 'NPWR00802_00.json' });
  const [game] = parser.scan(library).map((found) => found.data);
  assert.equal(path.basename(game.progressFile), 'NPWR00802_00.json');
  assert.equal(parser.getAchievements(game).length, 7);
});

test('an unlock file spelled in lower case is read under the name it has on disk', () => {
  const library = makeTempDir('aw-gow-ascension-lower-');
  makePort(library, { name: 'npwr00802.json' });
  const [game] = parser.scan(library).map((found) => found.data);
  assert.equal(path.basename(game.progressFile), 'npwr00802.json');
  assert.equal(parser.getAchievements(game).length, 7);
});

test("an RPCS3 set (TROPUSR.DAT) or a folder without the console's TROP.SFM is not read here", () => {
  const rpcs3 = makeTempDir('aw-gow-rpcs3-');
  const { dir } = makePort(rpcs3);
  fixture.write(path.join(dir, 'TROPUSR.DAT'), Buffer.alloc(16));
  assert.deepEqual(parser.scan(rpcs3), []);

  const partial = makeTempDir('aw-gow-partial-');
  const second = makePort(partial);
  fs.rmSync(path.join(second.dir, 'TROP.SFM'));
  assert.deepEqual(parser.scan(partial), []);
});

test('the unlock file of such a set relocks through the shared relock path', () => {
  const library = makeTempDir('aw-gow-ascension-relock-');
  const { trophies } = makePort(library);
  const result = parser.relockUnlocks(fs.readFileSync(path.join(trophies, 'NPWR00802.json'), 'utf8'), 3);
  assert.equal(result.changed, true);
  assert.equal(JSON.parse(result.text).trophies.length, 6);
});
