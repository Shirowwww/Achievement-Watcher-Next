'use strict';

// With a profile name outside the ANSI code page, SaveType 0 made UPLAY_Start throw after one log
// line and the UTF-8 AchSavePath reached the loader as mojibake (replayed on AW's own R1 loader).

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const WINDOWS_ONLY = process.platform === 'win32' ? false : 'Windows-only';
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-uplay-ansi-'));
const profile = path.join(root, 'Радивој');
const SHORT_PROFILE = path.join(root, 'D0A0~1');
process.env.APPDATA = path.join(profile, 'AppData', 'Roaming');
fs.mkdirSync(process.env.APPDATA, { recursive: true });

const uplayR2 = require('../../app/parser/uplayR2.js');
const ansiPath = require('../../app/util/ansiPath.js');
const { parseIni, readIniSectionValues } = require('../../app/util/emuIni.js');

test.after(() => fs.rmSync(root, { recursive: true, force: true }));

const FULL_CAPS = { supportsAchievements: true, supportsAchRedirect: true, supportsAchKeyPrefix: true };
const shortNames = (existing) => existing.replace(profile, SHORT_PROFILE);

function gameDir(t) {
  const dir = fs.mkdtempSync(path.join(root, 'game-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function withResolver(t, resolver) {
  const previous = ansiPath.setShortPathResolver(resolver);
  t.after(() => ansiPath.setShortPathResolver(previous));
}

function planned(dir, flavour = 'r1') {
  const plan = uplayR2.planSettingsConfig({ dir, steamAppid: 812140, prefix: '', capabilities: FULL_CAPS, flavour });
  const iniName = flavour === 'r1' ? 'upc_r1.ini' : 'upc_r2.ini';
  const entry = plan.files.find((file) => path.basename(file.file) === iniName);
  return { text: entry.next, values: readIniSectionValues(parseIni(entry.next), flavour === 'r1' ? 'Uplay' : 'Settings') };
}

test('a profile path outside ASCII reaches the R1 loader in short form, save folder included', { skip: WINDOWS_ONLY }, (t) => {
  withResolver(t, shortNames);

  const { text, values } = planned(gameDir(t));

  assert.match(text, /^[\x09\x0a\x0d\x20-\x7e]*$/, 'every byte reads the same in any ANSI code page');
  assert.equal(values.achsavepath, path.join(SHORT_PROFILE, 'AppData', 'Roaming', 'GSE Saves', '812140'));
  assert.equal(values.savetype, '2', 'SaveType 0 would have the loader ask SHGetFolderPathA');
  assert.equal(values.savepath, path.join(SHORT_PROFILE, 'AppData', 'Roaming', 'R1 UplayEmu Saves'));
});

test('the R2 loader gets its own save root the same way', { skip: WINDOWS_ONLY }, (t) => {
  withResolver(t, shortNames);

  const { values } = planned(gameDir(t), 'r2');

  assert.equal(values.savetype, '2');
  assert.equal(values.savepath, path.join(SHORT_PROFILE, 'AppData', 'Roaming', 'Goldberg UplayEmu Saves'));
});

test("a release's own save folder is kept", { skip: WINDOWS_ONLY }, (t) => {
  withResolver(t, shortNames);
  const dir = gameDir(t);
  fs.writeFileSync(path.join(dir, 'uplay_r1_loader.ini'), '[Uplay]\nTickedId = DenuvOwO\nSaveType = 1\nSavePath = SAVES\n');

  const { values } = planned(dir);

  assert.equal(values.savetype, '1');
  assert.equal(values.savepath, 'SAVES');
});

function fakePe(text) {
  const buffer = Buffer.alloc(4096);
  buffer.writeUInt16LE(0x5a4d, 0);
  buffer.writeUInt32LE(0x80, 0x3c);
  buffer.writeUInt32LE(0x00004550, 0x80);
  buffer.writeUInt16LE(0x8664, 0x84);
  Buffer.from(`\0${text}\0`, 'latin1').copy(buffer, 0x200);
  return buffer;
}

test('the whole R1 repair passes its own validation with the short redirect', { skip: WINDOWS_ONLY }, (t) => {
  withResolver(t, shortNames);
  const installer = require('../../app/parser/uplayR2Installer.js');
  uplayR2.setUserDataPath(path.join(root, 'userData'));
  const dir = path.join(gameDir(t), "Assassin's Creed - Odyssey");
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, 'ACOdyssey.exe'), fakePe('uplay_r1_loader64.dll'));
  fs.writeFileSync(path.join(dir, 'uplay_r1_loader64.dll'), fakePe('UPLAY_Start'));
  fs.writeFileSync(path.join(dir, 'EMPRESS.dll'), 'x');
  const resources = path.join(__dirname, '..', '..', 'app', 'resources', 'uplayR1');
  const dlls = { files: Object.fromEntries(installer.loaderNamesFor('r1').map((name) => [name, path.join(resources, name)])) };
  const loaderPaths = [path.join(dir, 'uplay_r1_loader64.dll')];
  const installPlan = installer.planInstall({ gameDir: dir, dlls, loaderPaths, trustedInstall: installer.canAdoptInstall({ gameDir: dir }) });
  const schema = { achievement: { list: ['001', '002'].map((name) => ({ name, displayName: name, description: '' })) } };

  const result = installer.repairInstallation({ gameDir: dir, installPlan, loaderPaths, steamAppid: '812140', uplayId: '5059', schema, prefix: '' });

  assert.ok(result.validation.every((entry) => entry.ok), JSON.stringify(result.validation));
  assert.match(fs.readFileSync(path.join(dir, 'upc_r1.ini'), 'utf8'), /^SaveType = 2$/m);
});

test('without an ASCII short name the setup is refused instead of written', { skip: WINDOWS_ONLY }, (t) => {
  withResolver(t, (existing) => existing);

  assert.throws(() => planned(gameDir(t)), /cannot reach/);
});

test('an ASCII path never goes through the resolver', { skip: WINDOWS_ONLY }, (t) => {
  withResolver(t, () => assert.fail('resolver called'));

  assert.equal(ansiPath.ansiReadablePath('C:\\Users\\Ivan\\AppData\\Roaming'), 'C:\\Users\\Ivan\\AppData\\Roaming');
});

test('cmd finds the real short name of a folder outside ASCII when the volume keeps 8.3 names', { skip: WINDOWS_ONLY }, (t) => {
  const readable = ansiPath.ansiReadablePath(path.join(profile, 'AppData', 'Roaming', 'GSE Saves', '812140'));
  if (!readable) return t.skip('8.3 names are off on this volume');

  assert.ok(ansiPath.isAnsiSafe(readable), readable);
  assert.equal(fs.realpathSync.native(path.dirname(path.dirname(readable))), fs.realpathSync.native(process.env.APPDATA));
});
