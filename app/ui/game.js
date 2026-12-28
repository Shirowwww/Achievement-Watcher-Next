'use strict';

function indexAchievementRows($) {
  const rowsByName = new Map();
  $('#achievement li .achievement[data-name]').each(function () {
    const name = this.getAttribute('data-name');
    const rows = rowsByName.get(name);
    if (rows) rows.push(this);
    else rowsByName.set(name, [this]);
  });
  return rowsByName;
}

// The rare halo under an achievement icon is two infinite CSS rotations Blink cannot composite,
// so every rare row repaints on the main thread every frame, even off-screen - pausing those is
// worth ~40% of main-thread budget. content-visibility/IntersectionObserver cost a per-frame test
// that itself drops frames, so nothing is measured while scrolling; the set recomputes once it settles.
const GLOW_MARGIN_PX = 400;
const GLOW_SETTLE_MS = 150;
let glowLive = [];
let glowSettleTimer = null;

function refreshRareGlow() {
  const scroller = document.getElementById('achievement');
  if (!scroller) return;
  scroller.classList.remove('glow-all');

  const view = scroller.getBoundingClientRect();
  const top = view.top - GLOW_MARGIN_PX;
  const bottom = view.bottom + GLOW_MARGIN_PX;
  const next = [];
  for (const box of scroller.querySelectorAll('.achievement.rare .box')) {
    const rect = box.getBoundingClientRect();
    // A row hidden by the search filter or a collapsed section has a zero-height rect: it paints
    // nothing, so it never needs its halo running.
    if (rect.height > 0 && rect.bottom >= top && rect.top <= bottom) next.push(box);
  }
  for (const box of glowLive) if (!next.includes(box)) box.classList.remove('glow-live');
  for (const box of next) box.classList.add('glow-live');
  glowLive = next;
}

// Anything that moves rows or changes which ones exist (rarity arriving, a sort, the search filter,
// a section folding) goes through here rather than recomputing inline: it coalesces with the scroll
// settle, so a burst of changes costs one pass.
function scheduleRareGlowRefresh(delay = GLOW_SETTLE_MS) {
  clearTimeout(glowSettleTimer);
  glowSettleTimer = setTimeout(refreshRareGlow, delay);
}
window.scheduleRareGlowRefresh = scheduleRareGlowRefresh;

/*
  The percent formatter, resolved once and allowed to be absent. Rarity is an enrichment: if this
  module cannot load, the figure still shows as a plain number. Folding it into the rarityTier
  lookup below would make a resolution failure silently turn off the whole rarity column instead.
*/
let rarityPercentFormat = null;

function formatRarityPercent(percent, lang) {
  if (rarityPercentFormat === null) {
    try {
      const remote = require('@electron/remote');
      const path = require('path');
      rarityPercentFormat = require(path.join(remote.app.getAppPath(), 'util/intlFormat.js'));
    } catch {
      rarityPercentFormat = false;
    }
  }
  if (!rarityPercentFormat) return String(percent);
  return rarityPercentFormat.formatPercent(percent, lang, { maximumFractionDigits: 1 }) || String(percent);
}

/*
  A PlayStation trophy is graded by the game itself, so its rate never regrades it: the figure reads
  like the console's ("Platinum · 7.1% · Very rare") and only gold and platinum keep the halo. A game
  from another store keeps its own rate, so Sony's rarity words would not describe it: grade and rate only.
*/
// The grade is the trophy's only rarity, with no tier band beside it; a platinum or gold wears that frame, earned or not.
function paintPlayStationTrophy(elem, figure, grade, text) {
  const grades = typeof window.trophyLabels === 'function' ? window.trophyLabels() : {};
  figure.text(`${grades[grade] || grade} · ${text}`);
  elem.addClass('ps-trophy').attr('data-trophy', grade);
  if (grade === 'gold' || grade === 'platinum') elem.addClass(`rare rarity-${grade}`);
}

function achievementLang() {
  return String((window.app && window.app.config && window.app.config.achievement && window.app.config.achievement.lang) || 'english');
}

