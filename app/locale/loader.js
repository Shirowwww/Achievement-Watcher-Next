'use strict';

const remote = require('@electron/remote');
const path = require('path');
const appPath = path.join(__dirname, '..');

const merge = require('deepmerge');
const ffs = require('../util/fsAsync');
const { stripTags } = require('../util/stripTags.js');
const { escapeHtml } = require('../util/escapeHtml.js');
const { withPlatformText } = require('./platformText.js');
const sourceLevels = require('../util/sourceLevels.js');

const langDir = path.join(appPath, 'locale/lang');
const uiLanguages = require(path.join(appPath, 'locale/uiLanguages.js'));

// Fired on document after every load: the first one and each language change or library refresh.
const LOCALE_CHANGED = 'locale-labels-changed';

module.exports.load = async (lang = 'english') => {
  if (!uiLanguages.has(lang)) lang = 'english';

  let english = JSON.parse(await ffs.readFile(path.join(langDir, 'english.json'), 'utf8'));
  let template;
  try {
    if (lang != 'english') {
      let requested = JSON.parse(await ffs.readFile(path.join(langDir, `${lang}.json`), 'utf8'));
      template = merge(english, requested, {
        arrayMerge: (dest, src) => src,
        isEmpty: (a) => a === null || a === '',
      });
    } else {
      template = english;
    }
  } catch (err) {
    console.warn(err);
    template = english;
  }

  template = withPlatformText(template);
  let locale = uiLanguages.get(lang).webapi;

  if (template) {
    translateUI(lang, locale, template);
    // Expose the merged locale so imperative strings (dialogs, menus) can be translated via locale/t.js.
    window.appLocale = template;
    // Text written outside the DOM walk listens for this event (native listeners, so one that throws
    // is logged and the others still run). Accessible names are derived from all of those labels, so
    // they are computed once every listener has written its own.
    document.dispatchEvent(new Event(LOCALE_CHANGED));
    try {
      window.refreshAccessibleNames();
    } catch (err) {
      console.warn(err);
    }
  } else {
    throw 'Unexpected Error';
  }

  return locale;
};

