/*
  The page side of a card a theme package brought (packageLayout.js). Such packages patch SAN's
  notification page with a script of their own that gives these cards more than SAN does: rarity
  palettes, the game's logo, colours read from the game art and the achievement picture, and a few
  body attributes. This sets the same custom properties and attributes from data AW Next already
  has; nothing from the package runs. UMD so the pure parts run under node:test.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AWSanLayout = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // The packages' palettes per tier, as their script sets them; the 100% look keeps gold's.
  var RARITY = {
    raritycolor1: { bronze: '#cd7f32', silver: '#e0e0e0', gold: '#ffd700' },
    raritycolor2: { bronze: '#a05526', silver: '#9e9e9e', gold: '#d4af37' },
    raritycolor3: { bronze: '#6e3914', silver: '#616161', gold: '#996515' },
  };
  var EPIC_TROPHY = { plat: '#5855ff', bronze: '#CA512B', silver: '#AFB4BD', gold: '#FFE83C' };
  var BADGE = { bronze: ['#a05526', '#ffffff'], silver: ['#828282', '#000000'], gold: ['#b4904a', '#ffffff'] };
  // Set on the body when the achievement picture has transparent pixels: each card names its own.
  var ALPHA_ATTRIBUTES = [
    'xqjan-achicon-alpha', 'prism-achicon-alpha', 'xboxone-achicon-alpha', 'epicgames-achicon-alpha',
    'default-achicon-alpha', 'aether-achicon-alpha', 'notch-achicon-alpha', 'ps5-achicon-alpha',
  ];
  // The shapes a package gives the DLC tab of its Aether card (`aetherribbon`).
  var RIBBONS = ['icon-ribbon', 'corner-ribbon', 'inset-notch', 'side-bar', 'flared-tab'];
  // What the package called them before.
  var OLD_RIBBONS = { reticle: 'icon-ribbon', corner: 'corner-ribbon', concave: 'inset-notch', rim: 'side-bar', toptab: 'flared-tab' };
  var SAMPLE = 40;

  function num(value, fallback) {
    if (value == null || value === '') return fallback;
    var parsed = Number(value);
    return isFinite(parsed) ? parsed : fallback;
  }

  /*
    Every property and attribute that does not need a picture's pixels, as data. `tier` is the
    picture tier (bronze/silver/gold), `type` SAN's state, `layout` the card's id.
  */
  function contract(customisation, ctx) {
    var c = customisation || {};
    var tier = ['bronze', 'silver', 'gold'].indexOf(ctx.tier) !== -1 ? ctx.tier : 'gold';
    var plat = ctx.type === 'plat';
    var props = {};
    Object.keys(RARITY).forEach(function (key) {
      props['--' + key] = RARITY[key][tier];
    });
    props['--epictrophycolor'] = EPIC_TROPHY[plat ? 'plat' : tier];
    props['--glowopacity'] = String(Math.min(100, Math.max(0, num(c.glowopacity, 100))) / 100);
    props['--iconzoom'] = String(Math.min(1000, Math.max(10, num(c.iconzoom, 100))) / 100);
    if (ctx.layout === 'epicgames') props['--glowcolor'] = 'var(--epictrophycolor)';
    if (ctx.layout === 'default') {
      var badge = BADGE[plat ? 'gold' : tier];
      props['--badgecolor'] = badge[0];
      props['--badgefontcolor'] = badge[1];
    }
    var attrs = { tier: plat ? 'plat' : tier };
    if (c.glow) attrs.glow = '';
    if (c.glowrarity) attrs.glowrarity = '';
    if (c.glow && /^[a-z]{1,20}$/.test(String(c.glowanim || '')) && c.glowanim !== 'off') attrs.glowanim = c.glowanim;
    return { props: props, attrs: attrs, badgeRarity: plat ? 'gold' : tier };
  }

  // "3/12" when both are counts that make sense, else ''.
  function countText(counts) {
    var c = counts || {};
    var unlocked = num(c.unlocked, NaN);
    var total = num(c.total, NaN);
    return unlocked >= 0 && total > 0 && unlocked <= total ? unlocked + '/' + total : '';
  }

  // The DLC's own name: without the game's in front of it, nor the words every DLC has.
  function dlcLabel(name, gameName) {
    var full = String(name || '').trim();
    var game = String(gameName || '').trim();
    var EDGES = /^[\s:\-\u2013\u2014\u00B7]+|[\s:\-\u2013\u2014\u00B7]+$/g;
    var starts = game && full.toLowerCase().indexOf(game.toLowerCase()) === 0 && !/^[\p{L}\p{N}]/u.test(full.slice(game.length));
    var own = starts ? full.slice(game.length) : full;
    own = own.replace(/\b(dlc|achievements?|expansions?)\b/gi, ' ').replace(/\s+/g, ' ').replace(EDGES, '');
    return own || full;
  }

  /*
    The game's count in the card's corner and the DLC's tab, which the packages' script adds to
    their Aether card: { ribbon, dlc, label, badge: { text, kind } }. `setprogress` says where the
    DLC's own count goes: on the tab ("ondlc", the default), in the corner in place of the game's
    ("replacetotal"), or nowhere ("off").
  */
  function extras(customisation, ctx) {
    var c = customisation || {};
    var out = { ribbon: '', dlc: false, label: '', badge: null };
    if (ctx.layout !== 'aether' || ctx.type === 'plat') return out;
    var dlc = ctx.dlc || {};
    var dlcCount = countText(dlc);
    var place = c.setprogress || 'ondlc';
    var inCorner = place === 'replacetotal';
    if (c.dlcbadge === true) {
      var asked = Object.prototype.hasOwnProperty.call(OLD_RIBBONS, c.aetherribbon) ? OLD_RIBBONS[c.aetherribbon] : c.aetherribbon;
      out.ribbon = RIBBONS.indexOf(asked) !== -1 ? asked : 'inset-notch';
      out.dlc = Boolean(dlc.name);
      if (out.dlc) out.label = dlcLabel(dlc.name, ctx.gameName);
      if (out.dlc && dlcCount && place === 'ondlc' && out.ribbon === 'flared-tab' && c.progressbadge !== false) out.label += ' \u00B7 ' + dlcCount;
    }
    if (c.progressbadge === true) {
      var ofDlc = inCorner && dlc.name && dlcCount;
      var text = ofDlc ? dlcCount : countText(ctx.game);
      if (text) out.badge = { text: text, kind: inCorner ? (ofDlc ? 'set' : 'base') : '' };
    }
    return out;
  }

  function drawExtras(opts) {
    var body = document.body;
    var more = extras(opts.customisation, opts);
    if (more.ribbon) body.setAttribute('data-aether-ribbon', more.ribbon);
    body.toggleAttribute('dlc', more.dlc);
    if (more.label) document.documentElement.style.setProperty('--dlc-label', JSON.stringify(more.label));
    var bg = document.getElementById('bg');
    if (!more.badge || !bg) return;
    var badge = document.createElement('div');
    badge.id = 'aether-progress-badge';
    if (more.badge.kind) {
      var symbol = document.createElement('span');
      symbol.className = 'aether-prog-sym';
      badge.setAttribute('data-kind', more.badge.kind);
      symbol.setAttribute('data-kind', more.badge.kind);
      badge.appendChild(symbol);
    }
    var count = document.createElement('span');
    count.textContent = more.badge.text;
    badge.appendChild(count);
    bg.appendChild(badge);
  }

  // The logo box a card gives a picture of this shape, so a wide logo is not shrunk to a square.
  function logoFit(width, height) {
    if (!width || !height) return null;
    var ratio = width / height;
    var w = Math.min(96, 96 / Math.sqrt(1 + 1 / (ratio * ratio)));
    var h = Math.min(96, w / ratio);
    return { width: w.toFixed(1) + '%', height: h.toFixed(1) + '%' };
  }

  function luma(r, g, b) {
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  // A colour raised until its brightest channel reaches `target`, so a dark one still shows.
  function lift(rgb, target) {
    var top = Math.max(rgb[0], rgb[1], rgb[2]);
    if (!top) return [195, 202, 220];
    if (top >= 150) return rgb;
    var k = target / top;
    return rgb.map(function (v) {
      return Math.min(255, Math.round(v * k));
    });
  }

  /*
    The colours of a picture's pixels (RGBA bytes) as the packages read them: up to three distinct
    accents, richest first, and a glow colour from the most common visible one.
  */
  function paletteOf(pixels) {
    var buckets = {};
    for (var i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 128) continue;
      var r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      var lum = luma(r, g, b);
      if (lum < 10) continue;
      var chroma = Math.max(r, g, b) - Math.min(r, g, b);
      var q = [Math.round(r / 24) * 24, Math.round(g / 24) * 24, Math.round(b / 24) * 24];
      var key = q.join(',');
      var bucket = buckets[key] || (buckets[key] = { rgb: q, count: 0, score: 0, lum: lum, chroma: chroma });
      bucket.count += 1;
      bucket.score += (chroma > 20 ? 1 + (chroma / 255) * 25 : 0.05) * (lum > 30 && lum < 220 ? 1.5 : 0.5);
    }
    var list = Object.keys(buckets).map(function (name) {
      return buckets[name];
    });
    var nearWhite = function (bk) {
      return bk.lum >= 216 && bk.chroma <= 24;
    };
    var accents = [];
    list
      .slice()
      .sort(function (x, y) {
        return y.score - x.score;
      })
      .forEach(function (bk) {
        if (accents.length >= 3 || bk.lum < 32 || nearWhite(bk)) return;
        var rgb = lift(bk.rgb, 185);
        var distinct = accents.every(function (other) {
          return Math.abs(rgb[0] - other[0]) + Math.abs(rgb[1] - other[1]) + Math.abs(rgb[2] - other[2]) > 90;
        });
        if (distinct) accents.push(rgb);
      });
    var common = list
      .slice()
      .sort(function (x, y) {
        return y.count - x.count;
      })
      .find(function (bk) {
        return bk.lum >= 32;
      });
    return { accents: accents, glow: common ? lift(common.rgb, 185) : null };
  }

  // The achievement picture's own colour, the one a card tints its frame with.
  function iconColorOf(pixels) {
    var best = null;
    var weights = {};
    for (var i = 0; i < pixels.length; i += 4) {
      var a = pixels[i + 3];
      if (a < 96) continue;
      var r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
      var chroma = Math.max(r, g, b) - Math.min(r, g, b);
      if (chroma < 20) continue;
      var key = [Math.round(r / 20), Math.round(g / 20), Math.round(b / 20)].join(',');
      var w = weights[key] || (weights[key] = { r: 0, g: 0, b: 0, w: 0 });
      var weight = (a / 255) * (1 + (chroma / (Math.max(r, g, b) || 1)) * 18);
      w.r += r * weight;
      w.g += g * weight;
      w.b += b * weight;
      w.w += weight;
      if (!best || w.w > best.w) best = w;
    }
    if (!best) return '';
    var rgb = [best.r / best.w, best.g / best.w, best.b / best.w];
    var top = Math.max(rgb[0], rgb[1], rgb[2]);
    if (top > 0 && top < 205) rgb = rgb.map(function (v) {
      return Math.min(255, v * (205 / top));
    });
    var lum = luma(rgb[0], rgb[1], rgb[2]);
    if (lum < 120) rgb = rgb.map(function (v) {
      return v + (Math.min(255, v + 95) - v) * ((120 - lum) / 210);
    });
    return 'rgb(' + rgb.map(Math.round).join(', ') + ')';
  }

  function hasAlpha(pixels) {
    for (var i = 3; i < pixels.length; i += 4) if (pixels[i] < 245) return true;
    return false;
  }

  // The pixels of a loaded picture, or null when the page may not read them (another origin).
  function pixelsOf(img, size) {
    try {
      var canvas = document.createElement('canvas');
      canvas.width = size || img.naturalWidth;
      canvas.height = size || img.naturalHeight;
      var context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      return context.getImageData(0, 0, canvas.width, canvas.height).data;
    } catch (e) {
      return null;
    }
  }

  function whenLoaded(src, done) {
    if (!src) return;
    var img = new Image();
    img.onload = function () {
      done(img);
    };
    img.src = src;
  }

  var shown = 0;

  function reset() {
    shown += 1;
    var body = document.body;
    ['tier', 'glow', 'glowrarity', 'glowanim', 'nogamelogo', 'dlc', 'data-aether-ribbon'].concat(ALPHA_ATTRIBUTES).forEach(function (name) {
      body.removeAttribute(name);
    });
    document.documentElement.style.removeProperty('--dlc-label');
  }

  // The game's logo, which can also land once the card is up.
  function setLogo(url) {
    var html = document.documentElement;
    var mine = shown;
    document.body.toggleAttribute('nogamelogo', !url);
    if (!url) return;
    html.style.setProperty('--gamelogo', "url('" + String(url).replace(/['\\]/g, '\\$&') + "')");
    whenLoaded(url, function (img) {
      var fit = mine === shown && logoFit(img.naturalWidth, img.naturalHeight);
      if (!fit) return;
      html.style.setProperty('--notch-logo-w', fit.width);
      html.style.setProperty('--notch-logo-h', fit.height);
    });
  }

  /*
    Applies the contract to the card just drawn. `opts`: { layout, customisation, type, tier,
    gameLogo, gameArt, icon, gameName, game, dlc }; the pictures are urls the page already loads,
    `game` and `dlc` the counts { unlocked, total } of each, the DLC with its name.
  */
  function apply(opts) {
    reset();
    var mine = shown;
    var html = document.documentElement;
    var body = document.body;
    var c = opts.customisation || {};
    var set = contract(c, opts);
    Object.keys(set.props).forEach(function (name) {
      html.style.setProperty(name, set.props[name]);
    });
    Object.keys(set.attrs).forEach(function (name) {
      body.setAttribute(name, set.attrs[name]);
    });
    var badge = document.getElementById('badge');
    if (badge && opts.layout === 'default' && !badge.hasAttribute('rarity')) badge.setAttribute('rarity', set.badgeRarity);

    drawExtras(opts);
    setLogo(opts.gameLogo);
    var art = opts.gameArt || opts.icon;
    whenLoaded(art, function (img) {
      var pixels = mine === shown && pixelsOf(img, SAMPLE);
      if (!pixels) return;
      var palette = paletteOf(pixels);
      palette.accents.forEach(function (rgb, i) {
        html.style.setProperty('--ripplecolor' + (i + 1), 'rgb(' + rgb.join(',') + ')');
      });
      if (palette.glow && !c.glowrarity && c.bgstyle === 'gameart' && !(opts.layout === 'epicgames' && c.bgstyle === 'solid')) {
        html.style.setProperty('--glowcolor', 'rgb(' + palette.glow.join(',') + ')');
      }
    });
    whenLoaded(opts.icon, function (img) {
      var pixels = mine === shown && pixelsOf(img);
      if (!pixels) return;
      if (hasAlpha(pixels)) ALPHA_ATTRIBUTES.forEach(function (name) {
        body.setAttribute(name, '');
      });
      var color = iconColorOf(pixels);
      if (color) html.style.setProperty('--achiconcolor', color);
    });
  }

  return { contract: contract, extras: extras, logoFit: logoFit, paletteOf: paletteOf, iconColorOf: iconColorOf, hasAlpha: hasAlpha, reset: reset, apply: apply, setLogo: setLogo, ALPHA_ATTRIBUTES: ALPHA_ATTRIBUTES };
});
