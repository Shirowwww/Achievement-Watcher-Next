'use strict';

// TrophyNX's folder copied off a Switch over FTP must land where trophynx.js reads it, a failed copy
// must leave the previous one whole, and nothing may ever be written to the console.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const { startFakeFtp, HANG } = require('../helpers/fakeFtpServer.js');
const { USER, storeText, rgbaPicture, writeStore, writeSnapshot } = require('../helpers/trophynx.js');
const switchFtp = require('../../app/parser/trophynxConsoleFtp.js');
const trophynx = require('../../app/parser/trophynx.js');
const greeny = require('../../app/parser/greeny.js');
const greenyFiles = require('../helpers/greeny.js');

const temp = makeTempDir('aw-switch-ftp-');
trophynx._setCacheRoot(path.join(temp, 'icon-cache'));
let run = 0;
const freshRoot = () => path.join(temp, `run-${(run += 1)}`, 'consoles', 'switch');

const BOTW = '01007EF00011E000';
const T0 = 1766300000;
const DATA = '/switch/TrophyNX';
const READ_ONLY = new Set(['USER', 'PASS', 'TYPE', 'PASV', 'EPSV', 'NLST', 'LIST', 'MLSD', 'CWD', 'RETR', 'QUIT']);

const list = (achievements) =>
  Buffer.from(`${JSON.stringify({ title_id: BOTW, name: 'Breath of the Wild', achievements: achievements.map((a) => ({ points: 10, tier: 'bronze', target: 1, desc: '', ...a })) })}\n`);
const LIST = list([
  { id: 'rise_and_shine', name: 'Rise and Shine' },
  { id: 'slate', name: 'Sheikah Slate', tier: 'silver' },
]);

function card(unlocks, extra = {}) {
  return {
    dirs: {
      '/switch': ['TrophyNX', 'TrophyNX.nro', 'Checkpoint'],
      [DATA]: ['unlocks', 'overlay', 'cache', 'log.txt'],
      [`${DATA}/unlocks`]: [`${USER}.json`, 'notes.txt'],
      [`${DATA}/overlay`]: [`${BOTW}.json`, 'module_status.json'],
      [`${DATA}/cache`]: ['icons', 'art', 'sounds'],
      [`${DATA}/cache/icons`]: [`${BOTW}.rgba`],
      [`${DATA}/cache/art`]: [BOTW, 'not-a-title'],
      [`${DATA}/cache/art/${BOTW}`]: ['slate.rgba', '..\\escape.rgba', 'x.png'],
      ...extra.dirs,
    },
    files: {
      [`${DATA}/unlocks/${USER}.json`]: Buffer.from(storeText(unlocks)),
      [`${DATA}/overlay/${BOTW}.json`]: LIST,
      [`${DATA}/cache/icons/${BOTW}.rgba`]: rgbaPicture(3, 2),
      [`${DATA}/cache/art/${BOTW}/slate.rgba`]: rgbaPicture(2, 2, [0, 200, 0]),
      ...extra.files,
    },
    accounts: extra.accounts || null,
  };
}

const options = (srv, extra = {}) => ({ host: '127.0.0.1', port: srv.port, timeoutMs: 1500, ...extra });

// Every file under a folder, relative path -> bytes.
function snapshotOf(dir) {
  const out = {};
  const walk = (sub) => {
    for (const entry of fs.readdirSync(path.join(dir, sub), { withFileTypes: true })) {
      const rel = path.join(sub, entry.name);
      if (entry.isDirectory()) walk(rel);
      else out[rel.split(path.sep).join('/')] = fs.readFileSync(path.join(dir, rel)).toString('base64');
    }
  };
  walk('');
  return out;
}

async function withServer(spec, work) {
  const srv = await startFakeFtp(spec);
  try {
    return await work(srv);
  } finally {
    await srv.close();
  }
}

