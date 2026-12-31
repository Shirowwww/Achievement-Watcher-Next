/*
  Behaviour shared by the home page and the preset gallery.

  Everything here is progressive: with scripting off the pages still read, still navigate and still
  link to every download. What this adds is the theme toggle, the mobile menu, the live preset
  previews and the release line under the download button.
*/
(function () {
  'use strict';

  var root = document.documentElement;
  var body = document.body;
  var basePath = (body && body.dataset.root) || '.';

  function base(path) {
    return basePath.replace(/\/$/, '') + '/' + path;
  }

  function t(key, fallback) {
    return window.awI18n ? window.awI18n.t(key, fallback) : fallback;
  }

  // The font has no narrow no-break space, and what stands in for it leaves no gap.
  var NBSP = '\u00a0';

  // A file size the way the page's language writes it: 137 MB, 137 Mo, 137 МБ. The K stays a capital,
  // as in the galleries' own sentences.
  window.awSize = function (bytes) {
    var megabytes = bytes >= 1048576;
    var amount = Math.max(1, Math.round(bytes / (megabytes ? 1048576 : 1024)));
    try {
      return new Intl.NumberFormat(root.lang || 'en', { style: 'unit', unit: megabytes ? 'megabyte' : 'kilobyte' }).format(amount).replace(/[kк]/, function (letter) {
        return letter.toUpperCase();
      }).replace(/\u202f/g, NBSP);
    } catch (err) {
      return amount + (megabytes ? ' MB' : ' KB');
    }
  };

  // --- theme ----------------------------------------------------------------------------------

  var SUN =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-13.2a1 1 0 0 1-1-1V1.6a1 1 0 1 1 2 0v1.2a1 1 0 0 1-1 1zm0 19.6a1 1 0 0 1-1-1v-1.2a1 1 0 1 1 2 0v1.2a1 1 0 0 1-1 1zM3.8 12a1 1 0 0 1-1 1H1.6a1 1 0 1 1 0-2h1.2a1 1 0 0 1 1 1zm19.6 0a1 1 0 0 1-1 1h-1.2a1 1 0 1 1 0-2h1.2a1 1 0 0 1 1 1zM5.6 5.6a1 1 0 0 1 0-1.4l.9-.9a1 1 0 0 1 1.4 1.4l-.9.9a1 1 0 0 1-1.4 0zm11.5 11.5a1 1 0 0 1 1.4 0l.9.9a1 1 0 0 1-1.4 1.4l-.9-.9a1 1 0 0 1 0-1.4zm1.4-12.9a1 1 0 0 1 0 1.4l-.9.9a1 1 0 1 1-1.4-1.4l.9-.9a1 1 0 0 1 1.4 0zM6.9 17.1a1 1 0 0 1 0 1.4l-.9.9a1 1 0 0 1-1.4-1.4l.9-.9a1 1 0 0 1 1.4 0z"/></svg>';
  var MOON =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21.4 13.9A9.3 9.3 0 0 1 10.1 2.6a1 1 0 0 0-1.3-1.2 10.7 10.7 0 1 0 13.8 13.8 1 1 0 0 0-1.2-1.3z"/></svg>';

  function effectiveTheme() {
    var explicit = root.getAttribute('data-theme');
    if (explicit === 'light' || explicit === 'dark') return explicit;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function setupTheme() {
    var button = document.querySelector('[data-theme-toggle]');
    if (!button) return;

    function render() {
      var dark = effectiveTheme() === 'dark';
      button.innerHTML = dark ? SUN : MOON;
      button.setAttribute('aria-label', dark ? t('nav.toLight', 'Switch to the light theme') : t('nav.toDark', 'Switch to the dark theme'));
      button.setAttribute('title', dark ? t('nav.lightTheme', 'Light theme') : t('nav.darkTheme', 'Dark theme'));
    }

    button.addEventListener('click', function () {
      var next = effectiveTheme() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try {
        window.localStorage.setItem('aw-theme', next);
      } catch (err) {
        /* the choice still applies to this page view */
      }
    });
    // A theme tried on the home page changes it too, without a click here.
    new MutationObserver(render).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

    if (window.matchMedia) {
      var query = window.matchMedia('(prefers-color-scheme: dark)');
      var onChange = function () {
        if (!root.getAttribute('data-theme')) render();
      };
      if (query.addEventListener) query.addEventListener('change', onChange);
      else if (query.addListener) query.addListener(onChange);
    }

    document.addEventListener('aw-i18n-applied', render);
    render();
  }

  // --- smooth scrolling -----------------------------------------------------------------------

  // Lenis (assets/js/vendor) eases the wheel and the links to a section; where they stop below the
  // fixed header is scroll-padding and scroll-margin's business, which it reads.
  function setupScroll() {
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof window.Lenis !== 'function') return;
    new window.Lenis({ autoRaf: true, lerp: 0.1, anchors: true });
  }

  // --- header ---------------------------------------------------------------------------------

  function setupHeader() {
    var head = document.querySelector('.site-head');
    var toggle = document.querySelector('.nav-toggle');
    var nav = document.getElementById('site-nav');

    if (head) {
      var onScroll = function () {
        head.setAttribute('data-stuck', String(window.scrollY > 4));
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
    }

    if (!head || !toggle || !nav) return;

    /*
      The links move into the menu below this width, and also wherever they do not fit beside the
      name and the buttons: a longer language, a zoomed or scaled screen. The stylesheet draws the
      menu for .is-compact.
    */
    var COMPACT_BELOW_PX = 1160;
    var row = head.firstElementChild;
    function compact() {
      return head.classList.contains('is-compact');
    }
    // Measured with the menu's animations off, so a resize never plays a menu closing.
    function fit() {
      head.classList.add('is-fitting');
      head.classList.remove('is-compact');
      nav.hidden = false;
      // The right margin counts: scrollWidth would let the last button run over it.
      var edge = row.getBoundingClientRect().right - parseFloat(getComputedStyle(row).paddingRight);
      var tight = window.innerWidth <= COMPACT_BELOW_PX || row.lastElementChild.getBoundingClientRect().right > edge + 1;
      head.classList.toggle('is-compact', tight);
      sync();
      window.requestAnimationFrame(function () {
        head.classList.remove('is-fitting');
      });
    }
    // Each link's place, for the stagger as the menu opens.
    Array.prototype.forEach.call(nav.children, function (link, index) {
      link.style.setProperty('--i', String(index));
    });
    var BARS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18v2H3zm0 5h18v2H3zm0 5h18v2H3z"/></svg>';
    var CLOSE =
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 5 5 6.4l5.6 5.6L5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4 17.6 5 12 10.6z"/></svg>';

    function sync() {
      var open = toggle.getAttribute('aria-expanded') === 'true';
      if (compact()) {
        nav.hidden = !open;
      } else {
        nav.hidden = false;
        open = false;
        toggle.setAttribute('aria-expanded', 'false');
      }
      // aria-expanded already says which state it is in; the icon says it to everybody else.
      toggle.innerHTML = open ? CLOSE : BARS;
    }

    toggle.addEventListener('click', function () {
      toggle.setAttribute('aria-expanded', toggle.getAttribute('aria-expanded') === 'true' ? 'false' : 'true');
      sync();
    });

    nav.addEventListener('click', function (event) {
      if (event.target.tagName === 'A' && compact()) {
        toggle.setAttribute('aria-expanded', 'false');
        sync();
      }
    });

    // The path, not contains(): the toggle swaps its icon on click, so the clicked node is gone by now.
    document.addEventListener('click', function (event) {
      if (toggle.getAttribute('aria-expanded') !== 'true') return;
      var path = event.composedPath();
      if (path.indexOf(nav) !== -1 || path.indexOf(toggle) !== -1) return;
      toggle.setAttribute('aria-expanded', 'false');
      sync();
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
        toggle.setAttribute('aria-expanded', 'false');
        sync();
        toggle.focus();
      }
    });

    var pending = 0;
    function refit() {
      window.cancelAnimationFrame(pending);
      pending = window.requestAnimationFrame(fit);
    }
    window.addEventListener('resize', refit);
    document.addEventListener('aw-i18n-applied', refit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refit);
    fit();
  }

  // --- reveal on scroll -----------------------------------------------------------------------

  function setupReveal() {
    var targets = document.querySelectorAll('.card, .source, .preset-card');
    if (!('IntersectionObserver' in window) || !targets.length) return;

    // In as it comes up from the bottom, out again when it goes back down below the fold.
    var seen = new Set();
    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          seen.add(entry.target);
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            return;
          }
          var fold = entry.rootBounds ? entry.rootBounds.bottom : window.innerHeight;
          if (entry.boundingClientRect.top >= fold) entry.target.classList.remove('is-in');
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.05 }
    );

    targets.forEach(function (node) {
      node.classList.add('reveal');
      observer.observe(node);
    });

    // A safety net for whatever never gets an intersection callback at all: a crawler that runs
    // script without laying the page out. The text is in the markup either way, but it should not
    // stay invisible.
    window.setTimeout(function () {
      targets.forEach(function (node) {
        if (!seen.has(node)) node.classList.add('is-in');
      });
    }, 4000);
  }

  // --- tab lists --------------------------------------------------------------------------------

  /*
    The preset and theme pickers are tab lists: one tab is in the tab order and the arrows move
    between the others, and the panel they control is named after the tab that is selected.
  */
  function nameTabs(tabs, panel, prefix, attribute) {
    Array.prototype.forEach.call(tabs.querySelectorAll('[role="tab"]'), function (tab) {
      tab.id = prefix + tab.getAttribute(attribute);
    });
    var selected = tabs.querySelector('[role="tab"][aria-selected="true"]');
    if (selected && panel) panel.setAttribute('aria-labelledby', selected.id);
  }

  function selectTab(tabs, tab, panel) {
    Array.prototype.forEach.call(tabs.querySelectorAll('[role="tab"]'), function (other) {
      other.setAttribute('aria-selected', String(other === tab));
      other.setAttribute('tabindex', other === tab ? '0' : '-1');
    });
    if (panel && tab.id) panel.setAttribute('aria-labelledby', tab.id);
  }

  // Left, right, Home and End move through a tab list, wrapping at the ends.
  function tabKeys(tabs, event) {
    var keys = { ArrowRight: 1, ArrowLeft: -1, Home: 'first', End: 'last' };
    if (!(event.key in keys)) return;
    var chips = Array.prototype.slice.call(tabs.querySelectorAll('[role="tab"]'));
    var index = chips.indexOf(document.activeElement);
    if (index < 0) return;
    event.preventDefault();
    var step = keys[event.key];
    var next = step === 'first' ? chips[0] : step === 'last' ? chips[chips.length - 1] : chips[(index + step + chips.length) % chips.length];
    next.focus();
    next.click();
  }

  // --- live preset previews -------------------------------------------------------------------

  /*
    Each frame is a copy of a bundled preset with a stand-in for the app's notification bridge
    (assets/js/preset-preview.js, injected by tools/site/build-assets.js). The frame reports the
    size the preset declares; the page scales it down when the column is narrower than that.
  */
  function setupPresets() {
    var frames = Array.prototype.slice.call(document.querySelectorAll('[data-preset-frame]'));
    if (!frames.length) return;

    // The home page's wall, game scene and toast play their own frames, when something earns it.
    var staged = frames.filter(function (frame) {
      return !frame.closest('[data-wall], [data-game], [data-play-toast]');
    });
    var sizes = new WeakMap();
    var stage = document.querySelector('[data-stage]');
    var stageFrame = document.querySelector('[data-stage-frame]');
    var state = 'normal';

    function fit(frame) {
      var size = sizes.get(frame) || { width: Number(frame.width) || 474, height: Number(frame.height) || 136 };
      var host = frame.parentElement;
      if (!host) return;
      // clientWidth includes the host's padding, and the stage has a lot of it: measuring against
      // that scales the popup wider than the box it sits in, and the frame is clipped either side.
      var style = window.getComputedStyle(host);
      var available = host.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
      if (!(available > 0)) available = size.width;
      var scale = Math.max(0.42, Math.min(1, available / (size.width + 8)));
      frame.style.setProperty('--popup-scale', String(scale));
      // The size the preset declares, so the stylesheet can pull the layout box back to the scaled
      // one instead of leaving the frame taking up its full width.
      frame.style.setProperty('--popup-w', size.width + 'px');
      frame.style.setProperty('--popup-h', size.height + 'px');
      host.style.setProperty('--popup-height', Math.round(size.height * scale) + 'px');
    }

    function post(frame, next) {
      if (!frame.contentWindow) return;
      if (window.awPlayState) window.awPlayState(frame, next);
      else frame.contentWindow.postMessage({ type: 'aw-preset-play', state: next }, '*');
    }

    document.addEventListener('aw-cards-said', function () {
      staged.forEach(function (frame) {
        if (frame.offsetWidth) post(frame, state);
      });
    });

    window.addEventListener('message', function (event) {
      var data = event && event.data;
      if (!data || data.type !== 'aw-preset-size') return;
      frames.forEach(function (frame) {
        if (frame.contentWindow !== event.source) return;
        var width = Math.max(80, Number(data.width) || 474);
        var height = Math.max(40, Number(data.height) || 136);
        sizes.set(frame, { width: width, height: height });
        frame.width = width;
        frame.height = height;
        fit(frame);
      });
    });

    window.addEventListener('resize', function () {
      frames.forEach(fit);
    });

    frames.forEach(fit);

    /*
      A popup plays when it is reached, not when the page loads. Browsers throttle a frame that is
      off screen, so a preview further down would otherwise be halfway through its entry animation
      by the time anybody looked at it - and the entry is most of what a preset is.
    */
    if ('IntersectionObserver' in window) {
      var played = new WeakSet();
      var watcher = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (!entry.isIntersecting || played.has(entry.target)) return;
            played.add(entry.target);
            fit(entry.target);
            post(entry.target, state);
            entry.target.addEventListener('load', function () {
              post(entry.target, state);
            });
          });
        },
        { threshold: 0.3 }
      );
      staged.forEach(function (frame) {
        watcher.observe(frame);
      });
    }

    // Preset picker.
    var tabs = document.querySelector('[data-preset-tabs]');
    var note = document.querySelector('[data-preset-note]');
    var notes = document.querySelector('[data-preset-notes]');

    var described = '';

    // A preset is a folder name under assets/preset, so anything else is not one: checking the
    // shape here keeps the selector below and the frame address below that out of reach of any
    // attribute the page did not write itself.
    var PRESET_SLUG = /^[a-z0-9-]+$/;

    function describe(slug) {
      if (!note || !notes) return;
      if (!PRESET_SLUG.test(slug)) return;
      var source = notes.querySelector('[data-preset="' + slug + '"]');
      if (!source) return;
      described = slug;
      // The note carries the key of the line it is currently showing, so the translation overlay
      // writes the selected preset's description rather than the one the markup started on.
      var key = source.getAttribute('data-i18n');
      if (key) note.setAttribute('data-i18n', key);
      note.textContent = source.textContent.trim();
    }

    document.addEventListener('aw-i18n-applied', function () {
      if (described) describe(described);
    });

    if (tabs && stageFrame) {
      nameTabs(tabs, stage, 'preset-tab-', 'data-preset');
      tabs.addEventListener('click', function (event) {
        var chip = event.target.closest('[data-preset]');
        if (!chip) return;
        selectTab(tabs, chip, stage);
        var slug = chip.getAttribute('data-preset');
        if (!PRESET_SLUG.test(slug)) return;
        describe(slug);
        // A ring that already holds every preset turns to it instead of loading it again.
        if (document.querySelector('[data-carousel]')) {
          document.dispatchEvent(new CustomEvent('aw-preset-select', { detail: { slug: slug } }));
          return;
        }
        stageFrame.src = base('assets/preset/' + slug + '/index.html');
        // The new document plays its normal state on load; put it back into the chosen one.
        stageFrame.addEventListener(
          'load',
          function () {
            if (state !== 'normal') post(stageFrame, state);
          },
          { once: true }
        );
      });

      tabs.addEventListener('keydown', function (event) {
        tabKeys(tabs, event);
      });
    }

    // Notification state.
    var stateTabs = document.querySelector('[data-state-tabs]');
    if (stateTabs) {
      stateTabs.addEventListener('click', function (event) {
        var chip = event.target.closest('[data-state]');
        if (!chip) return;
        state = chip.getAttribute('data-state');
        stateTabs.querySelectorAll('[data-state]').forEach(function (other) {
          other.setAttribute('aria-pressed', String(other === chip));
        });
        staged.forEach(function (frame) {
          post(frame, state);
        });
      });
    }

    // What the popup is judged against.
    var backdropTabs = document.querySelector('[data-backdrop-tabs]');
    if (backdropTabs && stage) {
      backdropTabs.addEventListener('click', function (event) {
        var chip = event.target.closest('[data-backdrop]');
        if (!chip) return;
        backdropTabs.querySelectorAll('[data-backdrop]').forEach(function (other) {
          other.setAttribute('aria-pressed', String(other === chip));
        });
        stage.setAttribute('data-backdrop', chip.getAttribute('data-backdrop'));
      });
    }

    document.querySelectorAll('[data-replay]').forEach(function (button) {
      button.addEventListener('click', function () {
        var scope = button.closest('.section') || document;
        scope.querySelectorAll('[data-preset-frame]').forEach(function (frame) {
          post(frame, state);
        });
      });
    });
  }

  // --- theme sampler --------------------------------------------------------------------------

  /*
    The built-in themes, drawn on a schematic of the home screen.

    A theme is only colours and numbers, so unlike a preset there is nothing to run and nothing to
    load: the palette rides on the chip that selects it, and choosing one sets eight custom
    properties on the sample. That is the whole feature - no frame, no fetch, no second stylesheet -
    which is also why it costs the page nothing when nobody scrolls this far.
  */
  function setupThemes() {
    var tabs = document.querySelector('[data-theme-tabs]');
    var stage = document.querySelector('[data-theme-stage]');
    if (!tabs || !stage) return;

    var swatches = stage.querySelector('[data-theme-swatches]');
    var note = document.querySelector('[data-theme-note]');
    var notes = document.querySelector('[data-theme-notes]');
    // The order the palette is written in on the chip, and the property each colour lands on.
    var SLOTS = ['bg', 'header', 'panel', 'card', 'text', 'muted', 'border', 'accent'];
    var described = '';

    function describe(slug) {
      if (!note || !notes) return;
      var source = notes.querySelector('[data-theme="' + slug + '"]');
      if (!source) return;
      described = slug;
      // The note carries the key of the line it is showing, so a language switch rewrites the
      // selected theme's description rather than the one the markup started on.
      var key = source.getAttribute('data-i18n');
      if (key) note.setAttribute('data-i18n', key);
      note.textContent = source.textContent.trim();
    }

    function paint(chip) {
      var colors = String(chip.getAttribute('data-colors') || '').split(',');
      SLOTS.forEach(function (slot, index) {
        var color = (colors[index] || '').trim();
        // A value only ever reaches a style as a plain hex. Everything here is written in the
        // markup rather than sent by anybody, and it stays that way by being checked anyway.
        if (/^#[0-9a-f]{6}$/i.test(color)) stage.style.setProperty('--th-' + slot, color);
      });

      if (swatches) {
        swatches.textContent = '';
        colors.forEach(function (color) {
          var value = String(color).trim();
          if (!/^#[0-9a-f]{6}$/i.test(value)) return;
          var dot = document.createElement('span');
          dot.className = 'theme-swatch';
          dot.style.background = value;
          swatches.appendChild(dot);
        });
      }

      describe(chip.getAttribute('data-theme'));
    }

    /*
      Picking a theme repaints the page as well as the sample, until the visitor puts the site's own
      colours back or presses the light and dark button. Nothing is stored: a reload is neutral.
    */
    var PAGE = ['--bg', '--stage', '--surface', '--surface-2', '--ink', '--muted', '--line', '--accent'];
    var reset = document.querySelector('[data-theme-reset]');
    var worn = null;

    function luminance(hex) {
      var parts = [1, 3, 5].map(function (at) {
        var value = parseInt(hex.slice(at, at + 2), 16) / 255;
        return value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * parts[0] + 0.7152 * parts[1] + 0.0722 * parts[2];
    }

    function wear(chip) {
      var colors = String(chip.getAttribute('data-colors') || '').split(',');
      if (colors.length !== PAGE.length || !colors.every(function (color) { return /^#[0-9a-f]{6}$/i.test(color); })) return;
      if (worn === null) worn = root.getAttribute('data-theme') || '';
      root.setAttribute('data-theme', luminance(colors[0]) > 0.4 ? 'light' : 'dark');
      PAGE.forEach(function (name, index) {
        root.style.setProperty(name, colors[index]);
      });
      root.style.setProperty('--surface-3', colors[6]);
      root.style.setProperty('--accent-ink', luminance(colors[7]) > 0.2 ? '#101014' : '#ffffff');
      if (reset) reset.hidden = false;
      document.dispatchEvent(new CustomEvent('aw-theme-worn'));
    }

    function undress(keepTheme) {
      if (worn === null) return;
      PAGE.concat('--surface-3', '--accent-ink').forEach(function (name) {
        root.style.removeProperty(name);
      });
      if (!keepTheme) {
        if (worn) root.setAttribute('data-theme', worn);
        else root.removeAttribute('data-theme');
      }
      worn = null;
      if (reset) reset.hidden = true;
    }

    if (reset) {
      reset.addEventListener('click', function () {
        var chip = tabs.querySelector('[aria-selected="true"]');
        if (chip) chip.focus();
        undress(false);
      });
    }
    var toggle = document.querySelector('[data-theme-toggle]');
    if (toggle) {
      toggle.addEventListener('click', function () {
        undress(true);
      });
    }

    nameTabs(tabs, stage, 'theme-tab-', 'data-theme');
    tabs.addEventListener('click', function (event) {
      var chip = event.target.closest('[role="tab"]');
      if (!chip) return;
      selectTab(tabs, chip, stage);
      paint(chip);
      wear(chip);
    });

    tabs.addEventListener('keydown', function (event) {
      tabKeys(tabs, event);
    });

    document.addEventListener('aw-i18n-applied', function () {
      if (described) describe(described);
    });

    var first = tabs.querySelector('[aria-selected="true"][data-theme]') || tabs.querySelector('[data-theme]');
    if (first) paint(first);
  }

  // --- popup or app -----------------------------------------------------------------------------

  // The home page's "Make it yours" switch: one half at a time. Without script both halves show.
  function setupCustomSwitch() {
    var tabs = document.querySelector('[data-custom-tabs]');
    if (!tabs) return;
    var all = Array.prototype.slice.call(tabs.querySelectorAll('[role="tab"]'));
    nameTabs(tabs, null, 'custom-tab-', 'data-custom');

    function show(tab) {
      all.forEach(function (other) {
        var panel = document.getElementById(other.getAttribute('aria-controls'));
        if (!panel) return;
        panel.hidden = other !== tab;
        panel.setAttribute('aria-labelledby', other.id);
      });
      selectTab(tabs, tab, null);
    }

    tabs.addEventListener('click', function (event) {
      var tab = event.target.closest('[role="tab"]');
      if (tab) show(tab);
    });
    tabs.addEventListener('keydown', function (event) {
      tabKeys(tabs, event);
    });
    show(tabs.querySelector('[aria-selected="true"]') || all[0]);
  }

  // --- release line ---------------------------------------------------------------------------

  /*
    data/release.json is written by the release workflow, so the page states a real version without
    calling an API from the reader's browser. Missing or stale, the markup's own wording stands.
  */
  function setupRelease() {
    var lines = document.querySelectorAll('[data-release-line]');
    if (!lines.length || !window.fetch) return;

    var release = null;
    var DOWNLOADS = 'https://github.com/Shirowwww/Achievement-Watcher-Next/releases/download/';

    // The download buttons go straight to the installer once the release is known. Only a plain
    // version and a plain file name ever become part of an address; without release data they keep
    // pointing at the releases page, which is where the portable ZIP is too.
    function linkInstaller() {
      if (!/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/.test(release.version || '')) return;
      if (!/^[A-Za-z0-9._-]+\.exe$/.test(release.installer || '')) return;
      var address = DOWNLOADS + 'v' + release.version + '/' + release.installer;
      // On Linux only the Windows card keeps the installer; the other buttons lead to the AppImage's page.
      var onLinux = document.documentElement.getAttribute('data-os') === 'linux';
      var links = document.querySelectorAll(onLinux ? '.platform-windows [data-installer]' : '[data-installer]');
      Array.prototype.forEach.call(links, function (link) {
        link.setAttribute('href', address);
      });
    }

    // The VirusTotal link in the install section carries the digest of the current installer. The
    // translation overlay rewrites that sentence, so this runs again after every language change.
    function linkScan() {
      if (!/^[0-9a-f]{64}$/.test(release.sha256 || '')) return;
      Array.prototype.forEach.call(document.querySelectorAll('a[href*="virustotal.com/gui/file/"]'), function (link) {
        link.setAttribute('href', 'https://www.virustotal.com/gui/file/' + release.sha256);
      });
    }

    // Rebuilt rather than cached, because the language decides both the word and the date format,
    // and the translation overlay lands whenever its file arrives.
    function paint() {
      if (!release) return;
      linkInstaller();
      linkScan();
      var parts = [t('release.version', 'Version') + ' ' + release.version];
      if (release.installerBytes) parts.push(window.awSize(release.installerBytes));
      if (release.published) {
        try {
          parts.push(new Intl.DateTimeFormat(document.documentElement.lang || 'en', { dateStyle: 'medium' }).format(new Date(release.published)));
        } catch (err) {
          /* an unknown language tag: the version and the size are still worth printing */
        }
      }
      lines.forEach(function (line) {
        // The markup's wording only stands while there is no release data, so the line stops being
        // part of the translation overlay the moment a real version replaces it.
        line.removeAttribute('data-i18n');
        line.textContent = parts.join(', ');
      });
    }

    document.addEventListener('aw-i18n-applied', paint);

    fetch(base('data/release.json'), { cache: 'no-cache' })
      .then(function (response) {
        if (!response.ok) throw new Error(String(response.status));
        return response.json();
      })
      .then(function (data) {
        if (!data || !data.version) return;
        release = data;
        paint();
      })
      .catch(function () {
        /* no release data published yet: the static wording is still true */
      });
  }

  setupTheme();
  setupScroll();
  setupHeader();
  setupReveal();
  setupPresets();
  setupThemes();
  setupCustomSwitch();
  setupRelease();
})();
