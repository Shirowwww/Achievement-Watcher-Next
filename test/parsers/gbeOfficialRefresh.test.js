'use strict';

/*
  refreshOfficialBuild: the background check that keeps the official GBE Fork build current. GitHub
  and the download are replaced on the real request-zero module, the one the installer resolves.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const request = require('../../app/node_modules/request-zero');
const gbe = require('../../app/parser/gbeInstaller.js');

const OLD_TAG = 'release-2026_01_01';
const NEW_TAG = 'release-2026_02_02';
const HOUR = 3600 * 1000;

function seedRelease(cacheDir, lastCheck) {
  const dir = path.join(cacheDir, OLD_TAG);
  fs.mkdirSync(path.join(dir, 'tools'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'steam_api64.dll'), 'x64');
  fs.writeFileSync(path.join(dir, 'steam_api.dll'), 'x86');
  fs.writeFileSync(path.join(dir, 'tools', gbe.INTERFACE_TOOLS.x64), 'tool');
  fs.writeFileSync(path.join(cacheDir, 'latest.txt'), OLD_TAG);
  fs.writeFileSync(path.join(cacheDir, '.last-check'), String(lastCheck));
}

async function withNetwork({ getJson, download }, run) {
  const saved = { getJson: request.getJson, download: request.download };
  request.getJson = getJson;
  request.download = download;
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gbe-refresh-'));
  try {
    await run(path.join(root, 'cache'));
  } finally {
    Object.assign(request, saved);
    fs.rmSync(root, { recursive: true, force: true });
  }
}

const assets = [
  { name: 'emu-win-release.7z', browser_download_url: 'https://example.invalid/a.7z' },
  { name: 'emu-linux-release.tar.bz2', browser_download_url: 'https://example.invalid/l.tar.bz2' },
];
const stale = () => Date.now() - 25 * HOUR;

test('a newer release is downloaded once, in the background', async () => {
  let downloads = 0;
  await withNetwork(
    {
      getJson: async () => ({ tag_name: NEW_TAG, assets }),
      download: async () => {
        downloads += 1;
        throw new Error('stop after the first download');
      },
    },
    async (cacheDir) => {
      seedRelease(cacheDir, stale());
      const result = await gbe.refreshOfficialBuild({ cacheDir });
      assert.equal(downloads, 1, 'the fix-time download path is the one used');
      assert.deepEqual(result, { checked: false, updated: false }, 'a failed download is not reported as an update');
      assert.equal(fs.readFileSync(path.join(cacheDir, 'latest.txt'), 'utf8'), OLD_TAG, 'the cached build is untouched');
    }
  );
});

test('the same tag downloads nothing and reports the build unchanged', async () => {
  await withNetwork(
    {
      getJson: async () => ({ tag_name: OLD_TAG, assets }),
      download: async () => assert.fail('nothing to download'),
    },
    async (cacheDir) => {
      seedRelease(cacheDir, stale());
      assert.deepEqual(await gbe.refreshOfficialBuild({ cacheDir }), { checked: true, updated: false, tag: OLD_TAG });
    }
  );
});

test('offline, nothing is shown and nothing changes', async () => {
  await withNetwork(
    {
      getJson: async () => {
        throw new Error('getaddrinfo ENOTFOUND api.github.com');
      },
      download: async () => assert.fail('no download offline'),
    },
    async (cacheDir) => {
      seedRelease(cacheDir, stale());
      const result = await gbe.refreshOfficialBuild({ cacheDir });
      assert.equal(result.updated, false);
      assert.equal(fs.readFileSync(path.join(cacheDir, 'latest.txt'), 'utf8'), OLD_TAG);
    }
  );
});

test('checked less than a day ago, GitHub is not asked', async () => {
  await withNetwork(
    {
      getJson: async () => assert.fail('no request inside the 24 h window'),
      download: async () => assert.fail('no download'),
    },
    async (cacheDir) => {
      seedRelease(cacheDir, Date.now() - HOUR);
      assert.deepEqual(await gbe.refreshOfficialBuild({ cacheDir }), { checked: true, updated: false, tag: OLD_TAG });
    }
  );
});

test('the check is skipped when switched off, with an imported dll, or with nothing cached yet', async () => {
  const never = { getJson: async () => assert.fail('no request'), download: async () => assert.fail('no download') };
  await withNetwork(never, async (cacheDir) => {
    assert.equal((await gbe.refreshOfficialBuild({ cacheDir })).checked, false, 'nothing cached: the first fix downloads');
    seedRelease(cacheDir, stale());
    assert.equal((await gbe.refreshOfficialBuild({ cacheDir, enabled: false })).checked, false);
    const imported = path.join(cacheDir, 'x', 'steam_api64.dll');
    fs.mkdirSync(path.dirname(imported), { recursive: true });
    const buffer = Buffer.alloc(2048);
    buffer.writeUInt16LE(0x5a4d, 0);
    buffer.writeUInt32LE(0x80, 0x3c);
    buffer.writeUInt32LE(0x00004550, 0x80);
    buffer.writeUInt16LE(0x8664, 0x84);
    buffer.write('steam_settings', 0x200, 'ascii');
    fs.writeFileSync(imported, buffer);
    await gbe.importCustomDlls({ packagePath: imported, cacheDir });
    assert.equal((await gbe.refreshOfficialBuild({ cacheDir })).checked, false, 'an imported dll is the user\'s choice');
  });
});
