'use strict';

/*
  Settings > Advanced > Profile backup: the two buttons and the message shown after a restore has
  been applied. Everything is local to the closure because the main window loads every ui/*.js as a
  classic script in one shared global scope.
*/
(function ($) {
  const { ipcRenderer } = require('electron');
  const remote = require('@electron/remote');
  const path = require('path');
  const { t } = require(path.join(remote.app.getAppPath(), 'locale/t.js'));

  // Every bundled locale carries these keys, so the key itself is the only fallback needed.
  const ERROR_KEYS = {
    'not-a-backup': 'profile-backup-error-invalid',
    'format-too-new': 'profile-backup-error-too-new',
    corrupt: 'profile-backup-error-corrupt',
    'hash-mismatch': 'profile-backup-error-corrupt',
    'unsafe-entry': 'profile-backup-error-unsafe',
    'too-large': 'profile-backup-error-too-large',
    empty: 'profile-backup-error-empty',
    busy: 'profile-backup-error-busy',
    'destination-inside-profile': 'profile-backup-error-inside',
  };
  const { STORE_ACCOUNTS } = require(path.join(remote.app.getAppPath(), 'util/storeAccounts.js'));
  const ACCOUNT_NAMES = Object.fromEntries(STORE_ACCOUNTS.map(({ id, name }) => [id, name]));

  function describeError(res) {
    const key = ERROR_KEYS[res && res.error];
    return key ? t(key, key) : (res && res.message) || 'unknown';
  }

  function formatBytes(bytes) {
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    let value = Number(bytes) || 0;
    let unit = 0;
    while (value >= 1024 && unit < units.length - 1) {
      value /= 1024;
      unit += 1;
    }
    return `${unit === 0 ? value : value.toFixed(1)} ${units[unit]}`;
  }

  function accountList(keys) {
    return (keys || [])
      .map((key) => (key === 'emulator' ? t('profile-backup-account-emulator', 'Steam login for the emulator tools') : ACCOUNT_NAMES[key]))
      .filter(Boolean)
      .join(', ');
  }

  // A sentence that is only said when there is something to count.
  const counted = (key, fallback, count) => (count > 0 ? t(key, fallback, undefined, { count }) : '');
  const sentences = (...parts) => parts.filter(Boolean).join(' ');

  function exportedText(res) {
    return sentences(
      t('profile-backup-export-done', 'Profile saved to {path} ({count} files, {size}).', undefined, { path: res.path, count: res.count, size: formatBytes(res.bytes) }),
      counted('profile-backup-saves-unread', 'Emulator save files that could not be read: {count}.', res.savesSkipped)
    );
  }

  const AUTO_ERROR_KEYS = { ...ERROR_KEYS, 'folder-missing': 'auto-backup-error-folder' };
  const autoError = (code) => (AUTO_ERROR_KEYS[code] ? t(AUTO_ERROR_KEYS[code], AUTO_ERROR_KEYS[code]) : String(code || 'unknown'));
  const lang = () => String((window.app && window.app.config && window.app.config.achievement && window.app.config.achievement.lang) || 'english');
  const when = (at) => require(path.join(remote.app.getAppPath(), 'util/intlFormat.js')).formatDateTime(at, lang());

  // The status line under "Back up now": what ran last and what comes next.
  function autoStatusText(status) {
    if (status.running) return '';
    const parts = [];
    const last = status.lastRun;
    if (last && last.ok) parts.push(t('auto-backup-last', 'Last backup: {date}', undefined, { date: when(last.at) }));
    else if (last) parts.push(t('auto-backup-last-failed', 'Last backup failed ({date}): {error}', undefined, { date: when(last.at), error: autoError(last.error) }));
    else if (status.config.frequency !== 'off') parts.push(t('auto-backup-never', 'No automatic backup yet.'));
    if (status.config.frequency !== 'off' && !status.config.folder) parts.push(t('auto-backup-need-folder', 'Choose a folder first.'));
    else if (status.postponed) parts.push(t('auto-backup-waiting-game', 'Waiting for the game to close.'));
    else if (status.nextRun) parts.push(t('auto-backup-next', 'Next: {date}', undefined, { date: when(status.nextRun) }));
    return parts.join(' · ');
  }

  function weekdayNames() {
    const intl = require(path.join(remote.app.getAppPath(), 'util/intlFormat.js'));
    // 2023-01-01 was a Sunday, so day n of that week is weekday n.
    return [0, 1, 2, 3, 4, 5, 6].map((day) => intl.formatDate(new Date(2023, 0, 1 + day), lang(), { weekday: 'long' }));
  }

  function wireAutomaticBackups() {
    const card = $('#auto-backup-frequency').closest('ul');
    if (!card.length) return;
    const status = $('#auto-backup-status');
    const say = (text) => status.text(text || '');
    let shown = null;

    function paintLabels() {
      const { localeText } = require(path.join(remote.app.getAppPath(), 'locale/t.js'));
      $('#auto-backup-frequency-label').text(t('auto-backup-title', 'Automatic backups'));
      const names = { off: t('auto-backup-off', 'Off'), daily: t('auto-backup-daily', 'Every day'), weekly: t('auto-backup-weekly', 'Every week'), interval: t('auto-backup-interval', 'Every few hours') };
      for (const [value, text] of Object.entries(names)) $(`#auto-backup-frequency option[value="${value}"]`).text(text);
      $('#auto-backup-weekday-label').text(t('auto-backup-weekday', 'Day'));
      const weekday = $('#auto-backup-weekday');
      const picked = weekday.val();
      weekday.html(weekdayNames().map((name, day) => `<option value="${day}">${$('<i>').text(name).html()}</option>`).join(''));
      if (picked !== null) weekday.val(picked);
      $('#auto-backup-hours-label').text(t('auto-backup-every', 'Every (hours)'));
      $('#auto-backup-time-label').text(t('auto-backup-time', 'Time'));
      $('#auto-backup-folder-label').text(t('auto-backup-folder', 'Folder'));
      $('#auto-backup-choose span').text(t('auto-backup-choose', 'Choose…'));
      $('#auto-backup-keep-label').text(t('auto-backup-keep', 'Backups kept'));
      $('#auto-backup-postpone-label').text(t('auto-backup-postpone', 'Wait while a game runs'));
      $('#profile-restore-points-label').text(t('profile-backup-restore-points', 'Include undo copies'));
      $('#profile-restore-points-help').text(t('profile-backup-restore-points-help', 'Copies that undo an emulator fix or an achievement reset. Leaving them out makes the file smaller.'));
      $('#profile-emulator-saves-label').text(t('profile-backup-emulator-saves', 'Include emulator saves'));
      $('#profile-emulator-saves-help').text(t('profile-backup-emulator-saves-help', 'Achievements and game saves kept by Goldberg / GBE Fork, CODEX, RUNE and similar emulators.'));
      const switches = $('#auto-backup-postpone, #profile-restore-points, #profile-emulator-saves');
      switches.find('option[value="true"]').text(localeText('settings.common.enable') || 'Enabled');
      switches.find('option[value="false"]').text(localeText('settings.common.disable') || 'Disabled');
      $('#auto-backup-now span').text(t('auto-backup-now', 'Back up now'));
      if (shown) paint(shown, { keepMessage: true });
    }

    // A locale reload repaints the state line only while it still shows the state, never a result.
    let stateText = '';
    function paint(next, { keepMessage = false } = {}) {
      shown = next;
      const cfg = next.config;
      const on = cfg.frequency !== 'off';
      $('#auto-backup-frequency').val(cfg.frequency);
      $('#auto-backup-weekday').val(String(cfg.weekday));
      $('#auto-backup-hours').val(cfg.intervalHours);
      $('#auto-backup-time').val(cfg.time);
      $('#auto-backup-keep').val(cfg.keep);
      $('#auto-backup-postpone').val(String(cfg.postponeWhilePlaying));
      $('#profile-restore-points').val(String(cfg.includeRestorePoints));
      $('#profile-emulator-saves').val(String(cfg.includeEmulatorSaves));
      $('#auto-backup-folder-path')
        .text(cfg.folder || t('auto-backup-folder-none', 'No folder chosen'))
        .attr('title', cfg.folder || '')
        .toggleClass('is-empty', !cfg.folder);
      card.find('[data-auto-backup="on"]').prop('hidden', !on);
      card.find('[data-auto-backup="weekly"]').prop('hidden', cfg.frequency !== 'weekly');
      card.find('[data-auto-backup="interval"]').prop('hidden', cfg.frequency !== 'interval');
      $('#auto-backup-now').toggleClass('is-disabled', !cfg.folder || next.running).attr('aria-disabled', String(!cfg.folder || next.running));
      if (next.running || (keepMessage && status.text() !== stateText)) return;
      stateText = autoStatusText(next);
      say(stateText);
    }

    async function save(patch) {
      const res = await ipcRenderer.invoke('profile-backup:schedule-set', patch);
      if (res && res.status) paint(res.status);
      if (res && !res.ok && !res.canceled) say(autoError(res.error));
    }

    // Own events: these controls save themselves, so the footer must not call them unsaved.
    card.find('[data-auto-backup], .auto-backup-row').on('change input', (event) => event.stopPropagation());
    $('#auto-backup-frequency').on('change', function () {
      save({ frequency: this.value });
    });
    $('#auto-backup-weekday').on('change', function () {
      save({ weekday: Number(this.value) });
    });
    $('#auto-backup-postpone').on('change', function () {
      save({ postponeWhilePlaying: this.value === 'true' });
    });
    $('#profile-restore-points').on('change', function () {
      save({ includeRestorePoints: this.value === 'true' });
    });
    $('#profile-emulator-saves').on('change', function () {
      save({ includeEmulatorSaves: this.value === 'true' });
    });
    // Typed numbers and times are saved once the field is left, then shown back as stored.
    // One left empty keeps what it had: an empty "Backups kept" was read as 1, which deletes the others.
    const onTyped = (selector, toPatch) =>
      $(selector).on('change', function () {
        if (this.value) save(toPatch(this.value));
        else if (shown) paint(shown, { keepMessage: true });
      });
    onTyped('#auto-backup-hours', (intervalHours) => ({ intervalHours }));
    onTyped('#auto-backup-keep', (keep) => ({ keep }));
    onTyped('#auto-backup-time', (time) => ({ time: time.slice(0, 5) }));
    const activate = (selector, action) =>
      $(selector).on('click keydown', (event) => {
        if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        action();
      });
    activate('#auto-backup-choose', async () => {
      const res = await ipcRenderer.invoke('profile-backup:schedule-pick-folder');
      if (res && res.status) paint(res.status);
      if (res && !res.ok && !res.canceled) say(autoError(res.error));
    });
    activate('#auto-backup-now', async () => {
      if ($('#auto-backup-now').hasClass('is-disabled')) return;
      say(t('profile-backup-exporting', 'Exporting profile… {percent}%').replace('{percent}', '0'));
      const res = await ipcRenderer.invoke('profile-backup:schedule-run-now');
      if (res && res.ok) say(exportedText(res));
      else if (res) say(t('profile-backup-export-failed', 'Could not export the profile: {error}', undefined, { error: autoError(res.error) }));
    });

    ipcRenderer.on('profile-backup:schedule-status', (event, next) => paint(next));
    ipcRenderer.on('profile-backup:schedule-progress', (event, payload) => {
      if (shown && shown.running) say(t('profile-backup-exporting', 'Exporting profile… {percent}%').replace('{percent}', String(payload.percent)));
    });
    document.addEventListener('locale-labels-changed', paintLabels);
    paintLabels();
    ipcRenderer
      .invoke('profile-backup:schedule-get')
      .then(paint)
      .catch(() => {});
  }

  $(function () {
    const result = $('#profile-backup-result');
    const buttons = $('#profile-export, #profile-restore');
    const say = (text) => result.text(text || '').attr('aria-hidden', text ? 'false' : 'true');
    let progressLabel = null;

    ipcRenderer.on('profile-backup:progress', (event, payload) => {
      if (!progressLabel) return;
      say(progressLabel.replace('{percent}', String(payload.percent)));
    });

    async function run(task) {
      if (buttons.hasClass('busy')) return;
      buttons.addClass('busy').css('pointer-events', 'none');
      try {
        await task();
      } catch (err) {
        say(String(err && err.message ? err.message : err));
      } finally {
        progressLabel = null;
        buttons.removeClass('busy').css('pointer-events', 'initial');
      }
    }

    $('#profile-export').click(() =>
      run(async () => {
        say('');
        progressLabel = t('profile-backup-exporting', 'Exporting profile… {percent}%');
        say(progressLabel.replace('{percent}', '0'));
        const res = await ipcRenderer.invoke('profile-backup:export');
        if (res.canceled) return say('');
        if (!res.ok) {
          return say(t('profile-backup-export-failed', 'Could not export the profile: {error}', undefined, { error: describeError(res) }));
        }
        say(exportedText(res));
      })
    );

    $('#profile-restore').click(() =>
      run(async () => {
        say('');
        const found = await ipcRenderer.invoke('profile-backup:inspect');
        if (found.canceled) return;
        if (!found.ok) {
          return say(t('profile-backup-restore-failed', 'Could not restore the profile: {error}', undefined, { error: describeError(found) }));
        }
        const date = found.createdAt ? new Date(found.createdAt).toLocaleDateString() : '?';
        const confirm = await remote.dialog.showMessageBox(remote.getCurrentWindow(), {
          type: 'question',
          buttons: [t('profile-backup-restore-button', 'Restore and restart'), t('cancel', 'Cancel', 'Annuler')],
          defaultId: 1,
          cancelId: 1,
          noLink: true,
          title: t('profile-backup-restore-title', 'Restore profile'),
          message: t('profile-backup-restore-confirm', 'Restore this profile?'),
          detail: sentences(
            t('profile-backup-restore-confirm-detail', 'The backup holds {count} files ({size}), saved {date}.', undefined, { count: found.count, size: formatBytes(found.bytes), date }),
            counted('profile-backup-restore-confirm-saves', 'Emulator save files in it: {count}. A game whose save is newer on this PC keeps it.', found.saves)
          ),
        });
        if (confirm.response !== 0) return;
        progressLabel = t('profile-backup-checking', 'Checking the backup… {percent}%');
        say(progressLabel.replace('{percent}', '0'));
        const res = await ipcRenderer.invoke('profile-backup:restore');
        if (!res.ok) {
          return say(t('profile-backup-restore-failed', 'Could not restore the profile: {error}', undefined, { error: describeError(res) }));
        }
        progressLabel = null;
        say(t('profile-backup-restarting', 'Backup checked. Restarting to apply it…'));
        // Keep the buttons locked: the app is about to restart.
        buttons.addClass('busy');
      })
    );

    wireAutomaticBackups();

    // Shown once, by the first window that opens after the restart that applied (or undid) a restore.
    ipcRenderer
      .invoke('profile-backup:take-result')
      .then(async (outcome) => {
        if (!outcome) return;
        // The window opens before its language is loaded, and this message would come out in English.
        if (!window.appLocale) await new Promise((resolve) => document.addEventListener('locale-labels-changed', resolve, { once: true }));
        if (!outcome.ok) {
          const detail = t('profile-backup-apply-failed', 'The profile could not be restored. Your previous files were put back. Details: {error}', undefined, { error: outcome.error || '' });
          return remote.dialog.showMessageBox(remote.getCurrentWindow(), { type: 'warning', title: t('profile-backup-restore-title', 'Restore profile'), message: detail });
        }
        const accounts = accountList(outcome.signedOut);
        const signIn = accounts
          ? t('profile-backup-applied-signin', 'Sign-ins are never saved in a backup. Sign in again to: {accounts}.', undefined, { accounts })
          : t('profile-backup-applied-signin-generic', 'Sign-ins are never saved in a backup. Sign in again to any account you had connected.');
        return remote.dialog.showMessageBox(remote.getCurrentWindow(), {
          type: 'info',
          title: t('profile-backup-restore-title', 'Restore profile'),
          message: t('profile-backup-applied', 'Profile restored ({count} files).', undefined, { count: outcome.fileCount }),
          detail: sentences(
            signIn,
            counted('profile-backup-applied-saves-kept', 'Games that kept the emulator save of this PC because it is newer: {count}.', outcome.savesKept),
            counted('profile-backup-applied-saves-left', 'Emulator save files that could not be put back: {count}. Their folder is not on this PC, or a game had them open.', outcome.savesLeft)
          ),
        });
      })
      .catch(() => {});
  });
})(window.$ || window.jQuery);
