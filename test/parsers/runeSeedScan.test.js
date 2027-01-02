'use strict';

/*
  The scan seeds RUNE's list on its own (#278). RUNE records only an achievement its achievements.ini
  names; Death Stranding 2's list held only the 11 achievements RUNE learnt through a stat, so every
  story achievement went unrecorded. The fixture is that file, as RUNE wrote it (CRLF, a stray `[]`).
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const Module = require('node:module');

const runeSeed = require('../../app/parser/runeSeed.js');
const crackLoaderDetect = require('../../app/util/crackLoaderDetect.js');
const repairJournal = require('../../app/util/repairJournal.js');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-rune-scan-'));
const userData = path.join(tmp, 'userData');
fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });

// What the Watchdog would answer to "is a game running?": true, false, or null (cannot tell).
let runningAnswer = false;
const originalLoad = Module._load;
Module._load = function patchedLoad(request) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null, on() {}, send() {} } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return { app: { getPath: () => userData } };
  return originalLoad.apply(this, arguments);
};
const achievements = require('../../app/parser/achievements.js');
Module._load = originalLoad;
achievements.initDebug({ isDev: false, userDataPath: userData });
// The scan host's route to the main process, as scanWorker.js sets it.
require('../../app/util/ipcInvoke.js').setRelay({
  invoke: async (channel) => (channel === 'game-activity:running' ? runningAnswer : null),
  send() {},
});
const { seedRuneLists } = achievements._internal;

const APPID = '3280350';
const SCHEMA = Array.from({ length: 55 }, (_, i) => `trophy_${String(i).padStart(3, '0')}`);
// The fixture is stored LF (the repository's policy); RUNE writes CRLF.
const REAL_FILE = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'rune', 'gh-278-achievements.ini'), 'utf8').replace(/\n/g, '\r\n');

let folderCount = 0;
function saveDir(emulator = 'RUNE', appid = APPID) {
  folderCount += 1;
  const dir = path.join(tmp, `pc${folderCount}`, 'Public', 'Documents', 'Steam', emulator, appid);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function withList(dir, text) {
  const file = path.join(dir, 'achievements.ini');
  fs.writeFileSync(file, text);
  const old = new Date('2026-12-01T10:00:00Z');
  fs.utimesSync(file, old, old);
  return file;
}

const gameFor = (dir, names = SCHEMA) => ({
  name: 'DEATH STRANDING 2: ON THE BEACH',
  dataPaths: [{ source: 'Rune', path: dir }],
  achievement: { total: names.length, list: names.map((name) => ({ name, displayName: `Display ${name}` })) },
});
const appidFor = () => ({ appid: APPID, source: 'Rune', data: { type: 'file' } });
const ON = { emulator: { autoApplyNewGames: true } };

const sectionsOf = (text) => [...text.matchAll(/^\[([^\]\r\n]+)\]\r?$/gm)].map((match) => match[1]).filter((name) => name !== 'SteamAchievements');
const blockOf = (text, name) => {
  const start = text.indexOf(`[${name}]\r\n`);
  const end = text.indexOf('\r\n\r\n', start);
  return text.slice(start, end);
};

test('#278: the scan adds every missing schema name and keeps what RUNE wrote byte for byte', async () => {
  runningAnswer = false;
  const dir = saveDir();
  const file = withList(dir, REAL_FILE);

  await seedRuneLists(appidFor(), gameFor(dir), ON);

  const text = fs.readFileSync(file, 'utf8');
  assert.deepEqual(new Set(sectionsOf(text)), new Set(SCHEMA), 'all 55 names listed, nothing else');
  assert.ok(text.startsWith('[]\r\nAchieved=1\r\nCurProgress=0\r\nMaxProgress=0\r\nUnlockTime=1773900765\r\n'), 'the odd [] block stays as RUNE wrote it');
  for (const name of ['trophy_018', 'trophy_022', 'trophy_024', 'trophy_028', 'trophy_029', 'trophy_036', 'trophy_051', 'trophy_052', 'trophy_053', 'trophy_054']) {
    assert.equal(blockOf(text, name), blockOf(REAL_FILE, name), `${name} untouched`);
  }
  assert.match(text, /\r\nCount=55\r\n$/);
  assert.equal(text.match(/\[SteamAchievements\]/g).length, 1);
  assert.equal(runeSeed.missingNames(dir, SCHEMA).length, 0);
  const pristine = saveDir();
  withList(pristine, REAL_FILE);
  assert.deepEqual(runeSeed.unlocksIn(dir), runeSeed.unlocksIn(pristine), 'no unlock lost or invented');

  const journal = repairJournal.latest({ userDataPath: userData, appid: APPID });
  assert.equal(journal && journal.entry.label, 'automatic-rune-list', 'journaled, so Game Health can undo it');
});

test('a list that already names every achievement is not rewritten (same bytes, same time)', async () => {
  runningAnswer = false;
  const dir = saveDir();
  const full = runeSeed.seedText(REAL_FILE, SCHEMA).text;
  const file = withList(dir, full);
  const before = fs.statSync(file).mtimeMs;

  await seedRuneLists(appidFor(), gameFor(dir), ON);

  assert.equal(fs.readFileSync(file, 'utf8'), full);
  assert.equal(fs.statSync(file).mtimeMs, before);
});

test('an empty list is seeded too', async () => {
  runningAnswer = false;
  const dir = saveDir();
  const file = withList(dir, '[SteamAchievements]\r\nCount=0\r\n');
  await seedRuneLists(appidFor(), gameFor(dir), ON);
  assert.equal(sectionsOf(fs.readFileSync(file, 'utf8')).length, 55);
});

/*
  An installed RUNE release that was never started: RUNE creates its folder on the first launch, with
  an empty list, so a game that reads the list back first lost that whole session.
*/
function neverStarted({ root = 'RUNE', iniAppid = APPID, files = {}, header = true } = {}) {
  folderCount += 1;
  const pc = path.join(tmp, `pc${folderCount}`);
  const gameDir = path.join(pc, 'Games', 'Fresh Game');
  fs.mkdirSync(gameDir, { recursive: true });
  const dir = path.join(pc, 'Documents', 'Steam', root, APPID);
  const note = header ? `### Game data is stored at ${path.dirname(dir)}${path.sep}${iniAppid}\r\n` : '';
  fs.writeFileSync(path.join(gameDir, 'steam_emu.ini'), `${note}[Settings]\r\nAppId=${iniAppid}\r\n`);
  for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(gameDir, name), text);
  return { dir, game: { ...gameFor(dir), gameDir } };
}

