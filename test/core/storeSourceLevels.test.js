'use strict';

/*
  The store rows of Settings > Sources share one scale (util/sourceLevels.js): the same levels in
  the same order and words, in Settings and in the first-run guide, each under the value its source
  already stored. Ubisoft moved from on/off to that scale; nobody's saved choice may change meaning.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const settings = require('../../app/settings.js');
const { STORE_LEVELS, levelLabels, ubisoftLevel } = require('../../app/util/sourceLevels.js');

const APP = path.join(__dirname, '..', '..', 'app');
const html = fs.readFileSync(path.join(APP, 'view', 'app.html'), 'utf8');
const LEVEL_ORDER = ['none', 'installed', 'played', 'owned', 'playedConsoles'];

function writeOptions(sourceLines) {
  const userData = makeTempDir('aw-store-levels-');
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'cfg', 'options.ini'), `[achievement]\nlang=english\n[achievement_source]\n${sourceLines}\n`, 'utf8');
  settings.setUserDataPath(userData);
}

function optionValues(selectId) {
  const match = new RegExp(`<select[^>]*id="${selectId}"[^>]*>([\\s\\S]*?)</select>`).exec(html);
  assert.ok(match, `${selectId} is in app.html`);
  return [...match[1].matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]);
}

test('Ubisoft’s old switch reads as the level that lists the same games', () => {
  for (const [stored, level] of [
    [true, 3],
    ['true', 3],
    [false, 0],
    ['false', 0],
    ['0', 0],
    ['1', 1],
    [2, 2],
    ['3', 3],
    ['junk', 3],
    ['', 3],
    [undefined, 3],
    ['7', 3],
  ]) {
    assert.equal(ubisoftLevel(stored), level, `stored ${JSON.stringify(stored)}`);
  }
});

test('options.ini: Ubisoft on becomes Owned, off stays off, and a level survives a save and a read', async () => {
  writeOptions('ubisoftOfficial=true');
  assert.equal(settings.load().achievement_source.ubisoftOfficial, 3);
  writeOptions('ubisoftOfficial=false');
  assert.equal(settings.load().achievement_source.ubisoftOfficial, 0);
  writeOptions('');
  assert.equal(settings.load().achievement_source.ubisoftOfficial, 3, 'a fresh profile lists what it always did');

  for (const level of [0, 1, 2, 3]) {
    writeOptions('ubisoftOfficial=true');
    const options = settings.load();
    // What the Settings sweep writes: the select's value, a string.
    options.achievement_source.ubisoftOfficial = String(level);
    await settings.save(options);
    assert.equal(settings.load().achievement_source.ubisoftOfficial, level, `level ${level} after save and read`);
  }
});

test('options.ini: the other store rows keep their stored values as they were', async () => {
  writeOptions('legitSteam=1\nepicOfficial=1\nea=1\ngogOfficial=3\nxboxPc=3\nrockstarOfficial=false\npsnLibrary=false');
  const options = settings.load();
  await settings.save(options);
  const sources = settings.load().achievement_source;
  assert.equal(String(sources.legitSteam), '1');
  assert.equal(String(sources.epicOfficial), '1');
  assert.equal(String(sources.ea), '1');
  assert.equal(String(sources.gogOfficial), '3');
  assert.equal(String(sources.xboxPc), '3');
  assert.equal(sources.rockstarOfficial, false);
  assert.equal(sources.psnLibrary, false);
});

test('every store row lists its levels in the shared order, in Settings and in the first-run guide', () => {
  for (const [key, levels] of Object.entries(STORE_LEVELS)) {
    const ranks = levels.map(([, level]) => LEVEL_ORDER.indexOf(level));
    assert.deepEqual([...ranks].sort((a, b) => a - b), ranks, `${key}: None, Installed, Played, Owned order`);
    const values = levels.map(([value]) => value);
    assert.deepEqual(optionValues(`option_${key}`), values, `Settings select of ${key}`);
    // The guide offered Xbox without its consoles level, and EA as on/off: a saved 3 or 1 had no
    // option to show as and was written back as something else.
    assert.deepEqual(optionValues(`onboard-src-${key}`), values, `first-run guide select of ${key}`);
  }
});

test('the guide stores the numbered levels as numbers and every saved value shows as itself', () => {
  const onboarding = fs.readFileSync(path.join(APP, 'ui', 'onboarding.js'), 'utf8');
  for (const [key, levels] of Object.entries(STORE_LEVELS)) {
    const numbered = levels.every(([value]) => /^\d$/.test(value));
    const row = new RegExp(`\\{ key: '${key}'(, tri: true)?, fallback: ([^ }]+) \\}`).exec(onboarding);
    assert.ok(row, `${key} is a guide row`);
    assert.equal(!!row[1], numbered, `${key} ${numbered ? 'stores a level' : 'stores a switch'}`);
    assert.ok(levels.some(([value]) => value === String(row[2]).replace(/'/g, '')), `${key}: its fallback ${row[2]} is one of its options`);
  }
});

test('every language names every level', () => {
  const dir = path.join(APP, 'locale', 'lang');
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.json'))) {
    const source = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')).settings.source;
    const labels = levelLabels(source);
    for (const level of LEVEL_ORDER) assert.ok(labels[level] && labels[level].trim(), `${file}: ${level}`);
    assert.ok(source.xboxPc.value.playedConsoles, `${file}: Xbox's consoles level has its own words`);
    assert.doesNotMatch(source.ubisoftOfficial.description, /Ubisoft Connect/, `${file}: the row says Ubisoft`);
  }
  assert.match(html, /<span>Ubisoft<\/span><i class="fas fa-shield-alt source-official-badge"/);
});
