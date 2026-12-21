'use strict';

/*
  A minimal passive-mode FTP client on node:net, read-only: USER/PASS, TYPE I, PASV or EPSV, NLST or
  LIST, RETR, QUIT. Made for a console on the home network (webMAN on a PS3, GoldHEN on a PS4), so it
  is strict where a general client is lenient: every wait has a timeout, every transfer a size cap,
  and the address a server announces for its data connection is never used.
*/

const net = require('node:net');
const dns = require('node:dns');

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_MAX_FILE_BYTES = 64 * 1024 * 1024;
const MAX_LISTING_BYTES = 1024 * 1024;
const MAX_LISTING_ENTRIES = 10000;
const MAX_REPLY_BYTES = 16 * 1024;
const MAX_HOST_LENGTH = 253;
const HOSTNAME_RE = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i;
const UNIX_LINE_RE = /^([-dlsbcp?])[rwxsStT?-]{9}[+@.]?\s+\d+\s+(?:\S+\s+){1,2}\d+\s+(?:[A-Za-z]{3}\s+\d{1,2}\s+(?:\d{1,2}:\d{2}|\d{4})\s+)?(.+)$/;
const DOS_LINE_RE = /^\d{2}-\d{2}-\d{2,4}\s+\d{1,2}:\d{2}(?:\s?[AP]M)?\s+(?:<[A-Z]+>|\d+)\s+(.+)$/i;
const MLSD_LINE_RE = /^((?:[A-Za-z.-]+=[^;]*;)+) (.+)$/;
const ZONE_RE = /^[A-Za-z0-9_.~-]{1,32}$/;

class FtpError extends Error {
  constructor(code, detail) {
    super(detail ? `${code}: ${detail}` : code);
    this.name = 'FtpError';
    this.code = code;
    this.detail = detail || '';
  }
}

// ---- Host and port ----------------------------------------------------------------------------

function isLocalIPv4(ip) {
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

// RFC 1918 and loopback, link-local, fc00::/7: the addresses a console at home can have.
function isLocalAddress(address) {
  const ip = String(address || '').split('%')[0].toLowerCase();
  if (net.isIPv4(ip)) return isLocalIPv4(ip);
  if (!net.isIPv6(ip)) return false;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
  if (mapped) return net.isIPv4(mapped[1]) && isLocalIPv4(mapped[1]);
  if (ip === '::1') return true;
  const first = parseInt(ip.split(':')[0] || '0', 16);
  return (first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80;
}

function normalizeHost(value) {
  let host = String(value ?? '').trim();
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);
  if (!host || host.length > MAX_HOST_LENGTH) return '';
  const [address, zone] = host.split('%');
  if (net.isIPv6(address)) return zone === undefined || ZONE_RE.test(zone) ? host : '';
  if (host.includes('%')) return '';
  return net.isIPv4(host) || HOSTNAME_RE.test(host) ? host : '';
}

/*
  The address to connect to. A name is resolved here, once, and every address it gives must be local:
  connecting to the checked address (not the name again) leaves no room for a DNS rebind.
*/
async function resolveLocalHost(value, { allowPublic = false, lookup = dns.promises.lookup, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  const host = normalizeHost(value);
  if (!host) throw new FtpError('ftp-host-invalid');
  if (net.isIP(host.split('%')[0])) {
    if (!allowPublic && !isLocalAddress(host)) throw new FtpError('ftp-host-not-local');
    return host;
  }
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new FtpError('ftp-host-unresolved')), timeoutMs);
  });
  try {
    const found = await Promise.race([Promise.resolve(lookup(host, { all: true })), timeout]);
    const addresses = (Array.isArray(found) ? found : [found]).map((entry) => entry && entry.address).filter(Boolean);
    if (addresses.length === 0) throw new FtpError('ftp-host-unresolved');
    if (!allowPublic && !addresses.every(isLocalAddress)) throw new FtpError('ftp-host-not-local');
    return addresses[0];
  } catch (err) {
    throw err instanceof FtpError ? err : new FtpError('ftp-host-unresolved');
  } finally {
    clearTimeout(timer);
  }
}

