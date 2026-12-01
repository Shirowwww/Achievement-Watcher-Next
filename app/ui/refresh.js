'use strict';

(function ($, window, document) {
  $(function () {
    $(document).keydown(function (e) {
      if ((e.ctrlKey && e.which === 82) || e.which === 116) {
        //CTRL+R or F5
        e.preventDefault();
        resetUI();
      }
    });
    // The same rescan as F5, for anyone who never guessed the shortcut.
    const titleBar = $('title-bar')[0];
    if (titleBar) titleBar.addEventListener('refresh-library', () => resetUI());
  });
})(window.jQuery, window, document);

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
  $('#game-list ul').empty();
  $('title-bar')[0].inSettings = false;
  $('#user-info').css('opacity', 0).css('pointer-events', 'none').prop('inert', true);
  $('#sort-box').css('opacity', 0).css('pointer-events', 'none').prop('inert', true);
  $('#search-bar').css('opacity', 0).css('pointer-events', 'none').prop('inert', true);
  $('#game-list .isEmpty').hide();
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
