'use strict';

const { sharedAppModulePath } = require('./util/sharedAppModule.js');
const { WATCHDOG_PORT } = require(sharedAppModulePath('util/watchdogPipe.js'));
const path = require('path');
const http = require('http');
const ws = require('ws');
const moment = require('moment');
const debug = new (require(sharedAppModulePath('util/logger.js')))({
  console: true,
  file: path.join(require('./util/userData.js').userDataDir(), 'logs/websocket.log'),
});

const test = require('./notification-test.js');
const obsSource = require('./notification/obsSource.js');
const steamBridge = require('./steamBridge.js');

let WebSocket;
let bridge = null;

/*
  Explicit loopback, not an omitted host: `host: null` binds the unspecified address, making the
  broadcast reachable from the whole network with no authentication, though Settings promises
  localhost. A caller that genuinely wants to serve the network can still pass an explicit host,
  paired with `auth`.
*/
const LOOPBACK = '127.0.0.1';
const PORT_RETRY_MS = 15 * 1000;

// Split out so the default can be asserted without starting a server (watchdog/test/websocketBind).
function resolveOptions(option = {}) {
  return {
    port: Number.isInteger(option.port) ? option.port : WATCHDOG_PORT,
    host: option.host || LOOPBACK,
    timeout: Number.isInteger(option.timeout) ? option.timeout : 30000,
    auth: option.auth || null, //username:password
  };
}

