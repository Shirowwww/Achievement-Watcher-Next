'use strict';

/*
  A RecompLauncher port of a console the list format does not name yet (Xenoblade Chronicles X, the
  Switch recomp xcx-recomp) is a recompiled port of that console: its console comes from the list,
  else from the dumps its recomplauncher.json asks for, and the library names it a recompiled game
  rather than giving it the health dot of an emulated one.
*/
const assert = require('node:assert/strict');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { makeLauncher, unlock } = require('../helpers/recompLauncher.js');
const { rendererSource } = require('../helpers/rendererSource.js');
const recomp = require('../../app/parser/recompAchievements.js');
const recompLauncher = require('../../app/util/recompLauncher.js');
const sourceIdentity = require('../../app/util/sourceIdentity.js');
const { platformGroupOf } = require('../../app/util/platformGroups.js');

// The inputs of xcx-recomp's own recomplauncher.json (jmars125/xcx-recomp).
const XCX_INPUTS = [
  { id: 'base', role: 'game', formats: [{ type: 'file', extensions: ['nsp', 'xci', 'nsz', 'xcz'], requires: ['keys'] }, { type: 'folder' }] },
  { id: 'update', role: 'update', optional: true, formats: [{ type: 'file', extensions: ['nsp', 'nsz'] }] },
  { id: 'dlc', role: 'dlc', optional: true, formats: [{ type: 'file', extensions: ['nsp', 'nsz'] }] },
  { id: 'keys', role: 'key', formats: [{ type: 'file', extensions: ['keys'] }] },
  { id: 'dlss', role: 'runtime', shared: 'nvidia.dlss', optional: true },
];

// The game's runtime names its 741 achievements in native_list; there is no hosted list yet.
function xcxLauncher() {
  const launcher = makeLauncher(makeTempDir('aw-recomp-xcx-'));
  const root = launcher.install('xcx-recomp', 'XCX Recomp', { manifest: { inputs: XCX_INPUTS, start: { program: ['game/xcx.exe', 'game/xcx'] } } });
  launcher.store.native['xcx-recomp'] = [
    { id: 1, title: 'Prologue I', description: 'Clear part 1 of the prologue' },
    { id: 5, title: 'Prologue V', description: 'Clear the prologue' },
  ];
  launcher.store.unlocks.push(unlock('xcx-recomp', 1, 1765140000, { source: 'native' }));
  launcher.saveStore();
  return { launcher, root };
}

test('a Switch port RecompLauncher tracks is a recompiled Nintendo Switch port', async () => {
  const { launcher } = xcxLauncher();

  const [record] = recomp.scan(launcher.where);
  const game = await recomp.getGameData(record.data);

  assert.equal(record.source, 'RecompLauncher');
  assert.equal(record.data.console, 'Nintendo Switch');
  assert.equal(game.console, 'Nintendo Switch');
  assert.equal(game.achievement.total, 2);
  assert.equal(sourceIdentity.isRecompSource(record.source), true);
  assert.equal(sourceIdentity.libraryBadgeOf(record.source), 'pcport');
  assert.equal(sourceIdentity.emulatorPlatformOf(record.source), null, 'no emulator preset or sound');
  assert.equal(sourceIdentity.portConsoleFamily(game.console), 'nintendo');
  assert.equal(platformGroupOf('pcport', record.source).key, 'recomp');
});

test("the list's switch code names the console too", async () => {
  const { launcher } = xcxLauncher();
  launcher.list('xcx-recomp', { format: 1, game: 'xcx-recomp', source: 'native', console: 'switch', versions: '>=0.1.22', achievements: [{ id: 5, points: 10, type: 'progression' }] });

  const [record] = recomp.scan(launcher.where);

  assert.equal(record.data.console, 'Nintendo Switch');
});

