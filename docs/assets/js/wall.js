/*
  The wall of icons at the top of the home page. Each icon is the achievement of a game that does not
  exist: it lights up when it is unlocked, by the page or by the visitor, and the app's real popup
  drops with it. Without script the wall is simply in colour.
*/
(function () {
  'use strict';

  var hero = document.querySelector('[data-wall]');
  var frame = hero && hero.querySelector('[data-wall-frame]');
  if (!hero || !frame) return;

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var IMAGES = 'assets/img/';
  var FALLBACK_SHEET = 'icons.webp';
  var SHEET_COLUMNS = 8;
  var PRESETS = [
    ['aw-next', 'AW Next'],
    ['steam-modern', 'Steam Modern'],
    ['xbox', 'Xbox'],
    ['epic-games', 'Epic Games'],
    ['glass', 'Glass'],
    ['arcade', 'Arcade'],
    ['cover', 'Cover'],
    ['steam-original', 'Steam Original'],
    ['playstation', 'PlayStation'],
    ['slim', 'Slim'],
  ];
  var FIRST_TURN_MS = 1500;
  var TURN_MS = 6000;
  // The wall plays a few turns by itself, then rests on Glass, which is still once shown: nothing
  // moves forever beside the text.
  var AUTO_TURNS = 4;
  var FADE_MS = 200;
  var WAVE_MS = 45;
  var LIT_EVERY = 7;

  /*
    In the order of the sheet: title, goal, game, then the share of players when it is rare. The last
    two have no icon of their own. assets/i18n/wall/<code>.json holds the titles and goals, in this order.
  */
  var CARDS = [
    ['First Light', 'Reach the summit before dawn.', 'Northbound'],
    ['Silverware', 'Win a tournament without losing a round.', 'Crown League'],
    ['Last Orders', 'Ring the bell before the kitchen closes.', 'Rush Hour Bistro'],
    ['Fine Print', 'Read every clause of the contract.', 'The Notary', 3.1],
    ['Full House', 'Carry a complete deck home.', 'Pocket Dealer'],
    ['Shard Collector', 'Recover the last crystal.', 'Prism Deep'],
    ['Old Hands', 'Finish the game with the brass controller.', 'Clockwork Arcade'],
    ['Page Turner', 'Walk into the book.', 'Inkland'],
    ['Overload', 'Power the whole district at once.', 'Grid Down'],
    ['One Take', 'Shoot a scene without a cut.', 'Backlot'],
    ['No Witnesses', 'Finish the heist without an alarm.', 'Quiet Money', 1.4],
    ['The Third Mask', 'Find what the temple was hiding.', 'Relics of Tehual'],
    ['Off the Walls', 'Paint every wall in town.', 'Splash District'],
    ['Lamplighter', 'Light every street before midnight.', 'Gaslight Row'],
    ['Wish You Were Here', 'Send a postcard from every continent.', 'Mail Around the World'],
    ['Best in Show', 'Take a blue ribbon home.', 'Pet Parade'],
    ['Eye to Eye', 'Look at the dragon without blinking.', 'Emberfall', 2.6],
    ['Worthy', 'Pull the sword on the first try.', 'Stonebound'],
    ['Burnout', 'Finish a race on fire.', 'Redline Riot'],
    ['Small Step', 'Leave the station for the first time.', 'Orbital Shift'],
    ['Do Not Lick', 'Name every mushroom in the forest.', 'Mycelia'],
    ['Long Live the King', 'Take back the crown.', 'Bone Dynasty'],
    ['Into the Storm', 'Cross the strait at full sail.', 'Saltwind'],
    ['Golden Hen', 'Raise a perfect flock.', 'Low Poly Farm'],
    ['Unmasked', 'Defeat the general in a duel.', 'Ronin Road', 4.2],
    ['It Followed Me Home', 'Befriend a slime.', 'Dungeon Daycare'],
    ['Twenty Fathoms', 'Walk the ocean floor.', 'Brass and Brine'],
    ['Lightning Fist', 'Win a fight in a single blow.', 'Knockout Alley'],
    ['Keeper', 'Keep the light on all winter.', 'The Far Rock'],
    ['Queen Takes All', 'Win with only the queen left.', 'Scorched Chess', 0.9],
    ['High Noon', 'Outdraw a cactus.', 'Dry Gulch'],
    ['Still Beating', 'Survive the operation.', 'Neon Clinic'],
    ['Autumn Run', 'Cross the forest before the first snow.', 'Vixen'],
    ['Smells Fine', 'Drink something you should not have.', 'Alchemist in Training'],
    ['Night Watch', 'Stay awake until sunrise.', 'Owlstone'],
    ['Liftoff', 'Build a rocket that comes back.', 'Garage to Orbit'],
    ['Mine Now', 'Open the chest at the bottom.', 'Deepdelve'],
    ['Ninetieth Minute', 'Score with the last kick.', 'Sunday League'],
    ['Good Neighbour', 'Spend a night in the house on the hill.', 'Gravemoor'],
    ['Shield Wall', 'Hold the line for ten waves.', 'Iron Fjord'],
    ['Patience', 'Grow a tree for a hundred days.', 'Quiet Garden'],
    ['One Bite', 'Take the apple.', 'Orchard of Knots'],
    ['On Schedule', 'Bring every train in on time.', 'Viaduct', 3.8],
    ['Short Fuse', 'Clear a room with one bomb.', 'Blast Cellar'],
    ['Skywhale', 'See the whale fly.', 'Above the Tide'],
    ['Oathsworn', 'Never break a promise.', 'The Blue Plume'],
    ['Boo', 'Make a friend after dark.', 'Lantern Lane'],
    ['Ace High', 'Win with the ace of spades.', 'Ember Casino'],
    ['Familiar', 'Teach the cat a spell.', 'Hexpaw'],
    ['Too Close', 'Take a picture of the crater.', 'Hotspot'],
    ['Wind It Up', 'Make the dragonfly fly again.', 'Gearwing'],
    ['Extra Noodles', 'Finish a bowl without speaking.', 'Ramen Shift'],
    ['Skeleton Key', 'Open the door nobody should.', 'Ossuary', 2.2],
    ['Under the Ice', 'Reach the pole from below.', 'Yellow Hull'],
    ['Howl', 'Survive the red moon.', 'Pack Leader'],
    ['Sweet Deal', 'Take the honey without a sting.', 'Hive Mind'],
    ['Night Bloom', 'Find the flower that opens once a year.', 'Glowroot', 1.8],
    ['Out of Time', 'Finish with one second left.', 'Hourglass'],
    ['Castle in the Air', 'Build where nobody can walk.', 'Skyhold'],
    ['Patched Up', 'Finish a level on your last heart.', 'Retry'],
    ['True North', 'Finish the map without a hint.', 'Blank Map'],
    ['Last Dance', 'Keep the floor full until closing.', 'Disco Shift'],
    ['Rise Again', 'Come back from the ashes.', 'Phoenix Protocol'],
    ['Completionist', 'Every achievement unlocked.', 'Northbound'],
    ['Collector', 'Recover the scattered relics.', 'Relics of Tehual'],
  ];
  var STATE_CARDS = { normal: 0, rare: 10, platinum: 63, progress: 64 };
  var STATE_ICONS = { normal: { x: 0, y: 0 }, rare: { x: 2, y: 1 }, platinum: { x: 1, y: 0 }, progress: { x: 3, y: 1 } };

  var tiles = Array.prototype.slice.call(hero.querySelectorAll('.wall > i'));
  var popup = hero.querySelector('.wall-popup');
  var presetName = hero.querySelector('[data-hero-preset]');
  var ring = document.createElement('b');
  var sheet = new Image();
  // The sheet site.css shows on this screen; a browser that cannot read it takes the one it falls back to.
  var sheetReady = new Promise(function (resolve) {
    sheet.onload = resolve;
    sheet.onerror = function () {
      if (sheet.src.endsWith(FALLBACK_SHEET)) resolve();
      else sheet.src = IMAGES + FALLBACK_SHEET;
    };
  });
  sheet.src = IMAGES + (getComputedStyle(document.documentElement).getPropertyValue('--sheet').replace(/[\s'"]/g, '') || FALLBACK_SHEET);

  // A place on the sheet: an icon of the page, or the column and row themselves.
  function cellOf(node) {
    if (!node.style) return node;
    return { x: Number(node.style.getPropertyValue('--x')), y: Number(node.style.getPropertyValue('--y')) };
  }

  // The icon as an address the sandboxed popup can show: it cannot reach the page's own files.
  function iconFrom(node) {
    var cell = cellOf(node);
    var canvas = document.createElement('canvas');
    var side = canvas.width = canvas.height = sheet.naturalWidth / SHEET_COLUMNS;
    canvas.getContext('2d').drawImage(sheet, cell.x * side, cell.y * side, side, side, 0, 0, side, side);
    return canvas.toDataURL('image/png');
  }

  function cardOf(node) {
    var cell = cellOf(node);
    return cardAt(cell.y * SHEET_COLUMNS + cell.x);
  }

  // --- in the visitor's language ----------------------------------------------------------------

  var words = [];

  function cardAt(index) {
    var card = CARDS[index] || CARDS[0];
    var said = words[index] || card;
    return { displayName: said[0], description: said[1], gameName: card[2], rarityPercent: card[3] || null };
  }

  window.awCard = cardAt;

  // Plays a preset in one of its states, for the frames further down the page.
  window.awPlayState = function (target, state) {
    drop(target, STATE_ICONS[state] || STATE_ICONS.normal, cardAt(STATE_CARDS[state] || 0), state);
  };

  function say(list) {
    words = list;
    document.dispatchEvent(new CustomEvent('aw-cards-said'));
  }

  document.addEventListener('aw-i18n-applied', function (event) {
    var lang = event.detail.lang;
    if (lang === 'en') return say([]);
    fetch('assets/i18n/wall/' + lang + '.json')
      .then(function (response) {
        return response.ok ? response.json() : [];
      })
      .then(function (list) {
        if (document.documentElement.lang === lang) say(list);
      })
      .catch(function () {
        /* the popups stay in English */
      });
  });

  // Plays a card in a popup frame, with the icon of the given tile. Shared with the page's toasts.
  function drop(target, node, card, state) {
    sheetReady.then(function () {
      var payload = Object.assign({}, card, { iconPath: iconFrom(node) });
      if (target.contentWindow) target.contentWindow.postMessage({ type: 'aw-preset-play', state: state || 'normal', card: payload }, '*');
    });
  }
  window.awDrop = drop;

  var preset = 0;
  var turns = 0;
  var lit = 0;
  var timer = 0;
  var onScreen = true;
  var ready = false;

  window.addEventListener('message', function (event) {
    if (event.source === frame.contentWindow && event.data && event.data.type === 'aw-preset-size') ready = true;
  });
  // The frame may have spoken before this script ran; the page's load event comes after both.
  window.addEventListener('load', function () {
    ready = true;
  });

  document.addEventListener('aw-play-reset', function () {
    lit = 0;
  });

  function light(tile, byVisitor) {
    if (tile.classList.contains('is-lit')) return;
    tile.classList.add('is-lit');
    if (!byVisitor) return;
    lit += 1;
    document.dispatchEvent(new CustomEvent('aw-wall-lit', { detail: { count: lit } }));
  }

  function unlock(tile, byVisitor) {
    light(tile, byVisitor);
    tiles.forEach(function (other) {
      other.classList.toggle('is-unlocking', false);
    });
    void tile.offsetWidth;
    tile.appendChild(ring);
    tile.classList.add('is-unlocking');
    drop(frame, tile, cardOf(tile));
  }

  // A grey icon that can be seen whole: on screen, and not under the popup.
  function pick() {
    var over = popup.getBoundingClientRect();
    var free = tiles.filter(function (tile) {
      if (!tile.offsetWidth || tile.classList.contains('is-lit')) return false;
      var box = tile.getBoundingClientRect();
      if (box.top < 0 || box.bottom > window.innerHeight) return false;
      return box.right < over.left || box.left > over.right || box.bottom < over.top || box.top > over.bottom;
    });
    var pool = free.length ? free : tiles.filter(function (tile) { return tile.offsetWidth; });
    return pool[Math.floor(Math.random() * pool.length)];
  }

  var wears = 0;
  function wear(index, then) {
    var mine = (wears += 1);
    preset = index % PRESETS.length;
    var slug = PRESETS[preset][0];
    frame.classList.add('is-switching');
    window.setTimeout(function () {
      frame.addEventListener(
        'load',
        function () {
          // Pressed again before it arrived: the later press plays.
          if (mine !== wears) return;
          frame.classList.remove('is-switching');
          if (presetName) presetName.textContent = PRESETS[preset][1];
          then();
        },
        { once: true }
      );
      frame.src = 'assets/preset/' + slug + '/index.html?hold';
    }, FADE_MS);
  }

  function schedule(ms) {
    window.clearTimeout(timer);
    if (reduced || turns >= AUTO_TURNS) return;
    timer = window.setTimeout(function () {
      if (!onScreen || document.hidden) return schedule(TURN_MS);
      turns += 1;
      wear(preset + 1, function () {
        unlock(pick(), false);
      });
      schedule(TURN_MS);
    }, ms);
  }

  function start() {
    if (!ready) {
      window.setTimeout(start, 200);
      return;
    }
    unlock(pick(), false);
    schedule(TURN_MS);
  }

  tiles.forEach(function (tile, index) {
    if (index % LIT_EVERY === 3) tile.classList.add('is-lit');
  });
  if (!reduced) {
    // One pass of colour across the wall as it opens, corner to corner.
    var width = tiles[0].offsetWidth || 1;
    tiles.forEach(function (tile) {
      if (!tile.offsetWidth) return;
      var step = Math.round((tile.offsetLeft + tile.offsetTop) / width);
      tile.style.setProperty('--wave', step * WAVE_MS + 'ms');
      tile.classList.add('is-swept');
    });
    window.setTimeout(function () {
      tiles.forEach(function (tile) {
        tile.classList.remove('is-swept');
      });
    }, 2400);
  }
  window.setTimeout(start, reduced ? 0 : FIRST_TURN_MS);

  hero.addEventListener('pointerover', function (event) {
    if (event.pointerType === 'mouse' && event.target.matches('.wall > i')) light(event.target, true);
  });
  hero.addEventListener('click', function (event) {
    var tile = event.target.closest('.wall > i');
    if (!tile) return;
    unlock(tile, true);
    schedule(TURN_MS);
  });

  var next = hero.querySelector('[data-wall-next]');
  if (next) {
    next.addEventListener('click', function () {
      turns = AUTO_TURNS;
      window.clearTimeout(timer);
      wear(preset + 1, function () {
        unlock(pick(), true);
        document.dispatchEvent(new CustomEvent('aw-preset-tried', { detail: { slug: PRESETS[preset][0] } }));
      });
    });
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      onScreen = entries[entries.length - 1].isIntersecting;
    }).observe(hero);
  }
})();
