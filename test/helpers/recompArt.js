'use strict';

/*
  The network recompAchievementArt.js reaches, faked: the launcher's website (ach.php and /media/)
  and Exophase's catalogue and trophy pages, shaped after Uncharted: The Nathan Drake Collection,
  whose RecompLauncher list names three games by a prefix ("U2: First Treasure"), carries no
  picture, and repeats titles from one game to the next.
*/

const crypto = require('node:crypto');

const COLLECTION = 'uncharted-the-nathan-drake-collection-pc-port-2';
const GAME_ICON_URL = `https://recompstore.com/media/pc-${COLLECTION}-icon-b61344a1.png`;
const UPLOADED_PATH = `/media/ach/${COLLECTION}/0123456789abcdef.svg`;
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="#c90"/></svg>';

const trophy = (page, n) => `https://m.exophase.com/psn/awards/s/${page}-${n}.png?c026f49a`;
// The same award at the 150px size AW downloads.
const award = (page, n) => trophy(page, n).replace('/awards/s/', '/awards/m/');

// Each Exophase page: [title, icon url]; "First Treasure" and "Charted! - Easy" are on every game.
const PAGES = [
  {
    title: 'Uncharted: Drake’s Fortune Remastered',
    baseUrl: 'https://www.exophase.com/game/uncharted-drakes-fortune-remastered-ps4/trophies/',
    items: [['Platinum', trophy('u1', 0)], ['Charted! - Easy', trophy('u1', 1)], ['First Treasure', trophy('u1', 2)], ['Survivor', trophy('u1', 3)]],
  },
  {
    title: 'Uncharted 2: Among Thieves Remastered',
    baseUrl: 'https://www.exophase.com/game/uncharted-2-among-thieves-remastered-ps4/trophies/',
    items: [['Charted! - Easy', trophy('u2', 1)], ['First Treasure', trophy('u2', 2)], ['Tank Down', trophy('u2', 3)]],
  },
  {
    title: 'Uncharted 3: Drake’s Deception Remastered',
    baseUrl: 'https://www.exophase.com/game/uncharted-3-drakes-deception-remastered-ps4/trophies/',
    items: [['Charted! - Easy', trophy('u3', 1)], ['First Treasure', trophy('u3', 2)], ['Bad Guy', trophy('u3', 3)]],
  },
  {
    title: 'Uncharted Tides: Port Royal',
    baseUrl: 'https://www.exophase.com/game/uncharted-tides-port-royal-psn/trophies/',
    items: [['First Treasure', trophy('tides', 1)], ['Set Sail', trophy('tides', 2)]],
  },
];

// The list as the launcher keeps it, no `icon` anywhere unless `icons` gives one per id.
function collectionList(console = 'ps4', icons = {}) {
  const rows = [
    [101, 'U1: Charted! - Easy'],
    [102, 'U1: First Treasure'],
    [103, 'U1: Survivor'],
    [201, 'U2: First Treasure'],
    [202, 'U2: Charted! - Easy'],
    [203, 'U2: Tank Down'],
    [204, 'U2: Made Up Thing'],
    [301, 'U3: First Treasure'],
    [302, 'U3: Charted! - Easy'],
    [303, 'U3: Bad Guy'],
  ];
  const achievements = rows.map(([id, title]) => ({ id, title, description: `${title} text`, points: 5, ...(icons[id] ? { icon: icons[id] } : {}) }));
  return { format: 1, game: COLLECTION, source: 'native', console, achievements };
}

// A picture's bytes, a real PNG header followed by a mark of the url, so a test can tell which one it got.
const pngFor = (url) => Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), crypto.createHash('sha1').update(url).digest()]);

// ach.php's a=game answer for the collection.
function siteAnswer({ icons = {} } = {}) {
  return {
    ok: true,
    game: { id: COLLECTION, name: 'UCMR: Uncharted Multiplayer Resurrected', game: 'Uncharted: The Nathan Drake Collection', label: 'Uncharted: The Nathan Drake Collection', icon: GAME_ICON_URL, console: 'ps4', source: 'native' },
    achievements: collectionList().achievements.map((row) => ({ id: row.id, title: row.title, icon: icons[row.id] || '' })),
  };
}

/*
  { network, calls } for recompAchievementArt.setNetwork: every request is noted in `calls`;
  `offline` makes each one fail as an unreachable host does.
*/
function fakeNetwork({ offline = false, answer = siteAnswer(), pages = PAGES } = {}) {
  const calls = [];
  const unreachable = () => Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED' });
  const fetchBytes = async (url) => {
    calls.push(url);
    if (offline) throw unreachable();
    if (url.startsWith('https://recompstore.com/api/ach.php?')) return { status: 200, bytes: Buffer.from(JSON.stringify(answer)) };
    if (url === `https://recompstore.com${UPLOADED_PATH}`) return { status: 200, bytes: Buffer.from(SVG) };
    if (url === GAME_ICON_URL) return { status: 200, bytes: pngFor(url) };
    // Pages list the 64px award; only its 150px size answers here, so a test proves that size is asked.
    if (url.startsWith('https://m.exophase.com/psn/awards/m/')) return { status: 200, bytes: pngFor(url.replace('/awards/m/', '/awards/s/')) };
    return { status: 404, bytes: Buffer.alloc(0) };
  };
  const exophase = {
    searchExophaseCatalogGames: async (name) => {
      calls.push(`search:${name}`);
      if (offline) throw unreachable();
      return /^uncharted$/i.test(name) ? pages.map((page) => ({ title: page.title, baseUrl: page.baseUrl, platform: 'ps4' })) : [];
    },
    fetchExophaseAchievementsMultiLang: async ({ baseUrl }) => {
      calls.push(`page:${baseUrl}`);
      if (offline) throw unreachable();
      const page = pages.find((entry) => entry.baseUrl === baseUrl);
      return { baseUrl, items: page.items.map(([title, icon]) => ({ titles: { english: title }, icon_url: icon })) };
    },
  };
  return { network: { fetchBytes, exophase: () => exophase }, calls };
}

module.exports = { COLLECTION, GAME_ICON_URL, UPLOADED_PATH, SVG, PAGES, trophy, award, collectionList, siteAnswer, pngFor, fakeNetwork };
