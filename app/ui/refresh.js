'use strict';

(function ($, window, document) {
  $(function () {
    $(document).keydown(function (e) {
      if ((e.ctrlKey && e.which === 82) || e.which === 116) {
        //CTRL+R or F5
        e.preventDefault();
        refreshLibrary();
      }
    });
    // The same rescan as F5, for anyone who never guessed the shortcut.
    const titleBar = $('title-bar')[0];
    if (titleBar) titleBar.addEventListener('refresh-library', () => refreshLibrary());
  });
})(window.jQuery, window, document);

// A refresh the user asked for walks the folders again, even right after another scan.
function refreshLibrary() {
  forgetDiscoveryCache();
  resetUI();
  refreshRetroAchievements();
}

// A connected RetroAchievements account is asked too: one call when nothing changed on the site.
async function refreshRetroAchievements() {
  try {
    const status = (await ipcRenderer.invoke('retroachievements:status')) || {};
    if (!status.connected) return;
    const res = (await ipcRenderer.invoke('retroachievements:import')) || {};
    const r = res.result || {};
    if (res.ok && (r.created || 0) + (r.updated || 0) > 0) app.onStart();
  } catch (err) {
    debug.log(`[refresh] RetroAchievements check failed: ${err && err.message ? err.message : err}`);
  }
}

function resetUI() {
  // The game page stays up through the scan and is painted again from the new data at its end;
  // without a game on it (already leaving), it is closed as before.
  if ($('#achievement').is(':visible')) {
    const open = $('#achievement .wrapper > .header').attr('data-appid');
    if (open && window.keepGamePageOpen) window.keepGamePageOpen(open);
    else $('#btn-previous').trigger('click');
  }
  $('#settings').hide();
  $('#game-config').hide();
  // The library stays on screen and usable: the scan is merged into it (#269, app.onStart).
  $('title-bar')[0].inSettings = false;
  let elem = $('#settingNav li').first();
  $('#settingNav li').removeClass('active');
  elem.addClass('active');
  $('#game-config .box .section.content').removeClass('active');
  $('#settings .box section.content').removeClass('active');
  $("#settings .box section.content[data-view='" + elem.data('view') + "']").addClass('active');
  if (app.args.appid) app.args.appid = null;
  if (app.args.name) app.args.name = null;
  // An explicit refresh is the user asking for a clean retry, so drop the caches that remember
  // which appids failed to resolve (see app.js).
  forgetScanCaches();
  app.onStart();
}
