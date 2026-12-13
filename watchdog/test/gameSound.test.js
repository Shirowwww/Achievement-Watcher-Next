'use strict';

const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');

const USER_DATA = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-game-sound-'));
process.env.AW_USER_DATA = USER_DATA;

const { test, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');

require(path.join(__dirname, '..', 'util', 'userData.js')).resetCache();
const gameSound = require(path.join(__dirname, '..', 'util', 'gameSound.js'));
const STORE = path.join(USER_DATA, 'cfg', 'gamePreset.json');

function writeStore(value) {
  fs.mkdirSync(path.dirname(STORE), { recursive: true });
  fs.writeFileSync(STORE, typeof value === 'string' ? value : JSON.stringify(value), 'utf8');
}

beforeEach(() => {
  gameSound._reset();
  fs.rmSync(STORE, { force: true });
});

after(() => fs.rmSync(USER_DATA, { recursive: true, force: true }));

test('reads the sound the app saved for a game, whatever kind of id the game has', () => {
  writeStore({
    480: { sound: 'Xbox Classic.wav', preset: 'Steam' },
    'ra-1446': { sound: '__none__' },
    'xlln-4D5307E6': { sound: '__random__' },
  });
  assert.equal(gameSound.soundFor('480'), 'Xbox Classic.wav');
  assert.equal(gameSound.soundFor(480), 'Xbox Classic.wav');
  assert.equal(gameSound.soundFor('ra-1446'), '__none__');
  assert.equal(gameSound.soundFor('xlln-4D5307E6'), '__random__');
});

test('a game with only a preset or position override has no sound of its own', () => {
  writeStore({ 480: { preset: 'Steam', position: 'top-left' } });
  assert.equal(gameSound.soundFor('480'), '');
  assert.equal(gameSound.soundFor('999'), '');
  assert.equal(gameSound.soundFor(''), '');
});

test('a sound name that is a path or not an audio file is ignored', () => {
  writeStore({ 1: { sound: '..\\..\\evil.wav' }, 2: { sound: 'C:/x.mp3' }, 3: { sound: 'notes.txt' } });
  assert.equal(gameSound.soundFor('1'), '');
  assert.equal(gameSound.soundFor('2'), '');
  assert.equal(gameSound.soundFor('3'), '');
});

test('a missing or corrupt store means every game uses the global sound', () => {
  assert.equal(gameSound.soundFor('480'), '');
  gameSound._reset();
  writeStore('{ not json');
  assert.equal(gameSound.soundFor('480'), '');
});

test('a game whose notifications the app turned off is seen as muted, and a change shows without a restart', async () => {
  writeStore({ 480: { muted: true, sound: 'Xbox Classic.wav' }, 'ps3recomp-NPUB30001': { muted: true }, 620: { preset: 'Steam' } });
  assert.equal(gameSound.notificationsMuted('480'), true);
  assert.equal(gameSound.notificationsMuted(480), true);
  assert.equal(gameSound.notificationsMuted('ps3recomp-NPUB30001'), true);
  assert.equal(gameSound.notificationsMuted('620'), false);
  assert.equal(gameSound.notificationsMuted(''), false);
  assert.equal(gameSound.notificationsMuted(undefined), false);

  writeStore({ 620: { muted: true } });
  gameSound._reset();
  assert.equal(gameSound.notificationsMuted('480'), false);
  assert.equal(gameSound.notificationsMuted('620'), true);
});
