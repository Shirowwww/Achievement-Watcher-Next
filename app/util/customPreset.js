'use strict';

// Build notification preset files from the Settings preset designer.
// Everything below is string work driven by util/presetSchema.js; init.js writes the result to
// userData. The one exception is presetSound(), which reads a preset folder that is already on disk.

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const schema = require('./presetSchema.js');
const presetWords = require('./presetWords.js');
const { cssUrl } = require('./cssUrl.js');
const { escapeHtml } = require('./escapeHtml.js');
const { PRESET_PROPERTIES, FONT_STACKS, ICON_SHAPES, BG_PATTERNS, BG_PATTERN_SIZES, MOTION_OFFSETS, EASINGS, normalizeOptions, cssValue } = schema;

// The family name @font-face gives the preset's own font file.
const CUSTOM_FONT_FAMILY = 'AW Custom Font';

/*
  The one inline script every generated preset carries, identical in all of them - the design is
  entirely in the generated stylesheet. This lets the designer preview a draft with this same
  markup/engine and a different stylesheet, instead of a second renderer that could drift.
*/
const PRESET_ENGINE = [
  "window.addEventListener('DOMContentLoaded', function () {",
  "  var root = document.querySelector('.ach');",
  '  var metaDur = document.querySelector(\'meta[name="duration"]\');',
  '  var total = Math.max(600, Number((metaDur && metaDur.content) || 6000));',
  '  // Timings live in the stylesheet, so the designer changes them by swapping the CSS alone.',
  '  function timing(name, fallback) {',
  '    try {',
  '      var raw = getComputedStyle(root).getPropertyValue(name).trim();',
  '      var value = parseFloat(raw);',
  "      if (!isFinite(value)) return fallback;",
  "      return raw.indexOf('ms') > -1 ? value : value * 1000;",
  '    } catch (e) { return fallback; }',
  '  }',
  '  // A Windows path becomes a file URL; anything that already carries a scheme is left alone, so a',
  '  // data: or https: image (the designer previews with data: URIs) is not turned into file:///data:.',
  '  function fileUrl(value) {',
  "    var p = String(value || '').replace(/\\\\/g, '/');",
  "    if (!p) return '';",
  "    return /^(?:file|data|https?|blob):/i.test(p) ? p : 'file:///' + p;",
  '  }',
  '  function applyState(data) {',
  "    root.classList.remove('state-rare', 'state-platinum', 'tier-gold', 'tier-silver', 'tier-bronze');",
  "    var type = String((data && data.notificationType) || '').toLowerCase();",
  "    root.classList.toggle('is-playtime', type === 'playtime');",
  "    if ((data && data.isPlatinum) || type === 'platinum') { root.classList.add('state-platinum'); return; }",
  "    if (type === 'progress' || type === 'playtime') return;",
  '    // The host names the tier (rare tiers or trophy grades); the percentage is the fallback for a',
  '    // host that does not send one, such as the designer preview.',
  '    var tier = data && data.rarityTier;',
  "    if (typeof tier === 'string') {",
  "      if (tier === 'gold' || tier === 'silver' || tier === 'bronze') root.classList.add('state-rare', 'tier-' + tier);",
  '      return;',
  '    }',
  '    // An ordinary unlock carries rarityPercent null, and Number(null) is 0 - which would make',
  '    // every notification the rarest tier there is. Absence has to be checked before the number.',
  '    var raw = data && data.rarityPercent;',
  "    if (raw == null || raw === '') return;",
  '    var percent = Number(raw);',
  '    if (!isFinite(percent) || percent < 0 || percent > 15) return;',
  "    root.classList.add('state-rare');",
  "    root.classList.add(percent <= 5 ? 'tier-gold' : percent <= 10 ? 'tier-silver' : 'tier-bronze');",
  '  }',
  '  function applyArtwork(data) {',
  '    var art = fileUrl((data && (data.imagePath || data.headerPath)) || (data && data.gameIconPath) || "");',
  '    root.style.setProperty(\'--artwork\', art ? \'url("\' + art + \'")\' : \'none\');',
  '  }',
  '  // The game\'s own pictures, for the items that draw one; the banner stands in for a cover it lacks.',
  '  function picturesOf(data) {',
  '    var own = data.pictures || {};',
  '    var banner = data.imagePath || data.headerPath;',
  '    return { logo: fileUrl(own.logo), cover: fileUrl(own.cover || banner), banner: fileUrl(banner), icon: fileUrl(data.gameIconPath) };',
  '  }',
  '  function normalizeProgress(data) {',
  '    var src = (data && data.progress) || data || {};',
  '    var max = Number(src.max != null ? src.max : src.progressMax);',
  '    if (!isFinite(max) || max <= 1) return null;',
  '    var currentRaw = Number(src.current != null ? src.current : src.progressCurrent);',
  '    var current = Math.max(0, Math.min(max, isFinite(currentRaw) ? currentRaw : 0));',
  '    var percentRaw = Number(src.percent != null ? src.percent : src.progressPercent);',
  '    var percent = isFinite(percentRaw)',
  '      ? Math.max(0, Math.min(100, Math.floor(percentRaw)))',
  '      : Math.max(0, Math.min(100, Math.floor((current / max) * 100)));',
  '    return { current: current, max: max, percent: percent };',
  '  }',
  '  function applyProgress(data) {',
  "    var line = document.querySelector('.progress_line');",
  "    var meter = document.querySelector('.progress_meter');",
  "    var label = document.querySelector('.progress_label');",
  '    if (!line || !meter || !label) return;',
  '    var progress = normalizeProgress(data);',
  '    if (!progress) { line.hidden = true; meter.style.width = "0%"; label.textContent = ""; return; }',
  '    line.hidden = false;',
  '    meter.style.width = progress.percent + "%";',
  '    label.textContent = progress.current + "/" + progress.max + " - " + progress.percent + "%";',
  '  }',
  '  /*',
  '    A line too long for the card stays still long enough to be read from its start, scrolls to its',
  '    end, rests there, then comes back, for as long as the card is up. The card stays up for one full',
  '    pass of its longest line (capped), so the end of a long description is never cut off.',
  '  */',
  '  var MARQUEE_LEAD_MS = 2500;',
  '  var MARQUEE_REST_MS = 1500;',
  '  var MARQUEE_BACK_MS = 1200;',
  '  var MARQUEE_MAX_TOTAL_MS = 15000;',
  '  function marqueePlan(lineEl) {',
  '    if (!lineEl) return null;',
  '    try { lineEl.getAnimations().forEach(function (a) { a.cancel(); }); } catch (e) {}',
  "    lineEl.classList.remove('marquee');",
  '    void lineEl.offsetWidth;',
  "    var clip = lineEl.closest('.text_wrap') || lineEl;",
  '    var overflow = Math.round((lineEl.scrollWidth || 0) - (clip.clientWidth || 0));',
  '    if (overflow <= 2) return null;',
  '    var px = Math.ceil(overflow + 24);',
  '    var scrollMs = Math.max(3000, Math.round((px / 50) * 1000));',
  '    return { el: lineEl, px: px, scrollMs: scrollMs, readMs: MARQUEE_LEAD_MS + scrollMs + MARQUEE_REST_MS };',
  '  }',
  '  function startMarquee(plan) {',
  '    if (!plan) return;',
  '    var cycle = plan.readMs + MARQUEE_BACK_MS;',
  '    var home = "translateX(0)";',
  '    var end = "translateX(-" + plan.px + "px)";',
  "    plan.el.classList.add('marquee');",
  '    plan.el.animate([',
  '      { transform: home, offset: 0 },',
  '      { transform: home, offset: MARQUEE_LEAD_MS / cycle },',
  '      { transform: end, offset: (MARQUEE_LEAD_MS + plan.scrollMs) / cycle },',
  '      { transform: end, offset: plan.readMs / cycle },',
  '      { transform: home, offset: 1 }',
  '    ], { duration: cycle, easing: "linear", iterations: Infinity });',
  '  }',
  '  /*',
  '    The line above the title (game name + rarity). Each half hides when the payload lacks it,',
  '    and the whole row disappears when both do, so it never reserves an empty line.',
  '  */',
  '  function rarityText(data) {',
  '    // The rate of every unlock, common ones included; rarityPercent alone stops at the rare cut-off.',
  '    var percent = data && (data.unlockRate != null ? data.unlockRate : data.rarityPercent);',
  "    if (percent == null || percent === '' || !isFinite(Number(percent))) return '';",
  "    return (Math.round(Number(percent) * 10) / 10) + '%';",
  '  }',
  '  function applyMeta(data) {',
  "    var row = document.querySelector('.meta');",
  "    var gameEl = document.querySelector('.game');",
  "    var rarityEl = document.querySelector('.rarity');",
  '    if (!row || !gameEl || !rarityEl) return;',
  "    var game = String((data && data.gameName) || '').trim();",
  '    gameEl.textContent = game;',
  '    gameEl.hidden = !game;',
  '    var rarity = rarityText(data);',
  '    rarityEl.textContent = rarity;',
  '    rarityEl.hidden = !rarity;',
  '    row.hidden = !game && !rarity;',
  '  }',
  '  // The words of the added texts, the game\'s pictures, and what goes with a missing one (util/presetWords.js).',
  `  var presetWords = ${presetWords.source};`,
  '  /*',
  "    A card line the design rewrote says its own words, the popup's in place of its {tokens}. Its",
  '    stylesheet carries them encoded in --aw-text; a {tier} span is filled by the stylesheet.',
  '  */',
  "  var WORDED_LINES = { title: '.title', detail: '.detail', game: '.game', rarity: '.rarity' };",
  '  var lineWords = {};',
  '  var gamePictures = {};',
  '  function lineTemplate(node) {',
  "    var raw = getComputedStyle(node).getPropertyValue('--aw-text').trim();",
  "    if (raw.length < 2 || raw.charAt(0) !== '\"') return null;",
  '    try { return decodeURIComponent(raw.slice(1, -1)); } catch (e) { return null; }',
  '  }',
  '  function applyWords(words, pictures) {',
  '    if (words) lineWords = words;',
  '    if (pictures) gamePictures = pictures;',
  "    presetWords.fill(root.querySelector('.aw-canvas'), root, lineWords, gamePictures);",
  '    for (var key in WORDED_LINES) {',
  '      var node = document.querySelector(WORDED_LINES[key]);',
  '      if (!node) continue;',
  '      var template = lineTemplate(node);',
  '      if (template != null) presetWords.write(node, presetWords.withoutLevelWords(template, lineWords), lineWords);',
  "      else if (node.awWritten) node.textContent = lineWords[key] || '';",
  '      node.awWritten = template != null;',
  '    }',
  '  }',
  '  // The designer swaps the stylesheet or the items in place: the words follow without a new payload.',
  '  window.awWords = function () { applyWords(); };',
  '  /*',
  '    A line the stylesheet marks is typed out (--aw-type) or counted up (--aw-count) as the card comes',
  '    in. A typed line is cut into one span per letter, which the stylesheet shows each in turn; a',
  '    counted one has its numbers rewritten from the progress of its own CSS animation. Both keep the',
  '    timing the design gave them, and stand still with that animation when the designer holds it.',
  '  */',
  "  var MOTION_LINES = '.title, .detail, .game, .rarity, .progress_label, .aw-canvas > [data-kind=\"text\"]';",
  "  var graphemes = window.Intl && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;",
  '  var counted = [];',
  '  var countFrame = 0;',
  '  function marked(node, name) {',
  "    return getComputedStyle(node).getPropertyValue(name).trim() === '1';",
  '  }',
  '  function textNodes(node) {',
  '    var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);',
  '    var found = [];',
  '    while (walker.nextNode()) found.push(walker.currentNode);',
  '    return found;',
  '  }',
  '  function untype(node) {',
  "    var letters = node.querySelectorAll('.aw-ch');",
  '    for (var i = 0; i < letters.length; i++) letters[i].replaceWith(letters[i].textContent);',
  '    node.normalize();',
  '  }',
  '  function typeOut(node) {',
  '    var n = 0;',
  '    textNodes(node).forEach(function (text) {',
  '      var pieces = graphemes ? Array.from(graphemes.segment(text.data), function (s) { return s.segment; }) : Array.from(text.data);',
  '      var run = document.createDocumentFragment();',
  '      pieces.forEach(function (piece) {',
  "        var letter = document.createElement('span');",
  "        letter.className = 'aw-ch';",
  "        letter.style.setProperty('--aw-i', String(n));",
  '        letter.textContent = piece;',
  '        run.appendChild(letter);',
  '        n += 1;',
  '      });',
  '      text.replaceWith(run);',
  '    });',
  "    node.style.setProperty('--aw-n', String(Math.max(1, n)));",
  '  }',
  '  // Every number counts up from zero but a total after a slash ("3/10"); figure spaces in front keep',
  '  // the line as wide as it ends.',
  '  function countedText(text, at) {',
  '    return text.replace(/(\\/\\s*)?(\\d+)(?:([.,])(\\d+))?/g, function (all, total, whole, mark, part) {',
  '      if (total) return all;',
  "      var shown = (Number(whole + (part ? '.' + part : '')) * at).toFixed(part ? part.length : 0);",
  "      var pad = Math.max(0, whole.length - shown.split('.')[0].length);",
  "      return new Array(pad + 1).join('\\u2007') + (mark ? shown.replace('.', mark) : shown);",
  '    });',
  '  }',
  '  // Where its count animation stands, eased; 1 once it has none (reduced motion, or no count).',
  '  function countAt(line) {',
  '    var anims = line.getAnimations();',
  '    for (var i = 0; i < anims.length; i++) {',
  "      if (anims[i].animationName !== 'aw-cv-count') continue;",
  '      var p = anims[i].effect.getComputedTiming().progress;',
  "      return { at: p == null ? 0 : 1 - Math.pow(1 - p, 3), running: anims[i].playState === 'running' };",
  '    }',
  '    return { at: 1, running: false };',
  '  }',
  '  // Writes the counted lines as their animations stand; true while one of them is still counting.',
  '  function syncCounts() {',
  '    var running = false;',
  '    counted.forEach(function (entry) {',
  '      var now = countAt(entry.line);',
  '      running = running || now.running;',
  '      var text = now.at >= 1 ? entry.data : countedText(entry.data, now.at);',
  '      if (entry.node.data !== text) entry.node.data = text;',
  '    });',
  '    return running;',
  '  }',
  '  function tickCounts() {',
  '    cancelAnimationFrame(countFrame);',
  '    if (syncCounts()) countFrame = requestAnimationFrame(tickCounts);',
  '  }',
  '  function prepareMotion() {',
  '    counted.forEach(function (entry) { entry.node.data = entry.data; });',
  '    counted = [];',
  '    var lines = document.querySelectorAll(MOTION_LINES);',
  '    for (var i = 0; i < lines.length; i++) {',
  '      var line = lines[i];',
  '      untype(line);',
  "      if (marked(line, '--aw-type')) typeOut(line);",
  "      else if (marked(line, '--aw-count')) textNodes(line).forEach(function (node) { counted.push({ line: line, node: node, data: node.data }); });",
  '    }',
  '  }',
  '  // The designer holds the card at a moment of its own, then has the counted lines written for it.',
  '  window.awMotionSync = syncCounts;',
  '  // An animated picture set to replay starts over as it appears: a new address is a new animation,',
  '  // swapped in once loaded so the element never shows a gap. A picture held inline (the',
  '  // designer preview) gets its new address from a parameter of its media type.',
  '  var replayTimers = [];',
  '  var replayCount = 0;',
  '  function restartPicture(node) {',
  "    node.style.backgroundImage = '';",
  '    var match = /^url\\("(.+)"\\)$/.exec(getComputedStyle(node).backgroundImage);',
  '    if (!match) return;',
  '    replayCount += 1;',
  "    var next = match[1].indexOf('data:') === 0",
  "      ? match[1].replace(/^data:([^;,]*)(;replay=\\d+)?/, 'data:$1;replay=' + replayCount)",
  "      : match[1].replace(/[?#].*$/, '') + '?replay=' + replayCount;",
  '    var picture = new Image();',
  '    picture.onload = function () { node.style.backgroundImage = \'url("\' + next + \'")\'; };',
  '    picture.src = next;',
  '  }',
  '  function replayPictures() {',
  '    replayTimers.forEach(clearTimeout);',
  "    var nodes = document.querySelectorAll('.aw-canvas [data-replay]');",
  '    replayTimers = Array.prototype.map.call(nodes, function (node) {',
  "      return setTimeout(function () { restartPicture(node); }, Number(node.getAttribute('data-replay')) || 0);",
  '    });',
  '  }',
  '  /*',
  '    A see-through shape cuts through what lies under it: the card, the parts and the items below',
  '    it in the stacking order. Each of those gets a mask in its own pixels with the shapes taken',
  '    out. Probes measure where each one really is, moved, turned or flipped, with its animations',
  '    held at rest meanwhile; the card itself is the frame both sides are measured in.',
  '  */',
  '  var CUT_MARGIN = 400;',
  '  var CUT_MAX_TRIES = 25;',
  '  var CUT_RETRY_MS = 80;',
  "  var CUT_LAYERS = '.aw-canvas > .aw-card, .icon, .meta, .title, .detail, .progress_line, .aw-canvas > [data-i]:not([data-cut])';",
  "  var MASK_PROPS = ['mask-image', 'mask-position', 'mask-size', 'mask-repeat', 'mask-clip'];",
  '  var cutMasked = [];',
  '  var cutTimer = null;',
  '  var cutTries = 0;',
  '  function drawn(node) { return node.getClientRects().length > 0; }',
  '  function moved(style) {',
  "    return style.transform !== 'none' || style.translate !== 'none' || style.rotate !== 'none' || style.scale !== 'none' || style.filter !== 'none';",
  '  }',
  '  // Where a node paints in the card: its own z-index, or that of the outermost stacking context',
  '  // it sits in. A plain in-flow node paints between the negative ones and the rest.',
  '  function rankOf(node) {',
  '    var rank = 0;',
  '    for (var at = node; at && at !== root; at = at.parentElement) {',
  '      var style = getComputedStyle(at);',
  "      var z = style.zIndex === 'auto' ? null : Number(style.zIndex);",
  "      var context = z !== null || moved(style) || Number(style.opacity) < 1 || style.isolation === 'isolate';",
  "      if (at === node) rank = z !== null ? z : (context || style.position !== 'static' ? 0 : -0.5);",
  '      else if (context) rank = z !== null ? z : 0;',
  '    }',
  '    return rank;',
  '  }',
  '  // Every running animation of the nodes and of what holds them in the card, held at rest.',
  '  function holdStill(nodes) {',
  '    var undo = [];',
  '    var seen = [];',
  '    nodes.forEach(function (node) {',
  '      for (var at = node; at && at !== root && seen.indexOf(at) < 0; at = at.parentElement) {',
  '        seen.push(at);',
  '        at.getAnimations().forEach(function (anim) {',
  "          if (anim.playState !== 'running') return;",
  '          var time = anim.currentTime;',
  '          var timing = anim.effect && anim.effect.getComputedTiming();',
  '          anim.pause();',
  '          anim.currentTime = timing && isFinite(timing.endTime) ? timing.endTime : 0;',
  '          undo.push(function () { anim.currentTime = time; anim.play(); });',
  '        });',
  '      }',
  '    });',
  '    return function () { undo.forEach(function (fn) { fn(); }); };',
  '  }',
  '  // Three probes in the node give the map from its own pixels to the window, whatever moves it.',
  '  function placeProbes(node) {',
  '    var style = getComputedStyle(node);',
  "    var loose = style.position === 'static' && !moved(style);",
  "    var before = node.style.getPropertyValue('position');",
  "    if (loose) node.style.setProperty('position', 'relative');",
  '    var probes = [[0, 0], [100, 0], [0, 100]].map(function (at) {',
  "      var probe = document.createElement('i');",
  "      probe.style.cssText = 'position: absolute; display: block; left: ' + at[0] + 'px; top: ' + at[1] + 'px; width: 0; height: 0; margin: 0; padding: 0; border: 0;';",
  '      node.appendChild(probe);',
  '      return probe;',
  '    });',
  '    return {',
  '      node: node,',
  '      probes: probes,',
  "      restore: function () { probes.forEach(function (probe) { probe.remove(); }); if (loose) node.style.setProperty('position', before); },",
  '    };',
  '  }',
  '  function frameOf(entry) {',
  '    var at = entry.probes.map(function (probe) { return probe.getBoundingClientRect(); });',
  '    return new DOMMatrix([(at[1].left - at[0].left) / 100, (at[1].top - at[0].top) / 100, (at[2].left - at[0].left) / 100, (at[2].top - at[0].top) / 100, at[0].left, at[0].top])',
  '      .translate(-entry.node.clientLeft, -entry.node.clientTop);',
  '  }',
  '  function clearCuts() {',
  '    cutMasked.forEach(function (node) { MASK_PROPS.forEach(function (prop) { node.style.removeProperty(prop); }); });',
  '    cutMasked = [];',
  '  }',
  '  // White keeps, the shapes in black take out; room around the box keeps a shadow or a glow.',
  '  function maskOut(node, shapes) {',
  '    var m = CUT_MARGIN;',
  '    var w = node.offsetWidth + 2 * m;',
  '    var h = node.offsetHeight + 2 * m;',
  '    var box = \'x="\' + -m + \'" y="\' + -m + \'" width="\' + w + \'" height="\' + h + \'"\';',
  '    var svg = \'<svg xmlns="http://www.w3.org/2000/svg" width="\' + w + \'" height="\' + h + \'" viewBox="\' + -m + \' \' + -m + \' \' + w + \' \' + h + \'">\' +',
  '      \'<mask id="c" maskUnits="userSpaceOnUse" \' + box + \'><rect \' + box + \' fill="#fff"/><g fill="#000">\' + shapes + \'</g></mask>\' +',
  '      \'<rect \' + box + \' mask="url(#c)"/></svg>\';',
  "    node.style.setProperty('mask-image', 'url(\"data:image/svg+xml,' + encodeURIComponent(svg) + '\")', 'important');",
  "    node.style.setProperty('mask-position', -m + 'px ' + -m + 'px', 'important');",
  "    node.style.setProperty('mask-size', w + 'px ' + h + 'px', 'important');",
  "    node.style.setProperty('mask-repeat', 'no-repeat', 'important');",
  "    node.style.setProperty('mask-clip', 'no-clip', 'important');",
  '    cutMasked.push(node);',
  '  }',
  '  function cutHoles() {',
  '    clearTimeout(cutTimer);',
  '    clearCuts();',
  "    var holes = Array.prototype.filter.call(root.querySelectorAll('.aw-canvas > [data-cut]'), function (hole) {",
  "      return drawn(hole) && !hole.hasAttribute('data-empty') && getComputedStyle(hole).getPropertyValue('--aw-cut-off').trim() !== '1';",
  '    });',
  '    if (!holes.length) return;',
  '    var layers = Array.prototype.filter.call(root.querySelectorAll(CUT_LAYERS), drawn);',
  '    var nodes = holes.concat(layers);',
  '    var resume = holdStill(nodes);',
  '    var entries = nodes.map(placeProbes);',
  '    var frames = entries.map(frameOf);',
  '    entries.forEach(function (entry) { entry.restore(); });',
  '    resume();',
  '    // A card scaled to nothing as it comes in has no frame to measure in yet.',
  '    if (frames.some(function (f) { return Math.abs(f.a * f.d - f.b * f.c) < 1e-6; })) {',
  '      cutTries += 1;',
  '      if (cutTries < CUT_MAX_TRIES) cutTimer = setTimeout(cutHoles, CUT_RETRY_MS);',
  '      return;',
  '    }',
  '    var ranks = nodes.map(rankOf);',
  '    layers.forEach(function (node, k) {',
  '      var mine = frames[holes.length + k].inverse();',
  '      var rank = ranks[holes.length + k];',
  "      var shapes = '';",
  '      holes.forEach(function (hole, i) {',
  '        var over = ranks[i] > rank || (ranks[i] === rank && Boolean(node.compareDocumentPosition(hole) & 4));',
  '        if (!over) return;',
  '        var t = mine.multiply(frames[i]);',
  '        var matrix = [t.a, t.b, t.c, t.d, t.e, t.f].map(function (v) { return Math.round(v * 1000) / 1000; });',
  "        shapes += '<g transform=\"matrix(' + matrix.join(' ') + ')\">' + hole.getAttribute('data-cut') + '</g>';",
  '      });',
  '      if (shapes) maskOut(node, shapes);',
  '    });',
  '  }',
  '  function recut() {',
  '    cutTries = 0;',
  '    cutHoles();',
  '  }',
  '  // The designer redraws the card in place, without a new payload.',
  '  window.awCutHoles = recut;',
  '  var closeTimer = null;',
  '  function onPayload(displayName, description, iconPath, scale, data) {',
  "    var titleEl = document.querySelector('.title');",
  "    var detailEl = document.querySelector('.detail');",
  "    var iconEl = document.querySelector('.icon img');",
  '    if (displayName != null) titleEl.textContent = displayName;',
  '    if (description != null) detailEl.textContent = description;',
  '    if (iconPath) { iconEl.src = fileUrl(iconPath); iconEl.style.display = "block"; }',
  "    else { iconEl.style.display = 'none'; }",
  '    var s = Math.max(0.01, parseFloat(scale || 1) || 1);',
  "    root.style.setProperty('--scale', String(s));",
  '    applyState(data);',
  "    root.classList.toggle('is-hidden', data.hidden === true);",
  '    applyArtwork(data);',
  '    applyMeta(data);',
  '    applyProgress(data);',
  "    var words = { game: String(data.gameName || '').trim(), title: displayName != null ? String(displayName) : lineWords.title || '', detail: description != null ? String(description) : lineWords.detail || '', rarity: rarityText(data), unlocked: data.gameTotal ? String(data.gameUnlocked || 0) : '', total: String(data.gameTotal || ''), dlc: String(data.dlcName || ''), level: String(data.level || ''), rank: String(data.rank || ''), xp: String(data.xp || '') };",
  '    applyWords(words, picturesOf(data));',
  '    prepareMotion();',
  "    var inMs = timing('--ach-in', 520);",
  "    var outMs = timing('--ach-out', 380);",
  '    var marquees = [marqueePlan(titleEl), marqueePlan(detailEl)];',
  '    var readMs = Math.max(0, (marquees[0] || {}).readMs || 0, (marquees[1] || {}).readMs || 0);',
  '    var shownMs = readMs > 0 ? Math.max(total, Math.min(inMs + readMs + outMs, MARQUEE_MAX_TOTAL_MS)) : total;',
  '    var holdMs = Math.max(0, shownMs - inMs - outMs);',
  "    root.style.setProperty('--ach-hold', holdMs + 'ms');",
  "    root.classList.remove('active');",
  '    void root.offsetWidth;',
  "    root.classList.add('active');",
  '    tickCounts();',
  '    recut();',
  '    // A font that lands later moves the lines it sets, and the cuts made in them.',
  "    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(recut);",
  '    replayPictures();',
  '    if (window.api && window.api.notificationRenderReady) window.api.notificationRenderReady();',
  '    requestAnimationFrame(function () { marquees.forEach(startMarquee); });',
  '    clearTimeout(closeTimer);',
  '    closeTimer = setTimeout(function () {',
  "      root.classList.remove('active');",
  '      if (window.api && window.api.closeNotificationWindow) window.api.closeNotificationWindow();',
  '    }, shownMs);',
  '  }',
  '  if (window.api && window.api.onNotification) window.api.onNotification(function (d) {',
  '    onPayload(d && d.displayName, d && d.description, d && (d.iconPath || d.icon), d && d.scale, d || {});',
  '  });',
  '});',
].join('\n');

