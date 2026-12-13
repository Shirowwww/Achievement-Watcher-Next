'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const panel = require('../decky/panel.js');
const { createThumbnails } = require('../decky/thumbnails.js');
const { buildNotice } = require('../decky/notice.js');
const policy = require('../notification/transportPolicy.js');

function achievement(id, { unlocked = false, rarity, progress, name = id } = {}) {
  return { id, name, description: `about ${id}`, icon: `/icons/${id}.png`, iconLocked: `/icons/${id}_gray.png`, unlocked, unlockedAt: unlocked ? 100 : 0, rarity, progress };
}

function library(games) {
  return {
    games: () => games.map((game) => ({ id: game.id, name: game.name })),
    game: ({ id, request }) => games.find((game) => (id ? game.id === id : request && game.name === request.name)) || null,
  };
}

const portal = { id: '400', name: 'Portal', unlocked: 2, total: 4, achievements: [achievement('A'), achievement('B', { unlocked: true }), achievement('C'), achievement('D', { unlocked: true, rarity: 3.5 })] };

function userDataWithPins(t, pins) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-panel-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, 'cfg'));
  fs.writeFileSync(path.join(dir, 'cfg', 'achievement-pins.json'), JSON.stringify(pins));
  return dir;
}

test('the panel lists Unlocked first, then Locked with pins at the top', (t) => {
  const userData = userDataWithPins(t, { 400: ['C', 'B'] });
  const view = panel.snapshot({ library: library([portal]), params: { game: '400' }, userData, iconFor: () => '' });
  assert.equal(view.selection, 'chosen');
  assert.deepEqual(view.achievements.map((row) => [row.id, row.unlocked, row.pinned]), [
    ['B', true, false],
    ['D', true, false],
    ['C', false, true],
    ['A', false, false],
  ]);
});

test('filters, search and pages cut the same ordered list', (t) => {
  const userData = userDataWithPins(t, { 400: ['C'] });
  const view = (params) => panel.snapshot({ library: library([portal]), params: { game: '400', ...params }, userData, iconFor: () => '' });
  assert.deepEqual(view({ filter: 'locked' }).achievements.map((row) => row.id), ['C', 'A']);
  assert.deepEqual(view({ filter: 'pinned' }).achievements.map((row) => row.id), ['C']);
  assert.deepEqual(view({ search: 'ABOUT d' }).achievements.map((row) => row.id), ['D']);
  const second = view({ offset: 2, limit: 2 });
  assert.equal(second.total, 4);
  assert.deepEqual(second.achievements.map((row) => row.id), ['C', 'A']);
  assert.equal(view({ filter: 'bogus' }).total, 4);
});

test('a hidden achievement keeps its description secret until it is unlocked', (t) => {
  const userData = userDataWithPins(t, {});
  const secret = { ...achievement('S'), description: 'the twist ending', hidden: true };
  const known = { ...achievement('K', { unlocked: true }), description: 'the boss fight', hidden: true };
  const game = { id: '500', name: 'Mystery', unlocked: 1, total: 2, achievements: [secret, known] };
  const view = (params) => panel.snapshot({ library: library([game]), params: { game: '500', ...params }, userData, iconFor: () => '' });
  const rows = Object.fromEntries(view({}).achievements.map((row) => [row.id, row.description]));
  assert.deepEqual(rows, { S: '', K: 'the boss fight' });
  assert.equal(view({ search: 'twist' }).total, 0, 'the secret text is not searchable either');
});

test('without a choice the running game is shown, then what Steam runs, else nothing', (t) => {
  const userData = userDataWithPins(t, {});
  const lib = library([portal]);
  assert.equal(panel.snapshot({ library: lib, params: {}, runningAppid: '400', userData, iconFor: () => '' }).selection, 'running');
  assert.equal(panel.snapshot({ library: lib, params: { running: { name: 'Portal' } }, userData, iconFor: () => '' }).selection, 'steam');
  const none = panel.snapshot({ library: lib, params: {}, userData, iconFor: () => '' });
  assert.deepEqual([none.game, none.selection], [null, 'none']);
});

test("the panel's words follow AW's language, English filling an unknown one", (t) => {
  const userData = userDataWithPins(t, {});
  const german = panel.snapshot({ library: library([portal]), params: { game: '400' }, userData, iconFor: () => '', lang: 'german' }).labels;
  assert.deepEqual(Object.keys(german).sort(), [...panel.LABELS].sort());
  assert.equal(german.locked, 'Gesperrt');
  assert.equal(german.noGame, 'Kein Spiel läuft. Wähle oben eines aus.');
  assert.equal(panel.snapshot({ library: null, lang: 'french' }).labels.all, 'Tous', 'the labels come even before a library');
  assert.equal(panel.labelsFor('klingon').pin, 'Pin');
});

