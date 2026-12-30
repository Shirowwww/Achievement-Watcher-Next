/*
  The page side of a SAN custom runtime (see runtime.js): the card's own size and paint room, and
  for the Xbox Series X adapter its plate fitted to the text, its tint and its laurels. Ported from
  PSerban93/Achievements (utils/san-custom-runtime-view.js); nothing here comes from the theme but
  numbers and the preset's own picture names.
*/
(function (root) {
  'use strict';
  var XBOX_ADAPTER = 'xbox-series-x-v1';
  var FONT_WAIT_MS = 1000;
  // SAN's window is the card plus 25px a side; its viewport units measure that window.
  var SAN_ROOM = 50;
  var TINT_FILTERS =
    '<defs><filter id="san-xbox-tint" color-interpolation-filters="sRGB"><feComponentTransfer in="SourceGraphic" result="solidSource"><feFuncA type="gamma" exponent="0.55" amplitude="1" offset="0"/></feComponentTransfer><feFlood flood-color="var(--secondarycolor)" result="flood"/><feBlend in="flood" in2="solidSource" mode="screen" result="luminous"/><feComposite in="luminous" in2="flood" operator="arithmetic" k1="0" k2="0.65" k3="0.45" k4="0" result="crystal"/><feComposite in="crystal" in2="solidSource" operator="in"/></filter>' +
    '<filter id="san-xbox-tint-star" color-interpolation-filters="sRGB"><feFlood flood-color="var(--secondarycolor)" result="flood"/><feBlend in="flood" in2="SourceGraphic" mode="screen" result="luminousColor"/><feComposite in="luminousColor" in2="flood" operator="arithmetic" k1="0" k2="0.76" k3="0.26" k4="0" result="crystal"/><feComposite in="crystal" in2="SourceGraphic" operator="in"/></filter></defs>';

  var controller = null;

  function reset() {
    if (controller) controller.abort();
    controller = null;
    var svg = document.getElementById('san-xbox-tint-svg');
    if (svg) svg.remove();
    var laurel = document.getElementById('laurel');
    if (laurel) laurel.remove();
    var body = document.body;
    ['justifySelf', 'margin', 'overflowClipMargin'].forEach(function (key) {
      body.style[key] = '';
    });
    body.removeAttribute('data-san-custom-runtime');
    body.removeAttribute('data-san-preparing');
  }

  function toMs(value) {
    var text = String(value || '').trim();
    return (parseFloat(text) || 0) * (text.endsWith('ms') ? 1 : 1000);
  }

  // The width an element's text takes in its own font, its padlock and score prefix included.
  function measurer() {
    var canvas = document.createElement('canvas');
    var context = canvas.getContext('2d');
    var measure = function (element, text) {
      if (!context || !element || !text) return 0;
      context.font = getComputedStyle(element).font;
      return context.measureText(text).width;
    };
    var row = function (element) {
      var width = measure(element, element.textContent.trim());
      var hidden = element.querySelector('#hiddenicon');
      if (hidden) {
        var style = getComputedStyle(hidden);
        width += (parseFloat(style.width) || 0) + (parseFloat(style.marginRight) || 0);
      }
      var before = getComputedStyle(element, '::before');
      if (before.content && ['none', 'normal', '""'].indexOf(before.content) === -1) {
        var prefix = element.hasAttribute('gs') ? (element.getAttribute('gs') || '') + (element.getAttribute('unit') || '') + ' - ' : before.content.replace(/^["']|["']$/g, '');
        width += measure(element, prefix) + (parseFloat(before.paddingLeft) || 0);
      }
      return width;
    };
    return { measure: measure, row: row };
  }

  // The plate grows with its text, between SAN's shortest and longest line, inside its own width.
  function fitPlate(dims, platinum, widened) {
    var rows = ['unlockmsg', 'title', 'desc']
      .map(function (id) {
        return document.getElementById(id);
      })
      .filter(Boolean);
    if (!rows.length) return;
    var m = measurer();
    var minText = m.measure(rows[0], 'Achievement unlocked');
    var maxText = m.measure(rows[0], platinum ? 'Completed all 999 original achievements' : 'Rare achievement unlocked - 10.0%');
    var current = Math.max.apply(null, [0].concat(rows.map(m.row)));
    var target = Math.max(minText, Math.min(maxText, current));
    var available = dims.width - dims.offset * 2;
    var width = Math.max(50, Math.min(available > 0 ? available : Infinity, Math.round(target + 87)));
    document.documentElement.style.setProperty('--notifywidth', Math.round(width * widened) + 'px');
  }

  function showLaurel(src, opts, signal, later) {
    var wrapper = document.getElementById('achiconwrapper');
    if (!wrapper || !src) return;
    var image = document.createElement('img');
    image.id = 'laurel';
    image.draggable = false;
    image.alt = '';
    var start = performance.now();
    var css = getComputedStyle(document.documentElement);
    var transition = toMs(css.getPropertyValue('--transition'));
    var hold = toMs(css.getPropertyValue('--holdtime'));
    var started = false;
    var show = function () {
      if (started || signal.aborted) return;
      started = true;
      // A fresh URL restarts the animated picture on every notification.
      var url = new URL(src, document.baseURI);
      if (url.protocol === 'file:' || url.protocol === 'http:' || url.protocol === 'https:') url.searchParams.set('replay', Date.now() + '-' + performance.now());
      image.src = url.href;
      image.classList.add('show');
    };
    wrapper.appendChild(image);
    var card = document.getElementById('achcont');
    if (card) {
      card.addEventListener(
        'animationend',
        function (event) {
          if (event.animationName !== 'expand') return;
          later(show, opts.platinum ? Math.max(0, 2500 - (performance.now() - start)) : 0);
        },
        { signal: signal }
      );
    }
    later(show, Math.max(opts.platinum ? 2500 : 0, transition * 8 + hold + 30));
  }

  /*
    Applies a runtime to the card just drawn. `runtime` is the theme's cleaned block; `opts`:
    { type, platinum, pos, url, stretch }. Resolves once the card may play: fonts are in, the plate fitted.
  */
  function apply(runtime, opts) {
    reset();
    if (!runtime) return Promise.resolve();
    var body = document.body;
    var html = document.documentElement;
    body.setAttribute('data-san-custom-runtime', runtime.adapter || 'css');
    var dims = runtime.dimensions;
    var stretch = opts.stretch || { width: 1, height: 1 };
    if (dims) {
      html.style.setProperty('--notifywidth', Math.round(dims.width * stretch.width) + 'px');
      html.style.setProperty('--notifyheight', Math.round(dims.height * stretch.height) + 'px');
      html.style.setProperty('--sanvw', (dims.width + SAN_ROOM) / 100 + 'px');
      html.style.setProperty('--sanvh', (dims.height + SAN_ROOM) / 100 + 'px');
    }
    var pad = Number(runtime.paintPadding) || 0;
    if (pad) {
      body.style.margin = pad + 'px';
      body.style.overflowClipMargin = Math.max(25, pad) + 'px';
    }
    // The plate keeps to the screen edge it slides in from, whatever width its text gives it.
    var pos = String(opts.pos || '');
    var side = pos.indexOf('right') !== -1 ? 'end' : pos.indexOf('left') !== -1 ? 'start' : 'center';
    html.style.justifyContent = side;
    body.style.justifySelf = side;
    if (runtime.adapter !== XBOX_ADAPTER) return Promise.resolve();

    var current = new AbortController();
    controller = current;
    var signal = current.signal;
    var timers = [];
    var later = function (fn, delay) {
      timers.push(
        setTimeout(function () {
          if (!signal.aborted) fn();
        }, delay)
      );
    };
    signal.addEventListener(
      'abort',
      function () {
        timers.forEach(clearTimeout);
      },
      { once: true }
    );
    // Held still while the fonts load, so the plate and the laurels start with the card.
    body.setAttribute('data-san-preparing', '');
    var fontsReady = (document.fonts && document.fonts.ready) || Promise.resolve();
    var timeout = new Promise(function (resolve) {
      later(resolve, FONT_WAIT_MS);
      signal.addEventListener('abort', resolve, { once: true });
    });
    return Promise.race([fontsReady, timeout]).then(function () {
      if (signal.aborted) return;
      fitPlate(dims || { width: 420, height: 50, offset: 20 }, opts.platinum, stretch.width);
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.id = 'san-xbox-tint-svg';
      svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none';
      svg.innerHTML = TINT_FILTERS;
      body.appendChild(svg);
      var assets = runtime.assets || {};
      var laurel = opts.platinum ? assets.platinumLaurel : opts.type === 'rare' ? assets.rareLaurel : '';
      if (laurel) showLaurel(opts.url ? opts.url(laurel) : laurel, opts, signal, later);
      body.removeAttribute('data-san-preparing');
    });
  }

  root.AWSanRuntime = { reset: reset, apply: apply, XBOX_ADAPTER: XBOX_ADAPTER };
})(typeof self !== 'undefined' ? self : this);