const scanInstalled = (game) => seedRuneLists(appidFor(), game, ON, game.gameDir ? crackLoaderDetect.detectWorkingCrackLoader(game.gameDir) : null);

test('a RUNE game never started yet gets its full list before the first launch', async () => {
  runningAnswer = false;
  const { dir, game } = neverStarted();

  await scanInstalled(game);

  const text = fs.readFileSync(path.join(dir, 'achievements.ini'), 'utf8');
  assert.deepEqual(sectionsOf(text), SCHEMA);
  assert.match(text, /\r\nCount=55\r\n$/);
  assert.deepEqual(runeSeed.unlocksIn(dir), [], 'every achievement is locked');
});

test('the list is prepared too when the card still reads an older save elsewhere', async () => {
  runningAnswer = false;
  const { dir, game } = neverStarted();
  game.dataPaths = [{ source: 'Goldberg', path: path.join(tmp, 'GSE Saves', APPID) }];
  await scanInstalled(game);
  assert.equal(runeSeed.listedCount(dir), 55);
});

test('no folder is created for a crack that is not RUNE, runs under another appid, or while a game runs', async () => {
  const cases = {
    'a CODEX release': [neverStarted({ root: 'CODEX' }), false],
    'an ini that names no folder': [neverStarted({ header: false }), false],
    'a crack running under another appid': [neverStarted({ iniAppid: '740040' }), false],
    'a game running': [neverStarted(), true],
  };
  for (const [what, [{ dir, game }, running]] of Object.entries(cases)) {
    runningAnswer = running;
    await scanInstalled(game);
    assert.equal(fs.existsSync(dir), false, what);
  }
  runningAnswer = false;
  const switched = neverStarted({ files: { 'tenoke.ini': '' } });
  await scanInstalled(switched.game);
  assert.equal(fs.existsSync(switched.dir), false, 'another crack serves the game, its steam_emu.ini is a leftover');
  const uninstalled = neverStarted();
  await scanInstalled({ ...uninstalled.game, gameDir: undefined });
  assert.equal(fs.existsSync(uninstalled.dir), false, 'a card with no install folder');
});

