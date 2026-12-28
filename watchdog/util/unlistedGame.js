'use strict';

/*
  Is a game running that the playtime monitor does not know? Asked once, when the overlay shortcut
  finds no tracked game: the app then says this game has no achievements instead of showing another
  one. Windows: the program in front fills the screen and is not from a folder of ordinary programs.
  Linux: a process Steam or umu launched for an appid. A game in a window on Windows, or one started
  outside Steam and umu on Linux, gives no sign and still reads as "no game".
*/

const FULLSCREEN_GAME_STATES = ['QUNS_BUSY', 'QUNS_RUNNING_D3D_FULL_SCREEN'];
// Stores install games below folders that otherwise hold ordinary programs.
const STORE_GAMES = /[\\/](steamapps[\\/]common|epic games|gog galaxy[\\/]games|ubisoft game launcher[\\/]games|ea games)[\\/]/i;
// Which game an emulator runs is not known here, so it cannot be said to have no achievements.
const EMULATOR =
  /^(rpcs3|shadps4|kyty|xenia|ryujinx|eden|citron|sudachi|suyu|yuzu|retroarch|pcsx2|duckstation|ppsspp|dolphin|cemu|vita3k|mgba|melonds|flycast|azahar|citra|lime3ds|emuhawk|project64|snes9x|mesen)/i;

const baseName = (file) => String(file).split(/[\\/]/).pop();

/** @param {{ isMuted: (file: string) => boolean, isOtherProgram: (name: string, file: string) => boolean }} rules */
function isGameProgram(file, { isMuted, isOtherProgram }) {
  const name = baseName(file);
  if (EMULATOR.test(name) || isOtherProgram(name, file)) return false;
  return STORE_GAMES.test(file) || !isMuted(file);
}

function foregroundPid() {
  const koffi = require('koffi');
  const user32 = koffi.load('user32.dll');
  const window = user32.func('void* __stdcall GetForegroundWindow()')();
  if (!window) return 0;
  const pid = [0];
  user32.func('uint32_t __stdcall GetWindowThreadProcessId(void* window, _Out_ uint32_t* pid)')(window, pid);
  return Number(pid[0]) || 0;
}

/**
 * @param {{
 *   fullscreenState: () => Promise<string | null>,
 *   processPath: (pid: number) => string,
 *   launchedGames: () => Promise<string[]>,
 *   isMuted: (file: string) => boolean,
 *   isOtherProgram: (name: string, file: string) => boolean,
 *   inFront?: () => number,
 *   platform?: string,
 *   log?: (line: string) => void,
 * }} deps `launchedGames` gives the program paths Steam or umu started as games.
 */
function createUnlistedGameCheck({ fullscreenState, processPath, launchedGames, isMuted, isOtherProgram, inFront = foregroundPid, platform = process.platform, log = () => {} }) {
  const rules = { isMuted, isOtherProgram };

  async function onWindows() {
    const state = await fullscreenState();
    if (!FULLSCREEN_GAME_STATES.includes(state)) return false;
    const file = processPath(inFront());
    // An anti-cheat can hide the path; Direct3D owning the screen still says a game.
    return file ? isGameProgram(file, rules) : state === 'QUNS_RUNNING_D3D_FULL_SCREEN';
  }

  return async function isRunning() {
    try {
      if (platform === 'win32') return await onWindows();
      return platform === 'linux' && (await launchedGames()).some((file) => isGameProgram(file, rules));
    } catch (err) {
      log(`[overlay] could not tell whether a game is running: ${err.message || err}`);
      return false;
    }
  };
}

module.exports = { createUnlistedGameCheck };
