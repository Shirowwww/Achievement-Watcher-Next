'use strict';

/*
  Every Goldberg/GSE build reads its configuration from a steam_settings folder and carries that
  string in the binary; no Valve steam_api dll does. It is the one certain, offline answer to "is
  this dll an emulator or the original?" - which decides whether a steam_api dll found on disk is
  evidence of a setup at all, and whether steam_interfaces.txt may be generated from it.
*/

const fs = require('fs');

const EMULATOR_DLL_MARKER = Buffer.from('steam_settings', 'ascii');

// One scan asks about the same dll several times (discovery, the repair diagnosis, the health
// report), and each answer read the whole file. Remembered per path, as long as size and date hold.
const dllVerdicts = new Map();
const MAX_DLL_VERDICTS = 4096;

function isEmulatorDll(file) {
  try {
    const stat = fs.statSync(file);
    const signature = `${stat.size}:${stat.mtimeMs}`;
    const known = dllVerdicts.get(file);
    if (known && known.signature === signature) return known.emulator;
    const emulator = fs.readFileSync(file).includes(EMULATOR_DLL_MARKER);
    if (dllVerdicts.size >= MAX_DLL_VERDICTS) dllVerdicts.clear();
    dllVerdicts.set(file, { signature, emulator });
    return emulator;
  } catch {
    return false;
  }
}

module.exports = { EMULATOR_DLL_MARKER, isEmulatorDll };
