'use strict';

/*
  Electron only quits once every window is closed, and it closes those that exist when the quit
  starts. One opened a moment later (AW started again, a last popup) kept the app running with its
  monitor already stopped, so it goes as soon as it is made.
*/
function dropWindowsOpenedWhileQuitting(app) {
  app.on('browser-window-created', (_event, win) => {
    // After the caller has finished setting the window up.
    if (app.isQuiting) setImmediate(() => !win.isDestroyed() && win.destroy());
  });
}

module.exports = { dropWindowsOpenedWhileQuitting };
