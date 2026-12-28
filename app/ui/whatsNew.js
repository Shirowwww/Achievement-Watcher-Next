'use strict';

/*
  Settings > What's new. The notes arrive from the main process (whats-new:load, util/whatsNew.js)
  as { kind, text } blocks and are built here with textContent only: they come from the network.
  The page also opens on its own once after a stable update (afterStart, called by app.js).
*/

const whatsNewModel = require(path.join(appPath, 'util/whatsNew.js'));
const whatsNewChannel = require(path.join(appPath, 'util/updateChannel.js'));
const { splitLead } = require(path.join(appPath, 'util/noteLead.js'));
const whatsNewText = require(path.join(appPath, 'locale/t.js')).localeText;
const whatsNewIpc = require('electron').ipcRenderer;

(function ($, window, document) {
  const VIEW = 'whatsnew';
  const CATCH_UP = 'since';
  const NIGHTLY = 'nightly';
  const label = (key, params) => whatsNewText(`settings.whatsNew.${key}`, params);

  const state = {
    nightly: null, // null until the page first opens: it then follows the update channel
    query: '',
    selected: CATCH_UP,
    since: '', // the last version shown before this start, for "Since your last visit"
    data: null,
    loadedFor: '',
    loading: null,
  };

  const appConfig = () => (window.app && window.app.config) || {};
  const installedVersion = () => remote.app.getVersion();

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // Matched on the text itself: lower-casing can change a string's length ("İ" becomes two
  // characters), so positions found in a lower-cased copy would mark the wrong letters.
  const queryPattern = () => new RegExp(state.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');

  // The query's matches wrapped in <mark>, built as nodes: the text is never parsed as markup.
  function highlighted(tag, className, text) {
    const node = el(tag, className);
    if (!state.query) {
      node.textContent = text;
      return node;
    }
    let at = 0;
    const pattern = queryPattern();
    for (let hit = pattern.exec(text); hit; hit = pattern.exec(text)) {
      if (hit.index > at) node.append(text.slice(at, hit.index));
      node.append(el('mark', '', hit[0]));
      at = hit.index + hit[0].length;
    }
    if (at < text.length) node.append(text.slice(at));
    return node;
  }

  const matches = (text) => !state.query || queryPattern().test(text);

  // The note's subject as a title over the rest of it; a note without one stays a plain line.
  function noteItem(text) {
    const parts = splitLead(text);
    if (!parts) return highlighted('li', '', text);
    const node = el('li');
    const lead = highlighted('span', 'whats-new-lead', parts.lead);
    if (parts.issues) lead.append(' ', highlighted('span', 'whats-new-issues', parts.issues));
    node.append(lead, highlighted('span', 'whats-new-detail', parts.body));
    return node;
  }

  // Headings stay only while something under them matches; list items are grouped into one <ul>.
  function blocksFragment(blocks) {
    const out = document.createDocumentFragment();
    let list = null;
    let heading = null;
    for (const block of blocks) {
      if (block.kind === 'heading') {
        heading = block.text;
        list = null;
        continue;
      }
      if (!matches(block.text)) continue;
      if (heading) {
        out.append(el('h4', 'whats-new-heading', heading));
        heading = null;
      }
      if (block.kind === 'item') {
        if (!list) out.append((list = el('ul', 'whats-new-list')));
        list.append(noteItem(block.text));
      } else {
        list = null;
        out.append(highlighted('p', 'whats-new-text', block.text));
      }
    }
    return out;
  }

  function chip(text, className) {
    return el('span', `whats-new-chip ${className || ''}`.trim(), text);
  }

  const formatDate = (iso, options) => (iso ? new Date(iso).toLocaleDateString(document.documentElement.lang || undefined, options) : '');

  function article(entry) {
    const body = blocksFragment(entry.blocks);
    // Nothing in the nightlies yet (right after a stable release) is said, not left as an empty block.
    const none = entry.nightly && !entry.blocks.length && !state.query && !buildEntries().length;
    if (none) body.append(el('p', 'whats-new-text', label('nightlyNone')));
    if (!body.childNodes.length) return null;
    const node = el('article', 'whats-new-version');
    const hero = el('header', 'whats-new-hero');
    const head = el('h3', 'whats-new-version-title', entry.nightly ? label('nextVersion') : entry.version);
    if (entry.nightly) head.append(chip(label('nightlyChip'), 'is-nightly'));
    else if (entry.version === installedVersion()) head.append(chip(label('installedChip')));
    else if (sinceList().some((v) => v.version === entry.version)) head.append(chip(label('newChip'), 'is-new'));
    hero.append(head);
    if (entry.nightly) hero.append(el('p', 'whats-new-meta', label('nightlyMeta')));
    if (entry.build && entry.date) hero.append(el('p', 'whats-new-meta', formatDate(entry.date, { day: 'numeric', month: 'long', year: 'numeric' })));
    // The summary a version opens on belongs with its number.
    if (body.firstChild.matches('.whats-new-text')) hero.append(body.firstChild);
    node.append(hero, body);
    return node;
  }

  const stableList = () => (state.data ? state.data.versions : []);
  const sinceList = () => whatsNewModel.versionsSince(stableList(), state.since);
  const nightlyEntry = () => (state.nightly && state.data && state.data.nightly ? { nightly: true, version: NIGHTLY, blocks: state.data.nightly.blocks } : null);
  // Each nightly on its own, under the whole of the next version: listed while that group is picked.
  const buildEntries = () => (nightlyEntry() ? (state.data.nightly.builds || []).map((build) => ({ ...build, build: true })) : []);
  const buildOpen = () => !state.query && (state.selected === NIGHTLY || buildEntries().some((entry) => entry.version === state.selected));

  function shownEntries() {
    const all = [nightlyEntry(), ...stableList()].filter(Boolean);
    if (state.query) return all;
    if (state.selected === CATCH_UP) return sinceList();
    return [...all, ...buildEntries()].filter((entry) => entry.version === state.selected);
  }

  // A selection that no longer exists (nightlies turned off, nothing to catch up on) falls on the newest.
  function settleSelection() {
    const ids = [nightlyEntry(), ...buildEntries(), ...stableList()].filter(Boolean).map((entry) => entry.version);
    if (state.selected === CATCH_UP && sinceList().length) return;
    if (!ids.includes(state.selected)) state.selected = ids[0] || '';
  }

  function navButton(id, text, tag) {
    const button = el('button', 'whats-new-pick');
    button.type = 'button';
    button.dataset.pick = id;
    button.setAttribute('aria-current', String(state.selected === id && !state.query));
    button.append(el('span', 'whats-new-pick-label', text));
    if (tag) button.append(tag);
    return button;
  }

  // "nightly 3" and its day, or the installed chip on the one this copy runs.
  function buildButton(entry) {
    const number = (/-nightly\.(\d+)$/.exec(entry.version) || [])[1] || '';
    const tag = entry.version === installedVersion() ? chip(label('installedChip')) : el('span', 'whats-new-pick-date', formatDate(entry.date, { day: 'numeric', month: 'short' }));
    const button = navButton(entry.version, `${label('nightlyChip')} ${number}`, tag);
    button.classList.add('is-build');
    return button;
  }

  function renderVersions() {
    const nav = document.getElementById('whats-new-versions');
    nav.replaceChildren();
    const since = sinceList();
    if (since.length) nav.append(navButton(CATCH_UP, label('since'), chip(String(since.length), 'is-new')));
    const nightly = nightlyEntry();
    if (nightly) nav.append(navButton(NIGHTLY, label('nextVersion'), chip(label('nightlyChip'), 'is-nightly')));
    if (buildOpen()) nav.append(...buildEntries().map(buildButton));
    for (const entry of stableList()) {
      nav.append(navButton(entry.version, entry.version, entry.version === installedVersion() ? chip(label('installedChip')) : null));
    }
    const older = el('a', 'whats-new-older', label('olderVersions'));
    older.dataset.awLink = 'releases';
    older.target = '_blank';
    nav.append(older);
    if (typeof window.applyExternalLinks === 'function') window.applyExternalLinks($(nav));
  }

  function renderNotes() {
    const notes = document.getElementById('whats-new-notes');
    notes.replaceChildren();
    const articles = shownEntries().map(article).filter(Boolean);
    if (articles.length) notes.append(...articles);
    else notes.append(el('p', 'whats-new-empty', state.query ? label('noMatch') : ''));
    notes.scrollTop = 0;
  }

  function renderStatus(kind) {
    const notes = document.getElementById('whats-new-notes');
    document.getElementById('whats-new-versions').replaceChildren();
    notes.replaceChildren(el('p', 'whats-new-empty', label(kind === 'failed' ? 'failed' : 'loading')));
    if (kind !== 'failed') return;
    const retry = el('button', 'whats-new-retry inline-action-btn', label('retry'));
    retry.type = 'button';
    retry.addEventListener('click', () => load(true));
    notes.append(retry);
  }

  function render() {
    if (!state.data) return;
    settleSelection();
    renderVersions();
    renderNotes();
  }

  function paintStatic() {
    $('#whats-new-search').attr('placeholder', label('search')).attr('aria-label', label('search'));
    $('#whats-new-channel').attr('aria-label', label('channel'));
    $('#whats-new-channel [data-channel=stable]').text(label('stable'));
    $('#whats-new-channel [data-channel=nightly]').text(label('withNightlies'));
    $('#whats-new-versions').attr('aria-label', label('versions'));
    $('#whats-new-after-update-label').text(label('afterUpdate'));
    $('#whats-new-changelog-label').text(label('fullChangelog'));
    $('#whats-new-channel button').each(function () {
      this.setAttribute('aria-pressed', String((this.dataset.channel === 'nightly') === Boolean(state.nightly)));
    });
    $('#whats-new-after-update').prop('checked', appConfig().general?.whatsNewAfterUpdate !== false);
  }

  async function load(force) {
    const locale = appConfig().achievement?.lang || 'english';
    const key = `${locale}|${state.nightly}`;
    if (!force && state.data && state.loadedFor === key) return render();
    const request = (state.loading = whatsNewIpc.invoke('whats-new:load', { locale, nightly: Boolean(state.nightly) }));
    if (!state.data || force) renderStatus('loading');
    let result = null;
    try {
      result = await request;
    } catch {
      result = null;
    }
    if (state.loading !== request) return undefined; // a newer request (language, channel) won
    state.loading = null;
    if (!result || result.failed) {
      state.data = null;
      state.loadedFor = '';
      return renderStatus('failed');
    }
    state.data = result;
    state.loadedFor = key;
    return render();
  }

  function show() {
    if (state.nightly === null) {
      state.nightly = whatsNewChannel.normalizeChannel(appConfig().general?.updateChannel, installedVersion()) === 'nightly';
    }
    paintStatic();
    load(false);
  }

  function saveAfterUpdate(enabled) {
    const config = appConfig();
    if (!config.general) return;
    config.general.whatsNewAfterUpdate = enabled;
    settings.save(config).catch((err) => debug.log(`[whats-new] setting not saved: ${err}`));
  }

  function bind() {
    $('#settingNav').on('click', `li[data-view='${VIEW}']`, show);
    $('#whats-new-versions').on('click', '.whats-new-pick', function () {
      state.selected = this.dataset.pick;
      state.query = '';
      $('#whats-new-search').val('');
      render();
    });
    $('#whats-new-search').on('input', function () {
      state.query = String(this.value || '').trim();
      render();
    });
    $('#whats-new-channel').on('click', 'button', function () {
      state.nightly = this.dataset.channel === 'nightly';
      paintStatic();
      load(false);
    });
    $('#whats-new-after-update').on('change', function () {
      saveAfterUpdate(this.checked);
    });
    document.addEventListener('locale-labels-changed', () => {
      if ($(`#settingNav li[data-view='${VIEW}']`).hasClass('active')) show();
      else state.loadedFor = ''; // reloaded in the new language on the next visit
    });
  }

  /*
    Called once the configuration is loaded. Records the installed stable version and, after an
    update to a newer one, opens the page on the versions the user has not seen yet.
  */
  function afterStart(app) {
    const general = (app && app.config && app.config.general) || null;
    if (!general) return;
    const decision = whatsNewModel.afterStart({
      current: installedVersion(),
      seen: general.whatsNewSeen,
      enabled: general.whatsNewAfterUpdate !== false,
      onboarded: general.onboardingCompleted === true,
    });
    state.since = general.whatsNewSeen || '';
    if (decision.seen !== general.whatsNewSeen) {
      general.whatsNewSeen = decision.seen;
      settings.save(app.config).catch((err) => debug.log(`[whats-new] version not recorded: ${err}`));
    }
    if (!decision.open) return;
    state.selected = state.since ? CATCH_UP : installedVersion();
    $('title-bar').trigger('open-settings');
    // The nav's click handler brings the entry into view, so the reader sees where the page lives.
    $(`#settingNav li[data-view='${VIEW}']`).trigger('click');
  }

  $(bind);
  window.AchievementWhatsNew = { afterStart, show };
})(jQuery, window, document);
