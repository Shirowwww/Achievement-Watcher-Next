'use strict';

// The Cover menu of a tile when the network or the disk lets it down: the real menu code of app.js.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { lift } = require('../helpers/liftSource');
const replaceFile = require('../../app/util/replaceFile.js');

const appJs = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'app.js'), 'utf8');
const between = (from, to) => {
  const start = appJs.indexOf(from);
  assert.notEqual(start, -1, from);
  return appJs.slice(start, appJs.indexOf(to, start));
};
const t = (key) => key;

function coverMenu(root, { online, saves = true }) {
  const cache = path.join(root, 'cache', '10');
  fs.mkdirSync(cache, { recursive: true });
  fs.writeFileSync(path.join(cache, 'header.jpg'), 'old');
  const shown = [];
  const removed = [];
  const header = { value: 'url("old")', first() { return this; }, css(name) { return typeof name === 'string' ? this.value : ((this.value = name.backgroundImage), this); } };
  const fetchCover = async () => {
    header.value = 'none';
    if (!online) return { ok: false };
    fs.mkdirSync(cache, { recursive: true });
    fs.writeFileSync(path.join(cache, 'header.jpg'), 'new');
    header.value = 'url("new")';
    return { ok: true };
  };
  const items = {};
  const block = between('            const refetchDefaultCover = async', "            coverMenu.append(\n              new MenuItem({\n                label: t('choose-local-image'");
  const names = ['redownloadCover'].filter((name) => appJs.includes(`\nasync function ${name}(`));
  const globals = { fs, path, ...replaceFile, debug: { warn() {}, log() {} } };
  const helpers = names.length ? lift(appJs, names, globals) : {};
  const scope = {
    ...globals,
    ...helpers,
    t,
    appid: '10',
    coverGame: { appid: '10', img: {} },
    coverCacheAppid: '10',
    catalogAppid: '10',
    coverOrientation: 'landscape',
    defaultCoverUrl: () => 'https://cdn/header.jpg',
    sourceIdentity: { readsEmulatorData: () => false },
    $: () => header,
    applyCoverWithFallback: fetchCover,
    recoverLibraryCover: async () => (online ? { path: 'file:///new', source: 'https://cdn/new.jpg' } : { path: null }),
    applyCoverBackground: (appid, value) => (header.value = value),
    coverStore: { remove: () => removed.push('override'), persist: () => (saves ? 'file:///new' : null) },
    reloadCoverOverrides() {},
    appIconCacheDir: (dir, id) => path.join(dir, 'cache', id),
    getUserDataPath: () => root,
    promptText: async () => '20',
    openCoverPicker() {},
    remote: { getCurrentWindow() {}, dialog: { showMessageBox: (box) => shown.push(box.message), showMessageBoxSync: (box) => shown.push(box.message) } },
    Menu: class { append(item) { items[item.label] = item.click; } },
    MenuItem: class { constructor(options) { Object.assign(this, options); } },
  };
  new Function(...Object.keys(scope), block)(...Object.values(scope));
  return { items, shown, removed, header, cached: () => fs.readFileSync(path.join(cache, 'header.jpg'), 'utf8'), folders: () => fs.readdirSync(path.join(root, 'cache')) };
}

const withFolder = async (run) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-cover-'));
  try {
    await run(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
};

test('a cover that cannot be downloaded again keeps the one there was', async () => {
  await withFolder(async (root) => {
    const menu = coverMenu(root, { online: false });
    await menu.items['re-download-cover']();
    assert.equal(menu.cached(), 'old');
    assert.deepEqual(menu.folders(), ['10']);
    assert.deepEqual(menu.removed, [], 'the picture the user chose stays chosen');
    assert.equal(menu.header.value, 'url("old")');
    assert.deepEqual(menu.shown, ['artwork-fetch-failed']);
  });
});

test('a cover downloaded again replaces the old one', async () => {
  await withFolder(async (root) => {
    const menu = coverMenu(root, { online: true });
    await menu.items['re-download-cover']();
    assert.equal(menu.cached(), 'new');
    assert.deepEqual(menu.folders(), ['10']);
    assert.deepEqual(menu.removed, ['override']);
    assert.equal(menu.header.value, 'url("new")');
    assert.deepEqual(menu.shown, []);
  });
});

test('a cover from another Steam AppID that cannot be saved says so', async () => {
  await withFolder(async (root) => {
    const menu = coverMenu(root, { online: true, saves: false });
    await menu.items['use-another-steam-appid']().catch(() => {});
    assert.deepEqual(menu.shown, ['could-not-set-cover']);
  });
});
