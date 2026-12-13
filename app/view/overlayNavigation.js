/*
  The overlay driven by a controller in the held control mode (the Watchdog's move binding): the
  d-pad walks the filters, the group headings, the rows and the buttons in a row, A presses what it
  reached (or picks the row), X opens the achievement menu, B steps back. Inside the menu, the date
  card or the options panel, the d-pad only walks that. A highlight only: no key is sent anywhere.
*/
(function () {
  'use strict';

  const SETTINGS_CONTROLS = 'button, select, input[type="range"], input[type="checkbox"], input[type="text"]';

  function create({ list, actions, settings, closeSettings, doc = document }) {
    let active = false;
    let lineKey = '';
    let lineIndex = 0;
    let column = 0;
    let scopeKey = 'base';
    let scopeIndex = 0;
    let highlighted = null;

    const shown = (element) => Boolean(element) && !element.hidden && element.getClientRects().length > 0;
    const usable = (element) => shown(element) && !element.disabled;
    const buttonsIn = (element) => [...((element && element.querySelectorAll('button')) || [])].filter(usable);

    // The base view as lines: the filters, then each heading and row; a row's own buttons are its columns.
    function lines() {
      const result = [];
      const filters = [...doc.querySelectorAll('#overlay-filters .filter-pill')].filter(usable);
      if (filters.length) result.push({ key: 'filters', items: filters });
      for (const child of list.children) {
        if (!shown(child)) continue;
        if (child.matches('.overlay-group-head')) result.push({ key: `group:${child.dataset.group}`, items: [child] });
        else if (child.matches('.overlay-row[data-name]')) result.push({ key: `row:${child.dataset.name}`, items: [child, ...buttonsIn(child)] });
      }
      return result;
    }

    // What the d-pad is confined to: an open card, an open menu, the options panel, or the list.
    function scope() {
      const dialog = doc.getElementById('overlayAchievementDialog');
      if (shown(dialog)) return { key: 'dialog', items: [...dialog.querySelectorAll('button, input')].filter(usable) };
      const menu = doc.getElementById('overlayAchievementMenu');
      if (shown(menu)) return { key: 'menu', items: buttonsIn(menu) };
      if (settings && settings.classList.contains('open')) return { key: 'settings', items: [...settings.querySelectorAll(SETTINGS_CONTROLS)].filter(usable) };
      return { key: 'base', items: null };
    }

    function paint(element) {
      if (highlighted && highlighted !== element) highlighted.classList.remove('overlay-nav-focus');
      highlighted = element || null;
      if (!highlighted) return;
      highlighted.classList.add('overlay-nav-focus');
      highlighted.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    function current() {
      const where = scope();
      if (where.key !== 'base') {
        if (scopeKey !== where.key) scopeIndex = 0;
        scopeKey = where.key;
        scopeIndex = Math.max(0, Math.min(scopeIndex, where.items.length - 1));
        return { where, element: where.items[scopeIndex] || null };
      }
      scopeKey = 'base';
      const all = lines();
      let index = all.findIndex((line) => line.key === lineKey);
      // The line it was on went away (a fold, a filter): stay at the same height, else start at the first row.
      if (index < 0) index = lineKey ? Math.min(lineIndex, all.length - 1) : Math.max(0, all.findIndex((line) => line.key.startsWith('row:')));
      const line = all[index];
      if (!line) return { where, element: null };
      lineIndex = index;
      lineKey = line.key;
      column = Math.min(column, line.items.length - 1);
      return { where, element: line.items[column], all };
    }

    function refresh() {
      paint(active ? current().element : null);
    }

    function step(direction) {
      const { where, all } = current();
      const backward = direction === 'up' || direction === 'left';
      if (where.key !== 'base') {
        const control = where.items[scopeIndex];
        // Left and right change a value in the options panel, as on a keyboard.
        if (where.key === 'settings' && control && (direction === 'left' || direction === 'right') && adjust(control, backward ? -1 : 1)) return;
        if (!where.items.length) return;
        scopeIndex = (scopeIndex + (backward ? -1 : 1) + where.items.length) % where.items.length;
        return;
      }
      if (!all || !all.length) return;
      if (direction === 'up' || direction === 'down') {
        lineIndex = Math.max(0, Math.min(all.length - 1, lineIndex + (backward ? -1 : 1)));
        lineKey = all[lineIndex].key;
        column = 0;
      } else {
        column = Math.max(0, Math.min(all[lineIndex].items.length - 1, column + (backward ? -1 : 1)));
      }
    }

    function adjust(control, delta) {
      if (control.matches('select')) {
        const next = Math.max(0, Math.min(control.options.length - 1, control.selectedIndex + delta));
        if (next !== control.selectedIndex) {
          control.selectedIndex = next;
          control.dispatchEvent(new Event('change', { bubbles: true }));
        }
        return true;
      }
      if (control.matches('input[type="range"]')) {
        if (delta < 0) control.stepDown();
        else control.stepUp();
        control.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
      }
      return false;
    }

    function activate() {
      const { element } = current();
      if (!element) return;
      if (element.matches('.overlay-row')) actions.toggle(element);
      else if (element.matches('input[type="checkbox"]')) element.click();
      else if (element.matches('select')) adjust(element, 1);
      else if (element.matches('input')) element.focus();
      else element.click();
    }

    function context() {
      const { where, element } = current();
      if (where.key !== 'base' || !element) return;
      const row = element.closest('.overlay-row[data-name]');
      if (row) actions.openForRow(row);
    }

    function back() {
      const { where } = current();
      if (where.key === 'dialog' || where.key === 'menu') actions.cancel();
      else if (where.key === 'settings') closeSettings();
      else actions.dismiss();
    }

    function handle(command) {
      if (!active || !command) return;
      const { action, direction } = command;
      if (action === 'navigate' && ['up', 'down', 'left', 'right'].includes(direction)) step(direction);
      else if (action === 'activate') activate();
      else if (action === 'context') context();
      else if (action === 'back') back();
      else return;
      refresh();
    }

    function setActive(value) {
      active = value === true;
      doc.documentElement.classList.toggle('overlay-control-mode', active);
      refresh();
    }

    // A fold, a filter or a redraw replaced the element under the highlight.
    const observer = typeof MutationObserver === 'function' ? new MutationObserver(() => {
      if (active && highlighted && !highlighted.isConnected) refresh();
    }) : null;
    if (observer) observer.observe(doc.body, { childList: true, subtree: true });

    return { handle, setActive, refresh, isActive: () => active };
  }

  const exported = { create };
  if (typeof module === 'object' && module.exports) module.exports = exported;
  else window.OverlayNavigation = exported;
})();