// Paint the global unlock % (rarity) onto the rendered achievement rows. `entries` is the normalized
// [{name, percent}] shape produced by util/rarity.js, identical for Steam/Epic/GOG.
function applyRarity(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return;
  let tiers = null;
  try {
    const remote = require('@electron/remote');
    const path = require('path');
    tiers = require(path.join(remote.app.getAppPath(), 'util/rarityTiers.js'));
  } catch {
    return; // rarity is a non-essential enrichment
  }
  const grading = typeof window.rarityGrading === 'function' ? window.rarityGrading() : { mode: 'rare' };
  const graded = grading.mode === 'trophy';
  const grades = typeof window.trophyLabels === 'function' ? window.trophyLabels() : {};
  const rowsByName = indexAchievementRows($);
  const lang = achievementLang();
  for (const { name, percent: raw } of entries) {
    let percent = Math.round(raw * 10) / 10;
    if (percent > 100) percent = 100;

    const elem = $(rowsByName.get(String(name)) || []);
    // Shown with the language's own decimal separator and percent placement; sorting reads the raw
    // number from the attribute, because parseFloat cannot read "84,5".
    const figure = elem.find('.stats .community span.data');
    const text = formatRarityPercent(percent, lang);
    figure.attr('data-percent', percent).text(text);
    elem.removeClass('rare trophy-grade ps-trophy rarity-platinum rarity-gold rarity-silver rarity-bronze').removeAttr('data-trophy');
    figure.removeAttr('data-grade');

    const native = tiers.trophyGrade(elem.find('[data-type]').first().attr('data-type'));
    if (native) {
      paintPlayStationTrophy(elem, figure, native, text);
      continue;
    }
    const tier = tiers.tierFor(percent, grading.mode, grading.thresholds);
    if (!tier) continue;
    if (!graded || tier === 'gold') elem.addClass('rare');
    elem.addClass('rarity-' + tier);
    if (graded) {
      elem.addClass('trophy-grade');
      figure.attr('data-grade', grades[tier] || tier);
    }
  }
  $('.achievement-list > .header .sort-ach .sort.percentage').addClass('show');
  // Rarity arrives asynchronously; reapply a persisted percentage sort now that its values are real.
  if (typeof window.restoreAchievementSorts === 'function') window.restoreAchievementSorts();
  // `.rare` was just handed out (or taken back), so this is where the halo set first exists at all.
  scheduleRareGlowRefresh(0);
}

// #208: under today's rate, the rate an earned achievement had the day it was earned. The Watchdog
// records it from the moment it sees the unlock, so older unlocks simply show nothing here.
// `appid` may list the library id and the rarity id: they differ for a manual entry (#248).
function showUnlockRates(appid) {
  if (window.app?.config?.achievement?.showUnlockRate === false) return;
  const template = localeText('globalStatAtUnlock');
  let rates;
  try {
    const remote = require('@electron/remote');
    const path = require('path');
    rates = require(path.join(remote.app.getAppPath(), 'util/unlockRarity.js')).readUnlockRarity(appid);
  } catch {
    return; // an enrichment: the page works without it
  }
  if (!template.includes('{percent}') || rates.size === 0) return;
  const lang = achievementLang();
  const rowsByName = indexAchievementRows($);
  for (const [name, { percent }] of rates) {
    const elem = $(rowsByName.get(String(name)) || []);
    if (elem.attr('data-achieved') !== '1') continue;
    const text = template.replace('{percent}', formatRarityPercent(Math.round(percent * 10) / 10, lang));
    elem.find('.stats .at-unlock').text(text).prop('hidden', false);
  }
}

// Bumped on every game shown, so a late answer for the previous game cannot touch this one. The page
// draw bumps it too (app.js): some games ask for no rate, and would take the previous game's.
let rarityRequest = 0;
// oxlint-disable-next-line no-unused-vars -- called from app.js (shared classic-script scope).
function dropPendingRarity() {
  rarityRequest += 1;
}

// Once the lookup is over, a row nobody has a rate for says nothing rather than "--".
function hideUnknownRarity() {
  $('#achievement .achievement-list ul > li .achievement:not(.psn-platinum) .stats .community').each((_, row) => {
    if (!$(row).find('span.data').attr('data-percent')) $(row).hide();
  });
}