/*
  One spelling for an inline script, and the CSP hash that matches it. A srcdoc preview inherits
  the embedder's CSP, so it only runs because view/app.html lists these hashes - change the engine
  by one character and the preview breaks until the policy is updated (a test enforces this).
*/
function inlineScript(source) {
  return `<script>\n${source}\n</script>`;
}

function inlineScriptHash(source) {
  return `sha256-${crypto.createHash('sha256').update(`\n${source}\n`, 'utf8').digest('base64')}`;
}

// The card itself. Shared by the generated preset and by the designer's preview so both lay out the
// exact same DOM.
const PRESET_MARKUP = [
  '<div class="ach"><div class="icon"><img src="" alt="" /></div>',
  '<div class="text_wrap">',
  '<div class="meta" hidden><span class="game" hidden></span><span class="rarity" hidden></span></div>',
  '<p class="title"></p><span class="detail"></span>',
  '<div class="progress_line" hidden><span class="progress_track"><span class="progress_meter"></span></span><span class="progress_label"></span></div></div></div>',
].join('');

/*
  Every earlier PRESET_ENGINE, as the sha256 of its text: a preset made by an older build, a gallery
  one included, carries one of them. When the engine changes, the hash of the one it replaces joins
  the list; test/core/presetEngineUpgrade.test.js pins the current one so that is not forgotten.
*/
const PAST_ENGINE_HASHES = new Set([
  'f61335611279536ec8828c72de93c3c0490a94531d2db8918c4c6f67c8202f98', // 2027-01-02
  '64943391df0219ab5c337ba884db6575b0fc2f2fec4a696fb9c0da8e18b87b42', // 2027-01-01
  'd52325d612a98dec3b6fcee7d63cb7cca45c20c19122c26f5ab11e43e741b9eb', // 2027-01-01
  '1fbbb5fde1ae58dcd46a295f591172f260f16aa387b21355bb9f11eb7c73ca8f', // 2027-01-01
  'e628c1aaf8a851cf8628d389c96a47efc31319d093134d14cc109b1421005769', // 2026-12-26
  '3ec4a7b5ac168d4736c241af70f6207d2fb736e29821caed717e2ae256b3adb1', // 2026-12-25
  'cd3c7e7d758ebc881ab9381ce3b1bd342b6c6cc36e543861e8c8fec4e73bb319', // 2026-11-05
  '9f39ca91bfb36fec7ede2a7ebdf17a4fcf23173eeb7e0ffe95462a2fa790fb66', // 2026-10-27
  '0bf7dc63d35232989dc966ef0bb24f4359d4ea7f50f4a5bee036b8c343a698da', // 2026-10-27
  'a979e46b0cfb4fece4bdce077867c83339f98b289219946e9d72eb0dc9383cf2', // 2026-10-27
  '1945578c4f4e59811ecae42a93c5354e92cb521d23de68ddaf894edb05b74d37', // 2026-10-26
  '831f03e4a0257ea1f0a78efe2bbfb8ff523f3e490e8bf862b6ac03da94ed3ef6', // 2026-10-26
  '29f5f32d4c8f0228c74bc11d80241cf23cc735400fff5556f88510c3ee26595f', // 2026-10-25
  '68a3c58a2b326263146f581a5203829dde433a7d78d3203d85e4f2318f21b481', // 2026-10-20
  '407d161123a452db3a887dc76775c2d0fb48211fedda44e1d874fdebb498454c', // 2026-10-08
  'a371f23e1d7c444ba798ddc0748a800d3057ba11ae6c33a2a5458d6d2c5a421a', // 2026-09-18
  '2109f39a61a6cffeec4acedb497cf96f130d4ab1f8f04af960b0196403417dda', // 2026-08-23
  '66b2ad0a496d88e9abedadbd25d48527586289d51a55044bea4e86977c4e5331', // 2026-08-22
  '8de0348986b96c1e304fc7c798b0b6a07f484e5b133aef72f43bb5dbfa065d8d', // 2026-08-16
]);

