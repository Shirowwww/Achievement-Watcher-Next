/*
  Sending a steps file to the gallery, from the "+" card (any game) or from a game's page (that
  game only). The file is read here only to show what it holds and to refuse a wrong one early;
  nothing leaves the browser before Publish, and the service reads it again with the app's reader.
  Helpers come from steps-gallery.js (window.awSteps); every word from the file is set as text.
*/
(function () {
  'use strict';

  var steps = window.awSteps;
  var dialog = document.querySelector('[data-gallery-upload]');
  if (!steps || !dialog) return;

  var t = steps.t;
  var element = steps.element;
  var FILE_FORMAT = 'aw-next-achievement-steps';
  var MAX_UPLOAD = 512 * 1024;
  var UPLOAD_TIMEOUT_MS = 30000;
  var SHOWN = 5;

  var $ = function (selector) {
    return dialog.querySelector(selector);
  };
  var input = $('[data-gallery-file]');
  var sendButton = $('[data-upload-send]');
  var nameBox = $('[data-upload-name]');

  // mode 'plus' (game read from the file) or 'game' (locked to `locked`, a game summary).
  var current = { mode: 'plus', locked: null, file: null, set: null, busy: false, expanded: false, coverage: null };

  function tell(message, kind) {
    var status = $('[data-up-status]');
    status.textContent = message || '';
    status.className = 'small' + (kind ? ' ' + kind : '');
  }

  function field(selector) {
    var box = $(selector);
    return box ? String(box.value || '').trim() : '';
  }

  function sameGame(set, game) {
    var appid = String(set.game.appid || '');
    var ids = game.ids || [game.appid];
    return ids.indexOf(appid) > -1 || (steps.gameKey(set.game.name) && steps.gameKey(set.game.name) === steps.gameKey(game.name));
  }

  function covered(set) {
    return set.achievements.filter(function (entry) {
      return entry && Array.isArray(entry.steps) && entry.steps.length;
    });
  }

  function drawHead() {
    var locked = current.locked;
    var head = $('[data-up-head]');
    var thumb = $('[data-up-thumb]');
    var cover = locked ? steps.imageUrl(locked.cover) : '';
    head.classList.toggle('no-thumb', !cover);
    thumb.hidden = !cover;
    if (cover) thumb.src = cover;
    else thumb.removeAttribute('src');
    $('[data-up-title]').textContent = locked ? steps.text(t('steps.addForTitle', 'Add steps for {game}'), { game: locked.name }) : t('steps.addGameTitle', 'Add a game to the gallery');
    var source = locked && /^[0-9]+$/.test(locked.appid) ? 'Steam ' + locked.appid : locked ? locked.appid : '';
    $('[data-up-sub]').textContent = locked
      ? steps.text(t('steps.addForSub', 'The file must be for this game: {id}.'), { id: source })
      : t('steps.addGameSub', 'One file from AW Next: the game, its cover and the achievements come with it.');
  }

  function fileLine(ok) {
    var line = $('[data-up-file]');
    line.hidden = !current.file;
    if (!current.file) return;
    var slot = $('[data-up-file-icon]');
    slot.textContent = '';
    var mark = steps.icon(ok ? 'ok' : 'warn');
    if (!ok) mark.style.fill = 'var(--muted)';
    slot.appendChild(mark);
    $('[data-up-file-name]').textContent = current.file.name;
    $('[data-up-file-size]').textContent = window.awSize(current.file.size);
  }

  function miniList(set) {
    var list = element('ul', 'mini-list');
    var rows = covered(set);
    var coverage = current.coverage;
    var visible = current.expanded ? rows : rows.slice(0, SHOWN);
    visible.forEach(function (entry) {
      var item = element('li');
      var img = steps.picture(entry.icon, null, '');
      item.appendChild(img || element('span', 'mini-icon-blank'));
      var name = element('span', null, String(entry.displayName || entry.name || ''));
      var known = coverage && (coverage.has(String(entry.name)) || coverage.has(String(entry.displayName || '').trim().toLowerCase()));
      if (coverage && !known) {
        name.appendChild(document.createTextNode(' '));
        name.appendChild(element('span', 'is-new small', '· ' + t('steps.firstSteps', 'first steps for this one')));
      }
      item.appendChild(name);
      item.appendChild(element('span', 'n', steps.text(steps.plural(entry.steps.length, t('steps.stepsOne', '{n} step'), t('steps.stepsMany', '{n} steps')), { n: steps.number(entry.steps.length) })));
      list.appendChild(item);
    });
    if (rows.length > SHOWN && !current.expanded) {
      var more = element('li');
      more.style.display = 'block';
      more.style.padding = '0';
      var button = element('button', 'more', steps.text(t('steps.showOthers', 'Show the {n} others'), { n: steps.number(rows.length - SHOWN) }));
      button.type = 'button';
      button.addEventListener('click', function () {
        current.expanded = true;
        drawPreview();
        // The button has gone; the first of the rows it revealed takes its place.
        var shown = $('[data-up-preview]').querySelectorAll('li')[SHOWN];
        shown.setAttribute('tabindex', '-1');
        shown.focus();
      });
      more.appendChild(button);
      list.appendChild(more);
    }
    return list;
  }

  function drawPreview() {
    var host = $('[data-up-preview]');
    host.textContent = '';
    var set = current.set;
    if (!set) {
      host.hidden = true;
      return;
    }
    host.hidden = false;
    var known = steps.findGame(set.game.appid, set.game.name);
    var game = element('div', 'preview-game');
    var cover = steps.picture(set.game.cover, null, '');
    if (cover) game.appendChild(cover);
    var words = element('div');
    words.appendChild(element('h3', null, String(set.game.name)));
    var source = /^[0-9]+$/.test(String(set.game.appid)) ? 'Steam ' + set.game.appid : String(set.game.appid);
    var total = Number(set.game.achievementCount) || set.achievements.length;
    var facts = [source, steps.text(steps.plural(total, t('steps.achievementsOne', '{n} achievement'), t('steps.achievementsMany', '{n} achievements')), { n: steps.number(total) })];
    if (cover) facts.push(t('steps.picturesFromFile', 'cover and icons from the file'));
    words.appendChild(element('p', null, facts.join(' · ')));
    var badge = known
      ? element('span', 'badge is-quiet', steps.text(steps.plural(known.authors, t('steps.joinsOne', 'Joins 1 author on this game'), t('steps.joinsMany', 'Joins {n} authors on this game')), { n: steps.number(known.authors) }))
      : element('span', 'badge', t('steps.newGame', 'New game in the gallery'));
    words.appendChild(badge);
    game.appendChild(words);
    host.appendChild(game);

    var rows = covered(set);
    var stepCount = rows.reduce(function (sum, entry) {
      return sum + entry.steps.length;
    }, 0);
    var section = element('div', 'up-section');
    var title = element('h4', null, t('steps.willPublish', 'What will be published'));
    var counted = [
      steps.text(steps.plural(rows.length, t('steps.achievementsOne', '{n} achievement'), t('steps.achievementsMany', '{n} achievements')), { n: steps.number(rows.length) }),
      steps.text(steps.plural(stepCount, t('steps.stepsOne', '{n} step'), t('steps.stepsMany', '{n} steps')), { n: steps.number(stepCount) }),
    ];
    title.appendChild(element('span', null, ' · ' + counted.join(' · ')));
    section.appendChild(title);
    section.appendChild(miniList(set));
    host.appendChild(section);
  }

  function drawState() {
    var set = current.set;
    var wrong = Boolean(set && current.mode === 'game' && current.locked && !sameGame(set, current.locked));
    $('[data-up-drop]').hidden = Boolean(current.file);
    $('[data-up-howto]').hidden = Boolean(current.file);
    fileLine(Boolean(set) && !wrong);
    var error = $('[data-up-error]');
    error.textContent = '';
    error.hidden = !wrong;
    if (wrong) {
      error.appendChild(steps.icon('warn'));
      var words = element('div');
      var first = element('p');
      first.appendChild(element('b', null, steps.text(t('steps.wrongGame', 'This file is for {file}, not {game}.'), { file: set.game.name, game: current.locked.name })));
      words.appendChild(first);
      words.appendChild(element('p', null, t('steps.wrongGameBody', 'Nothing was sent. To share it, use the Add a game card on the gallery’s front page, where the game is read from the file.')));
      var again = element('p');
      again.style.marginTop = '12px';
      var instead = element('button', 'btn btn-ghost btn-small', steps.text(t('steps.addInstead', 'Add {game} instead'), { game: set.game.name }));
      instead.type = 'button';
      instead.addEventListener('click', function () {
        current.mode = 'plus';
        current.locked = null;
        drawHead();
        loadCoverage();
        drawState();
        $('[data-up-title]').focus();
      });
      again.appendChild(instead);
      words.appendChild(again);
      error.appendChild(words);
    }
    if (wrong) $('[data-up-preview]').hidden = true;
    else drawPreview();
    $('[data-up-fields]').hidden = !set || wrong;
    var ready = Boolean(set) && !wrong;
    $('[data-up-foot]').textContent = ready
      ? t('steps.footReady', 'Published under CC BY 4.0 once a maintainer has read it. Your ticks stay on your PC.')
      : t('steps.footEmpty', 'Only the steps file is taken, 512 KB at most.');
    sendButton.disabled = !ready || current.busy || !field('[data-upload-name]');
  }

  // Which achievements somebody already wrote steps for, to mark the first ones; best effort.
  function loadCoverage() {
    current.coverage = null;
    var set = current.set;
    var known = set && steps.findGame(set.game.appid, set.game.name);
    if (!known) return;
    var asked = set;
    steps
      .loadDetail(known.appid)
      .then(function (detail) {
        if (current.set !== asked) return;
        var names = new Set();
        detail.achievements.forEach(function (achievement) {
          if (!achievement.versions.length) return;
          names.add(String(achievement.name));
          names.add(String(achievement.displayName || '').trim().toLowerCase());
          achievement.versions.forEach(function (version) {
            names.add(String(version.achievement));
          });
        });
        current.coverage = names;
        drawState();
      })
      .catch(function () {
        /* no marks then: the list itself is still right */
      });
  }

  function refuse(message) {
    current.file = null;
    current.set = null;
    input.value = '';
    drawState();
    tell(message, 'bad');
  }

  function hold(file) {
    tell('');
    if (!/\.json$/i.test(file.name)) return refuse(t('steps.uploadWrongFile', 'That is not an AW Next steps file. Save one from the game, Steps, Share these steps.'));
    if (file.size > MAX_UPLOAD) return refuse(t('steps.uploadTooBig', 'That file is over 512 KB, which is more than the gallery takes.'));
    file
      .text()
      .then(function (raw) {
        var set = JSON.parse(raw.replace(/^﻿/, ''));
        var valid =
          set &&
          set.format === FILE_FORMAT &&
          (set.version === 1 || set.version === 2) &&
          Array.isArray(set.achievements) &&
          set.game &&
          typeof set.game.name === 'string' &&
          set.game.name.trim() &&
          (typeof set.game.appid === 'string' || typeof set.game.appid === 'number');
        if (!valid) throw new Error('not a steps file');
        set.achievements = set.achievements.filter(function (entry) {
          return entry && typeof entry === 'object' && typeof entry.name === 'string';
        });
        if (!covered(set).length) throw new Error('no steps');
        current.file = file;
        current.set = set;
        current.expanded = false;
        // The name read from the file before this one is not the sender's: it follows the new file.
        if (nameBox && (!nameBox.value.trim() || nameBox.value === current.named)) nameBox.value = current.named = String(set.game.name).trim().slice(0, 80);
        loadCoverage();
        drawState();
      })
      .catch(function () {
        refuse(t('steps.uploadWrongFile', 'That is not an AW Next steps file. Save one from the game, Steps, Share these steps.'));
      });
  }

  function when(seconds) {
    var wait = Number(seconds);
    if (!isFinite(wait) || wait <= 0) return '';
    try {
      var format = new Intl.RelativeTimeFormat(document.documentElement.lang || 'en', { numeric: 'auto' });
      return wait < 90 ? format.format(Math.ceil(wait), 'second') : format.format(Math.ceil(wait / 60), 'minute');
    } catch (err) {
      return '';
    }
  }

  function send() {
    if (current.busy || !current.file || !steps.api) return;
    if (!field('[data-upload-name]')) {
      nameBox.focus();
      return tell(t('gallery.uploadNeedsName', 'It needs a name. That is the heading of the card.'), 'bad');
    }
    current.busy = true;
    drawState();
    tell(t('steps.uploadSending', 'Sending...'));
    // The dialog may be closed and opened again, or given another file, before the answer comes.
    var sent = current;
    var file = current.file;
    var answer = function (message, kind) {
      if (current === sent) tell(message, kind);
    };
    var abort = window.AbortController ? new AbortController() : null;
    var timer = window.setTimeout(function () {
      if (abort) abort.abort();
    }, UPLOAD_TIMEOUT_MS);
    // The body is the file; the three words ride in the query string as suggestions.
    var extra = new URLSearchParams();
    var typed = { name: field('[data-upload-name]'), description: field('[data-upload-description]'), by: field('[data-upload-credit]') };
    Object.keys(typed).forEach(function (key) {
      if (typed[key]) extra.set(key, typed[key]);
    });
    fetch(steps.api + '/api/steps?' + extra.toString(), {
      method: 'POST',
      body: current.file,
      headers: { 'content-type': 'application/json' },
      signal: abort ? abort.signal : undefined,
    })
      .then(function (response) {
        return response.json().then(
          function (data) {
            return { response: response, data: data || {} };
          },
          function () {
            return { response: response, data: {} };
          }
        );
      })
      .then(function (result) {
        var data = result.data;
        if (!result.response.ok) {
          // What the service says is in English: the page's own words come first.
          var message = t('gallery.uploadFailed', 'It could not be sent:') + ' ' + (data.error || result.response.status);
          if (result.response.status === 429) {
            var later = when(result.response.headers.get('retry-after'));
            if (later) message += ' (' + later + ')';
          }
          return answer(message, 'bad');
        }
        if (data.status === 'published') return answer(t('steps.uploadPublished', 'Those steps are already in the gallery.'));
        if (data.status === 'rejected') return answer(t('gallery.uploadRejected', 'That file has already been looked at and was not listed.'));
        if (data.status === 'pending' && result.response.status === 200) return answer(t('gallery.uploadPending', 'That one is already waiting to be looked at.'));
        answer(t('gallery.uploadQueued', 'Sent. A maintainer looks at it before it appears here.'), 'good');
        if (current !== sent || current.file !== file) return;
        dialog.querySelectorAll('input[type="text"]').forEach(function (box) {
          box.value = '';
        });
        current.file = null;
        current.set = null;
        input.value = '';
      })
      .catch(function (err) {
        answer(t('gallery.uploadFailed', 'It could not be sent:') + ' ' + (err && err.message ? err.message : err), 'bad');
      })
      .then(function () {
        window.clearTimeout(timer);
        sent.busy = false;
        drawState();
      });
  }

  function open(mode, locked) {
    current = { mode: locked ? 'game' : 'plus', locked: locked || null, file: null, set: null, busy: false, expanded: false, coverage: null };
    input.value = '';
    dialog.querySelectorAll('input[type="text"]').forEach(function (box) {
      box.value = '';
    });
    tell('');
    drawHead();
    drawState();
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    // Focus lands on the title, not on the close button: the dialog reads from the top.
    $('[data-up-title]').focus();
  }

  function close() {
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  input.addEventListener('change', function () {
    var file = input.files && input.files[0];
    if (file) hold(file);
  });
  $('[data-up-another]').addEventListener('click', function () {
    input.click();
  });
  dialog.querySelectorAll('[data-up-close]').forEach(function (button) {
    button.addEventListener('click', close);
  });
  dialog.addEventListener('click', function (event) {
    if (event.target === dialog) close();
  });
  sendButton.addEventListener('click', send);
  nameBox.addEventListener('input', drawState);

  var drop = $('[data-up-drop]');
  ['dragenter', 'dragover'].forEach(function (name) {
    dialog.addEventListener(name, function (event) {
      event.preventDefault();
      drop.setAttribute('data-drop', 'true');
    });
  });
  ['dragleave', 'dragend', 'drop'].forEach(function (name) {
    dialog.addEventListener(name, function () {
      drop.removeAttribute('data-drop');
    });
  });
  dialog.addEventListener('drop', function (event) {
    event.preventDefault();
    var file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) hold(file);
  });
  document.addEventListener('aw-i18n-applied', function () {
    if (dialog.open) {
      drawHead();
      drawState();
    }
  });

  steps.openUpload = open;
})();
