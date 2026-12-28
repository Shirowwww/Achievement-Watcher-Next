'use strict';

// The picture behind the profile banner: the cover store's machinery (see imageOverrideStore.js)
// with a single entry, kept in cfg/profileBanner.db and profile-banner/.

const { createImageOverrideStore } = require('./imageOverrideStore.js');

const ENTRY = 'profile';
const store = createImageOverrideStore({ fileName: 'profileBanner.db', folder: 'profile-banner' });

// The picture to paint, or null when none was picked or its file is gone.
function get() {
  const url = store.get(ENTRY);
  return url && store.isUsable(url) ? url : null;
}

module.exports = {
  get,
  save: (url, root) => store.persist(ENTRY, url, root),
  remove: () => store.remove(ENTRY),
  setStoreFile: store.setStoreFile,
};