const CARD_ITEMS = /(?<=<div class="ach">)<div class="aw-canvas" aria-hidden="true">(?:<div class="aw-card"><\/div>)?(?:<div data-i="[^>]*>(?:(?!<\/?div)[\s\S])*<\/div>)*<\/div>/;

const engineHash = (source) => crypto.createHash('sha256').update(String(source).replace(/\r\n/g, '\n').trim(), 'utf8').digest('hex');

/*
  A page that is the shared card with one of those engines, given today's: it then draws its tiers
  as every other preset does, and can be a base the designer customises. Null for a page that is
  current, is not the shared card, or runs any script that is not one of ours.
*/
function upgradeEngineHtml(html) {
  // The items a design added sit at the head of the card.
  if (typeof html !== 'string' || !html.replace(CARD_ITEMS, '').includes(PRESET_MARKUP)) return null;
  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script[^>]*>/gi)];
  if (scripts.length !== 1 || scripts[0][0].slice(0, 8) !== '<script>' || !PAST_ENGINE_HASHES.has(engineHash(scripts[0][1]))) return null;
  return html.replace(scripts[0][0], () => inlineScript(PRESET_ENGINE));
}

/*
  Parts move through their own `translate`, `rotate` and `scale`, so they compose with a preset's
  animated `transform`. Items sit in one container with no stacking context: z-index -1 puts one
  behind the text, still above the card's background.
*/
const CANVAS_CLASS = 'aw-canvas';
const CARD_CLASS = 'aw-card';
const CARD_SELECTOR = `.ach > .${CANVAS_CLASS} > .${CARD_CLASS}`;
const CANVAS_PART_SELECTORS = {
  icon: '.icon',
  text: '.text_wrap',
  title: '.title',
  detail: '.detail',
  meta: '.meta',
  game: '.game',
  rarity: '.rarity',
  progress: '.progress_line',
};
const CANVAS_TEXT_PARTS = ['title', 'detail', 'meta', 'game', 'rarity', 'progress'];
const CANVAS_TEXT_COLOR = { accent: 'var(--accent, #ffffff)', text: 'var(--text, #ffffff)' };

const CANVAS_FONT_FAMILY = 'AW Item Font';

// Shapes CSS cannot draw with a border: an SVG polygon in a 100x100 box stretched over the item.
const CANVAS_POLYGONS = new Set(schema.CANVAS_POLYGON_SHAPES);
const fmt = (value) => String(Number(value.toFixed(1)));

// Stretched to fill its box, so the handles frame the star rather than the circle around it.
function starPoints(count, depth) {
  const raw = Array.from({ length: count * 2 }, (_, i) => {
    const radius = i % 2 ? depth / 2 : 50;
    const angle = (Math.PI / count) * i - Math.PI / 2;
    return [radius * Math.cos(angle), radius * Math.sin(angle)];
  });
  const xs = raw.map(([x]) => x);
  const ys = raw.map(([, y]) => y);
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
  const [spanX, spanY] = [Math.max(...xs) - minX, Math.max(...ys) - minY];
  return raw.map(([x, y]) => [((x - minX) / spanX) * 100, ((y - minY) / spanY) * 100]);
}

// A polygon's corners in a 100x100 box, from the shape's own settings.
function shapePoints(item) {
  const setting = (key) => item[key] ?? schema.CANVAS_SHAPE_SETTINGS[item.shape][key][2];
  if (item.shape === 'triangle') return [[setting('apex'), 0], [100, 100], [0, 100]];
  if (item.shape === 'diamond') return [[50, 0], [100, 50], [50, 100], [0, 50]];
  if (item.shape === 'arrow') {
    const neck = 100 - setting('head');
    const top = 50 - setting('shaft') / 2;
    return [[0, top], [neck, top], [neck, 0], [100, 50], [neck, 100], [neck, 100 - top], [0, 100 - top]];
  }
  return starPoints(setting('points'), setting('depth'));
}

// Each corner cut back by up to `round` pixels along both its edges, the two cuts joined by a curve.
function roundedPath(points, round) {
  const toward = (from, to) => {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
    const cut = Math.min(round, length / 2) / length;
    return [from[0] + (to[0] - from[0]) * cut, from[1] + (to[1] - from[1]) * cut];
  };
  const xy = ([x, y]) => `${fmt(x)} ${fmt(y)}`;
  const corners = points.map((point, i) => ({
    from: toward(point, points[(i + points.length - 1) % points.length]),
    at: point,
    to: toward(point, points[(i + 1) % points.length]),
  }));
  return `M${xy(corners[0].from)}${corners.map((corner) => `L${xy(corner.from)}Q${xy(corner.at)} ${xy(corner.to)}`).join('')}Z`;
}

// A tier's own colour, with the custom presets' defaults for a bundled base that has none.
const CANVAS_TIER_PAINT = {
  bronze: 'var(--rare-bronze, #cd7f32)',
  silver: 'var(--rare-silver, #9fb2cc)',
  gold: 'var(--rare-accent, #ffd24e)',
  platinum: 'var(--platinum-accent, #cfe3ff)',
};

function shapePaint(item) {
  if (item.fillMode === 'none') return 'transparent';
  if (item.fillMode === 'accent') return 'var(--accent)';
  if (CANVAS_TIER_PAINT[item.fillMode]) return CANVAS_TIER_PAINT[item.fillMode];
  if (item.fillMode === 'radial') return `radial-gradient(closest-side, ${item.fill}, ${item.fill2})`;
  return item.fillMode === 'gradient' ? `linear-gradient(${item.angle}deg, ${item.fill}, ${item.fill2})` : item.fill;
}

const strokePaint = (look) => (look.strokeColor === 'accent' ? 'var(--accent)' : look.strokeColor);

// What a text or a card line draws behind itself; every value went through the schema.
function boxLook(look) {
  const rules = [];
  if (look.fillMode) rules.push(`background: ${shapePaint(look)};`);
  if (look.radius != null) rules.push(`border-radius: ${look.radius}px;`);
  if (look.pad != null) rules.push(`padding: ${look.pad}px;`);
  if (look.stroke) rules.push(`border: ${look.stroke}px solid ${strokePaint(look)};`);
  return rules;
}

// An icon is its paint seen through the icon's outline.
const canvasIconMask = (name) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path fill-rule='evenodd' d='${schema.CANVAS_ICONS[name]}'/></svg>`)}")`;

/*
  Where each state can be told apart on the card: the engine's state classes, and the progress line
  it shows for a progress popup (normal and progress popups have no class of their own). No card
  matches two of them, or an item drawn its own way in each would show twice: a rare unlock that
  carries a progress line is its tier, and a playtime popup that carries one keeps the normal look.
*/
const CANVAS_STATE_SELECTORS = {
  normal: ':not(.state-rare, .state-platinum):is(.is-playtime, :not(:has(.progress_line:not([hidden]))))',
  bronze: '.tier-bronze',
  silver: '.tier-silver',
  gold: '.tier-gold',
  platinum: '.state-platinum',
  progress: ':not(.state-rare, .state-platinum, .is-playtime):has(.progress_line:not([hidden]))',
};

// How older sheets told those two states apart, before a playtime popup could carry a progress line.
const PAST_STATE_SELECTORS = {
  normal: ':not(.state-rare, .state-platinum):not(:has(.progress_line:not([hidden])))',
  progress: ':not(.state-rare, .state-platinum):has(.progress_line:not([hidden]))',
};

// An older preset's stylesheet with today's selectors, or null when it has none of the old ones.
function upgradeStateCss(css) {
  const upgraded = Object.entries(PAST_STATE_SELECTORS).reduce((text, [state, past]) => text.replaceAll(past, CANVAS_STATE_SELECTORS[state]), String(css || ''));
  return upgraded === String(css || '') ? null : upgraded;
}

// Where each tier's word for {tier} shows; a platinum popup carries no tier class.
const CANVAS_TIER_STATES = { bronze: '.tier-bronze', silver: '.tier-silver', gold: '.tier-gold', platinum: '.state-platinum' };

// A CSS string for `content`. `<` is escaped too, so a word cannot close the <style> it sits in.
const cssString = (text) => `"${String(text).replace(/[\\"<\n]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `)}"`;

/*
  Each entrance starts from its own frame and ends where the element sits. It runs while the engine
  holds `.active` on the card, so it replays with every popup; its delay counts from the card's start.
*/
const CANVAS_ENTER_FROM = {
  fade: 'opacity: 0;',
  rise: 'opacity: 0; transform: translateY(14px);',
  drop: 'opacity: 0; transform: translateY(-14px);',
  left: 'opacity: 0; transform: translateX(-18px);',
  right: 'opacity: 0; transform: translateX(18px);',
  zoom: 'opacity: 0; transform: scale(0.8);',
  pop: 'opacity: 0; transform: scale(0.5);',
};
const CANVAS_ENTER_EASE = { pop: 'cubic-bezier(0.34, 1.56, 0.64, 1)' };
const CANVAS_ENTER_EASE_DEFAULT = 'cubic-bezier(0.22, 1, 0.36, 1)';
/*
  The effects that keep the element's own look: a shake adds to its transform and a burst to its
  filters (animation-composition), each after a short fade in. A typed letter is hidden until its
  turn; the count animation only times the engine, which writes the numbers.
*/
const CANVAS_EFFECT_KEYFRAMES = {
  appear: '@keyframes aw-cv-appear { from { opacity: 0; } }',
  shake:
    '@keyframes aw-cv-shake { 0%, 100% { transform: none; } 15% { transform: translateX(-5px) rotate(-1.5deg); } 30% { transform: translateX(5px) rotate(1.5deg); } ' +
    '45% { transform: translateX(-4px) rotate(-1deg); } 60% { transform: translateX(3px) rotate(0.5deg); } 75% { transform: translateX(-2px); } }',
  burst:
    '@keyframes aw-cv-burst { 0% { filter: brightness(2.4) drop-shadow(0 0 0 var(--accent, #ffffff)); } 30% { filter: brightness(1.7) drop-shadow(0 0 10px var(--accent, #ffffff)); } ' +
    '100% { filter: brightness(1) drop-shadow(0 0 24px transparent); } }',
  letter: '@keyframes aw-cv-letter { from, to { opacity: 0; } }',
  count: '@keyframes aw-cv-count { from { --aw-k: 0; } to { --aw-k: 1; } }',
  fill: '@keyframes aw-cv-fill { from { width: 0; } }',
};
const CANVAS_COUNT_EASE = 'cubic-bezier(0.33, 1, 0.68, 1)';
// Shown each in turn over the typing time, from where the engine numbered them: the last one as it ends.
const CANVAS_LETTER_RULE = '.ach.active .aw-ch { animation: aw-cv-letter 0s linear calc(var(--aw-type-at) + var(--aw-type-for) * (var(--aw-i) + 1) / var(--aw-n)) backwards; }';

/*
  A loop starts once the item is in, and keeps the look the item already has: `shine` brightens its
  own filters, so its keyframes are written per item.
*/
const CANVAS_LOOP_KEYFRAMES = {
  pulse: '50% { transform: scale(1.06); }',
  float: '50% { transform: translateY(-3px); }',
  swing: '25% { transform: rotate(4deg); } 75% { transform: rotate(-4deg); }',
  // Both ends written: after an entrance that moved the item, Chromium reads an implied start to
  // 360deg as no turn at all.
  spin: 'from { transform: rotate(0deg); } to { transform: rotate(360deg); }',
};
const CANVAS_LOOP_TIMING = { pulse: [1600, 'ease-in-out'], float: [2400, 'ease-in-out'], swing: [2000, 'ease-in-out'], spin: [6000, 'linear'], shine: [2200, 'ease-in-out'], orbit: [3200, 'linear'] };
const loopTiming = ({ loop, speed = 100 }) => `${Math.round((CANVAS_LOOP_TIMING[loop][0] * 100) / speed)}ms ${CANVAS_LOOP_TIMING[loop][1]}`;

/*
  A light that runs along the outline of a shape, at an even pace: a spot following the outline,
  seen only through the ring the outline covers, over the outline itself dimmed. Without reduced
  motion only, and where the browser can follow a shape (an older OBS keeps the plain outline).
*/
const CANVAS_ORBIT_WIDTH = 2;
const CANVAS_ORBIT_SPOT = { share: 0.4, min: 24, max: 160 };
function orbitCss(item, at) {
  const width = item.stroke || CANVAS_ORBIT_WIDTH;
  const half = width / 2;
  const color = strokePaint(item);
  const spot = Math.round(Math.min(CANVAS_ORBIT_SPOT.max, Math.max(CANVAS_ORBIT_SPOT.min, Math.hypot(item.w, item.h) * CANVAS_ORBIT_SPOT.share)));
  const radius = Math.max(0, Math.min(item.radius, item.w / 2, item.h / 2) - half);
  const path = item.shape === 'ellipse' ? `ellipse(calc(50% - ${half}px) calc(50% - ${half}px) at 50% 50%)` : `inset(${half}px round ${radius}px)`;
  const ring = 'linear-gradient(#000 0 0)';
  return [
    item.stroke ? `.ach${at} { border-color: color-mix(in srgb, ${color} 30%, transparent); }` : '',
    `.ach${at} > span { display: block; position: absolute; inset: ${-(item.stroke || 0)}px; box-sizing: border-box; padding: ${width}px; border-radius: inherit; ` +
      `-webkit-mask: ${ring} content-box, ${ring}; -webkit-mask-composite: xor; mask: ${ring} content-box exclude, ${ring}; }`,
    `.ach${at} > span > i { position: absolute; width: ${spot}px; height: ${spot}px; background: radial-gradient(closest-side, #ffffff, ${color} 35%, transparent); offset-path: ${path}; }`,
    `.ach.active${at} > span > i { animation: aw-cv-orbit ${loopTiming(item)} infinite; }`,
  ].filter(Boolean);
}
const CANVAS_ORBIT_KEYFRAMES = '@keyframes aw-cv-orbit { from { offset-distance: 0%; } to { offset-distance: 100%; } }';


