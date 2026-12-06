'use strict';

// An installed Ubisoft Connect game whose achievement archive Connect never cached (the game was
// never launched) reaches the library once AW Next fetches that archive itself, off the scan.

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ubi-fetch-'));
process.env.APPDATA = tmp;
fs.mkdirSync(path.join(tmp, 'Achievement Watcher Next', 'logs'), { recursive: true });

const ubi = require('../../app/parser/ubisoftOfficial.js');
const request = require(path.join(__dirname, '..', '..', 'app', 'node_modules', 'request-zero'));

const ARCHIVE_BYTES = Buffer.from('synthetic achievement archive');
const ARCHIVE_MD5 = crypto.createHash('md5').update(ARCHIVE_BYTES).digest('hex');

function varint(value) {
  const bytes = [];
  let rest = value;
  while (rest > 0x7f) {
    bytes.push((rest & 0x7f) | 0x80);
    rest >>>= 7;
  }
  bytes.push(rest);
  return Buffer.from(bytes);
}

// One length-prefixed record per product, the framing readProductAchievementSpecs reads.
function writeConfigurations(file, specs) {
  const records = Object.entries(specs).map(([id, spec]) => {
    const body = Buffer.concat([Buffer.from([0x08]), varint(Number(id)), Buffer.from(`version: 2.0\nachievements: ${spec}\n`)]);
    return Buffer.concat([varint(body.length), body]);
  });
  fs.writeFileSync(file, Buffer.concat(records));
}

function fixture(specs) {
  const root = fs.mkdtempSync(path.join(tmp, 'case-'));
  ubi.setUserDataPath(root);
  const spoolRoot = path.join(root, 'spool');
  const achievementsRoot = ubi._internal.downloadedArchivesRoot();
  const configurationsPath = path.join(root, 'configurations');
  fs.mkdirSync(spoolRoot, { recursive: true });
  writeConfigurations(configurationsPath, specs);
  const installs = Object.keys(specs).map((id) => {
    const dir = path.join(root, `game-${id}`);
    fs.mkdirSync(dir);
    return { id, dir };
  });
  return { root, spoolRoot, achievementsRoot, configurationsPath, installs };
}

// Counts the downloads and writes `payload` where request-zero would have.
function stubDownload(t, payload) {
  const calls = [];
  const real = request.download;
  request.download = async (url, dir, options) => {
    calls.push(url);
    fs.writeFileSync(path.join(dir, options.filename), payload);
  };
  t.after(() => {
    request.download = real;
  });
  return calls;
}

test.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('an installed product without a cached archive is listed once its archive is fetched', async (t) => {
  const calls = stubDownload(t, ARCHIVE_BYTES);
  const f = fixture({ 5101: ARCHIVE_MD5 });
  const scanOptions = { spoolRoot: f.spoolRoot, achievementsRoot: f.achievementsRoot, installs: f.installs };

  const before = ubi.scan(scanOptions);
  const landed = await ubi.fetchMissingArchives({ enabled: true, configurationsPath: f.configurationsPath, achievementsRoot: f.achievementsRoot });
  const after = ubi.scan(scanOptions);

  assert.deepEqual(before, []);
  assert.equal(landed, 1);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].endsWith(ARCHIVE_MD5));
  assert.equal(after.length, 1);
  assert.equal(after[0].appid, 'uplay-5101');
  assert.equal(after[0].data.trustedInstalled, true);
  assert.equal(after[0].data.spoolFilePath, null);
  assert.equal(after[0].data.archivePath, path.join(f.achievementsRoot, `5101_${ARCHIVE_MD5}`));
});

test('a product with no achievement spec is never downloaded nor listed', async (t) => {
  const calls = stubDownload(t, ARCHIVE_BYTES);
  const f = fixture({ 5102: 'not-a-spec' });
  const scanOptions = { spoolRoot: f.spoolRoot, achievementsRoot: f.achievementsRoot, installs: f.installs };

  ubi.scan(scanOptions);
  const landed = await ubi.fetchMissingArchives({ enabled: true, configurationsPath: f.configurationsPath, achievementsRoot: f.achievementsRoot });

  assert.equal(landed, 0);
  assert.equal(calls.length, 0);
  assert.deepEqual(ubi.scan(scanOptions), []);
});