function parsePort(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const text = String(value);
  const port = Number(text);
  if (!/^\d{1,5}$/.test(text) || port < 1 || port > 65535) throw new FtpError('ftp-port-invalid');
  return port;
}

// ---- Client -----------------------------------------------------------------------------------

function openSocket(host, port, timeoutMs) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    const fail = (code) => {
      clearTimeout(timer);
      socket.destroy();
      reject(new FtpError(code));
    };
    const timer = setTimeout(() => fail('ftp-timeout'), timeoutMs);
    socket.once('connect', () => {
      clearTimeout(timer);
      socket.removeAllListeners('error');
      resolve(socket);
    });
    socket.once('error', () => fail('ftp-connect-failed'));
  });
}

// Reads a transfer to its end; a byte past the cap, or a quiet socket, ends it with an error.
function collect(socket, maxBytes, timeoutMs) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let settled = false;
    const done = (err) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (err) reject(err);
      else resolve(Buffer.concat(chunks));
    };
    socket.setTimeout(timeoutMs, () => done(new FtpError('ftp-timeout')));
    socket.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) done(new FtpError('ftp-too-large'));
      else chunks.push(chunk);
    });
    socket.on('error', () => done(new FtpError('ftp-closed')));
    socket.on('close', () => done());
  });
}

const isRefusal = (err) => err instanceof FtpError && /^ftp-[45]\d\d$/.test(err.code);

const safeArgument = (value) => {
  const text = String(value);
  if (!text || /[\r\n\0]/.test(text)) throw new FtpError('ftp-bad-argument');
  return text;
};

class FtpClient {
  constructor({ host, port = 21, user = 'anonymous', password = 'anonymous@', timeoutMs = DEFAULT_TIMEOUT_MS, maxFileBytes = DEFAULT_MAX_FILE_BYTES } = {}) {
    this.host = host;
    this.port = port;
    this.user = user;
    this.password = password;
    this.timeoutMs = timeoutMs;
    this.maxFileBytes = maxFileBytes;
    this.socket = null;
    this.usable = false;
    this.inbox = '';
    this.waiting = null;
  }

  async connect() {
    this.socket = await openSocket(this.host, this.port, this.timeoutMs);
    this.usable = true;
    this.socket.on('data', (chunk) => {
      this.inbox += chunk.toString('latin1');
      if (this.inbox.length > MAX_REPLY_BYTES) this.drop(new FtpError('ftp-bad-reply'));
      else this.deliver();
    });
    this.socket.on('error', () => this.drop(new FtpError('ftp-closed')));
    this.socket.on('close', () => this.drop(new FtpError('ftp-closed')));
    this.expect(await this.reply(), '2');
    const user = await this.command(`USER ${safeArgument(this.user)}`);
    if (user.code === 331) this.expect(await this.command(`PASS ${safeArgument(this.password)}`), '2');
    else this.expect(user, '2');
    this.expect(await this.command('TYPE I'), '2');
  }

  // A fatal failure (timeout, cap, lost link) ends the session: the next call must connect again.
  drop(err) {
    this.usable = false;
    if (this.socket) this.socket.destroy();
    if (this.waiting) {
      const { reject, timer } = this.waiting;
      clearTimeout(timer);
      this.waiting = null;
      reject(err);
    }
  }

  takeReply() {
    const lines = this.inbox.split('\r\n');
    const first = /^(\d{3})([ -])/.exec(lines[0] || '');
    if (!first) return lines.length > 1 ? { code: 0, text: lines[0] } : null;
    for (let i = 0; i < lines.length - 1; i += 1) {
      if (lines[i].startsWith(`${first[1]} `)) {
        this.inbox = lines.slice(i + 1).join('\r\n');
        return { code: Number(first[1]), text: lines.slice(0, i + 1).join('\n') };
      }
    }
    return null;
  }

  deliver() {
    if (!this.waiting) return;
    const reply = this.takeReply();
    if (!reply) return;
    const { resolve, reject, timer } = this.waiting;
    clearTimeout(timer);
    this.waiting = null;
    if (reply.code === 0) reject(new FtpError('ftp-bad-reply'));
    else resolve(reply);
  }