/*
  What one entrance asks of the stylesheet: the animations on its element, each with how it composes
  with what the element already has, the keyframes they use, and the properties that tell the engine
  to type or count the element's text.
*/
function entranceCss({ enter, delay = 0, dur }) {
  const ms = schema.canvasEnterMs(enter, dur);
  if (enter === 'type') return { animations: [], keyframes: ['letter'], marks: `--aw-type: 1; --aw-type-at: ${delay}ms; --aw-type-for: ${ms}ms;` };
  if (enter === 'count') return { animations: [[`aw-cv-count ${ms}ms linear ${delay}ms both`, 'replace']], keyframes: ['count'], marks: '--aw-count: 1; font-variant-numeric: tabular-nums;' };
  if (enter === 'shake' || enter === 'burst') {
    const [fade, fill] = enter === 'shake' ? [120, 'both'] : [160, 'backwards'];
    const animations = [
      [`aw-cv-appear ${fade}ms linear ${delay}ms both`, 'replace'],
      [`aw-cv-${enter} ${ms}ms ease-out ${delay}ms ${fill}`, 'add'],
    ];
    return { animations, keyframes: ['appear', enter] };
  }
  return { animations: [[`aw-cv-${enter} ${ms}ms ${CANVAS_ENTER_EASE[enter] || CANVAS_ENTER_EASE_DEFAULT} ${delay}ms both`, 'replace']], keyframes: [enter] };
}

// Selectors follow `.ach`. A part's rules are important, so they win over its preset's own animation.
function canvasMotionCss(variants, canvas) {
  const keyframes = new Set();
  const marks = [];
  const rules = [];
  const orbits = [];
  const use = (names) => names.forEach((name) => keyframes.add(CANVAS_EFFECT_KEYFRAMES[name] || `@keyframes aw-cv-${name} { from { ${CANVAS_ENTER_FROM[name]} } }`));
  const animate = (at, animations, important = '') => {
    if (!animations.length) return;
    const ways = animations.map(([, way]) => way);
    const composition = ways.includes('add') ? ` animation-composition: ${ways.join(', ')}${important};` : '';
    rules.push(`${at} { animation: ${animations.map(([animation]) => animation).join(', ')}${important};${composition} }`);
  };
  const views = Object.fromEntries(ALL_STATES.map((state) => [state, schema.canvasPartsIn(canvas, state).motion]));
  const timed = schema.CANVAS_MOTION_PARTS.flatMap((part) => groupStates((state) => views[state][part]).map((group) => ({ ...group, part })));
  for (const { part, value: motion, states } of timed) {
    if (!motion) continue;
    const { animations, keyframes: names, marks: mark } = entranceCss(motion);
    use(names);
    // The bar's figures count in its label while the bar itself fills.
    const counter = part === 'progress' && motion.enter === 'count';
    const at = ` ${counter ? CANVAS_STYLE_SELECTORS.progress : CANVAS_PART_SELECTORS[part]}`;
    if (mark) marks.push(`${inStates('.ach', states)}${at} { ${mark} }`);
    const card = inStates('.ach.active', states);
    animate(`${card}${at}`, animations, ' !important');
    if (counter) {
      use(['fill']);
      animate(`${card} .progress_meter`, [[`aw-cv-fill ${schema.canvasEnterMs(motion.enter, motion.dur)}ms ${CANVAS_COUNT_EASE} ${motion.delay || 0}ms both`, 'replace']], ' !important');
    }
  }
  variants.forEach(({ item, select, id }) => {
    const at = ` > .${CANVAS_CLASS} > ${select}`;
    const { animations, keyframes: names, marks: mark } = item.enter ? entranceCss(item) : { animations: [], keyframes: [] };
    use(names);
    if (mark) marks.push(`.ach${at} { ${mark} }`);
    if (item.loop === 'orbit') orbits.push(...orbitCss(item, at));
    else if (item.loop) {
      const name = item.loop === 'shine' ? `aw-cv-shine-${id}` : `aw-cv-loop-${item.loop}`;
      const frames = item.loop === 'shine' ? `50% { filter: ${[...itemFilters(item), 'brightness(1.35)'].join(' ')}; }` : CANVAS_LOOP_KEYFRAMES[item.loop];
      keyframes.add(`@keyframes ${name} { ${frames} }`);
      const start = item.enter ? (item.delay || 0) + schema.canvasEnterMs(item.enter, item.dur) : 0;
      animations.push([`${name} ${loopTiming(item)} ${start}ms infinite`, 'replace']);
    }
    animate(`.ach.active${at}`, animations);
  });
  if (keyframes.has(CANVAS_EFFECT_KEYFRAMES.letter)) rules.push(CANVAS_LETTER_RULE);
  if (orbits.length) rules.push(`@supports (offset-path: inset(1px round 1px)) {\n${[CANVAS_ORBIT_KEYFRAMES, ...orbits].join('\n')}\n}`);
  if (!rules.length && !marks.length) return [];
  return [`@media (prefers-reduced-motion: no-preference) {\n${[...keyframes, ...marks, ...rules].join('\n')}\n}`];
}

/*
  A drop shadow with no direction or distance set is the one every older layout has, written as it
  always was. Past 40 the blur stops growing and a tighter second layer adds the density.
*/
function dropShadowFilters(item, color) {
  const size = item.shadow;
  const blur = Math.min(size, 40);
  if (item.shadowAngle == null && item.shadowDistance == null && size <= 40) return [`drop-shadow(0 ${Math.round(size / 3)}px ${blur}px ${color})`];
  const turn = ((item.shadowAngle ?? 180) * Math.PI) / 180;
  const distance = item.shadowDistance ?? Math.round(size / 3);
  const x = Number((Math.sin(turn) * distance).toFixed(2));
  const y = Number((-Math.cos(turn) * distance).toFixed(2));
  const layers = [`drop-shadow(${x}px ${y}px ${blur}px ${color})`];
  if (size > 40) layers.push(`drop-shadow(${x}px ${y}px ${size - 40}px ${color})`);
  return layers;
}

// A plain shadow falls down and to the back; a glow spreads evenly in its colour, twice for strength.
function itemFilters(item) {
  const filters = [];
  if (item.shadow) {
    const color = item.shadowColor === 'accent' ? 'var(--accent)' : item.shadowColor || 'rgba(0, 0, 0, 0.55)';
    if (item.shadowStyle === 'glow') filters.push(`drop-shadow(0 0 ${Math.round(item.shadow / 2)}px ${color})`, `drop-shadow(0 0 ${item.shadow}px ${color})`);
    else filters.push(...dropShadowFilters(item, color));
  }
  if (item.blur) filters.push(`blur(${item.blur}px)`);
  return filters;
}

function shapeFilter(item) {
  const filters = itemFilters(item);
  return filters.length ? `filter: ${filters.join(' ')};` : '';
}

const DASH_ATTRS = {
  dashed: (width) => ` stroke-dasharray="${width * 3} ${width * 2}"`,
  dotted: (width) => ` stroke-dasharray="0 ${width * 2}" stroke-linecap="round"`,
};

/*
  Every value here went through the schema: hex colours and plain numbers only. Drawn in the item's
  own pixels once its corners are rounded or its outline dashed, so neither is stretched with the box.
*/
const pointsIn = (item, w, h) => shapePoints(item).map(([x, y]) => [(x * w) / 100, (y * h) / 100]);

function polygonSvg(item, id) {
  const gradientId = `aw-cv-g${id}`;
  const stops = `<stop offset="0" stop-color="${item.fill}"/><stop offset="1" stop-color="${item.fill2}"/>`;
  let defs = '';
  if (item.fillMode === 'gradient') defs = `<defs><linearGradient id="${gradientId}" gradientTransform="rotate(${item.angle - 90} 0.5 0.5)">${stops}</linearGradient></defs>`;
  if (item.fillMode === 'radial') defs = `<defs><radialGradient id="${gradientId}" cx="0.5" cy="0.5" r="0.5">${stops}</radialGradient></defs>`;
  // The state and tier colours are CSS variables, which only a style (not a fill attribute) resolves.
  const fill = item.fillMode === 'none' ? 'none' : defs ? `url(#${gradientId})` : item.fill;
  const variable = item.fillMode === 'accent' ? 'var(--accent)' : CANVAS_TIER_PAINT[item.fillMode];
  const accentLine = item.stroke && item.strokeColor === 'accent' ? 'stroke: var(--accent)' : '';
  const style = [variable && `fill: ${variable}`, accentLine].filter(Boolean).join('; ');
  const paint = [variable ? '' : `fill="${fill}"`, style && `style="${style}"`].filter(Boolean).join(' ');
  const dash = item.stroke && DASH_ATTRS[item.dash] ? DASH_ATTRS[item.dash](item.stroke) : '';
  const stroke = item.stroke ? `${accentLine ? '' : ` stroke="${item.strokeColor}"`} stroke-width="${item.stroke}" stroke-linejoin="round" vector-effect="non-scaling-stroke"${dash}` : '';
  const [w, h] = item.round || dash ? [item.w, item.h] : [100, 100];
  return `<svg viewBox="0 0 ${fmt(w)} ${fmt(h)}" preserveAspectRatio="none">${defs}${polygonOutline(pointsIn(item, w, h), item.round)} ${paint}${stroke}/></svg>`;
}

// A polygon's element, left open for its attributes.
const polygonOutline = (points, round) =>
  round ? `<path d="${roundedPath(points, round)}"` : `<polygon points="${points.map(([x, y]) => `${fmt(x)},${fmt(y)}`).join(' ')}"`;

// A see-through shape's outline in its own pixels, for the engine to cut out of what lies under it.
function cutShape(item) {
  const [w, h] = [item.w, item.h];
  if (item.shape === 'ellipse') return `<ellipse cx="${fmt(w / 2)}" cy="${fmt(h / 2)}" rx="${fmt(w / 2)}" ry="${fmt(h / 2)}"/>`;
  if (!CANVAS_POLYGONS.has(item.shape)) return `<rect width="${fmt(w)}" height="${fmt(h)}" rx="${fmt(Math.min(item.radius, w / 2, h / 2))}"/>`;
  return `${polygonOutline(pointsIn(item, w, h), item.round)}/>`;
}

// Kept on screen while editing, so it can be picked: its outline only, dashed.
function cutLook(item, editing) {
  if (!editing) return 'visibility: hidden;';
  if (CANVAS_POLYGONS.has(item.shape)) return '';
  return `border-radius: ${item.shape === 'ellipse' ? '50%' : `${item.radius}px`}; outline: 1px dashed rgba(255, 255, 255, 0.8); outline-offset: -1px;`;
}

// A line drawn in dashes or dots of its own thickness.
function dashedLine(item) {
  const thickness = Math.max(1, Math.round(item.h));
  if (item.dash === 'dotted') return `radial-gradient(circle closest-side, ${item.fill} 96%, transparent) 0 0 / ${thickness * 2}px ${thickness}px repeat-x`;
  const dash = Math.max(4, thickness * 3);
  return `repeating-linear-gradient(90deg, ${item.fill} 0 ${dash}px, transparent ${dash}px ${dash + Math.max(3, thickness * 2)}px)`;
}

// A picture's outline: its rounded corners, an ellipse, or a polygon cut out of it.
function pictureShape(item) {
  if (item.shape === 'ellipse') return 'border-radius: 50%;';
  if (!CANVAS_POLYGONS.has(item.shape)) return `border-radius: ${item.radius}%;`;
  const round = (item.radius / 100) * Math.min(item.w, item.h);
  if (!round) return `clip-path: polygon(${shapePoints(item).map(([x, y]) => `${fmt(x)}% ${fmt(y)}%`).join(', ')});`;
  const points = pointsIn(item, item.w, item.h);
  return `clip-path: path('${roundedPath(points, round)}');`;
}

// No rule for 'card' without a file: the item inherits the card's font, whichever the preset uses.
function canvasFontRule(item, fonts) {
  const family = FONT_STACKS[item.font];
  if (item.fontFile) return `font-family: '${CANVAS_FONT_FAMILY} ${fonts.indexOf(item.fontFile)}', ${family || 'var(--font, sans-serif)'};`;
  return family ? `font-family: ${family};` : '';
}

// Where a restyled line's text is: the progress line keeps its words in its label.
const CANVAS_STYLE_SELECTORS = { title: '.title', detail: '.detail', meta: '.meta', game: '.game', rarity: '.rarity', progress: '.progress_label' };
// The pseudo-elements a bundled card draws its decorations with, whole selectors.
const CANVAS_DECOR_SELECTORS = { cardBefore: '.ach::before', cardAfter: '.ach::after', iconBefore: '.ach .icon::before', iconAfter: '.ach .icon::after' };
const CANVAS_SELF_ALIGN = { left: 'flex-start', center: 'center', right: 'flex-end' };

// A line's own look, over the preset's text settings. Colour and face reach into the spans a line
// holds (the game name, the rarity chip), which have colours of their own.
function canvasStyleCss(part, style, fonts, states = ALL_STATES) {
  // A decoration paints with the card's accent: its colour is that accent, on it alone.
  if (CANVAS_DECOR_SELECTORS[part]) return [`${inStates(CANVAS_DECOR_SELECTORS[part], states)} { --accent: ${style.color} !important; }`];
  const selector = `${inStates('.ach', states)} ${CANVAS_STYLE_SELECTORS[part]}`;
  const textRules = [];
  const boxRules = [];
  if (style.color) textRules.push(`color: ${CANVAS_TEXT_COLOR[style.color] || style.color} !important;`);
  if (style.fontFile || style.font) textRules.push(canvasFontRule({ font: style.font, fontFile: style.fontFile }, fonts).replace(';', ' !important;'));
  if (style.weight) textRules.push(`font-weight: ${style.weight} !important;`);
  if (style.upper === true) textRules.push('text-transform: uppercase !important; letter-spacing: 0.06em !important;');
  if (style.upper === false) textRules.push('text-transform: none !important; letter-spacing: normal !important;');
  if (style.size) boxRules.push(`font-size: ${style.size}px !important;`);
  if (style.align) boxRules.push(`text-align: ${style.align} !important; align-self: ${CANVAS_SELF_ALIGN[style.align]} !important;`);
  // Its own words, which the engine reads back: encoded, so no character of them is CSS.
  if (style.text) boxRules.push(`--aw-text: "${encodeURIComponent(style.text)}";`);
  const important = (rule) => rule.replace(/;$/, ' !important;');
  const line = `${inStates('.ach', states)} ${part === 'progress' ? '.progress_line' : CANVAS_STYLE_SELECTORS[part]}`;
  const lineRules = [];
  if (style.o != null) lineRules.push(`opacity: ${style.o} !important;`);
  const filters = itemFilters(style);
  if (filters.length) lineRules.push(`filter: ${filters.join(' ')} !important;`);
  if (part !== 'progress') {
    // A box of its own replaces the preset's ring round the line.
    if (style.fillMode || style.stroke) boxRules.push('box-shadow: none !important;');
    boxRules.push(...boxLook(style).map(important));
  }
  const css = [];
  if (textRules.length) css.push(`${selector}, ${selector} * { ${textRules.join(' ')} }`);
  if (style.size) css.push(`${selector} * { font-size: inherit !important; }`);
  if (boxRules.length) css.push(`${selector} { ${boxRules.join(' ')} }`);
  if (lineRules.length) css.push(`${line} { ${lineRules.join(' ')} }`);
  // The bar's width is the whole line's: its label keeps its room and the track takes the rest.
  if (style.w) css.push(`${inStates('.ach', states)} .progress_line { width: ${style.w}px !important; max-width: none !important; }`);
  if (part === 'progress') css.push(...progressBarCss(style, inStates('.ach', states)));
  return css;
}

