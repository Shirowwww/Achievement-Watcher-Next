'use strict';

/*
  A native port on a shadPS4 fork, as GR2port lays it out (junminlee2004/GR2port: path_util.cpp,
  ExtractTrophies in GR2port.cpp, ApplyUnlockToXmlFile in np_trophy.cpp): the program and the dump
  beside it, and a user folder whose trophy/ holds the extracted list (<NPWR>/Xml, Icons) and the
  player's progress, a copy of TROPCONF.XML beside it (<NPWR>.xml) where pugixml adds
  unlockstate="true" timestamp="<unix seconds>" to an unlocked trophy.
*/

const fs = require('node:fs');
const path = require('node:path');
const { peBytes } = require('./fakePe.js');

const NPCOMMID = 'NPWR10944_00';
const TITLE = 'Gravity Rush 2';
const PROGRAM = 'Gravity Rush 2™.exe';
const TROPHIES = [
  { id: '000', ttype: 'P', pid: '-1', name: 'Queen of Gravity', detail: 'Collect every trophy' },
  { id: '001', ttype: 'B', pid: '000', name: 'Fall Into a New World', detail: 'Clear the first episode' },
  { id: '002', ttype: 'S', pid: '000', name: 'Dusty Returns', detail: 'Meet Dusty again' },
];
// What RecompLauncher's install holds at its top (the release's recomplauncher.json).
const MANIFEST = { format: 1, repo: 'junminlee2004/GR2port', name: 'GR2port', start: { program: [PROGRAM, 'Gravity Rush 2™.AppImage'], args: ['--game', '{game}'] } };

function put(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

const trophyTag = (trophy, unlocked) => {
  const state = unlocked[trophy.id] ? ` unlockstate="true" timestamp="${unlocked[trophy.id]}"` : '';
  return `<trophy id="${trophy.id}" hidden="no" ttype="${trophy.ttype}" pid="${trophy.pid}"${state}><name>${trophy.name}</name><detail>${trophy.detail}</detail></trophy>`;
};

const trophyConf = (unlocked = {}) =>
  `<?xml version="1.0"?>\n<trophyconf version="1.1" policy="large"><npcommid>${NPCOMMID}</npcommid><trophyset-version>01.00</trophyset-version><title-name>${TITLE}</title-name>${TROPHIES.map((trophy) => trophyTag(trophy, unlocked)).join('')}</trophyconf>\n`;

// The list extracted into <user>/trophy/<NPWR> and the progress copy, `unlocked` as { '001': unix seconds }.
function writeUserFolder(userDir, unlocked = {}) {
  const trophyDir = path.join(userDir, 'trophy', NPCOMMID);
  put(path.join(trophyDir, 'Xml', 'TROPCONF.XML'), trophyConf());
  put(path.join(trophyDir, 'Xml', 'TROP.XML'), trophyConf());
  put(path.join(trophyDir, 'Xml', 'TROP_01.XML'), trophyConf());
  for (const trophy of TROPHIES) put(path.join(trophyDir, 'Icons', `TROP${trophy.id}.PNG`), 'png');
  put(path.join(trophyDir, 'Icons', 'ICON0.PNG'), 'png');
  const statePath = put(path.join(userDir, 'trophy', `${NPCOMMID}.xml`), trophyConf(unlocked));
  for (const folder of ['log', 'shader', 'data', 'cache', 'savedata']) fs.mkdirSync(path.join(userDir, folder), { recursive: true });
  return { trophyDir, statePath };
}

// The port's install: program, manifest, dump, and its portable user folder unless `userDir` moves it.
function makePort(root, { unlocked = {}, userDir = path.join(root, 'userdata') } = {}) {
  put(path.join(root, PROGRAM), peBytes(2 * 1024 * 1024));
  put(path.join(root, 'recomplauncher.json'), JSON.stringify(MANIFEST, null, 2));
  put(path.join(root, '_CUSA04934+patch_1.11', 'CUSA04934', 'sce_sys', 'param.sfo'), 'PSF CUSA04934');
  put(path.join(root, '_CUSA04934+patch_1.11', 'CUSA04934', 'eboot.bin'), 'elf');
  return { root, exe: path.join(root, PROGRAM), userDir, ...writeUserFolder(userDir, unlocked) };
}

// An unlock as the port saves it: the whole progress file rewritten with the attributes added.
function unlock(statePath, unlocked) {
  fs.writeFileSync(statePath, trophyConf(unlocked));
}

module.exports = { NPCOMMID, TITLE, PROGRAM, TROPHIES, MANIFEST, makePort, writeUserFolder, unlock };
