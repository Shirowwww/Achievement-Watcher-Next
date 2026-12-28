'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const store = require('../../app/util/profileBannerStore.js');
const { createProfileBannerSetting } = require('../../app/ui/settingsProfileBanner.js');

function setup(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-banner-'));
  t.after(() => {
    store.setStoreFile(null);
    fs.rmSync(root, { recursive: true, force: true });
  });
  store.setStoreFile(path.join(root, 'cfg', 'profileBanner.db'));
  const picture = path.join(root, 'my picture.png');
  fs.writeFileSync(picture, 'png bytes');
  const page = { painted: undefined, remove: undefined, pick: pathToFileURL(picture).href };
  const setting = createProfileBannerSetting({
    store,
    pick: () => page.pick,
    paint: (url) => (page.painted = url),
    showRemove: (shown) => (page.remove = shown),
  });
  return { root, picture, page, setting };
}

test('a picked banner is shown at once and kept by Save, even once the original is deleted', (t) => {
  const { root, picture, page, setting } = setup(t);
  setting.open();
  assert.equal(page.remove, false);
  setting.choose();
  assert.equal(page.painted, page.pick);
  assert.equal(store.get(), null, 'nothing is stored before Save');

  setting.save(root);
  fs.rmSync(picture);
  assert.ok(store.get().includes('/profile-banner/'));
  assert.equal(page.painted, store.get());
});

test('Cancel puts back the banner that was saved, after a new pick or a removal', (t) => {
  const { root, page, setting } = setup(t);
  setting.open();
  setting.choose();
  setting.save(root);
  const saved = store.get();

  setting.clear();
  assert.equal(page.painted, null);
  setting.cancel();
  assert.equal(page.painted, saved);
  setting.save(root);
  assert.equal(store.get(), saved);
});

test('removing the banner takes effect on Save', (t) => {
  const { root, page, setting } = setup(t);
  setting.open();
  setting.choose();
  setting.save(root);
  setting.clear();
  setting.save(root);
  assert.equal(store.get(), null);
  assert.equal(page.remove, false);
});

test('a banner whose file is gone leaves the plain band', (t) => {
  const { root, setting } = setup(t);
  setting.open();
  setting.choose();
  setting.save(root);
  fs.rmSync(path.join(root, 'profile-banner'), { recursive: true });
  assert.equal(store.get(), null);
});