test('the TrophyNX folder is copied and its game shows with its unlocks', async () => {
  const root = freshRoot();
  await withServer(card({ [`${BOTW}/rise_and_shine`]: T0 }), async (srv) => {
    const result = await switchFtp.importFromConsole(options(srv, { root }));
    assert.deepEqual(result, { port: srv.port, games: 1, unchanged: false });
    const commands = new Set(srv.log.map((line) => line.split(' ')[0].toUpperCase()));
    assert.deepEqual([...commands].filter((c) => !READ_ONLY.has(c)), [], 'nothing but reads is sent to the console');
  });
  assert.deepEqual(Object.keys(snapshotOf(path.join(root, 'TrophyNX'))).sort(), [
    `cache/art/${BOTW}/slate.rgba`,
    `cache/icons/${BOTW}.rgba`,
    `overlay/${BOTW}.json`,
    `unlocks/${USER}.json`,
  ]);
  const [record] = trophynx.scan(root);
  assert.equal(record.appid, `switch-${BOTW}`);
  const unlocks = await trophynx.getAchievements(record.data);
  assert.deepEqual(unlocks.map((u) => [u.id, u.achieved, u.earned_time]), [['rise_and_shine', true, T0]]);
  const game = await trophynx.getGameData(record.data);
  assert.ok(game.achievement.list.find((a) => a.name === 'slate').icon.endsWith('ach_slate.png'), 'the achievement art came along');
});

test('an import of the same files writes nothing, a newer store replaces the copy', async () => {
  const root = freshRoot();
  await withServer(card({ [`${BOTW}/rise_and_shine`]: T0 }), (srv) => switchFtp.importFromConsole(options(srv, { root })));
  const again = await withServer(card({ [`${BOTW}/rise_and_shine`]: T0 }), (srv) => switchFtp.importFromConsole(options(srv, { root })));
  assert.equal(again.unchanged, true);
  await withServer(card({ [`${BOTW}/rise_and_shine`]: T0, [`${BOTW}/slate`]: T0 + 9 }), (srv) => switchFtp.importFromConsole(options(srv, { root })));
  const [record] = trophynx.scan(root);
  assert.deepEqual((await trophynx.getAchievements(record.data)).map((u) => u.id), ['rise_and_shine', 'slate']);
});

test('an unreachable console or a transfer that hangs fails without touching the copy', async () => {
  const root = freshRoot();
  await withServer(card({ [`${BOTW}/rise_and_shine`]: T0 }), (srv) => switchFtp.importFromConsole(options(srv, { root })));
  const before = snapshotOf(path.join(root, 'TrophyNX'));

  const closed = await startFakeFtp({});
  const port = closed.port;
  await closed.close();
  await assert.rejects(switchFtp.importFromConsole({ host: '127.0.0.1', port, root, timeoutMs: 500 }), (err) => err.code === 'ftp-connect-failed');

  const hanging = card({ [`${BOTW}/rise_and_shine`]: T0, [`${BOTW}/slate`]: T0 + 1 }, { files: { [`${DATA}/unlocks/${USER}.json`]: HANG } });
  await withServer(hanging, (srv) => assert.rejects(switchFtp.importFromConsole(options(srv, { root, timeoutMs: 400 })), (err) => err.code === 'ftp-timeout'));
  await assert.rejects(switchFtp.importFromConsole({ host: '8.8.8.8', root }), (err) => err.code === 'ftp-host-not-local');
  assert.deepEqual(snapshotOf(path.join(root, 'TrophyNX')), before);
});

test('a store caught half-written on the console keeps the previous copy of that store', async () => {
  const root = freshRoot();
  await withServer(card({ [`${BOTW}/rise_and_shine`]: T0 }), (srv) => switchFtp.importFromConsole(options(srv, { root })));
  const store = path.join(root, 'TrophyNX', 'unlocks', `${USER}.json`);
  const before = fs.readFileSync(store, 'utf8');
  const half = card({}, { files: { [`${DATA}/unlocks/${USER}.json`]: Buffer.from(`{\n  "${BOTW}/sla`) } });
  await withServer(half, (srv) => switchFtp.importFromConsole(options(srv, { root })));
  assert.equal(fs.readFileSync(store, 'utf8'), before);
});

