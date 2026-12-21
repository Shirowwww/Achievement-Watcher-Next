'use strict';

const net = require('node:net');

/*
  A tiny in-process FTP server for the console import tests. Passive mode only: PASV announces
  `pasvIp` (never reachable) so a client that trusts the announced address fails. `dirs` maps a
  directory to its names, `files` maps a path to a Buffer, or to HANG to open the transfer and go quiet.
  `accounts` (user to password), when given, refuses any other login with 530.
  Real servers differ, so a few switches: `listFormat` ('unix', 'dos' or 'mlsd') is what LIST prints,
  `ignoresPath` makes NLST and LIST list the working directory whatever path they get (as some do),
  `nlstEmpty` makes NLST with a path answer with nothing, `mlsd` turns MLSD on. CWD is always there.
*/
const HANG = Symbol('hang');

const listLine = (format, name) => {
  if (format === 'dos') return `12-21-26  10:00AM       <DIR>          ${name}\r\n`;
  if (format === 'mlsd') return `type=dir;size=0;modify=20261221100000; ${name}\r\n`;
  return `drwxr-xr-x 2 root root 0 Jan  1 00:00 ${name}\r\n`;
};

function startFakeFtp({
  files = {},
  dirs = {},
  nlst = true,
  pasvIp = '10.255.255.1',
  epsvOnly = false,
  accounts = null,
  listFormat = 'unix',
  ignoresPath = false,
  nlstEmpty = false,
  mlsd = false,
} = {}) {
  const log = [];
  const sockets = new Set();
  const dataServers = new Set();

  const server = net.createServer((control) => {
    sockets.add(control);
    control.on('close', () => sockets.delete(control));
    control.on('error', () => {});
    let dataReady = null;
    const say = (line) => control.write(`${line}\r\n`);

    function openData(announce) {
      const dataServer = net.createServer();
      dataServers.add(dataServer);
      dataReady = new Promise((resolve) => {
        dataServer.once('connection', (socket) => {
          sockets.add(socket);
          socket.on('error', () => {});
          resolve(socket);
        });
      });
      dataServer.listen(0, '127.0.0.1', () => announce(dataServer.address().port));
    }

    async function transfer(body) {
      say('150 Opening data connection');
      const socket = await dataReady;
      if (body === HANG) return;
      socket.end(body);
      socket.once('close', () => say('226 Transfer complete'));
    }

    let buffered = '';
    let user = '';
    let cwd = '/';
    const target = (arg) => (arg && !ignoresPath ? arg : cwd);
    say('220 fake ftp ready');
    control.on('data', (chunk) => {
      buffered += chunk.toString('latin1');
      let end;
      while ((end = buffered.indexOf('\r\n')) >= 0) {
        const line = buffered.slice(0, end);
        buffered = buffered.slice(end + 2);
        log.push(line);
        const [command, ...rest] = line.split(' ');
        const arg = rest.join(' ');
        switch (command.toUpperCase()) {
          case 'USER':
            user = arg;
            say('331 Password please');
            break;
          case 'PASS':
            if (accounts && accounts[user] !== arg) say('530 Login incorrect');
            else say('230 Logged in');
            break;
          case 'TYPE':
            say('200 Type set');
            break;
          case 'PASV':
            if (epsvOnly) say('502 Not implemented');
            else openData((port) => say(`227 Entering Passive Mode (${pasvIp.split('.').join(',')},${port >> 8},${port & 255})`));
            break;
          case 'EPSV':
            openData((port) => say(`229 Entering Extended Passive Mode (|||${port}|)`));
            break;
          case 'NLST':
            if (!nlst) say('502 NLST not implemented');
            else if (!(target(arg) in dirs)) say('550 No such directory');
            else if (nlstEmpty && arg) transfer(Buffer.alloc(0));
            else transfer(Buffer.from(dirs[target(arg)].map((name) => `${target(arg) === '/' ? '' : target(arg)}/${name}\r\n`).join('')));
            break;
          case 'LIST':
            if (!(target(arg) in dirs)) say('550 No such directory');
            else transfer(Buffer.from(dirs[target(arg)].map((name) => listLine(listFormat, name)).join('')));
            break;
          case 'MLSD':
            if (!mlsd) say('500 Unknown command');
            else if (!(target(arg) in dirs)) say('550 No such directory');
            else transfer(Buffer.from(dirs[target(arg)].map((name) => listLine('mlsd', name)).join('')));
            break;
          case 'CWD':
            if (arg in dirs) {
              cwd = arg;
              say('250 Directory changed');
            } else say('550 No such directory');
            break;
          case 'RETR':
            if (!(arg in files)) say('550 No such file');
            else transfer(files[arg]);
            break;
          case 'QUIT':
            say('221 Bye');
            control.end();
            break;
          default:
            say('500 Unknown command');
        }
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        port: server.address().port,
        log,
        async close() {
          for (const socket of sockets) socket.destroy();
          for (const dataServer of dataServers) dataServer.close();
          await new Promise((done) => server.close(done));
        },
      });
    });
  });
}

module.exports = { startFakeFtp, HANG };
