'use strict';

// What a preset text says when the popup has no profile level, rank or points for it, and which
// symbols, pills and labels beside it leave with them.

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');

const { withoutLevelWords, marksOf } = require(path.join(__dirname, '..', '..', 'app', 'util', 'presetWords.js'));

const OFF = { title: 'First blood', game: 'Halo', level: '', rank: '', xp: '' };
const NO_POINTS = { ...OFF, level: '42', rank: 'Gold II' };

test('a text loses the words said around a missing level, and keeps its other phrases', () => {
  const cases = [
    ['Level {level}', ''],
    ['{xp} XP', ''],
    ['⚡ {xp}', ''],
    ['Lv. {level} - {rank}', ''],
    ['Level {level} {rank} (+{xp})', ''],
    ['{title} · Level {level}', '{title}'],
    ['{title} · Level {level} · {game}', '{title} · {game}'],
    ['Level {level} · {title}', '{title}'],
    ['{title}\n⚡ {xp}', '{title}'],
    ['{title}, level {level}', '{title}'],
    ['{title} (+{xp} XP)', '{title}'],
    ['{title} unlocked +{xp} XP', '{title} unlocked'],
    ['{title} unlocked (+{xp} XP) in {game}', '{title} unlocked in {game}'],
    ['{title} for {xp} in {game}', '{title} {game}'],
    ['Nice! Level {level}', 'Nice!'],
    ['{tier} {level}', '{tier}'],
    ['{title} ({game}) {xp} XP', '{title} ({game})'],
    ['{title} (+{xp} XP, {rarity})', '{title}, {rarity}'],
    ['{title} :) · {xp} XP', '{title} :)'],
  ];
  for (const [text, left] of cases) assert.equal(withoutLevelWords(text, OFF), left, text);
});

test('a popup with a level and no points loses the points alone', () => {
  assert.equal(withoutLevelWords('Level {level} {rank} (+{xp})', NO_POINTS), 'Level {level} {rank}');
  assert.equal(withoutLevelWords('Level {level} · {xp} XP', NO_POINTS), 'Level {level}');
  assert.equal(withoutLevelWords('Level {level}', NO_POINTS), 'Level {level}');
});

test('a text with no level word, or with all of them, is left as it is', () => {
  for (const text of ['{title}', '{rarity} · {game}', ' plain, text ', '']) assert.equal(withoutLevelWords(text, OFF), text);
  const text = '{title}  (+{xp} XP) - {level}';
  assert.equal(withoutLevelWords(text, { ...NO_POINTS, xp: '15' }), text);
});

test('a count or a DLC the popup does not have leaves like a missing level', () => {
  const counted = { ...OFF, unlocked: '12', total: '48', dlc: '' };
  assert.equal(withoutLevelWords('{unlocked}/{total}', counted), '{unlocked}/{total}');
  assert.equal(withoutLevelWords('{title} · {dlc}', counted), '{title}');
  assert.equal(withoutLevelWords('{title} ({unlocked}/{total})', { ...OFF, unlocked: '', total: '', dlc: '' }), '{title}');
});

const CARD = { w: 570, h: 98 };
const POINTS = { x: 515, y: 38, w: 36, h: 25, size: 20, line: 25 };
const TITLE = { x: 142, y: 24, w: 90, h: 28, own: true };
const ICON = { x: 16, y: 14, w: 70, h: 70, own: true };
const gone = (marks, texts = [TITLE, ICON], text = POINTS) => marksOf([text], marks, texts, CARD).map((mark) => mark.name);

test('the symbol beside the points and the pill around them leave, the rest of the card stays', () => {
  const marks = [
    { name: 'bolt', x: 498, y: 42, w: 14, h: 18 },
    { name: 'pill', x: 490, y: 32, w: 70, h: 36 },
    { name: 'label', x: 515, y: 64, w: 30, h: 15 },
    { name: 'flower', x: 96, y: 22, w: 34, h: 56 },
    { name: 'edge', x: 0, y: 26, w: 3, h: 44 },
    { name: 'card background', x: 0, y: 0, w: 570, h: 98 },
  ];
  assert.deepEqual(gone(marks), ['bolt', 'pill', 'label']);
});

test('what sits inside a pill that leaves goes with it, however far from the number', () => {
  const pill = { name: 'pill', x: 440, y: 32, w: 120, h: 36 };
  const star = { name: 'star', x: 446, y: 40, w: 18, h: 18 };
  assert.deepEqual(gone([pill, star]), ['pill', 'star']);
  assert.deepEqual(gone([star]), []);
});

test('a mark another text is closer to, or a shape that also holds one, stays', () => {
  const clock = { name: 'clock', x: 480, y: 42, w: 16, h: 16 };
  const time = { x: 430, y: 38, w: 48, h: 25 };
  assert.deepEqual(gone([{ ...clock, x: 492 }], [TITLE, ICON, time]), ['clock']);
  assert.deepEqual(gone([{ ...clock, x: 482 }], [TITLE, ICON, time]), []);
  const both = { name: 'both', x: 425, y: 34, w: 130, h: 32 };
  assert.deepEqual(gone([both], [TITLE, ICON, time]), []);
  const ring = { name: 'ring', x: 10, y: 8, w: 84, h: 84 };
  assert.deepEqual(gone([ring], [TITLE, ICON], { x: 70, y: 66, w: 20, h: 18, size: 14, line: 18 }), [], "the achievement's own frame stays");
});
