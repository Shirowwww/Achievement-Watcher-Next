'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const test = require('node:test');

const prepareId = require.resolve('../notification-test.js');
require.cache[prepareId] = { id: prepareId, loaded: true, exports: { prepare: async () => {} } };
const websocket = require('../websocket.js');
delete require.cache[prepareId];

// The Watchdog being replaced during an update still holds the port when the new one starts.
test('a port busy at the start is taken once it is free, so OBS and the plugins come back', async (t) => {
  const other = http.createServer().listen(0, '127.0.0.1');
  await once(other, 'listening');
  const { port } = other.address();
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let server;
  const create = http.createServer;
  t.mock.method(http, 'createServer', () => (server = create()));

  websocket({ port });
  await once(server, 'error');
  other.close();
  await once(other, 'close');
  t.mock.timers.tick(websocket.PORT_RETRY_MS);
  await once(server, 'listening');

  assert.equal(server.address().port, port);
  server.close();
});
