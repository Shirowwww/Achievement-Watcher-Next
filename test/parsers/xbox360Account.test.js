'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const xboxPc = require('../../app/parser/xboxPc.js');
const core = require('../../app/parser/xboxPcCore.js');
const rarity = require('../../app/util/rarity.js');
const platformGroups = require('../../app/util/platformGroups.js');
const { makeTempDir } = require('../helpers/tempDir');

const AUTH = { xuid: '2535000000000000', uhs: '1234567890', xstsToken: 'token', xstsExpiresAt: Date.now() + 3600000 };
const X360 = '1297287142'; // 0x4D5307E6
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
// The real one scans this PC (drives, Get-AppxPackage): slow, and its games would change the counts.
const noInstallations = async () => [];

const row = (id, more = {}) => ({
  id,
  name: `A${id}`,
  description: `did ${id}`,
  lockedDescription: `do ${id}`,
  gamerscore: 10,
  imageId: id + 10,
  isSecret: false,
  unlocked: false,
  timeUnlocked: '2002-11-15T00:00:00.0000000Z',
  ...more,
});
const earned = [
  row(1, { unlocked: true, timeUnlocked: '2014-04-12T14:05:02.0000000Z', rarity: { currentPercentage: 0.16 } }),
  row(2, { unlocked: true, timeUnlocked: '1753-01-01T00:00:00.0000000Z' }),
];
const history = [
  // Counters at zero, gamerscore filled; backward compatible on a One.
  {
    titleId: X360,
    name: 'Halo 3',
    devices: ['Xbox360', 'XboxOne'],
    achievement: { sourceVersion: 1, currentAchievements: 0, totalAchievements: 0, currentGamerscore: 20, totalGamerscore: 1000 },
  },
  { titleId: '2000', name: 'One Game', devices: ['XboxOne'], achievement: { sourceVersion: 2, currentAchievements: 1, currentGamerscore: 5 } },
  { titleId: '3000', name: 'PC Game', devices: ['PC'], achievement: { sourceVersion: 2, currentAchievements: 1, currentGamerscore: 5 } },
];

function fakeXbox(seen) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const { pathname, searchParams } = new URL(String(url));
    const reply = (body) => ({ ok: true, status: 200, json: async () => body });
    if (pathname.includes('titleHistory')) return reply({ titles: history });
    const route = pathname.split('/').pop();
    const titleId = searchParams.get('titleId');
    seen.push(`${titleId} ${route} ${init.headers['x-xbl-contract-version']}`);
    if (titleId !== X360) return reply({ achievements: [{ id: '1', name: 'M', progressState: 'Achieved' }] });
    return reply({ achievements: route === 'titleachievements' ? [row(1), row(2), row(3)] : earned });
  };
  return () => (globalThis.fetch = realFetch);
}

const iconFetch = async () => ({ ok: true, status: 200, arrayBuffer: async () => PNG });

test('an Xbox account import brings Xbox 360 games beside One and PC ones', async () => {
  const dir = makeTempDir('aw-xbox360-');
  xboxPc.setUserDataPath(dir);
  const seen = [];
  const restore = fakeXbox(seen);
  try {
    const result = await xboxPc.importLibrary({ auth: AUTH, includeConsoles: true, discoverInstallations: noInstallations, iconFetch });
    assert.deepEqual([result.created, result.skipped, result.failed], [3, 0, 0]);
    assert.deepEqual(seen.sort(), [`${X360} achievements 3`, `${X360} titleachievements 3`, '2000 achievements 4', '3000 achievements 4'].sort());

    const game = await xboxPc.getGameData(X360);
    assert.equal(game.source, 'Xbox 360');
    assert.deepEqual([game.achievement.total, game.achievement.unlocked], [3, 2]);
    const [first, offline, locked] = game.achievement.list;
    assert.equal(first.UnlockTime, Date.parse('2014-04-12T14:05:02Z') / 1000);
    assert.equal(offline.UnlockTime, 0, 'a placeholder date is no date');
    assert.deepEqual([first.description, locked.description, locked.UnlockTime], ['did 1', 'do 3', 0]);
    assert.deepEqual([first.points, first.rarityPct], [10, 0.16]);
    assert.match(first.icon, /^file:\/\/\/.*\/icons\/11\.png$/);
    assert.ok(fs.existsSync(path.join(dir, 'steam_cache', 'xbox', X360, 'icons', '11.png')));

    assert.equal((await xboxPc.getGameData('2000')).source, 'Xbox PC');
    assert.equal(platformGroups.platformGroupOf('xbox', game.source).key, 'xbox-360');
    assert.deepEqual(rarity.resolveGameRarityContext(game), { kind: 'xbox' });
    assert.deepEqual(core.listPollableTitles().sort(), ['2000', '3000']);

    const again = await xboxPc.importLibrary({ auth: AUTH, includeConsoles: true, discoverInstallations: noInstallations, iconFetch });
    assert.equal(again.unchanged, 3);

    seen.length = 0;
    const { newUnlocked } = await core.pollOnce({ auth: AUTH, titleId: X360 });
    assert.deepEqual(newUnlocked, ['1', '2']);
    assert.deepEqual(seen, [`${X360} achievements 3`]);
  } finally {
    restore();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a picture that could not be fetched is asked for again by the next import', async () => {
  const dir = makeTempDir('aw-xbox360-owed-');
  xboxPc.setUserDataPath(dir);
  const restore = fakeXbox([]);
  try {
    const offline = async () => {
      throw new Error('offline');
    };
    await xboxPc.importLibrary({ auth: AUTH, includeConsoles: true, discoverInstallations: noInstallations, iconFetch: offline });
    const again = await xboxPc.importLibrary({ auth: AUTH, includeConsoles: true, discoverInstallations: noInstallations, iconFetch });
    assert.deepEqual([again.updated, again.unchanged], [1, 2]);
    assert.match((await xboxPc.getGameData(X360)).achievement.list[0].icon, /^file:/);
  } finally {
    restore();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
