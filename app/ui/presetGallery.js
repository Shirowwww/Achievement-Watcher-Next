'use strict';

/*
  The preset gallery: every preset as a picture of its card, to choose one by its look rather than
  by its name in a menu. The pictures are the offscreen snapshots the main process already renders
  for the designer, a few at a time and only for the tiles in view. The main process keeps them on
  disk per preset version, and Settings draws the missing ones ahead (warm), so the gallery opens
  with its pictures; forget() drops a stale one from this session. Every card can be shown in one
  of the designer's states (a plain unlock, a rare one, 100%, progress), and filtered by name, by
  section (a tab each) or to the presets starred as favorites.
*/

const SNAPSHOTS_AT_ONCE = 3;
// Tiles this far below the fold are asked for before they scroll in.
const AHEAD_PX = 240;
const DEFAULT_STATE = 'normal';
// Favorites are names, kept in the window's storage: every menu of the main window and Settings reads the same list.
const FAVORITES_KEY = 'aw.presetFavorites';
const MAX_FAVORITES = 500;

function storedFavorites() {
  return {
    read() {
      try {
        const list = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
        return Array.isArray(list) ? list.filter((name) => typeof name === 'string' && name).slice(0, MAX_FAVORITES) : [];
      } catch {
        return [];
      }
    },
    write(list) {
      try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify(list.slice(0, MAX_FAVORITES)));
      } catch {
        /* the star still holds for this session */
      }
    },
  };
}

const { el } = require('./domEl.js');