test('a list carrying another console code does not override the dump the manifest asks for', async () => {
  const { launcher } = xcxLauncher();
  launcher.list('xcx-recomp', { format: 1, game: 'xcx-recomp', source: 'native', console: 'x360', achievements: [{ id: 5, points: 10, type: 'progression' }] });

  const [record] = recomp.scan(launcher.where);
  const game = await recomp.getGameData(record.data);

  assert.equal(record.data.console, 'Nintendo Switch');
  assert.equal(game.console, 'Nintendo Switch');
});

test('a list naming a console is kept when the manifest names none', () => {
  const launcher = makeLauncher(makeTempDir('aw-recomp-list-console-'));
  launcher.install('isoport', 'Iso Port', { manifest: { inputs: [{ id: 'base', formats: [{ type: 'file', extensions: ['iso'] }] }] } });
  launcher.list('isoport', { format: 1, game: 'isoport', source: 'native', console: 'x360', achievements: [{ id: 1, points: 10, type: 'progression' }] });
  launcher.store.native.isoport = [{ id: 1, title: 'One', description: '' }];
  launcher.saveStore();

  const [record] = recomp.scan(launcher.where);

  assert.equal(record.data.console, 'Xbox 360');
});

test('a platform the player picked names the tooltip console too', () => {
  const source = rendererSource();
  const label = source.slice(source.indexOf('function recompPortLabel('), source.indexOf('function statusBadgeFor('));

  assert.match(label, /platformChoiceFor\(game\)/);
  assert.match(label, /portConsoleFamily\(consoleName\) !== choice/);
});

test('an installed port with no list and no unlock yet still names its console', () => {
  const launcher = makeLauncher(makeTempDir('aw-recomp-xcx-bare-'));
  launcher.install('xcx-recomp', 'XCX Recomp', { manifest: { inputs: XCX_INPUTS } });
  launcher.saveStore();

  const [record] = recomp.scan(launcher.where);

  assert.equal(record.data.console, 'Nintendo Switch');
});

test('a manifest naming no dump, or dumps of several consoles, names no console', () => {
  const launcher = makeLauncher(makeTempDir('aw-recomp-console-none-'));
  const iso = launcher.install('isoport', 'Iso Port', { manifest: { inputs: [{ id: 'base', formats: [{ type: 'file', extensions: ['iso', 'pkg'] }] }] } });
  const mixed = launcher.install('mixed', 'Mixed', { manifest: { inputs: [{ id: 'a', formats: [{ extensions: ['nsp'] }] }, { id: 'b', formats: [{ extensions: ['wux'] }] }] } });
  const bare = launcher.install('bare', 'Bare');

  assert.equal(recompLauncher.manifestConsole(iso), '');
  assert.equal(recompLauncher.manifestConsole(mixed), '');
  assert.equal(recompLauncher.manifestConsole(bare), '');
  assert.equal(recompLauncher.manifestConsole(xcxLauncher().root), 'Nintendo Switch');
});

test('every recompiled port gets the recomp badge, not the health dot', () => {
  const source = rendererSource();
  const ownership = source.slice(source.indexOf('function ownershipBadgeFor('), source.indexOf('function statusBadgeFor('));

  assert.match(ownership, /recompPortLabel\(game\)/, 'a recomp source without its own sentence still gets one');
  assert.match(ownership, /function recompPortLabel\(game\)[\s\S]*sourceIdentity\.isRecompSource\(game\.source\)/);
  assert.match(ownership, /consoleName \? `\$\{label\} - \$\{consoleName\}`/, 'the badge names the console');
  const status = source.slice(source.indexOf('function statusBadgeFor('), source.indexOf('function statusBadgeHtml('));
  assert.ok(status.indexOf('ownershipBadgeFor(game)') < status.indexOf('healthDotFor(game)'), 'the recomp badge is asked before the dot');
});

test('a dump format named like an object property is no console', () => {
  const launcher = makeLauncher(makeTempDir('aw-recomp-proto-'));
  const root = launcher.install('proto-port', 'Proto Port', { manifest: { inputs: [{ id: 'base', role: 'game', formats: [{ type: 'file', extensions: ['constructor', 'toString'] }] }] } });
  assert.equal(recompLauncher.manifestConsole(root), '');
});
