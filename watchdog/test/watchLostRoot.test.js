'use strict';

/*
  Deleting a watched folder left its watch dead without a word (and, on Windows, a core busy with
  one event storm): a save written once the folder was back was never announced.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const watch = require('../util/nodeWatch.js');
const kit = require('../console/watcherKit.js');

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const waitFor = async (condition, ms = 8000) => {
  const end = Date.now() + ms;
  while (Date.now() < end && !condition()) await pause(25);
  return condition();
};

function tempRoot(t) {
  const parent = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'aw-lost-root-')));
  t.after(() => fs.rmSync(parent, { recursive: true, force: true }));
  const root = path.join(parent, 'saves');
  fs.mkdirSync(path.join(root, '480'), { recursive: true });
  return root;
}

for (const recursive of [true, false]) {
  test(`a watched folder that is deleted says so once and closes (recursive: ${recursive})`, async (t) => {
    const root = tempRoot(t);
    let lost = 0;
    const watcher = watch(root, { recursive, filter: /[0-9]+/ }, () => {});
    t.after(() => watcher.close());
    watcher.on('lost', () => (lost += 1));
    await pause(300);
    fs.rmSync(root, { recursive: true });
    assert.ok(await waitFor(() => lost > 0), 'the loss was not reported');
    assert.equal(watcher.isClosed(), true);
    await pause(400);
    assert.equal(lost, 1);
  });
}

test('a deleted folder already back under the same name is still a lost one', async (t) => {
  const root = tempRoot(t);
  let lost = 0;
  const watcher = watch(root, { recursive: true }, () => {});
  t.after(() => watcher.close());
  watcher.on('lost', () => (lost += 1));
  await pause(300);
  fs.rmSync(root, { recursive: true });
  fs.mkdirSync(root);
  assert.ok(await waitFor(() => lost > 0));
});

test('neither the changes inside a folder nor closing its watch is a loss', async (t) => {
  const root = tempRoot(t);
  let lost = 0;
  let events = 0;
  const watcher = watch(root, { recursive: true }, () => (events += 1));
  watcher.on('lost', () => (lost += 1));
  await pause(300);
  fs.writeFileSync(path.join(root, '480', 'a.json'), '1');
  fs.rmSync(path.join(root, '480'), { recursive: true });
  assert.ok(await waitFor(() => events > 0));
  await pause(300);
  watcher.close();
  await pause(100);
  assert.equal(lost, 0);
});

test('a source follows its folder again once it is back, with what was written meanwhile', async (t) => {
  const root = tempRoot(t);
  const seen = [];
  const list = kit.createWatcherList('lost-test', { warn: () => {} });
  t.after(() => list.closeAll());
  const watcher = list.open(root, { recursive: true, filter: /\.json$/ }, (evt, name) => evt === 'update' && seen.push(path.basename(name)));
  await pause(300);
  fs.rmSync(root, { recursive: true });
  await pause(600);
  fs.mkdirSync(path.join(root, '480'), { recursive: true });
  fs.writeFileSync(path.join(root, '480', 'back.json'), '1');
  assert.ok(await waitFor(() => seen.includes('back.json')), 'the save that came with the folder was missed');
  fs.writeFileSync(path.join(root, '480', 'later.json'), '1');
  assert.ok(await waitFor(() => seen.includes('later.json')), 'the folder is not followed again');
  assert.equal(list.includes(watcher), true, 'the caller still holds its watch');
  list.close(watcher);
  const before = seen.length;
  fs.writeFileSync(path.join(root, '480', 'closed.json'), '1');
  await pause(600);
  assert.equal(seen.length, before, 'closing the original handle closes the reopened watch');
});
