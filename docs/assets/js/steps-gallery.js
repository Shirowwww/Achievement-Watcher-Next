/*
  The steps gallery: sets of achievement steps players shared, one game each.

  Two places a listing can come from, in the same shape, exactly as for presets and themes:

    gallery/steps/index.json          committed beside the page, written by tools/gallery/build-steps.js
    <data-gallery-api>/api/steps      the gallery service, which also takes submissions

  A set is a stranger's words, so everything in it reaches the page through textContent and nothing
  else. Reading a set fetches its file once, with ?view=1 on the service so a read is not counted as
  a download; the Download button is what counts.
*/
(function () {
  'use strict';

  var grid = document.querySelector('[data-steps-gallery]');
  if (!grid) return;

  var status = document.querySelector('[data-gallery-status]');
  var skeleton = document.querySelector('[data-gallery-skeleton]');
  var search = document.querySelector('[data-gallery-search]');
  var sortSelect = document.querySelector('[data-gallery-sort]');
  var countLabel = document.querySelector('[data-gallery-count]');
  var api = (grid.getAttribute('data-gallery-api') || '').replace(/\/$/, '');

  var EXTENSION = '.steps.json';
  var FILE_FORMAT = 'aw-next-achievement-steps';
  var MAX_UPLOAD = 512 * 1024;
  // A submission is text and draws nothing, so it answers quickly; this is only a ceiling.
  var UPLOAD_TIMEOUT_MS = 30000;
  // How much of a set the viewer will read: the service caps a set far below this.
  var MAX_VIEW_BYTES = 2 * 1024 * 1024;

  var entries = [];
  var fromService = false;
  var repaint = null;
  var viewer = null;

  function t(key, fallback) {
    return window.awI18n ? window.awI18n.t(key, fallback) : fallback;
  }

  function element(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function kilobytes(bytes) {
    return Math.max(1, Math.round(bytes / 1024)) + ' KB';
  }

  function formatDate(value) {
    try {
      return new Intl.DateTimeFormat(document.documentElement.lang || 'en', { dateStyle: 'medium' }).format(new Date(value));
    } catch (err) {
      return value;
    }
  }

  function gameOf(entry) {
    var game = entry && entry.game && typeof entry.game === 'object' ? entry.game : {};
    return { name: String(game.name || ''), appid: String(game.appid || '') };
  }

  // "Achievements 12", label first: a counted noun agrees differently in every language.
  function fact(label, value) {
    var node = element('span', 'steps-fact');
    node.appendChild(element('span', 'muted', label));
    node.appendChild(document.createTextNode(' '));
    node.appendChild(element('b', null, String(Number(value) || 0)));
    return node;
  }

  function counts(entry) {
    var row = element('div', 'steps-facts');
    row.appendChild(fact(t('steps.achievements', 'Achievements'), entry.achievements));
    row.appendChild(fact(t('steps.steps', 'Steps'), entry.steps));
    return row;
  }

  // The file a reader takes. The listing already carries addresses; a relative one is the committed copy.
  function downloadLink(entry, className) {
    var link = element('a', className, t('gallery.download', 'Download'));
    link.href = entry.file.path;
    link.setAttribute('download', entry.slug + EXTENSION);
    return link;
  }

  function card(entry) {
    var game = gameOf(entry);
    var article = element('article', 'preset-card steps-card');
    var body = element('div', 'body');

    var eyebrow = element('p', 'steps-game');
    eyebrow.appendChild(element('span', null, game.name));
    if (game.appid) eyebrow.appendChild(element('span', 'steps-appid', game.appid));
    body.appendChild(eyebrow);
    body.appendChild(element('h3', null, entry.name));

    if (entry.by) {
      var by = element('p', 'by');
      by.appendChild(document.createTextNode(t('gallery.by', 'by') + ' '));
      if (entry.link && /^https:\/\//.test(entry.link)) {
        var link = element('a', null, entry.by);
        link.href = entry.link;
        link.rel = 'noopener nofollow';
        by.appendChild(link);
      } else {
        by.appendChild(document.createTextNode(entry.by));
      }
      body.appendChild(by);
    }
    body.appendChild(element('p', 'desc', entry.summary || ''));
    body.appendChild(counts(entry));

    var footer = element('footer');
    var read = element('button', 'btn btn-ghost', t('steps.read', 'Read the steps'));
    read.type = 'button';
    read.addEventListener('click', function () {
      openViewer(entry);
    });
    footer.appendChild(read);
    footer.appendChild(downloadLink(entry, 'btn'));

    var meta = element('div', 'file-meta');
    var size = element('div', null, kilobytes(entry.file.bytes));
    var downloads = Number(entry.downloads);
    if (isFinite(downloads) && downloads > 0) {
      var taken = element('span', 'downloads', '↓ ' + downloads);
      taken.title = t('gallery.downloads', 'Downloads');
      size.appendChild(document.createTextNode(' · '));
      size.appendChild(taken);
    }
    meta.appendChild(size);
    if (entry.added) meta.appendChild(element('div', null, formatDate(entry.added)));
    meta.title = t('gallery.checksum', 'SHA-256') + ': ' + entry.file.sha256;
    footer.appendChild(meta);

    body.appendChild(footer);
    article.appendChild(body);
    return article;
  }

  // --- reading one set ------------------------------------------------------------------------

  function buildViewer() {
    var frame = element('dialog', 'lightbox steps-viewer');
    var head = element('div', 'steps-viewer-head');
    var game = element('p', 'steps-game');
    var title = element('h2', 'steps-viewer-title');
    var facts = element('div');
    var list = element('div', 'steps-viewer-body');
    var foot = element('div', 'steps-viewer-foot');
    var close = element('button', 'lightbox-close', '×');
    close.type = 'button';
    close.addEventListener('click', function () {
      frame.close();
    });
    frame.addEventListener('click', function (event) {
      if (event.target === frame) frame.close();
    });
    head.appendChild(game);
    head.appendChild(title);
    head.appendChild(facts);
    frame.appendChild(close);
    frame.appendChild(head);
    frame.appendChild(list);
    frame.appendChild(foot);
    document.body.appendChild(frame);
    return { frame: frame, game: game, title: title, facts: facts, list: list, foot: foot, close: close };
  }

  function readSet(entry) {
    var address = entry.file.path + (fromService ? (entry.file.path.indexOf('?') > -1 ? '&' : '?') + 'view=1' : '');
    return fetch(address, { cache: 'no-cache' })
      .then(function (response) {
        if (!response.ok) throw new Error(String(response.status));
        return response.text();
      })
      .then(function (text) {
        if (text.length > MAX_VIEW_BYTES) throw new Error('too large');
        var set = JSON.parse(text);
        if (!set || set.format !== FILE_FORMAT || !Array.isArray(set.achievements)) throw new Error('not a steps file');
        return set;
      });
  }

  function drawSet(list, set) {
    list.textContent = '';
    set.achievements.forEach(function (achievement) {
      if (!achievement || !Array.isArray(achievement.steps)) return;
      var section = element('section', 'steps-achievement');
      var name = String(achievement.displayName || achievement.name || '');
      section.appendChild(element('h3', null, name));
      if (achievement.name && achievement.name !== name) section.appendChild(element('p', 'steps-api small muted', String(achievement.name)));
      var ol = element('ol');
      achievement.steps.forEach(function (step) {
        ol.appendChild(element('li', null, String(step)));
      });
      section.appendChild(ol);
      list.appendChild(section);
    });
  }

  function openViewer(entry) {
    if (!viewer) viewer = buildViewer();
    var game = gameOf(entry);
    viewer.game.textContent = game.name;
    viewer.title.textContent = entry.name;
    viewer.facts.textContent = '';
    viewer.facts.appendChild(counts(entry));
    viewer.close.setAttribute('aria-label', t('gallery.zoomClose', 'Close'));
    viewer.frame.setAttribute('aria-label', entry.name);
    viewer.list.textContent = '';
    viewer.list.appendChild(element('p', 'muted', t('gallery.loadingBody', 'One moment.')));
    viewer.foot.textContent = '';
    viewer.foot.appendChild(element('p', 'small muted', t('steps.importHint', 'In AW Next: open the game, then Steps, Import steps, and choose this file.')));
    viewer.foot.appendChild(downloadLink(entry, 'btn'));
    if (typeof viewer.frame.showModal === 'function') viewer.frame.showModal();
    else viewer.frame.setAttribute('open', '');

    readSet(entry)
      .then(function (set) {
        if (viewer.title.textContent === entry.name) drawSet(viewer.list, set);
      })
      .catch(function () {
        viewer.list.textContent = '';
        viewer.list.appendChild(element('p', 'bad', t('steps.readFailed', 'These steps could not be loaded. Download the file instead.')));
      });
  }

  // --- the listing ----------------------------------------------------------------------------

  function matches(entry, query) {
    if (!query) return true;
    var game = gameOf(entry);
    var haystack = [entry.name, game.name, game.appid, entry.by, entry.summary].join(' ').toLowerCase();
    return query.split(/\s+/).every(function (word) {
      return haystack.indexOf(word) > -1;
    });
  }

  function ready() {
    if (skeleton) skeleton.hidden = true;
    if (status) status.removeAttribute('data-loading');
  }

  function message(title, body) {
    ready();
    if (!status) return;
    grid.hidden = true;
    status.hidden = false;
    status.textContent = '';
    status.appendChild(element('h3', null, title));
    status.appendChild(element('p', null, body));
  }

  function render() {
    ready();
    var query = (search && search.value ? search.value : '').trim().toLowerCase();
    var shown = entries.filter(function (entry) {
      return matches(entry, query);
    });
    var order = sortSelect ? String(sortSelect.value || '') : '';
    if (order === 'game') {
      shown.sort(function (a, b) {
        return gameOf(a).name.localeCompare(gameOf(b).name, 'en') || a.name.localeCompare(b.name, 'en');
      });
    } else if (order === 'downloads') {
      shown.sort(function (a, b) {
        return (Number(b.downloads) || 0) - (Number(a.downloads) || 0);
      });
    }

    grid.textContent = '';
    shown.forEach(function (entry) {
      grid.appendChild(card(entry));
    });
    grid.hidden = shown.length === 0;
    if (status) {
      status.hidden = shown.length !== 0;
      if (!shown.length) {
        status.textContent = '';
        status.appendChild(element('h3', null, t('gallery.noneTitle', 'Nothing matches that')));
        status.appendChild(element('p', null, t('steps.noneBody', 'Try another spelling of the game, or a shorter search.')));
      }
    }
    if (countLabel) countLabel.textContent = shown.length === entries.length ? String(entries.length) : shown.length + ' / ' + entries.length;
  }

  function empty() {
    message(t('steps.emptyTitle', 'No shared steps yet'), t('steps.emptyBody', 'This is where shared steps appear. Yours can be the first ones.'));
    if (countLabel) countLabel.textContent = '0';
  }

  // Only entries that can be drawn and downloaded: a listing is data from somewhere else.
  function usable(entry) {
    return entry && typeof entry.slug === 'string' && typeof entry.name === 'string' && entry.file && typeof entry.file.path === 'string';
  }

  function show(index) {
    entries = ((index && Array.isArray(index.sets) && index.sets) || []).filter(usable);
    repaint = entries.length ? render : empty;
    repaint();
  }

  function listing(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (response) {
      if (!response.ok) throw new Error(String(response.status));
      return response.json();
    });
  }

  function load() {
    if (!api) return listing('index.json').then(show);
    return listing(api + '/api/steps')
      .then(function (index) {
        fromService = true;
        show(index);
        setupUpload();
      })
      .catch(function () {
        // The service is the source of truth when it answers; the committed copy is still a gallery.
        fromService = false;
        return listing('index.json').then(show);
      });
  }

  // --- sending one in -------------------------------------------------------------------------

  function setupUpload() {
    var panel = document.querySelector('[data-gallery-upload]');
    var input = document.querySelector('[data-gallery-file]');
    var note = document.querySelector('[data-gallery-upload-status]');
    var chosenLine = panel && panel.querySelector('[data-upload-chosen]');
    var clearButton = panel && panel.querySelector('[data-upload-clear]');
    var sendButton = panel && panel.querySelector('[data-upload-send]');
    if (!panel || !input || !api) return;
    panel.hidden = false;
    // The app's Share these steps opens #send: the panel was hidden when the browser looked for it.
    if (location.hash === '#send') panel.scrollIntoView({ block: 'center' });

    var busy = false;
    var pending = null;

    function tell(text, kindOfMessage) {
      if (!note) return;
      note.textContent = text;
      note.className = 'small' + (kindOfMessage ? ' ' + kindOfMessage : '');
    }

    function field(selector) {
      var box = panel.querySelector(selector);
      return box ? String(box.value || '').trim() : '';
    }

    function wantedName() {
      return field('[data-upload-name]');
    }

    function drawPending() {
      if (chosenLine) {
        chosenLine.textContent = pending ? pending.name + ' · ' + kilobytes(pending.size) : t('gallery.uploadNoFile', 'No file chosen yet.');
        chosenLine.className = pending ? 'small' : 'small muted';
      }
      if (clearButton) clearButton.hidden = !pending;
      if (sendButton) sendButton.disabled = !pending || busy || !wantedName();
      panel.setAttribute('data-has-file', pending ? 'true' : 'false');
    }

    function wrongFile() {
      pending = null;
      drawPending();
      tell(t('steps.uploadWrongFile', 'That is not an AW Next steps file. Save one from the game, Steps, Share these steps.'), 'bad');
    }

    // Read here only to refuse a wrong file early and to fill in the name; the service reads it properly.
    function hold(file) {
      if (!/\.json$/i.test(file.name)) return wrongFile();
      if (file.size > MAX_UPLOAD) {
        pending = null;
        drawPending();
        return tell(t('steps.uploadTooBig', 'That file is over 512 KB, which is more than the gallery takes.'), 'bad');
      }
      file
        .text()
        .then(function (text) {
          var set = JSON.parse(text.replace(/^﻿/, ''));
          if (!set || set.format !== FILE_FORMAT || !Array.isArray(set.achievements)) throw new Error('not a steps file');
          pending = file;
          var nameBox = panel.querySelector('[data-upload-name]');
          var gameName = set.game && typeof set.game.name === 'string' ? set.game.name.trim() : '';
          if (nameBox && !nameBox.value.trim() && gameName) nameBox.value = gameName.slice(0, 80);
          drawPending();
          tell(t('gallery.uploadReady', 'Ready. Check what the card should say, then press Publish.'));
        })
        .catch(wrongFile);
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
      if (busy) return;
      var file = pending;
      if (!file) return tell(t('gallery.uploadNoFileYet', 'Choose a file first.'), 'bad');
      if (!wantedName()) {
        var nameBox = panel.querySelector('[data-upload-name]');
        if (nameBox) nameBox.focus();
        return tell(t('gallery.uploadNeedsName', 'It needs a name. That is the heading of the card.'), 'bad');
      }
      busy = true;
      panel.setAttribute('data-busy', 'true');
      drawPending();
      tell(t('steps.uploadSending', 'Sending...'));

      var abort = window.AbortController ? new AbortController() : null;
      var timer = window.setTimeout(function () {
        if (abort) abort.abort();
      }, UPLOAD_TIMEOUT_MS);

      // The body is the file; the three words ride in the query string as suggestions.
      var extra = new URLSearchParams();
      var typed = { name: wantedName(), description: field('[data-upload-description]'), by: field('[data-upload-credit]') };
      Object.keys(typed).forEach(function (key) {
        if (typed[key]) extra.set(key, typed[key]);
      });
      var query = extra.toString();

      fetch(api + '/api/steps' + (query ? '?' + query : ''), {
        method: 'POST',
        body: file,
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
            var text = data.error || t('gallery.uploadFailed', 'It could not be sent:') + ' ' + result.response.status;
            if (result.response.status === 429) {
              var again = when(result.response.headers.get('retry-after'));
              if (again) text += ' (' + again + ')';
            }
            return tell(text, 'bad');
          }
          if (data.status === 'published') return tell(t('steps.uploadPublished', 'Those steps are already in the gallery.'));
          if (data.status === 'rejected') return tell(t('gallery.uploadRejected', 'That file has already been looked at and was not listed.'));
          if (data.status === 'pending' && result.response.status === 200) return tell(t('gallery.uploadPending', 'That one is already waiting to be looked at.'));
          panel.querySelectorAll('input[type="text"]').forEach(function (box) {
            box.value = '';
          });
          pending = null;
          input.value = '';
          tell(t('gallery.uploadQueued', 'Sent. A maintainer looks at it before it appears here.'), 'good');
        })
        .catch(function (err) {
          tell(t('gallery.uploadFailed', 'It could not be sent:') + ' ' + (err && err.message ? err.message : err), 'bad');
        })
        .then(function () {
          window.clearTimeout(timer);
          busy = false;
          panel.removeAttribute('data-busy');
          drawPending();
        });
    }

    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      if (file) hold(file);
    });
    if (clearButton) {
      clearButton.addEventListener('click', function () {
        pending = null;
        input.value = '';
        drawPending();
        tell('');
      });
    }
    if (sendButton) sendButton.addEventListener('click', send);
    var nameField = panel.querySelector('[data-upload-name]');
    if (nameField) nameField.addEventListener('input', drawPending);

    ['dragenter', 'dragover'].forEach(function (name) {
      panel.addEventListener(name, function (event) {
        event.preventDefault();
        panel.setAttribute('data-drop', 'true');
      });
    });
    ['dragleave', 'dragend', 'drop'].forEach(function (name) {
      panel.addEventListener(name, function () {
        panel.removeAttribute('data-drop');
      });
    });
    panel.addEventListener('drop', function (event) {
      event.preventDefault();
      var file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) hold(file);
    });
    drawPending();
  }

  load().catch(function (err) {
    var detail = err.message;
    repaint = function () {
      message(t('gallery.errorTitle', 'The listing could not be loaded'), t('steps.errorBody', 'Reload the page, or browse the files on GitHub.') + ' (' + detail + ')');
      if (countLabel) countLabel.textContent = '0';
    };
    repaint();
  });

  // Redraws whatever the page shows: an empty gallery stays the empty message while typing.
  function again() {
    if (repaint) repaint();
  }
  if (search) search.addEventListener('input', again);
  if (sortSelect) sortSelect.addEventListener('change', again);
  document.addEventListener('aw-i18n-applied', function () {
    if (repaint) repaint();
  });
})();
