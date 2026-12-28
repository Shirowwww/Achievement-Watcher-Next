'use strict';

/*
  The process util/discoveryHost.js starts: it runs a watcher's own discovery and sends back what it
  found. Its log lines go through the Watchdog, the only writer of notification.log.
*/

const LEVELS = ['log', 'warn', 'error'];
const logPath = require.resolve('../util/log.js');
const forward = (level) => (text) => process.send({ type: 'log', level, text: String(text) });
require.cache[logPath] = { id: logPath, filename: logPath, loaded: true, exports: Object.fromEntries(LEVELS.map((level) => [level, forward(level)])) };

const isFilter = (arg) => arg && typeof arg === 'object' && Array.isArray(arg.folders);

function asArgument(arg) {
  if (!isFilter(arg)) return arg;
  const up = new Set(arg.folders);
  return (dir) => up.has(dir);
}

process.on('message', async ({ id, watcher, method, args }) => {
  let value;
  try {
    value = await require(`./${watcher}.js`)._internal[method](...args.map(asArgument));
  } catch (err) {
    process.send({ id, ok: false, error: String((err && err.message) || err) });
    return;
  }
  try {
    process.send({ id, ok: true, value });
  } catch {
    process.send({ id, ok: false, unsendable: true });
  }
});

process.on('disconnect', () => process.exit(0));
