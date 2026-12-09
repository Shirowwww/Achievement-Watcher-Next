'use strict';

/*
  A RUNE game that spells some achievement names in another case than Steam (Clair Obscur:
  Expedition 33). RUNE matches names exactly, so it adds a stray section and the real one never
  unlocks; GBE Fork ignores the case. The row says so and offers the switch, even with unlocks seen.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const gameHealth = require('../../app/util/gameHealth.js');
const runeSeed = require('../../app/parser/runeSeed.js');
const { SCHEMA_NAMES, runeIni } = require('../helpers/runeCaseMismatch.js');

function runeSave(t, text) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-rune-case-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, 'Steam', 'RUNE', '1903340');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'achievements.ini'), text);
  // Built as gameHealthPanel builds the signal.
  return { dir, listed: runeSeed.listedCount(dir), caseMismatches: runeSeed.caseMismatches(dir, SCHEMA_NAMES) };
}

const signalsFor = (save, overrides = {}) => ({
  appid: 1903340,
  name: 'Clair Obscur: Expedition 33',
  gameDir: 'D:\\Games\\Expedition 33',
  gameDirExists: true,
  installed: true,
  exe: 'D:\\Games\\Expedition 33\\Sandfall\\Binaries\\Win64\\SandFall-Win64-Shipping.exe',
  exeExists: true,
  emulated: false,
  goldberg: null,
  crackLoader: { name: 'CODEX / RUNE / scene emulator', replaceable: true },
  achievements: { total: 55, unlocked: 2 },
  playtime: { total: 5 * 3600, lastPlayed: 1765200000 },
  saveSources: [{ source: 'Rune', path: save.dir, exists: true }],
  runeSave: save,
  ...overrides,
});

const emulatorRow = (report) => report.checks.find((check) => check.id === 'emulator');

test('a stray case-variant entry with unlocks already seen is named and offered the switch', (t) => {
  const save = runeSave(t, runeIni());
  assert.equal(save.listed, 56);
  const report = gameHealth.deriveHealth(signalsFor(save));
  const row = emulatorRow(report);
  assert.equal(row.level, gameHealth.LEVEL.WARN);
  assert.deepEqual(row.params.caseMismatch, ['Lumiere']);
  assert.equal(row.params.caseSwitch, true);
  assert.ok(row.actions.includes(gameHealth.ACTION.SWITCH_RUNTIME));
  assert.ok(!row.actions.includes(gameHealth.ACTION.SEED_RUNE_LIST), 'the list is full: seeding changes nothing');
  assert.equal(report.reason, 'rune-case-mismatch');
  assert.ok(report.actions.includes(gameHealth.ACTION.SWITCH_RUNTIME));
});

test('the same file with Steam names only keeps the row as it was', (t) => {
  const report = gameHealth.deriveHealth(signalsFor(runeSave(t, runeIni({ stray: false }))));
  const row = emulatorRow(report);
  assert.equal(row.level, gameHealth.LEVEL.INFO);
  assert.equal(row.params.caseMismatch, undefined);
  assert.ok(!row.actions.includes(gameHealth.ACTION.SWITCH_RUNTIME), 'a crack that records unlocks is not replaced');
  assert.notEqual(report.reason, 'rune-case-mismatch');
});

test('where the crack cannot be swapped, the cause is still named, with no button', (t) => {
  const save = runeSave(t, runeIni());
  for (const overrides of [{ crackLoader: { name: 'RUNE', replaceable: false, fromSave: true } }, { ubisoftSteam: true }]) {
    const report = gameHealth.deriveHealth(signalsFor(save, overrides));
    const row = emulatorRow(report);
    assert.equal(report.reason, 'rune-case-mismatch');
    assert.equal(row.params.caseSwitch, false);
    assert.ok(!row.actions.includes(gameHealth.ACTION.SWITCH_RUNTIME));
  }
});

test('an empty RUNE list and the hour with nothing recorded keep their own sentences', (t) => {
  const empty = runeSave(t, '[SteamAchievements]\r\nCount=0\r\n');
  assert.equal(gameHealth.deriveHealth(signalsFor(empty, { achievements: { total: 55, unlocked: 0 } })).reason, 'rune-empty-list');
  const full = runeSave(t, runeIni({ stray: false }));
  const stalled = { achievements: { total: 55, unlocked: 0 }, saveSources: [], runeSave: { ...full, listed: 55 } };
  assert.equal(gameHealth.deriveHealth(signalsFor(full, stalled)).reason, 'crack-records-nothing');
});