function translateUI(lang, locale, template) {
  let selector = $('#option_lang');
  selector.empty();
  for (let language of uiLanguages.all()) {
    selector.append(
      `<option value="${escapeHtml(language.api)}" data-tooltip="${escapeHtml(language.native)}" title="${escapeHtml(language.displayName)}" ${
        language.api === lang ? 'selected' : ''
      }>${escapeHtml(language.native)}</option>`
    );
  }

  $('html').attr('lang', `${locale.toLowerCase()}`);

  $('#sort-box .installed-filter').attr('title', clear(template.installedOnly));
  const refreshButton = $('title-bar')[0]?.shadowRoot?.querySelector('#btn-refresh');
  if (refreshButton) {
    refreshButton.title = clear(template.refreshLibrary);
    refreshButton.setAttribute('aria-label', clear(template.refreshLibrary));
  }
  // Icon-only buttons: the tooltip is the label, and it is also the accessible name.
  const windowButtons = [
    ['#btn-settings', template.settings && template.settings.title],
    ['#btn-minimize', template.windowControls && template.windowControls.minimize],
    ['#btn-maximize', template.windowControls && template.windowControls.maximize],
    ['#btn-close', template.windowControls && template.windowControls.close],
  ];
  for (const [buttonSelector, label] of windowButtons) {
    const button = $('title-bar')[0]?.shadowRoot?.querySelector(buttonSelector);
    if (!button || !label) continue;
    button.title = clear(label);
    button.setAttribute('aria-label', clear(label));
  }
  if (template.sort) {
    // Dynamic sort labels for sort.js. Not named `sortLabels`: that is a global function in
    // sort.js sharing this window slot, and reusing it would overwrite that function.
    window.sortLabelStrings = template.sort;
    if (typeof window.paintLibrarySortButton === 'function') window.paintLibrarySortButton();
  }
  selector = $('#game-list');
  selector.find('.loading .title').text(clear(template.loading));
  selector.find('.isEmpty .empty-title').text(clear(template.emptyList));
  selector.find('.isEmpty .empty-hint').text(clear(template.emptyListHint));
  selector.find('.isEmpty .empty-action').text(clear(template.emptyListAction));
  selector.find('.isEmpty .empty-detect').text(clear(template.emptyListDetect));
  selector.attr('data-contextMenu0', clear(template.removeFromList));
  selector.attr('data-contextMenu1', clear(template.buildIconPrefetchCache));
  if (template.contextMenu) {
    selector.attr('data-ctx-resetplaytime', clear(template.contextMenu.resetPlaytime));
    if (template.contextMenu.manualUnlock) selector.attr('data-ctx-manualunlock', clear(template.contextMenu.manualUnlock));
    if (template.contextMenu.clearManualUnlock) selector.attr('data-ctx-clearmanualunlock', clear(template.contextMenu.clearManualUnlock));
    if (template.contextMenu.manualUnlocked) $('#achievement .achievement-list').attr('data-lang-manualUnlocked', clear(template.contextMenu.manualUnlocked));
    if (template.contextMenu.muteProgress) selector.attr('data-ctx-muteprogress', clear(template.contextMenu.muteProgress));
    if (template.contextMenu.unmuteProgress) selector.attr('data-ctx-unmuteprogress', clear(template.contextMenu.unmuteProgress));
    selector.attr('data-ctx-genjson', clear(template.contextMenu.generateAchievementsJson));
    selector.attr('data-ctx-diagnose', clear(template.contextMenu.diagnose));
    selector.attr('data-ctx-backupgbe', clear(template.contextMenu.backupGBE));
    if (template.contextMenu.restoreGBE) selector.attr('data-ctx-restoregbe', clear(template.contextMenu.restoreGBE));
    if (template.contextMenu.removeAwConfig) selector.attr('data-ctx-removeawconfig', clear(template.contextMenu.removeAwConfig));
    selector.attr('data-ctx-installgbe', clear(template.contextMenu.installGBE));
    // Same action on a game that already has a setup - named differently so "replace what is there"
    // is visible before the click, not only in the confirmation.
    if (template.contextMenu.reinstallGBE) selector.attr('data-ctx-reinstallgbe', clear(template.contextMenu.reinstallGBE));
    if (template.contextMenu.removeDRM) selector.attr('data-ctx-removedrm', clear(template.contextMenu.removeDRM));
    if (template.contextMenu.crackfix) selector.attr('data-ctx-crackfix', clear(template.contextMenu.crackfix));
    selector.attr('data-ctx-iconcache', clear(template.contextMenu.openIconCache));
    selector.attr('data-ctx-dbcache', clear(template.contextMenu.openDbCache));
    selector.attr('data-ctx-installloc', clear(template.contextMenu.openInstallLocation));
    if (template.contextMenu.groupGame) selector.attr('data-ctx-group-game', clear(template.contextMenu.groupGame));
    if (template.contextMenu.groupEmulator) selector.attr('data-ctx-group-emulator', clear(template.contextMenu.groupEmulator));
    if (template.contextMenu.groupFolders) selector.attr('data-ctx-group-folders', clear(template.contextMenu.groupFolders));
    if (template.contextMenu.groupLinks) selector.attr('data-ctx-group-links', clear(template.contextMenu.groupLinks));
    if (template.contextMenu.groupCover) selector.attr('data-ctx-group-cover', clear(template.contextMenu.groupCover));
    if (template.contextMenu.uninstallGroup) selector.attr('data-ctx-uninstall-group', clear(template.contextMenu.uninstallGroup));
    if (template.contextMenu.uninstallViaSteam) selector.attr('data-ctx-uninstall-steam', clear(template.contextMenu.uninstallViaSteam));
    if (template.contextMenu.runUninstaller) selector.attr('data-ctx-uninstall-run', clear(template.contextMenu.runUninstaller));
    if (template.contextMenu.deleteFolder) selector.attr('data-ctx-uninstall-delete', clear(template.contextMenu.deleteFolder));
  }
  selector = $('#user-info .info .stats');
  // The chips read "<count> <word>", so they carry their own lower-case words where a language wants them.
  const chips = template.profileChips || {};
  selector.find('li:nth-child(1) span:eq(1)').text(clear(chips.achievements || template.achievements));
  selector.find('li:nth-child(2) span:eq(1)').text(clear(chips.perfectGames || template.perfectGame));
  selector.find('li:nth-child(3) span:eq(1)').text(clear(template.completionRate));
  {
    // The "%" after the average is a text node: French writes it after a non-breaking space.
    const sign = selector.find('li:nth-child(3) .data')[0]?.nextSibling;
    if (sign && sign.nodeType === 3) sign.textContent = `${chips.percentSign || '%'} `;
  }
  $('#btn-previous').text(clear(template.allGamesBackButton));
  // The reset button carries the same wording as its context-menu entry, minus the ellipsis: one
  // action, one name, whichever way the user reaches it.
  if (template.dialogs && template.dialogs['reset-ach-menu']) {
    $('#btn-reset-achievements span').text(clear(template.dialogs['reset-ach-menu']).replace(/[….]+$/, ''));
    $('#btn-reset-achievements').attr('title', clear(template.dialogs['reset-ach-confirm-title']));
  }
  if (template.dialogs && template.dialogs['steps-file-menu']) {
    $('#btn-achievement-steps span').text(clear(template.dialogs['steps-toggle']));
    $('#btn-achievement-steps').attr('title', clear(template.dialogs['steps-file-menu']));
  }
  // In one-list mode (ui/sort.js) the first list holds every achievement and is named for it.
  $('#unlock').data('lang-unlocked', clear(template.unlocked)).data('lang-all', clear(template.achievements));
  $('#unlock .header .title span').text(clear($('#unlock').hasClass('one-list') ? template.achievements : template.unlocked));
  $('#lock .header .title span').text(clear(template.locked));
  if (template.sort && template.sort.oneList) {
    $('#unlock .one-list-toggle').attr({ title: clear(template.sort.oneList), 'aria-label': clear(template.sort.oneList) });
  }
  $('#achievement .achievements').data('lang-globalStat', clear(template.globalStat));
  $('#achievement .achievements').data('lang-globalStatAtUnlock', clear(template.globalStatAtUnlock));
  if (template.achievementSearchPlaceholder) {
    // The field carries no visible label, so the placeholder text is its accessible name too.
    $('#achievement-search-input').attr({
      placeholder: clear(template.achievementSearchPlaceholder),
      'aria-label': clear(template.achievementSearchPlaceholder),
    });
  }
  if (template.overlay) {
    // The overlay's own filter words, so the two lists name their filters alike.
    const filterKeys = { all: 'filterAll', unlocked: 'filterUnlocked', locked: 'filterLocked', progress: 'filterProgress' };
    $('#achievement-filters .filter-pill').each(function () {
      const label = template.overlay[filterKeys[this.dataset.filter]];
      if (label) $(this).text(clear(label));
    });
  }
  $('#unlock').data('lang-noneUnlocked', clear(template.noneUnlocked));
  $('#unlock').data('lang-noneUnlockedHint', clear(template.noneUnlockedHint));
  // Label for the help link next to that hint. Reuses the Help panel's own section title so the
  // link and the section it points at are worded identically in every language.
  $('#unlock').data('lang-troubleshoot', clear(template.settings.help.troubleshootTitle));
  $('#lock').data('lang-title', clear(template.hiddenRemain));
  $('#lock').data('lang-message', clear(template.revealedOnceUnlocked));
  $('#lock').data('lang-hiddenDesc', clear(template.hiddenDescriptionPlaceholder));
  $('#lock').data('lang-hidden', clear(template.settings.common.show));
  $('#btn-scrollup span').text(clear(template.scrollUp));
  $('#settings .box .header span').text(clear(template.settings.title));
  if (template.settings.search) {
    $('#settings-search-input').attr('placeholder', clear(template.settings.search.placeholder));
    $('#settings-search-input').attr('aria-label', clear(template.settings.search.ariaLabel || template.settings.search.placeholder));
    $('#settings-search-clear').attr('aria-label', clear(template.settings.search.clear));
    $('#settings-search-empty-text').text(clear(template.settings.search.empty));
  }
  selector = $('#options-ui');
  selector.find('li:nth-child(1) .left span').text(clear(template.settings.general.language.name));
  selector.find('li:nth-child(1) .help span').text(clear(template.settings.general.language.description));
  const libraryView = template.settings.general.thumbnail;
  const libraryViewSelects = $('#option_libraryLayout, #library-layout-select');
  selector.find('li:nth-child(2) .left span').text(clear(libraryView.name));
  libraryViewSelects.find("option[value='default']").text(clear(libraryView.value.landscape));
  libraryViewSelects.find("option[value='portrait']").text(clear(libraryView.value.portrait));
  libraryViewSelects.find("option[value='compact']").text(clear(libraryView.value.compact));
  libraryViewSelects.find("option[value='portrait-compact']").text(clear(libraryView.value.portraitCompact));
  libraryViewSelects.find("option[value='list']").text(clear(libraryView.value.list));
  libraryViewSelects.find("option[value='details']").text(clear(libraryView.value.details));
  // The name only: the Settings description talks about every view, which reads oddly as the hint
  // of whichever one is picked.
  $('.library-layout-control').attr('title', clear(libraryView.name));
  $('#library-layout-select').attr('aria-label', clear(libraryView.name));
  if (libraryView.description) selector.find('li:nth-child(2) .help').text(clear(libraryView.description));
  selector.find('li:nth-child(3) .left span').text(clear(template.settings.general.hiddenAch.name));
  selector.find("li:nth-child(3) .right select option[value='true']").text(clear(template.settings.common.show));
  selector.find("li:nth-child(3) .right select option[value='false']").text(clear(template.settings.common.hide));
  if (template.settings.general.hiddenAch.description) selector.find('li:nth-child(3) .help').text(clear(template.settings.general.hiddenAch.description));
  selector.find('li:nth-child(4) .left span').text(clear(template.settings.general.mergeDuplicates.name));
  selector.find("li:nth-child(4) .right select option[value='true']").text(clear(template.settings.common.enable));
  selector.find("li:nth-child(4) .right select option[value='false']").text(clear(template.settings.common.disable));
  if (template.settings.general.mergeDuplicates.description) selector.find('li:nth-child(4) .help').text(clear(template.settings.general.mergeDuplicates.description));
  selector.find('li:nth-child(5) .left span').text(clear(template.settings.general.timeMerge.name));
  selector.find("li:nth-child(5) .right select option[value='true']").text(clear(template.settings.general.timeMerge.value.recent));
  selector.find("li:nth-child(5) .right select option[value='false']").text(clear(template.settings.general.timeMerge.value.oldest));
  selector.find('li:nth-child(5) .help').text(clear(template.settings.general.timeMerge.description));
  selector.find('li:nth-child(6) .left span').text(clear(template.settings.general.hideZero.name));
  if (template.settings.general.hideZero.description) selector.find('li:nth-child(6) .help').text(clear(template.settings.general.hideZero.description));
  selector.find("li:nth-child(6) .right select option[value='true']").text(clear(template.settings.common.enable));
  selector.find("li:nth-child(6) .right select option[value='false']").text(clear(template.settings.common.disable));
  selector.find('li:nth-child(7) .left span').text(clear(template.settings.overlay.hotkey.name));
  selector.find('li:nth-child(7) .help').text(clear(template.settings.overlay.hotkey.description));
  selector.find('#btn-hotkey-preview').attr('title', clear(template.settings.overlay.hotkey.preview));
  for (const [id, entry] of [['interact', template.settings.overlay.interactHotkey], ['keyboard', template.settings.overlay.keyboardHotkey]]) {
    if (!entry) continue;
    $(`#hotkey-${id}-label`).text(clear(entry.name));
    $(`#hotkey-${id}-help`).text(clear(entry.description));
  }
  if (template.settings.general.localizedTitles) {
    const localizedTitles = $('#option_localizedGameTitles').closest('li');
    localizedTitles.find('.left span').text(clear(template.settings.general.localizedTitles.name));
    localizedTitles.find('.help').text(clear(template.settings.general.localizedTitles.description));
    localizedTitles.find("select option[value='true']").text(clear(template.settings.common.enable));
    localizedTitles.find("select option[value='false']").text(clear(template.settings.common.disable));
  }
  const extraLanguages = template.settings.general.extraLanguages;
  if (extraLanguages) {
    $('#achievement-languages-label').text(clear(extraLanguages.name));
    $('#achievement-languages-help').text(clear(extraLanguages.description));
    $('#achievement-languages-invalid').attr('data-template', clear(extraLanguages.invalid));
  }
  const translation = template.settings.general.translation;
  if (translation) {
    const card = $('#options-translation');
    const provider = $('#translation-provider').closest('li');
    const names = $('#translation-names').closest('li');
    $('#translation-title').text(clear(translation.title));
    provider.find('.left span').text(clear(translation.name));
    $('#translation-description').text(clear(translation.description));
    provider.find("option[value='off']").text(clear(template.settings.common.disable));
    provider.find("option[value='local']").text(clear(translation.local));
    names.find('.left span').text(clear(translation.names));
    names.find('.help').text(clear(translation.namesDescription));
    names.find("option[value='true']").text(clear(template.settings.common.enable));
    names.find("option[value='false']").text(clear(template.settings.common.disable));
    card.find('.translation-key label').text(clear(translation.key));
    card.find('.translation-get-key').text(clear(translation.getKey));
    // ui/translationSettings.js picks among these as the choice and the keys change.
    const texts = {};
    for (const name of ['noteLocal', 'noteDeepl', 'noteGemini', 'keyOk', 'keyLeft', 'keyRefused', 'keyUnreachable']) texts[name] = clear(translation[name]);
    card.data('texts', texts).trigger('translation:texts');
  }
  if (template.settings.general.startup) {
    const startup = $('#option_startWithWindows').closest('li');
    startup.find('.left span').text(clear(template.settings.general.startup.name));
    startup.find('.help').text(clear(template.settings.general.startup.description));
    startup.find("select option[value='true']").text(clear(template.settings.common.enable));
    startup.find("select option[value='false']").text(clear(template.settings.common.disable));
  }
  if (template.settings.general.tray) {
    $('#close-tray-settings-label').text(clear(template.settings.general.tray.name));
    $('#close-tray-settings-help').text(clear(template.settings.general.tray.description));
    $("#option_closeToTray option[value='true']").text(clear(template.settings.common.enable));
    $("#option_closeToTray option[value='false']").text(clear(template.settings.common.disable));
  }
  if (template.settings.general.playTray) {
    $('#play-tray-settings-label').text(clear(template.settings.general.playTray.name));
    $('#play-tray-settings-help').text(clear(template.settings.general.playTray.description));
    $("#option_minimizeToTrayOnPlay option[value='true']").text(clear(template.settings.common.enable));
    $("#option_minimizeToTrayOnPlay option[value='false']").text(clear(template.settings.common.disable));
  }
  if (template.settings.general.keepWindow) {
    $('#keep-window-settings-label').text(clear(template.settings.general.keepWindow.name));
    $('#keep-window-settings-help').text(clear(template.settings.general.keepWindow.description));
    $("#option_keepWindowInMemory option[value='true']").text(clear(template.settings.common.enable));
    $("#option_keepWindowInMemory option[value='false']").text(clear(template.settings.common.disable));
  }
  if (template.settings.general.onboarding) {
    $('#onboarding-settings-label').text(clear(template.settings.general.onboarding.name));
    $('#btn-onboarding-open span').text(clear(template.settings.general.onboarding.button));
    $('#onboarding-settings-help').text(clear(template.settings.general.onboarding.description));
  }
  if (template.settings.general.hardwareAccel) {
    $('#hwaccel-settings-label').text(clear(template.settings.general.hardwareAccel.name));
    $('#hwaccel-settings-help').text(clear(template.settings.general.hardwareAccel.description));
    $("#option_disableHardwareAccel option[value='true']").text(clear(template.settings.common.enable));
    $("#option_disableHardwareAccel option[value='false']").text(clear(template.settings.common.disable));
  }
  if (template.settings.general.controller) {
    const ctl = template.settings.general.controller;
    $('#controller-settings-title').text(clear(ctl.title));
    $('#controller-enabled-label').text(clear(ctl.enabled.name));
    $('#controller-enabled-help').text(clear(ctl.enabled.description));
    $("#option_controllerEnabled option[value='true']").text(clear(template.settings.common.enable));
    $("#option_controllerEnabled option[value='false']").text(clear(template.settings.common.disable));
    $('#controller-app-label').text(clear(ctl.appNavigation.name));
    $('#controller-app-help').text(clear(ctl.appNavigation.description));
    $("#option_controllerAppNavigation option[value='true']").text(clear(template.settings.common.enable));
    $("#option_controllerAppNavigation option[value='false']").text(clear(template.settings.common.disable));
    $('#controller-layout-label').text(clear(ctl.layout.name));
    $('#controller-layout-help').text(clear(ctl.layout.description));
    $("#option_controllerLayout option[value='auto']").text(clear(ctl.layout.auto));
    $('#controller-toggle-binding-label').text(clear(ctl.bindings.toggle));
    $('#controller-toggle-binding-help').text(clear(ctl.bindings.toggleDescription));
    $('#controller-ui-binding-label').text(clear(ctl.bindings.ui));
    $('#controller-ui-binding-help').text(clear(ctl.bindings.uiDescription));
    $('#controller-move-binding-label').text(clear(ctl.bindings.move));
    $('#controller-move-binding-help').text(clear(ctl.bindings.moveDescription));
    $('#controller-expand-binding-label').text(clear(ctl.bindings.expand));
    $('#controller-expand-binding-help').text(clear(ctl.bindings.expandDescription));
    if (ctl.bindings.none) $('.controller-binding-button[data-none]').attr('data-none', clear(ctl.bindings.none));
    $('#controller-focus-label').text(clear(ctl.priority.name));
    $('#controller-focus-help').text(clear(ctl.priority.description));
    $("#option_controllerFocusOverlay option[value='true']").text(clear(template.settings.common.enable));
    $("#option_controllerFocusOverlay option[value='false']").text(clear(template.settings.common.disable));
    $('#controller-pause-label').text(clear(ctl.escape.name));
    $('#controller-pause-help').text(clear(ctl.escape.description));
    $("#option_controllerSendEscape option[value='true']").text(clear(template.settings.common.enable));
    $("#option_controllerSendEscape option[value='false']").text(clear(template.settings.common.disable));
    $('#controller-backend-label').text(clear(ctl.backend.name));
    $('#controller-backend-help').text(clear(ctl.backend.description));
    $("#option_controllerBackend option[value='auto']").text(clear(ctl.backend.auto));
    if (ctl.backend.xinput) $("#option_controllerBackend option[value='xinput']").text(clear(ctl.backend.xinput));
    if (ctl.backend.gameinput) $("#option_controllerBackend option[value='gameinput']").text(clear(ctl.backend.gameinput));
  }
  // Appearance > Theme card: bound by id, so it shifts no nth-child binding.
  if (template.settings.general.squareCorners) {
    $('#square-corners-settings-label').text(clear(template.settings.general.squareCorners.name));
    $('#square-corners-settings-help').text(clear(template.settings.general.squareCorners.description));
    $("#option_squareCorners option[value='true']").text(clear(template.settings.common.enable));
    $("#option_squareCorners option[value='false']").text(clear(template.settings.common.disable));
  }
  if (template.settings.general.theme) {
    $('#theme-settings-label').text(clear(template.settings.general.theme.name));
    $('#theme-settings-help').text(clear(template.settings.general.theme.description));
    $('#appearance-title').text(clear(template.settings.general.theme.name));
    $('#theme-customizer-title').text(clear(template.settings.general.theme.customTitle));
    $('#theme-customizer-desc').text(clear(template.settings.general.theme.customDesc));
    $('#theme-customizer-reset span').text(clear(template.settings.general.theme.resetAll));
    // The name the user gives their own theme. The hint under the field is a `dialogs` slug, since
    // the same sentence is what an export refuses with; ui/settings.js writes it.
    $('#theme-customizer-name-label').text(clear(template.settings.general.theme.customName));
    $('#theme-customizer-name').attr('placeholder', clear(template.settings.general.theme.customNamePlaceholder));
    $('#btn-save-theme span').text(clear(template.settings.general.theme.saveTheme));
    // Theme names themselves are proper nouns and stay untranslated.
    const library = template.settings.general.theme.library;
    if (library) {
      $('#theme-library-title').text(clear(library.title));
      $('#theme-library-desc').text(clear(library.description));
      $('#btn-import-theme span').text(clear(library.import));
      $('#btn-export-theme span').text(clear(library.export));
      $('#btn-publish-theme span').text(clear(library.publish));
      $('#btn-open-theme-gallery span').text(clear(library.gallery));
      $('#btn-delete-theme span').text(clear(library.delete));
      $('#theme-preview-title').text(clear(library.previewTitle));
      $('#theme-preview-cancel span').text(clear(library.previewCancel));
      $('#theme-preview-apply span').text(clear(library.previewApply));
    }
  }
  if (template.settings.general.uninstallMenu) {
    $('#uninstall-settings-label').text(clear(template.settings.general.uninstallMenu.name));
    $('#uninstall-settings-help').text(clear(template.settings.general.uninstallMenu.description));
    $("#option_uninstallContextMenu option[value='true']").text(clear(template.settings.common.enable));
    $("#option_uninstallContextMenu option[value='false']").text(clear(template.settings.common.disable));
  }
  if (template.settings.general.autoUpdate) {
    $('#auto-update-settings-label').text(clear(template.settings.general.autoUpdate.name));
    $('#auto-update-settings-help').text(clear(template.settings.general.autoUpdate.description));
    $("#option_autoUpdate option[value='true']").text(clear(template.settings.common.enable));
    $("#option_autoUpdate option[value='false']").text(clear(template.settings.common.disable));
  }
  if (template.settings.general.updateChannel) {
    const channel = template.settings.general.updateChannel;
    $('#update-channel-settings-label').text(clear(channel.name));
    $('#update-channel-settings-help').text(clear(channel.description));
    $("#option_updateChannel option[value='stable']").text(clear(channel.stable));
    $("#option_updateChannel option[value='nightly']").text(clear(channel.nightly));
  }
  if (template.settings.general.showTrophies) {
    $('#trophies-settings-label').text(clear(template.settings.general.showTrophies.name));
    $('#trophies-settings-help').text(clear(template.settings.general.showTrophies.description));
    $("#option_showTrophies option[value='true']").text(clear(template.settings.common.enable));
    $("#option_showTrophies option[value='false']").text(clear(template.settings.common.disable));
  }
  if (template.settings.general.showLevel) {
    $('#level-settings-label').text(clear(template.settings.general.showLevel.name));
    $('#level-settings-help').text(clear(template.settings.general.showLevel.description));
    $("#option_showLevel option[value='true']").text(clear(template.settings.common.enable));
    $("#option_showLevel option[value='false']").text(clear(template.settings.common.disable));
  }
  if (template.settings.general.unlockRate) {
    $('#unlock-rate-settings-label').text(clear(template.settings.general.unlockRate.name));
    $('#unlock-rate-settings-help').text(clear(template.settings.general.unlockRate.description));
    $("#option_showUnlockRate option[value='true']").text(clear(template.settings.common.enable));
    $("#option_showUnlockRate option[value='false']").text(clear(template.settings.common.disable));
  }
  if (template.settings.general.rarityDisplay) {
    const rarity = template.settings.general.rarityDisplay;
    $('#rarity-mode-settings-label').text(clear(rarity.name));
    $('#rarity-mode-settings-help').text(clear(rarity.description));
    $("#option_rarityMode option[value='rare']").text(clear(rarity.rare));
    $("#option_rarityMode option[value='trophy']").text(clear(rarity.trophy));
    $('#trophy-gold-settings-label').text(clear(rarity.goldBelow.name));
    $('#trophy-gold-settings-help').text(clear(rarity.goldBelow.description));
    $('#trophy-silver-settings-label').text(clear(rarity.silverBelow.name));
    $('#trophy-silver-settings-help').text(clear(rarity.silverBelow.description));
    $('#rarity-thresholds-settings-label').text(clear(rarity.thresholds.name));
    $('#rarity-thresholds-settings-help').text(clear(rarity.thresholds.description));
    $("#rarityThresholdsChoice option[value='default']").text(clear(rarity.thresholds.default));
    $("#rarityThresholdsChoice option[value='custom']").text(clear(rarity.thresholds.custom));
    for (const [id, entry] of [['rare-gold', rarity.rareGoldMax], ['rare-silver', rarity.rareSilverMax], ['rare-max', rarity.rareMax]]) {
      $(`#${id}-settings-label`).text(clear(entry.name));
      $(`#${id}-settings-help`).text(clear(entry.description));
    }
  }
  // Library tiles card (Appearance tab) - bound by stable id, so it shifts no nth-child binding.
  if (template.settings.general.library) {
    const lib = template.settings.general.library;
    $('#library-tiles-title').text(clear(lib.title));
    $('#library-size-label').text(clear(lib.size.name));
    $('#library-size-help').text(clear(lib.size.description));
    $('#library-width-label').text(clear(lib.width.name));
    $('#library-width-help').text(clear(lib.width.description));
    $('#library-height-label').text(clear(lib.height.name));
    $('#library-height-help').text(clear(lib.height.description));
    $('#library-density-label').text(clear(lib.density.name));
    $('#library-density-help').text(clear(lib.density.description));
    const rows = [
      ['#library-title-label', '#library-title-help', '#option_libraryShowTitle', lib.showTitle],
      ['#library-progress-label', '#library-progress-help', '#option_libraryShowProgress', lib.showProgress],
      ['#library-emptyprogress-label', '#library-emptyprogress-help', '#option_libraryShowEmptyProgress', lib.showEmptyProgress],
      ['#library-source-label', '#library-source-help', '#option_libraryShowSource', lib.showSource],
      ['#library-health-label', '#library-health-help', '#option_libraryShowHealth', lib.showHealth],
      ['#library-ownership-label', '#library-ownership-help', '#option_libraryShowOwnership', lib.showOwnership],
      ['#library-achbutton-label', '#library-achbutton-help', '#option_libraryShowAchievementButton', lib.showAchievementButton],
      ['#library-configbutton-label', '#library-configbutton-help', '#option_libraryShowConfigButton', lib.showConfigButton],
      // The Play button row moved into this card; its strings stay where they always were in the
      // locale files (settings.general.playButton), so no locale had to be re-translated for the move.
      ['#play-button-settings-label', '#play-button-settings-help', '#option_showPlayButton', template.settings.general.playButton],
      ['#library-gamepage-label', '#library-gamepage-help', '#option_libraryGamePage', lib.gamePage, 'enable', 'disable'],
    ];
    // The two hover effects have a strength: Disabled, then the three levels (true is Normal).
    for (const [label, help, select, entry] of [
      ['#library-tilt-label', '#library-tilt-help', '#option_libraryTilt', lib.tilt],
      ['#library-ambient-label', '#library-ambient-help', '#option_libraryAmbient', lib.ambient],
    ]) {
      if (!entry) continue;
      $(label).text(clear(entry.name));
      $(help).text(clear(entry.description));
      $(`${select} option[value='false']`).text(clear(template.settings.common.disable));
      if (!lib.levels) continue;
      $(`${select} option[value='subtle']`).text(clear(lib.levels.subtle));
      $(`${select} option[value='true']`).text(clear(lib.levels.normal));
      $(`${select} option[value='strong']`).text(clear(lib.levels.strong));
    }
    for (const [label, help, select, entry, on = 'show', off = 'hide'] of rows) {
      // A locale bundled before one of these rows existed simply leaves that row's shipped English in
      // place, rather than blanking a label the user can see.
      if (!entry) continue;
      $(label).text(clear(entry.name));
      $(help).text(clear(entry.description));
      $(`${select} option[value='true']`).text(clear(template.settings.common[on]));
      $(`${select} option[value='false']`).text(clear(template.settings.common[off]));
    }
    if (lib.perfectGlow) {
      $('#library-perfect-label').text(clear(lib.perfectGlow.name));
      $('#library-perfect-help').text(clear(lib.perfectGlow.description));
      $("#option_libraryPerfectGlow option[value='all']").text(clear(lib.perfectGlow.all));
      $("#option_libraryPerfectGlow option[value='base']").text(clear(lib.perfectGlow.base));
      $("#option_libraryPerfectGlow option[value='off']").text(clear(template.settings.common.disable));
    }
    if (lib.playtime) {
      $('#library-playtime-label').text(clear(lib.playtime.name));
      $('#library-playtime-help').text(clear(lib.playtime.description));
      $("#option_libraryPlaytimeUnits option[value='auto']").text(clear(lib.playtime.auto));
      $("#option_libraryPlaytimeUnits option[value='hours']").text(clear(lib.playtime.hours));
      $("#option_libraryPlaytimeUnits option[value='seconds']").text(clear(lib.playtime.seconds));
    }
  }
  // Profile card (Appearance) - bound by stable id, so it shifts no nth-child binding.
  const band = template.settings.general.profileBand;
  if (band && band.compact) {
    $('#profile-band-title').text(clear(band.title));
    $('#profile-compact-label').text(clear(band.compact.name));
    $('#profile-compact-help').text(clear(band.compact.description));
    $("#option_profileCompact option[value='false']").text(clear(band.compact.full));
    $("#option_profileCompact option[value='true']").text(clear(band.compact.compact));
  }
  if (band && band.countAll) {
    $('#profile-count-all-label').text(clear(band.countAll.name));
    $('#profile-count-all-help').text(clear(band.countAll.description));
    $("#option_profileCountAllGames option[value='true']").text(clear(template.settings.common.enable));
    $("#option_profileCountAllGames option[value='false']").text(clear(template.settings.common.disable));
  }
  if (band && band.collectionPath) {
    $('#collection-path-label').text(clear(band.collectionPath.name));
    $('#collection-path-help').text(clear(band.collectionPath.description));
    $("#option_showCollectionPath option[value='true']").text(clear(template.settings.common.enable));
    $("#option_showCollectionPath option[value='false']").text(clear(template.settings.common.disable));
  }
  $('#general-options-title').text(clear(template.settings.general.sectionTitle));
  $('#general-app-title').text(clear(template.settings.general.appSectionTitle));
  $('#general-trophies-title').text(clear(template.settings.general.trophySectionTitle));

  // Emulator setup section (own settings tab) - bound by stable id, not nth-child.
  if (template.settings.emulator) {
    const emu = template.settings.emulator;
    if (emu.coreTitle) $('#emulator-nav-label').text(clear(emu.coreTitle));
    if (emu.sectionTitle) $('#emulator-options-title').text(clear(emu.sectionTitle));
    if (emu.intro) $('#emulator-options-intro').text(clear(emu.intro));
    if (emu.coreTitle) $('#emulator-core-title').text(clear(emu.coreTitle));
    if (emu.advancedTitle) $('#emulator-advanced-title').text(clear(emu.advancedTitle));
    if (emu.loginTitle) $('#emulator-login-title').text(clear(emu.loginTitle));
    if (emu.loginDesc) $('#emulator-login-desc').text(clear(emu.loginDesc));
    if (emu.loginUser) $('#emulator-login-user-label').text(clear(emu.loginUser));
    if (emu.loginPass) $('#emulator-login-pass-label').text(clear(emu.loginPass));
    if (emu.loginTest) $('#emulator-login-test-label').text(clear(emu.loginTest));
    if (emu.loginTestHint) $('#emulator-login-test-hint').text(clear(emu.loginTestHint));
    if (emu.loginPlaceholder) $('#emulator-login-user').attr('placeholder', clear(emu.loginPlaceholder));
    // Emulator identity card (issue #123).
    const identity = emu.identity;
    if (identity) {
      $('#emulator-identity-title').text(clear(identity.title));
      $('#emulator-identity-desc').text(clear(identity.desc));
      $('#emulator-identity-name-label').text(clear(identity.name));
      $('#emulator-identity-steamid-label').text(clear(identity.steamId));
      if (identity.random) $('#emulator-identity-steamid-random').attr({ title: clear(identity.random), 'aria-label': clear(identity.random) });
      $('#emulator-identity-switch').text(clear(identity.switchNote));
      $('#emulator-identity-saves-label').text(clear(identity.saves));
      $('#emulator-identity-saves-pick span').text(clear(identity.choose));
      $('#emulator-identity-saves-reset span').text(clear(identity.reset));
      $('#emulator-identity-saves-help').text(clear(identity.savesHelp));
    }
    if (emu.uplay) {
      const uplay = emu.uplay;
      if (uplay.title) $('#uplay-r2-nav-label, #uplay-r2-options-title').text(clear(uplay.title));
      if (uplay.repairHelp) $('#uplay-r2-options-intro').text(clear(uplay.repairHelp));
      if (emu.nav) $('#uplay-r2-auto-title').text(clear(emu.nav));
      if (uplay.packageLabel) $('#uplay-r2-settings-title').text(clear(uplay.packageLabel));
      if (uplay.packageLabel) $('#uplay-r2-package-label').text(clear(uplay.packageLabel));
      if (uplay.packageHelp) $('#uplay-r2-package-help').text(clear(uplay.packageHelp));
      if (uplay.checking) $('#uplay-r2-package-status-text').text(clear(uplay.checking));
      if (uplay.verify) $('#verify-uplay-r2-package-label').text(clear(uplay.verify));
      if (uplay.import) $('#import-uplay-r2-loaders-label').text(clear(uplay.import));
      if (uplay.restore) $('#restore-uplay-r2-loaders-label').text(clear(uplay.restore));
      if (uplay.repair) $('#repair-all-uplay-r2-row-label').text(clear(uplay.repair));
      // The row already says which games are repaired; the button beside it only needs the verb,
      // or the long sentence wraps onto two lines inside a fixed-width action column.
      if (uplay.repairConfirm) $('#repair-all-uplay-r2-label').text(clear(uplay.repairConfirm));
    }
    if (emu.gbe) {
      const gbe = emu.gbe;
      if (gbe.label) $('#gbe-dll-title, #gbe-dll-label').text(clear(gbe.label));
      if (gbe.help) $('#gbe-dll-help').text(clear(gbe.help));
      if (gbe.import) $('#import-gbe-dll-label').text(clear(gbe.import));
      if (gbe.restore) $('#restore-gbe-dll-label').text(clear(gbe.restore));
    }
    const bindEmuRow = (id, t) => {
      if (!t) return;
      const li = $('#' + id).closest('li');
      if (t.name) li.find('.left span').text(clear(t.name));
      if (t.description) li.find('.help').text(clear(t.description));
      if (t.value) for (const v in t.value) li.find("select option[value='" + v + "']").text(clear(t.value[v]));
    };
    bindEmuRow('option_autoApplyNewGames', emu.autoApply);
    bindEmuRow('option_autoApplyNewGamesUplay', emu.autoApply);
    // The tab's intro already says what a repair changes: this row says what it does on its own.
    if (emu.uplay && emu.uplay.autoApplyHelp) {
      $('#option_autoApplyNewGamesUplay').closest('li').find('.help').text(clear(emu.uplay.autoApplyHelp));
    }
    // The loader's own diagnostic log. It is the only record of which objective a game asked to
    // unlock, which is what Diagnose reads to explain a setup that records nothing.
    bindEmuRow('option_uplayLogging', emu.uplay && emu.uplay.logging);
    $("#option_uplayLogging option[value='true']").text(clear(template.settings.common.enable));
    $("#option_uplayLogging option[value='false']").text(clear(template.settings.common.disable));
    bindEmuRow('option_uplayProxy', emu.uplay && emu.uplay.proxy);
    $("#option_uplayProxy option[value='true']").text(clear(template.settings.common.enable));
    $("#option_uplayProxy option[value='false']").text(clear(template.settings.common.disable));
    bindEmuRow('option_autoApplyMode', emu.autoApplyMode);
    bindEmuRow('option_manageDlc', emu.manageDlc);
    bindEmuRow('option_stampIdentity', emu.stampIdentity);
    bindEmuRow('option_steamSettingsMode', emu.steamSettings);
    bindEmuRow('option_login', emu.login);
    bindEmuRow('option_steamlessAutoUnpack', emu.steamless);
    bindEmuRow('option_steamlessExperimental', emu.steamlessExp);
    bindEmuRow('option_autoApplyCrackFix', emu.crackFix);
    bindEmuRow('option_apiCheckBypass', emu.apiCheckBypass);
    bindEmuRow('option_checkUpdates', emu.checkUpdates);
    bindEmuRow('option_goldbergDownloadIcons', emu.goldbergIcons);
  }

  // Help & tips section: static help, bound by stable ids so settings rows can move safely.
  if (template.settings.help) {
    const help = template.settings.help;
    // .text() already escapes; stripTags would eat placeholders such as <userData>.
    const bindHelpText = (id, value) => {
      if (value) $('#' + id).text(String(value));
    };
    const bindHelpList = (id, items) => {
      if (!Array.isArray(items)) return;
      const list = $('#' + id);
      if (!list.length) return;
      list.empty();
      items.forEach((item) => $('<li>').text(item ? String(item) : '').appendTo(list));
    };
    bindHelpText('help-nav-label', help.nav);
    if (template.settings.whatsNew) bindHelpText('whats-new-nav-label', template.settings.whatsNew.nav);
    if (template.settings.accounts) {
      bindHelpText('accounts-nav-label', template.settings.accounts.nav);
      bindHelpText('accounts-intro', template.settings.accounts.intro);
    }
    bindHelpText('help-title', help.title);
    bindHelpText('help-intro', help.intro);
    bindHelpText('help-setup-title', help.setupTitle);
    bindHelpText('help-topics-title', help.topicsTitle);
    bindHelpText('help-no-results', help.noResults);
    const helpSearchPlaceholder = clear(help.searchPlaceholder);
    if (helpSearchPlaceholder) {
      $('#help-search-input').attr('placeholder', helpSearchPlaceholder).attr('aria-label', helpSearchPlaceholder);
    }
    const helpSearchClear = clear(template.settings.search && template.settings.search.clear);
    if (helpSearchClear) $('#help-search-clear').attr('title', helpSearchClear).attr('aria-label', helpSearchClear);
    // The online-help row. Its addresses come from app/util/links.js; only the labels are here.
    if (help.links) {
      bindHelpText('help-links-title', help.links.title);
      bindHelpText('help-link-docs', help.links.documentation);
      bindHelpText('help-link-faq', help.links.faq);
      bindHelpText('help-link-troubleshooting', help.troubleshootTitle);
      bindHelpText('help-link-issues', help.links.issues);
      bindHelpText('help-link-download', help.links.download);
      bindHelpText('help-link-forum', help.links.forum);
    }
    if (help.groups) {
      bindHelpText('help-group-start', help.groups.start);
      bindHelpText('help-group-problems', help.groups.problems);
      bindHelpText('help-group-emulators', help.groups.emulators);
      bindHelpText('help-group-personalize', help.groups.personalize);
    }
    bindHelpText('help-quick-title', help.quickTitle);
    bindHelpText('help-library-title', help.libraryTitle);
    bindHelpText('help-presets-title', help.presetsTitle);
    bindHelpText('help-souvenirs-title', help.souvenirsTitle);
    // The notification topic borrows the settings tab's own name, so both say the same word.
    bindHelpText('help-notif-title', template.settings.sideMenu && template.settings.sideMenu.notification);
    bindHelpText('help-gamehealth-title', help.gameHealthTitle);
    bindHelpText('help-steam-title', (template.settings.emulator && template.settings.emulator.nav) || help.steamTitle);
    bindHelpText('help-uplay-title', template.settings.emulator && template.settings.emulator.uplay && template.settings.emulator.uplay.title);
    bindHelpText('help-emulator-title', help.emulatorTitle);
    bindHelpText('help-sources-title', help.sourcesTitle);
    bindHelpText('help-controller-title', help.controllerTitle);
    bindHelpText('help-overlay-title', help.overlayTitle);
    bindHelpText('help-stream-title', help.streamTitle);
    bindHelpText('help-themes-title', help.themesTitle);
    bindHelpText('help-shortcuts-title', help.shortcutsTitle);
    bindHelpText('help-tips-title', help.tipsTitle);
    bindHelpText('help-troubleshoot-title', help.troubleshootTitle);
    bindHelpList('help-quick-list', help.quick);
    bindHelpList('help-library-list', help.library);
    bindHelpList('help-presets-list', help.presets);
    bindHelpList('help-souvenirs-list', help.souvenirs);
    bindHelpList('help-notif-list', help.notifications);
    bindHelpList('help-gamehealth-list', help.gameHealth);
    bindHelpList('help-stream-list', help.stream);
    bindHelpList('help-steam-list', help.steam);
    const uplayHelp = template.settings.emulator && template.settings.emulator.uplay;
    bindHelpList(
      'help-uplay-list',
      uplayHelp
        ? [
            uplayHelp.packageHelp,
            [uplayHelp.import, uplayHelp.restore].filter(Boolean).join(' / '),
            uplayHelp.repairHelp,
            uplayHelp.proxyHelp,
          ].filter(Boolean)
        : []
    );
    bindHelpList('help-emulator-list', help.emulators);
    bindHelpList('help-sources-list', help.sources);
    bindHelpList('help-controller-list', help.controller);
    bindHelpList('help-overlay-list', help.overlay);
    bindHelpList('help-themes-list', help.themes);
    bindHelpList('help-shortcuts-list', help.shortcuts);
    bindHelpList('help-tips-list', help.tips);
    bindHelpList('help-troubleshoot-list', help.troubleshoot);
  }

  selector = $('#options-notify-common');
  selector.prev('.title').find('span').text(clear(template.settings.notification.title.common));
  selector.find('li:nth-child(1) .left span').text(clear(template.settings.notification.option.notification.name));
  selector.find("li:nth-child(1) .right select option[value='true']").text(clear(template.settings.common.enable));
  selector.find("li:nth-child(1) .right select option[value='false']").text(clear(template.settings.common.disable));
  selector.find('li:nth-child(1) .help').text(clear(template.settings.notification.option.notification.description));
  selector.find('li:nth-child(2) .left span').text(clear(template.settings.notification.option.rumble.name));
  selector.find("li:nth-child(2) .right select option[value='true']").text(clear(template.settings.common.enable));
  selector.find("li:nth-child(2) .right select option[value='false']").text(clear(template.settings.common.disable));
  selector.find('li:nth-child(2) .help').text(clear(template.settings.notification.option.rumble.description));
  selector.find('li:nth-child(3) .left span').text(clear(template.settings.notification.option.notifyOnProgress.name));
  selector.find("li:nth-child(3) .right select option[value='true']").text(clear(template.settings.common.enable));
  selector.find("li:nth-child(3) .right select option[value='false']").text(clear(template.settings.common.disable));
  selector.find('li:nth-child(3) .help').text(clear(template.settings.notification.option.notifyOnProgress.description));
  selector.find('li:nth-child(4) .left span').text(clear(template.settings.notification.option.playtime.name));
  selector.find("li:nth-child(4) .right select option[value='true']").text(clear(template.settings.common.enable));
  selector.find("li:nth-child(4) .right select option[value='false']").text(clear(template.settings.common.disable));
  selector.find('li:nth-child(4) .help').text(clear(template.settings.notification.option.playtime.description));
  selector.find('li:nth-child(5) .left span').text(clear(template.settings.notification.option.platinum.name));
  selector.find("li:nth-child(5) .right select option[value='true']").text(clear(template.settings.common.enable));
  selector.find("li:nth-child(5) .right select option[value='false']").text(clear(template.settings.common.disable));
  selector.find('li:nth-child(5) .help').text(clear(template.settings.notification.option.platinum.description));
  selector.find('li:nth-child(6) .left span').text(clear(template.settings.notification.option.groupToast.name));
  selector.find("li:nth-child(6) .right select option[value='true']").text(clear(template.settings.common.enable));
  selector.find("li:nth-child(6) .right select option[value='false']").text(clear(template.settings.common.disable));
  selector.find('li:nth-child(6) .help').text(clear(template.settings.notification.option.groupToast.description));
  // Appended after groupToast, which was the last row: inserting anywhere else would shift every
  // nth-child binding above and relabel its neighbours.
  selector.find('li:nth-child(7) .left span').text(clear(template.settings.notification.option.urgent.name));
  selector.find("li:nth-child(7) .right select option[value='true']").text(clear(template.settings.common.enable));
  selector.find("li:nth-child(7) .right select option[value='false']").text(clear(template.settings.common.disable));
  selector.find('li:nth-child(7) .help').text(clear(template.settings.notification.option.urgent.description));
  selector.find('li:nth-child(8) .left span').text(clear(template.settings.notification.option.steamClient.name));
  selector.find("li:nth-child(8) .right select option[value='true']").text(clear(template.settings.common.enable));
  selector.find("li:nth-child(8) .right select option[value='false']").text(clear(template.settings.common.disable));
  selector.find('li:nth-child(8) .help').text(clear(template.settings.notification.option.steamClient.description));
  // Appended after steamClient for the same reason as urgent above.
  selector.find('li:nth-child(9) .left span').text(clear(template.settings.notification.option.progressStep.name));
  selector.find("li:nth-child(9) .right select option[value='0']").text(clear(template.settings.notification.option.progressStep.every));
  for (const percent of ['10', '25', '50']) {
    selector
      .find(`li:nth-child(9) .right select option[value='${percent}']`)
      .text(clear(template.settings.notification.option.progressStep.percent).replace('{percent}', percent));
  }
  selector.find('li:nth-child(9) .help').text(clear(template.settings.notification.option.progressStep.description));
  // Bound by id, so a row added later never relabels it. Its two choices say the same as the library halo's.
  {
    const text = template.settings.notification.option.platinumScope;
    const perfect = template.settings.general && template.settings.general.library && template.settings.general.library.perfectGlow;
    const row = $('#option_platinumScope').closest('li');
    if (text) {
      row.find('.left span').text(clear(text.name));
      row.find('.help').text(clear(text.description));
    }
    if (perfect) {
      row.find("select option[value='base']").text(clear(perfect.base));
      row.find("select option[value='all']").text(clear(perfect.all));
    }
  }
  // Bound by id too.
  {
    const text = template.settings.notification.option.trophyPictures;
    const row = $('#option_trophyPictures').closest('li');
    row.find('.left span').text(clear(text.name));
    row.find('.help').text(clear(text.description));
    row.find("select option[value='true']").text(clear(template.settings.common.enable));
    row.find("select option[value='false']").text(clear(template.settings.common.disable));
  }
  selector = $('#options-notify-transport');
  selector.prev('.title').find('span').text(clear(template.settings.notification.title.transport));
  selector.find("li:nth-child(1) .right select option[value='true']").text(clear(template.settings.common.enable));
  selector.find("li:nth-child(1) .right select option[value='false']").text(clear(template.settings.common.disable));
  selector.find('li:nth-child(1) .left span').text(clear(template.settings.notification.option.useWS.name));
  selector.find('li:nth-child(1) .help').text(clear(template.settings.notification.option.useWS.description));
  // The extension rows come after the websocket one and are bound by id, so a new row never shifts them.
  for (const [id, key] of [['option_updateMillennium', 'updateMillennium'], ['option_updatePlaynite', 'updatePlaynite']]) {
    const text = template.settings.notification.option[key];
    const row = $('#' + id).closest('li');
    if (!text) continue;
    row.find('select option[value="true"]').text(clear(template.settings.common.enable));
    row.find('select option[value="false"]').text(clear(template.settings.common.disable));
    row.find('.left span').text(clear(text.name));
    row.find('.help').text(clear(text.description));
  }
  selector = $('#options-notify-test');
  selector.prev('.title').find('span').text(clear(template.settings.notification.title.test));
  $('#notify-test-hint').text(clear(template.settings.notification.testHint));
  $('#notify_test span').text(clear(template.settings.notification.test.achievement));
  if (template.settings.notification.test.rare) {
    $('#notify_rare_test span').text(clear(template.settings.notification.test.rare));
  }
  $('#notify_progress_test span').text(clear(template.settings.notification.test.progress));
  $('#notify_playtime_test span').text(clear(template.settings.notification.test.playtime));
  $('#notify_platinum_test span').text(clear(template.settings.notification.test.platinum));
  // Overlay (in-game) notification section - bound by stable ids to avoid nth-child fragility.
  {
    // The popup settings are split into cards; a locale without the card titles keeps the old heading.
    const titles = template.settings.notification.title;
    const opt = template.settings.notification.option;
    $('#overlay-notify-title').text(clear(titles.overlayDisplay || titles.overlay));
    $('#overlay-progress-title').text(clear(titles.overlayProgress || opt.overlayProgressPosition));
    $('#overlay-sounds-title').text(clear(titles.overlaySounds || opt.overlaySound));
    $('#overlay-emulators-title').text(clear(titles.overlayEmulators || ''));
    $('#overlay-obs-title').text(clear(titles.overlayObs || opt.obsSource.name));
    $('#overlay-emulators-desc').text(clear(opt.overlayEmulatorsDesc || ''));
    $('#lbl-emuPresetColumn').text(clear(opt.overlayPreset));
    $('#lbl-emuSoundColumn').text(clear(opt.overlaySound));
    $('#lbl-overlayPresetXenia').text(clear(opt.emuRowXbox360));
    $('#lbl-overlayPresetRpcs3').text(clear(opt.emuRowPs3));
    $('#lbl-overlayPresetShadps4').text(clear(opt.emuRowPs4));
    $('#lbl-overlayPresetKytyps5').text(clear(opt.emuRowPs5));
    // The playtime card. Its empty boxes show the default words, which the Watchdog's strings hold.
    const playtime = opt.playtimePopups;
    if (playtime) {
      $('#overlay-playtime-title').text(clear(titles.overlayPlaytime || ''));
      $('#lbl-overlayPresetPlaytimeLaunch').text(clear(playtime.presetLaunch));
      $('#lbl-overlayPresetPlaytimeEnd').text(clear(playtime.presetEnd));
      $('#lbl-overlayPresetPlaytimeEnd').closest('li').find('.help').text(clear(playtime.presetDesc));
      $('#option_overlayPresetPlaytimeLaunch, #option_overlayPresetPlaytimeEnd').attr('data-lang-same', clear(opt.progressSameAsUnlocks));
      $("#option_overlayPresetPlaytimeLaunch option[value=''], #option_overlayPresetPlaytimeEnd option[value='']").text(clear(opt.progressSameAsUnlocks));
      $('#lbl-playtimeLaunch').text(clear(playtime.launch));
      $('#lbl-playtimeEnd').text(clear(playtime.end));
      $('#option_playtimeLaunchTitle, #option_playtimeEndTitle').attr('aria-label', clear(playtime.titleField));
      $('#option_playtimeLaunchText, #option_playtimeEndText').attr('aria-label', clear(playtime.textField));
      $('#option_playtimeLaunchText').attr('placeholder', clear((template.watchdog && template.watchdog.trackingPlaytime) || ''));
      $('#option_playtimeEndText').attr('placeholder', clear((template.watchdog && template.watchdog.playedFor) || ''));
      $('#playtime-text-help').text(clear(playtime.help));
    }
    // Linux delivery routes, one per profile; the emulator rows share their labels with the card above.
    const route = opt.linuxRoute;
    if (route) {
      $('#notify-routes-title').text(clear(titles.linuxRoutes || ''));
      $('#notify-routes-desc').text(clear(route.description));
      const labels = { main: route.main, rare: route.rare, platinum: route.platinum, xenia: opt.emuRowXbox360, rpcs3: opt.emuRowPs3, shadps4: opt.emuRowPs4, kytyps5: opt.emuRowPs5, progress: route.progress, playtime: route.playtime };
      for (const [profile, label] of Object.entries(labels)) $(`#lbl-route-${profile}`).text(clear(label));
      for (const value of ['auto', 'popup', 'decky', 'system']) $(`#options-notify-routes option[value='${value}']`).text(clear(route.value[value]));
    }
    // Linux: the Decky toast card, bound by id; its words are shared with the overlay and the routes.
    const decky = opt.deckyToast;
    const overlayText = template.overlay || {};
    if (decky && route) {
      $('#notify-decky-title').text(clear(route.value.decky));
      $('#notify-decky-desc').text(clear(decky.description));
      $('#lbl-deckyAccent').text(clear(overlayText.settingsTheme));
      $('#lbl-deckyRarity').text(clear(overlayText.settingsShowRarity));
      $('#lbl-deckyProgressBar').text(clear(overlayText.settingsShowProgress));
      $('#lbl-deckyDuration').text(clear(opt.overlayDuration));
      const accents = { default: decky.accentDefault, blue: overlayText.accentSteamBlue, emerald: overlayText.accentEmerald, gold: overlayText.accentGold, magenta: overlayText.accentMagenta, orange: overlayText.accentOrange };
      for (const [value, label] of Object.entries(accents)) $(`#option_deckyAccent option[value='${value}']`).text(clear(label));
      $("#option_deckyRarity option[value='true'], #option_deckyProgressBar option[value='true']").text(clear(template.settings.common.show));
      $("#option_deckyRarity option[value='false'], #option_deckyProgressBar option[value='false']").text(clear(template.settings.common.hide));
    }
  }
  $('#lbl-notifMode').text(clear(template.settings.notification.option.mode.name));
  $("#option_notifMode option[value='auto']").text(clear(template.settings.notification.option.mode.value.auto));
  $("#option_notifMode option[value='toast']").text(clear(template.settings.notification.option.mode.value.toast));
  $("#option_notifMode option[value='overlay']").text(clear(template.settings.notification.option.mode.value.overlay));
  $("#option_notifMode option[value='both']").text(clear(template.settings.notification.option.mode.value.both));
  $('#lbl-overlayPreset').text(clear(template.settings.notification.option.overlayPreset));
  if (template.settings.notification.option.presetSameAsMain) {
    const opt = template.settings.notification.option;
    // "Same as main" is dynamic (the dropdowns are (re)populated async) - expose it as a data attr
    // and refresh the '' option if it is already there.
    const emulatorSelects = [
      '#option_overlayPresetXenia',
      '#option_overlayPresetRpcs3',
      '#option_overlayPresetShadps4',
      '#option_overlayPresetKytyps5',
      '#option_overlaySoundXenia',
      '#option_overlaySoundRpcs3',
      '#option_overlaySoundShadps4',
      '#option_overlaySoundKytyps5',
    ];
    $(emulatorSelects.join(', ')).attr('data-lang-same', clear(opt.presetSameAsMain));
    $(emulatorSelects.map((id) => `${id} option[value='']`).join(', ')).text(clear(opt.presetSameAsMain));
  }
  $('#lbl-overlayPosition').text(clear(template.settings.notification.option.overlayPosition));
  $('#lbl-overlayScale').text(clear(template.settings.notification.option.overlayScale));
  $('#lbl-overlayProgressPosition').text(clear(template.settings.notification.option.overlayProgressPosition));
  $('#lbl-overlayProgressPosition').closest('li').find('.help').text(clear(template.settings.notification.option.overlayProgressPositionDesc));
  $('#lbl-overlayProgressScale').text(clear(template.settings.notification.option.overlayProgressScale));
  $('#lbl-overlayProgressScale').closest('li').find('.help').text(clear(template.settings.notification.option.overlayProgressScaleDesc));
  $("#option_overlayProgressPosition option[value=''], #option_overlayProgressScale option[value='']").text(
    clear(template.settings.notification.option.progressSameAsUnlocks)
  );
  $('#lbl-overlaySound').text(clear(template.settings.notification.option.overlaySound));
  // 'Random' is an entry in the sound dropdown now, not a row of its own. Same string, and it is
  // exposed as a data attribute because the list is rebuilt asynchronously.
  $('#option_overlaySound').attr('data-lang-random', clear(template.settings.notification.option.overlayRandomSound));
  $('#option_overlaySound option[value="__random__"]').text(clear(template.settings.notification.option.overlayRandomSound));
  $('#lbl-overlaySoundRare').text(clear(template.settings.notification.option.overlaySoundRare));
  $('#lbl-overlaySoundRare').closest('li').find('.help').text(clear(template.settings.notification.option.overlaySoundRareDesc));
  $('#lbl-overlaySoundPlatinum').text(clear(template.settings.notification.option.overlaySoundPlatinum));
  $('#lbl-overlaySoundPlatinum').closest('li').find('.help').text(clear(template.settings.notification.option.overlaySoundPlatinumDesc));
  $('#lbl-overlaySoundProgress').text(clear(template.settings.notification.option.overlaySoundProgress));
  $('#lbl-overlaySoundProgress').closest('li').find('.help').text(clear(template.settings.notification.option.overlaySoundProgressDesc));
  // "Same as unlocks" is the first entry of a list rebuilt asynchronously, hence the data attribute.
  $('#option_overlaySoundRare, #option_overlaySoundPlatinum, #option_overlaySoundProgress').attr(
    'data-lang-same',
    clear(template.settings.notification.option.progressSameAsUnlocks)
  );
  $("#option_overlaySoundRare option[value=''], #option_overlaySoundPlatinum option[value=''], #option_overlaySoundProgress option[value='']").text(
    clear(template.settings.notification.option.progressSameAsUnlocks)
  );
  $('#lbl-overlayVolume').text(clear(template.settings.notification.option.overlayVolume));
  // Per-kind volumes: '' follows the Volume row; the narrow emulator column names it in one word.
  {
    const opt = template.settings.notification.option;
    for (const kind of ['Rare', 'Platinum', 'Progress']) {
      $(`#lbl-overlayVolume${kind}`).text(clear(opt[`overlayVolume${kind}`]));
      $(`#lbl-overlayVolume${kind}`).closest('li').find('.help').text(clear(opt.overlayVolumeKindDesc));
    }
    $(".tier-volume option[value='']").text(clear(opt.progressSameAsUnlocks));
    $(".emulator-volume option[value='']").text(clear(opt.overlayVolumeMain));
    $('#lbl-emuVolumeColumn').text(clear(opt.overlayVolume));
  }
  // The OBS browser source row, last in the same list and bound the same way.
  $('#lbl-obsSource').text(clear(template.settings.notification.option.obsSource.name));
  // Both wordings live on the element: the button swaps to the second one for a moment after a
  // successful copy, and has to be able to swap back in the same language.
  $('#lbl-obsSourceCopy')
    .text(clear(template.settings.notification.option.obsSource.copy))
    .attr('data-lang-copy', clear(template.settings.notification.option.obsSource.copy))
    .attr('data-lang-copied', clear(template.settings.notification.option.obsSource.copied));
  $('#lbl-obsSourcePreview').text(clear(template.settings.notification.option.obsSource.preview));
  $('#obs-source-help').text(clear(template.settings.notification.option.obsSource.description));
  $('#lbl-overlayDuration').text(clear(template.settings.notification.option.overlayDuration));
  if (template.settings.notification.option.overlaySoundImport) {
    $('#btn-import-sound').attr('title', clear(template.settings.notification.option.overlaySoundImport));
  }
  if (template.settings.notification.option.overlaySoundDelete) {
    $('#btn-delete-sound').attr('title', clear(template.settings.notification.option.overlaySoundDelete));
  }
  $('#lbl-notifMode').closest('li').find('.help').text(clear(template.settings.notification.option.mode.description));
  $('#lbl-overlayPreset').closest('li').find('.help').text(clear(template.settings.notification.option.overlayPresetDesc));
  $('#lbl-overlayPosition').closest('li').find('.help').text(clear(template.settings.notification.option.overlayPositionDesc));
  $('#lbl-overlaySound').closest('li').find('.help').text(clear(template.settings.notification.option.overlaySoundDesc));
  $('#lbl-overlayScale').closest('li').find('.help').text(clear(template.settings.notification.option.overlayScaleDesc));
  $('#lbl-overlayEdgeGap').text(clear(template.settings.notification.option.overlayEdgeGap));
  $('#lbl-overlayEdgeGap').closest('li').find('.help').text(clear(template.settings.notification.option.overlayEdgeGapDesc));
  $('#lbl-overlayOpacity').text(clear(template.settings.notification.option.overlayOpacity));
  $('#lbl-overlayOpacity').closest('li').find('.help').text(clear(template.settings.notification.option.overlayOpacityDesc));
  $('#lbl-overlayVolume').closest('li').find('.help').text(clear(template.settings.notification.option.overlayVolumeDesc));
  $('#lbl-overlayDuration').closest('li').find('.help').text(clear(template.settings.notification.option.overlayDurationDesc));
  $("#option_overlayDuration option[value='auto']").text(clear(template.settings.notification.option.overlayDurationAuto));
  $('#lbl-overlayExpand').text(clear(template.settings.notification.option.overlayExpand));
  $('#help-overlayExpand').text(clear(template.settings.notification.option.overlayExpandDesc));
  $("#option_overlayExpand option[value='true']").text(clear(template.settings.common.enable));
  $("#option_overlayExpand option[value='false']").text(clear(template.settings.common.disable));
  $('#lbl-overlayExpandHotkey').text(clear(template.settings.notification.option.overlayExpandHotkey));
  $('#help-overlayExpandHotkey').text(clear(template.settings.notification.option.overlayExpandHotkeyDesc));
  {
    // The enlarged card's rows, bound by id like the two above.
    const opt = template.settings.notification.option;
    for (const name of ['Style', 'Size', 'Blocks', 'Accent', 'Opacity', 'Animation']) {
      $('#lbl-overlayExpand' + name).text(clear(opt['overlayExpand' + name]));
      $('#help-overlayExpand' + name).text(clear(opt['overlayExpand' + name + 'Desc']));
    }
    $("#option_overlayExpandStyle option[value='compact']").text(clear(opt.overlayExpandStyleCompact));
    $("#option_overlayExpandStyle option[value='preset']").text(clear(opt.overlayExpandStylePreset));
    for (const size of ['S', 'M', 'L']) $(`#option_overlayExpandSize option[value='${size.toLowerCase()}']`).text(clear(opt['overlayExpandSize' + size]));
    for (const block of ['Description', 'Progress', 'Rarity', 'Keys']) $('#lbl-expandBlock' + block).text(clear(opt['overlayExpandBlock' + block]));
    $("#option_overlayExpandAnimation option[value='true']").text(clear(template.settings.common.enable));
    $("#option_overlayExpandAnimation option[value='false']").text(clear(template.settings.common.disable));
    $('#btn-expand-accent-reset').attr({ title: clear(opt.overlayExpandAccentReset), 'aria-label': clear(opt.overlayExpandAccentReset) });
    $('#btn-expand-preview').attr({ title: clear(opt.overlayExpandPreview), 'aria-label': clear(opt.overlayExpandPreview) });
  }
  if (template.settings.notification.option.souvenirTitle) {
    const opt = template.settings.notification.option;
    $('#souvenir-notify-title').text(clear(opt.souvenirTitle));
    $('#lbl-souvenirScreenshot').text(clear(opt.souvenirScreenshot));
    $('#lbl-souvenirScreenshot').closest('li').find('.help').text(clear(opt.souvenirScreenshotDesc));
    $("#option_souvenirScreenshot option[value='true']").text(clear(template.settings.common.enable));
    $("#option_souvenirScreenshot option[value='false']").text(clear(template.settings.common.disable));
    for (const id of ['screenshotTiers', 'clipTiers']) {
      $(`#lbl-${id}`).text(clear(opt.captureTiers)).closest('li').find('.help').text(clear(opt.captureTiersDesc));
      const tierNames = { common: 'normal', bronze: 'bronze', silver: 'silver', gold: 'gold', platinum: 'completion' };
      for (const [tier, key] of Object.entries(tierNames)) $(`#${id} [data-tier="${tier}"]`).text(clear(opt.designer.preview[key]));
    }
    $('#capture-storage-title').text(clear(opt.captureStorage));
    $('#lbl-captureSizeWarn').text(clear(opt.captureSizeWarn)).closest('li').find('.help').text(clear(opt.captureSizeWarnDesc));
    $('#option_captureSizeWarn option').each(function () {
      $(this).text(this.value === '0' ? clear(template.settings.common.disable) : clear(opt.captureSizeValue).replace('{size}', this.value));
    });
    $('#lbl-souvenirHdr').text(clear(opt.souvenirHdr));
    $('#lbl-souvenirHdr').closest('li').find('.help').text(clear(opt.souvenirHdrDesc));
    $("#option_souvenirHdr option[value='auto']").text(clear(opt.souvenirHdrAuto));
    $("#option_souvenirHdr option[value='off']").text(clear(opt.souvenirHdrOff));
    $('#lbl-souvenirDir').text(clear(opt.souvenirDir));
    $('#souvenir-dir-help').text(String(opt.souvenirDirHelp || ''));
    $('#souvenir-open-label').text(clear(opt.souvenirOpenDir));
    $('#btn-souvenir-open').attr('title', clear(opt.souvenirOpenDir));
  }
  if (template.settings.notification.option.clipTitle) {
    const opt = template.settings.notification.option;
    const row = (id, label, help) => {
      $(id).text(clear(opt[label]));
      if (help) $(id).closest('li').find('.help').text(clear(opt[help]));
    };
    $('#clip-notify-title').text(clear(opt.clipTitle));
    row('#lbl-clip', 'clip', 'clipDesc');
    $("#option_clip option[value='true']").text(clear(template.settings.common.enable));
    $("#option_clip option[value='false']").text(clear(template.settings.common.disable));
    row('#lbl-clipSeconds', 'clipSeconds', 'clipSecondsDesc');
    row('#lbl-clipBefore', 'clipBefore', 'clipBeforeDesc');
    row('#lbl-clipCodec', 'clipCodec', 'clipCodecDesc');
    row('#lbl-clipResolution', 'clipResolution', 'clipResolutionDesc');
    $("#option_clipResolution option[value='native']").text(clear(opt.clipResolutionNative));
    row('#lbl-clipFps', 'clipFps', 'clipFpsDesc');
    $("#option_clipFps option[value='unlocked']").text(clear(opt.clipFpsUnlocked));
    row('#lbl-clipQuality', 'clipQuality', 'clipQualityDesc');
    $("#option_clipQuality option[value='low']").text(clear(opt.clipQualityLow));
    $("#option_clipQuality option[value='medium']").text(clear(opt.clipQualityMedium));
    $("#option_clipQuality option[value='high']").text(clear(opt.clipQualityHigh));
    row('#lbl-clipAudio', 'clipAudio', 'clipAudioDesc');
    $("#option_clipAudio option[value='game']").text(clear(opt.clipAudioGame));
    $("#option_clipAudio option[value='all']").text(clear(opt.clipAudioAll));
    row('#lbl-clipMic', 'clipMic', 'clipMicDesc');
    $("#option_clipMic option[value='true']").text(clear(template.settings.common.enable));
    $("#option_clipMic option[value='false']").text(clear(template.settings.common.disable));
    row('#lbl-clipCapture', 'clipCapture', 'clipCaptureDesc');
    $("#option_clipCapture option[value='game']").text(clear(opt.clipCaptureGame));
    $("#option_clipCapture option[value='screen']").text(clear(opt.clipCaptureScreen));
    row('#lbl-clipCombine', 'clipCombine', 'clipCombineDesc');
    $("#option_clipCombine option[value='join']").text(clear(opt.clipCombineJoin));
    $("#option_clipCombine option[value='separate']").text(clear(opt.clipCombineSeparate));
    row('#lbl-clipReplay', 'clipReplay', 'clipReplayDesc');
    $("#option_clipReplay option[value='off']").text(clear(opt.clipReplayOff));
    row('#lbl-clipReplayDelete', 'clipReplayDelete', 'clipReplayDeleteDesc');
    row('#lbl-clipReplayHistory', 'clipReplayHistory', 'clipReplayHistoryDesc');
    for (const id of ['#option_clipReplayDelete', '#option_clipReplayHistory']) {
      $(`${id} option[value='true']`).text(clear(template.settings.common.enable));
      $(`${id} option[value='false']`).text(clear(template.settings.common.disable));
    }
    $('#lbl-clipEngine').text(clear(opt.clipEngine));
    $('#clip-engine-desc').text(clear(opt.clipEngineDesc));
    $("#option_clipEngine option[value='software']").text(clear(opt.clipEngineSoftware));
    row('#lbl-clipEstimate', 'clipEstimate');
    // Same label and button as the screenshot folder row; .text() keeps the <...> of the help.
    $('#lbl-clipDir').text(clear(opt.souvenirDir));
    $('#clip-dir-help').text(String(opt.clipDirHelp || ''));
    $('#clip-open-label').text(clear(opt.souvenirOpenDir));
    $('#btn-clip-open').attr('title', clear(opt.souvenirOpenDir));
  }
  if (template.settings.notification.option.designer) {
    const c = template.settings.notification.option.designer;
    // Bound by `data-lang="<dotted path>"` rather than one selector per label, so a control added
    // to app.html cannot silently ship with a blank label.
    $("#settingNav li[data-view='presets'] span").text(clear(template.settings.sideMenu.presets));
    // The button on the preset row in the Notification tab, which opens this tab.
    $('#btn-open-presets').attr('title', clear(c.open));
    const browse = clear((c.gallery || {}).browse || '');
    $('#btn-browse-presets').attr('title', browse).attr('aria-label', browse);
    const designerText = (dotted) =>
      String(dotted)
        .split('.')
        .reduce((node, key) => (node == null ? node : node[key]), c);
    $("#settings .content[data-view='presets'] [data-lang]").each(function () {
      const value = designerText($(this).attr('data-lang'));
      if (typeof value === 'string') $(this).text(clear(value));
    });
    // The same block, for the two controls whose label is an attribute rather than their text: the
    // filter's placeholder and the tooltip on an icon-only button.
    $("#settings .content[data-view='presets'] [data-lang-placeholder]").each(function () {
      const value = designerText($(this).attr('data-lang-placeholder'));
      if (typeof value === 'string') $(this).attr('placeholder', clear(value));
    });
    $("#settings .content[data-view='presets'] [data-lang-title]").each(function () {
      const value = designerText($(this).attr('data-lang-title'));
      if (typeof value === 'string') $(this).attr('title', clear(value)).attr('aria-label', clear(value));
    });
    // Create/update wording swaps at runtime, so both spellings are parked on data attributes here;
    // settings code re-renders them on the event below.
    $('#pd-lbl-create').attr('data-create', clear(c.create)).attr('data-update', clear(c.update)).text(clear(c.create));
    $('#pd-load').attr('data-new', clear(c.editNew));
    $('#pd-name').attr('placeholder', clear(c.namePlaceholder));
    // The first entry of the preset's sound menu, rebuilt at runtime from the installed sounds.
    $('#pd-sound').attr('data-lang-app', clear(c.value.appSound));
    // ...and of its background-picture menu, which is rebuilt the same way.
    $('#pd-bgImage').attr('data-lang-none', clear(c.value.noImage));
    // The font and logo menus: their first choice is "none".
    $('#pd-fontFile').attr('data-lang-none', clear(c.value.noFont));
    $('#pd-logoImage').attr('data-lang-none', clear(c.value.noImage));
    // ...and the menu of bundled presets a layer can sit on.
    $('#pd-layer-base').attr('data-lang-none', clear(c.layer.none));
    $('#pd-status')
      .attr('data-err', clear(c.errName))
      .attr('data-ok', clear(c.created))
      .attr('data-updated', clear(c.updated))
      .attr('data-loaded', clear(c.loaded))
      .attr('data-deleted', clear(c.deleted))
      .attr('data-renamed', clear(c.renamed))
      .attr('data-imported', clear(c.imported))
      .attr('data-imported-only', clear(c.importedOnly))
      .attr('data-exported', clear(c.exported))
      .attr('data-reset', clear(c.resetDone))
      .attr('data-fail', clear(c.failed))
      // Without these, picking a template printed only its bare name with nothing saying what happened.
      .attr('data-template', clear(c.templates.applied))
      .attr('data-randomized', clear(c.templates.randomized))
      .attr('data-duplicated', clear(c.templates.duplicated));
  }
  $("#option_overlayPosition option[value='center-bottom']").text(clear(template.settings.notification.option.position.centerBottom));
  $("#option_overlayPosition option[value='center-top']").text(clear(template.settings.notification.option.position.centerTop));
  $("#option_overlayPosition option[value='top-left']").text(clear(template.settings.notification.option.position.topLeft));
  $("#option_overlayPosition option[value='top-right']").text(clear(template.settings.notification.option.position.topRight));
  $("#option_overlayPosition option[value='bottom-left']").text(clear(template.settings.notification.option.position.bottomLeft));
  $("#option_overlayPosition option[value='bottom-right']").text(clear(template.settings.notification.option.position.bottomRight));
  $("#option_overlayPosition option[value='middle-left']").text(clear(template.settings.notification.option.position.middleLeft));
  $("#option_overlayPosition option[value='middle-right']").text(clear(template.settings.notification.option.position.middleRight));
  if (template.settings.notification.option.position.custom)
    $("#option_overlayPosition option[value='custom']").text(clear(template.settings.notification.option.position.custom));
  // The progress list offers the same places; its leading '' entry is labelled above.
  $('#option_overlayPosition option').each(function () {
    $(`#option_overlayProgressPosition option[value='${this.value}']`).text($(this).text());
  });
  if (template.settings.notification.option.reposition) {
    $('#btn-overlay-reposition, #btn-overlay-progress-reposition, #btn-pp-reposition').attr('title', clear(template.settings.notification.option.reposition));
  }
  // A preset's own placement (Notification presets tab) borrows the Notification tab's wording.
  $('#lbl-pp-position').text(clear(template.settings.notification.option.overlayPosition));
  $('#lbl-pp-gap').text(clear(template.settings.notification.option.overlayEdgeGap));
  $('#btn-overlay-center-x').attr('title', clear(template.settings.notification.option.centerHorizontally));
  $('#btn-overlay-center-y').attr('title', clear(template.settings.notification.option.centerVertically));
  $('#option_overlaySound').attr('data-lang-none', clear(template.settings.notification.option.soundNone));
  selector = $("#settings .box .content[data-view='folder']");
  // An intro sentence now rather than a heading, so the heading's trailing colon goes.
  selector.find('.disclaimer span').text(clear(template.settings.folder.headline).replace(/\s*:\s*$/, ''));
  $('#folder-default-title').text(clear(template.settings.folder.default));
  $('#folder-default-info').text(clear(template.settings.folder.defaultInfo || ''));
  $('#folder-custom-title').text(clear(template.settings.folder.custom));
  $('#addCustomDir span').text(clear(template.settings.folder.add));
  if (template.settings.folder.smartFind) $('#smartFind-label').text(clear(template.settings.folder.smartFind));
  if (template.settings.folder.smartFindHelp) $('#smartFind-help').text(clear(template.settings.folder.smartFindHelp));
  $('#findAllExe-label').text(clear(template.settings.folder.findAll));
  $('#findAllExe-help').text(clear(template.settings.folder.findAllHelp));
  // Only the first line is shown: the rest listed emulator .ini file names, which Smart Find and
  // the library scan already locate on their own.
  {
    const addInfo = template.settings.folder.addInfo || [];
    $('#folder-add-info').text(clear(addInfo[0]));
  }
  {
    // The empty list names the two buttons above it, in their own words.
    const folder = template.settings.folder;
    const emptyText = (add) =>
      [clear(folder.empty), clear(folder.emptyHint || '').replace('{smartFind}', clear(folder.smartFind)).replace('{add}', clear(add))].filter(Boolean).join(' ');
    $('#dirlist').attr('data-empty', emptyText(folder.add));
    $('#libdirlist').attr('data-empty', emptyText(folder.addLibrary));
  }
  $('#folder-library-title').text(clear(template.settings.folder.library));
  $('#addLibraryDir span').text(clear(template.settings.folder.addLibrary));
  if (template.settings.folder.generateConfigs) $('#generate-configs-label').text(clear(template.settings.folder.generateConfigs));
  if (template.settings.folder.generateConfigsHelp) $('#generate-configs-help').text(clear(template.settings.folder.generateConfigsHelp));
  $('#folder-library-info').html(clear(template.settings.folder.libraryInfo.join('\n')).replace(/\n/g, '<br>'));
  $('#source-options-title').text(clear(template.settings.source.title));
  if (template.settings.source.officialPlatforms) {
    $('#source-official-title').text(clear(template.settings.source.officialPlatforms.title));
    $('#source-official-description').text(clear(template.settings.source.officialPlatforms.description));
  }
  $('#source-stores-title').text(clear(template.settings.source.groupStores));
  $('#source-memory-title').text(clear(template.settings.source.groupMemory));
  $('#source-consoles-title').text(clear(template.settings.source.groupConsoles));
  $('#source-recomp-title').text(clear(template.settings.source.groupRecomp));
  $('#source-ports-title').text(clear(template.settings.source.groupPorts));
  // The Consoles & ports page holds the consoles card and the game fixes; its status lines are app.js's.
  const ports = template.settings.emulator.ports;
  $('#ports-nav-label').text(clear(ports.nav));
  $('#ports-options-title').text(clear(ports.title));
  $('#ports-options-intro').text(clear(ports.intro));
  // Every on/off Sources row is bound by id: rows move between the cards, so a position means
  // nothing here. A row whose name is a brand keeps it in app.html and has no `name` key.
  for (const key of ['steamEmu', 'greenLuma', 'lumaPlay', 'runeUplay', 'gog', 'epic', 'xlln', 'socialClub', 'markerpatch', 'madnesspatch', 'pcports', 'importCache', 'rockstarOfficial', 'psnLibrary', 'rpcs3', 'shadps4', 'kytyps5', 'ps5recomp', 'ps4recomp', 'ps3recomp', 'x360recomp', 'xenia', 'trophynx', 'switchEmu', 'retroAchievements', 'pocketpsn']) {
    const source = template.settings.source[key];
    if (source && source.name) $(`#source-name-${key}`).text(clear(source.name));
    if (source && source.description) $(`#source-help-${key}`).text(clear(source.description));
    $(`#option_${key} option[value='true']`).text(clear(template.settings.common.enable));
    $(`#option_${key} option[value='false']`).text(clear(template.settings.common.disable));
  }
  const ea = template.settings.source.ea;
  if (ea && ea.name) $('#source-name-ea').text(clear(ea.name));
  if (ea && ea.description) $('#source-help-ea').text(clear(ea.description));
  for (const key of ['epicOfficial', 'gogOfficial', 'ubisoftOfficial']) {
    const source = template.settings.source[key];
    if (source && source.description) $(`#source-help-${key}`).text(clear(source.description));
  }
  for (const key of ['legitSteam', 'xboxPc']) {
    const source = template.settings.source[key];
    $(`#source-name-${key}`).text(clear(source.name));
    $(`#source-help-${key}`).text(clear(source.description));
  }
  // Every store row shows the same scale in the same words (util/sourceLevels.js); bound after the
  // on/off loop above, which would otherwise call Ubisoft's, Rockstar's and PlayStation's levels "Enabled".
  const levelLabels = sourceLevels.levelLabels(template.settings.source);
  for (const [key, levels] of Object.entries(sourceLevels.STORE_LEVELS)) {
    for (const [value, level] of levels) $(`#option_${key} option[value='${value}']`).text(clear(levelLabels[level]));
  }
  $('#advanced-blacklist-title').text(clear(template.settings.advanced.blacklistTitle));
  $('#blacklist_reset span').text(clear(template.settings.advanced.blacklistButton));
  $('#blacklist-info').text(clear(template.settings.advanced.blacklistInfo));
  if (template.settings.advanced.blacklistEmpty) {
    $('#blacklist-manager')
      .attr('data-empty', clear(template.settings.advanced.blacklistEmpty))
      .attr('data-restore', clear(template.settings.advanced.blacklistRestore));
  }
  if (template.onboarding) {
    $('#folder-action-result')
      .attr('data-running', clear(template.onboarding.smartRunning))
      .attr('data-done', clear(template.onboarding.smartDone))
      .attr('data-invalid', clear(template.onboarding.invalidFolder));
  }
  // Maintenance + Fix-all (Avancé tab) - stable ids.
  if (template.settings.advanced.maintenanceTitle) $('#adv-maintenance-title').text(clear(template.settings.advanced.maintenanceTitle));
  if (template.settings.advanced.repairData) {
    $('#repair-data-label').text(clear(template.settings.advanced.repairData.name));
    $('#repair-data-button').text(clear(template.settings.advanced.repairData.button));
    $('#repair-data-help').text(clear(template.settings.advanced.repairData.description));
  }
  if (template.settings.advanced.fixAll) {
    $('#fix-all-label').text(clear(template.settings.advanced.fixAll.name));
    $('#fix-all-button').text(clear(template.settings.advanced.fixAll.button));
    $('#fix-all-help').text(clear(template.settings.advanced.fixAll.description));
  }
  if (template.settings.advanced.clearUpdateCache) {
    $('#clear-update-cache-label').text(clear(template.settings.advanced.clearUpdateCache.name));
    $('#clear-update-cache-button').text(clear(template.settings.advanced.clearUpdateCache.button));
    $('#clear-update-cache-help').text(clear(template.settings.advanced.clearUpdateCache.description));
  }
  if (template.settings.advanced.forceAchievementRecheck) {
    $('#force-achievement-recheck-label').text(clear(template.settings.advanced.forceAchievementRecheck.name));
    $('#force-achievement-recheck-button').text(clear(template.settings.advanced.forceAchievementRecheck.button));
    $('#force-achievement-recheck-help').text(clear(template.settings.advanced.forceAchievementRecheck.description));
  }
  if (template.settings.advanced.disableAutoRefresh) {
    $('#disable-auto-refresh-label').text(clear(template.settings.advanced.disableAutoRefresh.name));
    $('#disable-auto-refresh-help').text(clear(template.settings.advanced.disableAutoRefresh.description));
    $("#option_disableAutoRefresh option[value='false']").text(clear(template.settings.common.enable));
    $("#option_disableAutoRefresh option[value='true']").text(clear(template.settings.common.disable));
  }
  if (template.settings.advanced.checkUpdates) {
    $('#check-for-updates-label').text(clear(template.settings.advanced.checkUpdates));
    $('#footer-check-updates')
      .attr('title', clear(template.settings.advanced.checkUpdates))
      .attr('aria-label', clear(template.settings.advanced.checkUpdates));
  }
  // Diagnostics block (merged into the Avancé tab) - stable ids.
  if (template.settings.advanced.diag) {
    const d = template.settings.advanced.diag;
    $('#adv-diag-title').text(clear(d.title));
    $('#adv-diag-desc').text(clear(d.desc || ''));
    $('#open-logs span').text(clear(d.logsFolder));
    $('#export-logs span, #help-export-logs span').text(clear(d.exportLogs));
    $('#open-userdata span').text(clear(d.dataFolder));
    $('#profile-backup-title').text(clear(d.profileBackupTitle));
    $('#profile-backup-desc').text(clear(d.profileBackupDesc));
    $('#profile-export span').text(clear(d.profileExport));
    $('#profile-restore span').text(clear(d.profileRestore));
    $('#adv-goldberg-title').text(clear(d.scanTitle || d.goldbergTitle));
    $('#adv-goldberg-desc').text(clear(d.goldbergDesc));
    $('#scan-gbe span').text(clear(d.scanFolder));
  }
  selector = $('#options-mainSteam');
  selector.find('li:nth-child(1) .left span').text(clear(template.settings.advanced.mainSteam.name));
  // "0" filters nothing: every account's achievements show, so "None" read as the opposite.
  selector.find('li:nth-child(1) .right select option[value="0"]').text(clear(template.settings.advanced.mainSteam.all));
  selector.find('li:nth-child(1) .help').text(clear(template.settings.advanced.mainSteam.description));
  selector = $('#settings .box .footer .notice p:nth-child(1)');
  selector.find('span:eq(0)').text(clear(template.settings.common.version));
  selector.find('span:eq(1)').text(clear(remote.app.getVersion()));
  selector.find('a:first').text(clear(template.settings.common.maintainedBy));
  // Bound by id rather than position: the upstream-lineage labels sit at the foot of the Advanced tab.
  $('#lineage-fork-label').text(clear(template.settings.common.fork));
  $('#lineage-original-label').text(clear(template.settings.common.original));
  $("#settingNav li[data-view='general'] span").text(clear(template.settings.sideMenu.general));
  $("#settingNav li[data-view='controller'] span").text(clear(template.settings.general.controller.title));
  $("#settingNav li[data-view='notification'] span").text(clear(template.settings.sideMenu.notification));
  $("#settingNav li[data-view='captures'] span").text(clear(template.settings.sideMenu.souvenir));
  $("#settingNav li[data-view='folder'] span").text(clear(template.settings.sideMenu.folder));
  $("#settingNav li[data-view='source'] span").text(clear(template.settings.sideMenu.source));
  // The tab holds the theme, the profile band and the library tiles, so it is named Appearance.
  if (template.settings.general.theme) $("#settingNav li[data-view='appearance'] span").text(clear(template.settings.general.theme.tab));
  $("#settingNav li[data-view='advanced'] span").text(clear(template.settings.sideMenu.advanced));
  // Simple / Advanced switch at the foot of the nav - bound by id, the nav has no positional i18n.
  if (template.settings.interfaceMode) {
    $('#settings-mode-label').text(clear(template.settings.interfaceMode.title));
    $('#settings-mode-simple').text(clear(template.settings.interfaceMode.simple));
    $('#settings-mode-advanced').text(clear(template.settings.interfaceMode.advanced));
  }
  // A caption must not repeat the tab under it, so each names the group. Help and Advanced share
  // one "Support" caption; Advanced's own header stays empty and CSS hides it.
  $('#nav-group-general').text(clear(template.settings.sideMenu.groupApp));
  $('#nav-group-notification').text(clear(template.settings.sideMenu.groupAlerts));
  $('#nav-group-library').text(clear(template.settings.sideMenu.groupLibrary));
  $('#nav-group-emulator').text(clear(template.settings.emulator.groupNav));
  $('#nav-group-help').text(clear(template.settings.sideMenu.groupSupport || ''));
  $('#nav-group-advanced').empty();
  $('#btn-settings-cancel').text(clear(template.settings.common.cancel));
  $('#btn-settings-save').text(clear(template.settings.common.save));
  $('#btn-game-config-cancel').text(clear(template.settings.common.cancel));
  $('#btn-game-config-save').text(clear(template.settings.common.save));
}

// An empty string must come back as one, not undefined: several callers chain .replace() onto this
// and would throw partway through translateUI, leaving the rest of the interface untranslated.
function clear(str) {
  return str ? stripTags(str.toString()) : '';
}
