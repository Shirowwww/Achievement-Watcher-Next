'use strict';

/*
  PC ports and recompilations that keep no achievements AW can read, known by their own program and
  a file only they ship. A game folder holding one is listed under the game's title and console, with
  its playtime, instead of under its folder name. Ports with an unlock file of their own belong to
  recompPortTable.js. `exeDirs` are the folders the program may sit in, the game's own first.
*/

const path = require('path');
const { portConsoleFamily } = require(path.join(__dirname, '..', 'util', 'sourceIdentity.js'));

const KNOWN_PORTS = Object.freeze([
  // Team MagicBean's recompilation of the Switch 2 remake: a launcher at the top, the game in bin.
  {
    key: 'longshot',
    title: 'The Legend of Zelda: Ocarina of Time',
    console: 'Nintendo Switch 2',
    exe: /^longshot(?:\.exe)?$/i,
    marker: /^longshot_version\.txt$/i,
    exeDirs: ['bin', ''],
  },
  // Harbour Masters' ports: the program beside the asset archive the release itself ships.
  { key: 'soh', title: 'The Legend of Zelda: Ocarina of Time', console: 'Nintendo 64', exe: /^soh(?:\.exe|\.appimage|\.elf)?$/i, marker: /^soh\.o[t2]r$/i },
  { key: '2ship', title: "The Legend of Zelda: Majora's Mask", console: 'Nintendo 64', exe: /^(?:2ship\.exe|2s2h(?:\.appimage|\.elf)?)$/i, marker: /^2ship\.o2r$/i },
  { key: 'starship', title: 'Star Fox 64', console: 'Nintendo 64', exe: /^starship(?:\.exe|\.appimage)?$/i, marker: /^starship\.o2r$/i },
  { key: 'spaghettikart', title: 'Mario Kart 64', console: 'Nintendo 64', exe: /^spaghettify(?:\.exe|\.appimage)?$/i, marker: /^spaghetti\.o2r$/i },
  // N64: Recompiled's own name is the game's, so the program alone says what it is.
  { key: 'zelda64recomp', title: "The Legend of Zelda: Majora's Mask", console: 'Nintendo 64', exe: /^Zelda64Recompiled(?:\.exe|\.appimage)?$/i, marker: null },
]);

const filesOf = (entries) => (entries || []).filter((entry) => entry.isFile());

/*
  The known port `dir` is the folder of, or null. `readdir(dir)` gives Dirent[] or null (the scan's
  listing memo); only the folder and the port's own program folders are listed.
*/
function knownPortIn(dir, readdir) {
  if (!dir || typeof readdir !== 'function') return null;
  const files = filesOf(readdir(dir));
  for (const port of KNOWN_PORTS) {
    if (port.marker && !files.some((entry) => port.marker.test(entry.name))) continue;
    for (const sub of port.exeDirs || ['']) {
      const listed = sub ? filesOf(readdir(path.join(dir, sub))) : files;
      const program = listed.find((entry) => port.exe.test(entry.name));
      if (program) {
        return { key: port.key, title: port.title, console: port.console, platform: portConsoleFamily(port.console), exe: path.join(dir, sub, program.name) };
      }
    }
  }
  return null;
}

module.exports = { KNOWN_PORTS, knownPortIn };
