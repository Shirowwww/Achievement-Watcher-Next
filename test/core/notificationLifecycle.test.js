'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('events');
const { watchPaint, tokenProbeSource, PREPARE_TIMEOUT_MS } = require('../../app/electron/notificationPaint.js');

// A popup window whose page answers each probe through `answer(token, script)`.
function fakePopup(answer) {
  const contents = new EventEmitter();
  const scripts = [];
  contents.executeJavaScript = (script) => {
    scripts.push(script);
    const token = /token: ("[^"]*")/.exec(script);
    return answer(token ? JSON.parse(token[1]) : null, script);
  };
  const win = new EventEmitter();
  win.webContents = contents;
  win.isDestroyed = () => false;
  return { win, contents, scripts };
}

function watch(win, options = {}) {
  const ipcMain = new EventEmitter();
  const reports = [];
  let tokens = 0;
  watchPaint({ win, ipcMain, report: (reason, ok) => reports.push([reason, ok]), newToken: () => `t${++tokens}`, ...options });
  return { ipcMain, reports };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('a popup whose text was painted and settled is visible', async () => {
  const { win, contents } = fakePopup((token) => Promise.resolve({ token, state: 'settled' }));
  const { ipcMain, reports } = watch(win);
  contents.emit('did-finish-load');
  ipcMain.emit('notification-render-ready', { sender: contents });
  await sleep(5);
  assert.deepEqual(reports, [['preset:settled', true]]);
});

test('a popup whose page never painted text has failed, and says so once', async () => {
  const { win, contents } = fakePopup((token) => Promise.resolve({ token, state: 'not-visible' }));
  const { reports } = watch(win, { signalWaitMs: 1 });
  contents.emit('did-finish-load');
  await sleep(20);
  win.emit('closed');
  assert.deepEqual(reports, [['no-signal:not-visible', false]]);
});

test('nothing painted before the deadline is a failure, even with the probe still running', async () => {
  const { win, contents } = fakePopup(() => new Promise(() => {}));
  const { reports } = watch(win, { prepareMs: 30, signalWaitMs: 1 });
  contents.emit('did-finish-load');
  await sleep(60);
  assert.deepEqual(reports, [['timeout', false]]);
});

test('a probe answering for a page that has since reloaded is ignored', async () => {
  const pending = [];
  const { win, contents } = fakePopup((token) => new Promise((resolve) => pending.push(() => resolve({ token, state: 'settled' }))));
  const { ipcMain, reports } = watch(win);
  contents.emit('did-finish-load');
  ipcMain.emit('notification-render-ready', { sender: contents });
  contents.emit('did-finish-load');
  pending[0]();
  await sleep(5);
  assert.deepEqual(reports, [], 'the first page is gone: its answer means nothing');
  ipcMain.emit('notification-render-ready', { sender: contents });
  pending[1]();
  await sleep(5);
  assert.deepEqual(reports, [['preset:settled', true]]);
});

test('the probe only looks for text as long as the deadline leaves', () => {
  let clock = 1000;
  const { win, contents, scripts } = fakePopup(() => new Promise(() => {}));
  const { ipcMain } = watch(win, { now: () => clock, prepareMs: 15000 });
  clock += 4000;
  contents.emit('did-finish-load');
  ipcMain.emit('notification-render-ready', { sender: contents });
  assert.match(scripts[0], /\(3000, 11000, 2\)\.then/);
  assert.equal(PREPARE_TIMEOUT_MS, 15000);
  assert.match(tokenProbeSource('a"b', 10, 20), /token: "a\\"b"/);
});