test('the login typed in Settings is used, and a server that wants one refuses anonymous', async () => {
  const spec = card({ [`${BOTW}/rise_and_shine`]: T0 }, { accounts: { switch: 'secret' } });
  await withServer(spec, async (srv) => {
    await assert.rejects(switchFtp.importFromConsole(options(srv, { root: freshRoot() })), (err) => err.code === 'ftp-login-refused');
    const result = await switchFtp.importFromConsole(options(srv, { root: freshRoot(), user: 'switch', password: 'secret' }));
    assert.equal(result.games, 1);
    assert.ok(srv.log.includes('USER switch'));
  });
});

test('a card without TrophyNX is reported, and the folder it had before 0.9.0 is read', async () => {
  await withServer({ dirs: { '/switch': ['Checkpoint'] } }, (srv) =>
    assert.rejects(switchFtp.importFromConsole(options(srv, { root: freshRoot() })), (err) => err.code === 'ftp-nothing-found')
  );
  const old = card({ [`${BOTW}/rise_and_shine`]: T0 });
  const rename = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k.replace(DATA, '/switch/SwitchAchievements'), v]));
  old.dirs = { ...rename(old.dirs), '/switch': ['SwitchAchievements'] };
  old.files = rename(old.files);
  const root = freshRoot();
  await withServer(old, (srv) => switchFtp.importFromConsole(options(srv, { root })));
  assert.equal(trophynx.scan(root).length, 1);
});

// The same card as card() but under another root, and the server settings that go with it.
function relocated(spec, from, to, extra) {
  const move = (map) => Object.fromEntries(Object.entries(map).map(([k, v]) => [k === from || k.startsWith(`${from}/`) ? to + k.slice(from.length) : k, v]));
  return { ...spec, dirs: { ...move(spec.dirs), ...extra.dirs }, files: move(spec.files), ...extra.server };
}

async function importsOne(spec) {
  const root = freshRoot();
  const result = await withServer(spec, (srv) => switchFtp.importFromConsole(options(srv, { root })));
  assert.equal(result.games, 1);
  return root;
}

test('a server whose LIST is DOS-style and has no NLST still gives the folder', async () => {
  const spec = card({ [`${BOTW}/rise_and_shine`]: T0 });
  await importsOne({ ...spec, nlst: false, listFormat: 'dos' });
});

test('a server that answers NLST of a path with nothing still gives the folder', async () => {
  await importsOne({ ...card({ [`${BOTW}/rise_and_shine`]: T0 }), nlstEmpty: true });
});

test('a server that ignores the path given to NLST and LIST is read through CWD', async () => {
  const spec = card({ [`${BOTW}/rise_and_shine`]: T0 });
  spec.dirs['/'] = ['atmosphere', 'bootloader', 'switch'];
  const root = await importsOne({ ...spec, ignoresPath: true });
  assert.equal(snapshotOf(path.join(root, 'TrophyNX'))[`unlocks/${USER}.json`] !== undefined, true);
});

test('a server whose root lists storages has the card under "1: SD Card"', async () => {
  const spec = relocated(card({ [`${BOTW}/rise_and_shine`]: T0 }), '/switch', '/1: SD Card/switch', {
    dirs: { '/': ['1: SD Card', '4: Installed games'], '/1: SD Card': ['atmosphere', 'switch'] },
    server: { listFormat: 'dos' },
  });
  await importsOne(spec);
});

test('a card where nothing is found says which folders were listed and what they held', async () => {
  await withServer({ dirs: { '/': ['switch'], '/switch': ['Checkpoint', 'Tesla Menu'] } }, (srv) =>
    assert.rejects(switchFtp.importFromConsole(options(srv, { root: freshRoot() })), (err) => {
      assert.equal(err.code, 'ftp-nothing-found');
      assert.match(err.detail, /\/switch: \[Checkpoint, Tesla Menu\]/);
      assert.match(err.detail, /\/switch \(CWD\)/);
      return true;
    })
  );
});

