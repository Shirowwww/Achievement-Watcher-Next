'use strict';

// The per-game choices of the right-click menu, saved while another program holds their file for a moment.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const app = path.join(__dirname, '..', '..', 'app', 'parser');
const STORES = {
  'emulatorSourceOverride.js': { save: (store) => store.set('10', 'ubisoft'), saved: (store) => store.get('10') === 'ubisoft' },
  'appidOverride.js': { save: (store) => store.set('/games/a', '10'), saved: (store) => store.get('/games/a') === '10' },
  'schemaLanguage.js': { save: (store) => store.set('10', 'french'), saved: (store) => store.get('10') === 'french' },
  'progressMute.js': { save: (store) => store.toggle('10'), saved: (store) => store.isMuted('10') },
};

for (const [file, { save, saved }] of Object.entries(STORES)) {
  test(`${file} saves a choice made while its file is locked for a moment`, () => {
    const modulePath = path.join(app, file);
    const cached = require.cache[modulePath];
    delete require.cache[modulePath];
    const store = require(modulePath);
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-choice-'));
    const real = fs.readFileSync;
    let refusals = 2;
    try {
      store.setUserDataPath(root);
      fs.mkdirSync(path.join(root, 'cfg'));
      fs.writeFileSync(path.join(root, 'cfg', file.replace('.js', '.json')), file === 'progressMute.js' ? '[]' : '{}');
      fs.readFileSync = (target, ...rest) => {
        if (String(target).startsWith(root) && refusals-- > 0) throw Object.assign(new Error('EBUSY: simulated'), { code: 'EBUSY' });
        return real(target, ...rest);
      };
      save(store);
      assert.ok(refusals <= 0, 'the lock was met');
      assert.ok(saved(store));
    } finally {
      fs.readFileSync = real;
      fs.rmSync(root, { recursive: true, force: true });
      if (cached) require.cache[modulePath] = cached;
      else delete require.cache[modulePath];
    }
  });
}
