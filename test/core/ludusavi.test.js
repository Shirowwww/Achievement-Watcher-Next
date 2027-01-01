'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { RESULT, LAST_BACKUP_FILE, backUpGame, canBackUp, findArgs, findLudusavi, readLastBackup } = require(path.join(__dirname, '..', '..', 'app', 'util', 'ludusavi.js'));

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ludusavi-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function put(...segments) {
  const file = path.join(...segments);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '');
  return file;
}

test('the chosen Ludusavi wins, and one that moved gives way to the installed one', (t) => {
  const home = tempDir(t);
  const place = { platform: 'win32', env: { LOCALAPPDATA: path.join(home, 'Local') }, home };
  const chosen = put(home, 'Tools', 'ludusavi.exe');
  assert.equal(findLudusavi('', place), null);
  assert.equal(findLudusavi(chosen, place).file, chosen);
  const winget = put(home, 'Local', 'Microsoft', 'WinGet', 'Packages', 'mtkennerly.ludusavi_Source_8wekyb', 'ludusavi.exe');
  assert.equal(findLudusavi(chosen, place).file, chosen);
  fs.rmSync(chosen);
  assert.equal(findLudusavi(chosen, place).file, winget);
});

test('Scoop, PATH and the Flatpak copy are found too', (t) => {
  const home = tempDir(t);
  const scoop = put(home, 'scoop', 'apps', 'ludusavi', 'current', 'ludusavi.exe');
  assert.equal(findLudusavi('', { platform: 'win32', env: {}, home }).file, scoop);
  const bin = put(home, 'bin', 'ludusavi');
  assert.equal(findLudusavi('', { platform: 'linux', env: { PATH: path.dirname(bin) }, home, flatpakRoots: [] }).file, bin);
  fs.mkdirSync(path.join(home, 'flatpak', 'app', 'com.github.mtkennerly.ludusavi'), { recursive: true });
  const flatpak = findLudusavi('', { platform: 'linux', env: {}, home, flatpakRoots: [path.join(home, 'flatpak')] });
  assert.deepEqual([flatpak.file, ...flatpak.args], ['flatpak', 'run', 'com.github.mtkennerly.ludusavi']);
});

test('a game is named by its Steam id when it has one, and never by the id of another store', () => {
  const idIn = (game) => findArgs({ name: 'Hades', ...game }).join(' ');
  assert.match(idIn({ appid: '1145360', source: 'Goldberg' }), /--steam-id 1145360 -- Hades$/);
  assert.match(idIn({ appid: 'uplay-9', steamappid: '400', source: 'Uplay' }), /--steam-id 400 /);
  assert.doesNotMatch(idIn({ appid: '1207658924', source: 'GOG' }), /--steam-id/);
  assert.doesNotMatch(idIn({ appid: 'manual-1', source: 'Manual' }), /--steam-id/);
  assert.equal(findArgs({ name: '--force', appid: '1' }).at(-2), '--', 'a title is never read as an option');
});

test('a console game is left to its emulator', () => {
  for (const source of ['Goldberg', 'Steam (Someone)', 'GOG', 'Epic', '']) assert.equal(canBackUp({ name: 'Hades', source }), true, source);
  for (const source of ['RPCS3 Emulator', 'ShadPS4 Emulator', 'Xenia Emulator', 'RetroAchievements', 'Switch Emulator']) assert.equal(canBackUp({ name: 'Persona 5', source }), false, source);
  assert.equal(canBackUp({ name: '', source: 'Goldberg' }), false);
});

// Answers as Ludusavi 0.32.2 does, for a list of titles it knows and one of titles with a save here.
function ludusaviWith({ known = {}, saved = [], code = 0 }) {
  const calls = [];
  const run = async (file, args) => {
    calls.push([file, ...args]);
    const reply = args.includes('find')
      ? { games: known }
      : { overall: { processedGames: saved.includes(args.at(-1)) ? 1 : 0 }, games: {} };
    return { code: args.includes('find') ? (Object.keys(known).length ? 0 : 1) : code, stdout: JSON.stringify(reply), stderr: '' };
  };
  return { run, calls };
}
const game = { name: 'HADES Deluxe', appid: '1145360', source: 'Goldberg' };
const command = { file: 'ludusavi', args: [] };

test('the best match is the one backed up', async () => {
  const { run, calls } = ludusaviWith({ known: { 'Hades II': { score: 0.5 }, Hades: { score: 0.9 } }, saved: ['Hades'] });
  assert.equal(await backUpGame({ command, game, run }), RESULT.SAVED);
  assert.deepEqual(calls[1], ['ludusavi', 'backup', '--force', '--api', '--', 'Hades']);
});

test('no save, an unknown game and a failure are told apart', async () => {
  const outcome = async (setup, run = ludusaviWith(setup).run) => backUpGame({ command, game, run });
  assert.equal(await outcome({ known: { Hades: {} } }), RESULT.NONE);
  assert.equal(await outcome({}), RESULT.UNKNOWN);
  assert.equal(await outcome({ known: { Hades: {} }, saved: ['Hades'], code: 1 }), RESULT.FAILED);
  assert.equal(await outcome({}, async () => ({ code: 'ENOENT', stdout: '', stderr: 'gone' })), RESULT.FAILED);
});

test('a prefix is named only when there is one', async () => {
  const { run, calls } = ludusaviWith({ known: { Hades: {} }, saved: ['Hades'] });
  await backUpGame({ command: { file: 'flatpak', args: ['run', 'x'] }, game, winePrefix: '/games/hades', run });
  assert.deepEqual(calls[1].slice(0, 8), ['flatpak', 'run', 'x', 'backup', '--force', '--api', '--wine-prefix', '/games/hades']);
});

test('a last result that cannot be read is no result', (t) => {
  const dir = tempDir(t);
  assert.equal(readLastBackup(dir), null);
  const file = put(dir, LAST_BACKUP_FILE);
  for (const text of ['', '{"game":"A","at":1,"result":"other"}', '[]']) {
    fs.writeFileSync(file, text);
    assert.equal(readLastBackup(dir), null);
  }
  fs.writeFileSync(file, '{"game":"A","at":1,"result":"saved"}');
  assert.equal(readLastBackup(dir).game, 'A');
});
