'use strict';

/*
  The GTA VI card (Meritline) is a PC port of a console game like RecompLauncher's: the grey "i"
  recomp badge, the recomp platform group, never the health dot, and a rescan that keeps the
  RecompLauncher install the card took over.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const platformGroups = require('../../app/util/platformGroups.js');
const sourceIdentity = require('../../app/util/sourceIdentity.js');
const recomp = require('../../app/parser/recompAchievements.js');
const meritline = require('../../app/parser/meritline.js');

const appSource = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');

// The renderer's badge functions, lifted from app.js with the few helpers they ask for stubbed.
function badges(health = null) {
  const start = appSource.indexOf('function ownershipBadgeFor(');
  const end = appSource.indexOf('function statusBadgeHtml(');
  assert.ok(start > 0 && end > start, 'badge functions found');
  const body = appSource.slice(start, end);
  const make = new Function(
    't',
    'sourceIdentity',
    'platformGroups',
    'platformChoiceFor',
    'purchasedPlatformFor',
    'isRetroAchievementsGame',
    'healthDotFor',
    `${body}\nreturn { statusBadgeFor, ownershipBadgeFor };`
  );
  return make(
    (key, english) => english,
    sourceIdentity,
    platformGroups,
    () => '',
    (game) => sourceIdentity.purchasedPlatformOf(String(game.source).toLowerCase()),
    () => false,
    () => health
  );
}

const DOT = { state: 'ready', label: 'Achievements are healthy' };

test('the GTA VI Meritline card gets the recomp badge with its console, no health dot', () => {
  const { statusBadgeFor } = badges(DOT);
  const status = statusBadgeFor({ appid: meritline.APPID, source: 'Meritline', installed: true });
  assert.equal(status.kind, 'info');
  assert.equal(status.state, 'recomp');
  assert.equal(status.label, 'Recompiled game - Xbox');
});

test('RecompLauncher and PC Port ports keep their badge, a cracked game keeps its dot', () => {
  const { statusBadgeFor } = badges(DOT);
  assert.equal(statusBadgeFor({ source: 'RecompLauncher', console: 'Nintendo 64' }).label, 'Recompiled game - Nintendo 64');
  assert.equal(statusBadgeFor({ source: 'PC Port' }).label, 'Recompiled game');
  assert.equal(statusBadgeFor({ source: 'Xbox 360 Recomp' }).state, 'recomp');
  const cracked = statusBadgeFor({ source: 'GBE Fork', installed: true });
  assert.equal(cracked.kind, 'health');
  assert.equal(cracked.state, 'ready');
});

test('Meritline sits with the ports and keeps its Xbox icon', () => {
  assert.equal(sourceIdentity.isRecompSource('Meritline'), true);
  assert.equal(sourceIdentity.libraryBadgeOf('Meritline'), 'xbox');
  assert.equal(sourceIdentity.sourceIconFile('Meritline'), 'xbox.svg');
  assert.equal(platformGroups.platformGroupOf('xbox', 'Meritline').key, 'recomp');
  assert.equal(platformGroups.platformGroupOf('xbox', 'Xenia Emulator').key, 'xbox-360', 'an emulator stays under its console');
});

test('a cracked game and an emulated console game are not recomp sources', () => {
  for (const label of ['GBE Fork', 'Goldberg', 'Xenia Emulator', 'RPCS3 Emulator', 'MarkerPatch']) assert.equal(sourceIdentity.isRecompSource(label), false, label);
});

test('a rescan with the folded GTA VI card keeps the RecompLauncher port to fold, in both orders', async () => {
  const root = path.join('C:', 'Games', 'RecompLauncher', 'vodka');
  const port = { appid: 'recomplauncher-vodka', source: 'RecompLauncher', data: { type: 'recomplauncher', installRoot: root, dataDir: 'x', game: 'vodka' } };
  const folded = { appid: meritline.APPID, source: 'Meritline', data: { type: meritline.TYPE, gameDir: root, trustedInstalled: true, claimedDirs: [root] } };

  assert.deepEqual(recomp.withoutNativeDuplicates([port], [folded]), [port], 'the card claims nothing from the launcher');
  const other = { appid: 'x-recomp', source: 'PC Port', data: { type: 'pcport', gameDir: root } };
  assert.deepEqual(recomp.withoutNativeDuplicates([port], [other]), [], 'a real native port still does');

  for (const order of [[folded, port], [port, folded]]) {
    const { records, folded: taken } = meritline.foldRuntimeRecords(
      order,
      (entry) => entry.appid === port.appid
    );
    assert.deepEqual(taken, [port.appid]);
    const cards = records.filter((entry) => entry.appid === meritline.APPID);
    assert.equal(cards.length, 1, 'exactly one GTA VI card');
    assert.equal(cards[0].data.gameDir, root);
    assert.deepEqual(cards[0].data.claimedDirs, [root]);
    assert.equal(records.some((entry) => entry.appid === port.appid), false);
  }
});

test('games copied off a console say so instead of wearing a health dot', () => {
  const { statusBadgeFor } = badges(DOT);
  for (const source of ['TrophyNX', 'Xbox 360 Profile']) {
    const status = statusBadgeFor({ source, installed: true });
    assert.deepEqual([status.kind, status.label], ['info', 'Achievements read from your console'], source);
  }
  assert.equal(statusBadgeFor({ source: 'Switch emulator', installed: true }).kind, 'health', 'an emulator on this PC keeps its dot');
  assert.equal(sourceIdentity.sourceIconFile('TrophyNX'), 'switch.svg');
  assert.equal(sourceIdentity.sourceIconFile('Switch emulator'), 'switch.svg');
});
