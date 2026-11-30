'use strict';

// An Xbox 360 profile copied over Aurora's FTP must land where x360Profile.js reads it, and nothing a
// console names may steer what is fetched or where it is written.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const { startFakeFtp } = require('../helpers/fakeFtpServer.js');
const { buildGpd, buildStfs } = require('../helpers/x360Profile.js');
const x360Ftp = require('../../app/parser/x360ConsoleFtp.js');
const x360Profile = require('../../app/parser/x360Profile.js');
const stfs = require('../../app/parser/stfs.js');

const temp = makeTempDir('aw-x360-ftp-');
let run = 0;
const freshRoot = () => path.join(temp, `run-${(run += 1)}`, 'consoles', 'x360');

const ID = 'E0000123456789AB';
const OTHER = 'E00009876543210F';
const CONTENT = '/Hdd1/Content';
const remoteOf = (id) => `${CONTENT}/${id}/FFFE07D1/00010000/${id}`;

function profile(gamertag, earned = [1]) {
  const gpd = buildGpd({
    title: 'Racing',
    achievements: [1, 2].map((id) => ({ id, name: `Lap ${id}`, gamerscore: 10, earnedAt: earned.includes(id) ? new Date('2015-07-26T09:08:30Z') : null })),
  });
  const buf = buildStfs([{ name: '4D5307E6.gpd', data: gpd, blocks: [1] }]);
  const name = Buffer.from(gamertag, 'utf16le').swap16();
  name.copy(buf, 0x411);
  return buf;
}

function server(extra = {}) {
  return startFakeFtp({
    dirs: {
      [CONTENT]: ['0000000000000000', ID, 'notaprofile', '..\\..\\E000AAAAAAAAAAAA', 'E000BBBBBBBBBBBB.tmp', OTHER],
      [`${CONTENT}/${ID}/FFFE07D1/00010000`]: [ID, 'evil.bin'],
      // A folder named like a profile whose file is missing is not offered.
      [`${CONTENT}/${OTHER}/FFFE07D1/00010000`]: ['something-else'],
    },
    files: { [remoteOf(ID)]: profile('Gamer One') },
    ...extra,
  });
}

const options = (srv, extra = {}) => ({ host: '127.0.0.1', port: srv.port, timeoutMs: 1500, ...extra });

test('the profiles are found under Hdd1 and only folders with a profile file are offered', async () => {
  const srv = await server();
  try {
    const result = await x360Ftp.listConsoleProfiles(options(srv, { root: freshRoot() }));
    assert.deepEqual(result, { port: srv.port, profiles: [{ id: ID, name: '' }] });
  } finally {
    await srv.close();
  }
});

test('an import copies the profile where the library reads it, with its gamertag', async () => {
  const srv = await server();
  const root = freshRoot();
  try {
    const result = await x360Ftp.importFromConsole(options(srv, { root }));
    assert.deepEqual(result, { port: srv.port, profile: ID, name: 'Gamer One', titles: 1, unchanged: false });
    const file = path.join(root, ID, ID);
    assert.deepEqual(x360Profile.findProfiles(root), [file]);
    assert.deepEqual(x360Profile.scan(root).map((g) => g.appid), ['4D5307E6']);
    assert.equal(stfs.readDisplayName(fs.readFileSync(file)), 'Gamer One');
    // A second listing names the profile from the copy kept.
    const listed = await x360Ftp.listConsoleProfiles(options(srv, { root }));
    assert.deepEqual(listed.profiles, [{ id: ID, name: 'Gamer One' }]);
    // The same bytes again leave the copy alone; no temporary file is left beside it.
    const again = await x360Ftp.importFromConsole(options(srv, { root, profile: ID.toLowerCase() }));
    assert.equal(again.unchanged, true);
    assert.deepEqual(fs.readdirSync(path.dirname(file)), [ID]);
  } finally {
    await srv.close();
  }
});

test('hostile remote names are never listed, fetched or written', async () => {
  const srv = await server();
  const root = freshRoot();
  try {
    await x360Ftp.importFromConsole(options(srv, { root }));
    const asked = srv.log.filter((line) => /^(RETR|NLST|LIST) /.test(line)).join('\n');
    assert.doesNotMatch(asked, /\.\.|notaprofile|evil|\.tmp|AAAAAAAAAAAA|0000000000000000\/FFFE07D1/);
    assert.deepEqual(srv.log.filter((line) => line.startsWith('RETR')), [`RETR ${remoteOf(ID)}`]);
    assert.deepEqual(fs.readdirSync(root), [ID]);
  } finally {
    await srv.close();
  }
});

test('a profile id that is not one of the console profiles is refused before anything is fetched', async () => {
  const srv = await server();
  try {
    await assert.rejects(x360Ftp.importFromConsole(options(srv, { root: freshRoot(), profile: '..\\..\\x' })), (err) => err.code === 'ftp-profile-missing');
    await assert.rejects(x360Ftp.importFromConsole(options(srv, { root: freshRoot(), profile: OTHER })), (err) => err.code === 'ftp-profile-missing');
    assert.equal(srv.log.filter((line) => line.startsWith('RETR')).length, 0);
  } finally {
    await srv.close();
  }
});

test('a file that is not a profile, or past the size cap, is not saved', async () => {
  const srv = await server({ files: { [remoteOf(ID)]: Buffer.from('PIRS not really a package') } });
  const root = freshRoot();
  try {
    await assert.rejects(x360Ftp.importFromConsole(options(srv, { root })), (err) => err.code === 'ftp-not-a-profile');
  } finally {
    await srv.close();
  }
  const big = await server();
  try {
    await assert.rejects(x360Ftp.importFromConsole(options(big, { root, maxProfileBytes: 1024 })), (err) => err.code === 'ftp-too-large');
  } finally {
    await big.close();
  }
  assert.equal(fs.existsSync(path.join(root, ID)), false);
});

test("Aurora's default login is sent, then the older one, and a refusal of both is worded", async () => {
  const srv = await server({ accounts: { xbox: 'xbox' } });
  try {
    const result = await x360Ftp.listConsoleProfiles(options(srv, { root: freshRoot() }));
    assert.equal(result.profiles.length, 1);
    assert.deepEqual(srv.log.filter((line) => line.startsWith('USER')).slice(0, 2), ['USER xboxftp', 'USER xbox']);
  } finally {
    await srv.close();
  }
  const closed = await server({ accounts: { someone: 'secret' } });
  try {
    await assert.rejects(x360Ftp.listConsoleProfiles(options(closed, { root: freshRoot() })), (err) => err.code === 'ftp-login-refused');
  } finally {
    await closed.close();
  }
});

test('a console with no profile, a public address and a missing root are refused', async () => {
  const srv = await startFakeFtp({ dirs: { [CONTENT]: ['0000000000000000'] } });
  try {
    await assert.rejects(x360Ftp.listConsoleProfiles(options(srv, { root: freshRoot() })), (err) => err.code === 'ftp-nothing-found');
  } finally {
    await srv.close();
  }
  await assert.rejects(x360Ftp.listConsoleProfiles({ host: '8.8.8.8', root: freshRoot() }), (err) => err.code === 'ftp-host-not-local');
  await assert.rejects(x360Ftp.importFromConsole({ host: '127.0.0.1' }), /absolute root/);
});
