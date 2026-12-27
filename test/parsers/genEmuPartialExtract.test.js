'use strict';

/*
  A release that failed to extract to its end must not serve as the tool: its executable can be there
  without the libraries it needs, and every later run would fail with no new download.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const { makeTempDir } = require('../helpers/tempDir');
const { rawZip } = require('../helpers/rawZip');

const appRequire = createRequire(path.join(__dirname, '..', '..', 'app', 'package.json'));
const request = appRequire('request-zero');
const gen = require('../../app/parser/genEmuConfig.js');
const { TOOL_NAME } = gen._internal;

const TAG = 'synthetic-release';

test('a release whose extraction failed is downloaded again, not used half extracted', { skip: process.platform === 'win32' ? false : 'Windows-only' }, async (t) => {
  const cacheDir = makeTempDir('aw-emucfg-partial-');
  const whole = rawZip([
    { name: `tool/${TOOL_NAME}`, data: 'program' },
    { name: 'tool/_internal/library.dll', data: 'LIBRARY-CONTENT' },
  ]);
  const damaged = Buffer.from(whole);
  damaged[damaged.indexOf('LIBRARY-CONTENT')] ^= 0xff;

  let archive = damaged;
  let downloads = 0;
  t.mock.method(request, 'getJson', async () => ({ tag_name: TAG, assets: [{ name: 'generate_emu_config-win.zip', browser_download_url: 'https://example.invalid/tool.zip' }] }));
  t.mock.method(request, 'download', async (_url, dir) => {
    downloads += 1;
    const file = path.join(dir, 'tool.zip');
    fs.writeFileSync(file, archive);
    return { path: file };
  });

  await assert.rejects(gen.ensureGenerateEmuConfig({ cacheDir }));
  archive = whole;
  const tool = await gen.ensureGenerateEmuConfig({ cacheDir });

  assert.equal(downloads, 2);
  assert.equal(fs.readFileSync(path.join(tool.dir, '_internal', 'library.dll'), 'utf8'), 'LIBRARY-CONTENT');
  assert.deepEqual(await gen.ensureGenerateEmuConfig({ cacheDir }), tool, 'the whole one is then kept');
  assert.equal(downloads, 2);
});