// The bar is the progress line's fill, on its track; the track's colour, height, corners and outline.
function progressBarCss(style, card) {
  const css = [];
  const track = [];
  if (style.track) track.push(`background: ${style.track} !important;`);
  if (style.h) track.push(`height: ${style.h}px !important;`);
  if (style.radius != null) track.push(`border-radius: ${style.radius}px !important;`);
  if (style.stroke) track.push(`box-shadow: inset 0 0 0 ${style.stroke}px ${strokePaint(style)} !important;`);
  if (track.length) css.push(`${card} .progress_track { ${track.join(' ')} }`);
  if (style.fillMode) css.push(`${card} .progress_meter { background: ${shapePaint(style)} !important; }`);
  return css;
}

/*
  A stored order gives every layer a z-index of its own, all inside the card's stacking context. The
  text column must not open one of its own, or its lines could not go between two items: it loses
  its z-index and its fade. A moved column still opens one (its translate does), and its lines then
  stack among themselves only.
*/
function canvasOrderCss(canvas) {
  if (!canvas.order) return { css: [], zOf: () => null };
  const css = ['.ach .text_wrap { z-index: auto !important; -webkit-mask-image: none !important; mask-image: none !important; }'];
  const z = new Map(canvas.order.map((entry, position) => [entry, position + 1]));
  for (const part of schema.CANVAS_LAYER_PARTS) css.push(`.ach ${CANVAS_PART_SELECTORS[part]} { z-index: ${z.get(part)} !important; }`);
  return { css, zOf: (index) => z.get(index) };
}

// A bundled preset's mark is its card's ::after or ::before, which only its own stylesheet tells.
const partSelector = (part, markPseudo) => {
  if (CANVAS_DECOR_SELECTORS[part]) return CANVAS_DECOR_SELECTORS[part];
  if (part !== 'mark') return `.ach ${CANVAS_PART_SELECTORS[part]}`;
  const pseudos = String(markPseudo || '').split(',').filter((name) => name === 'after' || name === 'before');
  return pseudos.length ? pseudos.map((name) => `.ach::${name}`).join(', ') : null;
};

const ALL_STATES = schema.CANVAS_STATES;
const statesSelector = (states) => states.map((state) => CANVAS_STATE_SELECTORS[state]).join(', ');

// The states, gathered by what `pick` gives for each; a single group means they all agree.
function groupStates(pick) {
  const groups = new Map();
  for (const state of ALL_STATES) {
    const value = pick(state);
    const key = JSON.stringify(value ?? null);
    if (!groups.has(key)) groups.set(key, { value, states: [] });
    groups.get(key).states.push(state);
  }
  return [...groups.values()];
}

// Each selector of a list kept to some states; with all of them it stays as it is.
const inStates = (selector, states) =>
  states.length === ALL_STATES.length
    ? selector
    : selector
        .split(', ')
        .map((one) => one.replace(/^\.ach/, `.ach:is(${statesSelector(states)})`))
        .join(', ');

/*
  The ways one item is drawn: states that draw it alike share one element, so an item no state
  changes is one element with the selector it always had. `off` does not split them: a state that
  switches the item off hides its element.
*/
function itemVariants(item, index) {
  const groups = groupStates((state) => {
    const look = schema.canvasItemIn(item, state);
    delete look.off;
    return look;
  });
  return groups.map(({ value, states }, k) => {
    const split = groups.length > 1;
    const shown = states.filter((state) => !schema.canvasItemIn(item, state).off);
    return {
      item: value,
      index,
      states,
      shown,
      v: split ? k : null,
      id: split ? `${index}-${k}` : String(index),
      select: split ? `[data-i="${index}"][data-v="${k}"]` : `[data-i="${index}"]`,
    };
  });
}

const canvasVariants = (canvas) => canvas.items.flatMap((item, index) => itemVariants(item, index));

function canvasItemCss({ item, select }, { zIndex, fonts, assetUrl, editing }) {
  const css = [];
  // One fitted around the card follows its size (presetSchema.js, surroundsCard).
  const side = (axis, size) => (item.card ? `calc(100% + ${fmt(size - item.card[axis])}px)` : `${size}px`);
  const rules = [
    `left: ${item.x}px; top: ${item.y}px; width: ${side(0, item.w)};`,
    item.kind === 'text' ? '' : `height: ${side(1, item.h)};`,
    `rotate: ${item.r}deg; opacity: ${item.o}; z-index: ${zIndex};`,
    item.flipX || item.flipY ? `scale: ${item.flipX ? -1 : 1} ${item.flipY ? -1 : 1};` : '',
  ];
  if (item.kind === 'text') {
    rules.push(
      `font-size: ${item.size}px; font-weight: ${item.weight}; line-height: 1.25; color: ${CANVAS_TEXT_COLOR[item.color] || item.color};`,
      `text-align: ${item.align}; white-space: pre-wrap; overflow-wrap: anywhere;`,
      item.upper ? 'text-transform: uppercase; letter-spacing: 0.06em;' : '',
      canvasFontRule(item, fonts),
      shapeFilter(item),
      ...boxLook(item)
    );
  } else if (item.kind === 'image') {
    const url = cssUrl(assetUrl ? assetUrl(item.file) : item.file);
    const height = Number((item.fit.w / item.fit.ar).toFixed(1));
    rules.push(
      `${pictureShape(item)} background: ${url} no-repeat;`,
      `background-size: ${item.fit.w}px ${height}px; background-position: ${item.fit.x}px ${item.fit.y}px;`
    );
  } else if (item.kind === 'art') {
    // On a child, as for an icon: what cuts the picture would cut its shadow too.
    rules.push(shapeFilter(item));
    css.push(
      `.ach > .${CANVAS_CLASS} > ${select} > span { display: block; width: 100%; height: 100%; ${pictureShape(item)} ` +
        `background: var(--pic-${item.pic}, none) center / ${item.pic === 'logo' ? 'contain' : 'cover'} no-repeat; }`
    );
  } else if (item.kind === 'icon') {
    // The shadow goes on the item and the mask on its child: a mask would cut the shadow off.
    const mask = `${canvasIconMask(item.icon)} center / contain no-repeat`;
    rules.push(shapeFilter(item));
    css.push(`.ach > .${CANVAS_CLASS} > ${select} > span { display: block; width: 100%; height: 100%; background: ${shapePaint(item)}; -webkit-mask: ${mask}; mask: ${mask}; }`);
  } else if (item.cut) {
    rules.push(cutLook(item, editing));
  } else if (CANVAS_POLYGONS.has(item.shape)) {
    rules.push(shapeFilter(item));
  } else {
    const paint = item.shape === 'line' && item.dash ? dashedLine(item) : shapePaint(item);
    rules.push(
      `background: ${paint}; border-radius: ${item.shape === 'ellipse' ? '50%' : `${item.radius}px`};`,
      item.stroke ? `border: ${item.stroke}px ${item.dash || 'solid'} ${strokePaint(item)};` : '',
      shapeFilter(item)
    );
    if (item.loop === 'orbit') css.push(`.ach > .${CANVAS_CLASS} > ${select} > span { display: none; }`);
  }
  css.unshift(`.ach > .${CANVAS_CLASS} > ${select} { ${rules.filter(Boolean).join(' ')} }`);
  return css;
}

/*
  An element shows in the states that draw it switched on. While editing, one switched off stays
  faint so it can be picked and switched back on; another state's element is never shown.
*/
function variantVisibilityCss({ select, states, shown }, editing) {
  const css = [];
  const at = `> .${CANVAS_CLASS} > ${select}`;
  if (editing && states.length < ALL_STATES.length) css.push(`.ach:not(:is(${statesSelector(states)})) ${at} { display: none !important; }`);
  if (shown.length < ALL_STATES.length) {
    const away = shown.length ? `.ach:not(:is(${statesSelector(shown)}))` : '.ach';
    // Faint, a see-through shape cuts nothing: the engine reads --aw-cut-off.
    const look = editing ? 'opacity: 0.25 !important; outline: 1px dashed rgba(255, 255, 255, 0.6); --aw-cut-off: 1;' : 'display: none !important;';
    css.push(`${away} ${at} { ${look} }`);
  }
  return css;
}

// The card's own parts: placed, hidden and restyled for every state at once, or state by state.
function canvasPartsCss(canvas, { markPseudo, editing, fonts }) {
  const views = Object.fromEntries(ALL_STATES.map((state) => [state, schema.canvasPartsIn(canvas, state)]));
  const css = [];
  for (const part of schema.CANVAS_PARTS) {
    const selector = partSelector(part, markPseudo);
    if (!selector) continue;
    for (const { value: move, states } of groupStates((state) => views[state].move[part])) {
      if (move) css.push(`${inStates(selector, states)} { translate: ${move.x}px ${move.y}px !important; rotate: ${move.r}deg !important; scale: ${move.s} !important; }`);
    }
  }
  for (const part of schema.CANVAS_PARTS) {
    const selector = partSelector(part, markPseudo);
    const states = ALL_STATES.filter((state) => views[state].hidden.includes(part));
    if (selector && states.length) css.push(`${inStates(selector, states)} { ${editing ? 'opacity: 0.3 !important; outline: 1px dashed rgba(255, 255, 255, 0.6);' : 'visibility: hidden !important;'} }`);
  }
  // The text column clips (and fades) its lines so a long one can scroll; a line moved or stretched
  // out of it would be cut off, so the column stops clipping once one of its lines has.
  const outgrown = (state) => views[state].style.progress && views[state].style.progress.w;
  if (ALL_STATES.some((state) => outgrown(state) || CANVAS_TEXT_PARTS.some((part) => views[state].move[part]))) {
    css.push('.ach .text_wrap { overflow: visible !important; -webkit-mask-image: none !important; mask-image: none !important; }');
  }
  return {
    css,
    styles: schema.CANVAS_STYLED_PARTS.flatMap((part) =>
      groupStates((state) => views[state].style[part]).flatMap(({ value, states }) => (value ? canvasStyleCss(part, value, fonts, states) : []))
    ),
  };
}

/*
  `markPseudo` names the pseudo-element that draws the base's brand mark, for a layer. `editing`
  keeps a removed part faintly on screen, so the layout editor can still pick it and put it back.
*/
// While editing, a word with nothing to say in the state on show goes by the name the designer gives
// it (its Insert button's), rather than in braces.
function tokenNameRules(names) {
  if (!names || typeof names !== 'object') return '';
  return Object.entries(names)
    .filter(([token, name]) => /^\w+$/.test(token) && typeof name === 'string' && name.trim())
    .map(([token, name]) => ` .ach > .${CANVAS_CLASS} > [data-empty] [data-tok="${token}"]::before { content: ${cssString(name.trim())}; }`)
    .join('');
}

function canvasCss(rawCanvas, { assetUrl, markPseudo, editing = false, entrances = !editing, tokenNames = null } = {}) {
  const canvas = schema.normalizeCanvas(rawCanvas);
  const fonts = schema.canvasFonts(canvas);
  const parts = canvasPartsCss(canvas, { markPseudo, editing, fonts });
  const css = [...parts.css];
  fonts.forEach((file, index) => {
    const url = cssUrl(assetUrl ? assetUrl(file) : file);
    css.push(`@font-face { font-family: '${CANVAS_FONT_FAMILY} ${index}'; src: ${url} format('${schema.fontFormat(file)}'); font-display: block; }`);
  });
  css.push(...parts.styles);
  const order = canvasOrderCss(canvas);
  css.push(...order.css);
  // Not while editing, unless asked: an element would vanish and come back at every change. A cut
  // is made once the card is in, so a see-through shape stays still.
  const motion = (variants) => (entrances ? canvasMotionCss(variants.filter((variant) => !variant.item.cut), canvas) : []);
  // {tier} in an added text or in a card line's own words.
  for (const [tier, word] of Object.entries(canvas.words || {})) {
    css.push(`.ach${CANVAS_TIER_STATES[tier]} [data-tok="tier"]::after { content: ${cssString(word)}; }`);
  }
  if (!canvas.items.length) return [...css, ...motion([])].join('\n');
  css.push(`.ach > .${CANVAS_CLASS} { position: absolute !important; inset: 0; z-index: auto !important; pointer-events: none; }`);
  css.push(`.ach > .${CANVAS_CLASS} > div { position: absolute; box-sizing: border-box; margin: 0; }`);
  css.push(`.ach > .${CANVAS_CLASS} svg { display: block; width: 100%; height: 100%; overflow: visible; }`);
  // A text that says nothing in this popup is not drawn; while editing it stays faint, its words named.
  css.push(
    editing
      ? `.ach > .${CANVAS_CLASS} > [data-empty][data-i] { opacity: 0.45; } .ach > .${CANVAS_CLASS} > [data-empty] [data-tok]::before { content: '{' attr(data-tok) '}'; }${tokenNameRules(tokenNames)}`
      : `.ach > .${CANVAS_CLASS} > [data-empty] { visibility: hidden; }`
  );
  // A see-through polygon's outline, drawn only while editing (the popup hides the shape).
  if (schema.canvasCuts(canvas)) {
    css.push(`.ach > .${CANVAS_CLASS} > [data-cut] svg * { fill: none; stroke: rgba(255, 255, 255, 0.8); stroke-width: 1px; stroke-dasharray: 4 3; vector-effect: non-scaling-stroke; }`);
  }
  const variants = canvas.items.flatMap((item, index) => {
    const zIndex = order.zOf(index) ?? (item.back ? -1 : 2);
    return itemVariants(item, index).map((variant) => {
      css.push(...canvasItemCss(variant, { zIndex, fonts, assetUrl, editing }), ...variantVisibilityCss(variant, editing));
      return variant;
    });
  });
  css.push(...motion(variants));
  return css.join('\n');
}

const TOKEN_RE = new RegExp(`\\{(${schema.CANVAS_TOKENS.join('|')})\\}`);

// A text's words, with an empty span the engine (or, for {tier}, the stylesheet) fills per token.
const textMarkup = (text) =>
  text
    .split(TOKEN_RE)
    .map((piece, index) => (index % 2 ? `<span data-tok="${piece}"></span>` : escapeHtml(piece)))
    .join('');

