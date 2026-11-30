'use strict';

/*
  An Xbox 360 profile read off a modded console (RGH/JTAG) over Aurora's FTP, the twin of the PS3/PS4
  import in psnConsoleFtp.js. The profile file is copied to <userData>/consoles/x360/<id>/<id>, which
  x360Profile.js reads like a profile copied by hand. Nothing is ever written to the console.

  Everything the console sends is untrusted: only known folders are listed, a remote name is matched
  against a strict pattern before it is used, the download has a size cap and lands in memory, and
  the local path is built from the checked profile id only.
*/

const fs = require('node:fs');
const path = require('node:path');
const { FtpClient, FtpError, resolveLocalHost, parsePort, DEFAULT_TIMEOUT_MS } = require('../util/ftpClient.js');
const { writeFileAtomicSync } = require('../util/replaceFile.js');
const stfs = require('./stfs.js');
const x360Profile = require('./x360Profile.js');

const DEFAULT_PORT = 21;
// Aurora's default login, then the one older dashboards shipped with; the first one accepted is kept.
const LOGINS = [
  { user: 'xboxftp', password: 'xboxftp' },
  { user: 'xbox', password: 'xbox' },
];
// Aurora names the internal drive Hdd1; a server that keeps the case of the device name says HDD1.
const DRIVES = ['/Hdd1', '/HDD1'];
// A profile's folder sits in Content; copies of the layout that nest it in the shared folder are read too.
const PARENTS = ['Content', 'Content/0000000000000000'];
const SHARED_FOLDER = '0000000000000000';
const PROFILE_DIR = 'FFFE07D1/00010000';
const PROFILE_RE = /^[0-9a-f]{16}$/i;
const MAX_PROFILES = 16;
const MAX_NAME_CHARS = 64;
const HEADER_BYTES = 0x1000;

// Not an FtpError: the console answered, the request itself cannot be served.
const choiceError = (code) => Object.assign(new Error(code), { code });

const printable = (value) =>
  String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim()
    .slice(0, MAX_NAME_CHARS);

const isLoginRefused = (err) => err instanceof FtpError && /^ftp-5\d\d$/.test(err.code);

// ---- Session ----------------------------------------------------------------------------------

/*
  One logical connection, opened again after a transfer that timed out or went over its cap. Each
  known login is tried in turn on the first connection; the one accepted is reused for the next.
*/
function makeSession(factory, address, port, timeoutMs) {
  let client = null;
  let login = null;
  const open = async (account) => {
    const candidate = factory({ host: address, port, timeoutMs, ...account });
    try {
      await candidate.connect();
      return candidate;
    } catch (err) {
      await candidate.close();
      throw err;
    }
  };
  const ensure = async () => {
    if (client && client.usable) return client;
    for (const account of login ? [login] : LOGINS) {
      try {
        client = await open(account);
        login = account;
        return client;
      } catch (err) {
        if (!isLoginRefused(err)) throw err;
      }
    }
    throw new FtpError('ftp-login-refused');
  };
  return {
    ensure,
    async list(dir) {
      const live = await ensure();
      try {
        return await live.list(dir);
      } catch (err) {
        // A refused path is a folder this console does not have; a timeout or a drop is not.
        if (err instanceof FtpError && /^ftp-[45]\d\d$/.test(err.code)) return [];
        throw err;
      }
    },
    async fetch(remote, maxBytes) {
      return (await ensure()).retrieve(remote, maxBytes);
    },
    close: async () => (client ? client.close() : undefined),
  };
}

// ---- Profiles ---------------------------------------------------------------------------------

// The profiles of one Content folder: a 16-digit folder whose 00010000 folder holds the file of the same name.
async function profilesIn(session, dir, found) {
  const ids = (await session.list(dir)).filter((name) => PROFILE_RE.test(name) && name !== SHARED_FOLDER).slice(0, MAX_PROFILES);
  for (const id of ids) {
    if (found.length >= MAX_PROFILES || found.some((p) => p.id === id.toUpperCase())) continue;
    const files = await session.list(`${dir}/${id}/${PROFILE_DIR}`);
    const file = files.find((name) => name.toLowerCase() === id.toLowerCase());
    if (file) found.push({ id: id.toUpperCase(), remote: `${dir}/${id}/${PROFILE_DIR}/${file}` });
  }
}

