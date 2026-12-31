/*
  The steps gallery: the games players shared steps for, and one game's achievements with every
  author's version. Two views of one page, picked by ?game=<id>.

  Two places the data can come from, in the same shapes (tools/gallery/steps-games.js):

    <data-gallery-api>/api/steps/games[/<id>]   the gallery service, which also takes submissions
    gallery/steps/index.json, games/<id>.json   committed beside the page by tools/gallery/build-steps.js

  A set is a stranger's words, so everything in it reaches the page through textContent, and a
  picture address is an image source only once it passes the same host check as the app's reader.
  steps-upload.js draws the sending dialog with the helpers this file shares on window.awSteps.
*/
(function () {
  'use strict';

  var root = document.querySelector('[data-steps-gallery]');
  if (!root) return;

  var api = (root.getAttribute('data-gallery-api') || '').replace(/\/$/, '');
  var gridView = root.querySelector('[data-view="grid"]');
  var gameView = root.querySelector('[data-view="game"]');
  var $ = function (selector, scope) {
    return (scope || root).querySelector(selector);
  };

  var EXTENSION = '.steps.json';
  var SLUG_RE = /^[a-z0-9][a-z0-9-]{0,46}[a-z0-9]$/;
  var APPID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,79}$/;
  var APP_SCHEME = 'achievement-watcher://';
  var RARE_BELOW = 10;
  // The same list as IMAGE_HOSTS in app/util/stepsPackage.js (test/site/stepsGallery.test.js checks).
  var IMAGE_HOSTS = [
    'cdn.cloudflare.steamstatic.com',
    'shared.cloudflare.steamstatic.com',
    'cdn.akamai.steamstatic.com',
    'shared.akamai.steamstatic.com',
    'cdn.fastly.steamstatic.com',
    'shared.fastly.steamstatic.com',
    'store.akamai.steamstatic.com',
    'steamcdn-a.akamaihd.net',
    'media.steampowered.com',
    'images.gog-statics.com',
    'images.gog.com',
    'store-content.ak.epicgames.com',
    'cdn1.epicgames.com',
    'cdn2.steamgriddb.com',
    'media.retroachievements.org',
  ];

  var ICON = {
    plus: 'M11 5a1 1 0 1 1 2 0v6h6a1 1 0 1 1 0 2h-6v6a1 1 0 1 1-2 0v-6H5a1 1 0 1 1 0-2h6V5Z',
    chev: 'M5.3 8.3a1 1 0 0 1 1.4 0L12 13.6l5.3-5.3a1 1 0 1 1 1.4 1.4l-6 6a1 1 0 0 1-1.4 0l-6-6a1 1 0 0 1 0-1.4Z',
    list: 'M4 5h2v2H4V5Zm4 0h12v2H8V5ZM4 11h2v2H4v-2Zm4 0h12v2H8v-2Zm-4 6h2v2H4v-2Zm4 0h12v2H8v-2Z',
    down: 'M12 3a1 1 0 0 1 1 1v9.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-5 5a1 1 0 0 1-1.4 0l-5-5a1 1 0 1 1 1.4-1.4l3.3 3.3V4a1 1 0 0 1 1-1ZM5 19h14a1 1 0 1 1 0 2H5a1 1 0 1 1 0-2Z',
    app: 'M14 3h6a1 1 0 0 1 1 1v6a1 1 0 1 1-2 0V6.4l-7.3 7.3a1 1 0 0 1-1.4-1.4L17.6 5H14a1 1 0 1 1 0-2ZM5 6h5a1 1 0 1 1 0 2H6v10h10v-4a1 1 0 1 1 2 0v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1Z',
    ok: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm4.3 6.3L10.5 14l-2.8-2.7-1.4 1.4 4.2 4.2 7.2-7.2-1.4-1.4Z',
    warn: 'M12 2 1 21h22L12 2Zm0 6a1 1 0 0 1 1 1v5a1 1 0 1 1-2 0V9a1 1 0 0 1 1-1Zm0 8.5a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4Z',
  };

  // What the page knows: where it reads from, the games, and the game on screen.
  var state = { online: false, games: null, totals: null, detail: null, loading: false, failed: '' };
  var view = { filter: 'steps', sort: 'downloads', open: {}, version: {} };

  // --- helpers, shared with steps-upload.js ------------------------------------------------------

  function t(key, fallback) {
    return window.awI18n ? window.awI18n.t(key, fallback) : fallback;
  }

  function lang() {
    return document.documentElement.lang || 'en';
  }

  function element(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function icon(name, className) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    if (className) svg.setAttribute('class', className);
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', ICON[name]);
    svg.appendChild(path);
    return svg;
  }

  function number(value) {
    try {
      return new Intl.NumberFormat(lang()).format(Number(value) || 0);
    } catch (err) {
      return String(Number(value) || 0);
    }
  }

  function percent(value) {
    try {
      return new Intl.NumberFormat(lang(), { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value / 100);
    } catch (err) {
      return value.toFixed(1) + '%';
    }
  }

  function formatDate(value) {
    if (!value) return '';
    try {
      return new Intl.DateTimeFormat(lang(), { dateStyle: 'medium' }).format(new Date(value));
    } catch (err) {
      return String(value);
    }
  }

  // The plural a language uses for n: the 'one' text for one, the other for the rest. A language with
  // a form for a few (2 to 4 in Russian and Polish) writes both in the second text, few|many.
  function plural(n, one, other) {
    var form = 'other';
    try {
      form = new Intl.PluralRules(lang()).select(Number(n) || 0);
    } catch (err) {
      form = Number(n) === 1 ? 'one' : 'other';
    }
    var forms = other.split('|');
    return form === 'one' ? one : form === 'few' ? forms[0] : forms[forms.length - 1];
  }

  // A template with {names}: the values become bold text nodes, never markup.
  function fill(template, values, bold) {
    var fragment = document.createDocumentFragment();
    String(template)
      .split(/(\{[a-z]+\})/)
      .forEach(function (part) {
        var key = /^\{([a-z]+)\}$/.exec(part);
        if (key && Object.prototype.hasOwnProperty.call(values, key[1])) {
          fragment.appendChild(bold === false ? document.createTextNode(String(values[key[1]])) : element('b', null, String(values[key[1]])));
        } else if (part) {
          fragment.appendChild(document.createTextNode(part));
        }
      });
    return fragment;
  }

  function text(template, values) {
    return String(template).replace(/\{([a-z]+)\}/g, function (match, key) {
      return Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match;
    });
  }

  // An https address on a known image host, or ''.
  function imageUrl(value) {
    if (typeof value !== 'string' || !value || value.length > 400) return '';
    var url;
    try {
      url = new URL(value);
    } catch (err) {
      return '';
    }
    if (url.protocol !== 'https:' || url.username || url.password || url.port || IMAGE_HOSTS.indexOf(url.hostname) < 0) return '';
    url.hash = '';
    return url.href;
  }

  function picture(url, className, alt) {
    var safe = imageUrl(url);
    if (!safe) return null;
    var img = element('img', className);
    img.src = safe;
    img.alt = alt || '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.referrerPolicy = 'no-referrer';
    return img;
  }

  // Steam keeps each portrait at twice the size beside it. Phones do without, for its weight.
  var STEAM_PORTRAIT_RE = /\/library_600x900\.jpg(?=$|\?)/;
  var roomy = window.matchMedia('(min-width: 761px)');

  // A cover, or the game's name on a plain card when its file brought none (a version 1 file) or
  // its address does not answer.
  function coverArt(game, className, eager) {
    var art = element('span', 'cover-art' + (className ? ' ' + className : ''));
    function blank() {
      art.classList.add('cover-blank');
      art.textContent = '';
      art.appendChild(element('span', null, game.name));
    }
    var img = picture(game.cover, null, '');
    if (img) {
      img.width = 600;
      img.height = 900;
      if (eager) img.loading = 'eager';
      if (roomy.matches && STEAM_PORTRAIT_RE.test(img.src)) img.srcset = img.src + ' 1x, ' + img.src.replace(STEAM_PORTRAIT_RE, '/library_600x900_2x.jpg') + ' 2x';
      img.addEventListener('error', function () {
        if (!img.srcset) return blank();
        // No larger one for this game: the address the file gave.
        img.removeAttribute('srcset');
      });
      art.appendChild(img);
    } else blank();
    return art;
  }

  function gameKey(name) {
    return String(name || '')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, '');
  }

  // A service that takes the connection and never answers would leave the placeholders up for good.
  var LISTING_TIMEOUT_MS = 15000;
  function listingLimit() {
    return window.AbortSignal && AbortSignal.timeout ? AbortSignal.timeout(LISTING_TIMEOUT_MS) : undefined;
  }

  function fetchJson(url, signal) {
    return fetch(url, { cache: 'no-cache', signal: signal }).then(function (response) {
      if (!response.ok) throw new Error(String(response.status));
      return response.json();
    });
  }

  // The file of a set, by its slug: on the service, or the committed copy beside the page.
  function setAddress(slug) {
    if (!SLUG_RE.test(String(slug || ''))) return '';
    return state.online ? api + '/api/steps/' + slug + EXTENSION : 'community/' + slug + EXTENSION;
  }

  function gameFileKey(appid) {
    return String(appid || '').replace(/[^A-Za-z0-9_-]/g, '_');
  }

  function findGame(appid, name) {
    var games = state.games || [];
    var key = gameKey(name);
    for (var i = 0; i < games.length; i += 1) {
      var ids = games[i].ids || [games[i].appid];
      if ((appid && ids.indexOf(String(appid)) > -1) || (key && gameKey(games[i].name) === key)) return games[i];
    }
    return null;
  }

  function loadDetail(appid) {
    var url = state.online ? api + '/api/steps/games/' + encodeURIComponent(appid) : 'games/' + gameFileKey(appid) + '.json';
    return fetchJson(url, state.online ? listingLimit() : undefined).then(function (detail) {
      if (!detail || !detail.game || !Array.isArray(detail.achievements)) throw new Error('not a game');
      return detail;
    });
  }

  // --- the URL: which view, which game ----------------------------------------------------------

  function wantedGame() {
    var appid = new URLSearchParams(window.location.search).get('game') || '';
    return APPID_RE.test(appid) ? appid : '';
  }

  function go(appid, replace) {
    var params = new URLSearchParams(window.location.search);
    if (appid) params.set('game', appid);
    else params.delete('game');
    var query = params.toString();
    var address = window.location.pathname + (query ? '?' + query : '');
    if (replace) window.history.replaceState(null, '', address);
    else window.history.pushState(null, '', address);
    route();
    window.scrollTo(0, 0);
    landOnTitle();
  }

  function landOnTitle() {
    land(wantedGame() ? $('[data-game-name]') : document.querySelector('h1'));
  }

  // Where the keyboard goes on from when what was pressed has left the page.
  function land(node) {
    if (!node) return;
    node.setAttribute('tabindex', '-1');
    node.focus({ preventScroll: true });
  }

  // --- the games ----------------------------------------------------------------------------------

  function gameLink(game) {
    var params = new URLSearchParams(window.location.search);
    params.set('game', game.appid);
    return '?' + params.toString();
  }

  function addCard(label) {
    var card = element('button', 'cover-card cover-add');
    card.type = 'button';
    card.setAttribute('data-open-upload', 'plus');
    var art = element('span', 'cover-art');
    var mark = element('span', 'plus-mark');
    mark.appendChild(icon('plus', 'plus'));
    art.appendChild(mark);
    var words = element('span');
    words.appendChild(element('b', null, label));
    words.appendChild(
      document.createTextNode(
        state.online ? t('steps.addCardBody', 'Upload the steps file AW Next saved for it') : t('steps.addCardPaused', 'Back when the gallery service answers again')
      )
    );
    art.appendChild(words);
    card.appendChild(art);
    card.appendChild(element('span', 'cover-name cover-spacer', ' '));
    if (!state.online) {
      card.disabled = true;
      card.setAttribute('aria-disabled', 'true');
    }
    return card;
  }

  function gameMeta(game) {
    var achievements = text(plural(game.withSteps, t('steps.achievementsOne', '{n} achievement'), t('steps.achievementsMany', '{n} achievements')), { n: number(game.withSteps) });
    var authors = text(plural(game.authors, t('steps.authorsOne', '{n} author'), t('steps.authorsMany', '{n} authors')), { n: number(game.authors) });
    return achievements + ' · ' + authors;
  }

  function gameCard(game) {
    var card = element('a', 'cover-card');
    card.href = gameLink(game);
    card.title = game.name;
    card.appendChild(coverArt(game));
    card.appendChild(element('span', 'cover-name', game.name));
    card.appendChild(element('span', 'cover-meta', gameMeta(game)));
    card.addEventListener('click', function (event) {
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      go(game.appid);
    });
    return card;
  }

  function matchesGame(game, query) {
    if (!query) return true;
    var haystack = [game.name, (game.ids || [game.appid]).join(' ')].join(' ').toLowerCase();
    return query.split(/\s+/).every(function (word) {
      return haystack.indexOf(word) > -1;
    });
  }

  function sortedGames(list) {
    var order = String(($('[data-games-sort]') || {}).value || 'downloads');
    return list.slice().sort(function (a, b) {
      if (order === 'name') return a.name.localeCompare(b.name, lang());
      if (order === 'updated') return String(b.updated).localeCompare(String(a.updated)) || a.name.localeCompare(b.name, lang());
      return (b.downloads || 0) - (a.downloads || 0) || a.name.localeCompare(b.name, lang());
    });
  }

  function skeletonCovers(grid, count) {
    for (var i = 0; i < count; i += 1) {
      var bone = element('div', 'cover-card cover-skeleton');
      bone.setAttribute('aria-hidden', 'true');
      bone.appendChild(element('span', 'cover-art'));
      var line = element('span', 'bone');
      line.style.width = '80%';
      var short = element('span', 'bone');
      short.style.width = '55%';
      short.style.height = '10px';
      bone.appendChild(line);
      bone.appendChild(short);
      grid.appendChild(bone);
    }
  }

  function emptyBlock(host, title, body, button) {
    host.textContent = '';
    host.appendChild(element('h3', null, title));
    host.appendChild(element('p', null, body));
    if (button) {
      var add = element('button', 'btn');
      add.type = 'button';
      add.style.marginTop = '14px';
      add.setAttribute('data-open-upload', 'plus');
      add.appendChild(icon('plus', 'plus'));
      add.appendChild(document.createTextNode(button));
      if (!state.online) add.disabled = true;
      host.appendChild(add);
    }
    host.hidden = false;
  }

  function drawGames() {
    var grid = $('[data-games-grid]');
    var count = $('[data-games-count]');
    var empty = $('[data-games-empty]');
    var offline = $('[data-games-offline]');
    grid.textContent = '';
    count.textContent = '';
    empty.hidden = true;
    offline.hidden = !api || state.online || state.loading || !state.games;

    if (state.loading || (!state.games && !state.failed)) {
      count.appendChild(document.createTextNode(t('steps.loadingGames', 'Loading the games...')));
      skeletonCovers(grid, 12);
      return;
    }
    if (state.failed) {
      grid.hidden = true;
      emptyBlock(empty, t('gallery.errorTitle', 'The listing could not be loaded'), t('steps.errorBody', 'Reload the page, or browse the files on GitHub.') + ' (' + state.failed + ')');
      return;
    }
    grid.hidden = false;
    var games = state.games;
    if (!games.length) {
      grid.hidden = true;
      count.appendChild(fill(t('steps.countNone', '{n} games yet'), { n: '0' }));
      emptyBlock(
        empty,
        t('steps.emptyTitle', 'No shared steps yet'),
        t('steps.emptyGamesBody', 'Steps appear here game by game, with the cover, once a maintainer has read them. Yours can be the first: in AW Next, open a game, then Steps, Share these steps.'),
        t('steps.addFirst', 'Add the first game')
      );
      return;
    }
    var query = String(($('[data-games-search]') || {}).value || '')
      .trim()
      .toLowerCase();
    var shown = sortedGames(games.filter(function (game) {
      return matchesGame(game, query);
    }));
    if (!shown.length) {
      grid.hidden = true;
      count.appendChild(fill(t('steps.countMatchNone', '{n} of {total} games match “{query}”'), { n: '0', total: number(games.length), query: query }));
      emptyBlock(
        empty,
        text(t('steps.noResultTitle', 'No steps for “{query}” yet'), { query: query }),
        t('steps.noResultBody', 'Try another spelling or the Steam id: search reads game names and ids. If the game is not here, nobody has shared steps for it yet.'),
        t('steps.addThis', 'Add this game')
      );
      return;
    }
    var totals = state.totals;
    if (query) count.appendChild(fill(t('steps.countMatch', '{n} of {total} games'), { n: number(shown.length), total: number(games.length) }));
    else count.appendChild(fill(t('steps.countAll', '{games} games · {steps} steps under {achievements} achievements'), { games: number(totals.games), steps: number(totals.steps), achievements: number(totals.achievements) }));
    grid.appendChild(addCard(t('steps.addGame', 'Add a game')));
    shown.forEach(function (game) {
      grid.appendChild(gameCard(game));
    });
  }

  // --- one game -----------------------------------------------------------------------------------

  function stat(value, label) {
    var item = element('li');
    item.appendChild(element('b', null, number(value)));
    item.appendChild(document.createTextNode(label));
    return item;
  }

  function drawHead(game) {
    var hero = $('[data-game-hero]');
    var heroUrl = imageUrl(game.hero);
    hero.style.backgroundImage = heroUrl ? 'url("' + heroUrl.replace(/["\\]/g, '') + '")' : '';
    hero.classList.toggle('is-blank', !heroUrl);
    var cover = $('[data-game-cover]');
    var art = coverArt(game, 'gh-cover', true);
    var img = art.querySelector('img');
    if (img) img.alt = text(t('steps.coverAlt', '{game} cover'), { game: game.name });
    cover.replaceWith(art);
    art.setAttribute('data-game-cover', '');
    $('[data-game-name]').textContent = game.name;
    document.title = game.name + ' - ' + t('steps.title', 'Steps gallery') + ' - Achievement Watcher Next';

    var sub = $('[data-game-sub]');
    sub.textContent = '';
    var source = /^[0-9]+$/.test(game.appid) ? 'Steam ' + game.appid : game.appid;
    var count = text(plural(game.achievements, t('steps.achievementsOne', '{n} achievement'), t('steps.achievementsMany', '{n} achievements')), { n: number(game.achievements) });
    sub.appendChild(document.createTextNode(source + ' · ' + count));
    if (game.updated) sub.appendChild(element('span', 'gh-updated', ' · ' + text(t('steps.updatedOn', 'updated {date}'), { date: formatDate(game.updated) })));

    var stats = $('[data-game-stats]');
    stats.textContent = '';
    stats.appendChild(stat(game.withSteps, plural(game.withSteps, t('steps.statOneWithSteps', 'achievement with steps'), t('steps.statWithSteps', 'achievements with steps'))));
    stats.appendChild(stat(game.authors, plural(game.authors, t('steps.statAuthor', 'author'), t('steps.statAuthors', 'authors'))));
    stats.appendChild(stat(game.steps, plural(game.steps, t('steps.statStep', 'step'), t('steps.statSteps', 'steps'))));
    if (state.online) stats.appendChild(stat(game.downloads, plural(game.downloads, t('steps.statDownload', 'download'), t('steps.statDownloads', 'downloads'))));

    $('[data-game-open]').href = APP_SCHEME + 'game/' + encodeURIComponent(game.appid);
    var add = $('[data-open-upload="game"]');
    add.disabled = !state.online;
  }

  function rarityCell(rarity) {
    var cell = element('span', 'ach-rarity');
    if (typeof rarity !== 'number') return cell;
    if (rarity < RARE_BELOW) cell.classList.add('is-rare');
    var line = element('span');
    line.appendChild(fill(t('steps.ofPlayers', '{p} of players'), { p: percent(rarity) }));
    cell.appendChild(line);
    var bar = element('span', 'rarity-bar');
    bar.setAttribute('aria-hidden', 'true');
    var fillBar = element('i');
    fillBar.style.width = Math.max(3, rarity) + '%';
    bar.appendChild(fillBar);
    cell.appendChild(bar);
    return cell;
  }

  function stepsLabel(n) {
    return text(plural(n, t('steps.stepsOne', '{n} step'), t('steps.stepsMany', '{n} steps')), { n: number(n) });
  }

  function versionsLabel(versions) {
    if (versions.length > 1) return text(t('steps.versionsCount', '{n} versions'), { n: number(versions.length) });
    return text(t('steps.byAuthor', 'by {author}'), { author: versions[0].by || t('steps.anonymous', 'someone') });
  }

  function achievementRow(achievement, index) {
    var versions = achievement.versions;
    var item = element('li', 'ach' + (versions.length ? '' : ' is-bare'));
    var row = element(versions.length ? 'button' : 'div', 'ach-row');
    var bodyId = 'ach-body-' + index;
    if (versions.length) {
      row.type = 'button';
      row.setAttribute('aria-expanded', 'false');
      row.setAttribute('aria-controls', bodyId);
    }
    var img = picture(achievement.icon, 'ach-icon', '');
    if (img) {
      img.width = 64;
      img.height = 64;
      row.appendChild(img);
    } else {
      row.appendChild(element('span', 'ach-icon ach-icon-blank'));
    }
    var words = element('span', 'ach-text');
    words.appendChild(element('span', 'ach-name', achievement.displayName || achievement.name));
    if (achievement.description) words.appendChild(element('span', 'ach-desc', achievement.description));
    var mobile = element('span', 'ach-mobile-meta');
    if (versions.length) {
      mobile.appendChild(element('b', null, stepsLabel(versions[0].steps.length)));
      mobile.appendChild(document.createTextNode(' · ' + versionsLabel(versions)));
    } else {
      mobile.appendChild(document.createTextNode(t('steps.noSteps', 'No steps yet')));
    }
    if (typeof achievement.rarity === 'number') mobile.appendChild(document.createTextNode(' · ' + text(t('steps.ofPlayers', '{p} of players'), { p: percent(achievement.rarity) })));
    words.appendChild(mobile);
    row.appendChild(words);
    row.appendChild(rarityCell(achievement.rarity));

    if (versions.length) {
      var right = element('span', 'ach-steps');
      var countPill = element('span', 'count');
      countPill.appendChild(icon('list'));
      countPill.appendChild(document.createTextNode(stepsLabel(versions[0].steps.length)));
      right.appendChild(countPill);
      right.appendChild(element('span', 'versions', versionsLabel(versions)));
      var chev = element('span', 'chev');
      chev.appendChild(icon('chev'));
      right.appendChild(chev);
      row.appendChild(right);
    } else {
      row.appendChild(element('span', 'ach-none', t('steps.noSteps', 'No steps yet')));
    }
    item.appendChild(row);

    if (versions.length) {
      var body = element('div', 'ach-body');
      body.id = bodyId;
      var clip = element('div');
      var inner = element('div', 'ach-inner');
      clip.appendChild(inner);
      body.appendChild(clip);
      item.appendChild(body);
      var key = achievement.name;
      var draw = function () {
        inner.textContent = '';
        versionPanel(inner, achievement, view.version[key] || 0, draw);
      };
      if (view.open[key]) {
        item.classList.add('is-open');
        row.setAttribute('aria-expanded', 'true');
        draw();
      } else {
        body.setAttribute('inert', '');
      }
      row.addEventListener('click', function () {
        var open = !item.classList.contains('is-open');
        view.open[key] = open;
        if (open && !inner.firstChild) draw();
        item.classList.toggle('is-open', open);
        row.setAttribute('aria-expanded', String(open));
        if (open) body.removeAttribute('inert');
        else body.setAttribute('inert', '');
      });
    }
    return item;
  }

  // The file of one version: a download counted by the service, or made here from the copy.
  function versionFile(version, achievement) {
    var game = state.detail.game;
    var one = {
      format: 'aw-next-achievement-steps',
      version: 2,
      game: { name: game.name, appid: game.appid },
      achievements: [{ name: version.achievement, displayName: achievement.displayName, steps: version.steps }],
    };
    var blob = new Blob([JSON.stringify(one, null, 2) + '\n'], { type: 'application/json' });
    return URL.createObjectURL(blob);
  }

  function versionTabs(host, achievement, selected, redraw) {
    var versions = achievement.versions;
    host.appendChild(element('p', 'versions-label', text(t('steps.versionsLabel', '{n} versions, most downloaded first'), { n: number(versions.length) })));
    var tabs = element('div', 'version-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', t('steps.versions', 'Versions'));
    versions.forEach(function (version, index) {
      var tab = element('button', 'version-tab', version.by || t('steps.anonymous', 'someone'));
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(index === selected));
      tab.tabIndex = index === selected ? 0 : -1;
      var facts = stepsLabel(version.steps.length) + (state.online ? ' · ↓ ' + number(version.downloads) : '');
      tab.appendChild(element('span', null, facts));
      tab.addEventListener('click', function () {
        view.version[achievement.name] = index;
        redraw();
        var again = host.querySelectorAll('.version-tab')[index];
        if (again) again.focus();
      });
      tab.addEventListener('keydown', function (event) {
        var step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        view.version[achievement.name] = (index + step + versions.length) % versions.length;
        redraw();
        var next = host.querySelectorAll('.version-tab')[view.version[achievement.name]];
        if (next) next.focus();
      });
      tabs.appendChild(tab);
    });
    host.appendChild(tabs);
  }

  function versionPanel(host, achievement, selected, redraw) {
    var versions = achievement.versions;
    var version = versions[Math.min(selected, versions.length - 1)];
    if (versions.length > 1) versionTabs(host, achievement, selected, redraw);
    var meta = element('p', 'version-meta');
    if (versions.length === 1) meta.appendChild(fill(t('steps.byLine', 'By {author} · '), { author: version.by || t('steps.anonymous', 'someone') }));
    var parts = [];
    if (version.updated) parts.push(text(t('steps.updatedCap', 'Updated {date}'), { date: formatDate(version.updated) }));
    if (version.setName) parts.push(text(t('steps.fromSet', 'from “{set}”'), { set: version.setName }));
    meta.appendChild(document.createTextNode(parts.join(' · ')));
    host.appendChild(meta);

    var list = element('ol', 'step-list');
    list.setAttribute('role', versions.length > 1 ? 'tabpanel' : 'list');
    version.steps.forEach(function (step) {
      list.appendChild(element('li', null, String(step)));
    });
    host.appendChild(list);

    var actions = element('div', 'version-actions');
    if (SLUG_RE.test(version.slug)) {
      var importLink = element('a', 'btn va-import');
      importLink.href = APP_SCHEME + 'steps/' + version.slug + '/' + encodeURIComponent(version.achievement);
      importLink.appendChild(icon('app'));
      importLink.appendChild(document.createTextNode(t('steps.importInApp', 'Import in AW Next')));
      actions.appendChild(importLink);
    }
    var download = element('a', 'btn btn-ghost');
    download.appendChild(icon('down'));
    download.appendChild(document.createTextNode(t('gallery.download', 'Download')));
    if (state.online && SLUG_RE.test(version.slug)) {
      download.href = api + '/api/steps/' + version.slug + EXTENSION + '?achievement=' + encodeURIComponent(version.achievement);
    } else {
      download.href = versionFile(version, achievement);
    }
    download.setAttribute('download', version.slug + EXTENSION);
    actions.appendChild(download);
    var copy = element('button', 'btn-quiet', t('steps.copyText', 'Copy text'));
    copy.type = 'button';
    copy.addEventListener('click', function () {
      var lines = version.steps.map(function (step, i) {
        return i + 1 + '. ' + step;
      });
      var done = function (ok) {
        copy.textContent = ok ? t('steps.copied', 'Copied') : t('steps.copyFailed', 'Could not copy');
        window.setTimeout(function () {
          copy.textContent = t('steps.copyText', 'Copy text');
        }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText((achievement.displayName || achievement.name) + '\n' + lines.join('\n')).then(
          function () {
            done(true);
          },
          function () {
            done(false);
          }
        );
      } else done(false);
    });
    actions.appendChild(copy);
    actions.appendChild(
      element('p', 'hint', text(plural(version.steps.length, t('steps.importHintOne', 'Adds this step under {achievement}. Steps you already have keep their ticks.'), t('steps.importHint2', 'Adds these {n} steps under {achievement}. Steps you already have keep their ticks.')), { n: number(version.steps.length), achievement: achievement.displayName || achievement.name }))
    );
    host.appendChild(actions);
  }

  function totalDownloads(achievement) {
    return achievement.versions.reduce(function (sum, version) {
      return sum + (version.downloads || 0);
    }, 0);
  }

  function sortedAchievements(list) {
    return list.slice().sort(function (a, b) {
      if (view.sort === 'rarest') {
        var ra = typeof a.rarity === 'number' ? a.rarity : 101;
        var rb = typeof b.rarity === 'number' ? b.rarity : 101;
        return ra - rb || a.order - b.order;
      }
      if (view.sort === 'downloads') {
        return (b.versions.length ? 1 : 0) - (a.versions.length ? 1 : 0) || totalDownloads(b) - totalDownloads(a) || b.versions.length - a.versions.length || a.order - b.order;
      }
      return a.order - b.order;
    });
  }

  function skeletonRows(list) {
    for (var i = 0; i < 6; i += 1) {
      var item = element('li', 'ach');
      item.setAttribute('aria-hidden', 'true');
      var row = element('div', 'ach-row');
      row.style.cursor = 'default';
      var iconBone = element('span', 'ach-icon cover-skeleton');
      iconBone.style.display = 'block';
      var art = element('span', 'cover-art');
      art.style.aspectRatio = '1';
      art.style.border = '0';
      art.style.height = '100%';
      iconBone.appendChild(art);
      row.appendChild(iconBone);
      var words = element('span', 'ach-text');
      words.style.display = 'grid';
      words.style.gap = '10px';
      var first = element('span', 'bone');
      first.style.width = 30 + ((i * 7) % 25) + '%';
      first.style.height = '14px';
      var second = element('span', 'bone');
      second.style.width = 55 + ((i * 11) % 30) + '%';
      words.appendChild(first);
      words.appendChild(second);
      row.appendChild(words);
      var third = element('span', 'bone');
      third.style.width = '96px';
      var fourth = element('span', 'bone');
      fourth.style.width = '120px';
      fourth.style.height = '28px';
      fourth.style.borderRadius = '999px';
      row.appendChild(third);
      row.appendChild(fourth);
      item.appendChild(row);
      list.appendChild(item);
    }
  }

  function fileCard(file) {
    var card = element('div', 'file-card');
    var who = element('span', 'who', file.by || t('steps.anonymous', 'someone'));
    if (state.online) who.appendChild(element('span', null, '↓ ' + number(file.downloads)));
    card.appendChild(who);
    card.appendChild(element('span', 'what', file.name));
    var facts = [
      text(plural(file.achievements, t('steps.achievementsOne', '{n} achievement'), t('steps.achievementsMany', '{n} achievements')), { n: number(file.achievements) }),
      stepsLabel(file.steps),
    ];
    if (file.added) facts.push(formatDate(file.added));
    card.appendChild(element('span', 'facts', facts.join(' · ')));
    var address = setAddress(file.slug);
    if (address) {
      var link = element('a', 'btn btn-ghost');
      link.href = address;
      link.setAttribute('download', file.slug + EXTENSION);
      link.appendChild(icon('down'));
      link.appendChild(document.createTextNode(t('gallery.download', 'Download')));
      card.appendChild(link);
    }
    return card;
  }

  function drawFiles(detail) {
    var aside = $('[data-files]');
    Array.prototype.slice.call(aside.querySelectorAll('.file-card, .bone')).forEach(function (node) {
      node.remove();
    });
    if (!detail) {
      ['50%', '100%', '70%'].forEach(function (width, i) {
        var bone = element('span', 'bone');
        bone.style.width = width;
        if (!i) bone.style.height = '16px';
        aside.appendChild(bone);
      });
      return;
    }
    detail.files
      .slice()
      .sort(function (a, b) {
        return (b.downloads || 0) - (a.downloads || 0) || String(b.added).localeCompare(String(a.added));
      })
      .forEach(function (file) {
        aside.appendChild(fileCard(file));
      });
  }

  function drawAchievements() {
    var list = $('[data-ach-list]');
    var empty = $('[data-ach-empty]');
    var status = $('[data-ach-status]');
    var filter = $('[data-ach-filter]');
    list.textContent = '';
    empty.hidden = true;
    var detail = state.detail;
    if (!detail) {
      status.textContent = t('steps.loadingAchievements', 'Loading the achievements');
      skeletonRows(list);
      drawFiles(null);
      return;
    }
    status.textContent = '';
    var all = detail.achievements;
    var covered = all.filter(function (achievement) {
      return achievement.versions.length;
    });
    // A version 1 file lists only what it covers: then there is nothing to filter.
    filter.hidden = covered.length === all.length;
    var counts = filter.querySelectorAll('[data-filter-count]');
    counts[0].textContent = number(covered.length);
    counts[1].textContent = number(all.length);
    filter.querySelectorAll('button').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.getAttribute('data-filter') === view.filter));
    });
    $('[data-ach-sort]').value = view.sort;

    var query = String(($('[data-ach-search]') || {}).value || '')
      .trim()
      .toLowerCase();
    var rows = (view.filter === 'all' ? all : covered).filter(function (achievement) {
      if (!query) return true;
      return [achievement.displayName, achievement.name, achievement.description].join(' ').toLowerCase().indexOf(query) > -1;
    });
    if (!rows.length) {
      emptyBlock(empty, t('gallery.noneTitle', 'Nothing matches that'), t('steps.noAchievementBody', 'Try another word from the achievement name or its description.'));
    }
    sortedAchievements(rows).forEach(function (achievement) {
      list.appendChild(achievementRow(achievement, all.indexOf(achievement)));
    });
    drawFiles(detail);
  }

  function drawGame(appid) {
    var game = state.detail ? state.detail.game : findGame(appid, '');
    if (!game) {
      if (state.games || state.failed) {
        gameView.hidden = true;
        gridView.hidden = false;
        drawGames();
        if (state.failed) return;
        emptyBlock($('[data-games-empty]'), t('steps.gameMissingTitle', 'That game is not in the gallery'), t('steps.gameMissingBody', 'Its steps may have been removed. Every game with shared steps is listed here.'));
      } else drawAchievements(); // the placeholders, while the listing is on its way
      return;
    }
    drawHead(game);
    drawAchievements();
  }

  // --- loading and routing ------------------------------------------------------------------------

  function totalsOf(games) {
    return {
      games: games.length,
      steps: games.reduce(function (sum, game) {
        return sum + (game.steps || 0);
      }, 0),
      achievements: games.reduce(function (sum, game) {
        return sum + (game.withSteps || 0);
      }, 0),
    };
  }

  function usableGame(game) {
    return game && typeof game.appid === 'string' && APPID_RE.test(game.appid) && typeof game.name === 'string';
  }

  function takeGames(answer, online) {
    state.online = online;
    state.games = ((answer && Array.isArray(answer.games) && answer.games) || []).filter(usableGame);
    state.totals = totalsOf(state.games);
    state.failed = '';
  }

  function loadGames() {
    state.loading = true;
    state.failed = '';
    route();
    var local = function () {
      return fetchJson('index.json').then(function (index) {
        takeGames(index, false);
      });
    };
    var work = api
      ? fetchJson(api + '/api/steps/games', listingLimit())
          .then(function (answer) {
            takeGames(answer, true);
          })
          .catch(local)
      : local();
    return work
      .catch(function (err) {
        state.failed = err && err.message ? err.message : String(err);
      })
      .then(function () {
        state.loading = false;
        route();
        if (window.location.hash === '#send' && state.online && window.awSteps.openUpload) window.awSteps.openUpload('plus');
      });
  }

  var shownGame = '';

  function route() {
    var appid = wantedGame();
    gridView.hidden = Boolean(appid);
    gameView.hidden = !appid;
    if (!appid) {
      shownGame = '';
      state.detail = null;
      document.title = t('steps.title', 'Steps gallery') + ' - Achievement Watcher Next';
      drawGames();
      return;
    }
    // The game's own file is asked for once the list is in, which the page needs to name it.
    if (shownGame !== appid && state.games) {
      shownGame = appid;
      state.detail = null;
      view.open = {};
      view.version = {};
      view.filter = 'steps';
      view.sort = 'downloads';
      var search = $('[data-ach-search]');
      if (search) search.value = '';
      loadDetail(appid)
        .then(function (detail) {
          if (shownGame !== appid) return;
          state.detail = detail;
          drawGame(appid);
        })
        .catch(function () {
          if (shownGame !== appid) return;
          state.detail = null;
          shownGame = '';
          var known = findGame(appid, '');
          if (known) {
            $('[data-ach-list]').textContent = '';
            $('[data-ach-status]').textContent = '';
            $('[data-files]').querySelectorAll('.bone').forEach(function (bone) {
              bone.remove();
            });
            emptyBlock($('[data-ach-empty]'), t('gallery.errorTitle', 'The listing could not be loaded'), t('steps.errorBody', 'Reload the page, or browse the files on GitHub.'));
          } else {
            gameView.hidden = true;
            gridView.hidden = false;
            drawGames();
            emptyBlock($('[data-games-empty]'), t('steps.gameMissingTitle', 'That game is not in the gallery'), t('steps.gameMissingBody', 'Its steps may have been removed. Every game with shared steps is listed here.'));
          }
        });
    }
    drawGame(appid);
  }

  // --- wiring -------------------------------------------------------------------------------------

  root.addEventListener('click', function (event) {
    var trigger = event.target.closest('[data-open-upload]');
    if (trigger && !trigger.disabled && window.awSteps.openUpload) {
      var locked = trigger.getAttribute('data-open-upload') === 'game' && state.detail ? state.detail.game : null;
      window.awSteps.openUpload(locked ? 'game' : 'plus', locked);
      return;
    }
    if (event.target.closest('[data-game-back]')) {
      event.preventDefault();
      go('');
      return;
    }
    if (event.target.closest('[data-retry]')) loadGames();
    var filterButton = event.target.closest('[data-filter]');
    if (filterButton) {
      view.filter = filterButton.getAttribute('data-filter');
      view.sort = view.filter === 'all' ? 'order' : 'downloads';
      drawAchievements();
    }
  });
  ['[data-games-search]', '[data-games-sort]'].forEach(function (selector) {
    var control = $(selector);
    if (control) control.addEventListener(control.tagName === 'SELECT' ? 'change' : 'input', drawGames);
  });
  $('[data-ach-search]').addEventListener('input', drawAchievements);
  $('[data-ach-sort]').addEventListener('change', function (event) {
    view.sort = event.target.value;
    drawAchievements();
  });
  window.addEventListener('popstate', function () {
    route();
    landOnTitle();
  });
  document.addEventListener('aw-i18n-applied', function () {
    route();
  });

  window.awSteps = {
    t: t,
    element: element,
    icon: icon,
    number: number,
    plural: plural,
    fill: fill,
    text: text,
    imageUrl: imageUrl,
    picture: picture,
    gameKey: gameKey,
    findGame: findGame,
    loadDetail: loadDetail,
    api: api,
    state: state,
    reload: loadGames,
    showGame: function (appid) {
      go(appid);
    },
  };

  loadGames();
})();