// The items' elements; their look is all in canvasCss. Text is escaped, nothing else is user text.
function canvasMarkup(rawCanvas) {
  const canvas = schema.normalizeCanvas(rawCanvas);
  if (!canvas.items.length) return '';
  const inner = (item, id) => {
    if (item.kind === 'text') return textMarkup(item.text);
    if (item.kind === 'icon' || item.kind === 'art') return '<span></span>';
    if (item.loop === 'orbit') return '<span><i></i></span>';
    if (item.cut) return CANVAS_POLYGONS.has(item.shape) ? `<svg viewBox="0 0 ${fmt(item.w)} ${fmt(item.h)}" preserveAspectRatio="none">${cutShape(item)}</svg>` : '';
    return item.kind === 'shape' && CANVAS_POLYGONS.has(item.shape) ? polygonSvg(item, id) : '';
  };
  // When the engine starts an animated picture over. The file name changes the markup when the
  // picture does, so the preview rebuilds the element instead of keeping the old picture's restart.
  const replay = (item) => (item.replay ? ` data-replay="${item.enter ? item.delay || 0 : 0}" data-file="${escapeHtml(item.file)}"` : '');
  const pic = (item) => (item.kind === 'art' ? ` data-pic="${item.pic}"` : '');
  const cut = (item) => (item.cut ? ` data-cut="${escapeHtml(cutShape(item))}"` : '');
  const items = canvasVariants(canvas).map(
    ({ item, index, id, v }) => `<div data-i="${index}"${v === null ? '' : ` data-v="${v}"`} data-kind="${item.kind}"${pic(item)}${replay(item)}${cut(item)}>${inner(item, id)}</div>`
  );
  // A card that can be cut paints in a layer of its own, which the engine can cut like the rest.
  const card = schema.canvasCuts(canvas) ? `<div class="${CARD_CLASS}"></div>` : '';
  return `<div class="${CANVAS_CLASS}" aria-hidden="true">${card}${items.join('')}</div>`;
}

// The card's markup with the items in it, for a page this module writes itself. A replacer
// function, because a user's text may hold `$&` and the like, which a replacement string expands.
const markupWithCanvas = (canvas) => PRESET_MARKUP.replace('<div class="ach">', () => `<div class="ach">${canvasMarkup(canvas)}`);

/*
  For a page this module did not write (a bundled preset under a layer): run in the page once it has
  loaded, it swaps the items in. The markup travels as a JSON string and is already escaped.
*/
function canvasScript(rawCanvas) {
  return (
    `(function () { var card = document.querySelector('.ach'); if (!card) return; ` +
    `var old = card.querySelector(':scope > .${CANVAS_CLASS}'); if (old) old.remove(); ` +
    `card.insertAdjacentHTML('afterbegin', ${JSON.stringify(canvasMarkup(rawCanvas))}); })();`
  );
}

// A plain padlock, used as a mask so it takes the colour of the text it sits in.
const HIDDEN_LOCK_MASK =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M7 10V7a5 5 0 0 1 10 0v3h1.5A1.5 1.5 0 0 1 20 11.5v9A1.5 1.5 0 0 1 18.5 22h-13A1.5 1.5 0 0 1 4 20.5v-9A1.5 1.5 0 0 1 5.5 10H7zm2 0h6V7a3 3 0 0 0-6 0v3z'/%3E%3C/svg%3E";

/*
  Slack around the card inside its host window: what the drop shadow and the state glow paint past
  its edge, and no more. It IS the visible gap to the screen corner, since the host places the
  window against the edge, so a card with neither gets almost none.
*/
const GLOW_RADIUS_PX = 22;
const ICON_GLOW_RADIUS_PX = 26;
const MAX_PRESET_HEIGHT = 460;
const EDGE_BASE_PX = 4;
// The card's box-shadow is `0 4px 12px`: 12px of blur each side, shifted 4px down.
const SHADOW_EDGE = { x: 12, y: 16 };

function presetEdge(values) {
  const glow = (Math.max(values.glow, values.rareGlow, values.platinumGlow) / 100) * GLOW_RADIUS_PX;
  const shadow = values.shadow > 0;
  return {
    x: Math.ceil(Math.max(shadow ? SHADOW_EDGE.x : 0, glow)) + EDGE_BASE_PX,
    y: Math.ceil(Math.max(shadow ? SHADOW_EDGE.y : 0, glow)) + EDGE_BASE_PX,
  };
}

/*
  The host window's size, written as `<meta width height>`; createNotificationWindow() gives the
  popup exactly this box, so a taller card is cropped. It is derived from the same options that
  generate the stylesheet, so every layout (icon-top included) gets a box that fits.
*/
function presetBoxSize(options = {}, { editing = false } = {}) {
  const values = normalizeOptions(options);
  const room = canvasRoom(values, { editing });
  const card = cardSize(values);
  const edge = presetEdge(values);
  return {
    width: values.width + room.left + room.right + edge.x * 2,
    height: Math.min(MAX_PRESET_HEIGHT + room.top + room.bottom, Math.round(card.height) + room.top + room.bottom + edge.y * 2),
  };
}

function cardSize(values) {
  const lineHeight = 1.35;
  // The free layout can give a line a size of its own, state by state: the tallest one counts.
  const styles = ALL_STATES.map((state) => schema.canvasPartsIn(values.canvas, state).style);
  const sizeOf = (part, usual) => Math.max(...styles.map((style) => (style[part] && style[part].size) || usual));
  const titleHeight = sizeOf('title', values.fontSize) * lineHeight;
  const detailHeight = sizeOf('detail', values.fontSize * (values.detailScale / 100)) * lineHeight * values.descriptionLines;
  // Everything below only appears for some notifications, but the window cannot be resized once it
  // is up - so a preset that CAN show a row is measured as though it does.
  const metaHeight = values.showGameName || values.showRarity ? Math.max(...['meta', 'game', 'rarity'].map((part) => sizeOf(part, values.fontSize * 0.66))) * 1.2 + 2 : 0;
  const progressHeight = values.showProgress ? values.progressHeight + 12 : 0;
  const textHeight = metaHeight + titleHeight + detailHeight + progressHeight;
  const iconHeight = values.layout === 'text-only' ? 0 : values.iconSize;
  const contentHeight = values.layout === 'icon-top' ? iconHeight + values.gap + textHeight : Math.max(iconHeight, textHeight);
  return { width: values.width, height: Math.max(values.minHeight, contentHeight + values.padY * 2 + values.borderWidth * 2) };
}

/*
  The popup shows the card and whatever touches it; an item left floating away from it is a draft
  and only the designer shows it. Sizes are estimated from the options (text wraps unmeasured), the
  same way the card's own height is, so a small margin stands in for the guess.
*/
const CANVAS_TOUCH_PX = 2;
const CANVAS_MAX_ROOM = 400;
// How far past the card the designer lets an item go; the editor keeps items inside it. The pad
// leaves the handles and the rotation knob of an item on the card's edge room to be grabbed.
const CANVAS_EDIT_ROOM = { x: 240, y: 160 };
const CANVAS_EDIT_PAD = 28;

// How far a halo is still seen past what casts it: twice its blur, and what the Flash entrance throws.
const CANVAS_BURST_REACH = 30;
const lightReach = ({ shadow = 0, shadowDistance = 0, blur = 0, enter }) => Math.max(shadow * 2 + shadowDistance + blur * 2, enter === 'burst' ? CANVAS_BURST_REACH : 0);

function canvasItemBounds(item, spread) {
  let h = item.h;
  if (item.kind === 'text') {
    const perLine = Math.max(1, Math.floor(item.w / (item.size * 0.55)));
    const lines = item.text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / perLine)), 0);
    h = lines * item.size * 1.25;
  }
  const rad = (item.r * Math.PI) / 180;
  const halfW = (Math.abs(item.w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))) / 2;
  const halfH = (Math.abs(item.w * Math.sin(rad)) + Math.abs(h * Math.cos(rad))) / 2;
  const cx = item.x + item.w / 2;
  const cy = item.y + h / 2;
  return { left: cx - halfW - spread, right: cx + halfW + spread, top: cy - halfH - spread, bottom: cy + halfH + spread };
}

// Judged on the item and its shadow, not on how far its light fades.
function touchesCard(item, card) {
  const box = canvasItemBounds(item, item.kind === 'text' ? 0 : (item.shadow || 0) + (item.shadowDistance || 0) + (item.blur || 0) + (item.stroke || 0));
  return box.left <= card.width + CANVAS_TOUCH_PX && box.right >= -CANVAS_TOUCH_PX && box.top <= card.height + CANVAS_TOUCH_PX && box.bottom >= -CANVAS_TOUCH_PX;
}

const SIDES = ['left', 'top', 'right', 'bottom'];
// What each part of the card sits in, and moves with.
const CANVAS_PART_PARENTS = { title: 'text', detail: 'text', meta: 'text', progress: 'text', game: 'meta', rarity: 'meta', iconBefore: 'icon', iconAfter: 'icon' };
// These are drawn from the card's very edge, whatever its padding.
const CANVAS_EDGE_PARTS = ['mark', 'cardBefore', 'cardAfter'];
const CANVAS_STILL = { x: 0, y: 0, r: 0, s: 1 };

/*
  The most a part of the card can reach past it in one state, moved, turned, enlarged or lit. Where
  it sits is not known here, so it counts as touching the card's edge, less the card's own padding.
*/
function partOverhang(part, { move, style, motion }, card) {
  const { x, y, r, s } = move[part] || CANVAS_STILL;
  const rad = (r * Math.PI) / 180;
  const [sin, cos] = [Math.abs(Math.sin(rad)) * s, Math.abs(Math.cos(rad)) * s];
  const width = part.startsWith('icon') ? card.height : card.width;
  const growX = (Math.max(0, cos - 1) * width + sin * card.height) / 2;
  const growY = (Math.max(0, cos - 1) * card.height + sin * width) / 2;
  const light = Math.max(lightReach({ ...style[part], ...motion[part] }), part === 'icon' ? card.iconGlow || 0 : 0) * s;
  const parent = CANVAS_PART_PARENTS[part] ? partOverhang(CANVAS_PART_PARENTS[part], { move, style: {}, motion: {} }, { ...card, iconGlow: 0 }) : { left: 0, top: 0, right: 0, bottom: 0 };
  return {
    left: parent.left + Math.max(0, growX + light - x),
    top: parent.top + Math.max(0, growY + light - y),
    right: parent.right + Math.max(0, growX + light + x),
    bottom: parent.bottom + Math.max(0, growY + light + y),
  };
}

// Room each side of the card needs for every state's items, and the elements the popup leaves out.
function canvasRoom(values, { editing = false } = {}) {
  const card = { ...cardSize(values), padX: values.padX, padY: values.padY, iconGlow: values.layout === 'text-only' ? 0 : (values.iconGlow / 100) * ICON_GLOW_RADIUS_PX };
  const room = canvasOverhang(values.canvas, card, { editing });
  if (editing) {
    // Even on both sides, so the card stays centred and still under the pointer as the room grows.
    const x = Math.min(CANVAS_EDIT_ROOM.x, Math.max(room.left, room.right)) + CANVAS_EDIT_PAD;
    const y = Math.min(CANVAS_EDIT_ROOM.y, Math.max(room.top, room.bottom)) + CANVAS_EDIT_PAD;
    return { left: Math.ceil(x), right: Math.ceil(x), top: Math.ceil(y), bottom: Math.ceil(y), detached: room.detached };
  }
  for (const side of SIDES) room[side] = Math.min(CANVAS_MAX_ROOM, Math.ceil(room[side]));
  return room;
}

// How far the items and the card's own parts reach past a card of this size, unclamped. A bundled
// card under a layer is measured by the designer; a generated one is estimated from the options.
function canvasOverhang(rawCanvas, card, { editing = false } = {}) {
  const room = { left: 0, top: 0, right: 0, bottom: 0, detached: [] };
  const canvas = schema.normalizeCanvas(rawCanvas);
  for (const state of ALL_STATES) {
    const view = schema.canvasPartsIn(canvas, state);
    for (const part of schema.CANVAS_PARTS) {
      if (view.hidden.includes(part)) continue;
      const reach = partOverhang(part, view, card);
      for (const side of SIDES) {
        const inset = CANVAS_EDGE_PARTS.includes(part) ? 0 : (side === 'left' || side === 'right' ? card.padX : card.padY) || 0;
        room[side] = Math.max(room[side], reach[side] - inset);
      }
    }
  }
  canvasVariants(canvas).forEach(({ item: drawn, select, shown }) => {
    const item = schema.canvasItemOn(drawn, card.width, card.height);
    // Switched off in every state it stands for, it is never drawn: only the designer shows it. A
    // see-through shape paints nothing of its own.
    if (!editing && (!shown.length || item.cut)) return;
    const box = canvasItemBounds(item, lightReach(item) + (item.stroke || 0));
    if (!touchesCard(item, card)) {
      room.detached.push(select);
      if (!editing) return;
    }
    room.left = Math.max(room.left, -box.left);
    room.top = Math.max(room.top, -box.top);
    room.right = Math.max(room.right, box.right - card.width);
    room.bottom = Math.max(room.bottom, box.bottom - card.height);
  });
  return room;
}

// The card sits off centre by half the difference, so the room on each side is where it is needed.
function canvasPlacementRules(values, editing) {
  const room = canvasRoom(values, { editing });
  const rules = [];
  const dx = (room.left - room.right) / 2;
  const dy = (room.top - room.bottom) / 2;
  if (dx || dy) rules.push(`.ach { left: calc(50% + ${dx}px); top: calc(50% + ${dy}px); }`);
  for (const select of room.detached) {
    rules.push(`.ach > .${CANVAS_CLASS} > ${select} { ${editing ? 'opacity: 0.35; outline: 1px dashed rgba(255, 255, 255, 0.6); --aw-cut-off: 1;' : 'display: none;'} }`);
  }
  return rules.join('\n');
}

function buildCustomPresetHtml(options) {
  const values = normalizeOptions(options);
  const box = presetBoxSize(values);
  return [
    '<!DOCTYPE html>',
    '<html lang="en"><head>',
    '<meta charset="UTF-8" />',
    '<link rel="stylesheet" href="style.css" />',
    `<meta name="duration" content="${values.duration}" />`,
    `<meta width="${box.width}" height="${box.height}" />`,
    '<title>AW Custom Preset</title>',
    '</head><body>',
    markupWithCanvas(values.canvas),
    inlineScript(PRESET_ENGINE),
    '</body></html>',
  ].join('\n');
}

/*
  The same preset as a standalone document for the designer's iframe: real markup/engine/
  stylesheet, plus a stub notification bridge so a draft can be fed a sample payload. `hold` keeps
  the card on screen instead of auto-closing; the designer rebuilds without it to preview the
  entry/exit once.
*/
const PRESET_PREVIEW_BRIDGE = [
  'window.api = {',
  '  onNotification: function (cb) { window.__awRender = cb; },',
  '  notificationRenderReady: function () {},',
  '  closeNotificationWindow: function () {},',
  '};',
  '// Called by the designer on every state change; the engine restarts its own animation.',
  'window.awPreviewApply = function (payload) { if (window.__awRender) window.__awRender(payload || {}); };',
].join('\n');

const PREVIEW_HOLD_MS = 3600000;

// What view/app.html must allow for the designer's preview frame to run at all.
const PREVIEW_SCRIPT_HASHES = [inlineScriptHash(PRESET_PREVIEW_BRIDGE), inlineScriptHash(PRESET_ENGINE)];

// `css` replaces the generated stylesheet: the designer previews a layer over a bundled preset's own.
function buildPresetPreviewHtml(options, { hold = true, assetUrl, css, editing = false, entrances = !editing } = {}) {
  const values = normalizeOptions(options);
  return [
    '<!DOCTYPE html>',
    '<html lang="en"><head>',
    '<meta charset="UTF-8" />',
    `<meta name="duration" content="${hold ? PREVIEW_HOLD_MS : values.duration}" />`,
    '<style id="aw-preview-css">',
    css != null ? css : buildCustomPresetCss(values, { assetUrl, editing, entrances }),
    '</style>',
    // A held preview stays an hour: its picture grows in the time the popup has on screen.
    hold ? `<style>:root { --zoom-max: ${values.duration}ms; }</style>` : '',
    inlineScript(PRESET_PREVIEW_BRIDGE),
    '</head><body>',
    markupWithCanvas(values.canvas),
    inlineScript(PRESET_ENGINE),
    '</body></html>',
  ].join('\n');
}

