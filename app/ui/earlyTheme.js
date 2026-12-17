'use strict';

// Loaded from <head>, before the body is parsed: the saved theme is on the page from its first paint
// instead of the default blue until app.js reaches it (util/themeBoot.js).
(function () {
  try {
    const boot = require('electron').ipcRenderer.sendSync('get-boot-theme-sync');
    require('../util/themeBoot.js').applyBootTheme(document, boot);
  } catch {
    // app.js applies the theme again once it runs.
  }
})();
