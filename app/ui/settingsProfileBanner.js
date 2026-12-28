'use strict';

/*
  Settings > Appearance > Profile > Banner picture. A pick is shown in the header at once and only
  kept by the Save button, like the rest of the page.

  `deps`: pick() the chosen file's URL or null, paint(url) the header, showRemove(shown), store
  (util/profileBannerStore.js).
*/
function createProfileBannerSetting({ pick, paint, showRemove, store }) {
  // undefined: untouched since Settings opened. null: to be removed.
  let draft;

  function show(url) {
    paint(url);
    showRemove(Boolean(url));
  }

  function open() {
    draft = undefined;
    show(store.get());
  }

  function choose() {
    const url = pick();
    if (!url) return;
    draft = url;
    show(url);
  }

  function clear() {
    draft = null;
    show(null);
  }

  function save(root) {
    if (draft === undefined) return;
    const picked = draft;
    draft = undefined;
    try {
      if (picked === null) store.remove();
      else if (!store.save(picked, root)) throw new Error('the picture is gone');
    } finally {
      show(store.get());
    }
  }

  return { open, choose, clear, save, cancel: open };
}

module.exports = { createProfileBannerSetting };
