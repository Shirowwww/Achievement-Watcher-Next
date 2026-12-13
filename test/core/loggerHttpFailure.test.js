'use strict';

// request-zero rejects with a plain object holding the response headers, and an axios-shaped failure
// carries its request config with the Authorization header: neither may be dumped into a log a
// user is asked to share. What failed (status, message, address) is still logged.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Logger = require('../../app/util/logger.js');

test('an HTTP failure object is logged as what failed, never as its request or response', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-logger-http-'));
  try {
    const file = path.join(dir, 'logs', 'parser.log');
    const logger = new Logger({ file, allowDuringTests: true });
    logger.log({
      code: 403,
      message: 'Forbidden',
      url: 'https://api.epicgames.dev/epic/achievements/v1/public/achievements/product/abc/locale/en',
      headers: { 'set-cookie': ['__cf_bm=cookie-value-123'] },
    });
    logger.log({
      message: 'Request failed with status code 401',
      config: { url: 'https://example.invalid/items', headers: { Authorization: 'bearer epic-access-token-456' } },
      response: { status: 401, headers: {}, data: { errorMessage: 'token expired' } },
    });
    logger.log({ appid: '1', note: 'a plain object is still dumped as before' });
    await new Promise((resolve) => logger.stream.end(resolve));

    const text = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(text, /cookie-value-123|epic-access-token-456/);
    assert.match(text, /403 Forbidden \(https:\/\/api\.epicgames\.dev\/epic\/achievements/);
    assert.match(text, /401 Request failed with status code 401 \(https:\/\/example\.invalid\/items\)/);
    assert.match(text, /a plain object is still dumped as before/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
