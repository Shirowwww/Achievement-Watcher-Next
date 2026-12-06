'use strict';

/*
  The Nathan Drake Collection ports and their launchers' game folders (#266): Supermedo's launcher
  and Mevlock's fork name a folder per game (game_dir_u1-u3) beside or instead of the collection's,
  keep their settings in %APPDATA%/uncharted-launcher or a portable launcher_settings.json, and the
  runtime writes <user>/trophy/<NP id>.log. zorde23's port runs on the SpartanPort runner.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ps4uncharted-'));
const realAppData = process.env.APPDATA;
const appData = path.join(temp, 'AppData');
process.env.APPDATA = appData;

const ps4Recomp = require(path.join(__dirname, '..', '..', 'app', 'parser', 'ps4Recomp.js'));
const fixture = require(path.join(__dirname, '..', 'helpers', 'ps4Recomp.js'));
const { withWinePrefix, LINUX_ONLY } = require(path.join(__dirname, '..', 'helpers', 'winePrefix.js'));

ps4Recomp.setDataRoot(path.join(temp, 'userData'));

test.after(() => {
  if (realAppData === undefined) delete process.env.APPDATA;
  else process.env.APPDATA = realAppData;
  fs.rmSync(temp, { recursive: true, force: true });
});

const dir = (...parts) => path.join(temp, ...parts);
const NP_IDS = { u1: 'NPWR09798_00', u2: 'NPWR09799_00', u3: 'NPWR09801_00' };
// The reporter's NPWR09798_00.log, three unlocks of Drake's Fortune.
const REPORTED_LOG = '5 1796340921\n17 1796344173\n14 1796344443\n';

/*
  The reported layout: the port in Games/uncharted-windows, one folder per game elsewhere. A game
  copied out of the collection keeps its trophy0N.trp, one dumped on its own may have trophy00.trp.
*/
function reportedGames(base, root = base) {
  const games = {
    u1: fixture.makeGameDump(path.join(base, 'Uncharted - Drakes Fortune', 'Game'), { titleId: 'CUSA02320', title: 'Uncharted 1', sets: [{ slot: 1, npcommid: NP_IDS.u1, title: 'Uncharted 1' }] }),
    u2: fixture.makeGameDump(path.join(base, 'Uncharted 2 - Among Thieves', 'game'), { titleId: 'CUSA02321', title: 'Uncharted 2', sets: [{ slot: 0, npcommid: NP_IDS.u2, title: 'Uncharted 2' }] }),
    u3: fixture.makeGameDump(path.join(base, 'Uncharted 3 - Drakes Deception', 'game'), { titleId: 'CUSA02322', title: 'Uncharted 3', sets: [{ slot: 3, npcommid: NP_IDS.u3, title: 'Uncharted 3' }] }),
  };
  const port = fixture.makePort(path.join(root, 'uncharted-windows'), 'uncharted');
  return { port, games };
}

function forgetJournals(records) {
  for (const record of records) fs.rmSync(ps4Recomp._internal.journalFile(record.appid), { force: true });
}

