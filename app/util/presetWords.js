/*
  What a popup writes into the texts and the game pictures added to a preset, and what leaves with
  the words it lacks. The profile level, its rank, an unlock's points, the game's count and the DLC
  are not known for every popup: a design drawn around them ("⚡ {xp} XP" on a pill) then loses the
  symbol, the pill and the words beside them too. UMD: inlined in every preset page as well as run
  under node:test.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
    module.exports.source = `(${String(factory).replace(/\r\n/g, '\n')})()`;
  } else root.AWPresetWords = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TOKENS = /\{(game|title|detail|rarity|tier|unlocked|total|dlc|level|rank|xp)\}/;
  // The words whose whole phrase leaves with them.
  var LEVEL_WORD = /^(unlocked|total|dlc|level|rank|xp)$/;
  // What sets two phrases of a text apart; "!" and "?" stay with the phrase they end.
  var PHRASE_END = /(\s*[\n·•|]\s*|\s+[-–—]\s+|[,;]\s+|(?<=[!?])\s+)/;
  // An opening bracket or a plus belongs to the number after it: "{title} (+{xp} XP)".
  var NUMBER_START = /^([\s\S]*?)\s*(?:[([]\s*\+?|\+)[^([+]*$/;

  // A text as its phrases ([{ word } or { text }]) and what stands between them.
  function phrasesOf(text) {
    var phrases = [[]];
    var between = [];
    text.split(TOKENS).forEach(function (piece, index) {
      if (index % 2) return void phrases[phrases.length - 1].push({ word: piece });
      piece.split(PHRASE_END).forEach(function (part, at) {
        if (at % 2) {
          between.push(part);
          phrases.push([]);
        } else if (part) phrases[phrases.length - 1].push({ text: part });
      });
    });
    return { phrases: phrases, between: between };
  }

  // Where the brackets of a text with no partner stand.
  function loneBrackets(text) {
    var open = [];
    var lone = [];
    Array.prototype.forEach.call(text, function (letter, at) {
      if (letter === '(' || letter === '[') open.push(at);
      else if ((letter === ')' || letter === ']') && open.pop() === undefined) lone.push(at);
    });
    return lone.concat(open);
  }

  // `text` without the phrases built on such a word this popup lacks; '' when nothing else is said.
  function withoutLevelWords(text, words) {
    var lacks = function (part) {
      return Boolean(part && part.word && LEVEL_WORD.test(part.word) && !words[part.word]);
    };
    var says = function (part) {
      return part.word ? part.word === 'tier' || Boolean(words[part.word]) : Boolean(part.text.trim());
    };
    text = String(text);
    var cut = phrasesOf(text);
    if (!cut.phrases.some(function (phrase) { return phrase.some(lacks); })) return text;
    var kept = [];
    cut.phrases.forEach(function (phrase, at) {
      if (!phrase.some(lacks)) return void kept.push({ at: at, parts: phrase });
      var opened = false;
      var parts = [];
      var gap = false;
      phrase.forEach(function (part, i) {
        var left = part.text || '';
        if (lacks(part)) {
          gap = true;
          return;
        }
        if (left && lacks(phrase[i - 1])) {
          var close = opened ? /^[^)\]]*[)\]]/.exec(left) : null;
          left = close ? left.slice(close[0].length) : '';
        }
        if (left && lacks(phrase[i + 1])) {
          var start = NUMBER_START.exec(left);
          opened = Boolean(start) && /[([]/.test(left.slice(start[1].length));
          // A bracket that closes what stays is kept: "({game}) {xp} XP".
          left = start ? start[1] : /^(?:\s*[)\]])*/.exec(left)[0];
        }
        if (!part.word && !left) return;
        if (gap && parts.length && !/^\s/.test(left)) parts.push({ text: ' ' });
        gap = false;
        parts.push(part.word ? part : { text: left });
      });
      if (parts.some(says)) kept.push({ at: at, parts: parts });
    });
    if (!kept.some(function (phrase) { return phrase.parts.some(says); })) return '';
    var said = kept
      .map(function (phrase, i) {
        var joint = '';
        if (i) {
          var joints = cut.between.slice(kept[i - 1].at, phrase.at);
          joint = joints.find(function (one) { return one.indexOf('\n') > -1; }) || joints[joints.length - 1];
        }
        return joint + phrase.parts.map(function (part) { return part.word ? '{' + part.word + '}' : part.text; }).join('');
      })
      .join('');
    var lone = loneBrackets(text).length ? [] : loneBrackets(said);
    return Array.prototype.filter.call(said, function (letter, at) { return lone.indexOf(at) < 0; }).join('');
  }

  var BADGE_SHARE = 0.25;
  var BESIDE_LINES = { w: 4, h: 3 };
  var MIN_REACH = 12;

  function apart(a, b) {
    return Math.hypot(Math.max(0, a.x - b.x - b.w, b.x - a.x - a.w), Math.max(0, a.y - b.y - b.h, b.y - a.y - a.h));
  }
  function share(a, b, at, size) {
    return (Math.min(a[at] + a[size], b[at] + b[size]) - Math.max(a[at], b[at])) / Math.min(a[size], b[size]);
  }
  function holds(box, other) {
    var x = other.x + other.w / 2;
    var y = other.y + other.h / 2;
    return x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h;
  }

  /*
    Which of `marks` (symbols, pictures, shapes, short labels) were drawn for one of `gone`, the
    texts that said only such a word: a pill around it, or a mark beside it that no other added text
    is as close to. `texts` are what the card still says; `own` ones are its title, icon and so on.
  */
  function marksOf(gone, marks, texts, card) {
    var others = texts.filter(function (text) { return !text.own; });
    var badges = marks.filter(function (mark) {
      return mark.w * mark.h <= card.w * card.h * BADGE_SHARE && gone.some(function (text) { return holds(mark, text); }) && !texts.some(function (text) { return holds(mark, text); });
    });
    return marks.filter(function (mark) {
      if (badges.indexOf(mark) > -1 || badges.some(function (badge) { return holds(badge, mark); })) return true;
      return gone.some(function (text) {
        if (mark.w > text.line * BESIDE_LINES.w || mark.h > text.line * BESIDE_LINES.h) return false;
        var far = apart(mark, text);
        var reach = Math.max(MIN_REACH, text.size);
        var inLine = share(mark, text, 'y', 'h') >= 0.5 && far <= reach;
        var stacked = share(mark, text, 'x', 'w') >= 0.5 && far <= reach / 2;
        return (inLine || stacked) && !others.some(function (other) { return apart(mark, other) <= far; });
      });
    });
  }

  var LETTER_WIDTH = 0.6;
  var LINE_HEIGHT = 1.25;
  var LABEL_LETTERS = 12;
  var WORD_LETTERS = { unlocked: 2, total: 2, dlc: 14, level: 3, rank: 8, xp: 3 };
  var CARD_TEXTS = '.icon, .title, .detail, .game, .rarity, .progress_label';

  function styleOf(node) {
    return node.ownerDocument.defaultView.getComputedStyle(node);
  }

  // Where the letters of a text stand in its box, which is often drawn much wider than they are; one
  // with no words left has no height of its own.
  function lettersBox(box, style, letters) {
    var size = parseFloat(style.fontSize) || 16;
    var w = Math.min(box.w, Math.max(1, letters) * size * LETTER_WIDTH);
    var align = style.textAlign;
    var x = align === 'center' ? box.x + (box.w - w) / 2 : align === 'right' || align === 'end' ? box.x + box.w - w : box.x;
    var line = size * LINE_HEIGHT;
    return { x: x, y: box.y, w: w, h: Math.max(box.h, line), size: size, line: line };
  }

  function itemBox(node, style) {
    return { x: parseFloat(style.left) || 0, y: parseFloat(style.top) || 0, w: node.offsetWidth, h: node.offsetHeight };
  }

  // A part of the card in the same pixels as the items: its offsets, and the moves of the free layout.
  function cardBox(node, card) {
    var box = { x: 0, y: 0, w: node.offsetWidth, h: node.offsetHeight, own: true };
    for (var at = node; at && at !== card; at = at.offsetParent) {
      box.x += at.offsetLeft;
      box.y += at.offsetTop;
    }
    for (var up = node; up && up !== card; up = up.parentElement) {
      var move = String(styleOf(up).translate || '').split(' ');
      box.x += parseFloat(move[0]) || 0;
      box.y += parseFloat(move[1]) || 0;
    }
    return box;
  }

  function templateOf(node) {
    return Array.prototype.map
      .call(node.childNodes, function (child) {
        var word = child.getAttribute && child.getAttribute('data-tok');
        return word ? '{' + word + '}' : child.textContent;
      })
      .join('');
  }

  // The text of a template in `node`; {tier} is an empty span the stylesheet fills.
  function write(node, template, words) {
    var doc = node.ownerDocument;
    node.textContent = '';
    template.split(TOKENS).forEach(function (piece, index) {
      if (!(index % 2)) return void (piece && node.appendChild(doc.createTextNode(piece)));
      var span = doc.createElement('span');
      span.setAttribute('data-tok', piece);
      if (piece !== 'tier') span.textContent = words[piece] || '';
      node.appendChild(span);
    });
  }

  // A text made only of words this popup lacks, such as the rarity of an unlock with no known rate.
  function saysNothing(node) {
    if (node.textContent.trim() || !node.querySelector('[data-tok]')) return false;
    return !Array.prototype.some.call(node.querySelectorAll('[data-tok="tier"]'), function (span) {
      return /^".+"$/.test(node.ownerDocument.defaultView.getComputedStyle(span, '::after').content);
    });
  }

  /*
    Writes the popup's words into the added texts (`layer`, the .aw-canvas of `card`) and marks with
    data-empty the ones left with nothing to say, and what was drawn for a word it lacks. The
    stylesheet hides those, or draws them faint while the preset is being edited. `pictures` are the
    game's own, as URLs by name.
  */
  function fill(layer, card, words, pictures) {
    if (!layer) return;
    var items = Array.prototype.filter.call(layer.children, function (node) { return node.hasAttribute('data-kind'); });
    var emptied = items.filter(function (node) {
      node.removeAttribute('data-empty');
      if (node.getAttribute('data-kind') !== 'text') return false;
      if (node.awTemplate == null) node.awTemplate = templateOf(node);
      if (!TOKENS.test(node.awTemplate)) return false;
      var left = withoutLevelWords(node.awTemplate, words);
      // Emptied, it keeps its words: the designer shows them, faint.
      write(node, left || node.awTemplate, words);
      node.toggleAttribute('data-empty', !left || saysNothing(node));
      return !left;
    });
    if (emptied.length) hideMarks(layer, card, items, emptied);
    showPictures(layer, card, pictures || {});
  }

  // A picture the game has none of leaves its place empty. The URL goes on the card, which the
  // stylesheet reads it from, so an item drawn again keeps it.
  function showPictures(layer, card, pictures) {
    Array.prototype.forEach.call(layer.querySelectorAll('[data-pic]'), function (node) {
      var name = node.getAttribute('data-pic');
      card.style.setProperty('--pic-' + name, pictures[name] ? 'url("' + pictures[name] + '")' : 'none');
      if (!pictures[name]) node.setAttribute('data-empty', '');
    });
  }

  // Marks with data-empty what was drawn for the `emptied` texts alone.
  function hideMarks(layer, card, items, emptied) {
    var gone = [];
    var marks = [];
    var texts = [];
    items.forEach(function (node) {
      var style = styleOf(node);
      if (style.display === 'none') return;
      var box = itemBox(node, style);
      if (node.getAttribute('data-kind') !== 'text') return void marks.push(Object.assign(box, { node: node }));
      var words = node.awTemplate.split(TOKENS);
      if (emptied.indexOf(node) > -1) {
        var letters = words.reduce(function (sum, piece, index) { return sum + (index % 2 ? WORD_LETTERS[piece] || 0 : piece.length); }, 0);
        return void gone.push(lettersBox(box, style, letters));
      }
      if (node.hasAttribute('data-empty')) return;
      var said = lettersBox(box, style, node.textContent.length);
      if (words.length === 1 && words[0].trim().length <= LABEL_LETTERS) marks.push(Object.assign(said, { node: node }));
      else texts.push(said);
    });
    Array.prototype.forEach.call(card.querySelectorAll(CARD_TEXTS), function (node) {
      if (!node.offsetWidth || layer.contains(node)) return;
      var box = cardBox(node, card);
      if (node.classList.contains('icon')) texts.push(box);
      else if (node.textContent.trim()) texts.push(Object.assign(lettersBox(box, styleOf(node), node.textContent.length), { own: true }));
    });
    marksOf(gone, marks, texts, { w: card.offsetWidth, h: card.offsetHeight }).forEach(function (mark) { mark.node.setAttribute('data-empty', ''); });
  }

  // The layer's markup as generated, before any word was written in it or cut from it.
  function markupOf(layer) {
    var bare = layer.cloneNode(true);
    Array.prototype.forEach.call(layer.children, function (node, at) {
      bare.children[at].removeAttribute('data-empty');
      if (node.awTemplate != null) write(bare.children[at], node.awTemplate, {});
    });
    Array.prototype.forEach.call(bare.querySelectorAll('[data-tok]'), function (span) { span.textContent = ''; });
    return bare.outerHTML;
  }

  return { markupOf: markupOf, withoutLevelWords: withoutLevelWords, marksOf: marksOf, write: write, fill: fill };
});