module.exports = (option = {}) => {
  const options = resolveOptions(option);

  // A custom http server, so basic auth can wrap both the http layer and the websocket upgrade.
  const server = http.createServer();
  /*
    The same listener also answers /obs - the OBS browser source (see notification/obsSource.js).
    It shares this server rather than opening a second one: the page is driven by the very feed
    this websocket broadcasts, so a separate port would be a second thing to configure, to firewall
    and to keep in step. Every other path is answered 404 instead of being left to hang, which is
    what an http request to this port used to do.
  */
  const obs = obsSource.createHandler({ auth: options.auth, log: (message) => debug.log(message) });
  // Steam plugins ask here for one shortcut's achievements (steamBridge.js); icons on this machine
  // are served beside the feed, under the address the plugin already connects to.
  bridge = steamBridge.createBridge({
    userData: require('./util/userData.js').userDataDir(),
    auth: options.auth,
    iconBase: () => `http://${urlHost(options.host)}:${server.address() ? server.address().port : options.port}`,
  });
  server.on('request', (req, res) => {
    if (!isAllowedHost(req.headers.host, options.host)) {
      debug.warn(`[obs] refused request for foreign host ${JSON.stringify(req.headers.host)}`);
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }
    try {
      if (bridge.handleHttp(req, res)) return;
      if (obs(req, res)) return;
    } catch (err) {
      debug.error(`[obs] ${err}`);
      if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Internal error');
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  });

  const listen = () => server.listen({ port: options.port, host: options.host });
  listen();
  test.prepare().catch((err) => debug.warn(`[Toast] background preparation failed: ${err && (err.message || err)}`));

  WebSocket = new ws.Server({ noServer: true });

  server.on('listening', () => debug.log(`Websocket listening on ${options.host}:${options.port}...`));

  // A busy port (another app, or an orphaned Watchdog holding 8082) must not crash-loop the
  // whole monitor: websocket broadcast is an optional transport, so log and keep running. The port is
  // asked for again, as its holder is often the Watchdog this one replaces, about to end.
  let busyLogged = false;
  server.on('error', (err) => {
    if (err && err.code === 'EADDRINUSE') {
      if (!busyLogged) debug.error(`Websocket server error: port ${options.port} is already in use - continuing without websocket broadcast until it is free`);
      busyLogged = true;
      setTimeout(listen, PORT_RETRY_MS).unref();
      return;
    }
    debug.error(`Websocket server error: ${err}`);
  });

  server.on('upgrade', function upgrade(request, socket, head) {
    const refusal = upgradeRefusal(request.headers, options);
    if (refusal) {
      debug.warn(`Websocket upgrade refused: ${refusal.reason}`);
      socket.write(`HTTP/1.1 ${refusal.status} Forbidden\r\n\r\n`);
      socket.destroy();
      return;
    }

    if (options.auth) {
      debug.log('Basic http auth is enabled > authenticating ...');

      const login = Buffer.from((request.headers.authorization || '').split(' ')[1] || '', 'base64').toString();
      if (!login) debug.warn('Missing Basic http auth header !');

      if (login !== options.auth) {
        debug.log('Basic http auth > DENY');

        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      debug.log('Basic http auth > ALLOW');
    }

    WebSocket.handleUpgrade(request, socket, head, function done(_ws) {
      WebSocket.emit('connection', _ws, request);
    });
  });

  WebSocket.on('connection', (client, req) => {
    client.id = req.headers['sec-websocket-key'];
    client.ip = req.connection.remoteAddress;
    client.decky = isDeckyRequest(req.url);
    debug.log(`[${client.id}](${client.ip}) client connected`);
    if (client.decky) {
      debug.warn(`[${client.id}] a Decky plugin connected over the websocket feed: deprecated, kept for one release - update the plugin to use the bridge`);
    }

    //heartbeat
    client.isAlive = true;
    client.on('pong', function () {
      this.isAlive = true;
    });

    client.on('message', incoming);
    client.on('close', function (code, reason) {
      debug.log(`[${this.id}](${this.ip}) connection close (${code}) ${reason}`);
    });
    client.on('error', function (err) {
      debug.error(`[${this.id}](${this.ip}) Error: ${err}`);
    });
  });

  WebSocket.on('error', (err) => {
    if (err.code === 'EADDRINUSE') throw new Error(err.message);
    debug.error(`Server error: ${err}`);
  });

  //heartbeat
  setInterval(() => {
    WebSocket.clients.forEach((client) => {
      if (client.isAlive === false) {
        debug.log(`[${client.id}](${client.ip}) closing broken connection`);
        return client.terminate();
      }
      client.isAlive = false;
      client.ping(() => {});
    });
  }, options.timeout);
};

// A Decky plugin before the bridge (watchdog/decky/) connects as ?client=decky and shows each
// notification as a Steam toast.
function isDeckyRequest(url) {
  // Not `new URL`: it throws on a url such as `//`, and nothing catches here.
  return new URLSearchParams(String(url || '').split('?')[1]).get('client') === 'decky';
}

function isDeckyListening(clients = WebSocket ? WebSocket.clients : []) {
  return Array.from(clients).some((client) => client.decky && client.readyState === ws.OPEN);
}

/*
  Any website may open a websocket to loopback, and a DNS-rebound name reaches /obs. The Origin must
  be local (OBS page, the app's file:// Settings) or Steam's CEF (Decky); native clients send none.
  The Host must name this machine, or the address a caller deliberately bound.
*/
const LOOPBACK_NAMES = new Set(['127.0.0.1', 'localhost', '[::1]']);
const STEAM_CEF_ORIGIN = 'https://steamloopback.host';
const ELECTRON_FILE_ORIGIN = 'file://';

function urlHost(host) {
  return host.includes(':') ? `[${host}]` : host;
}

function hostnameOf(authority) {
  try {
    return new URL(`http://${authority}`).hostname;
  } catch {
    return null;
  }
}

function isAllowedHost(host, configuredHost = LOOPBACK) {
  if (!host) return true;
  const name = hostnameOf(host);
  if (!name) return false;
  const configured = configuredHost.includes(':') ? `[${configuredHost}]` : configuredHost;
  return LOOPBACK_NAMES.has(name) || name === hostnameOf(configured);
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  if (origin === STEAM_CEF_ORIGIN || origin === ELECTRON_FILE_ORIGIN) return true;
  try {
    const url = new URL(origin);
    return (url.protocol === 'http:' || url.protocol === 'https:') && LOOPBACK_NAMES.has(url.hostname);
  } catch {
    return false;
  }
}

function upgradeRefusal(headers, options) {
  if (!isAllowedHost(headers.host, options.host)) return { status: 403, reason: `foreign host ${JSON.stringify(headers.host)}` };
  if (!isAllowedOrigin(headers.origin)) return { status: 403, reason: `foreign origin ${JSON.stringify(headers.origin)}` };
  return null;
}

module.exports.resolveOptions = resolveOptions;
module.exports.isAllowedHost = isAllowedHost;
module.exports.upgradeRefusal = upgradeRefusal;
module.exports.isDeckyRequest = isDeckyRequest;
module.exports.isDeckyListening = isDeckyListening;
module.exports.LOOPBACK = LOOPBACK;
module.exports.PORT_RETRY_MS = PORT_RETRY_MS;

module.exports.noteForSteamBridge = (message) => {
  try {
    if (bridge) bridge.noteNotification(message);
  } catch (err) {
    debug.error(`[bridge] ${err}`);
  }
};

// The Decky panel reads the same library as the Steam bridge, unlocks since the scan included.
module.exports.steamBridge = () => bridge;

// `skipDecky`: the plugin already got this one over its bridge, and an old copy must not show it twice.
module.exports.broadcast = (message, { skipDecky = false } = {}) => {
  try {
    // Artwork that lives on this machine has to be allow-listed before the browser source can ask
    // for it; a card announced now may only be painted a moment later.
    obsSource.rememberArtwork(message);
    // A notification can come before the server was ever started: nothing listens yet.
    if (WebSocket && WebSocket.clients.size > 0) {
      let json = JSON.stringify(message);

      WebSocket.clients.forEach((client) => {
        if (skipDecky && client.decky) return;
        try {
          debug.log(`WS[${client.id}] Sending notification`);
          client.send(json);
        } catch (err) {
          debug.error(`WS[${client.id}] Error: ${err}`);
        }
      });
    }
  } catch (err) {
    debug.error(`Error: ${err}`);
  }
};

function incoming(message) {
  try {
    let req;
    try {
      req = JSON.parse(message);
    } catch (err) {
      throw new Error(`request is not a valid JSON > ${err}`, { cause: err });
    }

    if (req.cmd === 'test') {
      debug.log(`WS[${this.id}] received command 'test'`);

      const dummy = {
        appID: 480,
        game: 'Spacewar',
        achievement: 'ACH_WIN_ONE_GAME',
        displayName: 'Winner',
        description: 'Win one game.',
        icon: 'https://steamcdn-a.akamaihd.net/steamcommunity/public/images/apps/480/winner.jpg',
        time: moment().valueOf(),
      };

      debug.log(`WS[${this.id}] Sending notification`);
      this.send(JSON.stringify(dummy));
    } else if (req.cmd === 'broadcast-test') {
      /*
        Put a sample unlock on the feed and nothing else. Settings renders its overlay preview in
        the app's own process, so without this the OBS browser source - which reads this feed - sees
        nothing when the user presses Test in any mode but "Windows notification".
      */
      debug.log(`WS[${this.id}] received command 'broadcast-test'`);
      const kind = ['toast', 'rare', 'progress', 'playtime', 'platinum'].includes(req.kind) ? req.kind : 'toast';
      test
        .broadcastOnly(kind, { game: req.game && typeof req.game === 'object' ? req.game : null })
        .then(() => this.send(JSON.stringify({ cmd: req.cmd, success: true })))
        .catch((err) => this.send(JSON.stringify({ cmd: req.cmd, success: false, error: `${err}` })));
    } else if (
      req.cmd === 'toast-test' ||
      req.cmd === 'rare-test' ||
      req.cmd === 'progress-test' ||
      req.cmd === 'playtime-test' ||
      req.cmd === 'platinum-test'
    ) {
      debug.log(`WS[${this.id}] received command '${req.cmd}'`);

      const run =
        req.cmd === 'rare-test'
          ? test.rare
          : req.cmd === 'progress-test'
          ? test.progress
          : req.cmd === 'playtime-test'
          ? test.playtime
          : req.cmd === 'platinum-test'
          ? test.platinum
          : test.toast;

      // An optional { game } payload lets the renderer preview a test with a real library entry's
      // name and artwork; omitted, every test keeps using the built-in sample.
      run(req.game && typeof req.game === 'object' ? req.game : null)
        .then(() => {
          this.send(
            JSON.stringify({
              cmd: req.cmd,
              success: true,
            })
          );
        })
        .catch((err) => {
          this.send(
            JSON.stringify({
              cmd: req.cmd,
              success: false,
              error: `${err}`,
            })
          );
        });
    } else if (req.cmd === steamBridge.COMMAND) {
      this.send(JSON.stringify(bridge ? bridge.answer(req) : { cmd: req.cmd, found: false }));
    } else {
      debug.warn(`WS[${this.id}] received unknow command '${req.cmd}'`);
      // Always answer, even on an unknown command: otherwise the renderer's notification-test flow
      // (which opens a fullscreen dummy and waits for a reply) hangs on a black screen forever.
      try {
        this.send(JSON.stringify({ cmd: req.cmd || 'unknown', success: false, error: `unknown command '${req.cmd}'` }));
      } catch (err) {
        debug.error(`WS[${this.id}] ${err}`);
      }
    }
  } catch (err) {
    debug.error(`WS[${this.id}] ${err}`);
  }
}
