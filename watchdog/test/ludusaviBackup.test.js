'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { createLudusaviBackup, winePrefixOf } = require('../util/ludusaviBackup.js');
const { readLastBackup } = require('../../app/util/ludusavi.js');

const game = (name) => ({ name, appid: name, source: 'Goldberg', gameDir: '' });

function bench(t, { options = { onGameExit: true, path: '' }, running = () => false, found = true, run } = {}) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-ludusavi-wd-'));
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }));
  const calls = [];
  const logged = [];
  let busy = 0;
  const answer = run || (async (args) => ({ code: 0, stdout: JSON.stringify({ games: { [args.at(-1)]: { score: 1 } }, overall: { processedGames: 1 } }) }));
  const backup = createLudusaviBackup({
    options: () => options,
    userData,
    isRunning: running,
    log: (line) => logged.push(line),
    find: () => (found ? { file: 'ludusavi', args: [] } : null),
    prefixOf: () => '',
    delayMs: 0,
    now: () => 1000,
    run: async (file, args) => {
      assert.equal(++busy, 1, 'two at once');
      calls.push(`${args[0]} ${args.at(-1)}`);
      await new Promise((resolve) => setTimeout(resolve, 2));
      busy--;
      return answer(args);
    },
  });
  return { backup, calls, logged, last: () => readLastBackup(userData) };
}

test('a closed game is backed up, and the result kept for Settings', async (t) => {
  const { backup, calls, last } = bench(t);
  await backup.gameClosed(game('Hades'));
  assert.deepEqual(calls, ['find Hades', 'backup Hades']);
  assert.deepEqual(last(), { game: 'Hades', at: 1000, result: 'saved' });
});

test('nothing runs when it is off, and a game that runs again waits for its next exit', async (t) => {
  for (const setup of [{ options: { onGameExit: false } }, { options: null }, { running: () => true }]) {
    const { backup, calls } = bench(t, setup);
    await backup.gameClosed(game('Hades'));
    assert.deepEqual(calls, []);
  }
});

test('two games closed together are backed up one after the other', async (t) => {
  const { backup, calls } = bench(t);
  await Promise.all([backup.gameClosed(game('A')), backup.gameClosed(game('B'))]);
  assert.deepEqual(calls, ['find A', 'backup A', 'find B', 'backup B']);
});

test('a missing Ludusavi and a broken run are logged, and the next game still goes through', async (t) => {
  const missing = bench(t, { found: false });
  await missing.backup.gameClosed(game('A'));
  assert.equal(missing.logged.length, 1);
  assert.equal(missing.last(), null);

  const broken = bench(t, {
    run: async (args) => {
      if (args.at(-1) === 'A') throw new Error('boom');
      return { code: 0, stdout: JSON.stringify({ games: { B: {} }, overall: { processedGames: 1 } }) };
    },
  });
  await broken.backup.gameClosed(game('A'));
  await broken.backup.gameClosed(game('B'));
  assert.match(broken.logged[0], /boom/);
  assert.equal(broken.last().game, 'B');
});

test('the prefix is the one that holds the game', () => {
  const at = (...segments) => path.join(path.sep, ...segments);
  const hosts = [{ root: null }, { root: at('p', 'one') }, { root: at('p', 'one-more') }];
  assert.equal(winePrefixOf({ gameDir: at('p', 'one-more', 'drive_c', 'Game') }, hosts), at('p', 'one-more'));
  assert.equal(winePrefixOf({ gameDir: at('games') }, hosts), '');
});
