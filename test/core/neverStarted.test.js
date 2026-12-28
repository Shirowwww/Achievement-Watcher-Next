'use strict';

/*
  "Fix all games" replaces a crack only in games never started: one trace of a launch is enough to
  leave a game alone, and a game whose saves cannot be looked for is never called unstarted.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { startedState } = require('../../app/util/neverStarted.js');

const MANIFEST = `"Quiet Harbor":
  files:
    <winAppData>/QuietHarbor/saves:
      tags:
        - save
    <winAppData>/QuietHarbor/options.cfg:
      tags:
        - config
    <base>/settings.ini:
      tags:
        - config
  steam:
    id: 4242
`;

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-started-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (relative) => {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, 'x');
  };
  const at = (relative) => path.join(root, relative);
  const host = { env: { APPDATA: at('appdata'), LOCALAPPDATA: at('local'), PUBLIC: at('public'), USERPROFILE: at('home'), PROGRAMDATA: at('programdata') } };
  fs.mkdirSync(at('game'), { recursive: true });
  const state = (extra = {}) => startedState({ appid: '4242', manifest: `x:\n${MANIFEST}`, hosts: [host], documents: [at('docs')], gameDir: at('game'), crackDirs: [at('game'), at('game/bin')], ...extra });
  return { write, at, state };
}

test('a game with no trace anywhere was never started', async (t) => {
  const { write, state, at } = setup(t);
  // What a release ships in its own folder says nothing.
  write('game/settings.ini');
  write('game/tenoke.ini');
  fs.mkdirSync(at('appdata/QuietHarbor/saves'), { recursive: true });
  assert.equal(await state({ emulatorPaths: [at('game')] }), 'no');
});

test('an unlock, playtime or a last launch says it was started', async (t) => {
  const { state } = setup(t);
  assert.equal(await state({ unlocked: 1 }), 'yes');
  assert.equal(await state({ playtime: 30 }), 'yes');
  assert.equal(await state({ lastPlayed: 1700000000 }), 'yes');
});

for (const [what, file] of [
  ['a save', 'appdata/QuietHarbor/saves/slot1.sav'],
  ['settings the game wrote outside its folder', 'appdata/QuietHarbor/options.cfg'],
  ['a cloud file the crack holds', 'public/Documents/Steam/CODEX/4242/remote/slot1.sav'],
  ["a file in TENOKE's own cloud folder", 'game/SteamData/slot1.sav'],
  ["TENOKE's own unlock file", 'game/bin/SteamData/user_stats.ini'],
]) {
  test(`${what} says it was started`, async (t) => {
    const { write, state } = setup(t);
    write(file);
    assert.equal(await state(), 'yes');
  });
}

test("the crack's own achievement file says it was started, even with nothing unlocked", async (t) => {
  const { write, state, at } = setup(t);
  write('public/Documents/Steam/RUNE/4242/achievements.ini');
  assert.equal(await state({ emulatorPaths: [at('public/Documents/Steam/RUNE/4242')] }), 'yes');
});

test('a save file the crack keeps below the game folder says it was started', async (t) => {
  const { write, state, at } = setup(t);
  write('game/Profile/Player/Stats/Achievements.Bin');
  assert.equal(await state({ emulatorPaths: [at('game/Profile/Player/Stats')] }), 'yes');
});

test('a game the save list does not know, or no list at all, stays unknown', async (t) => {
  const { state } = setup(t);
  assert.equal(await state({ appid: '999' }), 'unknown');
  assert.equal(await state({ manifest: '' }), 'unknown');
});