const FLEX_ALIGN = { left: 'flex-start', center: 'center', right: 'flex-end' };

// What the title takes its colour from. `accent` follows the state, so a rare or completion
// notification recolours the title with the rest of the card.
const TITLE_COLOR = { accent: 'var(--accent)', text: 'var(--text)', custom: 'var(--title-color)' };

// Every property that maps straight onto a CSS custom property, plus the values that are looked up
// in a table (font stack, easing, motion offsets) rather than written by the user.
function rootVariables(values, assetUrl) {
  const lines = [];
  for (const property of PRESET_PROPERTIES) {
    if (!property.css) continue;
    lines.push(`  ${property.css}: ${cssValue(property.key, values[property.key])};`);
  }
  // The travel distance multiplies the offsets rather than reaching CSS: the offsets are percentages
  // of the card, so one number keeps every edge consistent and the box below never has to know.
  const travel = (offset) => {
    const number = parseFloat(offset);
    return `${Math.round(number * (values.entryDistance / 100) * 10) / 10}%`;
  };
  const motionIn = MOTION_OFFSETS[values.animIn];
  const motionOut = MOTION_OFFSETS[values.animOut];
  // The user's own font goes first; the chosen stack stays behind it for the instant before the file
  // loads and for a preset whose file went missing.
  lines.push(`  --font: ${values.fontFile ? `'${CUSTOM_FONT_FAMILY}', ` : ''}${FONT_STACKS[values.fontFamily]};`);
  lines.push(`  --ease: ${EASINGS[values.easing]};`);
  // `same` is the exit the preset always had, written out rather than left implicit so one variable
  // drives the animation whichever way it is set.
  lines.push(`  --ease-out: ${values.easingOut === 'same' ? 'ease-in' : EASINGS[values.easingOut]};`);
  lines.push(`  --in-dx: ${travel(motionIn.dx)}; --in-dy: ${travel(motionIn.dy)}; --in-scale: ${motionIn.scale};`);
  lines.push(`  --out-dx: ${travel(motionOut.dx)}; --out-dy: ${travel(motionOut.dy)}; --out-scale: ${motionOut.scale};`);
  // Set by the engine from the payload's artwork; `none` keeps the plain background when a
  // notification carries no image.
  lines.push('  --artwork: none;');
  /*
    The preset's own background picture: a bare filename beside style.css, so a relative url()
    works once installed. The designer's srcdoc preview has nothing relative to the preset folder,
    so it passes a resolver instead.
  */
  lines.push(`  --bg-image: ${values.bgImage ? cssUrl(assetUrl ? assetUrl(values.bgImage) : values.bgImage) : 'none'};`);
  // Scales the glow the design asked for. Only the glow animation moves it, and only downwards, so
  // the window presetBoxSize measured still fits the brightest frame.
  lines.push('  --glow-pulse: 1;');
  lines.push('  --ach-hold: 5000ms;');
  /*
    `--bg-base` is what the designer set; `--bg` is what the card actually paints. A state
    re-points `--bg` the same way it re-points `--accent`, so one stylesheet can wash a rare
    unlock in its own colour without a second background rule.
  */
  lines.push('  --bg: var(--bg-base);');
  // The pattern's ink: the text colour, at the strength the design asked for.
  const textureShare = seeThrough(values) ? ` * ${values.bgOpacity}` : '';
  lines.push(`  --pattern-ink: color-mix(in srgb, var(--text) calc(var(--pattern-opacity)${textureShare} * 100%), transparent);`);
  return lines;
}

const isPicture = (values) => values.bgMode === 'artwork' || values.bgMode === 'image';
const seeThrough = (values) => values.bgOpacity < 1;
const percentOf = (factor) => `${Number((factor * 100).toFixed(2))}%`;
// A colour at a share of its own alpha; a full share writes the colour untouched.
const faded = (color, share) => (share < 1 ? `color-mix(in srgb, ${color} ${percentOf(share)}, transparent)` : color);

/*
  The text shadow. At the defaults (straight down by 1px, strength up to 100%) this is the rule every
  older preset has, byte for byte. Past 100% a second layer adds the density the alpha cannot.
*/
const hasOldTextShadow = (values) => values.textShadowAngle === 180 && values.textShadowDistance === 1 && values.textShadow <= 100;

/*
  Every line clips its own overflow (ellipsis, marquee), and with it any shadow that falls past the
  glyphs. A shadow beyond the old reach gets room as padding cancelled by an equal negative margin, so
  line positions, widths and truncation stay as they were. Old shadows keep their old rules.
*/
function textShadowRoomRules(values) {
  if (hasOldTextShadow(values) || values.textShadow === 0) return [];
  const room = Math.ceil(values.textShadowDistance + (6 * values.textShadow) / 100);
  const rules = [`.ach .text_wrap, .ach .title, .ach .detail, .ach .game { padding: ${room}px; margin: -${room}px; }`];
  // A scrolling line is cut at the column's old edges, so its text never shows in the room.
  rules.push('.ach .text_wrap:has(.marquee) { padding-left: 0; padding-right: 0; margin-left: 0; margin-right: 0; }');
  // A clamped description keeps its hidden lines just below the last one: room there would show them.
  if (values.descriptionLines > 1) rules.push('.ach .detail { padding-bottom: 0; margin-bottom: 0; }');
  return rules;
}

function textShadowRule(values) {
  const strength = 'var(--text-shadow)';
  const layer = (amount, x, y) => `${x}px ${y}px calc(${amount} * 6px) rgba(0, 0, 0, ${amount})`;
  if (hasOldTextShadow(values)) {
    return `  text-shadow: 0 1px calc(${strength} * 6px) rgba(0, 0, 0, ${strength});`;
  }
  const turn = (values.textShadowAngle * Math.PI) / 180;
  const x = Number((Math.sin(turn) * values.textShadowDistance).toFixed(2));
  const y = Number((-Math.cos(turn) * values.textShadowDistance).toFixed(2));
  const layers = [layer(strength, x, y)];
  if (values.textShadow > 100) layers.push(layer(`calc(${strength} - 1)`, x, y));
  return `  text-shadow: ${layers.join(', ')};`;
}

// The card's background, from the four modes the designer offers. Both picture modes paint their
// image in a layer below the text (see below) and keep a flat colour behind it.
function backgroundRule(values) {
  const share = values.bgOpacity;
  if (values.bgMode === 'gradient') return `  background: linear-gradient(var(--bg-angle), ${faded('var(--bg)', share)} 0%, ${faded('var(--bg2)', share)} 100%);`;
  // A see-through picture card paints its colour inside the picture layer, faded as one with it.
  if (isPicture(values) && seeThrough(values)) return '  background: transparent;';
  return `  background: ${faded('var(--bg)', share)};`;
}

/*
  The picture layer. Opaque, it is the picture dimmed over the card's colour, as it always was. See-
  through, the colour joins the layer as a veil of the same strength over the picture, which mixes to
  the same thing, and the whole layer fades at once so its parts never add up to more than asked.
*/
function pictureLayerRule(values, card) {
  const source = values.bgMode === 'artwork' ? 'var(--artwork)' : 'var(--bg-image)';
  const tint = values.artworkGradient / 100;
  const images = [source];
  if (tint > 0) images.unshift(`linear-gradient(var(--bg-angle), ${faded('var(--bg)', tint)}, ${faded('var(--bg2)', tint)})`);
  let paint = `background-image: ${images.join(', ')}; background-size: cover; background-position: center ${values.artworkPosition}; filter: blur(var(--artwork-blur)); opacity: calc(1 - var(--artwork-dim));`;
  if (seeThrough(values)) {
    images.unshift('linear-gradient(color-mix(in srgb, var(--bg) calc(var(--artwork-dim) * 100%), transparent), color-mix(in srgb, var(--bg) calc(var(--artwork-dim) * 100%), transparent))');
    paint = `background-color: var(--bg); background-image: ${images.join(', ')}; background-size: cover; background-position: center ${values.artworkPosition}; filter: blur(var(--artwork-blur)); opacity: ${values.bgOpacity};`;
  }
  return `${card}::before { content: ''; position: absolute; inset: 0; z-index: 0; border-radius: inherit; ${paint} }`;
}

// The picture grows for as long as the card is up, fast at first and settling at the end. The layout
// editor, which holds the card as it ends, draws it at its full size.
const PICTURE_ZOOM_EASE = 'cubic-bezier(0.25, 0.46, 0.45, 0.94)';
function pictureZoomCss(values, card, moving) {
  if (!(values.artworkZoom > 0)) return [];
  const full = `transform: scale(${1 + values.artworkZoom / 100});`;
  const picture = `${card.replace('.ach', '.ach.active')}::before`;
  const shown = `min(var(--ach-in) + var(--ach-hold) + var(--ach-out), var(--zoom-max, ${PREVIEW_HOLD_MS}ms))`;
  return [
    `@keyframes aw_zoom { to { ${full} } }`,
    `@media (prefers-reduced-motion: no-preference) { ${picture} { ${moving ? `animation: aw_zoom ${shown} ${PICTURE_ZOOM_EASE} forwards;` : full} } }`,
  ];
}

// Accent bar and border. The border is written first so a bar on one edge overrides it there.
function borderRules(values) {
  const rules = [];
  if (values.borderWidth > 0) rules.push('  border: var(--border-width) solid var(--border-color);');
  const side = { left: 'border-left', right: 'border-right', top: 'border-top', bottom: 'border-bottom' }[values.accentBar];
  if (side) rules.push(`  ${side}: var(--bar-size) solid var(--accent);`);
  else if (values.accentBar === 'outline') rules.push('  border: var(--bar-size) solid var(--accent);');
  return rules;
}

// The description line: one line (original behaviour) clips with an ellipsis and scrolls via the
// engine when it overflows. More than one line wraps and clamps instead, which the marquee can't do.
function detailRule(values) {
  const base = '.ach .detail { max-width: 100%; margin: 0; opacity: 0.9; font-size: calc(var(--font-size) * var(--detail-scale));';
  if (values.descriptionLines <= 1) return `${base} white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }`;
  return `${base} display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: var(--detail-lines); overflow: hidden; }`;
}

function layoutRules(values) {
  const rules = [];
  if (values.layout === 'icon-right') rules.push('  flex-direction: row-reverse;');
  else if (values.layout === 'icon-top') rules.push(`  flex-direction: column; justify-content: center; align-items: ${FLEX_ALIGN[values.align]};`);
  return rules;
}

/*
  A radius shape keeps its border and glow on the picture itself. A polygon is a clip path, and a clip
  cuts off its own element's border and shadows, so there the border is an accent copy of the polygon
  behind a picture inset by the border width, and the glow a drop-shadow on the wrapper, which nothing
  clips.
*/
function iconImageRule(values) {
  const base =
    '.ach .icon img { display: block; box-sizing: border-box; width: var(--icon-size); height: var(--icon-size); object-fit: cover;';
  const shape = ICON_SHAPES[values.iconShape] || ICON_SHAPES.rounded;
  if (!shape.clip) {
    return `${base} border: var(--icon-border) solid var(--accent); border-radius: ${shape.radius}; box-shadow: 0 0 calc(var(--icon-glow) * ${ICON_GLOW_RADIUS_PX}px) color-mix(in srgb, var(--accent) 70%, transparent); }`;
  }
  const rules = [
    '.ach .icon { position: relative; filter: drop-shadow(0 0 calc(var(--icon-glow) * 18px) color-mix(in srgb, var(--accent) 70%, transparent)); }',
    `${base} position: relative; padding: var(--icon-border); clip-path: ${shape.clip} content-box; }`,
  ];
  // Drawn only when there is a border: under a picture that covers it, its edge would still fringe.
  if (Number(values.iconBorder) > 0) {
    rules.push(`.ach .icon::before { content: ''; position: absolute; inset: 0; background: var(--accent); clip-path: ${shape.clip}; }`);
  }
  return rules.join('\n');
}

// A text-only card drops the icon entirely rather than rendering it at zero size: the gap and the
// alignment are measured from the boxes that are actually there, and presetBoxSize measures the same
// card, so the window it is given matches what it paints.
function iconRules(values) {
  return values.layout === 'text-only' ? ['.ach .icon { display: none; }'] : [];
}

/*
  The glow as a multiplier the box-shadow reads. A custom property must be @property-registered
  (and typed as a number, not left untyped) to animate smoothly instead of swapping discretely.
  Both keyframes stay at or below 1, so the window measured for the design's glow still fits.
*/
const GLOW_ANIMATIONS = {
  pulse: { name: 'aw_glow_pulse', css: '@keyframes aw_glow_pulse { 0%, 100% { --glow-pulse: 1; } 50% { --glow-pulse: 0.3; } }', duration: 2200 },
  breathe: { name: 'aw_glow_breathe', css: '@keyframes aw_glow_breathe { 0%, 100% { --glow-pulse: 0.55; } 50% { --glow-pulse: 1; } }', duration: 4200 },
};