  reply() {
    if (!this.usable) return Promise.reject(new FtpError('ftp-closed'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.drop(new FtpError('ftp-timeout')), this.timeoutMs);
      this.waiting = { resolve, reject, timer };
      this.deliver();
    });
  }

  async command(line) {
    if (!this.usable) throw new FtpError('ftp-closed');
    this.socket.write(`${line}\r\n`);
    return this.reply();
  }

  expect(reply, prefix) {
    if (!String(reply.code).startsWith(prefix)) throw new FtpError(`ftp-${reply.code}`);
    return reply;
  }

  /*
    A passive data connection. The address in a PASV reply is dropped on purpose: a server (or
    whoever sits in its place) could name any host on the network, so only the port is read and the
    connection goes to the host the user entered.
  */
  async openData() {
    if (!net.isIPv6(this.host.split('%')[0])) {
      const pasv = await this.command('PASV');
      if (pasv.code === 227) {
        const m = /(\d+),(\d+),(\d+),(\d+),(\d+),(\d+)/.exec(pasv.text);
        const port = m ? Number(m[5]) * 256 + Number(m[6]) : 0;
        if (port < 1 || port > 65535) throw new FtpError('ftp-bad-reply');
        return openSocket(this.host, port, this.timeoutMs);
      }
      if (!String(pasv.code).startsWith('5')) throw new FtpError(`ftp-${pasv.code}`);
    }
    const epsv = this.expect(await this.command('EPSV'), '2');
    const m = /\(\|\|\|(\d{1,5})\|\)/.exec(epsv.text);
    const port = m ? Number(m[1]) : 0;
    if (port < 1 || port > 65535) throw new FtpError('ftp-bad-reply');
    return openSocket(this.host, port, this.timeoutMs);
  }

  async transfer(verb, argument, maxBytes) {
    const arg = argument === undefined ? '' : safeArgument(argument);
    const data = await this.openData();
    const body = collect(data, maxBytes, this.timeoutMs);
    // A refused command ends the data socket, which settles `body`: its result is then unused.
    body.catch(() => {});
    try {
      const start = await this.command(arg ? `${verb} ${arg}` : verb);
      this.expect(start, '1');
      const bytes = await body;
      this.expect(await this.reply(), '2');
      return bytes;
    } catch (err) {
      if (!(err instanceof FtpError)) throw err;
      // 4xx and 5xx on the command leave the session sound; anything else left a transfer half done.
      if (!/^ftp-[45]\d\d$/.test(err.code)) this.drop(err);
      throw err;
    } finally {
      data.destroy();
    }
  }

  async retrieve(remotePath, maxBytes = this.maxFileBytes) {
    return this.transfer('RETR', remotePath, Math.min(maxBytes, this.maxFileBytes));
  }

  async names(verb, dir) {
    return parseListing((await this.transfer(verb, dir, MAX_LISTING_BYTES)).toString('utf8'));
  }

  /*
    Names in a directory. Servers differ: some have no NLST, some ignore the path it is given or
    answer it with nothing, so a refused or empty answer goes on to LIST, then to CWD and a listing of
    the working directory (NLST, LIST, MLSD). `viaCwd` starts at the CWD route for a server already
    known to ignore the path. A path every route refuses is the first refusal, thrown.
  */
  async list(dir, { viaCwd = false } = {}) {
    let refusal = null;
    const attempt = async (verb, path) => {
      try {
        return await this.names(verb, path);
      } catch (err) {
        if (!isRefusal(err) || !this.usable) throw err;
        refusal = refusal || err;
        return [];
      }
    };
    if (!viaCwd) {
      for (const verb of ['NLST', 'LIST']) {
        const names = await attempt(verb, dir);
        if (names.length) return names;
      }
    }
    const changed = await this.command(`CWD ${safeArgument(dir)}`);
    if (!String(changed.code).startsWith('2')) throw refusal || new FtpError(`ftp-${changed.code}`);
    for (const verb of ['NLST', 'LIST', 'MLSD']) {
      const names = await attempt(verb);
      if (names.length) return names;
    }
    return [];
  }

  async close() {
    if (this.usable) {
      this.socket.write('QUIT\r\n');
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    this.usable = false;
    if (this.socket) this.socket.destroy();
  }
}

