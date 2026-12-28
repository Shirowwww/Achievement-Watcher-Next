'use strict';

/*
  A Steam appid looked up by title, through the store's search page in a hidden window. The caller
  (parser/epic.js) keeps a "no such game" answer for good, so a page that did not load must not
  read as one, and the same title written with other punctuation is the same title.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { mainProcessSource } = require('../helpers/mainProcessSource.js');

// `page(win)` plays what the store did once the search page was asked for.
function load(page) {
  const source = mainProcessSource();
  const cut = (from, to) => {
    const start = source.indexOf(from);
    const end = source.indexOf(to, start);
    assert.ok(start > 0 && end > start, `the slice from "${from}" was found`);
    return source.slice(start, end);
  };
  const opened = [];
  class FakeWindow extends EventEmitter {
    constructor() {
      super();
      this.webContents = Object.assign(new EventEmitter(), { setUserAgent() {}, executeJavaScript: async () => this.rows || [] });
      opened.push(this);
    }
    isDestroyed() {
      return this.destroyed === true;
    }
    close() {
      this.destroyed = true;
      this.emit('closed');
    }
    loadURL() {
      return new Promise((resolve, reject) => setImmediate(() => (page(this) === false ? reject(new Error('ERR_INTERNET_DISCONNECTED')) : resolve())));
    }
  }
  const body = [
    cut('// Async Epic lookups keep slow store', "ipcMain.handle('get-steam-appid-from-title'"),
    cut('function searchForSteamAppId', '\n}\n') + '\n}',
    'return resolveSteamAppidFromTitle;',
  ].join('\n');
  const resolve = new Function('BrowserWindow', 'debug', 'delay', body)(FakeWindow, { log() {} }, () => new Promise((done) => setTimeout(done, 1)));
  return { find: (title) => resolve({ title }), opened };
}

const listing = (...titles) => (win) => {
  win.rows = titles.map((title, index) => ({ appid: String(index + 1), title }));
  win.webContents.emit('did-navigate', {}, 'https://store.steampowered.com/search/', 200);
  win.webContents.emit('did-finish-load');
};

test('the same title with other punctuation is found', async () => {
  assert.equal(await load(listing('Another Game', 'Synthetic Hero 3 - Wild Run')).find('Synthetic Hero 3: Wild Run'), '2');
  assert.equal(await load(listing('Synthetic Hero (Classic)')).find('Synthetic Hero Classic'), '1');
});

test('a page that loaded without the game says it is not there', async () => {
  assert.equal(await load(listing('Another Game')).find('Synthetic Hero'), undefined);
});

test('a page that did not load is a failure, not "not on Steam"', async () => {
  const offline = (win) => {
    win.webContents.emit('did-fail-load', {}, -106, 'ERR_INTERNET_DISCONNECTED', 'https://store.steampowered.com/', true);
    return false;
  };
  const refused = (win) => {
    win.webContents.emit('did-navigate', {}, 'https://store.steampowered.com/search/', 429);
    win.webContents.emit('did-finish-load');
  };
  for (const page of [offline, refused]) {
    const search = load(page);
    await assert.rejects(search.find('Synthetic Hero'));
    assert.equal(search.opened[0].isDestroyed(), true, 'the hidden window is closed');
  }
});

test('a title with nothing to compare matches no game', async () => {
  const search = load(listing('Another Game'));
  assert.equal(await search.find('!?!'), undefined);
  await assert.rejects(search.find(undefined));
});