test('nothing is written while a game runs, when AW cannot tell, or with the automatic fix off', async () => {
  for (const [answer, option] of [
    [true, ON],
    [null, ON],
    [false, { emulator: { autoApplyNewGames: false } }],
  ]) {
    runningAnswer = answer;
    const dir = saveDir();
    const file = withList(dir, REAL_FILE);
    const before = fs.statSync(file).mtimeMs;
    await seedRuneLists(appidFor(), gameFor(dir), option);
    assert.equal(fs.readFileSync(file, 'utf8'), REAL_FILE, `answer ${answer}`);
    assert.equal(fs.statSync(file).mtimeMs, before);
  }
  runningAnswer = false;
});

test('a CODEX or GBE save, or a folder for another appid, is never touched', async () => {
  runningAnswer = false;
  for (const dir of [saveDir('CODEX'), path.join(saveDir('RUNE', '999'), '..', '..', '..', 'GSE Saves', APPID), saveDir('RUNE', '999')]) {
    fs.mkdirSync(dir, { recursive: true });
    const file = withList(dir, REAL_FILE);
    await seedRuneLists(appidFor(), gameFor(dir), ON);
    assert.equal(fs.readFileSync(file, 'utf8'), REAL_FILE, dir);
  }
});

test('a schema of titles only (no API names) seeds nothing', async () => {
  runningAnswer = false;
  const dir = saveDir();
  const file = withList(dir, '[SteamAchievements]\r\nCount=0\r\n');
  const game = gameFor(dir);
  game.achievement.list = game.achievement.list.map((entry, i) => ({ name: `Story chapter ${i}`, displayName: `Story chapter ${i}` }));
  await seedRuneLists(appidFor(), game, ON);
  assert.equal(fs.readFileSync(file, 'utf8'), '[SteamAchievements]\r\nCount=0\r\n');
});

test('seedMissing leaves a list whose names the schema does not share', async () => {
  const dir = saveDir();
  const file = withList(dir, REAL_FILE);
  const lines = [];
  const seeded = await runeSeed.seedMissing({ dirs: [dir], names: ['OTHER_GAME_A', 'OTHER_GAME_B'], gameRunning: async () => false, log: (line) => lines.push(line) });
  assert.deepEqual(seeded, []);
  assert.equal(fs.readFileSync(file, 'utf8'), REAL_FILE);
  assert.match(lines.join('\n'), /shares no name/);
});

test('seedMissing asks whether a game runs only when something is missing, and logs one line per seed', async () => {
  const complete = saveDir();
  withList(complete, runeSeed.seedText('', SCHEMA).text);
  const partial = saveDir();
  withList(partial, REAL_FILE);
  let asked = 0;
  const lines = [];
  await runeSeed.seedMissing({ dirs: [complete], names: SCHEMA, gameRunning: async () => ++asked && false });
  assert.equal(asked, 0);
  const seeded = await runeSeed.seedMissing({ dirs: [partial], names: SCHEMA, gameRunning: async () => ++asked && false, log: (line) => lines.push(line) });
  assert.equal(asked, 1);
  assert.equal(seeded.length, 1);
  assert.equal(seeded[0].added.length, 45);
  assert.equal(lines.filter((line) => line.startsWith('seeded RUNE list')).length, 1);
});

