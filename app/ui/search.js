'use strict';

(function ($, window, document) {
  const { stripTags } = require('../util/stripTags.js');
  const librarySearch = require('../util/librarySearch.js');
  $(function () {
    const input = $('#search-bar input[type=search]');
    const activeFilter = () => stripTags(input.val() || '').trim().toUpperCase();

    // Tiles stream in during a scan: app.js tests each one against the text typed so far.
    window.awLibrarySearch = { applyToTile: (li) => li && librarySearch.applyToTile(li, activeFilter()) };

    // A class toggle, not inline display, so search composes with the installed-only and collection filters.
    input.on('input search keyup', function () {
      const list = document.querySelector('#game-list ul');
      if (!list) return;
      librarySearch.applyToList(list, activeFilter());
      updateInstalledEmptyState(); // ui/sort.js: the "no game matches" message follows the text
    });

    $('#search-bar input[type=search]').change(function () {
      const self = $(this);
      if (self.val().length > 0) self.addClass('has');
      else self.removeClass('has');
    });

    $(document).keydown(function (e) {
      if (e.ctrlKey && e.which === 70) {
        //CTRL+F
        const elem = $('#achievement').is(':visible') ? $('#achievement-search-input') : $('#search-bar input[type=search]');
        if (elem.is(':focus')) elem.blur();
        else elem.focus();
      }
    });
  });
})(window.jQuery, window, document);
