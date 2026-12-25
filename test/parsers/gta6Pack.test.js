'use strict';

/*
  The packs and pictures a player adds to the SumoNoir achievements mod, laid out as its README and
  src/pack.rs describe, on synthetic files.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const envRoot = makeTempDir('aw-gta6-pack-');
process.env.AW_USER_DATA = path.join(envRoot, 'userData');
for (const name of ['XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[name];
process.env.USERPROFILE = process.env.HOME = envRoot;
process.env.APPDATA = path.join(envRoot, 'AppData', 'Roaming');
process.env.LOCALAPPDATA = path.join(envRoot, 'AppData', 'Local');

const meritline = require('../../app/parser/meritline.js');
const schema = require('../../app/assets/meritline.json');
meritline.setDataRoot(process.env.AW_USER_DATA);

const { hostPath, listHosts } = require('../../app/util/winHosts.js');
const LOCAL = hostPath(listHosts()[0], 'LOCALAPPDATA');
const progressDir = path.join(LOCAL, 'larp', 'achievements');
const larp = path.join(envRoot, 'Games', 'Larp', 'bin');
const data = { exe: path.join(larp, 'larp.exe') };

function write(file, content = '') {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

const listIn = async (lang, record = data) => new Map((await meritline.getGameData(record, lang)).achievement.list.map((entry) => [entry.name, entry]));
const bundled = (id, lang = 'english') => schema.text[lang][Number(id) - 1];

test.beforeEach((t) => {
  for (const dir of [LOCAL, path.join(envRoot, 'Games')]) fs.rmSync(dir, { recursive: true, force: true });
  const real = global.fetch;
  global.fetch = async () => ({ ok: false, status: 503 });
  t.after(() => {
    global.fetch = real;
  });
});
test.after(() => fs.rmSync(envRoot, { recursive: true, force: true }));

test('without a pack the bundled list stands', async () => {
  const list = await listIn('french');
  assert.equal(list.size, 54);
  assert.deepEqual([list.get('2').displayName, list.get('2').hidden], [bundled(2, 'french')[0], 0]);
  assert.deepEqual(meritline.packFiles(data), []);
});

test("a pack beside the mod: its names in the player's language, then English, then the bundled text", async () => {
  const pack = path.join(larp, 'mods', 'achievements');
  write(path.join(pack, 'list.tsv'), '# id\thidden\n1\t1\n2\t0\n');
  write(path.join(pack, 'names.en.tsv'), '\uFEFF1\tMine\tMy text\r\n2\tSecond\tMy second\r\n');
  write(path.join(pack, 'names.fr.tsv'), Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('1\tÀ moi\tMon texte\n', 'utf16le')]));
  const picture = write(path.join(pack, 'icons', '1.webp'), 'x');

  const list = await listIn('french');
  assert.deepEqual([list.get('1').displayName, list.get('1').description, list.get('1').hidden], ['À moi', 'Mon texte', 1], 'UTF-16 from Notepad read');
  assert.deepEqual([list.get('2').displayName, list.get('2').hidden], ['Second', 0]);
  assert.equal(list.get('3').displayName, bundled(3, 'french')[0], 'a partial pack leaves the rest alone');
  assert.ok(list.get('1').icon.endsWith(picture.replace(/\\/g, '/')));
  assert.equal(list.get('1').rarityName, bundled(1)[0], 'rarity still matches the public list');
  assert.ok(meritline.packFiles(data).includes(path.join(pack, 'names.fr.tsv')), 'a change to it refreshes the card');
});

test("the player's own pictures win over the pack in the progress folder", async () => {
  write(path.join(progressDir, 'pack', 'list.tsv'), '5\t0\n6\t0\n');
  write(path.join(progressDir, 'pack', 'names.en.tsv'), '5\tFive\tText\n');
  write(path.join(progressDir, 'pack', 'icons', '5.png'), 'pack');
  write(path.join(progressDir, 'pack', 'icons', '6.jpg'), 'pack');
  const own = write(path.join(progressDir, 'icons', '5.png'), 'own');
  const list = await listIn('english', null);
  assert.equal(list.get('5').displayName, 'Five');
  assert.ok(list.get('5').icon.endsWith(own.replace(/\\/g, '/')));
  assert.ok(list.get('6').icon.endsWith('pack/icons/6.jpg'));
});

test("Meritline reads no pack: a folder beside its DLL is not taken for one", async () => {
  write(path.join(larp, 'mods', 'Achievements.dll'), 'MZ VICTORY_ACH_DIR');
  write(path.join(larp, 'mods', 'achievements', 'list.tsv'), '1\t1\n');
  write(path.join(larp, 'mods', 'achievements', 'names.en.tsv'), '1\tMine\tMy text\n');
  assert.equal((await listIn('english')).get('1').displayName, bundled(1)[0]);
});