/*
  RUNE answers "achievement N" with entry N of its index, and Death Stranding 2 asks by position:
  after the earlier fill, its early trophies were saved under the names at positions 17, 19, 21...
  MISINDEXED is that list after one session; recordedFor() is the name RUNE saves for position N.
*/
const MISINDEXED = fs.readFileSync(path.join(__dirname, '..', 'fixtures', 'rune', 'gh-278-misindexed.ini'), 'utf8').replace(/\n/g, '\r\n');
const indexOf = (text) => [...text.slice(text.indexOf('[SteamAchievements]')).matchAll(/^\d{5}=(.*?)\r?$/gm)].map((match) => match[1]);
const recordedFor = (text, position) => indexOf(text)[position];
// The file without its index; the index moves to the end, so blank-line runs are folded.
const outsideIndex = (text) =>
  text
    .replace(/\[SteamAchievements\][\s\S]*?Count=\d+\r\n/, '')
    .replace(/(\r\n){3,}/g, '\r\n\r\n')
    .replace(/(\r\n)+$/, '');

test('#278: the replay shows the earlier fill named the wrong trophies', () => {
  for (const [position, saved] of [[17, 'trophy_007'], [19, 'trophy_009'], [21, 'trophy_011'], [23, 'trophy_013'], [26, 'trophy_016'], [27, 'trophy_017'], [31, 'trophy_023'], [40, 'trophy_035']]) {
    assert.equal(recordedFor(MISINDEXED, position), saved);
    assert.notEqual(saved, SCHEMA[position]);
  }
});

test('#278: the seeded index puts every name at its schema position, so position N records trophy N', async () => {
  runningAnswer = false;
  const dir = saveDir();
  const file = withList(dir, REAL_FILE);
  await seedRuneLists(appidFor(), gameFor(dir), ON);
  const text = fs.readFileSync(file, 'utf8');
  assert.deepEqual(indexOf(text), SCHEMA, 'no empty entry, no stat trophy pulled to the front');
  SCHEMA.forEach((name, position) => assert.equal(recordedFor(text, position), name));
});

test('#278: a list the earlier fill left out of order is re-indexed by the scan, every section untouched', async () => {
  const dir = saveDir();
  const file = withList(dir, MISINDEXED);
  const lines = [];
  const seeded = await runeSeed.seedMissing({ dirs: [dir], names: SCHEMA, gameRunning: async () => false, log: (line) => lines.push(line) });
  assert.equal(seeded.length, 1);
  assert.deepEqual(seeded[0].added, []);
  assert.equal(seeded[0].reindexed, true);
  assert.match(lines.join('\n'), /index put in schema order/);
  const text = fs.readFileSync(file, 'utf8');
  assert.deepEqual(indexOf(text), SCHEMA);
  assert.equal(outsideIndex(text), outsideIndex(MISINDEXED), 'no unlock changed: re-locking the wrong ones is the player\'s call');
  assert.equal(runeSeed.seedText(text, SCHEMA).reindexed, false, 'a second pass changes nothing');
});

test('#278: the re-index waits while a game runs', async () => {
  runningAnswer = true;
  const dir = saveDir();
  const file = withList(dir, MISINDEXED);
  await seedRuneLists(appidFor(), gameFor(dir), ON);
  assert.equal(fs.readFileSync(file, 'utf8'), MISINDEXED);
  runningAnswer = false;
});

test('#278: the Game Health seed re-indexes the same list and keeps its unlocks', () => {
  const dir = saveDir();
  const file = withList(dir, MISINDEXED);
  const pristine = saveDir();
  withList(pristine, MISINDEXED);
  const result = runeSeed.seed({ dir, names: SCHEMA });
  assert.equal(result.reindexed, true);
  assert.deepEqual(indexOf(fs.readFileSync(file, 'utf8')), SCHEMA);
  assert.deepEqual(runeSeed.unlocksIn(dir), runeSeed.unlocksIn(pristine));
});
