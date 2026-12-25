'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../../test/helpers/tempDir');

// watchdog.js starts the monitor when it is loaded, so its reader is taken out of the source.
const source = fs.readFileSync(path.join(__dirname, '..', 'watchdog.js'), 'utf8');
const readProgressSchemaFile = new Function('fs', `${source.match(/function readProgressSchemaFile\(file\) \{[\s\S]*?\n\}/)[0]}\nreturn readProgressSchemaFile;`)(fs);

test('the counters of a list saved with a byte order mark are followed live', () => {
  const file = path.join(makeTempDir('aw-progress-bom-'), 'achievements.json');
  const list = [{ name: 'A', progress: { max_val: 10, value: { operand1: 'kills', operation: 'statvalue' } } }];
  fs.writeFileSync(file, `\ufeff${JSON.stringify(list)}`);
  assert.deepEqual(readProgressSchemaFile(file), list);
});
