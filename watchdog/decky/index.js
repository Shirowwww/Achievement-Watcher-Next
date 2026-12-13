'use strict';

const { createBridge, runtimeDirOf } = require('./bridge.js');
const { createDelivery } = require('./delivery.js');
const { createThumbnails } = require('./thumbnails.js');
const panel = require('./panel.js');

/*
  The Decky plugin's service in the Watchdog, Linux only: the bridge, the notification hand-off and
  the Quick Access panel's reads. Windows never starts it.
*/

let service = null;

const appidParam = (params) => (typeof params.appid === 'string' && params.appid.length <= 64 ? params.appid : '');

function handlersFor({ delivery, thumbnails, steamBridge, userData, runningAppid, openOverlay, send, language = () => 'english' }) {
  return {
    'notifications:ready': (params) => delivery.heartbeat(params),
    'notifications:poll': (params) => delivery.poll(params),
    'notifications:ack': (params) => delivery.acknowledge(params),
    games: () => panel.gameList(steamBridge()),
    snapshot: (params) => panel.snapshot({ library: steamBridge(), params, runningAppid: runningAppid(), userData, iconFor: thumbnails.iconFor, lang: language() }),
    pin: (params) => {
      const appid = appidParam(params);
      if (!appid || typeof params.name !== 'string' || typeof params.pinned !== 'boolean') throw new Error('invalid-parameters');
      return { sent: send({ deckyCommand: { action: 'pin', appid, name: params.name, pinned: params.pinned } }) };
    },
    'open-app': (params) => ({ sent: send({ deckyCommand: { action: 'open', appid: appidParam(params) } }) }),
    'open-overlay': (params) => {
      openOverlay(appidParam(params) || runningAppid() || '');
      return { sent: true };
    },
  };
}

function start({ steamBridge, userData, runningAppid = () => null, openOverlay = () => {}, language = () => 'english', send, log = () => {}, platform = process.platform, env = process.env } = {}) {
  if (platform !== 'linux' || service) return service;
  const delivery = createDelivery({ log, onClick: (target) => target && send({ deckyCommand: { action: 'open', ...target } }) });
  const thumbnails = createThumbnails();
  const handlers = handlersFor({ delivery, thumbnails, steamBridge, userData, runningAppid, openOverlay, send, language });
  const uid = typeof process.getuid === 'function' ? process.getuid() : -1;
  const bridge = createBridge({ handlers, runtimeDir: runtimeDirOf(env, uid), uid, log });
  service = { bridge, delivery, thumbnails };
  bridge.start().catch((err) => log(`[decky] bridge not started: ${err.message || err}`));
  process.once('exit', () => bridge.stop());
  return service;
}

const isReady = () => Boolean(service && service.delivery.ready());
const iconFor = (value) => (service ? service.thumbnails.iconFor(value) : '');
const deliver = (notice, options) => Boolean(service && service.delivery.show(notice, options));

module.exports = { start, isReady, iconFor, deliver };
