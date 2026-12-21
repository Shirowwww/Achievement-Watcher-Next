'use strict';

/*
  The copy the app pulls off a Switch over FTP is watched like a card in Folders: the first copy is a
  baseline, an unlock a later import brings is announced once, and an unlock the SD card in Folders
  already announced is not announced again when the FTP copy brings it.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-switchftpwatch-'));
const userData = path.join(temp, 'userdata');
process.env.AW_USER_DATA = userData;
process.on('exit', () => fs.rmSync(temp, { recursive: true, force: true }));

const { USER, storeText, writeStore, writeSnapshot } = require('../../test/helpers/trophynx.js');
const { startFakeFtp } = require('../../test/helpers/fakeFtpServer.js');
const switchFtp = require('../../app/parser/trophynxConsoleFtp.js');
const trophynx = require('../../app/parser/trophynx.js');
const trophynxWatch = require('../console/trophynxWatch.js');

const BOTW = '01007EF00011E000';
const T0 = 1766300000;
const DATA = '/switch/TrophyNX';
const ACHIEVEMENTS = [
  { id: 'a', name: 'First' },
  { id: 'b', name: 'Second' },
  { id: 'c', name: 'Third' },
];

const ctx = (calls) => ({
  options: {
    achievement: { lang: 'english' },
    achievement_source: { trophynx: true },
    notification: { notify: true, rumble: false },
    notification_transport: { mode: 'toast', websocket: false, winRT: true, balloon: false },
    notification_toast: { customToastAudio: '0', groupToast: false },
  },
  notify: async (payload) => calls.push(payload),
});

const listBytes = Buffer.from(`${JSON.stringify({ title_id: BOTW, name: 'Breath of the Wild', achievements: ACHIEVEMENTS.map((a) => ({ points: 10, tier: 'bronze', target: 1, desc: '', ...a })) })}\n`);
const unlocksOf = (ids) => Object.fromEntries(ids.map((id, i) => [`${BOTW}/${id}`, T0 + i]));

// One import off a fake Switch holding these unlocks.
async function importFromSwitch(ids) {
  const srv = await startFakeFtp({
    dirs: { '/switch': ['TrophyNX'], [DATA]: ['unlocks', 'overlay'], [`${DATA}/unlocks`]: [`${USER}.json`], [`${DATA}/overlay`]: [`${BOTW}.json`] },
    files: { [`${DATA}/unlocks/${USER}.json`]: Buffer.from(storeText(unlocksOf(ids))), [`${DATA}/overlay/${BOTW}.json`]: listBytes },
  });
  try {
    return await switchFtp.importFromConsole({ host: '127.0.0.1', port: srv.port, timeoutMs: 1500, root: trophynx.importedRoot(userData) });
  } finally {
    await srv.close();
  }
}

async function waitFor(condition, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end && !condition()) await new Promise((resolve) => setTimeout(resolve, 50));
}
const settle = () => new Promise((resolve) => setTimeout(resolve, 700));
const names = (calls) => calls.map((c) => [c.appid, c.achievementName]);

test('the first FTP copy is a baseline and an unlock a later import brings is announced once', async () => {
  fs.rmSync(userData, { recursive: true, force: true });
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'cfg', 'userdir.db'), '[]');
  const calls = [];
  try {
    await trophynxWatch.start(ctx(calls));
    await settle();
    await importFromSwitch(['a']);
    await settle();
    assert.deepEqual(calls, [], 'a copy that appears is not a burst of old unlocks');

    await importFromSwitch(['a', 'b']);
    await waitFor(() => calls.length > 0);
    await importFromSwitch(['a', 'b']);
    await settle();
  } finally {
    trophynxWatch.stop();
  }
  assert.deepEqual(names(calls), [[`switch-${BOTW}`, 'b']]);
  assert.equal(calls[0].achievementDisplayName, 'Second');
});

test('an unlock the SD card in Folders announced is not announced again by the FTP copy', async () => {
  fs.rmSync(userData, { recursive: true, force: true });
  const sdRoot = path.join(temp, 'sd');
  const sd = path.join(sdRoot, 'switch', 'TrophyNX');
  writeSnapshot(sd, BOTW, 'Breath of the Wild', ACHIEVEMENTS);
  writeStore(sd, unlocksOf(['a']));
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'cfg', 'userdir.db'), JSON.stringify([{ path: sdRoot, enabled: true }]));
  await importFromSwitch(['a']);

  const calls = [];
  try {
    await trophynxWatch.start(ctx(calls));
    await settle();
    writeStore(sd, unlocksOf(['a', 'b']));
    await waitFor(() => calls.length > 0);
    await settle();
    await importFromSwitch(['a', 'b']);
    await settle();
    assert.deepEqual(names(calls), [[`switch-${BOTW}`, 'b']], 'the SD card announced it, the FTP copy does not');

    await importFromSwitch(['a', 'b', 'c']);
    await waitFor(() => calls.length > 1);
  } finally {
    trophynxWatch.stop();
  }
  assert.deepEqual(names(calls), [
    [`switch-${BOTW}`, 'b'],
    [`switch-${BOTW}`, 'c'],
  ]);
});