test('locked rows ask for the gray icon, and icons stop at the page budget', (t) => {
  const userData = userDataWithPins(t, {});
  const asked = [];
  const view = panel.snapshot({ library: library([portal]), params: { game: '400' }, userData, iconFor: (value) => (asked.push(value), 'x'.repeat(200 * 1024)) });
  assert.ok(asked.includes('/icons/A_gray.png'));
  assert.ok(asked.includes('/icons/B.png'));
  assert.equal(view.achievements.filter((row) => row.icon).length, 2);
});

test('a local icon becomes a data URI, a big or unknown one nothing, https passes', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-thumb-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'small.png'), Buffer.from([1, 2, 3]));
  fs.writeFileSync(path.join(dir, 'big.png'), Buffer.alloc(300 * 1024));
  fs.writeFileSync(path.join(dir, 'note.txt'), 'x');
  const { iconFor } = createThumbnails();
  assert.equal(iconFor(path.join(dir, 'small.png')), 'data:image/png;base64,AQID');
  assert.equal(iconFor(path.join(dir, 'big.png')), '');
  assert.equal(iconFor(path.join(dir, 'note.txt')), '');
  assert.equal(iconFor('https://cdn.example/a.jpg'), 'https://cdn.example/a.jpg');
  assert.equal(iconFor('http://cdn.example/a.jpg'), '');
  assert.equal(iconFor('relative.png'), '');
});

const options = (toast = {}) => ({ lang: 'english', toast: { customAudio: '1', ...toast } });

test('the Steam toast carries rarity, the platinum accent and the progress count', () => {
  const rare = buildNotice({ appid: 400, achievementName: 'LAB_RAT', achievementDisplayName: 'Lab Rat', achievementDescription: 'Pass a test', gameDisplayName: 'Portal', rarityPercent: 2.5, icon: '/i.png' }, options(), () => 'data:image/png;base64,AA==');
  assert.equal(rare.notice.kind, 'achievement');
  assert.equal(rare.notice.rarity, 2.5);
  assert.equal(rare.notice.icon, 'data:image/png;base64,AA==');
  assert.deepEqual(rare.target, { appid: '400', achievement: 'LAB_RAT' });
  const platinum = buildNotice({ appid: 1, notificationType: 'platinum', achievementDisplayName: 'All done' }, options(), () => '');
  assert.equal(platinum.notice.platinum, true);
  const progress = buildNotice({ appid: 1, achievementDisplayName: 'Collector', achievementDescription: 'Collect things', progress: { current: 3, max: 10 } }, options(), () => '');
  assert.equal(progress.notice.kind, 'progress');
  assert.equal(progress.notice.progress.percent, 30);
  assert.match(progress.notice.progress.label, /3\/10/);
});

test('mute rules: a silent or muted event plays nothing, a chosen sound replaces Steam’s', () => {
  const message = { appid: 1, achievementDisplayName: 'A' };
  assert.equal(buildNotice({ ...message, silent: true }, options(), () => '').notice.steamSound, false);
  assert.equal(buildNotice(message, options({ customAudio: '0' }), () => '').notice.steamSound, false);
  const chosen = buildNotice(message, options({ soundFile: '/s.wav' }), () => '');
  assert.deepEqual([chosen.notice.steamSound, chosen.soundFile], [false, '/s.wav']);
  assert.equal(buildNotice({ ...message, silent: true }, options({ soundFile: '/s.wav' }), () => '').soundFile, '');
  assert.equal(buildNotice(message, options(), () => '').notice.steamSound, true);
});

test('in Game Mode a live Decky lease takes the notification, with the popup as its fallback', () => {
  for (const mode of ['auto', 'overlay', 'toast', 'both']) {
    const plan = policy.planDelivery({ mode, signals: { overlayHost: 'ipc', toastHidden: true, deckyReady: true, deckyListening: true } });
    assert.deepEqual([plan.decky, plan.fallbackToOverlay, plan.overlay, plan.toast, plan.reason], [true, true, false, false, policy.REASON.STEAM_TOAST], mode);
  }
  const detached = policy.planDelivery({ mode: 'auto', signals: { overlayHost: 'spawn', toastHidden: true, deckyReady: true } });
  assert.equal(detached.fallbackToOverlay, false);
  const outsideGameMode = policy.planDelivery({ mode: 'auto', signals: { overlayHost: 'ipc', overlayHidden: false, deckyReady: true } });
  assert.equal(outsideGameMode.decky, undefined);
});