// The profiles of the first drive spelling that has any.
async function findProfiles(session) {
  for (const drive of DRIVES) {
    const found = [];
    for (const parent of PARENTS) await profilesIn(session, `${drive}/${parent}`, found);
    if (found.length) return found;
  }
  return [];
}

// The profile asked for, else the only one: two profiles would need two imports anyway.
function pickProfile(profiles, wanted) {
  if (wanted) {
    const chosen = profiles.find((p) => p.id === wanted);
    if (!chosen) throw choiceError('ftp-profile-missing');
    return chosen;
  }
  if (profiles.length > 1) throw choiceError('ftp-profile-needed');
  return profiles[0];
}

const localCopy = (root, id) => path.join(root, id, id);

// The gamertag of a profile imported before: reading it off the console would mean copying the whole file.
function localName(root, id) {
  let fd;
  try {
    fd = fs.openSync(localCopy(root, id), 'r');
    const header = Buffer.alloc(HEADER_BYTES);
    const read = fs.readSync(fd, header, 0, HEADER_BYTES, 0);
    return printable(stfs.readDisplayName(header.subarray(0, read)));
  } catch {
    return '';
  } finally {
    if (fd !== undefined) fs.closeSync(fd);
  }
}

// ---- Connection -------------------------------------------------------------------------------

function importRootOf(options) {
  if (!options.root || !path.isAbsolute(String(options.root))) throw new Error('x360ConsoleFtp needs an absolute root folder');
  return String(options.root);
}

/*
  Connects to the console and hands `work` the profiles found. `port` empty means 21. Rejects with
  an FtpError code the Settings card can word.
*/
async function withConsole(options, work) {
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const address = await resolveLocalHost(options.host, { allowPublic: options.allowPublic === true, lookup: options.lookup, timeoutMs });
  const port = parsePort(options.port, DEFAULT_PORT);
  const factory = options.ftpFactory || ((opts) => new FtpClient(opts));
  const session = makeSession(factory, address, port, timeoutMs);
  try {
    await session.ensure();
    const profiles = await findProfiles(session);
    if (!profiles.length) throw new FtpError('ftp-nothing-found');
    return await work(session, profiles, port);
  } finally {
    await session.close();
  }
}

// The console's profiles for the Settings card: { port, profiles: [{ id, name }] }.
async function listConsoleProfiles(options = {}) {
  const root = importRootOf(options);
  return withConsole(options, async (_session, profiles, port) => ({
    port,
    profiles: profiles.map(({ id }) => ({ id, name: localName(root, id) })),
  }));
}

function titleCount(file) {
  try {
    return x360Profile.readProfile(file).length;
  } catch {
    return 0;
  }
}

/*
  Copies one profile into `root`, replacing the previous copy in one step so a scan never reads half
  a file. Resolves to { port, profile, name, titles, unchanged }.
*/
async function importFromConsole(options = {}) {
  const root = importRootOf(options);
  const wanted = options.profile ? String(options.profile).toUpperCase() : '';
  if (wanted && !PROFILE_RE.test(wanted)) throw choiceError('ftp-profile-missing');
  return withConsole(options, async (session, profiles, port) => {
    const chosen = pickProfile(profiles, wanted);
    const bytes = await session.fetch(chosen.remote, options.maxProfileBytes || x360Profile.MAX_PROFILE_BYTES);
    if (bytes.toString('latin1', 0, 4) !== 'CON ' || !stfs.openPackage(bytes)) throw choiceError('ftp-not-a-profile');
    const file = localCopy(root, chosen.id);
    const previous = fs.existsSync(file) ? fs.readFileSync(file) : null;
    // The same bytes again leave the file alone, so the library is not rebuilt for nothing.
    const unchanged = Boolean(previous && previous.equals(bytes));
    if (!unchanged) writeFileAtomicSync(file, bytes);
    return { port, profile: chosen.id, name: printable(stfs.readDisplayName(bytes)), titles: titleCount(file), unchanged };
  });
}

module.exports = { importFromConsole, listConsoleProfiles, DEFAULT_PORT };