function getGlobalStat(appid, source, gameName, achievements, context) {
  const request = ++rarityRequest;
  const settle = () => {
    if (request === rarityRequest) hideUnknownRarity();
  };
  let rarity;
  try {
    const path = require('path');
    const remote = require('@electron/remote');
    rarity = require(path.join(remote.app.getAppPath(), 'util/rarity.js'));
  } catch (err) {
    settle();
    return; // rarity is a non-essential enrichment - never let it break the game view
  }

  // 1. Instant paint from the on-disk sidecar so a repeat/offline view shows tiers immediately
  //    instead of waiting on (or losing) the network round-trip.
  try {
    applyRarity(rarity.readRarityCacheEntries(appid));
  } catch (err) {
    /* no cache yet - the refresh below will populate it */
  }

  // 2. Background refresh: hits the network only when the cache is stale (TTL-gated inside the util),
  //    persists the result, and repaints. Failures fall back to whatever the cache already showed.
  const pending =
    source === 'steam-bridge' && context && context.steamAppId
      ? rarity.getSteamBridgeRarity(appid, context.steamAppId, context.names || achievements.map((a) => a && a.name), {})
      : rarity.getRarityEntries(appid, source, {
          gameName,
          gameNames: context && context.gameNames,
          achievements,
          npCommId: context && context.npCommId,
          // The main process holds the PlayStation token; it answers "not connected" when there is none.
          officialTrophyRates: (list) => require('electron').ipcRenderer.invoke('psn:trophy-rates', list),
        });
  pending
    .then((entries) => {
      // The profile's trophy counts rank unlocks by these same rates, whatever page is open now.
      if (typeof window.forgetTrophyRates === 'function') window.forgetTrophyRates(appid);
      if (request !== rarityRequest) return;
      applyRarity(entries);
      if (typeof window.repaintLinkedPlatinum === 'function') window.repaintLinkedPlatinum();
    })
    .catch(() => {})
    .finally(settle);
}