// The name on one listing line: a bare or full-path name (NLST), a Unix `ls -l`, DOS or MLSD line.
function nameOfLine(line) {
  const mlsd = MLSD_LINE_RE.exec(line);
  if (mlsd) return /(?:^|;)type=[cp]dir;/i.test(mlsd[1]) ? '' : mlsd[2];
  const dos = DOS_LINE_RE.exec(line);
  if (dos) return dos[1];
  const unix = UNIX_LINE_RE.exec(line);
  if (unix) return unix[1] === 'l' ? unix[2].replace(/\s+->\s.*$/, '') : unix[2];
  return line.split('/').findLast(Boolean) || '';
}

function parseListing(text) {
  const names = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const name = nameOfLine(line).split('/').findLast(Boolean);
    if (name && name !== '.' && name !== '..' && !names.includes(name)) names.push(name);
    if (names.length >= MAX_LISTING_ENTRIES) break;
  }
  return names;
}

// ---- Session ----------------------------------------------------------------------------------

const MAX_TRACE_LINES = 24;
const MAX_TRACE_NAMES = 12;
const MAX_TRACE_NAME_CHARS = 40;

function summarize(names) {
  const shown = names.slice(0, MAX_TRACE_NAMES).map((name) => name.replace(/[^\x20-\x7e]/g, '?').slice(0, MAX_TRACE_NAME_CHARS));
  return `[${shown.join(', ')}${names.length > shown.length ? `, +${names.length - shown.length}` : ''}]`;
}

const isLoginRefused = (err) => err instanceof FtpError && /^ftp-5\d\d$/.test(err.code);

/*
  One logical connection, opened again after a transfer that timed out or went over its cap. Each
  login is tried in turn on the first connection ({} is the anonymous one); the one accepted is kept.
*/
function createSession({ factory, host, port, timeoutMs, logins = [{}] }) {
  let client = null;
  let login = null;
  let listViaCwd = false;
  const trace = [];
  const note = (dir, via, outcome) => {
    if (trace.length < MAX_TRACE_LINES) trace.push(`${dir}${via ? ' (CWD)' : ''}: ${outcome}`);
  };
  const open = async (account) => {
    const candidate = factory({ host, port, timeoutMs, ...account });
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
    for (const account of login ? [login] : logins) {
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
    // Lists made so far and what came back (names only, cut short), for a report that says what was seen.
    traceText: () => trace.join(' | '),
    // From now on every listing goes through CWD: this server ignores the path given to NLST.
    useCwdListing() {
      listViaCwd = true;
    },
    async list(dir, { viaCwd = listViaCwd } = {}) {
      const live = await ensure();
      try {
        const names = await live.list(dir, { viaCwd });
        note(dir, viaCwd, names.length ? summarize(names) : 'empty');
        return names;
      } catch (err) {
        // A refused path is a folder this console does not have; a timeout or a drop is not.
        if (!isRefusal(err)) throw err;
        note(dir, viaCwd, err.code);
        return [];
      }
    },
    async fetch(remote, maxBytes) {
      return (await ensure()).retrieve(remote, maxBytes);
    },
    close: async () => (client ? client.close() : undefined),
  };
}

// A logged-in session to a console on the home network: `port` empty means `defaultPort`.
async function openSession(options, { defaultPort, logins }) {
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const host = await resolveLocalHost(options.host, { allowPublic: options.allowPublic === true, lookup: options.lookup, timeoutMs });
  const port = parsePort(options.port, defaultPort);
  const factory = options.ftpFactory || ((opts) => new FtpClient(opts));
  const session = createSession({ factory, host, port, timeoutMs, logins });
  try {
    await session.ensure();
  } catch (err) {
    await session.close();
    throw err;
  }
  return { session, port };
}

module.exports = { FtpClient, FtpError, parseListing, isLocalAddress, resolveLocalHost, parsePort, createSession, openSession, DEFAULT_MAX_FILE_BYTES, DEFAULT_TIMEOUT_MS };
