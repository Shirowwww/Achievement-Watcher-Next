'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const playtimeText = require('../../app/util/playtimeText.js');
const settings = require('../../app/settings.js');
const ini = require('../../app/util/ini.js');

const defaults = { game: 'Hades', duration: '1 hour, 5 minutes', defaultTitle: 'Hades', defaultText: 'You played for 1 hour, 5 minutes' };

test('empty texts give the localized defaults for both popups', () => {
  for (const phase of ['launch', 'end']) {
    assert.deepEqual(playtimeText.resolvePlaytimeText({ ...defaults, phase, texts: {} }), { title: 'Hades', text: 'You played for 1 hour, 5 minutes' });
    assert.deepEqual(playtimeText.resolvePlaytimeText({ ...defaults, phase, texts: null }), { title: 'Hades', text: 'You played for 1 hour, 5 minutes' });
  }
});

test('the user words fill {game} and {duration}, in any case, and keep other braces as written', () => {
  const texts = { launchTitle: 'Now playing {GAME}', launchText: 'Have fun', endTitle: '{game} - done', endText: '{Duration} of {game}, {total} {unknown}' };
  assert.deepEqual(playtimeText.resolvePlaytimeText({ ...defaults, phase: 'launch', texts }), { title: 'Now playing Hades', text: 'Have fun' });
  assert.deepEqual(playtimeText.resolvePlaytimeText({ ...defaults, phase: 'end', texts }), {
    title: 'Hades - done',
    text: '1 hour, 5 minutes of Hades, {total} {unknown}',
  });
});

test('a launch has no duration, and a text empty once filled falls back to the default', () => {
  const texts = { launchTitle: '{duration}', launchText: 'Started after {duration}' };
  assert.deepEqual(playtimeText.resolvePlaytimeText({ ...defaults, phase: 'launch', texts }), { title: 'Hades', text: 'Started after' });
});

test('the texts stay plain text: markup is kept literally, never escaped or interpreted here', () => {
  const hostile = '<img src=x onerror=alert(1)> & "q"';
  const words = playtimeText.resolvePlaytimeText({ ...defaults, phase: 'end', texts: { endTitle: hostile, endText: '<b>{game}</b>' } });
  assert.equal(words.title, hostile);
  assert.equal(words.text, '<b>Hades</b>');
  // A game name carrying braces is not filled a second time.
  assert.equal(playtimeText.fillPlaytimeText('{game}', { game: '{duration}', duration: 'x' }), '{duration}');
});

test('normalization keeps one line, drops control characters and caps the length', () => {
  assert.equal(playtimeText.normalizePlaytimeText('  Line one\r\nline\u0000two\u2028three\t '), 'Line one line two three');
  assert.equal(playtimeText.normalizePlaytimeText(true), 'true');
  assert.equal(playtimeText.normalizePlaytimeText(42), '42');
  for (const empty of [undefined, null, {}, [], () => 'x', '   ']) assert.equal(playtimeText.normalizePlaytimeText(empty), '');
  const long = 'é'.repeat(playtimeText.PLAYTIME_TEXT_MAX + 30);
  assert.equal(Array.from(playtimeText.normalizePlaytimeText(long)).length, playtimeText.PLAYTIME_TEXT_MAX);
  // A cap never cuts a character made of two UTF-16 units in half.
  const emoji = '\u{1F3AE}'.repeat(playtimeText.PLAYTIME_TEXT_MAX + 1);
  assert.equal(playtimeText.normalizePlaytimeText(emoji), '\u{1F3AE}'.repeat(playtimeText.PLAYTIME_TEXT_MAX));
});

test('options.ini starts with empty texts and no playtime preset, and cleans what it reads', () => {
  const fresh = settings.normalize({});
  for (const key of Object.values(playtimeText.PLAYTIME_TEXT_KEYS)) assert.equal(fresh.notification[key], '');
  assert.equal(fresh.overlay.notificationPresetPlaytime, '');
  assert.equal(fresh.overlay.notificationPresetPlaytimeLaunch, '');
  assert.equal(fresh.overlay.notificationPresetPlaytimeEnd, '');
  const read = settings.normalize({
    notification: { playtimeLaunchTitle: 'Go {game}\nnow', playtimeEndText: true, playtimeEndTitle: { a: 1 } },
    overlay: { notificationPresetPlaytime: 7, notificationPresetPlaytimeLaunch: { a: 1 }, notificationPresetPlaytimeEnd: 'Glass' },
  });
  assert.equal(read.overlay.notificationPresetPlaytimeLaunch, '');
  assert.equal(read.overlay.notificationPresetPlaytimeEnd, 'Glass');
  assert.equal(read.notification.playtimeLaunchTitle, 'Go {game} now');
  assert.equal(read.notification.playtimeEndText, 'true');
  assert.equal(read.notification.playtimeEndTitle, '');
  assert.equal(read.overlay.notificationPresetPlaytime, '');
});

test('texts with ini syntax in them survive a save and a reload', () => {
  const words = 'Played {duration}; [again] = "yes" # ok';
  const written = ini.stringify({ notification: { playtimeEndText: words } });
  const back = settings.normalize(ini.parse(written));
  assert.equal(back.notification.playtimeEndText, words);
});
