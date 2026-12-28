'use strict';

/*
  A port on a shadPS4 fork that RecompLauncher installed (GR2port) is watched from its own user
  folder: the Watchdog finds its list through the launcher's record, stays silent about what was
  unlocked before, and announces a trophy the port writes into its progress copy.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-shadps4portwatch-'));
const saved = { AW_USER_DATA: process.env.AW_USER_DATA, APPDATA: process.env.APPDATA, XDG_DATA_HOME: process.env.XDG_DATA_HOME };
process.env.AW_USER_DATA = path.join(temp, 'userData');
process.env.APPDATA = path.join(temp, 'AppData');
process.env.XDG_DATA_HOME = path.join(temp, 'AppData');
require('../util/userData.js').resetCache();

const watcher = require(path.join(__dirname, '..', 'console', 'shadps4Watch.js'));
const port = require(path.join(__dirname, '..', '..', 'test', 'helpers', 'shadps4Port.js'));
const { discover, handleChange } = watcher._internal;

test.after(() => {
  watcher.stop();
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(temp, { recursive: true, force: true });
});

function context() {
  const sent = [];
  return {
    sent,
    options: {
      achievement: { lang: 'english' },
      achievement_source: { shadps4: true },
      notification: { notify: true, rumble: false },
      notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
      notification_toast: { customToastAudio: '0', groupToast: false },
    },
    notify: async (payload) => {
      sent.push(payload);
    },
  };
}

test('a trophy GR2port saves in its userdata is announced, what it had before stays silent', async () => {
  const root = path.join(temp, 'Games+', '_PC Ports', '_RecompLauncher', 'gr2port');
  const installed = port.makePort(root, { unlocked: { '001': 1764500000 } });
  const dataDir = path.join(process.env.APPDATA, 'com.recomplauncher.app');
  fs.mkdirSync(dataDir, { recursive: true });
  const record = { id: 'gr2port', name: 'GR2port', path: root, exe: port.PROGRAM, mode: 'own' };
  fs.writeFileSync(path.join(dataDir, 'library.json'), JSON.stringify({ installed: { gr2port: record }, settings: { library_dir: path.dirname(root) } }));

  const target = discover().find((entry) => entry.appid === port.NPCOMMID);
  assert.ok(target, 'the port is found through the launcher record');
  assert.equal(target.statePath, installed.statePath);

  const ctx = context();
  await handleChange(target, null, ctx);
  assert.equal(ctx.sent.length, 0, 'the first look only records what is there');

  port.unlock(installed.statePath, { '001': 1764500000, '002': 1764600000 });
  await handleChange(target, installed.statePath, ctx);
  assert.equal(ctx.sent.length, 1);
  assert.equal(ctx.sent[0].source, 'PS4 Recomp', 'announced as the recompiled port it is');
  assert.equal(ctx.sent[0].appid, port.NPCOMMID);
  assert.equal(ctx.sent[0].gameDisplayName, port.TITLE);
  assert.equal(ctx.sent[0].achievementName, '2');
  assert.equal(ctx.sent[0].achievementDisplayName, 'Dusty Returns');
  assert.equal(ctx.sent[0].time, 1764600000);
  assert.ok(ctx.sent[0].icon && ctx.sent[0].icon.endsWith('TROP002.PNG'));
});

// shadPS4 saves this file in place: caught cut, it read as "nothing unlocked" and every trophy came back.
test('a trophy file caught cut keeps the baseline, so nothing is announced twice', async () => {
  const target = discover().find((entry) => entry.appid === port.NPCOMMID);
  const ctx = context();
  await handleChange(target, null, ctx);
  const whole = fs.readFileSync(target.statePath);
  for (const broken of ['', whole.subarray(0, 60)]) {
    fs.writeFileSync(target.statePath, broken);
    await handleChange(target, target.statePath, ctx);
    fs.writeFileSync(target.statePath, whole);
    await handleChange(target, target.statePath, ctx);
    assert.deepEqual(ctx.sent, []);
  }
});