(function ($, window, document) {
  $(function () {
    // Remember the tile of the game being viewed so the mouse "Forward" button can reopen it.
    // Opening a game also resets the achievement search box (fresh view, no stale filter).
    $('#game-list').on('click', '.game-box', function () {
      window.__awMouseNavGameBox = this;
      $('#achievement-search-input').val('');
      $('#achievement .achievement-list ul > li').removeClass('search-hidden');
      window.resetAchievementFilter?.();
    });

    // While the list is moving every rare halo runs, as it did before this budget existed; the
    // on-screen set is worked out once it has come to rest. Passive: this must never be able to
    // hold up the scroll it is watching.
    const achievementScroller = document.getElementById('achievement');
    if (achievementScroller) {
      achievementScroller.addEventListener(
        'scroll',
        function () {
          this.classList.add('glow-all');
          scheduleRareGlowRefresh();
        },
        { passive: true }
      );
    }
    // A taller window shows rows that were out of the picked set, and nothing else would notice.
    window.addEventListener('resize', () => scheduleRareGlowRefresh(), { passive: true });

    // Filter the unlocked/locked achievement rows by title or (visible) description. Hidden-masked
    // descriptions are matched on their displayed label only, so spoilers don't leak through search.
    // The rows are rebuilt whenever the page repaints (a manual unlock, a refresh), so app.js calls
    // this again after each build and the typed text keeps filtering.
    const applyAchievementSearch = () => {
      const { stripTags } = require('../util/stripTags.js');
      const filter = stripTags(String($('#achievement-search-input').val() || ''))
        .trim()
        .toUpperCase();
      $('#achievement .achievement-list ul > li').each(function () {
        const elem = $(this);
        const title = elem.find('.achievement .content .title').text().toUpperCase();
        const desc = elem.find('.achievement .content .description').text().toUpperCase();
        elem.toggleClass('search-hidden', filter !== '' && !title.includes(filter) && !desc.includes(filter));
      });
      scheduleRareGlowRefresh();
    };
    window.applyAchievementSearch = applyAchievementSearch;
    $('#achievement-search-input').on('input', applyAchievementSearch);

    // Mouse side-button navigation (app-wide): Back closes Settings first - it overlays everything -
    // then goes back one level of the game page, through the page's own buttons (util/mouseBack.js).
    const mouseBack = require(require('path').join(require('@electron/remote').app.getAppPath(), 'util/mouseBack.js'));
    const MOUSE_BACK_DIALOGS = '.aw-prompt-overlay, #game-config, #profile-stats, #manual-game, #theme-preview, .simple-modal, .capture-viewer:not(.is-closing), .aw-color-popover:not(.is-closing)';
    const MOUSE_BACK_BUTTONS = { settings: '#btn-settings-cancel', overview: '#btn-overview', library: '#btn-previous' };
    let lastMouseBack = null;
    const goBackOneStep = (source) => {
      const now = Date.now();
      if (mouseBack.isEchoOfLastPress(lastMouseBack, source, now)) return;
      lastMouseBack = { source, at: now };
      const action = mouseBack.mouseBackAction({
        onboardingOpen: $('#onboarding').is(':visible'),
        dialogOpen: $(MOUSE_BACK_DIALOGS).filter(':visible').length > 0,
        settingsOpen: $('#settings').is(':visible'),
        // Still fading out after the last Back: a second press must not leave it twice.
        gamePageOpen: $('#achievement').is(':visible') && !$('#achievement').hasClass('is-leaving'),
        overviewButtonShown: $('#btn-overview').is(':visible'),
      });
      if (action) $(MOUSE_BACK_BUTTONS[action]).trigger('click');
    };
    require('electron').ipcRenderer.on('mouse-back', () => goBackOneStep('app-command'));
    $(document).mouseup(function (e) {
      if ($('#onboarding').is(':visible')) return;
      if (e.which === 4) {
        goBackOneStep('mouse');
      } else if (e.which === 5) {
        const box = window.__awMouseNavGameBox;
        if (!$('#achievement').is(':visible') && !$('#settings').is(':visible') && box && document.contains(box)) {
          $(box).trigger('click');
        }
      }
    });

    /*
      Ctrl+click picks a row, Shift+click the visible rows from the last one picked: a right-click on
      a picked row then acts on all of them, with one confirmation. A plain click or Escape drops the
      pick. Names are read with attr(): data() would turn "0123" into a number.
    */
    const pickableRows = () => $('#achievement .achievement-list:not(.filter-excluded) ul > li:not(.search-hidden, .filter-hidden) .achievement[data-name]');
    const pickedRows = () => $('#achievement .achievement-list .achievement.is-picked');
    let pickAnchor = null;
    const clearPicks = () => {
      pickedRows().removeClass('is-picked');
      pickAnchor = null;
    };
    $('#achievement .achievement-list').on('click', '.achievement', function (event) {
      if ($(event.target).closest('a, button, input, label, .ach-steps').length) return;
      if (event.shiftKey && pickAnchor && document.contains(pickAnchor)) {
        const rows = pickableRows().toArray();
        const [from, to] = [rows.indexOf(pickAnchor), rows.indexOf(this)].sort((a, b) => a - b);
        if (from >= 0) $(rows.slice(from, to + 1)).addClass('is-picked');
        return;
      }
      if (event.ctrlKey || event.metaKey) {
        $(this).toggleClass('is-picked');
        pickAnchor = this;
        return;
      }
      if (pickedRows().length) clearPicks();
    });
    $(document).on('keydown', (event) => {
      if (event.key === 'Escape' && pickedRows().length) clearPicks();
    });

    // Asks for an unlock date, then marks (or re-dates) the named achievements with it.
    const askUnlockDate = async (appid, source, names, title) => {
      const remote = require('@electron/remote');
      const path = require('path');
      const { t } = require(path.join(remote.app.getAppPath(), 'locale/t.js'));
      const manualUnlock = require(path.join(remote.app.getAppPath(), 'parser/manualUnlock.js'));
      let initialMs = Date.now();
      try {
        const file = manualUnlock.sidecarFile();
        const entry = file && manualUnlock.getEntriesForGame(manualUnlock.readMap(file), appid, source)[names[0]];
        if (entry && Number(entry.earned_time) > 0) initialMs = Number(entry.earned_time) * 1000;
      } catch {
        /* no sidecar yet: start from now */
      }
      // The band paints the game's cover from its tile; the record itself is not needed here.
      const at = await window.DateTimePrompt?.open({
        glyph: 'fa-trophy',
        title: t('unlock-date-title', 'Unlock date', 'Date de déblocage'),
        subtitle: names.length === 1 ? title : t('unlock-date-count', '{count} achievements', '{count} succès', { count: names.length }),
        game: null,
        appid,
        initialMs,
      });
      if (!at) return { changed: false };
      return names.length === 1
        ? window.app?.manualUnlockAction?.(appid, source, names[0], 'mark-unlocked', at)
        : window.app?.manualUnlockManyAction?.(appid, source, names, 'mark-unlocked', at);
    };

    const pickedMenu = (rows, appid, source) => {
      const remote = require('@electron/remote');
      const { t } = require(require('path').join(remote.app.getAppPath(), 'locale/t.js'));
      const names = (filter) => rows.filter(filter).map((index, el) => el.getAttribute('data-name')).get();
      const manual = names((index, el) => $(el).data('manual') === 1);
      const locked = names((index, el) => $(el).data('manual') !== 1 && $(el).data('achieved') !== 1);
      const achieved = names((index, el) => $(el).data('manual') !== 1 && $(el).data('achieved') === 1);
      const done = (promise) => Promise.resolve(promise).finally(clearPicks);
      const items = [];
      // A batch can hold a single row of one kind: "Mark 1 as unlocked" needs its own words in many languages.
      if (locked.length) {
        items.push({
          label:
            locked.length === 1
              ? t('ach-picked-unlock-one', 'Mark 1 as unlocked', 'Marquer 1 comme débloqué')
              : t('ach-picked-unlock', 'Mark {count} as unlocked', 'Marquer {count} comme débloqués', { count: locked.length }),
          click: () => done(window.app?.manualUnlockManyAction?.(appid, source, locked, 'mark-unlocked')),
        });
      }
      // One date for every picked row that is locked or manually unlocked: new ones are dated, manual ones re-dated.
      const datable = [...locked, ...manual];
      if (datable.length) {
        items.push({
          label:
            datable.length === 1
              ? t('ach-picked-unlock-at-one', 'Mark 1 as unlocked on…', 'Marquer 1 comme débloqué le…')
              : t('ach-picked-unlock-at', 'Mark {count} as unlocked on…', 'Marquer {count} comme débloqués le…', { count: datable.length }),
          click: () => done(askUnlockDate(appid, source, datable, '')),
        });
      }
      if (manual.length) {
        items.push({
          label:
            manual.length === 1
              ? t('ach-picked-clear-manual-one', 'Clear 1 manual unlock', 'Effacer 1 déblocage manuel')
              : t('ach-picked-clear-manual', 'Clear {count} manual unlocks', 'Effacer {count} déblocages manuels', { count: manual.length }),
          click: () => done(window.app?.manualUnlockManyAction?.(appid, source, manual, 'clear-manual')),
        });
      }
      if (achieved.length) {
        items.push({
          label:
            achieved.length === 1
              ? t('ach-picked-relock-one', 'Re-lock 1 achievement', 'Reverrouiller 1 succès')
              : t('ach-picked-relock', 'Re-lock {count} achievements', 'Reverrouiller {count} succès', { count: achieved.length }),
          click: () => done(window.app?.relockAchievementAction?.(appid, achieved.length === 1 ? achieved[0] : achieved)),
        });
      }
      return items;
    };

    // The lookup and the viewer's strings are app.js's, shared with the game page's souvenirs.
    const capturesOfOpenGame = (appid) =>
      Promise.resolve(window.app?.capturesOfOpenGame?.(appid))
        .then((found) => (found && found.byAchievement) || {})
        .catch(() => ({}));
    const openCaptureViewer = (row, items) => {
      const remote = require('@electron/remote');
      const path = require('path');
      const intl = require(path.join(remote.app.getAppPath(), 'util/intlFormat.js'));
      const lang = String(window.app?.config?.achievement?.lang || 'english');
      window.CaptureViewer?.open({
        title: row.find('.content .title').first().text().trim(),
        subtitle: $('#achievement .wrapper > .header .title > span').first().text().trim(),
        items,
        inset: 30,
        strings: window.app?.captureViewerStrings?.() || {},
        formatDate: (at) => intl.formatDateTime(at, lang),
        onReveal: (item) => require('electron').ipcRenderer.invoke('achievement-capture-reveal', item.url).catch(() => {}),
      });
    };
    const captureMenuItems = (row, list, t) =>
      [
        ['screenshot', t('capture-show-screenshot', 'Show screenshot', 'Voir la capture')],
        ['clip', t('capture-show-clip', 'Show clip', 'Voir le clip')],
      ]
        .map(([kind, label]) => [label, (list || []).filter((item) => item.kind === kind)])
        .filter(([, items]) => items.length > 0)
        .map(([label, items]) => ({ label, click: () => openCaptureViewer(row, items) }));

    // A button per kind of capture an unlocked row has, as in the overlay.
    let shownCaptures = {};
    window.paintCaptureButtons = async (appid) => {
      shownCaptures = {};
      if (!$('#unlock .achievement[data-name]').length) return;
      const captures = await capturesOfOpenGame(appid);
      if ($('#achievement .wrapper > .header').attr('data-appid') !== appid) return;
      const rowsByName = indexAchievementRows($);
      shownCaptures = captures;
      const { t } = require(require('path').join(require('@electron/remote').app.getAppPath(), 'locale/t.js'));
      const kinds = [
        ['clip', 'fa-video', t('capture-show-clip', 'Show clip', 'Voir le clip')],
        ['screenshot', 'fa-camera', t('capture-show-screenshot', 'Show screenshot', 'Voir la capture')],
      ];
      for (const [name, list] of Object.entries(captures)) {
        const extras = $(rowsByName.get(name) || []).filter('[data-achieved="1"]').find('.row-extras');
        extras.find('.ach-capture').remove();
        for (const [kind, icon, label] of kinds) {
          if (!list.some((item) => item.kind === kind)) continue;
          $(`<button type="button" class="ach-capture"><i class="fas ${icon}" aria-hidden="true"></i></button>`).attr({ 'data-kind': kind, title: label, 'aria-label': label }).prependTo(extras);
        }
      }
    };
    $('#achievement .achievement-list').on('click', '.ach-capture', function (event) {
      event.stopPropagation();
      const row = $(this).closest('.achievement');
      const kind = this.getAttribute('data-kind');
      openCaptureViewer(row, (shownCaptures[row.attr('data-name')] || []).filter((item) => item.kind === kind));
    });

    // Right-click an achievement row to mark it as manually unlocked (or clear the override).
    $('#achievement .achievement-list').on('contextmenu', '.achievement', function (event) {
      const row = $(this);
      const name = row.attr('data-name');
      const appid = $('#achievement .wrapper > .header').attr('data-appid');
      const source = $('#achievement .wrapper > .header').attr('data-source') || '';
      // An achievement Steam no longer lists is only kept for the record: nothing to mark on it.
      if (!name || !appid || row.hasClass('removed')) return;
      if (row.hasClass('is-picked') && pickedRows().length > 1) {
        const batch = pickedMenu(pickedRows(), appid, source);
        if (batch.length === 0) return;
        event.preventDefault();
        const remote = require('@electron/remote');
        remote.Menu.buildFromTemplate(batch).popup({ window: remote.getCurrentWindow() });
        return;
      }
      clearPicks();

      const achieved = row.data('achieved') === 1;
      const manual = row.data('manual') === 1;
      const remote = require('@electron/remote');
      const items = [];
      if (!achieved && row.find('.ach-steps').hasClass('is-empty')) {
        const { t } = require(require('path').join(remote.app.getAppPath(), 'locale/t.js'));
        items.push({
          label: t('steps-add-menu', 'Add steps', 'Ajouter des étapes'),
          click: () => window.app?.toggleAchievementSteps?.(row.attr('data-name'), { open: true, focusNew: true }),
        });
      }
      if (!achieved && !manual) {
        const { t } = require(require('path').join(remote.app.getAppPath(), 'locale/t.js'));
        const pinned = row.attr('data-pinned') === '1';
        items.push({
          label: pinned ? t('ach-unpin-menu', 'Unpin', 'Désépingler') : t('ach-pin-menu', 'Pin to the top', 'Épingler en haut'),
          click: () => window.app?.setAchievementPinned?.(name, !pinned),
        });
      }
      const solo = window.soloPlatinumMenuItem?.(name);
      if (solo) items.push(solo);
      if (manual) {
        const { t } = require(require('path').join(remote.app.getAppPath(), 'locale/t.js'));
        items.push(
          {
            label: t('ach-unlock-date-menu', 'Change unlock date…', 'Changer la date de déblocage…'),
            click: () => askUnlockDate(appid, source, [name], row.find('.content .title').first().text().trim()),
          },
          {
            label: localeText('contextMenu.clearManualUnlock'),
            click: () => window.app?.manualUnlockAction?.(appid, source, name, 'clear-manual'),
          }
        );
      } else if (!achieved) {
        const { t } = require(require('path').join(remote.app.getAppPath(), 'locale/t.js'));
        items.push(
          {
            label: localeText('contextMenu.manualUnlock'),
            click: () => window.app?.manualUnlockAction?.(appid, source, name, 'mark-unlocked'),
          },
          {
            label: t('ach-unlock-at-menu', 'Mark as unlocked on…', 'Marquer comme débloqué le…'),
            click: () => askUnlockDate(appid, source, [name], row.find('.content .title').first().text().trim()),
          }
        );
      } else {
        const { t } = require(require('path').join(remote.app.getAppPath(), 'locale/t.js'));
        items.push({
          label: t('relock-ach-menu', 'Re-lock this achievement', 'Reverrouiller ce succès'),
          click: () => window.app?.relockAchievementAction?.(appid, name),
        });
        // An unlocked row offers its screenshot and clip first, when there are any. The menu opens
        // where the click was, and without them if the lookup fails.
        event.preventDefault();
        const zoom = require('electron').webFrame.getZoomFactor();
        const at = { x: Math.round(event.clientX * zoom), y: Math.round(event.clientY * zoom) };
        const popup = (menu) => remote.Menu.buildFromTemplate(menu).popup({ window: remote.getCurrentWindow(), ...at });
        capturesOfOpenGame(appid)
          .then((captures) => {
            if ($('#achievement .wrapper > .header').attr('data-appid') !== appid) return;
            // Own entries only, so an achievement named "constructor" reads no Object method.
            const own = Object.prototype.hasOwnProperty.call(captures, name) ? captures[name] : null;
            const shown = captureMenuItems(row, Array.isArray(own) ? own : [], t);
            popup(shown.length ? [...shown, { type: 'separator' }, ...items] : items);
          })
          .catch(() => popup(items));
        return;
      }
      if (items.length === 0) return;
      event.preventDefault();
      remote.Menu.buildFromTemplate(items).popup({ window: remote.getCurrentWindow() });
    });

    // Steps under an achievement (parser/achievementSteps.js): open, tick, add, rename, remove.
    // Names and step ids are read with attr(): data() would turn "0123" into a number.
    const stepsList = $('#achievement .achievement-list');
    const stepTarget = (el) => ({
      name: $(el).closest('.achievement').attr('data-name'),
      id: $(el).closest('.ach-step').attr('data-step'),
    });
    const focusNewStep = (name) =>
      $('#achievement .achievement')
        .filter((index, el) => el.getAttribute('data-name') === name)
        .find('.ach-step-new input')
        .trigger('focus');
    stepsList.on('click', '.ach-steps-toggle', function () {
      window.app?.toggleAchievementSteps?.(stepTarget(this).name);
    });
    stepsList.on('change', '.ach-step input[type=checkbox]', function () {
      const { name, id } = stepTarget(this);
      window.app?.achievementStepAction?.(name, { op: 'toggle', id, done: this.checked });
    });
    stepsList.on('click', '.ach-step-remove', function () {
      const { name, id } = stepTarget(this);
      window.app?.achievementStepAction?.(name, { op: 'remove', id });
    });
    stepsList.on('keydown', '.ach-step-new input', function (event) {
      if (event.key === 'Escape') {
        this.value = '';
        this.blur();
        return;
      }
      if (event.key !== 'Enter' || !this.value.trim()) return;
      const { name } = stepTarget(this);
      const text = this.value;
      this.value = '';
      const result = window.app?.achievementStepAction?.(name, { op: 'add', text });
      // Not added (the list is full, the file could not be written): the text stays to retry.
      if (result && result.changed) focusNewStep(name);
      else this.value = text;
    });
    stepsList.on('dblclick', '.ach-step-text[title]', function () {
      const span = $(this);
      const { name, id } = stepTarget(this);
      const input = $('<input type="text" class="ach-step-rename" />').attr('maxlength', 200).val(span.text());
      let settled = false;
      const finish = (save) => {
        if (settled) return;
        settled = true;
        // No longer being typed: the redraw below must not bring the field back.
        input.removeClass('ach-step-rename');
        const text = input.val();
        const wanted = save && text.trim() && text !== span.text();
        const result = wanted ? window.app?.achievementStepAction?.(name, { op: 'rename', id, text }) : null;
        // Saved, the row was drawn again; otherwise (a locked file, a full disk) the step comes back as it was.
        if (!result || !result.changed) input.replaceWith(span);
      };
      input.on('keydown', (event) => {
        if (event.key === 'Enter') finish(true);
        else if (event.key === 'Escape') finish(false);
      });
      input.on('blur', () => finish(true));
      span.replaceWith(input);
      input.trigger('focus').trigger('select');
    });
    $('#btn-achievement-steps').on('click', function () {
      const remote = require('@electron/remote');
      const { t } = require(require('path').join(remote.app.getAppPath(), 'locale/t.js'));
      // Under the button, not at the mouse: opened with the keyboard, the mouse can be anywhere.
      const rect = this.getBoundingClientRect();
      const zoom = require('electron').webFrame.getZoomFactor();
      remote.Menu.buildFromTemplate([
        { label: t('steps-export', 'Export steps', 'Exporter les étapes'), click: () => window.app?.exportAchievementSteps?.() },
        { label: t('steps-import', 'Import steps', 'Importer des étapes'), click: () => window.app?.importAchievementSteps?.() },
        { type: 'separator' },
        { label: t('steps-browse', 'Browse shared steps…', 'Parcourir les étapes partagées…'), click: () => window.app?.browseSharedSteps?.() },
        { label: t('steps-share', 'Share these steps…', 'Partager ces étapes…'), click: () => window.app?.shareAchievementSteps?.() },
      ]).popup({ window: remote.getCurrentWindow(), x: Math.round(rect.left * zoom), y: Math.round(rect.bottom * zoom) });
    });

    // From the achievements list back to the game's overview (app.js, setGameView).
    $('#btn-overview').on('click keydown', function (event) {
      if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      window.setGameView?.('overview');
    });

    $('#btn-previous').click(function () {
      let self = $(this);
      self.css('pointer-events', 'none');

      if (app.args.name) app.args.name = null;

      // Mark the detail view as closed straight away, before the fade-out and delay below.
      // An artwork fetch still in flight for this game checks this attribute before painting body,
      // so clearing it here is what stops a late reply from putting the game's background behind
      // the library. Everything else that reads it means "the game currently on screen" too.
      $('#achievement .wrapper > .header').removeAttr('data-appid').removeAttr('data-source');

      // Leaving sinks the page and fades the game's picture with it (app.css), so the library comes
      // back without the backdrop snapping away or an empty frame between the two views.
      $('body').addClass('is-leaving-game');
      $('#achievement')
        .addClass('is-leaving')
        .fadeOut(200, function () {
          // A notification opened a game while this page was leaving: the page stays, for that game.
          if ($('#achievement .wrapper > .header').attr('data-appid')) {
            $(this).removeClass('is-leaving').scrollTop(0);
            $('body').removeClass('is-leaving-game');
            self.css('pointer-events', 'initial');
            return;
          }
          $(this).removeClass('is-leaving').scrollTop(0).removeAttr('data-view');
          window.GameOverview?.reset();
          $('body').removeAttr('style').removeClass('is-leaving-game');
          $('.achievement-list > .header .sort-ach .sort').removeClass('show active');
          $('#home').addClass('is-returning');
          $('#home').fadeIn(240, function () {
            $(this).removeClass('is-returning');
            self.css('pointer-events', 'initial');
          });
        });
    });

    /*
      Reset this game's achievements, from the game's own page. The appid comes from the header
      attribute rather than from a captured variable: it is the same value every other late-arriving
      handler in this view checks, so the button can never act on the game that was open before.
    */
    $('#btn-reset-achievements').click(async function () {
      const appid = $('#achievement .wrapper > .header').attr('data-appid');
      if (!appid) return;
      const self = $(this);
      self.css('pointer-events', 'none');
      try {
        await app.resetAchievementsAction(appid);
      } finally {
        self.css('pointer-events', 'initial');
      }
    });

    $('#btn-scrollup').click(function () {
      let self = $(this);
      self.css('pointer-events', 'none');

      $('#achievement').animate({ scrollTop: 0 }, 500, 'swing', function () {
        self.css('pointer-events', 'initial');
      });
    });

    // The unlocked and locked lists remember being folded across restarts, like the DLC sections.
    const listFoldKey = (list) => window.awFoldState.listKey(list.attr('id'));
    $('#achievement .achievement-list').each(function () {
      const list = $(this);
      if (!window.awFoldState?.has(listFoldKey(list))) return;
      list.removeClass('active').children('ul').hide();
      list.find('.header .toggle').attr('aria-expanded', 'false');
    });

    $('#achievement .achievement-list .header .toggle').click(function () {
      let self = $(this);
      self.css('pointer-events', 'none');

      let list = self.parent().next('ul');
      let elem = self.closest('.achievement-list');
      let speed = 400;

      if (elem.hasClass('active')) {
        list.slideUp(speed);
        elem.removeClass('active');
      } else {
        list.slideDown(speed);
        elem.addClass('active');
      }
      self.attr('aria-expanded', String(elem.hasClass('active')));
      window.awFoldState?.set(window.awFoldState.listKey(elem.attr('id')), !elem.hasClass('active'));
      setTimeout(() => {
        self.css('pointer-events', 'initial');
        // Folding a section moves everything below it, so re-pick the halos once it has settled.
        scheduleRareGlowRefresh(0);
      }, speed);
    });
  });
})(window.jQuery, window, document);
