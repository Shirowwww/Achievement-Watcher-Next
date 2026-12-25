'use strict';

// uplay_install.state writes a title's length as one byte before it. For a title of 65 to 90 bytes
// that byte is a capital letter, so it has to be read before the text is lower-cased.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const uplayR2 = require('../../app/parser/uplayR2.js');
const table = require('../../app/parser/uplaySteamTable.js');

const LONG_TITLE = "Tom Clancy's Example Operations Extraordinary Anniversary Gold Edition";

function installNamed(title) {
  const dir = makeTempDir('aw-uplay-state-');
  const name = Buffer.from(title);
  fs.writeFileSync(path.join(dir, 'uplay_install.state'), Buffer.concat([Buffer.from([0x0a, name.length]), name, Buffer.from('trailing')]));
  return dir;
}

test('a title whose length byte is a capital letter is recognised, and a longer one is not taken for it', (t) => {
  t.mock.method(table, 'rows', () => [{ uplay_id: '1', uplay_name: LONG_TITLE, steam_name: LONG_TITLE, steam_appid: '10' }]);
  assert.ok(LONG_TITLE.length >= 65 && LONG_TITLE.length <= 90);

  assert.equal(uplayR2.resolveSteamMapping({ gameDir: installNamed(LONG_TITLE) }).steam_appid, '10');
  assert.equal(uplayR2.resolveSteamMapping({ gameDir: installNamed(`${LONG_TITLE} 2`) }), null);
});
