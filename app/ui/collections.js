'use strict';

// User collections in the library: a toolbar filter button, the editor dialog and the "Collections"
// entry of the game context menu. Data rules live in util/collections.js, files in
// util/collectionStore.js and the tile filtering in util/collectionFilter.js.
(function ($, window, document) {
  const { ipcRenderer } = require('electron');
  const { pathToFileURL } = require('url');
  const { t } = require('../locale/t.js');
  const collections = require('../util/collections.js');
  const { createCollectionStore } = require('../util/collectionStore.js');
  const collectionFilter = require('../util/collectionFilter.js');

  const libraryFilter = require('../util/libraryFilter.js');
  const interfaceMode = require('../util/interfaceMode.js');

  const FILTER_KEY = 'collectionFilter';
  const PROGRESS_KEY = 'libraryProgressFilter';
  const PLATFORM_KEY = 'libraryPlatformFilter';
  const REPAIR_HINT_KEY = 'attentionRepairHintHidden';
  const DEFAULT_BUTTON_ICON = 'layer-group';
  let store = null;
  let state = collections.emptyState();

  function userDataPath() {
    const found = process.argv.find((argument) => argument.startsWith('--userDataPath='));
    return found ? found.slice('--userDataPath='.length) : ipcRenderer.sendSync('get-user-data-path-sync');
  }

  function reload() {
    try {
      if (!store) store = createCollectionStore(userDataPath());
      state = store.read();
    } catch {
      state = collections.emptyState();
    }
    return state;
  }

  /*
    The views derived from the games: a health dot orange or red, notifications off. Both verdicts are
    app.js's, read when called: this file loads first. Rebuilt with the whole filter, kept up to date
    one game at a time as tiles stream in and marks change, so a big library is never walked per tile.
  */
  const DERIVED_VIEWS = {
    [collections.ATTENTION_ID]: (game) => typeof gameNeedsAttention === 'function' && gameNeedsAttention(game),
    [collections.MUTED_ID]: (game) => typeof gameIsMuted === 'function' && gameIsMuted(game),
  };
  const isDerived = (id) => Object.hasOwn(DERIVED_VIEWS, id);
  let derived = null;
  let settled = false;

  function derivedKeys() {
    if (!derived) {
      const keysOf = (holds) => new Set(gameList.filter((game) => game && holds(game)).map((game) => String(game.appid)));
      derived = Object.fromEntries(Object.entries(DERIVED_VIEWS).map(([id, holds]) => [id, keysOf(holds)]));
    }
    return derived;
  }

  // The views this game just joined or left.
  function noteGame(game) {
    if (!derived || !game) return [];
    const key = String(game.appid);
    return Object.entries(DERIVED_VIEWS)
      .filter(([id, holds]) => {
        const belongs = !!holds(game);
        if (belongs === derived[id].has(key)) return false;
        if (belongs) derived[id].add(key);
        else derived[id].delete(key);
        return true;
      })
      .map(([id]) => id);
  }

  // The stored state plus the members of the derived views, for the util/collections.js rules.
  function viewState() {
    return { ...state, ...derivedKeys() };
  }

  function storedId() {
    try {
      return localStorage.getItem(FILTER_KEY) || '';
    } catch {
      return '';
    }
  }

  function activeId() {
    const id = storedId();
    if (id === collections.HIDDEN_ID) return state.hidden.length ? id : '';
    // Until the first scan settles the view stays on, so a remembered choice never flashes the whole
    // library; then, like Hidden, it lasts while it has a game.
    if (isDerived(id)) return !settled || collections.hasDerivedGames(viewState(), id) ? id : '';
    return collections.collectionById(state, id) ? id : '';
  }

  // The Hidden view dressed as a collection, for the toolbar button and the menu row.
  function hiddenView() {
    return { id: collections.HIDDEN_ID, name: t('collection-hidden', 'Hidden', 'Masqués'), color: '#a4b0be', icon: 'eye-slash', image: '' };
  }

  // The Needs attention view, in the colour of the dot it gathers.
  function attentionView() {
    return { id: collections.ATTENTION_ID, name: t('collection-attention', 'Needs attention', 'À vérifier'), color: 'var(--warning)', icon: 'tools', image: '' };
  }

  // The games whose own notifications are off, under the same bell as their tile.
  function mutedView() {
    return { id: collections.MUTED_ID, name: t('collection-muted', 'Notifications off', 'Notifications coupées'), color: '#a4b0be', icon: 'bell-slash', image: '' };
  }

  function activeView() {
    const id = activeId();
    if (id === collections.HIDDEN_ID) return hiddenView();
    if (id === collections.ATTENTION_ID) return attentionView();
    if (id === collections.MUTED_ID) return mutedView();
    return collections.collectionById(state, id);
  }

  function setActive(id) {
    try {
      if (id) localStorage.setItem(FILTER_KEY, id);
      else localStorage.removeItem(FILTER_KEY);
    } catch {
      /* the filter still applies for this session */
    }
    applyFilter();
  }

  function activeMembers() {
    return collections.memberKeys(viewState(), activeId());
  }

  // The progress and platform filters, remembered like the collection: { progress, platform }.
  function activeFilters() {
    let progress = '';
    let platform = '';
    try {
      progress = localStorage.getItem(PROGRESS_KEY) || '';
      platform = localStorage.getItem(PLATFORM_KEY) || '';
    } catch {
      /* no storage: no remembered filter */
    }
    return { progress: libraryFilter.normalizeProgressFilter(progress), platform: libraryFilter.normalizePlatformFilter(platform) };
  }

  function setFilter(key, value) {
    try {
      if (value && value !== 'all') localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch {
      /* the filter still applies for this session */
    }
    applyFilter();
  }

  const platformOf = (game) => (typeof profileStatsGroupOf === 'function' ? profileStatsGroupOf(game).key : '');
  const filtering = (filters) => filters.progress !== 'all' || !!filters.platform;
  // app.js's achievementCategoryOf, read when called: this file loads before app.js.
  const categoryOf = (game, achievement) => (typeof achievementCategoryOf === 'function' ? achievementCategoryOf(game, achievement) : achievement.category);
  // As the tile counts it: a solo platinum leaves its online achievements out of the filters too.
  const counted = (game) => (typeof countedGame === 'function' ? countedGame(game) : game);
  const keptByFilters = (game, filters) => libraryFilter.matchesFilters(counted(game), { ...filters, platformOf, categoryOf });

  // The hidden games, plus every game the progress or platform filter leaves out.
  function activeExcluded() {
    const hidden = collections.excludedKeys(state, activeId());
    const filters = activeFilters();
    if (!filtering(filters)) return hidden;
    const excluded = new Set(hidden || []);
    for (const game of gameList) if (game && !keptByFilters(game, filters)) excluded.add(String(game.appid));
    return excluded;
  }

  function imageUrl(collection) {
    const file = collection && collection.image && store ? store.imagePath(collection.image) : '';
    return file ? pathToFileURL(file).href : '';
  }

  const progressLabels = () => ({
    all: t('library-filter-any', 'Any progress', 'Toute progression'),
    'not-started': t('library-filter-not-started', 'Not started', 'Pas commencés'),
    'in-progress': t('library-filter-in-progress', 'In progress', 'En cours'),
    almost: t('library-filter-almost', 'Almost done (80%+)', 'Presque finis (80 % et plus)'),
    complete: t('library-filter-complete', '100%', '100 %'),
    'complete-base': t('library-filter-complete-base', '100% base game', '100 % jeu de base'),
  });

  // The platforms of the games this view lists, as the stats panel names them: [{ key, label }].
  function libraryPlatforms(selected) {
    if (typeof profileStatsGroupOf !== 'function') return [];
    const listed = new Set(collections.filterGames(gameList, viewState(), activeId()));
    const installedOnly = installedOnlyEnabled();
    const isListed = (game) => listed.has(game) && (!installedOnly || !!game.installed);
    return libraryFilter.platformsOf(gameList, { groupOf: profileStatsGroupOf, isListed, selected });
  }

  function filterNames(filters) {
    const names = [];
    if (filters.progress !== 'all') names.push(progressLabels()[filters.progress]);
    // A remembered platform no game has any more still filters, so the button still says so.
    const platform = filters.platform && (libraryPlatforms(filters.platform).find((entry) => entry.key === filters.platform) || { label: filters.platform });
    if (platform) names.push(platform.label);
    return names;
  }

  function paintButton() {
    const button = $('#sort-box .collection-filter');
    if (!button.length) return;
    const active = activeView();
    const title = t('collections', 'Collections', 'Collections');
    const named = [active && active.name, ...filterNames(activeFilters())].filter(Boolean).join(', ');
    button.toggleClass('active', !!named);
    button.attr('title', named ? `${title}: ${named}` : title).attr('aria-label', named ? `${title}: ${named}` : title);
    button[0].style.setProperty('--collection-color', active ? active.color : '');
    const url = imageUrl(active);
    const glyph = $('<i class="fas" aria-hidden="true"></i>').addClass('fa-' + (active ? active.icon : DEFAULT_BUTTON_ICON));
    button.empty().append(url ? $('<img class="collection-image" alt="">').attr('src', url) : glyph);
  }

  function repairHintHidden() {
    try {
      return localStorage.getItem(REPAIR_HINT_KEY) === '1';
    } catch {
      return false;
    }
  }

  // For good: Repair game data stays in Settings for whoever wants it.
  function hideRepairHint() {
    document.getElementById('attention-repair').hidden = true;
    try {
      localStorage.setItem(REPAIR_HINT_KEY, '1');
    } catch {
      /* hidden until the next repaint */
    }
  }

  // "All games > <collection>" over the grid while a collection filters it; the first part clears it.
  function paintCrumb() {
    const crumb = document.getElementById('collection-crumb');
    if (!crumb) return;
    const active = activeView();
    // Settings > Appearance can leave the path out; the toolbar button still names the collection.
    crumb.hidden = !active || window.app?.config?.achievement?.showCollectionPath === false;
    if (crumb.hidden) return;
    crumb.setAttribute('aria-label', t('collections', 'Collections', 'Collections'));
    crumb.style.setProperty('--collection-color', active.color || '');
    crumb.querySelector('#collection-crumb-all span').textContent = t('collection-all', 'All games', 'Tous les jeux');
    const name = crumb.querySelector('#collection-crumb-name');
    name.textContent = active.name;
    name.title = active.name;
    // Leads to Repair game data (app.js), in a tab Simple mode does not show.
    const allowed = active.id === collections.ATTENTION_ID && interfaceMode.isViewVisible('advanced', interfaceMode.resolve(window.app?.config));
    crumb.querySelector('#attention-repair').hidden = !allowed || repairHintHidden();
    const hint = crumb.querySelector('#attention-repair-hint');
    hint.textContent = t('attention-repair-hint', 'You can repair these games in one go in Settings', 'Tu peux réparer ces jeux d’un coup dans les Paramètres');
    hint.title = hint.textContent;
    const hide = crumb.querySelector('#attention-repair-hide');
    hide.title = t('selection-hide', 'Hide', 'Masquer');
    hide.setAttribute('aria-label', hide.title);
  }

  /*
    Settings > Advanced > Repair game data: every game Needs attention lists, whatever the library view
    and its filters show. Games whose health report is still missing are checked first: the view only
    lists them once their report finds a problem.
  */
  async function repairAttentionGames() {
    const buttons = $('#repair-data, #fix-all-games');
    const result = $('#repair-data-result');
    const say = (text) => result.text(text).attr('aria-hidden', String(!text));
    buttons.prop('disabled', true);
    try {
      // A scan still running has listed part of the library, or nothing yet.
      say(t('gh-loading', 'Checking…', 'Vérification…'));
      await window.app?.listLoadPromise;
      const listed = (id) => collections.filterGames(gameList, viewState(), id);
      await settleHealthReports(listed('').filter(healthReportPending), ({ done, total }) => say(`${t('gh-loading', 'Checking…', 'Vérification…')} ${done} / ${total}`));
      const games = listed(collections.ATTENTION_ID);
      if (games.length === 0) {
        say(t('repair-all-none', 'No game needs a repair.', 'Aucun jeu à réparer.'));
        return;
      }
      say('');
      const summary = await repairAllSafely(games, ({ done, total }) => say(`${t('fixing', 'Fixing', 'Réparation')} ${done} / ${total}`));
      say(summary);
    } catch (err) {
      say('');
      report(err);
    } finally {
      buttons.prop('disabled', false);
    }
  }

  // Stats and the empty state follow the visible tiles, as they do for the installed-only filter.
  function applyFilter({ animateStats = false } = {}) {
    derived = null;
    const list = document.querySelector('#game-list ul');
    if (list) collectionFilter.applyToList(list, activeMembers(), activeExcluded());
    paintButton();
    paintCrumb();
    // app.js's selection bar counts the picked tiles still shown; read when called, as app.js loads later.
    if (typeof paintSelectionBar === 'function') paintSelectionBar();
    updateInstalledEmptyState();
    window.refreshProfileStats?.({ animate: animateStats });
    window.refreshProfileStatsPanel?.();
  }

  // Called for each tile as it is built, since tiles stream in after the filter was applied.
  // Only this tile's game is tested: a scan streams hundreds of tiles in a row.
  function applyToTile(li, tileGame = null) {
    if (!li) return;
    const key = collectionFilter.tileKey(li);
    const filters = activeFilters();
    const game = tileGame || (filtering(filters) ? gameList.find((entry) => entry && String(entry.appid) === key) : null);
    noteGame(game);
    const hidden = collections.excludedKeys(state, activeId());
    const excluded = game && filtering(filters) && !keptByFilters(game, filters) ? new Set([...(hidden || []), key]) : hidden;
    collectionFilter.applyToTile(li, activeMembers(), excluded);
  }

  /*
    A game's dot or its notifications changed. Only a change of membership costs anything, and only
    the open view it belongs to repaints, once for a burst of reports. The menu counts on opening.
  */
  const VIEW_REPAINT_MS = 250;
  let viewRepaint = null;
  function marksChanged(game) {
    if (!noteGame(game).includes(storedId()) || viewRepaint) return;
    viewRepaint = setTimeout(() => {
      viewRepaint = null;
      repaintDerivedView();
    }, VIEW_REPAINT_MS);
  }

  // Once its last game has left, the view is forgotten, so a later one never opens the library
  // filtered by surprise.
  function repaintDerivedView() {
    const id = storedId();
    if (!isDerived(id)) return;
    derived = null;
    if (collections.hasDerivedGames(viewState(), id)) applyFilter();
    else setActive('');
  }

  // A finished scan lays the view out again from the whole library. The choice is kept even when the
  // scan finds nothing yet: the background health reports may still find a game, and reopen it.
  function settle() {
    settled = true;
    derived = null;
    if (isDerived(storedId())) applyFilter();
  }

  // All games too: the hidden games stay out of its stats.
  function scopeGames(games) {
    const scoped = collections.filterGames(games, viewState(), activeId());
    const filters = activeFilters();
    return filtering(filters) ? scoped.filter((game) => game && keptByFilters(game, filters)) : scoped;
  }

  function refresh() {
    reload();
    applyFilter();
  }

  function report(err) {
    try {
      window.debug?.log?.(`[collections] ${err && err.message ? err.message : err}`);
    } catch {
      /* logging is best effort */
    }
  }

  function remote() {
    return require('@electron/remote');
  }

  // The collection form in create mode: resolves with the new collection, or null when cancelled.
  function createFromPrompt() {
    reload();
    if (state.collections.length >= collections.MAX_COLLECTIONS) {
      remote().dialog.showMessageBoxSync({ type: 'info', message: t('collection-limit', 'You reached the limit of {count} collections.', 'Tu as atteint la limite de {count} collections.', { count: collections.MAX_COLLECTIONS }) });
      return Promise.resolve(null);
    }
    return new Promise((resolve) => openForm(null, resolve));
  }

  function saveNew(draft) {
    const result = store.create({ name: draft.name, color: draft.color, icon: draft.icon });
    state = result.state;
    if (!result.collection) return null;
    if (draft.imagePath) {
      try {
        state = store.setImage(result.collection.id, draft.imagePath);
      } catch (err) {
        // The form stays open for another picture: left behind, each try would add one more collection.
        state = store.remove(result.collection.id);
        throw err;
      }
    }
    return collections.collectionById(state, result.collection.id);
  }

  // 16x16 BGRA disc: a native menu item cannot draw a colour, only an image.
  function swatch(color) {
    const { nativeImage } = remote();
    const size = 16;
    const red = parseInt(color.slice(1, 3), 16);
    const green = parseInt(color.slice(3, 5), 16);
    const blue = parseInt(color.slice(5, 7), 16);
    const pixels = Buffer.alloc(size * size * 4);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if ((x - 7.5) ** 2 + (y - 7.5) ** 2 > 36) continue;
        pixels.set([blue, green, red, 255], (y * size + x) * 4);
      }
    }
    return nativeImage.createFromBitmap(pixels, { width: size, height: size });
  }

  function menuIcon(collection) {
    try {
      const file = collection.image && store ? store.imagePath(collection.image) : '';
      if (file) {
        const image = remote().nativeImage.createFromPath(file);
        if (!image.isEmpty()) return image.resize({ width: 16, height: 16, quality: 'best' });
      }
      return swatch(collection.color);
    } catch {
      return undefined;
    }
  }

  /*
    Drawn in the page like ui/selectMenu.js: a native menu cannot show a colour, a picture or an edit
    button per collection. A timer ends the closing animation: a hidden window fires no transitionend.
  */
  const MENU_CLOSE_MS = 110;
  let filterMenu = null;

  function closeFilterMenu({ focus = false } = {}) {
    if (!filterMenu) return;
    const { panel, button } = filterMenu;
    filterMenu = null;
    button.attr('aria-expanded', 'false');
    panel.removeClass('is-open').addClass('is-closing');
    setTimeout(() => panel.remove(), MENU_CLOSE_MS);
    $(document).off('.collectionMenu');
    $(window).off('.collectionMenu');
    if (focus) button.trigger('focus');
  }

  function menuMarker(collection) {
    const url = imageUrl(collection);
    if (url) return $('<img class="collection-menu-marker" alt="">').attr('src', url);
    const marker = $('<span class="collection-menu-marker" aria-hidden="true"></span>');
    marker[0].style.setProperty('--collection-color', collection.color);
    return marker.append($('<i class="fas"></i>').addClass('fa-' + (collection.icon || DEFAULT_BUTTON_ICON)));
  }

  function menuRow({ label, count, marker, selected, onPick, onEdit, reorderId }) {
    const row = $('<div class="select-menu-option collection-menu-row" role="menuitemradio" tabindex="-1"></div>')
      .attr('aria-checked', String(!!selected))
      .toggleClass('is-selected', !!selected);
    if (reorderId) {
      row.attr({ 'data-collection-id': reorderId, 'aria-keyshortcuts': 'Alt+ArrowUp Alt+ArrowDown' });
      // Pointer only: the keyboard moves a focused row with Alt and the arrows.
      const grip = $('<span class="collection-menu-grip" aria-hidden="true"><i class="fas fa-grip-vertical"></i></span>');
      grip.attr('title', t('collection-drag', 'Drag to reorder', 'Glisser pour réordonner'));
      grip.on('pointerdown', (event) => startRowDrag(event, row[0])).on('click', (event) => event.stopPropagation());
      row.append(grip);
    }
    row.append(marker, $('<span class="select-menu-label"></span>').text(label).attr('title', label));
    if (count != null) row.append($('<span class="collection-menu-count"></span>').text(count));
    if (onEdit) {
      const edit = $('<button type="button" class="collection-menu-edit" tabindex="-1"><i class="fas fa-pen" aria-hidden="true"></i></button>');
      edit.attr('title', t('collection-edit', 'Edit collection…', 'Modifier la collection…')).on('click', (event) => {
        event.stopPropagation();
        closeFilterMenu();
        onEdit();
      });
      row.append(edit);
    } else if (count != null) {
      // Keeps the count in the same column as the rows that have an edit button.
      row.append('<span class="collection-menu-edit is-spacer" aria-hidden="true"></span>');
    }
    row.append('<i class="fas fa-check select-menu-tick" aria-hidden="true"></i>');
    row.on('click', () => {
      closeFilterMenu({ focus: true });
      onPick();
    });
    return row;
  }

  function reorderRows() {
    return filterMenu ? filterMenu.panel.find('.collection-menu-row[data-collection-id]').toArray() : [];
  }

  // Saved first, then the row moves among its neighbours: the menu is not rebuilt under the pointer.
  function moveRow(row, toIndex) {
    const rows = reorderRows();
    if (toIndex < 0 || toIndex >= rows.length || rows.indexOf(row) === toIndex) return false;
    try {
      state = store.move(row.getAttribute('data-collection-id'), toIndex);
    } catch (err) {
      report(err);
      return false;
    }
    const others = rows.filter((other) => other !== row);
    if (toIndex >= others.length) others[others.length - 1].after(row);
    else others[toIndex].before(row);
    return true;
  }

  /*
    The grabbed row follows the pointer with no easing while the rows it passes slide one row over
    (150 ms in app.css), opening the place it lands in. Moves go by whole rows: they share a height.
  */
  function startRowDrag(event, row) {
    if (event.button !== 0 || !filterMenu) return;
    event.preventDefault();
    const grip = event.currentTarget;
    const rows = reorderRows();
    const from = rows.indexOf(row);
    const pitch = rows.length > 1 ? rows[1].offsetTop - rows[0].offsetTop : row.offsetHeight;
    const startY = event.clientY;
    const panel = filterMenu.panel.addClass('is-reordering');
    let target = from;
    grip.setPointerCapture(event.pointerId);
    row.classList.add('is-lifted');
    const onMove = (move) => {
      const offset = Math.max(-from * pitch, Math.min((rows.length - 1 - from) * pitch, move.clientY - startY));
      target = from + Math.round(offset / pitch);
      row.style.transform = `translate(4px, ${offset}px)`;
      rows.forEach((other, index) => {
        if (other === row) return;
        const shift = index > from && index <= target ? -pitch : index < from && index >= target ? pitch : 0;
        other.style.transform = shift ? `translateY(${shift}px)` : '';
      });
    };
    const onEnd = (end) => {
      grip.removeEventListener('pointermove', onMove);
      grip.removeEventListener('pointerup', onEnd);
      grip.removeEventListener('pointercancel', onEnd);
      rows.forEach((other) => (other.style.transform = ''));
      row.classList.remove('is-lifted');
      panel.removeClass('is-reordering');
      // A cancelled gesture puts the row back where it was.
      if (end.type === 'pointerup') moveRow(row, target);
    };
    grip.addEventListener('pointermove', onMove);
    grip.addEventListener('pointerup', onEnd);
    grip.addEventListener('pointercancel', onEnd);
  }

  function moveMenuFocus(step) {
    const rows = filterMenu.panel.find('.collection-menu-row').toArray();
    const at = rows.indexOf(document.activeElement);
    const next = at < 0 ? (step > 0 ? 0 : rows.length - 1) : (at + step + rows.length) % rows.length;
    rows.forEach((row, index) => row.classList.toggle('is-active', index === next));
    rows[next].focus();
  }

  // Progress, then platform when the library holds more than one: each a radio group of its own.
  function appendFilterRows(panel) {
    const filters = activeFilters();
    const heading = (text) => $('<div class="collection-menu-heading" role="presentation"></div>').text(text);
    const marker = (icon) => $('<span class="collection-menu-marker is-all" aria-hidden="true"></span>').append($('<i class="fas"></i>').addClass('fa-' + icon));
    panel.append('<div class="collection-menu-separator" role="separator"></div>', heading(t('library-filter-progress', 'Progress', 'Progression')));
    const labels = progressLabels();
    const icons = { all: 'filter', 'not-started': 'circle', 'in-progress': 'adjust', almost: 'hourglass-half', complete: 'check-circle', 'complete-base': 'flag-checkered' };
    for (const mode of libraryFilter.PROGRESS_FILTERS) {
      panel.append(menuRow({ label: labels[mode], marker: marker(icons[mode]), selected: filters.progress === mode, onPick: () => setFilter(PROGRESS_KEY, mode) }));
    }
    const platforms = libraryPlatforms(filters.platform);
    // A remembered platform stays clearable even once the library holds a single one.
    if (platforms.length < 2 && !filters.platform) return;
    panel.append('<div class="collection-menu-separator" role="separator"></div>', heading(t('library-filter-platform', 'Platform', 'Plateforme')));
    panel.append(menuRow({ label: t('library-filter-any-platform', 'All platforms', 'Toutes les plateformes'), marker: marker('gamepad'), selected: !filters.platform, onPick: () => setFilter(PLATFORM_KEY, '') }));
    for (const platform of platforms) {
      panel.append(menuRow({ label: platform.label, marker: marker('gamepad'), selected: filters.platform === platform.key, onPick: () => setFilter(PLATFORM_KEY, platform.key) }));
    }
  }

  function openFilterMenu(event) {
    if (filterMenu) return closeFilterMenu({ focus: true });
    reload();
    const current = activeId();
    const button = $('#sort-box .collection-filter').attr('aria-expanded', 'true');
    const panel = $('<div class="select-menu collection-menu" role="menu"></div>').addClass('toolbar-menu').attr('aria-label', t('collections', 'Collections', 'Collections'));
    const allMarker = $('<span class="collection-menu-marker is-all" aria-hidden="true"><i class="fas fa-layer-group"></i></span>');
    panel.append(menuRow({ label: t('collection-all', 'All games', 'Tous les jeux'), marker: allMarker, selected: !current, onPick: () => setActive('') }));
    const installedOnly = installedOnlyEnabled();
    for (const collection of state.collections) {
      panel.append(
        menuRow({
          label: collection.name,
          count: collections.countGames(gameList, state, collection.id, { installedOnly }),
          marker: menuMarker(collection),
          selected: collection.id === current,
          onPick: () => setActive(collection.id),
          onEdit: () => openEditor(collection.id),
          reorderId: collection.id,
        })
      );
    }
    // Each shown only while it has a game: an empty view would be a view of nothing.
    for (const view of [attentionView(), mutedView()]) {
      if (!collections.hasDerivedGames(viewState(), view.id)) continue;
      panel.append(
        menuRow({
          label: view.name,
          count: collections.countGames(gameList, viewState(), view.id, { installedOnly }),
          marker: menuMarker(view),
          selected: current === view.id,
          onPick: () => setActive(view.id),
        })
      );
    }
    // Shown only while it holds a game: an empty Hidden row would be a view of nothing.
    if (state.hidden.length) {
      const hidden = hiddenView();
      panel.append(
        menuRow({
          label: hidden.name,
          count: collections.countGames(gameList, state, hidden.id, { installedOnly }),
          marker: menuMarker(hidden),
          selected: current === hidden.id,
          onPick: () => setActive(hidden.id),
        })
      );
    }
    panel.append('<div class="collection-menu-separator" role="separator"></div>');
    const newMarker = $('<span class="collection-menu-marker is-new" aria-hidden="true"><i class="fas fa-plus"></i></span>');
    panel.append(
      menuRow({
        label: t('collection-new', 'New collection…', 'Nouvelle collection…'),
        marker: newMarker,
        // A new collection is empty, so the library goes back to every game rather than to an
        // empty filter; games are added from their right-click menu, as the form says.
        onPick: async () => {
          const made = await createFromPrompt();
          if (made) setActive('');
        },
      }).attr('role', 'menuitem').removeAttr('aria-checked')
    );
    appendFilterRows(panel);

    // Right-aligned under the button, since the button sits at the right end of the toolbar.
    $(document.body).append(panel);
    const rect = button[0].getBoundingClientRect();
    const width = panel.outerWidth();
    panel.css({ top: Math.round(rect.bottom + 6), left: Math.max(8, Math.round(rect.right - width)) });
    // A layout before is-open, so the opening transition starts from the closed state.
    void panel[0].offsetWidth;
    panel.addClass('is-open');
    filterMenu = { panel, button };
    if (event && event.type === 'keydown') moveMenuFocus(1);

    $(document).on('mousedown.collectionMenu', (e) => {
      if (!$(e.target).closest('.collection-menu, #sort-box .collection-filter').length) closeFilterMenu();
    });
    $(document).on('keydown.collectionMenu', (e) => {
      const focused = document.activeElement;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeFilterMenu({ focus: true });
      } else if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && focused && focused.hasAttribute('data-collection-id')) {
        e.preventDefault();
        if (moveRow(focused, reorderRows().indexOf(focused) + (e.key === 'ArrowDown' ? 1 : -1))) focused.focus();
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        moveMenuFocus(e.key === 'ArrowDown' ? 1 : -1);
      } else if ((e.key === 'Enter' || e.key === ' ') && $(document.activeElement).is('.collection-menu-row')) {
        e.preventDefault();
        $(document.activeElement).trigger('click');
      }
    });
    $(window).on('resize.collectionMenu', () => closeFilterMenu());
  }

  // The "Collections" submenu of a game's context menu, or of a selection: one checkbox per
  // collection, ticked when every game is in it.
  function gameMenuItem(appids) {
    const keys = (Array.isArray(appids) ? appids : [appids]).map(collections.normalizeGameKey).filter(Boolean);
    if (!keys.length) return null;
    reload();
    const { Menu, MenuItem } = remote();
    const submenu = new Menu();
    for (const collection of state.collections) {
      submenu.append(
        new MenuItem({
          type: 'checkbox',
          label: collection.name,
          icon: menuIcon(collection),
          checked: keys.every((k) => collection.games.includes(k)),
          click(item) {
            try {
              state = item.checked ? store.addGames(collection.id, keys) : store.removeGames(collection.id, keys);
              applyFilter();
            } catch (err) {
              report(err);
            }
          },
        })
      );
    }
    if (state.collections.length) submenu.append(new MenuItem({ type: 'separator' }));
    submenu.append(
      new MenuItem({
        label: t('collection-new', 'New collection…', 'Nouvelle collection…'),
        async click() {
          const made = await createFromPrompt();
          if (!made) return;
          try {
            state = store.addGames(made.id, keys);
            applyFilter();
          } catch (err) {
            report(err);
          }
        },
      })
    );
    return new MenuItem({ label: t('collections', 'Collections', 'Collections'), submenu });
  }

  // "Hide from view" in a game's context menu, or "Show again" once hidden.
  function hideMenuItem(appid) {
    const key = collections.normalizeGameKey(appid);
    if (!key) return null;
    reload();
    const hidden = collections.isHidden(state, key);
    return new (remote().MenuItem)({
      label: hidden ? t('game-unhide', 'Show again', 'Réafficher') : t('game-hide', 'Hide from view', 'Masquer de l’affichage'),
      click() {
        try {
          state = hidden ? store.unhideGames(key) : store.hideGames(key);
          applyFilter();
        } catch (err) {
          report(err);
        }
      },
    });
  }

  // The selection bar's "Hide": the games go to the Hidden view, where "Show again" brings them back.
  function hideMany(appids) {
    const keys = (Array.isArray(appids) ? appids : [appids]).map(collections.normalizeGameKey).filter(Boolean);
    if (!keys.length) return false;
    reload();
    try {
      state = store.hideGames(keys);
      applyFilter();
      return true;
    } catch (err) {
      report(err);
      return false;
    }
  }

  function field(labelText) {
    const row = document.createElement('div');
    row.className = 'aw-collection-field';
    const label = document.createElement('div');
    label.className = 'aw-collection-label';
    label.textContent = labelText;
    row.append(label);
    return row;
  }

  function choiceButtons(values, selected, build, onPick) {
    const row = document.createElement('div');
    row.className = 'aw-collection-choices';
    row.setAttribute('role', 'radiogroup');
    const buttons = values.map((value, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('role', 'radio');
      build(button, value, index);
      button.addEventListener('click', () => {
        onPick(value);
        buttons.forEach((other) => other.setAttribute('aria-checked', String(other === button)));
      });
      button.setAttribute('aria-checked', String(value === selected));
      return button;
    });
    row.append(...buttons);
    return { row, buttons };
  }

  const withoutEllipsis = (text) => String(text).replace(/\s*(?:…|\.\.\.)$/, '');
  const fileUrl = (file) => pathToFileURL(String(file)).href;
  const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp'];
  const draftPicture = (draft) => {
    if (draft.imagePath) return fileUrl(draft.imagePath);
    return draft.clearImage ? '' : draft.imageUrl;
  };
  const iconMarkup = (draft, picture) => (picture ? '' : `<i class="fas fa-${draft.icon || DEFAULT_BUTTON_ICON}" aria-hidden="true"></i>`);

  // The filter button as it will look, redrawn as the form changes.
  function previewChip(draft) {
    const chip = document.createElement('div');
    chip.className = 'aw-collection-preview';
    chip.setAttribute('aria-hidden', 'true');
    const marker = document.createElement('span');
    marker.className = 'collection-menu-marker';
    const label = document.createElement('span');
    label.className = 'aw-collection-preview-name';
    chip.append(marker, label);
    const paint = () => {
      const picture = draftPicture(draft);
      marker.innerHTML = iconMarkup(draft, picture);
      marker.style.backgroundImage = picture ? `url("${picture}")` : '';
      marker.classList.toggle('has-image', !!picture);
      label.textContent = draft.name.trim() || t('collection-default-name', 'New collection', 'Nouvelle collection');
    };
    paint();
    return { chip, paint };
  }

  // A picked or dropped picture; anything but an image file is refused here, the size by the store.
  function imageField(draft, paint) {
    const imageRow = field(t('collection-field-image', 'Image', 'Image'));
    const zone = document.createElement('button');
    zone.type = 'button';
    zone.className = 'aw-collection-drop';
    zone.innerHTML = '<span class="aw-collection-drop-thumb" aria-hidden="true"><i class="fas fa-image"></i></span><span class="aw-collection-drop-text"><b></b><small></small></span>';
    const thumb = zone.querySelector('.aw-collection-drop-thumb');
    const [title, hint] = [zone.querySelector('b'), zone.querySelector('small')];
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.className = 'aw-collection-drop-clear';
    clear.title = t('collection-remove-image', 'Remove image', "Retirer l'image");
    clear.setAttribute('aria-label', clear.title);
    clear.innerHTML = '<i class="fas fa-times" aria-hidden="true"></i>';
    const show = () => {
      const picture = draftPicture(draft);
      zone.classList.toggle('has-image', !!picture);
      thumb.style.backgroundImage = picture ? `url("${picture}")` : '';
      title.textContent = picture ? t('collection-image-replaces-icon', 'The image replaces the icon', "L'image remplace l'icône") : t('collection-image-drop', 'Drop an image here', 'Glisse une image ici');
      hint.textContent = picture ? t('collection-image-change', 'Click to change it', 'Clique pour la changer') : t('collection-image-drop-hint', 'or click to choose one · PNG, JPEG, GIF, WebP, 5 MB max', 'ou clique pour la choisir · PNG, JPEG, GIF, WebP, 5 Mo max');
      clear.hidden = !picture;
      paint();
    };
    const use = (file) => {
      if (!file || !IMAGE_EXTENSIONS.includes(String(file).split('.').pop().toLowerCase())) return false;
      Object.assign(draft, { imagePath: file, clearImage: false });
      show();
      return true;
    };
    zone.onclick = () => {
      const files = remote().dialog.showOpenDialogSync({
        title: t('collection-choose-image', 'Choose image…', 'Choisir une image…'),
        properties: ['openFile'],
        filters: [{ name: 'Images', extensions: IMAGE_EXTENSIONS }],
      });
      if (files && files[0]) use(files[0]);
    };
    zone.addEventListener('dragover', (event) => {
      event.preventDefault();
      zone.classList.add('is-drop-target');
    });
    zone.addEventListener('dragleave', () => zone.classList.remove('is-drop-target'));
    zone.addEventListener('drop', (event) => {
      event.preventDefault();
      zone.classList.remove('is-drop-target');
      const file = event.dataTransfer.files[0];
      if (file) use(require('electron').webUtils.getPathForFile(file));
    });
    clear.onclick = () => {
      Object.assign(draft, { imagePath: '', clearImage: true });
      show();
    };
    const row = document.createElement('div');
    row.className = 'aw-collection-drop-row';
    row.append(zone, clear);
    imageRow.append(row);
    show();
    return imageRow;
  }

  // The eight presets, then one swatch that opens the colour picker for any other colour.
  function colorField(draft, paint) {
    const label = t('collection-field-color', 'Color', 'Couleur');
    const colorRow = field(label);
    const custom = document.createElement('button');
    const { row, buttons } = choiceButtons(
      collections.COLORS,
      draft.color,
      (button, color, index) => {
        button.className = 'aw-collection-swatch';
        button.style.setProperty('--swatch', color);
        button.setAttribute('aria-label', `${label} ${index + 1}`);
      },
      (color) => {
        draft.color = color;
        custom.setAttribute('aria-checked', 'false');
        paint();
      }
    );
    const isCustom = () => !collections.COLORS.includes(draft.color);
    custom.type = 'button';
    custom.className = 'aw-collection-swatch is-custom';
    custom.setAttribute('role', 'radio');
    custom.setAttribute('aria-label', t('collection-custom-color', 'Custom colour', 'Couleur personnalisée'));
    custom.title = custom.getAttribute('aria-label');
    const showCustom = () => {
      custom.setAttribute('aria-checked', String(isCustom()));
      custom.style.setProperty('--swatch', isCustom() ? draft.color : 'transparent');
    };
    custom.onclick = () => {
      window.awColorPicker.open(custom, {
        value: draft.color,
        onInput: (hex) => {
          draft.color = hex;
          buttons.forEach((button, index) => button.setAttribute('aria-checked', String(collections.COLORS[index] === hex)));
          showCustom();
          paint();
        },
      });
    };
    showCustom();
    row.append(custom);
    colorRow.append(row);
    return colorRow;
  }

  function iconField(draft, paint) {
    const label = t('collection-field-icon', 'Icon', 'Icône');
    const iconRow = field(label);
    const { row } = choiceButtons(
      collections.ICONS,
      draft.icon,
      (button, icon, index) => {
        button.className = 'aw-collection-icon';
        button.innerHTML = `<i class="fas fa-${icon}" aria-hidden="true"></i>`;
        button.setAttribute('aria-label', `${label} ${index + 1}`);
      },
      (icon) => {
        draft.icon = icon;
        paint();
      }
    );
    iconRow.append(row);
    return iconRow;
  }

  // The band takes the collection's colour, shows its icon or picture, and the filter button as it will look.
  function formBand(creating, draft) {
    const band = document.createElement('div');
    band.className = 'aw-band aw-collection-band';
    const icon = document.createElement('span');
    icon.className = 'aw-band-icon';
    const text = document.createElement('div');
    text.className = 'aw-band-text';
    const title = document.createElement('div');
    title.className = 'aw-band-title';
    title.textContent = creating ? withoutEllipsis(t('collection-new', 'New collection…', 'Nouvelle collection…')) : withoutEllipsis(t('collection-edit', 'Edit collection…', 'Modifier la collection…'));
    text.append(title);
    const { chip, paint: paintChip } = previewChip(draft);
    band.append(icon, text, chip);
    const paint = () => {
      const picture = draftPicture(draft);
      // On the whole dialog, so the chosen icon below takes the colour too.
      const host = band.parentElement || band;
      host.style.setProperty('--band-tint', draft.color);
      host.style.setProperty('--band-tint-soft', `color-mix(in srgb, ${draft.color} 22%, transparent)`);
      chip.style.setProperty('--collection-color', draft.color);
      chip.querySelector('.collection-menu-marker').style.setProperty('--collection-color', draft.color);
      icon.classList.toggle('has-icon', !!picture);
      icon.style.setProperty('--band-icon', picture ? `url("${picture}")` : 'none');
      icon.innerHTML = iconMarkup(draft, picture);
      paintChip();
    };
    return { band, title: title.textContent, paint };
  }

  function confirmDelete(collection) {
    const answer = remote().dialog.showMessageBoxSync(remote().getCurrentWindow(), {
      type: 'warning',
      message: t('collection-delete-confirm', 'Delete the collection "{name}"? The games stay in your library.', 'Supprimer la collection « {name} » ? Les jeux restent dans ta bibliothèque.', { name: collection.name }),
      buttons: [t('cancel', 'Cancel', 'Annuler'), t('collection-delete', 'Delete collection', 'Supprimer la collection')],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (answer !== 1) return false;
    try {
      state = store.remove(collection.id);
      if (activeId() === collection.id) setActive('');
      else applyFilter();
    } catch (err) {
      report(err);
    }
    return true;
  }

  // Writes the form back; false when the picked image could not be stored.
  function saveForm(collection, draft, onDone) {
    try {
      if (!collection) {
        onDone(saveNew(draft));
        return true;
      }
      state = store.update(collection.id, { name: draft.name || collection.name, color: draft.color, icon: draft.icon });
      if (draft.imagePath) state = store.setImage(collection.id, draft.imagePath);
      else if (draft.clearImage) state = store.clearImage(collection.id);
      applyFilter();
      return true;
    } catch (err) {
      report(err);
      remote().dialog.showMessageBoxSync({ type: 'error', message: t('collection-image-error', 'This image could not be used. Pick a PNG, JPEG, GIF or WebP file under 5 MB.', 'Cette image est inutilisable. Choisis un fichier PNG, JPEG, GIF ou WebP de moins de 5 Mo.') });
      return false;
    }
  }

  function formActions(creating) {
    const actions = document.createElement('div');
    actions.className = 'aw-prompt-actions';
    const make = (className, text) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = className;
      button.textContent = text;
      return button;
    };
    const remove = creating ? null : make('aw-prompt-button secondary aw-collection-delete', t('collection-delete', 'Delete collection', 'Supprimer la collection'));
    const cancel = make('aw-prompt-button secondary', t('cancel', 'Cancel', 'Annuler'));
    const ok = make('aw-prompt-button primary', creating ? t('collection-create', 'Create', 'Créer') : t('confirm', 'Confirm', 'Valider'));
    actions.append(...[remove, cancel, ok].filter(Boolean));
    return { actions, remove, cancel, ok };
  }

  function nameField(draft, paint) {
    const row = field(t('collection-field-name', 'Name', 'Nom'));
    const input = document.createElement('input');
    input.className = 'aw-prompt-input';
    input.setAttribute('aria-label', row.firstChild.textContent);
    input.maxLength = collections.MAX_NAME_LENGTH;
    input.value = draft.name;
    input.placeholder = t('collection-default-name', 'New collection', 'Nouvelle collection');
    input.addEventListener('input', () => {
      draft.name = input.value;
      paint();
    });
    row.append(input);
    return { row, input };
  }

  /*
    One form for creating and editing. Creating has no Delete, says what to do next and hands the
    new collection to onDone (null when cancelled); the library stays on the view it was showing.
  */
  function openForm(collection, onDone = () => {}) {
    const creating = !collection;
    const draft = creating
      ? { name: '', color: collections.COLORS[state.collections.length % collections.COLORS.length], icon: collections.ICONS[0], imagePath: '', clearImage: false, imageUrl: '' }
      : { name: collection.name, color: collection.color, icon: collection.icon, imagePath: '', clearImage: false, imageUrl: imageUrl(collection) };

    const overlay = document.createElement('div');
    overlay.className = 'aw-prompt-overlay';
    const box = document.createElement('div');
    box.className = 'aw-prompt has-band aw-collection-editor';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    const { band, title, paint } = formBand(creating, draft);
    box.setAttribute('aria-label', title);

    const name = nameField(draft, paint);
    const body = document.createElement('div');
    body.className = 'aw-dialog-body';
    body.append(name.row, colorField(draft, paint), iconField(draft, paint), imageField(draft, paint));
    if (creating) {
      const note = document.createElement('p');
      note.className = 'aw-collection-note';
      note.innerHTML = '<i class="fas fa-info-circle" aria-hidden="true"></i> ';
      note.append(t('collection-create-note', 'Once it is created, right-click a game > Collections to add it.', "Une fois créée, fais un clic droit sur un jeu > Collections pour l'y ajouter."));
      body.append(note);
    }
    const { actions, remove, cancel, ok } = formActions(creating);
    box.append(band, body, actions);
    overlay.append(box);
    document.body.append(overlay);
    paint();
    name.input.focus();
    name.input.select();

    let settled = false;
    const close = (made = null) => {
      if (settled) return;
      settled = true;
      overlay.classList.add('is-closing');
      setTimeout(() => overlay.remove(), 140);
      onDone(made);
    };
    cancel.onclick = () => close();
    overlay.onmousedown = (event) => {
      if (event.target === overlay) close();
    };
    box.onkeydown = (event) => {
      if (event.key === 'Escape') close();
      else if (event.key === 'Enter' && event.target === name.input) ok.click();
    };
    if (remove) remove.onclick = () => confirmDelete(collection) && close();
    ok.onclick = () => {
      // The dialog still answers Enter while it fades out: a second press would save it again.
      if (settled) return;
      draft.name = name.input.value.trim() || (creating ? name.input.placeholder : '');
      let made = null;
      if (saveForm(collection, draft, (result) => (made = result))) close(made);
    };
  }

  function openEditor(id) {
    reload();
    const collection = collections.collectionById(state, id);
    if (collection) openForm(collection);
  }

  window.awCollections = { applyToTile, scopeGames, gameMenuItem, hideMenuItem, hideMany, refresh, activeId, paintCrumb, marksChanged, settle, repairAttentionGames };

  $(function () {
    reload();
    const button = $('#sort-box .collection-filter');
    button.on('click', openFilterMenu).on('keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      // The menu's document listener, added during this event, would take this Enter as a pick.
      event.stopPropagation();
      openFilterMenu(event);
    });
    $('#collection-crumb-all').on('click', () => setActive(''));
    $('#attention-repair-hide').on('click', hideRepairHint);
    $('#repair-data').on('click', repairAttentionGames);
    // Painted below before the language file lands, then again once it has.
    document.addEventListener('locale-labels-changed', () => {
      paintButton();
      paintCrumb();
    });
    applyFilter();
  });
})(window.jQuery, window, document);
