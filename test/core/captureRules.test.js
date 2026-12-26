'use strict';

// Which unlocks are captured by rarity, and the warning once the captures outgrow the chosen size.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const app = path.join(__dirname, '..', '..', 'app');
const { normalize, normalizeTiers, capturesFor, GIGABYTE } = require(path.join(app, 'util', 'captureRules.js'));
const { gradingFrom } = require(path.join(app, 'util', 'rarityTiers.js'));
const { capturesSize } = require(path.join(app, 'util', 'captureIndex.js'));
const { createCaptureStorage } = require(path.join(app, 'electron', 'captureStorage.js'));

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-captures-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('every unlock is captured until rarities are chosen, and no warning is set', () => {
  assert.deepEqual(normalize({}), { screenshotTiers: '', clipTiers: '', sizeWarnGb: 0 });
  assert.deepEqual(capturesFor({ rarityPercent: 80 }, {}), { screenshot: true, clip: true });
  assert.equal(normalizeTiers('gold, bronze,junk'), 'bronze,gold');
  assert.equal(normalizeTiers('common,bronze,silver,gold,platinum'), '', 'all of them is every unlock');
  assert.equal(normalize({ sizeWarnGb: '20' }).sizeWarnGb, 20);
  assert.equal(normalize({ sizeWarnGb: '-3' }).sizeWarnGb, 0);
});

test('screenshots for bronzes and clips for silvers and golds, as the popup grades them', () => {
  const souvenir = { screenshotTiers: 'bronze', clipTiers: 'silver,gold,platinum', grading: gradingFrom({ rarityMode: 'trophy' }) };
  const captured = (message) => {
    const { screenshot, clip } = capturesFor(message, souvenir);
    return [screenshot && 'shot', clip && 'clip'].filter(Boolean).join('+');
  };
  assert.equal(captured({ rarityPercent: 80 }), 'shot');
  assert.equal(captured({ rarityPercent: 30 }), 'clip');
  assert.equal(captured({ rarityPercent: 2 }), 'clip');
  assert.equal(captured({ notificationType: 'platinum' }), 'clip');
  assert.equal(captured({ rarityPercent: 80, trophyGrade: 'gold' }), 'clip', 'a PlayStation trophy keeps its own grade');
  assert.equal(captured({}), 'shot', 'trophy grading shows an unknown rate as bronze');
});

test('with rare grading an unlock without a tier is its own choice', () => {
  const souvenir = { screenshotTiers: 'common', clipTiers: 'gold', grading: gradingFrom({ rarityMode: 'rare' }) };
  assert.deepEqual(capturesFor({ unlockRate: 60 }, souvenir), { screenshot: true, clip: false });
  assert.deepEqual(capturesFor({}, souvenir), { screenshot: true, clip: false });
  assert.deepEqual(capturesFor({ rarityPercent: 1 }, souvenir), { screenshot: false, clip: true });
});

test('a choice trophy grading has no tier for does not end the captures', () => {
  const grading = gradingFrom({ rarityMode: 'trophy' });
  assert.deepEqual(capturesFor({ rarityPercent: 80 }, { screenshotTiers: 'common', clipTiers: 'common,gold', grading }), { screenshot: true, clip: false });
});

test('only the files AW Next saved count towards the size, each folder once', async (t) => {
  const dir = tempDir(t);
  const game = path.join(dir, 'Portal');
  fs.mkdirSync(game);
  fs.writeFileSync(path.join(game, 'Cake - 2026-06-23 23-10-05.png'), Buffer.alloc(100));
  fs.writeFileSync(path.join(game, 'Cake - 2026-06-23 23-10-05.mp4'), Buffer.alloc(1000));
  fs.writeFileSync(path.join(game, 'holiday.mp4'), Buffer.alloc(5000));
  fs.writeFileSync(path.join(dir, 'other.png'), Buffer.alloc(5000));
  assert.equal(await capturesSize([dir, dir + path.sep, path.join(dir, 'missing'), '']), 1100);
});

test('the warning comes once past the limit, again only after the captures went back under it', async (t) => {
  const userData = tempDir(t);
  let used = 4;
  let limit = 5;
  const warned = [];
  const make = () =>
    createCaptureStorage({ userData, souvenir: () => ({ sizeWarnGb: String(limit) }), measure: async () => used * GIGABYTE, warn: async (size) => Boolean(warned.push(size)) });
  await make().check();
  assert.deepEqual(warned, []);
  used = 6;
  await make().check();
  await make().check();
  assert.deepEqual(warned, [6], 'a restart does not warn again');
  used = 1;
  await make().check();
  used = 7;
  await make().check();
  assert.deepEqual(warned, [6, 7]);
  limit = 0;
  used = 500;
  assert.equal(await make().check(), false, 'off by default');
});

test('a warning that could not be shown is tried again', async (t) => {
  const userData = tempDir(t);
  let shown = false;
  const storage = createCaptureStorage({ userData, souvenir: () => ({ sizeWarnGb: 5 }), measure: async () => 9 * GIGABYTE, warn: async () => shown });
  assert.equal(await storage.check(), false);
  shown = true;
  assert.equal(await storage.check(), true);
});
