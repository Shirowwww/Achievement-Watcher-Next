'use strict';

/*
  Pictures of controller buttons (resources/img/controllers, Kenney's CC0 prompts), in the set of the
  pad that is connected: Xbox or PlayStation. A layout with no set (Switch) keeps the button's name.
  Loaded by the overlay page as window.ControllerIcons and required by tests.
*/
(function (root, factory) {
  const exported = factory();
  if (typeof module === 'object' && module.exports) module.exports = exported;
  if (typeof window !== 'undefined') window.ControllerIcons = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const FILES = {
    xbox: {
      A: 'xbox-a.svg',
      B: 'xbox-b.svg',
      X: 'xbox-x.svg',
      Y: 'xbox-y.svg',
      BACK: 'xbox-view.svg',
      START: 'xbox-menu.svg',
      GUIDE: 'xbox-guide.svg',
      LEFT_SHOULDER: 'xbox-lb.svg',
      RIGHT_SHOULDER: 'xbox-rb.svg',
      LEFT_TRIGGER: 'xbox-lt.svg',
      RIGHT_TRIGGER: 'xbox-rt.svg',
      LEFT_THUMB: 'xbox-ls.svg',
      RIGHT_THUMB: 'xbox-rs.svg',
    },
    playstation: {
      A: 'playstation-cross.svg',
      B: 'playstation-circle.svg',
      X: 'playstation-square.svg',
      Y: 'playstation-triangle.svg',
      BACK: 'playstation-share.svg',
      START: 'playstation-options.svg',
      GUIDE: 'playstation-home.svg',
      LEFT_SHOULDER: 'playstation-l1.svg',
      RIGHT_SHOULDER: 'playstation-r1.svg',
      LEFT_TRIGGER: 'playstation-l2.svg',
      RIGHT_TRIGGER: 'playstation-r2.svg',
      LEFT_THUMB: 'playstation-l3.svg',
      RIGHT_THUMB: 'playstation-r3.svg',
    },
  };
  // The same picture whatever the pad.
  const SHARED = {
    DPAD: 'dpad.svg',
    DPAD_UP: 'dpad.svg',
    DPAD_DOWN: 'dpad.svg',
    DPAD_LEFT: 'dpad.svg',
    DPAD_RIGHT: 'dpad.svg',
    LEFT_STICK: 'stick-left.svg',
    RIGHT_STICK: 'stick-right.svg',
  };
  // Coloured face buttons keep their colours; the rest are white outlines.
  const COLOURED = new Set(['A', 'B', 'X', 'Y']);

  // 'xbox', 'playstation' or null for a resolved layout (ControllerLabels.resolveControllerLayout).
  function familyOf(layout) {
    return layout === 'xbox' || layout === 'playstation' ? layout : null;
  }

  function iconFile(button, layout) {
    const name = String(button || '').toUpperCase();
    if (SHARED[name]) return SHARED[name];
    const family = familyOf(layout);
    return (family && FILES[family][name]) || null;
  }

  /*
    A badge for one button: its picture when the set has one, its name otherwise. The name is kept as
    the accessible label and tooltip either way, so a screen reader still reads "LB".
  */
  function badge(doc, button, { layout, label, base = '../resources/img/controllers/' } = {}) {
    const text = String(label || button || '');
    const span = doc.createElement('span');
    const file = iconFile(button, layout);
    if (!file) {
      span.className = 'gamepad-key';
      span.textContent = text;
      return span;
    }
    span.className = 'controller-icon';
    span.setAttribute('role', 'img');
    span.setAttribute('aria-label', text);
    span.title = text;
    const image = doc.createElement('img');
    image.src = base + file;
    image.alt = '';
    image.draggable = false;
    if (!COLOURED.has(String(button).toUpperCase())) image.className = 'controller-icon-outline';
    span.appendChild(image);
    return span;
  }

  return { FILES, SHARED, familyOf, iconFile, badge };
});