function icon(name) {
  const node = el('i', `fas ${name}`);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

// Case and accents do not matter when looking a preset up by name.
const folded = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

/**
 * @param {object} options
 * @param {(key: string) => string} options.label  a word of the gallery's, by its key
 * @param {(name: string, state: string) => Promise<{image: string}|null>} options.snapshot  a picture of that preset
 * @param {() => Array<{key: string, label: string}>} [options.states]  the states a card can be shown in
 * @param {{read: () => string[], write: (names: string[]) => void}} [options.favorites]  where the stars are kept
 * @param {() => void} [options.openOnline]  opens the community gallery; adds its button beside Close
 */
function createPresetGallery({ label, snapshot, states = () => [], favorites = storedFavorites(), openOnline = null }) {
  const pictures = new Map();
  // The pictures already arrived, drawn straight away rather than queued behind the others.
  const ready = new Map();
  let open = null;
  // The state and the tab chosen last, kept for the next opening.
  let shownState = DEFAULT_STATE;
  let shownTab = 'all';
  let starred = new Set(favorites.read());
  const keyOf = (name, state) => `${state}\n${name}`;

  /*
    A failed picture or a shipped stand-in is not kept: the next ask gets the real one rather than a
    gap or a stand-in for good. A tile in view asks again for a picture only warm() asked for, so
    the main process moves it up its queue.
  */
  function picture(name, state = DEFAULT_STATE, { ahead = false, standIn = true } = {}) {
    const key = keyOf(name, state);
    const known = pictures.get(key);
    if (known && !(known.ahead && !ahead)) return known.pending;
    const entry = { ahead };
    entry.pending = Promise.resolve()
      .then(() => snapshot(name, state, { ahead, standIn }))
      .catch(() => null)
      .then((shot) => {
        if (pictures.get(key) !== entry) return shot;
        if (!shot || !shot.image || shot.standIn) pictures.delete(key);
        else ready.set(key, shot);
        return shot;
      });
    pictures.set(key, entry);
    return entry.pending;
  }

  // A stand-in is shown at once, then replaced by the user's own picture once drawn.
  function showWithStandIn(tile, state, shot, current) {
    showPicture(tile, shot);
    if (!shot || !shot.standIn) return;
    picture(tile.dataset.name, state, { ahead: true, standIn: false }).then((own) => {
      if (current() && own && own.image && !own.standIn) showPicture(tile, own);
    });
  }

  function showPicture(tile, shot) {
    const frame = tile.querySelector('.pg-picture');
    frame.classList.remove('is-loading');
    if (!shot || !shot.image) {
      frame.classList.add('is-missing');
      frame.replaceChildren(icon('fa-image'));
      return;
    }
    frame.classList.remove('is-missing');
    const img = el('img');
    img.alt = '';
    img.src = shot.image;
    frame.replaceChildren(img);
  }

  // A few at a time, the tiles in view first, as they scroll in; a closed gallery or another state stops asking.
  function fill(tiles, session) {
    if (session.watcher) session.watcher.disconnect();
    const state = session.state;
    const current = () => open === session && session.state === state;
    const queue = [];
    let running = 0;
    const pump = () => {
      while (running < SNAPSHOTS_AT_ONCE && queue.length && current()) {
        const tile = queue.shift();
        running += 1;
        picture(tile.dataset.name, state)
          .then((shot) => current() && showWithStandIn(tile, state, shot, current))
          .finally(() => {
            running -= 1;
            pump();
          });
      }
    };
    session.watcher = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          session.watcher.unobserve(entry.target);
          queue.push(entry.target);
        }
        pump();
      },
      { root: session.body, rootMargin: `${AHEAD_PX}px 0px` }
    );
    for (const tile of tiles) {
      const kept = ready.get(keyOf(tile.dataset.name, state));
      if (kept) {
        showPicture(tile, kept);
        continue;
      }
      const frame = tile.querySelector('.pg-picture');
      frame.classList.remove('is-missing');
      frame.classList.add('is-loading');
      frame.replaceChildren();
      session.watcher.observe(tile);
    }
  }

  function setStar(star, on) {
    star.classList.toggle('is-on', on);
    star.setAttribute('aria-pressed', String(on));
    const glyph = el('i', on ? 'fas fa-star' : 'far fa-star');
    glyph.setAttribute('aria-hidden', 'true');
    star.replaceChildren(glyph);
  }

  // Puts the card in a cell with a star over its picture: a button beside the card's, never inside it.
  function cellFor(tile, session) {
    const cell = el('div', 'pg-cell');
    tile.replaceWith(cell);
    cell.append(tile);
    if (tile.disabled) return cell;
    const name = tile.dataset.name;
    const star = el('button', 'pg-fav');
    star.type = 'button';
    star.dataset.name = name;
    star.title = label('favorite');
    star.setAttribute('aria-label', `${label('favorite')}: ${name}`);
    setStar(star, starred.has(name));
    star.addEventListener('click', () => {
      starred = new Set(favorites.read());
      if (starred.has(name)) starred.delete(name);
      else starred.add(name);
      favorites.write([...starred]);
      setStar(star, starred.has(name));
      if (session.tab === 'fav') applyFilter(session, session.query);
      paintTabs(session);
    });
    cell.append(star);
    return cell;
  }

  function tileFor(name, current, pick, disabled) {
    const tile = el('button', name === current ? 'pg-tile is-on' : 'pg-tile');
    tile.type = 'button';
    tile.dataset.name = name;
    tile.disabled = Boolean(disabled);
    if (name === current) tile.setAttribute('aria-current', 'true');
    const frame = el('span', 'pg-picture is-loading');
    const caption = el('span', 'pg-name');
    caption.append(el('span', '', name));
    if (name === current) caption.append(icon('fa-check'));
    tile.append(frame, caption);
    if (!disabled) tile.addEventListener('click', () => pick(name));
    return tile;
  }

  function close() {
    if (!open) return;
    const { backdrop, opener, watcher } = open;
    open = null;
    if (watcher) watcher.disconnect();
    backdrop.remove();
    document.removeEventListener('keydown', onKey, true);
    if (opener && opener.isConnected) opener.focus();
  }

  // Escape closes it; Tab stays inside it, as the Settings window behind cannot be used meanwhile.
  function onKey(event) {
    if (!open) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key !== 'Tab') return;
    const stops = [...open.backdrop.querySelectorAll('button:not(:disabled), input')].filter((node) => node.offsetParent !== null && !node.closest('[hidden]'));
    const at = stops.indexOf(document.activeElement);
    const next = event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length;
    event.preventDefault();
    stops[next].focus();
  }

  // Hides the cards outside the tab or whose name does not match, then any section left empty.
  function applyFilter(session, query = '') {
    session.query = query;
    const wanted = folded(query).trim();
    const tab = session.tab;
    let shown = 0;
    for (const tile of session.tiles) {
      const inTab = tab === 'all' || (tab === 'fav' ? !tile.disabled && starred.has(tile.dataset.name) : tile.dataset.group === tab);
      const match = inTab && (!wanted || folded(tile.dataset.name).includes(wanted));
      tile.hidden = !match;
      tile.parentElement.hidden = !match;
      if (match) shown += 1;
    }
    for (const section of session.body.querySelectorAll('.pg-group')) {
      const visible = [...section.querySelectorAll('.pg-tile')].filter((tile) => !tile.hidden).length;
      section.hidden = visible === 0;
      const count = section.querySelector('.pg-group-title > .pg-group-count');
      if (count) count.textContent = String(visible);
    }
    const choices = session.body.querySelector('.pg-choices');
    if (choices) choices.hidden = tab !== 'all';
    session.noFavorites.hidden = tab !== 'fav' || shown > 0 || !!wanted;
    session.noMatch.hidden = shown > 0 || !wanted;
  }

  // All, one tab per section that has cards, then Favorites with its count.
  function tabBar(session, groups) {
    const bar = el('div', 'pg-tabs');
    bar.setAttribute('role', 'tablist');
    const tabs = [{ key: 'all', title: label('all') }];
    groups.forEach((group, index) => {
      if (group.names.length && group.title) tabs.push({ key: String(index), title: group.title });
    });
    tabs.push({ key: 'fav', title: label('favorites'), icon: 'fa-star' });
    for (const tab of tabs) {
      const button = el('button', 'pg-tab');
      button.type = 'button';
      button.dataset.tab = tab.key;
      button.setAttribute('role', 'tab');
      if (tab.icon) button.append(icon(tab.icon));
      button.append(el('span', '', tab.title));
      if (tab.key === 'fav') button.append(el('span', 'pg-group-count pg-fav-count', ''));
      button.addEventListener('click', () => {
        session.tab = tab.key;
        shownTab = tab.key;
        paintTabs(session);
        applyFilter(session, session.query);
        session.body.scrollTop = 0;
      });
      bar.append(button);
    }
    return bar;
  }

  function paintTabs(session) {
    for (const button of session.tabs.querySelectorAll('.pg-tab')) {
      const on = button.dataset.tab === session.tab;
      button.classList.toggle('is-on', on);
      button.setAttribute('aria-selected', String(on));
    }
    const count = session.tiles.filter((tile) => !tile.disabled && starred.has(tile.dataset.name)).length;
    session.tabs.querySelector('.pg-fav-count').textContent = String(count);
  }

  // The bar above the cards: the title, the search, the state the cards are shown in, and Close.
  function heading(session, shut) {
    const head = el('div', 'pg-head');
    head.append(el('b', 'pg-title', label('title')));
    const search = el('label', 'pg-search');
    search.append(icon('fa-search'));
    const input = el('input');
    input.type = 'search';
    input.placeholder = label('search');
    input.setAttribute('aria-label', label('search'));
    input.spellcheck = false;
    input.addEventListener('input', () => applyFilter(session, input.value));
    search.append(input);
    head.append(search);
    const choices = states();
    if (choices.length > 1) {
      const seg = el('div', 'pg-states');
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-label', label('states'));
      for (const choice of choices) {
        const button = el('button', choice.key === session.state ? 'is-on' : '', choice.label);
        button.type = 'button';
        button.setAttribute('aria-pressed', String(choice.key === session.state));
        button.addEventListener('click', () => {
          if (session.state === choice.key) return;
          session.state = choice.key;
          shownState = choice.key;
          for (const other of seg.children) {
            const on = other === button;
            other.classList.toggle('is-on', on);
            other.setAttribute('aria-pressed', String(on));
          }
          fill(session.tiles, session);
        });
        seg.append(button);
      }
      head.append(seg);
    }
    if (typeof openOnline === 'function') {
      const online = el('button', 'pg-close pg-online');
      online.type = 'button';
      online.setAttribute('aria-label', label('online'));
      online.title = label('online');
      online.append(icon('fa-external-link-alt'));
      online.addEventListener('click', () => openOnline());
      head.append(online);
    }
    head.append(shut);
    return head;
  }

  /**
   * @param {object} request
   * @param {Array<{title: string, names: string[], note?: string, disabled?: boolean}>} request.groups  sections, in
   *   order; empty ones are skipped. A disabled one is shown, its note saying why, but cannot be picked.
   * @param {Array<{name: string, label: string}>} [request.choices]  plain choices without a picture, above them
   * @param {string} request.current  the preset in use, marked and focused
   * @param {(name: string) => void} request.onPick
   * @param {HTMLElement} [request.opener]  gets the focus back on close
   */
  function show({ groups, choices = [], current, onPick, opener }) {
    close();
    const backdrop = el('div', 'pg-backdrop');
    const dialog = el('div', 'pg-dialog');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', label('title'));
    const shut = el('button', 'pg-close');
    shut.type = 'button';
    shut.setAttribute('aria-label', label('close'));
    shut.title = label('close');
    shut.append(icon('fa-times'));
    shut.addEventListener('click', close);
    const body = el('div', 'pg-body');
    const pick = (name) => {
      close();
      onPick(name);
    };
    const tiles = [];
    starred = new Set(favorites.read());
    if (choices.length) {
      const row = el('div', 'pg-choices');
      for (const choice of choices) {
        const button = el('button', choice.name === current ? 'pg-choice is-on' : 'pg-choice', choice.label);
        button.type = 'button';
        button.dataset.name = choice.name;
        button.addEventListener('click', () => pick(choice.name));
        row.append(button);
      }
      body.append(row);
    }
    for (const group of groups) {
      if (!group.names.length) continue;
      const section = el('section', group.disabled ? 'pg-group is-disabled' : 'pg-group');
      if (group.title) {
        const title = el('h3', 'pg-group-title', group.title);
        title.append(el('span', 'pg-group-count', String(group.names.length)));
        section.append(title);
      }
      if (group.note) section.append(el('p', 'pg-note', group.note));
      const grid = el('div', 'pg-grid');
      for (const name of group.names) {
        const tile = tileFor(name, current, pick, group.disabled);
        tile.dataset.group = String(groups.indexOf(group));
        tile.style.setProperty('--i', String(tiles.length));
        tiles.push(tile);
        grid.append(tile);
      }
      section.append(grid);
      body.append(section);
    }
    if (!tiles.some((tile) => !tile.disabled) && !choices.length) body.prepend(el('p', 'pg-empty', label('empty')));
    const noMatch = el('p', 'pg-empty', label('noMatch'));
    noMatch.hidden = true;
    const noFavorites = el('p', 'pg-empty', label('noFavorites'));
    noFavorites.hidden = true;
    body.append(noMatch, noFavorites);
    const known = states().some((choice) => choice.key === shownState);
    const session = { backdrop, opener, body, tiles, noMatch, noFavorites, watcher: null, state: known ? shownState : DEFAULT_STATE, tab: 'all', query: '' };
    session.tabs = tabBar(session, groups);
    // The last tab, unless it no longer exists here or the preset in use is outside it.
    const lastTab = session.tabs.querySelector(`[data-tab="${shownTab}"]`) ? shownTab : 'all';
    const currentTile = tiles.find((tile) => tile.dataset.name === current);
    session.tab = lastTab === 'all' || !currentTile || (lastTab === 'fav' ? starred.has(current) : currentTile.dataset.group === lastTab) ? lastTab : 'all';
    for (const tile of tiles) cellFor(tile, session);
    dialog.append(heading(session, shut), session.tabs, body);
    paintTabs(session);
    applyFilter(session, '');
    backdrop.append(dialog);
    backdrop.addEventListener('mousedown', (event) => {
      if (event.target === backdrop) close();
    });
    document.body.append(backdrop);
    document.addEventListener('keydown', onKey, true);
    open = session;
    const pickable = [...body.querySelectorAll('.pg-choice'), ...tiles.filter((tile) => !tile.disabled)].filter((node) => !node.closest('[hidden]'));
    const focused = pickable.find((tile) => tile.dataset.name === current) || pickable[0] || shut;
    focused.focus();
    focused.scrollIntoView({ block: 'nearest' });
    fill(tiles, session);
  }

  /*
    Turns a preset <select> into the gallery's opener: it still shows the chosen name and keeps its
    value, change event and saving, but a click or the keys that would drop its list open the
    gallery instead. Its options are read when it opens, so a list refilled later needs nothing.
    groups(names) sorts the preset names into sections; an option with an empty value ("Same as
    main", "None") becomes a plain choice above the pictures. showOwn(select) replaces the whole
    opening, for a menu whose gallery shows more than its own options.
  */
  function attach(select, { groups = (names) => [{ title: '', names }], showOwn = null } = {}) {
    if (!select || select.dataset.gallery) return;
    select.dataset.gallery = '1';
    select.classList.add('pg-opener');
    // Tells ui/selectMenu.js to leave it alone: its themed list would open first.
    select.setAttribute('data-native-select', '');
    const openFor = () => {
      if (select.disabled) return;
      if (showOwn) {
        showOwn(select);
        return;
      }
      const options = [...select.options];
      show({
        groups: groups(options.filter((option) => option.value).map((option) => option.value)),
        choices: options.filter((option) => !option.value).map((option) => ({ name: '', label: option.textContent })),
        current: select.value,
        onPick: (name) => {
          if (name === select.value) return;
          select.value = name;
          select.dispatchEvent(new Event('change', { bubbles: true }));
        },
        opener: select,
      });
    };
    select.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      select.focus();
      openFor();
    });
    select.addEventListener('keydown', (event) => {
      if (!['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(event.key)) return;
      event.preventDefault();
      openFor();
    });
  }

  // Asks for the pictures of `names` ahead of time, all at once: the main process draws a few at a
  // time, behind any asked by an open gallery. A picture kept on disk comes back at once.
  let warming = null;
  function warm(names) {
    if (warming) return warming;
    const missing = names.filter((name) => !ready.has(keyOf(name, DEFAULT_STATE)));
    warming = Promise.all(missing.map((name) => picture(name, DEFAULT_STATE, { ahead: true })))
      .then(() => undefined)
      .finally(() => {
        warming = null;
      });
    return warming;
  }

  return {
    show,
    attach,
    close,
    warm,
    favorites: () => [...new Set(favorites.read())],
    // A preset saved again is drawn again, in every state.
    forget: (name) => {
      // Deleting the entry being visited is safe in a Map's own iteration.
      for (const key of pictures.keys()) if (key.endsWith(`\n${name}`)) pictures.delete(key);
      for (const key of ready.keys()) if (key.endsWith(`\n${name}`)) ready.delete(key);
    },
    isOpen: () => Boolean(open),
  };
}

module.exports = { createPresetGallery, FAVORITES_KEY };
