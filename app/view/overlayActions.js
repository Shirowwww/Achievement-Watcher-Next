/*
  Picking achievements in the in-game overlay and acting on them: a click picks one row, Ctrl adds
  or removes one, Shift takes a range; a right click (or X in the held controller mode) opens the
  menu. Manual unlocks get a date picked in the overlay itself, a re-lock is handed to the main
  window (app/electron/overlayAchievementActions.js). Nothing here opens a native window.
*/
(function () {
  'use strict';

  function create({ list, api, say, getGame, onChanged, openCaptures, capturesOf, doc = document, win = window }) {
    const selected = new Set();
    let anchor = '';
    let busy = false;
    let ticket = 0;
    let settle = null;

    const menu = doc.createElement('div');
    menu.id = 'overlayAchievementMenu';
    menu.className = 'overlay-action-menu';
    menu.setAttribute('role', 'menu');
    menu.hidden = true;
    const dialog = doc.createElement('div');
    dialog.id = 'overlayAchievementDialog';
    dialog.className = 'overlay-action-backdrop';
    dialog.hidden = true;
    const notice = doc.createElement('div');
    notice.id = 'overlayAchievementNotice';
    notice.className = 'overlay-action-notice';
    notice.setAttribute('role', 'status');
    notice.hidden = true;
    doc.body.append(menu, dialog, notice);

    const fill = (text, values = {}) => String(text).replace(/\{(\w+)\}/g, (whole, key) => (Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : whole));
    const tr = (key, fallback, values) => fill(say(key, fallback), values);
    const rows = () => [...list.querySelectorAll('.overlay-row[data-name]')];
    const achievements = () => {
      const game = getGame();
      return (game && (game.achievements || (game.achievement && game.achievement.list))) || [];
    };
    const achievementOf = (name) => achievements().find((entry) => entry && entry.name === name) || null;

    function paint() {
      for (const row of rows()) {
        const on = selected.has(row.dataset.name);
        row.classList.toggle('is-selected', on);
        row.setAttribute('aria-selected', String(on));
      }
    }

    // Rows drawn again (filter, search, new data): a pick no longer on screen is dropped.
    function refresh() {
      const shown = new Set(rows().map((row) => row.dataset.name));
      for (const name of selected) if (!shown.has(name)) selected.delete(name);
      paint();
    }

    function closeMenu() {
      menu.hidden = true;
      menu.replaceChildren();
    }

    function hideNotice() {
      notice.hidden = true;
    }

    function cancel() {
      ticket += 1;
      closeMenu();
      if (settle) settle(false);
      dialog.hidden = true;
      dialog.replaceChildren();
    }

    // Escape and B: the dialog, then the menu, then the picks. False when nothing was open.
    function dismiss() {
      if (!dialog.hidden || !menu.hidden) {
        cancel();
        return true;
      }
      if (!notice.hidden) {
        hideNotice();
        return true;
      }
      if (selected.size) {
        selected.clear();
        paint();
        return true;
      }
      return false;
    }

    function notify(message, detail = '', error = false) {
      notice.replaceChildren();
      const line = doc.createElement('p');
      line.textContent = message;
      notice.append(line);
      if (detail) {
        const more = doc.createElement('p');
        more.className = 'overlay-action-notice-detail';
        more.textContent = detail;
        notice.append(more);
      }
      notice.classList.toggle('is-error', error);
      notice.hidden = false;
    }

    function button(text, action) {
      const element = doc.createElement('button');
      element.type = 'button';
      element.textContent = text;
      element.dataset.action = action;
      return element;
    }

    /*
      A small card over the list. `content` is extra controls (the date fields), `validate` keeps OK
      disabled while they hold no valid answer. Resolves true on OK, false on Cancel or anything that
      closes it.
    */
    function confirm({ title, message, content, validate, okText }) {
      closeMenu();
      const own = ticket;
      const panel = doc.createElement('section');
      panel.className = 'overlay-action-panel';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      const heading = doc.createElement('h2');
      heading.id = 'overlayAchievementDialogTitle';
      heading.textContent = title;
      panel.setAttribute('aria-labelledby', heading.id);
      panel.append(heading);
      if (message) {
        const text = doc.createElement('p');
        text.textContent = message;
        panel.append(text);
      }
      if (content) panel.append(content);
      const buttons = doc.createElement('div');
      buttons.className = 'overlay-action-buttons';
      const no = button(say('cancel', 'Cancel'), 'cancel');
      const yes = button(okText || say('ok', 'OK'), 'confirm');
      yes.classList.add('is-primary');
      const check = () => {
        yes.disabled = validate ? !validate() : false;
      };
      if (content) content.addEventListener('input', check);
      check();
      buttons.append(no, yes);
      panel.append(buttons);
      dialog.replaceChildren(panel);
      dialog.hidden = false;
      return new Promise((resolve) => {
        settle = (value) => {
          settle = null;
          dialog.hidden = true;
          dialog.replaceChildren();
          resolve(value && own === ticket);
        };
        no.addEventListener('click', () => settle && settle(false));
        yes.addEventListener('click', () => {
          if (settle && (!validate || validate())) settle(true);
        });
      });
    }

    const pad = (n) => String(n).padStart(2, '0');
    const dateOf = (ms) => {
      const d = new Date(ms);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    };
    const timeOf = (ms) => {
      const d = new Date(ms);
      return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    };

    // The date and time fields of ui/dateTimePrompt.js, checked by util/localDateTime.js.
    function dateFields(initialMs) {
      const box = doc.createElement('div');
      box.className = 'overlay-datetime';
      const field = (label, type, value) => {
        const wrap = doc.createElement('label');
        wrap.className = 'overlay-datetime-field';
        const caption = doc.createElement('span');
        caption.textContent = label;
        const input = doc.createElement('input');
        input.type = type;
        input.value = value;
        if (type === 'time') input.step = '1';
        else input.min = '1970-01-01';
        wrap.append(caption, input);
        box.append(wrap);
        return input;
      };
      const date = field(say('datetime-date', 'Date'), 'date', dateOf(initialMs));
      const time = field(say('datetime-time', 'Time'), 'time', timeOf(initialMs));
      const now = button(say('datetime-now', 'Now'), 'now');
      now.className = 'overlay-datetime-now';
      now.addEventListener('click', () => {
        const at = Date.now();
        date.value = dateOf(at);
        time.value = timeOf(at);
        box.dispatchEvent(new Event('input', { bubbles: true }));
      });
      box.append(now);
      const hint = doc.createElement('p');
      hint.className = 'overlay-datetime-hint';
      hint.textContent = say('datetime-local-hint', 'Your local time.');
      const error = doc.createElement('p');
      error.className = 'overlay-datetime-error';
      error.setAttribute('role', 'alert');
      box.append(hint, error);
      const reasons = {
        'dst-gap': ['datetime-dst-gap', 'This time does not exist on that day: the clocks went forward.'],
        future: ['datetime-future', 'Pick a moment that is not in the future.'],
        invalid: ['datetime-invalid', 'This is not a valid date and time.'],
      };
      const read = () => {
        const parse = win.LocalDateTime && win.LocalDateTime.parseLocal;
        const result = parse ? parse(date.value, time.value) : { ok: false, reason: 'invalid' };
        const reason = result.ok ? null : reasons[result.reason] || reasons.invalid;
        error.textContent = reason ? say(reason[0], reason[1]) : '';
        return result;
      };
      return { element: box, valid: () => read().ok, seconds: () => Math.floor(read().ms / 1000) };
    }

    async function setManual(names, action, at) {
      const game = getGame();
      if (!game || busy) return;
      busy = true;
      try {
        const result = await api.setManualUnlock({ appid: String(game.appid), names, action, ...(at ? { at } : {}) });
        if (result && result.failed) notify(say('actionFailed', 'This achievement could not be changed.'), '', true);
        else if (result && result.changed && Array.isArray(result.achievements)) onChanged(String(game.appid), result.achievements, result.levelTotal);
      } catch {
        notify(say('actionFailed', 'This achievement could not be changed.'), '', true);
      } finally {
        busy = false;
      }
    }

    async function askDate(names, initialMs) {
      const fields = dateFields(initialMs);
      const count = names.length;
      const ok = await confirm({
        title: say('unlock-date-title', 'Unlock date'),
        message: count > 1 ? tr('unlock-date-count', '{count} achievements', { count }) : displayName(names[0]),
        content: fields.element,
        validate: fields.valid,
      });
      if (ok) await setManual(names, 'mark-unlocked', fields.seconds());
    }

    async function clearManual(names) {
      const count = names.length;
      const label = count > 1 ? tr('ach-picked-clear-manual', 'Clear {count} manual unlocks', { count }) : say('ach-picked-clear-manual-one', 'Clear 1 manual unlock');
      const ok = await confirm({ title: label, message: count > 1 ? '' : displayName(names[0]) });
      if (ok) await setManual(names, 'clear-manual');
    }

    async function relock(names) {
      const game = getGame();
      if (!game || busy) return;
      busy = true;
      try {
        const result = (await api.relockAchievements({ appid: String(game.appid), names })) || {};
        if (result.refusal === 'running') notify(say('relock-ach-running', 'Close the game first.'), say('relock-ach-running-detail', ''));
        else if (result.refusal === 'running-unknown') notify(say('relock-ach-running-unknown', 'AW Next could not tell whether a game is running, so nothing was changed.'));
        else if (result.refusal) notify(say('actionFailed', 'This achievement could not be changed.'), '', true);
        // Handed to the main window, or the window opens and the re-lock is asked again there.
        else notify(say('continueInWindow', 'Continue in the AW Next window.'));
      } catch {
        notify(say('actionFailed', 'This achievement could not be changed.'), '', true);
      } finally {
        busy = false;
      }
    }

    function displayName(name) {
      const achievement = achievementOf(name);
      const row = rows().find((entry) => entry.dataset.name === name);
      const shown = row && row.querySelector('.overlay-name');
      return (shown && shown.textContent) || (achievement && String(achievement.name)) || String(name);
    }

    // The menu's entries for what is picked, in the order of the rows.
    function entries() {
      const names = rows()
        .map((row) => row.dataset.name)
        .filter((name) => selected.has(name));
      const picked = names.map((name) => ({ name, achievement: achievementOf(name) })).filter((entry) => entry.achievement);
      const locked = picked.filter((entry) => !entry.achievement.Achieved).map((entry) => entry.name);
      const manual = picked.filter((entry) => entry.achievement.manual).map((entry) => entry.name);
      const real = picked.filter((entry) => entry.achievement.Achieved && !entry.achievement.manualForced).map((entry) => entry.name);
      const items = [];
      if (locked.length) {
        const text = say('manualUnlock', 'Mark as manually unlocked') + (locked.length > 1 ? ` (${locked.length})` : '');
        items.push([text, 'mark-unlocked', () => askDate(locked, Date.now())]);
      }
      if (manual.length) {
        const first = achievementOf(manual[0]);
        const initial = manual.length === 1 && first && first.UnlockTime ? Number(first.UnlockTime) * 1000 : Date.now();
        items.push([say('ach-unlock-date-menu', 'Change unlock date…'), 'redate', () => askDate(manual, initial)]);
        const text = manual.length > 1 ? tr('ach-picked-clear-manual', 'Clear {count} manual unlocks', { count: manual.length }) : say('ach-picked-clear-manual-one', 'Clear 1 manual unlock');
        items.push([text, 'clear-manual', () => clearManual(manual)]);
      }
      if (real.length) {
        const text = real.length > 1 ? tr('ach-picked-relock', 'Re-lock {count} achievements', { count: real.length }) : say('ach-picked-relock-one', 'Re-lock 1 achievement');
        items.push([text, 'relock', () => relock(real)]);
      }
      if (picked.length === 1 && picked[0].achievement.Achieved && capturesOf) {
        const only = picked[0].achievement;
        if (capturesOf(only, 'screenshot').length) items.push([say('captureScreenshot', 'Show screenshot'), 'show-screenshot', () => openCaptures(only, 'screenshot')]);
        if (capturesOf(only, 'clip').length) items.push([say('captureClip', 'Show clip'), 'show-clip', () => openCaptures(only, 'clip')]);
      }
      return items;
    }

    function open(row, at) {
      if (busy || !dialog.hidden) return false;
      const name = row.dataset.name;
      if (!selected.has(name)) {
        selected.clear();
        selected.add(name);
        anchor = name;
      }
      paint();
      closeMenu();
      hideNotice();
      const items = entries();
      if (!items.length) return false;
      for (const [text, action, run] of items) {
        const item = button(text, action);
        item.setAttribute('role', 'menuitem');
        item.addEventListener('click', () => {
          closeMenu();
          run();
        });
        menu.append(item);
      }
      menu.hidden = false;
      // Kept inside the panel, whatever the window size.
      const panel = doc.getElementById('overlayPanel');
      const box = panel ? panel.getBoundingClientRect() : { left: 0, top: 0, right: win.innerWidth, bottom: win.innerHeight };
      const size = menu.getBoundingClientRect();
      const gap = 8;
      menu.style.left = `${Math.max(box.left + gap, Math.min(at.x, box.right - size.width - gap))}px`;
      menu.style.top = `${Math.max(box.top + gap, Math.min(at.y, box.bottom - size.height - gap))}px`;
      return true;
    }

    function openForRow(row) {
      const bounds = row.getBoundingClientRect();
      return open(row, { x: bounds.right - 16, y: bounds.top + 12 });
    }

    function toggle(row) {
      const name = row && row.dataset.name;
      if (!name || busy) return;
      if (selected.has(name)) selected.delete(name);
      else selected.add(name);
      anchor = name;
      paint();
    }

    list.addEventListener('contextmenu', (event) => {
      const row = event.target.closest('.overlay-row[data-name]');
      if (!row) return;
      event.preventDefault();
      open(row, { x: event.clientX, y: event.clientY });
    });

    list.addEventListener('pointerdown', (event) => {
      if (busy || event.button !== 0 || !dialog.hidden || event.target.closest('button, input')) return;
      const row = event.target.closest('.overlay-row[data-name]');
      if (!row) return;
      const name = row.dataset.name;
      const shown = rows();
      if (event.shiftKey && anchor) {
        const from = shown.findIndex((entry) => entry.dataset.name === anchor);
        const to = shown.indexOf(row);
        if (from >= 0 && to >= 0) {
          if (!event.ctrlKey && !event.metaKey) selected.clear();
          shown.slice(Math.min(from, to), Math.max(from, to) + 1).forEach((entry) => selected.add(entry.dataset.name));
        }
        event.preventDefault();
      } else if (event.ctrlKey || event.metaKey) {
        if (selected.has(name)) selected.delete(name);
        else selected.add(name);
        anchor = name;
        event.preventDefault();
      } else {
        selected.clear();
        selected.add(name);
        anchor = name;
      }
      paint();
    });

    doc.addEventListener('pointerdown', (event) => {
      if (!menu.contains(event.target)) closeMenu();
      if (!notice.contains(event.target)) hideNotice();
    });
    const scroller = doc.getElementById('overlayBody');
    if (scroller) scroller.addEventListener('scroll', closeMenu, { passive: true });
    win.addEventListener('resize', closeMenu);

    // A new game or a hidden overlay starts with nothing picked and nothing open.
    function reset() {
      cancel();
      hideNotice();
      selected.clear();
      anchor = '';
    }

    return { refresh, paint, reset, dismiss, cancel, toggle, openForRow, selection: () => [...selected], isOpen: () => !menu.hidden || !dialog.hidden };
  }

  const exported = { create };
  if (typeof module === 'object' && module.exports) module.exports = exported;
  else window.OverlayActions = exported;
})();
