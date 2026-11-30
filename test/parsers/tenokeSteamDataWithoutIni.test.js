'use strict';

/*
  Issue #239: two TENOKE releases keep their unlocks in <game>/SteamData/user_stats.ini (a newer
  build that also writes unlocked_at_iso) without the tenoke.ini AW Next keyed that folder on, so
  one read as a RUNE game and the other as a Goldberg one, both stuck at 0 unlocked.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const steam = require('../../app/parser/steam.js');
const userDir = require('../../app/parser/userDir.js');

// Rail Route's file as the reporter pasted it.
const RAIL_ROUTE_STATS = [
  "# achievement 'time' field is UTC Unix epoch (seconds)",
  '[STATS]',
  '',
  '[ACHIEVEMENTS]',
  '"dispatch_10_trains_on_time" = {unlocked = true, time = 1791251087, unlocked_at_iso = "2026-10-06T01:44:47Z"}',
  '"have_10_ongoing_contracts" = {unlocked = true, time = 1791251087, unlocked_at_iso = "2026-10-06T01:44:47Z"}',
  '"dispatch_1_freight_trains" = {unlocked = true, time = 1791253347, unlocked_at_iso = "2026-10-06T02:22:27Z"}',
].join('\n');

function release(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-tenoke-steamdata-'));
  for (const [rel, content] of Object.entries(files)) {
    const file = path.join(dir, ...rel.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
  return dir;
}

test('a game folder whose SteamData holds user_stats.ini is read there, whatever its config file', () => {
  const dir = release({ 'steam_emu.ini': '[Settings]\nAppId=1931770\n', 'SteamData/user_stats.ini': RAIL_ROUTE_STATS });
  try {
    const found = userDir.findSceneSaveDir(dir, '1931770');
    assert.deepEqual(found, { path: path.join(dir, 'SteamData'), source: 'TENOKE' });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a steam_emu.ini release with that SteamData is listed with the TENOKE save, not an empty RUNE one', async () => {
  const dir = release({ 'steam_emu.ini': '[Settings]\nAppId=1931770\n', 'SteamData/user_stats.ini': RAIL_ROUTE_STATS });
  try {
    const [entry] = await userDir.scan(dir);
    assert.equal(entry.appid, '1931770');
    assert.equal(entry.source, 'TENOKE');
    assert.equal(entry.data.path, path.join(dir, 'SteamData'));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a TENOKE save with unlocks wins over an empty Goldberg folder found before it', () => {
  const dir = release({ 'SteamData/user_stats.ini': RAIL_ROUTE_STATS, 'Goldberg SteamEmu Saves/1124180/settings.txt': '' });
  try {
    const tenoke = path.join(dir, 'SteamData');
    const goldbergFolder = path.join(dir, 'Goldberg SteamEmu Saves', '1124180');
    assert.equal(steam.goldbergSaveWeight(tenoke), 3);
    assert.equal(steam.goldbergSaveWins(tenoke, goldbergFolder), true);
    assert.equal(steam.goldbergSaveWins(goldbergFolder, tenoke), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the newer TENOKE line with unlocked_at_iso reads as unlocked at its epoch time', async () => {
  const dir = release({ 'SteamData/user_stats.ini': RAIL_ROUTE_STATS });
  try {
    const root = await steam.getAchievementsFromFile(path.join(dir, 'SteamData'));
    assert.equal(root.dispatch_10_trains_on_time.Achieved, '1');
    assert.equal(Number(root.dispatch_1_freight_trains.UnlockTime), 1791253347);
    assert.equal(Object.keys(root).length, 3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
