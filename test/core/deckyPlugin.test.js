'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const { acceptNotice, createSeen, toastContent, STALE_MS, MAX_SEEN } = require('../../decky/src/notices.ts');
const { packagePlugin, zipBuffer, readZip, zipProblems, EXPECTED, FOLDER } = require('../../app/build/build-decky.js');

const NOW = 1_000_000;
const notice = (overrides = {}) => ({ id: 'n1', kind: 'achievement', title: 'Achievement unlocked', body: 'Lab Rat\nPass a test', game: 'Portal', icon: '', progress: null, rarity: null, platinum: false, steamSound: true, duration: 5000, eventAt: NOW, ...overrides });

test('a notice older than 15 seconds is dropped, a fresh one shown', () => {
  assert.equal(acceptNotice(createSeen(), notice({ eventAt: NOW - STALE_MS - 1 }), NOW), null);
  assert.equal(acceptNotice(createSeen(), notice({ eventAt: NOW - STALE_MS }), NOW).id, 'n1');
});

test('the same notice is shown once, and the memory keeps the last 512 ids', () => {
  const seen = createSeen();
  assert.ok(acceptNotice(seen, notice(), NOW));
  assert.equal(acceptNotice(seen, notice(), NOW), null);
  for (let i = 0; i < MAX_SEEN; i += 1) acceptNotice(seen, notice({ id: `x${i}` }), NOW);
  assert.equal(seen.size, MAX_SEEN);
  assert.equal(seen.has('n1'), false);
  assert.ok(acceptNotice(seen, notice(), NOW), 'forgotten after 512 newer ones');
});

test('anything that is not a notice shows nothing', () => {
  for (const raw of [null, 'text', {}, { id: 1, title: 'x', eventAt: NOW }, { id: 'a', title: 'x' }]) assert.equal(acceptNotice(createSeen(), raw, NOW), null);
});

test('the toast shows rarity beside the game, the progress count, and only safe icons', () => {
  const rare = toastContent(notice({ rarity: 2.5, icon: 'data:image/png;base64,AA==' }));
  assert.deepEqual([rare.title, rare.lines, rare.icon], ['Achievement unlocked', ['Lab Rat', 'Pass a test'], 'data:image/png;base64,AA==']);
  // The decimal mark follows Steam's language.
  assert.match(rare.meta, /^Portal · 2[.,]5%$/);
  const progress = toastContent(notice({ kind: 'progress', body: 'Portal\nCollect', progress: { percent: 30, label: '3/10' } }));
  assert.deepEqual([progress.lines, progress.meta, progress.progress], [['Portal', 'Collect', '3/10'], '', 30]);
  assert.equal(toastContent(notice({ icon: 'file:///home/deck/i.png' })).icon, null);
  assert.equal(toastContent(notice({ icon: 'javascript:alert(1)' })).icon, null);
  assert.equal(toastContent(notice({ steamSound: false })).playSound, false);
  assert.equal(toastContent(notice({ duration: 999999 })).duration, 60000);
});

test('without the new fields the toast looks as before: no accent, rarity and progress bar shown', () => {
  const plain = toastContent(notice({ rarity: 2.5, progress: { percent: 40, label: '4/10' } }));
  assert.equal(plain.accent, null);
  assert.match(plain.meta, /^Portal · 2[.,]5%$/);
  assert.equal(plain.progress, 40);
  assert.equal(plain.duration, 5000);
});

test('the toast applies the accent, hides rarity or the bar, and keeps the duration bounded', () => {
  assert.equal(toastContent(notice({ accent: '#f1c40f' })).accent, '#f1c40f');
  for (const accent of ['gold', '#fff', 'red; background:url(x)', 42]) assert.equal(toastContent(notice({ accent })).accent, null);
  assert.equal(toastContent(notice({ rarity: 2.5, showRarity: false })).meta, 'Portal');
  const progress = toastContent(notice({ kind: 'progress', body: 'Portal\nCollect', rarity: 2.5, progress: { percent: 30, label: '3/10' }, showProgress: false, showRarity: false }));
  assert.deepEqual([progress.progress, progress.lines, progress.meta], [null, ['Portal', 'Collect', '3/10'], '']);
  assert.equal(toastContent(notice({ duration: 12000 })).duration, 12000);
  assert.equal(toastContent(notice({ duration: 10 })).duration, 1000);
});

test('the plugin ZIP holds exactly what Decky loads, under one folder', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-decky-zip-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const file of ['plugin.json', 'package.json']) fs.writeFileSync(path.join(root, file), '{}');
  fs.writeFileSync(path.join(root, 'main.py'), 'class Plugin: pass\n');
  fs.writeFileSync(path.join(root, 'README.md'), '# x\n');
  fs.mkdirSync(path.join(root, 'dist'));
  fs.writeFileSync(path.join(root, 'dist', 'index.js'), 'export default 1;\n');
  const out = packagePlugin({ pluginRoot: root, out: path.join(root, 'out', 'plugin.zip') });
  const entries = readZip(fs.readFileSync(out));
  assert.deepEqual(entries.map((entry) => entry.name).sort(), [...EXPECTED].sort());
  assert.equal(entries.find((entry) => entry.name === `${FOLDER}/main.py`).data.toString(), 'class Plugin: pass\n');

  fs.rmSync(path.join(root, 'main.py'));
  assert.throws(() => packagePlugin({ pluginRoot: root, out: path.join(root, 'out', 'bad.zip') }), /missing plugin file: main.py/);
});

test('the ZIP check names a missing, an extra or an empty file', () => {
  const entries = EXPECTED.map((name) => ({ name, data: Buffer.from(name.endsWith('.json') ? '{}' : 'x') }));
  assert.deepEqual(zipProblems(zipBuffer(entries)), []);
  assert.deepEqual(zipProblems(zipBuffer(entries.slice(1))), [`missing ${EXPECTED[0]}`]);
  assert.deepEqual(zipProblems(zipBuffer([...entries, { name: 'src/index.tsx', data: Buffer.from('x') }])), ['unexpected src/index.tsx']);
  const empty = entries.map((entry) => (entry.name.endsWith('index.js') ? { ...entry, data: Buffer.alloc(0) } : entry));
  assert.deepEqual(zipProblems(zipBuffer(empty)), ['dist/index.js is empty']);
  assert.deepEqual(zipProblems(Buffer.from('not a zip')), ['not a ZIP archive']);
});

function python() {
  for (const command of ['python3', 'python']) {
    const probe = spawnSync(command, ['--version'], { encoding: 'utf8' });
    if (probe.status === 0) return command;
  }
  return null;
}

test('the plugin backend refuses bridge files of another user or open to others', { skip: !python() && 'no Python here' }, () => {
  const script = path.join(__dirname, '..', 'fixtures', 'decky', 'backend_check.py');
  const result = spawnSync(python(), ['-I', script, path.join(__dirname, '..', '..', 'decky')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stdout + result.stderr);
  assert.match(result.stdout, /backend checks passed/);
});
