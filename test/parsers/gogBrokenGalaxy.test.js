'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { makeTempDir } = require('../helpers/tempDir');

const root = makeTempDir('aw-gog-hosts-');
const prefix = (name) => ({ id: name, env: { PROGRAMDATA: path.join(root, name, 'ProgramData'), LOCALAPPDATA: path.join(root, name, 'Local') }, localPath: (value) => value });
const hosts = [prefix('broken'), prefix('sound')];
const appHostsPath = require.resolve('../../app/util/appHosts.js');
require.cache[appHostsPath] = { id: appHostsPath, filename: appHostsPath, loaded: true, exports: { appHosts: () => hosts, hostById: () => hosts[0] } };
const gogOfficial = require('../../app/parser/gogOfficial.js');

function galaxy(host) {
  const storage = path.join(host.env.PROGRAMDATA, 'GOG.com', 'Galaxy', 'storage');
  const gameplay = path.join(host.env.LOCALAPPDATA, 'GOG.com', 'Galaxy', 'Applications', '55', 'Gameplay', '77');
  fs.mkdirSync(storage, { recursive: true });
  fs.mkdirSync(gameplay, { recursive: true });
  return { catalog: path.join(storage, 'galaxy-2.0.db'), gameplay: path.join(gameplay, 'gameplay.db') };
}

function database(file, sql) {
  const db = new DatabaseSync(file);
  db.exec(sql);
  db.close();
}

test('a damaged Galaxy catalog in one Wine prefix does not hide the games of the others', async () => {
  fs.writeFileSync(galaxy(hosts[0]).catalog, 'not a database at all, only some text');
  const sound = galaxy(hosts[1]);
  database(
    sound.catalog,
    `CREATE TABLE ProductAuthorizations (productId INTEGER, clientId TEXT);
     CREATE TABLE InstalledBaseProducts (productId INTEGER, installationPath TEXT);
     CREATE TABLE ProductsToReleaseKeys (gogId INTEGER, releaseKey TEXT);
     CREATE TABLE LimitedDetails (productId INTEGER, title TEXT, languageId INTEGER, stored_at INTEGER);
     CREATE TABLE PlayTasks (id INTEGER, gameReleaseKey TEXT, isPrimary INTEGER, "order" INTEGER, typeId INTEGER);
     CREATE TABLE PlayTaskTypes (id INTEGER, type TEXT);
     CREATE TABLE PlayTaskLaunchParameters (playTaskId INTEGER, executablePath TEXT, commandLineArgs TEXT, label TEXT);
     INSERT INTO ProductAuthorizations VALUES (1423, '55');`
  );
  database(
    sound.gameplay,
    `CREATE TABLE database_info (key TEXT, value TEXT);
     CREATE TABLE achievement (id INTEGER, key TEXT, name TEXT, description TEXT, visible_while_locked INTEGER, unlock_time TEXT,
       image_url_locked TEXT, image_url_unlocked TEXT, changed INTEGER, rarity REAL, rarity_level_description TEXT, rarity_level_slug TEXT);
     INSERT INTO achievement VALUES (1, 'A', 'A', '', 1, NULL, '', '', 0, 5, '', '');`
  );

  assert.deepEqual((await gogOfficial.scan()).map((game) => game.appid), ['1423']);
});