test('a game on a card in Folders and in the FTP copy stays one entry, from the copy written last', () => {
  const sd = path.join(temp, 'sd', 'switch', 'TrophyNX');
  writeSnapshot(sd, BOTW, 'Breath of the Wild', [{ id: 'rise_and_shine', name: 'Rise and Shine' }]);
  writeStore(sd, { [`${BOTW}/rise_and_shine`]: T0 });
  const root = freshRoot();
  const mirror = path.join(root, 'TrophyNX');
  writeSnapshot(mirror, BOTW, 'Breath of the Wild', [{ id: 'rise_and_shine', name: 'Rise and Shine' }]);
  writeStore(mirror, { [`${BOTW}/rise_and_shine`]: T0 });
  const older = new Date(Date.now() - 60000);
  for (const file of fs.readdirSync(path.join(sd, 'unlocks'))) fs.utimesSync(path.join(sd, 'unlocks', file), older, older);
  fs.utimesSync(path.join(sd, 'overlay', `${BOTW}.json`), older, older);

  const fromFolders = trophynx.scan(path.join(temp, 'sd'));
  const merged = trophynx.mergeNewest(fromFolders, trophynx.scan(root));
  assert.equal(merged.length, 1);
  assert.equal(merged[0].data.dataDir, mirror);
  assert.equal(trophynx.mergeNewest(trophynx.scan(root), fromFolders)[0].data.dataDir, mirror, 'whichever is read first');
});

const GREENY = '/config/greeny';
const greenyCard = (unlocked, extra = {}) => ({
  dirs: {
    '/config': ['greeny', 'sys-clk'],
    [GREENY]: ['unlocked', 'info', 'progress', 'games', 'config.ini'],
    [`${GREENY}/unlocked`]: [`${BOTW}.txt`, '..\\escape.txt'],
    [`${GREENY}/info`]: [`${BOTW}.txt`],
    [`${GREENY}/progress`]: [`${BOTW}.txt`],
    [`${GREENY}/games`]: [`${BOTW}.grx`],
  },
  files: {
    [`${GREENY}/unlocked/${BOTW}.txt`]: Buffer.from(unlocked),
    [`${GREENY}/info/${BOTW}.txt`]: Buffer.from(greenyFiles.INFO),
    [`${GREENY}/progress/${BOTW}.txt`]: Buffer.from('all_towers 7\n'),
    [`${GREENY}/games/${BOTW}.grx`]: Buffer.from('secret'),
    ...extra.files,
  },
});

test('Greeny comes along with TrophyNX or alone, its text files only', async () => {
  const both = card({ [`${BOTW}/slate`]: T0 });
  const alone = greenyCard(`first_shrine|${T0}|1\n`);
  const root = freshRoot();
  await withServer({ dirs: { ...both.dirs, ...alone.dirs }, files: { ...both.files, ...alone.files } }, async (srv) => {
    assert.equal((await switchFtp.importFromConsole(options(srv, { root }))).games, 2);
    assert.equal(srv.log.some((line) => /\.grx|config\.ini/.test(line)), false);
  });
  assert.deepEqual(Object.keys(snapshotOf(path.join(root, 'Greeny'))).sort(), ['info', 'progress', 'unlocked'].map((folder) => `${folder}/${BOTW}.txt`));
  assert.equal((await withServer(alone, (srv) => switchFtp.importFromConsole(options(srv, { root: freshRoot() })))).games, 1);
});

test('a Greeny file that arrives cut short, empty or too big keeps the unlocks already copied', async () => {
  const root = freshRoot();
  const read = () => [...greeny.readUnlocks(path.join(root, 'Greeny', 'unlocked', `${BOTW}.txt`)).keys()].sort();
  const pull = (text) => withServer(greenyCard(text), (srv) => switchFtp.importFromConsole(options(srv, { root })));
  await pull(`first_shrine|${T0}|1\nall_towers|${T0 + 1}|1\n`);
  for (const text of [`solo_es|${T0 + 2}|1\nfirst_shr`, '', 'x'.repeat(2 * 1024 * 1024)]) {
    await pull(text);
    assert.deepEqual(read(), ['all_towers', 'first_shrine', 'solo_es']);
  }
});
