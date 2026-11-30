'use strict';

/*
  Synthetic PS5 ports, laid out as their sources write them: an AnyPS5 run folder (app0, libs, the
  _trophy unlock files), a RecompLauncher install around one, and a KytyPS5 build named by
  dspc-game.json. The game's trophy2 package comes from the KytyPS5 fixture.
*/

const fs = require('fs');
const path = require('path');
const kyty = require('./kytyps5.js');

const TITLE_ID = kyty.TITLE_ID;
const APPID = `ps5recomp-${TITLE_ID}`;
// The user id AnyPS5 prints in its own trophy lines.
const USER_ID = 268435456;

function write(file, body) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, body);
}

// unlocks: { [trophyId]: unixSeconds }, one "<id> <tick>" line each, as TrophyStore writes them.
function writeUnlocks(runDir, unlocks, { user = USER_ID, label = 0 } = {}) {
  const lines = Object.entries(unlocks).map(([id, seconds]) => `${id} ${kyty.unixToTick(seconds)}\n`);
  write(path.join(runDir, '_trophy', `${user}_${label}.txt`), lines.join(''));
}

// The folder an AnyPS5 port runs in: its program, its system libraries and the game as app0.
function makeRun(runDir, { unlocks = null, withModule = true, withGame = true, exe = 'AstroPlayroom.exe' } = {}) {
  write(path.join(runDir, exe), 'MZ');
  if (withModule) write(path.join(runDir, 'libs', 'libSceNpTrophy2.prx'), 'ELF');
  if (withGame) kyty.makeGame(runDir, { folder: 'app0' });
  else fs.mkdirSync(path.join(runDir, 'app0'), { recursive: true });
  if (unlocks) writeUnlocks(runDir, unlocks);
  return runDir;
}

// PlayroomNative installed by hand: the launcher at the top, the game in Output\anykyty.
function makePlayroom(root, options = {}) {
  write(path.join(root, 'PlayroomNative.exe'), 'MZ');
  return makeRun(path.join(root, 'Output', 'anykyty'), options);
}

// AstroHybrid installed by RecompLauncher: the dump stays where the player keeps it.
function makeLauncherInstall(install, dumpRoot, { unlocks = null } = {}) {
  const dump = kyty.makeGame(dumpRoot, { folder: 'PPSA01325-dump' });
  write(
    path.join(install, 'recomplauncher.json'),
    JSON.stringify({
      format: 1,
      name: 'Astro Bot (AstroHybrid)',
      game: { kind: 'folder', check: { file: 'eboot.bin' } },
      config: [{ id: 'main', format: 'json', file: [{ path: '{install}/Build/astrohybrid-settings.json' }], game_path: 'gameDumpPath' }],
      folders: { game: [{ path: '{install}/Build/RunHybrid' }] },
    })
  );
  write(path.join(install, 'Build', 'astrohybrid-settings.json'), JSON.stringify({ gameDumpPath: dump }));
  const run = makeRun(path.join(install, 'Build', 'RunHybrid'), { unlocks, withGame: false, exe: 'AstroBot.exe' });
  return { run, dump };
}

// Demon's Souls PC: a KytyPS5 build in Build\Engine, its dump named by dspc-game.json.
function makeKytyPort(install, dumpRoot, { unlocks = { 1000: { 1: 1700000000 } } } = {}) {
  const dump = kyty.makeGame(dumpRoot, { folder: 'PPSA01325-dump' });
  const engine = path.join(install, 'Build', 'Engine');
  write(path.join(engine, 'kyty_emulator.exe'), 'MZ_Trophies');
  write(path.join(engine, 'dspc-game.json'), JSON.stringify({ TitleId: TITLE_ID, Version: '01.007.000', Dump: dump }));
  if (unlocks) kyty.writeUnlocks(engine, TITLE_ID, unlocks);
  return { engine, dump };
}

module.exports = { TITLE_ID, APPID, USER_ID, TROPHIES: kyty.TROPHIES, write, writeUnlocks, makeRun, makePlayroom, makeLauncherInstall, makeKytyPort, unixToTick: kyty.unixToTick };
