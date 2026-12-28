'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const monitor = require('../../watchdog/monitor.js');

test('watchdog maps GBE stats.json through rich achievement schema', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-watchdog-stat-'));
  try {
    const file = path.join(tmp, 'stats.json');
    fs.writeFileSync(file, JSON.stringify({ real_stat_hash: { value: 1 } }));
    const parsed = await monitor.parse(file);
    assert.equal(parsed[0].name, 'real_stat_hash');
    assert.equal(parsed[0].CurProgress, 1);

    const schema = [{ name: 'ACH_DONE', progress: { max_val: 1, value: { operation: 'statvalue', operand1: 'real_stat_hash' } } }];
    const mapped = await monitor.parse(file, { schema });
    assert.equal(mapped.some((entry) => entry.name === 'real_stat_hash'), false, 'mapped raw stat hash should not be notified');
    const achieved = mapped.find((entry) => entry.name === 'ACH_DONE');
    assert.ok(achieved && achieved.Achieved === true, 'watchdog should map full stat progress to an unlock');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
