'use strict';

/*
  #242: a recompiled Xbox 360 game whose marketplace art could not be fetched on its first load
  (every request aborted) kept no picture at all: nothing logged it, and a reused library never asked
  again. Replayed here with a fake host: a first load where every picture request aborts, then a later
  one where the host answers.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const x360 = require('../../app/parser/x360Recomp.js');
const xboxLiveIcons = require('../../app/util/xboxLiveIcons.js');
const libraryReuse = require('../../app/util/libraryReuse.js');
const { fillArt, localSourceFallback, crossShapeFallbacks, rawKeyArt } = require('../../app/util/artFallback.js');

const TITLE = '4D5309C9';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]);
const NOW = Date.UTC(2026, 11, 3, 10, 28, 0);

function dboxEntry(id) {
  const loc = { locale: { identifier: 'en_US' }, name: `Ach ${id}`, description: 'desc', locked_description: 'locked' };
  return { title_id: TITLE, achievement_id: id, gamerscore: 10, is_secret: false, is_revoked: false, localizations: [loc] };
}

// dbox.tools always answers; the marketplace host aborts until `online` is set.
function fakeHost() {
  const state = { online: false, art: [] };
  // Ids that do not run 1..N, as on the reported title: no guessed achievement pictures.
  const achievements = [dboxEntry(3), dboxEntry(9)];
  const fetchImpl = async (url) => {
    const { hostname } = new URL(url);
    if (hostname === 'download.xbox.com') {
      state.art.push(url);
      if (!state.online) throw Object.assign(new Error('This operation was aborted'), { name: 'AbortError' });
      return { ok: true, status: 200, arrayBuffer: async () => PNG };
    }
    if (url.includes('/achievements/v1/')) return { ok: true, status: 200, json: async () => achievements };
    if (url.includes('/title_ids/')) return { ok: true, status: 200, json: async () => ({ name: 'Forza Horizon' }) };
    if (url.includes('/marketplace/products/')) return { ok: true, status: 200, json: async () => ({ default_title: '' }) };
    return { ok: false, status: 404 };
  };
  return { state, fetchImpl };
}

function storedEntry(games) {
  return { games, fingerprint: { dirs: [], files: [] }, appVersion: '3.12.10', savedAt: NOW };
}

test('art lost to aborted requests is logged once, owed, and fetched on a later load (#242)', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-art-retry-'));
  x360.setDataRoot(root);
  const logged = [];
  xboxLiveIcons.setLogger((message) => logged.push(message));
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  t.after(() => {
    x360.setDataRoot('');
    xboxLiveIcons.setLogger(null);
    fs.rmSync(root, { recursive: true, force: true });
  });
  const host = fakeHost();
  const record = { appid: `x360-${TITLE}`, source: 'Xbox 360 Recomp', data: { type: 'x360recomp', format: 'toml', titleId: TITLE } };

  // Arrange/Act: the first load, every picture request aborted.
  const first = libraryReuse.withArtRetry(await x360.getGameData(record.data, 'english', { fetchImpl: host.fetchImpl }), record);

  // Assert: listed, without art, owing it, and the failure said once with its host and reason.
  assert.equal(first.name, 'Forza Horizon');
  assert.deepEqual(first.img, {});
  assert.equal(first.artPending, true);
  assert.deepEqual(first.retry, record, 'the game keeps what it was discovered from');
  const lines = logged.filter((line) => line.includes('download.xbox.com'));
  assert.equal(lines.length, 1, lines.join('\n'));
  assert.match(lines[0], /unreachable \(AbortError/);

  // A reused library loads that game again, and nothing else.
  const described = { appid: '480', name: 'Described', img: { header: 'h.jpg' }, achievement: { list: [] } };
  assert.deepEqual(libraryReuse.gamesToReload(storedEntry([described, first]), NOW), [first]);
  assert.equal(await libraryReuse.refuseReason(storedEntry([described, first]), {}, { now: NOW, appVersion: '3.12.10', inputsUnchanged: () => true }), '', 'owed art alone never costs a full scan');

  // Within the host's cooldown a reload asks nothing: no retry storm.
  const asked = host.state.art.length;
  const soon = await x360.getGameData(record.data, 'english', { fetchImpl: host.fetchImpl });
  assert.equal(host.state.art.length, asked);
  assert.equal(soon.artPending, true);

  // Later, with the host back: the art arrives and nothing is owed any more.
  t.mock.timers.tick(11 * 60 * 1000);
  host.state.online = true;
  const later = libraryReuse.withArtRetry(await x360.getGameData(record.data, 'english', { fetchImpl: host.fetchImpl }), record);
  for (const [slot, file] of [['portrait', 'boxartlg.jpg'], ['background', 'background.jpg'], ['icon', 'tile.png']]) {
    assert.ok(later.img[slot] && later.img[slot].endsWith(`/art/${file}`), slot);
  }
  assert.equal(later.img.overlay, true);
  assert.equal(later.artPending, undefined);
  assert.equal(later.retry, undefined);
  assert.deepEqual(libraryReuse.gamesToReload(storedEntry([described, later]), NOW), []);

  // And the landscape tile shows the marketplace key art rather than the portrait box.
  assert.equal(localSourceFallback(later.img, false), later.img.background);
  assert.equal(fillArt(later.img, {}, 'x360recomp').header, later.img.background);
});

test('a 404 is not owed: the host does not know the title, asking again would not help', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-art-retry-'));
  x360.setDataRoot(root);
  t.after(() => {
    x360.setDataRoot('');
    fs.rmSync(root, { recursive: true, force: true });
  });
  const host = fakeHost();
  const fetchImpl = async (url) => (new URL(url).hostname === 'download.xbox.com' ? { ok: false, status: 404 } : host.fetchImpl(url));

  const game = await x360.getGameData({ format: 'toml', titleId: TITLE }, 'english', { fetchImpl });

  assert.deepEqual(game.img, {});
  assert.equal(game.artPending, undefined);
});

test('a landscape tile takes raw key art before a portrait box, never a darkened Steam page', () => {
  const raw = { portrait: 'box.jpg', background: 'key.jpg', overlay: true, icon: 'tile.png' };
  assert.equal(localSourceFallback(raw, false), 'key.jpg');
  assert.equal(crossShapeFallbacks(raw, false)[0], 'key.jpg');

  // A background without the raw-art mark, or a Steam store page, is not a landscape cover.
  const steamPage = { portrait: 'box.jpg', background: 'https://cdn/steam/apps/1/page_bg_generated_v6b.jpg', overlay: true };
  assert.equal(rawKeyArt(steamPage), '');
  assert.equal(localSourceFallback(steamPage, false), 'box.jpg');
  assert.equal(localSourceFallback({ portrait: 'box.jpg', background: 'bg.jpg' }, false), 'box.jpg');
  assert.equal(crossShapeFallbacks({ portrait: 'box.jpg', background: 'bg.jpg' }, false)[0], 'box.jpg');

  // A portrait tile: the wide header first, then the key art, then a header that is only the icon.
  assert.equal(localSourceFallback({ header: 'wide.jpg', background: 'key.jpg', overlay: true }, true), 'wide.jpg');
  assert.equal(localSourceFallback({ header: 'tile.png', icon: 'tile.png', background: 'key.jpg', overlay: true }, true), 'key.jpg');
  assert.equal(localSourceFallback({ header: 'tile.png', icon: 'tile.png' }, true), 'tile.png');
  assert.equal(localSourceFallback({}, false), '');
});
