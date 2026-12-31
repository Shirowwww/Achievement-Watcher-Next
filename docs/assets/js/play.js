/*
  The home page's own achievements. What the visitor does on the page unlocks them, the popup is one
  of the app's presets, and the list opens with Ctrl+Shift+K as the overlay does in a game. Nothing
  leaves the browser: the progress is one entry of localStorage.
*/
(function () {
  'use strict';

  var dialog = document.getElementById('play');
  var toast = document.querySelector('[data-play-toast]');
  if (!dialog || !toast) return;

  var STORE = 'aw-play';
  var LIGHTS_NEEDED = 10;
  var PRESETS_NEEDED = 5;
  var TOAST_MS = 4200;
  var TOAST_GAP_MS = 500;
  var LEAVE_MS = 350;

  var items = Array.prototype.slice.call(dialog.querySelectorAll('[data-ach]'));
  var openers = Array.prototype.slice.call(document.querySelectorAll('[data-play-open]'));
  var live = document.querySelector('[data-play-live]');
  var popups = dialog.querySelector('[data-play-popups]');
  var search = dialog.querySelector('[data-play-search]');
  var none = dialog.querySelector('[data-play-none]');
  var frame = toast.querySelector('iframe');
  var tried = new Set();
  var queue = [];
  var showing = false;
  var leaving = 0;
  var preset = 'aw-next';
  var state = read();

  function t(key, fallback) {
    return window.awI18n ? window.awI18n.t(key, fallback) : fallback;
  }

  function read() {
    try {
      var saved = JSON.parse(window.localStorage.getItem(STORE) || '{}');
      return { done: Array.isArray(saved.done) ? saved.done.map(String) : [], quiet: saved.quiet === true };
    } catch (err) {
      return { done: [], quiet: false };
    }
  }

  function save() {
    try {
      window.localStorage.setItem(STORE, JSON.stringify(state));
    } catch (err) {
      /* private mode: the list still works until the page is closed */
    }
  }

  function has(id) {
    return state.done.indexOf(id) !== -1;
  }

  function itemOf(id) {
    return items.find(function (item) {
      return item.getAttribute('data-ach') === id;
    });
  }

  function render() {
    var count = items.filter(function (item) {
      var unlocked = has(item.getAttribute('data-ach'));
      item.classList.toggle('is-unlocked', unlocked);
      var label = item.querySelector('[data-ach-state]');
      var key = unlocked ? 'play.unlocked' : 'play.locked';
      label.setAttribute('data-i18n', key);
      label.textContent = unlocked ? t('play.unlocked', 'Unlocked') : t('play.locked', 'Locked');
      return unlocked;
    }).length;
    Array.prototype.forEach.call(document.querySelectorAll('[data-play-count]'), function (node) {
      node.textContent = count + '/' + items.length;
    });
    dialog.querySelector('[data-play-meter]').style.setProperty('--done', String(count / items.length));
    filter();
  }

  function filter() {
    var pressed = dialog.querySelector('[data-play-filter][aria-pressed="true"]');
    var wanted = pressed ? pressed.getAttribute('data-play-filter') : 'all';
    var words = search.value.trim().toLocaleLowerCase();
    items.forEach(function (item) {
      var unlocked = has(item.getAttribute('data-ach'));
      var named = !words || item.textContent.toLocaleLowerCase().indexOf(words) !== -1;
      item.hidden = !named || (wanted === 'unlocked' && !unlocked) || (wanted === 'locked' && unlocked);
    });
    none.hidden = items.some(function (item) {
      return !item.hidden;
    });
  }

  // --- the popup --------------------------------------------------------------------------------

  function lift() {
    // The top layer, so an unlock also shows over the open list.
    if (toast.showPopover) {
      try {
        toast.hidePopover();
      } catch (err) {
        /* it was not open */
      }
      toast.showPopover();
    }
    toast.classList.add('is-open');
    document.documentElement.classList.add('is-toasting');
  }

  function lower() {
    window.clearTimeout(leaving);
    if (!showing || toast.classList.contains('is-leaving')) return;
    toast.classList.add('is-leaving');
    window.setTimeout(function () {
      toast.classList.remove('is-open', 'is-leaving');
      if (toast.hidePopover) toast.hidePopover();
      document.documentElement.classList.remove('is-toasting');
      window.setTimeout(function () {
        showing = false;
        next();
      }, TOAST_GAP_MS);
    }, LEAVE_MS);
  }

  function next() {
    if (showing || !queue.length) return;
    showing = true;
    var item = itemOf(queue.shift());
    var platinum = item.getAttribute('data-grade') === 'platinum';
    var card = {
      displayName: item.querySelector('b').textContent.trim(),
      description: item.querySelector('span').textContent.trim(),
      gameName: 'Achievement Watcher Next',
      rarityPercent: null,
    };
    lift();
    frame.addEventListener(
      'load',
      function () {
        window.awDrop(frame, item.querySelector('.ico'), card, platinum ? 'platinum' : 'normal');
        window.clearTimeout(leaving);
        leaving = window.setTimeout(lower, TOAST_MS);
      },
      { once: true }
    );
    frame.src = 'assets/preset/' + preset + '/index.html?hold';
  }

  toast.addEventListener('click', lower);

  function unlock(id) {
    if (has(id)) return;
    state.done.push(id);
    save();
    render();
    openers.forEach(function (button) {
      button.classList.remove('is-new');
      void button.offsetWidth;
      button.classList.add('is-new');
    });
    live.textContent = t('play.unlocked', 'Unlocked') + ': ' + itemOf(id).querySelector('b').textContent.trim();
    if (!state.quiet && window.awDrop) {
      queue.push(id);
      next();
    }
    var rest = items.every(function (item) {
      var other = item.getAttribute('data-ach');
      return other === 'all' || has(other);
    });
    if (rest) unlock('all');
  }

  // --- the list --------------------------------------------------------------------------------

  function open() {
    if (dialog.open) return;
    dialog.showModal();
    unlock('list');
  }

  openers.forEach(function (button) {
    button.addEventListener('click', open);
  });
  dialog.querySelector('[data-play-close]').addEventListener('click', function () {
    dialog.close();
  });
  dialog.addEventListener('click', function (event) {
    if (event.target === dialog) dialog.close();
  });
  document.addEventListener('keydown', function (event) {
    if (!event.ctrlKey || !event.shiftKey || event.code !== 'KeyK') return;
    event.preventDefault();
    if (dialog.open) dialog.close();
    else if (!document.querySelector('dialog[open]')) open();
  });

  dialog.querySelector('.play-filters').addEventListener('click', function (event) {
    var chip = event.target.closest('[data-play-filter]');
    if (!chip) return;
    Array.prototype.forEach.call(dialog.querySelectorAll('[data-play-filter]'), function (other) {
      other.setAttribute('aria-pressed', String(other === chip));
    });
    filter();
  });

  search.addEventListener('input', filter);

  popups.checked = !state.quiet;
  popups.addEventListener('change', function () {
    state.quiet = !popups.checked;
    save();
  });
  dialog.querySelector('[data-play-reset]').addEventListener('click', function () {
    state.done = [];
    tried.clear();
    queue = [];
    save();
    render();
    document.dispatchEvent(new CustomEvent('aw-play-reset'));
  });

  // --- what unlocks them ------------------------------------------------------------------------

  document.addEventListener('aw-wall-lit', function (event) {
    if (event.detail.count >= LIGHTS_NEEDED) unlock('lights');
  });
  document.addEventListener('aw-screens-seen', function () {
    unlock('screens');
  });
  document.addEventListener('aw-tour-open', function () {
    unlock('tour');
  });
  document.addEventListener('aw-theme-worn', function () {
    unlock('theme');
  });
  document.addEventListener('aw-preset-tried', function (event) {
    preset = event.detail.slug;
    tried.add(preset);
    if (tried.size >= PRESETS_NEEDED) unlock('presets');
  });
  var day = document.querySelector('[data-theme-toggle]');
  if (day) {
    day.addEventListener('click', function () {
      unlock('day');
    });
  }
  // Only a language picked here counts, not the one the page opened in.
  document.addEventListener('change', function (event) {
    if (!event.target.closest('[data-lang-picker]')) return;
    document.addEventListener(
      'aw-i18n-applied',
      function () {
        unlock('language');
      },
      { once: true }
    );
  });
  document.addEventListener('aw-i18n-applied', render);

  var foot = document.querySelector('.foot-cols');
  if (foot && 'IntersectionObserver' in window) {
    new IntersectionObserver(
      function (entries) {
        if (entries[entries.length - 1].isIntersecting) unlock('end');
      },
      { threshold: 0.5 }
    ).observe(foot);
  }

  render();
})();
