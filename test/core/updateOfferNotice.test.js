'use strict';

/*
  One update offer, one notification (#255): the reminders of an unanswered offer stacked three
  identical toasts in the notification centre, and they stayed after the offer was answered.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { EventEmitter } = require('node:events');

const { createDesktopNotifier } = require(path.join(__dirname, '..', '..', 'app', 'electron', 'desktopNotification.js'));

class FakeNotification extends EventEmitter {
  static isSupported() {
    return true;
  }
  constructor(options) {
    super();
    this.options = options;
    this.closed = false;
    FakeNotification.created.push(this);
  }
  show() {
    this.shown = true;
  }
  close() {
    this.closed = true;
    this.emit('close');
  }
}

function notifier() {
  FakeNotification.created = [];
  return createDesktopNotifier({ Notification: FakeNotification, platform: 'win32' });
}

test('a reminder replaces the toast shown under the same key instead of adding one', async () => {
  const notices = notifier();
  await notices.notify({ title: 'Update available' }, () => {}, { key: 'update-offer' });
  await notices.notify({ title: 'Update available' }, () => {}, { key: 'update-offer' });
  await notices.notify({ title: 'Update available' }, () => {}, { key: 'update-offer' });
  const [first, second, third] = FakeNotification.created;
  assert.equal(first.closed, true);
  assert.equal(second.closed, true);
  assert.equal(third.closed, false, 'only the latest stays');
});

test('an offer answered in the window withdraws its toast; one already clicked is left to Windows', async () => {
  const notices = notifier();
  await notices.notify({ title: 'Update available' }, () => {}, { key: 'update-offer' });
  const [waiting] = FakeNotification.created;
  notices.dismiss('update-offer');
  assert.equal(waiting.closed, true);
  notices.dismiss('update-offer');
  notices.dismiss('never-shown');

  let opened = 0;
  await notices.notify({ title: 'Update available' }, () => (opened += 1), { key: 'update-offer' });
  const clicked = FakeNotification.created[1];
  clicked.emit('click');
  assert.equal(opened, 1);
  notices.dismiss('update-offer');
  assert.equal(clicked.closed, false, 'a clicked toast is already gone from the screen');
});

test('messages without a key never replace one another', async () => {
  const notices = notifier();
  await notices.notify({ title: 'AW Next updated' });
  await notices.notify({ title: 'Update not installed' });
  await notices.notify({ title: 'Update available' }, () => {}, { key: 'update-offer' });
  assert.deepEqual(
    FakeNotification.created.map((shown) => shown.closed),
    [false, false, false]
  );
});

test('the update offer is announced under one key and withdrawn once answered', () => {
  const init = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'electron', 'init.js'), 'utf8');
  const announce = init.slice(init.indexOf('function announceUpdateOffer('), init.indexOf('function remindPendingUpdateOffer('));
  assert.match(announce, /\.notify\(notice, openUpdateWindow, \{ key: UPDATE_OFFER_NOTICE \}\)/);
  const settle = init.slice(init.indexOf('function settleUpdatePrompt('), init.indexOf('function askAboutUpdate('));
  assert.match(settle, /cachedDesktopNotifier\.dismiss\(UPDATE_OFFER_NOTICE\)/);
});