test('a failed download is not listed and not retried before the cooldown ends', async (t) => {
  const calls = stubDownload(t, Buffer.from('not the archive that was asked for'));
  const f = fixture({ 5103: ARCHIVE_MD5 });
  const scanOptions = { spoolRoot: f.spoolRoot, achievementsRoot: f.achievementsRoot, installs: f.installs };
  const fetchOptions = { enabled: true, configurationsPath: f.configurationsPath, achievementsRoot: f.achievementsRoot };
  const start = Date.now();

  ubi.scan(scanOptions);
  const first = await ubi.fetchMissingArchives({ ...fetchOptions, now: start });
  ubi.scan(scanOptions);
  const second = await ubi.fetchMissingArchives({ ...fetchOptions, now: start + 60 * 60 * 1000 });
  const listed = ubi.scan(scanOptions);
  const afterCooldown = await ubi.fetchMissingArchives({ ...fetchOptions, now: start + 7 * 60 * 60 * 1000 });

  assert.equal(first, 0);
  assert.equal(second, 0);
  assert.deepEqual(listed, []);
  assert.equal(afterCooldown, 0);
  assert.equal(calls.length, 2, 'one attempt, then one more only once the cooldown is over');
  assert.equal(fs.existsSync(path.join(f.achievementsRoot, `5103_${ARCHIVE_MD5}`)), false);
});

test('nothing is fetched when the Ubisoft Connect source is off', async (t) => {
  const calls = stubDownload(t, ARCHIVE_BYTES);
  const f = fixture({ 5104: ARCHIVE_MD5 });
  const scanOptions = { spoolRoot: f.spoolRoot, achievementsRoot: f.achievementsRoot, installs: f.installs };

  ubi.scan(scanOptions);
  const landed = await ubi.fetchMissingArchives({ enabled: false, configurationsPath: f.configurationsPath, achievementsRoot: f.achievementsRoot });

  assert.equal(landed, 0);
  assert.equal(calls.length, 0);
  assert.deepEqual(ubi.scan(scanOptions), []);
});

test('a pass fetches a few archives at most and leaves the rest to the next pass', async (t) => {
  const calls = stubDownload(t, ARCHIVE_BYTES);
  const f = fixture({ 5105: ARCHIVE_MD5, 5106: ARCHIVE_MD5, 5107: ARCHIVE_MD5, 5108: ARCHIVE_MD5 });
  const scanOptions = { spoolRoot: f.spoolRoot, achievementsRoot: f.achievementsRoot, installs: f.installs };
  const fetchOptions = { enabled: true, configurationsPath: f.configurationsPath, achievementsRoot: f.achievementsRoot };

  ubi.scan(scanOptions);
  const firstPass = await ubi.fetchMissingArchives(fetchOptions);
  ubi.scan(scanOptions);
  const secondPass = await ubi.fetchMissingArchives(fetchOptions);

  assert.equal(firstPass, 3);
  assert.equal(secondPass, 1);
  assert.equal(calls.length, 4);
  assert.equal(ubi.scan(scanOptions).length, 4);
});

test('archives left over by a full pass are fetched by the next pass even without a new scan', async (t) => {
  const calls = stubDownload(t, ARCHIVE_BYTES);
  const f = fixture({ 5110: ARCHIVE_MD5, 5111: ARCHIVE_MD5, 5112: ARCHIVE_MD5, 5113: ARCHIVE_MD5 });
  const scanOptions = { spoolRoot: f.spoolRoot, achievementsRoot: f.achievementsRoot, installs: f.installs };
  const fetchOptions = { enabled: true, configurationsPath: f.configurationsPath, achievementsRoot: f.achievementsRoot };

  ubi.scan(scanOptions);
  await ubi.fetchMissingArchives(fetchOptions);
  const secondPass = await ubi.fetchMissingArchives(fetchOptions);

  assert.equal(secondPass, 1);
  assert.equal(calls.length, 4);
});

test('a product the scan already lists from a cached archive is not fetched again', async (t) => {
  const calls = stubDownload(t, ARCHIVE_BYTES);
  const f = fixture({ 5109: ARCHIVE_MD5 });
  fs.mkdirSync(f.achievementsRoot, { recursive: true });
  fs.writeFileSync(path.join(f.achievementsRoot, '5109_cached'), 'zip');
  const scanOptions = { spoolRoot: f.spoolRoot, achievementsRoot: f.achievementsRoot, installs: f.installs };

  const listed = ubi.scan(scanOptions);
  const landed = await ubi.fetchMissingArchives({ enabled: true, configurationsPath: f.configurationsPath, achievementsRoot: f.achievementsRoot });

  assert.equal(listed.length, 1);
  assert.equal(listed[0].data.archivePath, path.join(f.achievementsRoot, '5109_cached'));
  assert.equal(landed, 0);
  assert.equal(calls.length, 0);
});