// Commas that separate layers, not the ones inside a gradient's own parentheses.
function splitLayers(list) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i += 1) {
    if (list[i] === '(') depth += 1;
    else if (list[i] === ')') depth -= 1;
    else if (list[i] === ',' && depth === 0) {
      parts.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts;
}

// background-position for a logo anchored to a corner or the middle of a side, `offset` px from it.
function logoPositionCss(position, offset) {
  const [first, second] = String(position).split('-');
  const edge = (side) => `${side} ${offset}px`;
  if (!second) {
    if (first === 'left' || first === 'right') return `${edge(first)} center`;
    return `center ${edge(first)}`;
  }
  return `${edge(second)} ${edge(first)}`;
}

/*
  The logo shares the card's one `::after` layer with the texture, as the top background layer of
  that pseudo-element: it sits under the text, over the picture, and needs no element of its own.
*/
function logoLayerRule(values, assetUrl, withPattern, card = '.ach') {
  const images = [cssUrl(assetUrl ? assetUrl(values.logoImage) : values.logoImage)];
  const sizes = [`auto ${values.logoSize}px`];
  const positions = [logoPositionCss(values.logoPosition, values.logoOffset)];
  const repeats = ['no-repeat'];
  if (withPattern) {
    const layers = splitLayers(BG_PATTERNS[values.bgPattern]);
    const tiles = String(BG_PATTERN_SIZES[values.bgPattern] || 'auto').split(',').map((tile) => tile.trim());
    layers.forEach((layer, index) => {
      images.push(layer);
      sizes.push(tiles[index] || tiles[0]);
      positions.push('0 0');
      repeats.push('repeat');
    });
  }
  return (
    `${card}::after { content: ''; position: absolute; inset: 0; z-index: 0; border-radius: inherit; pointer-events: none; ` +
    `background-image: ${images.join(', ')}; background-repeat: ${repeats.join(', ')}; ` +
    `background-position: ${positions.join(', ')}; background-size: ${sizes.join(', ')}; }`
  );
}

// The user's font file, loaded by name from beside the stylesheet (or from a data URI in the preview).
function fontFaceRule(values, assetUrl) {
  if (!values.fontFile) return '';
  const url = cssUrl(assetUrl ? assetUrl(values.fontFile) : values.fontFile);
  return `@font-face { font-family: '${CUSTOM_FONT_FAMILY}'; src: ${url} format('${schema.fontFormat(values.fontFile)}'); font-display: block; }`;
}

const CARD_SHADOW = `  box-shadow: 0 4px 12px rgba(0, 0, 0, var(--shadow)), 0 0 calc(var(--glow-strength) * var(--glow-pulse) * ${GLOW_RADIUS_PX}px) color-mix(in srgb, var(--accent) 65%, transparent);`;

// Each edge of the card's border, as the rules above draw it.
function borderWidths(values) {
  const base = values.borderWidth > 0 ? 'var(--border-width)' : '0px';
  const bar = 'var(--bar-size)';
  if (values.accentBar === 'outline') return { top: bar, right: bar, bottom: bar, left: bar };
  const widths = { top: base, right: base, bottom: base, left: base };
  if (widths[values.accentBar]) widths[values.accentBar] = bar;
  return widths;
}

/*
  The card's own paint, in a layer of the canvas when a see-through shape can cut it: the layer
  covers the card out to its border's outer edge, under every part and item. The card keeps its
  border's widths, so nothing in it moves.
*/
function cardLayerCss(values, layers) {
  const edge = borderWidths(values);
  return [
    `${CARD_SELECTOR} {`,
    `  position: absolute; inset: calc(-1 * ${edge.top}) calc(-1 * ${edge.right}) calc(-1 * ${edge.bottom}) calc(-1 * ${edge.left});`,
    '  z-index: -1000; box-sizing: border-box; border-radius: var(--radius); pointer-events: none;',
    backgroundRule(values),
    ...borderRules(values),
    layers ? '  overflow: hidden;' : '',
    CARD_SHADOW,
    '}',
  ];
}

function buildCustomPresetCss(options, { assetUrl, editing = false, entrances = !editing, tokenNames = null } = {}) {
  const values = normalizeOptions(options);
  const flexAlign = FLEX_ALIGN[values.align];
  const artwork = values.bgMode === 'artwork';
  const picture = artwork || values.bgMode === 'image';
  const pattern = Boolean(BG_PATTERNS[values.bgPattern]);
  const logo = Boolean(values.logoImage);
  const layers = picture || pattern || logo;
  const glowAnimation = GLOW_ANIMATIONS[values.glowAnim] || null;
  const cuts = schema.canvasCuts(schema.normalizeCanvas(values.canvas));
  const card = cuts ? CARD_SELECTOR : '.ach';

  const css = [
    // Inherited, so a card layer (see cardLayerCss) pulses with the card.
    '@property --glow-pulse { syntax: "<number>"; inherits: true; initial-value: 1; }',
    fontFaceRule(values, assetUrl),
    ':root {',
    ...rootVariables(values, assetUrl),
    '}',
    'html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: transparent; }',
    '.ach {',
    '  position: fixed; left: 50%; top: 50%;',
    '  transform: translate(-50%, -50%) scale(var(--scale, 1)); transform-origin: center center;',
    '  display: flex; align-items: center; gap: var(--gap); box-sizing: border-box;',
    '  width: var(--width); min-height: var(--min-height); padding: var(--pad-y) var(--pad-x);',
    '  color: var(--text); border-radius: var(--radius);',
    '  font-family: var(--font); font-size: var(--font-size); letter-spacing: var(--letter-spacing);',
    // One shadow behind every line, so text stays readable once it sits on artwork instead of a flat
    // colour. Costs nothing at 0, which is the default.
    textShadowRule(values),
    // Zero-width by default, so the declaration is always present and costs nothing until asked for.
    '  -webkit-text-stroke: var(--text-stroke) var(--text-stroke-color);',
    '  opacity: 0;',
    // The state colour every accent-driven rule reads. The state classes below re-point it, which is
    // how one stylesheet paints a normal, a rare and a completion notification.
    '  --accent: var(--accent-base); --glow-strength: var(--glow);',
    cuts ? '' : backgroundRule(values),
    ...borderRules(values),
    cuts ? '  border-color: transparent;' : '',
    ...layoutRules(values),
    layers && !cuts ? '  overflow: hidden;' : '',
    cuts ? '' : CARD_SHADOW,
    '}',
    ...(cuts ? cardLayerCss(values, layers) : []),
    '.ach.state-rare { --accent: var(--rare-accent); --glow-strength: var(--rare-glow); }',
    '.ach.state-rare.tier-silver { --accent: var(--rare-silver); }',
    '.ach.state-rare.tier-bronze { --accent: var(--rare-bronze); }',
    '.ach.state-platinum { --accent: var(--platinum-accent); --glow-strength: var(--platinum-glow); }',
  ];

  // A rare unlock/completion washes the card in its own colour. Written after the state rules so
  // it reads whichever `--accent` they set, and skipped at zero so older presets are unaffected.
  if (values.stateTint > 0) {
    css.push('.ach.state-rare, .ach.state-platinum { --bg: color-mix(in srgb, var(--accent) calc(var(--state-tint) * 100%), var(--bg-base)); }');
  }

  // A layer rather than a background-image on the card: the picture can be dimmed and blurred
  // without touching the text drawn on top of it. `--artwork` is the game's, set by the engine on
  // every payload; `--bg-image` is the preset's own and is fixed at generation time.
  if (picture) css.push(pictureLayerRule(values, card), ...pictureZoomCss(values, card, entrances));

  if (logo) {
    css.push(logoLayerRule(values, assetUrl, pattern, card));
  } else if (pattern) {
    // Its own layer above the background and any picture, and below the text.
    const size = BG_PATTERN_SIZES[values.bgPattern];
    css.push(
      `${card}::after { content: ''; position: absolute; inset: 0; z-index: 0; border-radius: inherit; pointer-events: none; background-image: ${BG_PATTERNS[values.bgPattern]};` +
        (size && size !== 'auto' ? ` background-size: ${size};` : '') +
        ' }'
    );
  }

  // An absolutely positioned pseudo-element paints above in-flow content, so once the card has a
  // layer, the text needs its own stacking position or the picture/pattern draw over it. A card
  // layer already sits under everything.
  if (layers && !cuts) css.push('.ach > * { position: relative; z-index: 1; }');

  css.push(
    ...iconRules(values),
    '.ach .icon { flex: 0 0 auto; }',
    iconImageRule(values),
    // `overflow: hidden` is what keeps a scrolling line inside the card: a title too long to fit is
    // animated past its own box, and with nothing clipping the column it was drawn over the icon and
    // out through the side of the popup.
    `.ach .text_wrap { display: flex; flex: 1 1 auto; flex-direction: column; align-items: ${flexAlign}; min-width: 0; overflow: hidden; text-align: ${values.align}; }`,
    `.ach .title { max-width: 100%; margin: 0; color: ${TITLE_COLOR[values.titleColorMode]}; font-weight: var(--title-weight); text-transform: var(--title-case); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }`,
    detailRule(values),
    '.ach .title.marquee, .ach .detail.marquee { display: inline-block; white-space: nowrap; overflow: visible; will-change: transform; }',
    // Game name and rarity chip. Hidden by the engine when the payload has nothing for them, and by
    // the stylesheet when the design does not ask for them at all.
    `.ach .meta { display: ${values.showGameName || values.showRarity ? 'flex' : 'none'}; align-items: center; gap: 8px; max-width: 100%; margin-bottom: 2px; font-size: calc(var(--font-size) * 0.66); line-height: 1.2; }`,
    '.ach .meta[hidden] { display: none; }',
    `.ach .game { display: ${values.showGameName ? 'block' : 'none'}; min-width: 0; overflow: hidden; opacity: 0.75; text-transform: uppercase; letter-spacing: 0.06em; white-space: nowrap; text-overflow: ellipsis; }`,
    '.ach .game[hidden] { display: none; }',
    ...textShadowRoomRules(values),
    `.ach .rarity { display: ${values.showRarity ? 'block' : 'none'}; flex: 0 0 auto; padding: 1px 6px; border-radius: 999px; background: color-mix(in srgb, var(--accent) 22%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 55%, transparent); color: var(--accent); font-weight: 700; }`,
    '.ach .rarity[hidden] { display: none; }',
    // The padlock a hidden achievement's title wears, drawn in the title's own colour.
    values.hiddenLock
      ? `.ach.is-hidden .title::before { content: ""; display: inline-block; width: 0.8em; height: 0.8em; margin-right: 0.3em; vertical-align: -0.06em; background: currentColor; mask: url("${HIDDEN_LOCK_MASK}") center / contain no-repeat; }`
      : '',
    '@keyframes aw_in { from { transform: translate(calc(-50% + var(--in-dx)), calc(-50% + var(--in-dy))) scale(calc(var(--scale, 1) * var(--in-scale))); opacity: 0; } to { transform: translate(-50%, -50%) scale(var(--scale, 1)); opacity: var(--opacity); } }',
    '@keyframes aw_hold { from, to { transform: translate(-50%, -50%) scale(var(--scale, 1)); opacity: var(--opacity); } }',
    '@keyframes aw_out { from { transform: translate(-50%, -50%) scale(var(--scale, 1)); opacity: var(--opacity); } to { transform: translate(calc(-50% + var(--out-dx)), calc(-50% + var(--out-dy))) scale(calc(var(--scale, 1) * var(--out-scale))); opacity: 0; } }',
    glowAnimation ? glowAnimation.css : '',
    // The glow animation joins the entry/hold/exit list rather than replacing any of it: it only ever
    // writes --glow-pulse, so the three that drive transform and opacity are untouched.
    '.active { animation: aw_in var(--ach-in) var(--ease) forwards, aw_hold var(--ach-hold) forwards, aw_out var(--ach-out) var(--ease-out) forwards' +
      (glowAnimation ? `, ${glowAnimation.name} ${glowAnimation.duration}ms ease-in-out infinite` : '') +
      '; animation-delay: 0s, var(--ach-in), calc(var(--ach-in) + var(--ach-hold))' +
      (glowAnimation ? ', 0s' : '') +
      '; }',
    `.progress_line { display: ${values.showProgress ? 'flex' : 'none'}; align-items: center; justify-content: ${flexAlign}; gap: 8px; width: 100%; margin-top: 8px; min-width: 0; }`,
    '.progress_line[hidden] { display: none; }',
    '.progress_track { display: block; flex: 1 1 auto; min-width: 70px; height: var(--progress-height); overflow: hidden; border-radius: 999px; background: rgba(0, 0, 0, 0.45); box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08); }',
    '.progress_meter { display: block; width: 0%; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--accent) 0%, color-mix(in srgb, var(--accent) 45%, #ffffff) 100%); box-shadow: 0 0 12px color-mix(in srgb, var(--accent) 55%, transparent); transition: width 0.35s ease; }',
    '.progress_label { flex: 0 0 auto; max-width: 110px; overflow: hidden; color: var(--text); font-size: 12px; font-weight: 700; line-height: 1; text-align: right; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.4); }',
    canvasCss(values.canvas, { assetUrl, editing, entrances, tokenNames }),
    canvasPlacementRules(values, editing),
    ''
  );

  return css.filter((line) => line !== '').join('\n');
}

/*
  Written under <userData>, never under the app folder: packaged, app/presets sits inside
  app.asar, and mkdir below a file fails with ENOTDIR - silently breaking Preview/Save on every
  installed build while dev (a real directory) worked. Exported and tested so this can't drift back.
*/
const GENERATED_PRESETS_SUBPATH = ['presets', 'Users Presets'];

function generatedPresetsDir(userDataPath) {
  if (!userDataPath) throw new Error('generatedPresetsDir: userData path is required');
  return path.join(userDataPath, ...GENERATED_PRESETS_SUBPATH);
}

// The builder's own options, stored next to the generated files, and what makes a preset
// re-openable and deletable from the builder.
const PRESET_OPTIONS_FILE = 'aw-preset.json';

// The installed manifest of an imported preset. Owned here, beside the options file, because both
// name a preset's bookkeeping and presetSound() reads whichever one a preset has - util/presetPackage
// imports it from here rather than spelling it a second time.
const PRESET_PACKAGE_FILE = 'aw-package.json';

/*
  The sound a preset asks for, or '' to mean "use the app's Notifications setting" - so a shared
  package sounds as its author intended, and an unreadable or sound-less preset can never be the
  reason a notification goes silent.
*/
function presetSound(presetDir) {
  if (!presetDir) return '';
  /*
    The designer's own options win whenever present, even an empty sound (an explicit "no opinion"
    vs. never having had the chance to say). Only a preset without them falls back to the manifest.
    Both are re-validated, so a hand-edited file can't smuggle in a path.
  */
  try {
    return normalizeOptions(JSON.parse(fs.readFileSync(path.join(presetDir, PRESET_OPTIONS_FILE), 'utf8'))).sound;
  } catch {}
  try {
    return normalizeOptions({ sound: JSON.parse(fs.readFileSync(path.join(presetDir, PRESET_PACKAGE_FILE), 'utf8')).sound }).sound;
  } catch {}
  return '';
}

// Folder-safe, readable preset name. Returns '' for anything unusable. Shared with the package
// importer so a name that arrives from someone else's machine can never resolve differently.
// The name must be the folder's exactly: the disk changes half an emoji, and Windows drops an end dot.
const PRESET_NAME_LENGTH = 48;
function sanitizePresetName(raw) {
  return String(raw || '')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]|\p{Cs}/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, PRESET_NAME_LENGTH)
    .replace(/\p{Cs}$/u, '')
    .replace(/[. ]+$/, '');
}

// "Name (2)" and up: a long name gives up its end, or the number would be cut and name the original.
function numberedPresetName(name, number) {
  const suffix = ` (${number})`;
  return sanitizePresetName(sanitizePresetName(name).slice(0, PRESET_NAME_LENGTH - suffix.length)) + suffix;
}

module.exports = {
  presetEdge,
  GENERATED_PRESETS_SUBPATH,
  PRESET_OPTIONS_FILE,
  PRESET_PACKAGE_FILE,
  PRESET_ENGINE,
  engineHash,
  upgradeEngineHtml,
  upgradeStateCss,
  CUSTOM_FONT_FAMILY,
  PRESET_MARKUP,
  PREVIEW_SCRIPT_HASHES,
  CANVAS_CLASS,
  CANVAS_EDIT_ROOM,
  CANVAS_MAX_ROOM,
  CANVAS_DECOR_SELECTORS,
  CANVAS_PART_SELECTORS,
  CANVAS_STYLE_SELECTORS,
  canvasIconMask,
  canvasCss,
  canvasOverhang,
  canvasMarkup,
  canvasScript,
  markupWithCanvas,
  // Kept under its original name: init.js and the package format both clamp through it, and an
  // .awpreset written by any build has always been re-validated by whatever this returns.
  customPresetNumbers: normalizeOptions,
  presetBoxSize,
  buildCustomPresetHtml,
  buildCustomPresetCss,
  buildPresetPreviewHtml,
  generatedPresetsDir,
  presetSound,
  sanitizePresetName,
  numberedPresetName,
};