test("Mevlock's launcher with a folder per game: three games, their own trophy lists, the dated unlocks (#266)", async () => {
  const { port, games } = reportedGames(dir('mevlock', 'Games'));
  fixture.settingsFile(appData, 'uncharted-launcher', { game_dir: '', game_dir_u1: games.u1, game_dir_u2: games.u2, game_dir_u3: games.u3, user_dir: '' });
  fixture.write(path.join(port, 'user', 'trophy', `${NP_IDS.u1}.log`), REPORTED_LOG);

  const records = ps4Recomp.scan(port);
  forgetJournals(records);
  assert.deepEqual(
    records.map((r) => [r.appid, r.data.game, r.data.slot, r.data.dumpDir]),
    [
      [`ps4recomp-${NP_IDS.u1}`, 'u1', 1, games.u1],
      [`ps4recomp-${NP_IDS.u2}`, 'u2', 0, games.u2],
      [`ps4recomp-${NP_IDS.u3}`, 'u3', 3, games.u3],
    ],
  );
  assert.deepEqual(
    ps4Recomp.getAchievements(records[0].data).map((u) => [u.id, u.earned_time]),
    [
      ['5', 1796340921],
      ['17', 1796344173],
      ['14', 1796344443],
    ],
  );
  assert.deepEqual(ps4Recomp.getAchievements(records[1].data), []);

  for (const [index, title] of ['Uncharted 1', 'Uncharted 2', 'Uncharted 3'].entries()) {
    const game = await ps4Recomp.getGameData(records[index].data);
    assert.equal(game.name, title, "each game's list comes from its own folder");
    assert.equal(game.achievement.total, fixture.TROPHIES.length);
    assert.match(game.achievement.list[1].icon, /^file:\/\/\//, 'with its icons');
  }
});

test('a game without a folder of its own still comes from the collection folder', () => {
  const base = dir('mixed', 'Games');
  const own = fixture.makeGameDump(path.join(base, 'U2 alone'), { titleId: 'CUSA02321', title: 'Uncharted 2', sets: [{ slot: 0, npcommid: NP_IDS.u2, title: 'Uncharted 2' }] });
  const collection = fixture.makeGameDump(path.join(base, 'CUSA02344'), { titleId: 'CUSA02344', sets: fixture.COLLECTION_SETS });
  const port = fixture.makePort(path.join(base, 'uncharted-windows'), 'uncharted');
  fixture.write(path.join(port, 'launcher_settings.json'), JSON.stringify({ game_dir: collection, game_dir_u2: own }));

  const records = ps4Recomp.scan(port);
  assert.deepEqual(
    records.map((r) => [r.appid, r.data.dumpDir]),
    [
      ['ps4recomp-NPWR08661_00', collection],
      [`ps4recomp-${NP_IDS.u2}`, own],
      ['ps4recomp-NPWR08663_00', collection],
    ],
    "the portable launcher_settings.json beside the port is read, as Mevlock's launcher does",
  );
});

test('the per-game folders may come from extra_env as well (BB_GAME_DIR_U1)', () => {
  const base = dir('extraenv', 'Games');
  const own = fixture.makeGameDump(path.join(base, 'Elsewhere', 'U1'), { titleId: 'CUSA02320', title: 'Uncharted 1', sets: [{ slot: 1, npcommid: NP_IDS.u1, title: 'Uncharted 1' }] });
  const port = fixture.makePort(path.join(base, 'uncharted-windows'), 'uncharted');
  fixture.write(path.join(port, 'launcher_settings.json'), JSON.stringify({ extra_env: `BB_GAME_DIR_U1="${own}"` }));
  assert.deepEqual(
    ps4Recomp.scan(port).map((r) => r.appid),
    [`ps4recomp-${NP_IDS.u1}`],
  );
});

test("zorde23's port on the SpartanPort runner is the collection, its unlocks split by the game its log header names", () => {
  const base = dir('zorde23');
  const collection = fixture.makeGameDump(path.join(base, 'CUSA02344'), { titleId: 'CUSA02344', sets: fixture.COLLECTION_SETS });
  const port = fixture.makePort(path.join(base, 'ucndc_pc'), 'none', { script: "game = Path(env.get('GOW3_GAME_DIR', PORT.parent / 'CUSA01623'))\nexecutable = env.get('GOW3_EXECUTABLE', 'eboot.bin')\n" });
  fixture.write(path.join(port, 'Uncharted Launcher.exe'), 'MZ');
  fixture.write(path.join(port, 'launcher', 'uc.ico'), 'ico');
  fixture.write(path.join(port, 'launcher.json'), JSON.stringify({ game_dir: collection, last_game: 'uc2' }));

  const records = ps4Recomp.scan(port);
  forgetJournals(records);
  assert.deepEqual(records.map((r) => [r.data.port, r.data.game, r.appid]), [
    ['ucndc', 'u1', 'ps4recomp-NPWR08661_00'],
    ['ucndc', 'u2', 'ps4recomp-NPWR08662_00'],
    ['ucndc', 'u3', 'ps4recomp-NPWR08663_00'],
  ]);
  assert.equal(records[0].data.exe, path.join(port, 'Uncharted Launcher.exe'));
  fixture.write(path.join(port, 'user', 'last_run.log'), ["=== Uncharted Collection PC 0.4: Uncharted 2: Among Thieves (uc2) ===", 'Runtime: trophy 7 unlocked', ''].join('\n'));
  assert.deepEqual(records.map((r) => ps4Recomp.getAchievements(r.data).map((u) => u.id)), [[], ['7'], []]);
});

test('the Watchdog watches the trophy folder of each game of the reported layout', () => {
  const { port, games } = reportedGames(dir('watch', 'Games'));
  fixture.write(path.join(port, 'launcher_settings.json'), JSON.stringify({ game_dir_u1: games.u1, game_dir_u2: games.u2, game_dir_u3: games.u3 }));
  const records = ps4Recomp.scan(port);
  assert.equal(records.length, 3);
  for (const record of records) {
    assert.ok(record.data.progressDirs.includes(path.join(port, 'user')), 'the trophy logs are read from <user>/trophy');
    assert.match(record.data.npcommid, /^NPWR\d{5}_00$/);
  }
});

test('under Wine, the launcher settings of the prefix name the game folders by their Windows paths', LINUX_ONLY, () =>
  withWinePrefix(({ appData: prefixAppData, driveC, write }) => {
    const base = path.join(driveC, 'Games');
    const { port } = reportedGames(base);
    write(path.join(prefixAppData, 'uncharted-launcher', 'settings.json'), JSON.stringify({
      game_dir_u1: 'C:\\Games\\Uncharted - Drakes Fortune\\Game',
      game_dir_u2: 'C:\\Games\\Uncharted 2 - Among Thieves\\game',
      game_dir_u3: 'C:\\Games\\Uncharted 3 - Drakes Deception\\game',
    }));
    write(path.join(port, 'user', 'trophy', `${NP_IDS.u1}.log`), REPORTED_LOG);
    const records = ps4Recomp.scan(port);
    forgetJournals(records);
    assert.deepEqual(records.map((r) => r.appid), Object.values(NP_IDS).map((id) => `ps4recomp-${id}`));
    assert.equal(ps4Recomp.getAchievements(records[0].data).length, 3);
  }));
