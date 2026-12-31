/*
  The rest of the home page: the picker of the app's screens, the game scenes, the preset ring,
  the entrances, what answers the pointer and the video tour. Without script the page is whole and
  still.
*/
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var observes = 'IntersectionObserver' in window;

  function each(selector, fn) {
    Array.prototype.forEach.call(document.querySelectorAll(selector), fn);
  }

  function emit(name, detail) {
    document.dispatchEvent(new CustomEvent(name, { detail: detail || {} }));
  }

  function t(key, fallback) {
    return window.awI18n ? window.awI18n.t(key, fallback) : fallback;
  }

  // Marks a heavy block once the page has come that close to it, which is when its pictures and
  // frames may load.
  function setupNear(selector, margin) {
    var blocks = document.querySelectorAll(selector);
    function near(block) {
      block.classList.add('is-near');
    }
    if (!observes) return Array.prototype.forEach.call(blocks, near);
    var watcher = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          near(entry.target);
          watcher.unobserve(entry.target);
        });
      },
      { rootMargin: margin }
    );
    Array.prototype.forEach.call(blocks, function (block) {
      watcher.observe(block);
    });
  }

  // --- the app's screens ------------------------------------------------------------------------

  /*
    Wide enough for two columns, each title becomes a button that opens its line and its picture.
    Narrower, the five screens simply follow each other and the titles stay titles.
  */
  function setupScreens() {
    var box = document.querySelector('[data-screens]');
    if (!box) return;
    var screens = Array.prototype.slice.call(box.querySelectorAll('[data-screen]'));
    var wide = window.matchMedia('(min-width: 961px)');
    var seen = new Set();
    document.addEventListener('aw-play-reset', function () {
      seen.clear();
    });

    function saw(screen) {
      seen.add(screen);
      screen.classList.add('is-seen');
      if (seen.size === screens.length) emit('aw-screens-seen');
    }

    function open(screen) {
      screens.forEach(function (other) {
        var on = other === screen;
        other.classList.toggle('is-on', on);
        var button = other.querySelector('h3 button');
        if (button) button.setAttribute('aria-expanded', String(on));
      });
      saw(screen);
    }

    function arrange() {
      box.classList.toggle('is-picker', wide.matches);
      screens.forEach(function (screen) {
        var title = screen.querySelector('h3');
        var button = title.querySelector('button');
        if (wide.matches && !button) {
          button = document.createElement('button');
          button.type = 'button';
          button.setAttribute('aria-controls', screen.querySelector('.screen-more').id);
          button.append.apply(button, title.childNodes);
          button.addEventListener('click', function () {
            open(screen);
          });
          title.append(button);
        } else if (!wide.matches && button) {
          button.replaceWith.apply(button, button.childNodes);
        }
        // A picture stacked under the others is still "lazy": ask for it when the picker is near.
        screen.querySelector('img').loading = 'lazy';
      });
      if (wide.matches) open(box.querySelector('.is-on') || screens[0]);
    }

    wide.addEventListener('change', arrange);
    arrange();

    // One picture shows at a time: the other four are asked for when a hand comes to the titles.
    ['pointerover', 'focusin'].forEach(function (event) {
      box.addEventListener(
        event,
        function () {
          box.classList.add('is-near');
        },
        { once: true }
      );
    });

    if (!observes) return;
    var watcher = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting && !wide.matches) saw(entry.target);
        });
      },
      { threshold: 0.5 }
    );
    screens.forEach(function (screen) {
      watcher.observe(screen);
    });
  }

  // --- the game scene ---------------------------------------------------------------------------

  /*
    One turn per game: the objective in the HUD, then the unlock it earns, in the preset of that turn.
    card and icon are its number in assets/js/wall.js and its place on the sheet; count is what the HUD
    measures meanwhile.
  */
  var TURNS = [
    { scene: 'summit', preset: 'aw-next', state: 'normal', card: 0, icon: [0, 0], count: { from: 4806, to: 4861, unit: 'm' } },
    { scene: 'heist', preset: 'steam-modern', state: 'rare', card: 10, icon: [2, 1], count: { from: 1840000, to: 2000000, unit: '$' } },
    { scene: 'relic', preset: 'xbox', state: 'normal', card: 11, icon: [3, 1], count: { from: 64, to: 0, unit: 'm' } },
  ];
  var PAUSE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zm8 0h4v14h-4z"/></svg>';
  var PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15L19.5 12z"/></svg>';
  var CLIMB_MS = 1700;
  var POPUP_DELAY_MS = 450;
  var SHOT_DELAY_MS = 900;
  var TURN_MS = 8500;
  var FADE_MS = 200;

  function setupGame() {
    var game = document.querySelector('[data-game]');
    var frame = game && game.querySelector('[data-preset-frame]');
    if (!game || !frame) return;
    var goal = game.querySelector('[data-hud-goal]');
    var count = game.querySelector('[data-hud-count]');
    var unit = game.querySelector('[data-hud-unit]');
    var clip = game.querySelector('[data-clip-file]');
    var scenes = game.querySelectorAll('.scene');
    var turn = 0;
    var timers = [];
    var visible = false;
    var paused = false;
    var button = game.querySelector('[data-game-pause]');

    function later(fn, ms) {
      timers.push(window.setTimeout(fn, ms));
    }

    function cardOf(current) {
      return window.awCard ? window.awCard(current.card) : null;
    }

    function play(current) {
      var cell = { x: current.icon[0], y: current.icon[1] };
      if (window.awDrop) window.awDrop(frame, cell, cardOf(current), current.state);
    }

    // A picture is only asked for once its scene is marked ready.
    function ready(current) {
      game.querySelector('.scene[data-scene="' + current.scene + '"]').classList.add('is-ready');
    }

    function show(current) {
      ready(current);
      game.setAttribute('data-scene', current.scene);
      Array.prototype.forEach.call(scenes, function (scene) {
        scene.classList.toggle('is-on', scene.getAttribute('data-scene') === current.scene);
      });
      name(current);
      unit.textContent = current.count.unit;
      measure(current.count, 0);
    }

    function name(current) {
      var card = cardOf(current);
      if (!card) return;
      goal.textContent = card.description.replace(/[.。]$/, '');
      clip.textContent = card.gameName + ' - ' + card.displayName + '.mp4';
    }

    function measure(range, t) {
      count.textContent = Math.round(range.from + (range.to - range.from) * t).toLocaleString(document.documentElement.lang || 'en').replace(/\u202f/g, '\u00a0');
    }

    function run(range) {
      var start = performance.now();
      function tick(now) {
        var t = paused ? 1 : Math.min(1, (now - start) / CLIMB_MS);
        measure(range, t);
        if (t < 1) window.requestAnimationFrame(tick);
      }
      window.requestAnimationFrame(tick);
    }

    // The climb, the tick in the HUD, the popup, then the screenshot: the order a player lives it in.
    function perform(current) {
      game.classList.remove('is-climbing', 'is-goal', 'is-shot');
      game.style.setProperty('--climb', CLIMB_MS + 'ms');
      // The unlock sits halfway along the clip, as it does in the saved file.
      game.style.setProperty('--clip', 2 * (CLIMB_MS + POPUP_DELAY_MS) + 'ms');
      void game.offsetWidth;
      game.classList.add('is-climbing');
      run(current.count);
      later(function () {
        game.classList.add('is-goal');
      }, CLIMB_MS);
      later(function () {
        play(current);
        // Whoever stayed this long will see the next scene.
        if (visible) ready(TURNS[(TURNS.indexOf(current) + 1) % TURNS.length]);
      }, CLIMB_MS + POPUP_DELAY_MS);
      later(function () {
        game.classList.add('is-shot');
      }, CLIMB_MS + POPUP_DELAY_MS + SHOT_DELAY_MS);
    }

    // The end of a turn, held: the objective ticked, the popup up, the clip saved.
    function settle(current) {
      game.classList.add('is-goal', 'is-shot');
      measure(current.count, 1);
      play(current);
    }

    function halt() {
      timers.forEach(window.clearTimeout);
      timers = [];
    }

    var loads = 0;
    function load(index) {
      var current = TURNS[index];
      var mine = (loads += 1);
      halt();
      game.classList.remove('is-climbing', 'is-goal', 'is-shot');
      show(current);
      frame.classList.add('is-switching');
      later(function () {
        frame.addEventListener(
          'load',
          function () {
            // Asked for again before it arrived: the later call plays it.
            if (mine !== loads) return;
            frame.classList.remove('is-switching');
            if (paused) return settle(current);
            perform(current);
            later(function () {
              turn = (turn + 1) % TURNS.length;
              if (visible) load(turn);
            }, TURN_MS);
          },
          { once: true }
        );
        frame.src = 'assets/preset/' + current.preset + '/index.html?hold';
      }, FADE_MS);
    }

    // The words may arrive after the scene is up.
    document.addEventListener('aw-cards-said', function () {
      name(TURNS[turn]);
      if (reduced || !observes || paused) settle(TURNS[turn]);
    });

    if (reduced || !observes) {
      show(TURNS[0]);
      settle(TURNS[0]);
      frame.addEventListener('load', function () {
        play(TURNS[0]);
      });
      return;
    }

    function label() {
      button.innerHTML = paused ? PLAY : PAUSE;
      button.setAttribute('aria-label', paused ? t('ingame.play', 'Play') : t('ingame.pause', 'Pause'));
    }
    button.addEventListener('click', function () {
      paused = !paused;
      game.classList.toggle('is-paused', paused);
      label();
      if (!paused) return load(turn);
      // Between two scenes, the next one arrives first, and stops on its last picture.
      if (frame.classList.contains('is-switching')) return;
      halt();
      settle(TURNS[turn]);
    });
    document.addEventListener('aw-i18n-applied', label);
    label();
    button.hidden = false;

    // It plays while it can be seen, and starts its turn again when it comes back.
    var onScreen = false;
    function resume() {
      var before = visible;
      visible = !document.hidden && onScreen;
      if (visible && !before && !paused) load(turn);
    }
    document.addEventListener('visibilitychange', resume);
    new IntersectionObserver(
      function (entries) {
        onScreen = entries[entries.length - 1].isIntersecting;
        resume();
      },
      { threshold: 0.35 }
    ).observe(game);
  }

  // --- the preset ring --------------------------------------------------------------------------

  var SWIPE_PX = 40;
  // Neighbours beyond this one are out of the layout, so their frames load only when they come near.
  var RING_REACH = 2;
  var RING_WIDE_PX = 1700;
  var RING_MIN_PX = 900;

  /*
    The tab list stays the control (site.js selects the tab and describes the preset); the ring only
    turns to whatever is selected, and turning it by hand presses the tab.
  */
  function setupCarousel() {
    var ring = document.querySelector('[data-carousel]');
    var tabs = document.querySelector('[data-preset-tabs]');
    if (!ring || !tabs) return;
    var slides = Array.prototype.slice.call(ring.querySelectorAll('[data-slide]'));
    var active = 0;

    function place() {
      var count = slides.length;
      slides.forEach(function (slide, index) {
        var offset = index - active;
        if (offset > count / 2) offset -= count;
        if (offset < -count / 2) offset += count;
        var distance = Math.abs(offset);
        slide.style.setProperty('--d', String(offset));
        slide.style.setProperty('--a', String(distance));
        slide.classList.toggle('is-active', offset === 0);
        slide.classList.toggle('is-far', distance > (ring.clientWidth < RING_WIDE_PX ? 1 : RING_REACH));
        slide.classList.toggle('is-parked', distance > (ring.classList.contains('is-flat') ? 1 : RING_REACH));
        slide.setAttribute('aria-hidden', String(offset !== 0));
      });
    }

    function currentState() {
      var pressed = document.querySelector('[data-state-tabs] [aria-pressed="true"]');
      return (pressed && pressed.getAttribute('data-state')) || 'normal';
    }

    function press(index) {
      var count = slides.length;
      var slug = slides[((index % count) + count) % count].getAttribute('data-slide');
      var tab = tabs.querySelector('[data-preset="' + slug + '"]');
      if (tab) tab.click();
    }

    document.addEventListener('aw-preset-select', function (event) {
      var slug = event.detail && event.detail.slug;
      emit('aw-preset-tried', { slug: slug });
      var index = slides.findIndex(function (slide) {
        return slide.getAttribute('data-slide') === slug;
      });
      if (index < 0 || index === active) return;
      active = index;
      place();
      // The preset that comes round to the front plays its entry again, as it would on screen.
      var frame = slides[active].querySelector('iframe');
      if (frame && window.awPlayState) window.awPlayState(frame, currentState());
    });

    ring.addEventListener('click', function (event) {
      var slide = event.target.closest('[data-slide]');
      if (slide && !slide.classList.contains('is-active')) press(slides.indexOf(slide));
    });

    each('[data-turn]', function (button) {
      button.addEventListener('click', function () {
        press(active + Number(button.getAttribute('data-turn')));
      });
    });

    var startX = null;
    ring.addEventListener('pointerdown', function (event) {
      startX = event.clientX;
    });
    ring.addEventListener('pointerup', function (event) {
      if (startX === null) return;
      var moved = event.clientX - startX;
      startX = null;
      if (Math.abs(moved) > SWIPE_PX) press(active + (moved < 0 ? 1 : -1));
    });

    var webkit = Boolean(window.CSS && window.CSS.supports('font', '-apple-system-body'));
    function flatten() {
      ring.classList.toggle('is-flat', webkit || ring.clientWidth < RING_MIN_PX);
      place();
    }
    window.addEventListener('resize', flatten);
    flatten();
  }

  // --- entrances --------------------------------------------------------------------------------

  // Each heading becomes a row of words, so they can come up one after the other. The translation
  // overlay rewrites the text, so the words are cut again every time it does.
  function splitWords(node) {
    var words = node.textContent.trim().split(/\s+/);
    node.textContent = '';
    words.forEach(function (word, index) {
      if (index) node.appendChild(document.createTextNode(' '));
      var span = document.createElement('span');
      span.className = 'w';
      span.style.setProperty('--w', String(index));
      span.textContent = word;
      node.appendChild(span);
    });
  }

  function setupEntrances() {
    if (!observes) {
      each('[data-unlock]', function (group) {
        group.classList.add('is-in');
      });
      return;
    }
    each('.source', function (card, index) {
      card.style.setProperty('--i', String(index % 6));
    });
    each('[data-unlock]', function (group) {
      Array.prototype.forEach.call(group.children, function (child, index) {
        child.style.setProperty('--i', String(index));
      });
    });
    function cut() {
      each('.section-title', splitWords);
    }
    if (!reduced) {
      each('.section-title', function (title) {
        title.setAttribute('data-split', '');
      });
      cut();
      document.addEventListener('aw-i18n-applied', cut);
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          var fold = entry.rootBounds ? entry.rootBounds.bottom : window.innerHeight;
          if (entry.isIntersecting) entry.target.classList.add('is-in');
          else if (entry.target.hasAttribute('data-split') && entry.boundingClientRect.top >= fold) entry.target.classList.remove('is-in');
        });
      },
      { rootMargin: '0px 0px -10% 0px', threshold: 0.15 }
    );
    each('[data-split], [data-unlock]', function (node) {
      observer.observe(node);
    });
  }

  // --- what answers the pointer -----------------------------------------------------------------

  var TILT_X_DEG = 3;
  var TILT_Y_DEG = 4;

  function setupTilt() {
    if (reduced || !finePointer) return;
    each('[data-tilt]', function (shot) {
      var frame = 0;
      shot.addEventListener('pointermove', function (event) {
        var box = shot.getBoundingClientRect();
        var x = (event.clientX - box.left) / box.width - 0.5;
        var y = (event.clientY - box.top) / box.height - 0.5;
        window.cancelAnimationFrame(frame);
        frame = window.requestAnimationFrame(function () {
          shot.classList.add('is-tilting');
          shot.style.setProperty('--rx', (-y * TILT_X_DEG).toFixed(2) + 'deg');
          shot.style.setProperty('--ry', (x * TILT_Y_DEG).toFixed(2) + 'deg');
        });
      });
      shot.addEventListener('pointerleave', function () {
        window.cancelAnimationFrame(frame);
        shot.classList.remove('is-tilting');
        shot.style.removeProperty('--rx');
        shot.style.removeProperty('--ry');
      });
    });
  }

  function setupGlow() {
    if (!finePointer) return;
    each('.extras', function (list) {
      list.addEventListener(
        'pointermove',
        function () {
          list.classList.add('is-pointed');
        },
        { once: true }
      );
    });
    each('.source', function (card) {
      card.setAttribute('data-glow', '');
      card.addEventListener(
        'pointermove',
        function (event) {
          var box = card.getBoundingClientRect();
          card.style.setProperty('--gx', Math.round(event.clientX - box.left) + 'px');
          card.style.setProperty('--gy', Math.round(event.clientY - box.top) + 'px');
        },
        { passive: true }
      );
    });
  }

  // --- the video tour ---------------------------------------------------------------------------

  // Opened from the button at the top, or straight away on #tour (the README's link).
  function setupTour() {
    var dialog = document.getElementById('tour');
    var trigger = document.querySelector('[data-tour]');
    if (!dialog || !trigger) return;
    var video = dialog.querySelector('video');
    function open() {
      dialog.showModal();
      emit('aw-tour-open');
      video.currentTime = 0;
      video.play().catch(function () {
        /* a browser that refuses sound without a click shows the play button */
      });
    }
    trigger.addEventListener('click', open);
    dialog.querySelector('[data-tour-close]').addEventListener('click', function () {
      dialog.close();
    });
    dialog.addEventListener('click', function (event) {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', function () {
      video.pause();
    });
    // Once play.js listens too: it comes after this file.
    if (window.location.hash === '#tour') document.addEventListener('DOMContentLoaded', open, { once: true });
  }

  setupNear('.screen-shot', '400px 0px');
  setupNear('[data-carousel], [data-game]', '600px 0px');
  setupScreens();
  setupGame();
  setupCarousel();
  setupEntrances();
  setupTilt();
  setupGlow();
  setupTour();
})();
