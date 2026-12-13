'use strict';

/*
  Read-only readiness checks on a Steam emulator setup: the game program must sit in the folder AW
  Next checks, and the steam_api dll the game loads must be there, whole, and of the game's own
  bitness. Adapted from the readiness checks of PSerban93/Achievements' Achievement Enabler. Names
  and headers only (pe.js), never a recursive walk: the folders looked at are the exe's, the ones
  the scan found the emulator dll in, and nothing else.
*/

const fs = require('fs');
const path = require('path');
const pe = require('./pe.js');
const { pathKey } = require('./winHosts.js');

const STEAM_API = { x64: 'steam_api64.dll', x86: 'steam_api.dll' };
const ARCH_OF_NAME = { 'steam_api64.dll': 'x64', 'steam_api.dll': 'x86' };
const BITS = { x64: 64, x86: 32 };

function isFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

function isInside(file, dir) {
  const relative = path.relative(pathKey(dir), pathKey(file));
  return !!relative && relative.split(path.sep)[0] !== '..' && !path.isAbsolute(relative);
}

function names(dir) {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

// true: starts with "MZ"; false: it does not; null: cannot be read right now (locked), so no verdict.
function startsLikeProgram(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const head = Buffer.alloc(2);
    return fs.readSync(fd, head, 0, 2, 0) === 2 && head.toString('latin1') === 'MZ';
  } catch {
    return null;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* ignore */
      }
    }
  }
}

// One finding per steam_api dll that cannot be loaded: empty, not a Windows library, or of the other bitness.
function dllFindings(dir) {
  const out = [];
  for (const name of names(dir)) {
    const expected = ARCH_OF_NAME[name.toLowerCase()];
    if (!expected) continue;
    const file = path.join(dir, name);
    let size = -1;
    try {
      size = fs.statSync(file).size;
    } catch {
      continue;
    }
    if (size === 0 || startsLikeProgram(file) === false) {
      out.push({ code: 'dll-damaged', file: name, dir });
      continue;
    }
    const found = pe.exeArch(file);
    if (found && found !== expected) out.push({ code: 'dll-bitness', file: name, dir, found: BITS[found], wanted: BITS[expected] });
  }
  return out;
}

// The dll an exe imports statically for its own bitness, as { arch, wanted } or null.
function importedSteamApi(exe) {
  const arch = pe.exeArch(exe);
  const wanted = STEAM_API[arch];
  if (!wanted || !pe.readImportNames(exe).some((name) => name.toLowerCase() === wanted)) return null;
  return { arch, wanted };
}

/*
  gameDir: the folder AW Next checks. exe: the configured program, only when it exists. dllDirs: where
  the scan found the emulator dll. layoutDirs: folders an engine loads steam_api from instead of the
  exe's (Unreal, Unity, Electron). proxied: the release loads GBE through a proxy dll and keeps
  Valve's steam_api, so the exe-side dll says nothing.
*/
function inspect({ gameDir = '', exe = '', dllDirs = [], layoutDirs = [], proxied = false } = {}) {
  const findings = [];
  const exeDir = exe && isFile(exe) ? path.dirname(exe) : '';
  if (exeDir && gameDir && !isInside(exe, gameDir)) findings.push({ code: 'exe-outside', dir: gameDir, exe: path.basename(exe) });

  const seen = new Set();
  for (const dir of [exeDir, ...dllDirs]) {
    if (!dir || seen.has(pathKey(dir))) continue;
    seen.add(pathKey(dir));
    findings.push(...dllFindings(dir));
  }

  const imported = exeDir && !proxied && layoutDirs.length === 0 ? importedSteamApi(exe) : null;
  if (imported) {
    const here = names(exeDir).map((name) => name.toLowerCase());
    if (!here.includes(imported.wanted)) {
      const otherArch = imported.arch === 'x64' ? 'x86' : 'x64';
      const other = STEAM_API[otherArch];
      findings.push(
        here.includes(other)
          ? { code: 'dll-other-arch', file: other, wanted: imported.wanted, dir: exeDir, bits: BITS[imported.arch], otherBits: BITS[otherArch] }
          : { code: 'dll-not-beside-exe', wanted: imported.wanted, dir: exeDir }
      );
    }
  }
  return findings;
}

module.exports = { inspect };
