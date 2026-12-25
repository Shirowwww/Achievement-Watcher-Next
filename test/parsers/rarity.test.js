'use strict';

const assert = require('node:assert/strict');
const { after, test } = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// Keep the sidecar cache inside a sandbox; CACHE_DIR is captured at require time.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-rarity-'));
process.env.APPDATA = tmp;

const rarity = require('../../app/util/rarity.js');
const { clearEpicIdentityCache } = require('../../app/util/epicIdentity.js');

after(() => {
  try {
    fs.rmSync(tmp, { recursive: true, force: true });
  } catch {
    /* best-effort cleanup */
  }
});

function withFetchStub(impl, fn) {
  const real = globalThis.fetch;
  globalThis.fetch = impl;
  return fn().finally(() => {
    globalThis.fetch = real;
  });
}

test('normalizeSteamBridgeName strips Ach_ and trailing numeric ids', () => {
  assert.equal(rarity.normalizeSteamBridgeName('Ach_12'), '12');
  assert.equal(rarity.normalizeSteamBridgeName('ACS_ACH_7'), '7');
  assert.equal(rarity.normalizeSteamBridgeName('ACH_WIN_ONE'), 'WIN_ONE');
  assert.equal(rarity.normalizeSteamBridgeName('PlainName'), 'PlainName');
  assert.equal(rarity.normalizeSteamBridgeName(''), '');
});

test('fetchSteamBridgeEntries maps Steam apinames onto native numeric ids', async () => {
  await withFetchStub(async () => {
    return {
      ok: true,
      json: async () => ({
        achievementpercentages: {
          achievements: [
            { name: 'Ach_12', percent: 3.2 },
            { name: 'ACS_ACH_7', percent: 9.9 },
            { name: 'no_digits', percent: 50 },
          ],
        },
      }),
    };
  }, async () => {
    const entries = await rarity.fetchSteamBridgeEntries('3159330', ['12', '7', 'missing']);
    assert.deepEqual(entries, [
      { name: '12', percent: 3.2 },
      { name: '7', percent: 9.9 },
    ]);
  });
});

test('getSteamBridgeRarity reuses a fresh sidecar without fetching', async () => {
  rarity.writeRarityCache('uplay-8006', [{ name: '1', percent: 4.4 }], 'steam');
  let fetched = 0;
  await withFetchStub(async () => {
    fetched += 1;
    throw new Error('must not fetch when the bridge cache is fresh');
  }, async () => {
    const entries = await rarity.getSteamBridgeRarity('uplay-8006', '3159330', ['1', '2']);
    assert.deepEqual(entries, [{ name: '1', percent: 4.4 }]);
    assert.equal(fetched, 0);
  });
});

test('getSteamBridgeRarity seeds the bridge cache when missing', async () => {
  await withFetchStub(async () => {
    return {
      ok: true,
      json: async () => ({
        achievementpercentages: {
          achievements: [{ name: 'ACH_1', percent: 12.5 }],
        },
      }),
    };
  }, async () => {
    const entries = await rarity.getSteamBridgeRarity('uplay-1234', '999999', ['1', '2']);
    assert.deepEqual(entries, [{ name: '1', percent: 12.5 }]);
    const cached = rarity.readRarityCache('uplay-1234');
    assert.equal(cached.source, 'steam-global-achievement-percentages');
    assert.deepEqual(cached.entries, [{ name: '1', percent: 12.5 }]);
  });
});

test('fetchEpicRarityByArtifactId resolves the real productId via egdata before fetching percentages', async () => {
  clearEpicIdentityCache();
  const calls = [];
  await withFetchStub(async (url) => {
    calls.push(String(url));
    if (String(url).includes('api.egdata.app/assets/')) {
      return { status: 200, json: async () => ({ artifactId: 'deadbeef', itemId: 'cid-real-product', namespace: 'ns-x' }) };
    }
    if (String(url).includes('api.egdata.app/items/')) {
      return { status: 200, json: async () => ({ title: 'X' }) };
    }
    assert.ok(url.includes('/product/cid-real-product/'), `expected the resolved catalogItemId in the percentages URL, got ${url}`);
    return { ok: true, json: async () => ({ achievements: [{ achievement: { name: 'A1', rarity: { percent: 42 } } }] }) };
  }, async () => {
    const entries = await rarity.fetchEpicRarityByArtifactId('deadbeef');
    assert.deepEqual(entries, [{ name: 'A1', percent: 42 }]);
  });
  assert.ok(calls.some((u) => u.includes('/product/cid-real-product/')), 'percentages must be fetched with the resolved productId');
});

test('fetchEpicRarityByArtifactId falls back to the raw id when identity resolution fails', async () => {
  clearEpicIdentityCache();
  await withFetchStub(async (url) => {
    if (String(url).includes('api.egdata.app/')) return { status: 500, json: async () => ({}) };
    assert.ok(url.includes('/product/deadc0de/'), `expected the raw id in the percentages URL, got ${url}`);
    return { ok: true, json: async () => ({ achievements: [] }) };
  }, async () => {
    const entries = await rarity.fetchEpicRarityByArtifactId('deadc0de');
    assert.deepEqual(entries, []);
  });
});

test('non-Steam sources never hit the Steam endpoint through getRarityEntries', async () => {
  await withFetchStub(async () => {
    throw new Error('must not fetch for cache-only sources');
  }, async () => {
    const entries = await rarity.getRarityEntries('ea-1', 'ea', {
      gameName: 'x',
      achievements: [],
    });
    assert.deepEqual(entries, []);
  });
});

test('resolveGameRarityContext reconciles every source to the right rarity path', () => {
  const base = (extra) => ({ appid: '0', source: 'Steam', achievement: { list: [{ name: 'a' }] }, ...extra });

  // Native Steam game → direct Steam percentages.
  assert.deepEqual(rarity.resolveGameRarityContext(base({ appid: '440' })), { kind: 'steam', appid: '440' });

  // A PlayStation list read from a console has no saved rates and asks Exophase; a PSN one keeps its own.
  const psn = (extra) => base({ appid: 'psn-NPWR00001_00', source: 'PlayStation Network', system: 'playstation', ...extra });
  assert.deepEqual(rarity.resolveGameRarityContext(psn({ psnConsole: 'ps3' })), { kind: 'emulator', source: 'RPCS3 Emulator' });
  assert.deepEqual(rarity.resolveGameRarityContext(psn({ psnConsole: 'ps4' })), { kind: 'emulator', source: 'ShadPS4 Emulator' });
  assert.equal(rarity.resolveGameRarityContext(psn({ psnConsole: 'ps4', achievement: { list: [{ name: '0', rarityPct: 12 }] } })).kind, 'xbox');
  assert.equal(rarity.resolveGameRarityContext(psn({})).kind, 'xbox');

  // Goldberg Uplay R2 keeps the Steam AppID and Steam API names → direct Steam percentages.
  assert.deepEqual(
    rarity.resolveGameRarityContext(base({ appid: '3159330', source: 'Uplay R2', system: 'uplay' })),
    { kind: 'steam', appid: '3159330' }
  );

  // Goldberg SocialClub uses a namespaced appid but the Steam schema of its resolved release.
  assert.deepEqual(
    rarity.resolveGameRarityContext(base({ appid: 'socialclub-gta-v', steamappid: '271590', source: 'Goldberg SocialClub' })),
    { kind: 'steam', appid: '271590' }
  );

  // Official Ubisoft Connect: namespaced appid + numeric ids → Steam↔id bridge.
  const ubi = rarity.resolveGameRarityContext(
    base({
      appid: 'uplay-8006',
      steamappid: '3159330',
      source: 'Ubisoft Connect',
      system: 'uplay',
      achievement: { list: [{ name: '1' }, { name: '2' }] },
    })
  );
  assert.equal(ubi.kind, 'steam-bridge');
  assert.equal(ubi.cacheId, 'uplay-8006');
  assert.equal(ubi.steamAppId, '3159330');
  assert.deepEqual(ubi.names, ['1', '2']);

  // Lumaplay with a resolved Steam counterpart → same bridge.
  assert.equal(
    rarity.resolveGameRarityContext(base({ appid: 'UPLAY8006', steamappid: '3159330', source: 'Lumaplay', system: 'uplay' })).kind,
    'steam-bridge'
  );

  // Epic with a Steam release borrows Steam percentages; Epic without keeps its own.
  assert.deepEqual(
    rarity.resolveGameRarityContext(base({ appid: 'epic-product', steamappid: '1097150', source: 'epic' })),
    { kind: 'steam', appid: '1097150' }
  );
  assert.equal(rarity.resolveGameRarityContext(base({ appid: 'epic-product', source: 'epic' })).kind, 'native');

  // A game added by hand keeps its own "manual-…" id; its Steam AppID carries the percentages,
  // whatever platform was picked, since that AppID is where its list came from.
  for (const system of [undefined, 'playstation', 'xbox', 'nintendo']) {
    assert.deepEqual(
      rarity.resolveGameRarityContext(base({ appid: 'manual-0123456789ab', steamappid: '3245820', source: 'Manual', system })),
      { kind: 'steam', appid: '3245820' }
    );
  }
  assert.equal(rarity.resolveGameRarityContext(base({ appid: 'manual-0123456789ab', source: 'Manual' })), null);

  // GOG's numeric product id must NOT be mistaken for a Steam AppID.
  assert.equal(rarity.resolveGameRarityContext(base({ appid: '1423049311', source: 'GOG Galaxy' })).kind, 'native');
  assert.equal(rarity.resolveGameRarityContext(base({ appid: '1423049311', source: 'gog' })).kind, 'native');

  // Console emulators and Xbox keep their own paths.
  assert.equal(rarity.resolveGameRarityContext(base({ appid: 'NPUA12345', source: 'RPCS3 Emulator', system: 'playstation' })).kind, 'emulator');
  assert.equal(rarity.resolveGameRarityContext(base({ source: 'Xbox PC' })).kind, 'xbox');

  // EA has no percentage source → hidden.
  assert.equal(rarity.resolveGameRarityContext(base({ appid: 'ea-game', source: 'ea', system: 'ea' })), null);

  // Malformed / achievement-less records never resolve.
  assert.equal(rarity.resolveGameRarityContext(null), null);
  assert.equal(rarity.resolveGameRarityContext({ appid: '440', source: 'Steam' }), null);
});

test('an empty format=json answer is retried without the parameter', async () => {
  const calls = [];
  await withFetchStub(async (url) => {
    calls.push(String(url));
    const hasFormat = String(url).includes('format=json');
    return {
      ok: true,
      json: async () => ({
        achievementpercentages: {
          achievements: hasFormat ? [] : [{ name: 'ACH_1', percent: 7.5 }],
        },
      }),
    };
  }, async () => {
    const entries = await rarity.fetchSteamGlobalAchievementPercentages('440');
    assert.deepEqual(entries, [{ name: 'ACH_1', percent: 7.5 }]);
  });
  assert.equal(calls.length, 2, 'the empty answer must be retried exactly once');
  assert.ok(calls[0].includes('format=json'), 'the first attempt keeps the documented parameter');
  assert.ok(!calls[1].includes('format='), 'the retry drops the format parameter entirely');
});

test('a populated first answer costs a single request', async () => {
  let calls = 0;
  await withFetchStub(async () => {
    calls += 1;
    return {
      ok: true,
      json: async () => ({ achievementpercentages: { achievements: [{ name: 'ACH_1', percent: 1 }] } }),
    };
  }, async () => {
    const entries = await rarity.fetchSteamGlobalAchievementPercentages('440');
    assert.deepEqual(entries, [{ name: 'ACH_1', percent: 1 }]);
  });
  assert.equal(calls, 1, 'nothing may be retried when the first answer carries rows');
});

test('an app with genuinely no achievements still resolves to an empty list', async () => {
  let calls = 0;
  await withFetchStub(async () => {
    calls += 1;
    return { ok: true, json: async () => ({ achievementpercentages: { achievements: [] } }) };
  }, async () => {
    const entries = await rarity.fetchSteamGlobalAchievementPercentages('999999');
    assert.deepEqual(entries, []);
  });
  assert.equal(calls, 2, 'both spellings are attempted before an empty result is believed');
});

test('a recompiled Xbox 360 game asks Exophase in English, under each title it may be filed as', async () => {
  const exophase = require('../../app/parser/exophase.js');
  const real = exophase.fetchExophaseRarity;
  const asked = [];
  // Only the dashboard's short title has a page, and only English wording matches it.
  exophase.fetchExophaseRarity = async ({ gameName, platform, achievements }) => {
    asked.push([gameName, platform]);
    if (gameName !== 'Midnight Club: LA') throw new Error('No working Exophase URL');
    return achievements.filter((a) => a.displayName === 'Wanted Man').map((a) => ({ name: a.name, percent: 12.5 }));
  };
  try {
    const entries = await rarity.getRarityEntries('x360-545407F8', 'Xbox 360 Recomp', {
      gameName: 'Midnight Club: Los Angeles',
      gameNames: ['Midnight Club: Los Angeles', 'Midnight Club: LA'],
      achievements: [{ name: '18', displayName: 'Homme recherché', description: 'x', rarityName: 'Wanted Man', rarityDescription: 'y' }],
      forceRefresh: true,
    });
    assert.deepEqual(entries, [{ name: '18', percent: 12.5 }]);
    assert.deepEqual(asked, [
      ['Midnight Club: Los Angeles', 'xenia'],
      ['Midnight Club: LA', 'xenia'],
    ]);
  } finally {
    exophase.fetchExophaseRarity = real;
  }
});

test('emulator rates are filed as Exophase, and one filed under the old Steam label is asked again', async () => {
  const exophase = require('../../app/parser/exophase.js');
  const real = exophase.fetchExophaseRarity;
  // What the matcher used to leave for a translated list: three trophies, labelled as Steam's.
  rarity.writeRarityCache('CUSA03173', [{ name: '0', percent: 36.11 }], 'steam');
  let asked = 0;
  exophase.fetchExophaseRarity = async ({ achievements }) => {
    asked += 1;
    return achievements.map((a) => ({ name: String(a.name), percent: 50 }));
  };
  try {
    const achievements = [
      { name: 0, type: 'P', displayName: 'Bloodborne' },
      { name: 1, type: 'G', displayName: 'Aube de Yharnam' },
    ];
    const entries = await rarity.getRarityEntries('CUSA03173', 'shadps4', { gameName: 'Bloodborne', achievements });
    assert.equal(entries.length, 2);
    assert.equal(rarity.readRarityCache('CUSA03173').source, rarity.RARITY_SOURCES.exophase);
    await rarity.getRarityEntries('CUSA03173', 'shadps4', { gameName: 'Bloodborne', achievements });
    assert.equal(asked, 1, 'a fresh Exophase answer is reused');
  } finally {
    exophase.fetchExophaseRarity = real;
  }
});

test("a list on the PlayStation account takes Sony's own rates, and one that is not falls back to Exophase", async () => {
  const exophase = require('../../app/parser/exophase.js');
  const real = exophase.fetchExophaseRarity;
  exophase.fetchExophaseRarity = async ({ achievements }) => achievements.map((a) => ({ name: String(a.name), percent: 50 }));
  const achievements = [
    { name: 0, type: 'P', displayName: 'Bloodborne' },
    { name: 1, type: 'G', displayName: 'Aube de Yharnam' },
  ];
  const asked = [];
  const officialTrophyRates = async (request) => {
    asked.push(request);
    return request.npCommId === 'NPWR05818_00'
      ? { ok: true, entries: [{ name: '0', percent: 36.1 }, { name: '1', percent: 45.1 }, { name: '99', percent: 1 }] }
      : { ok: false, error: 'psn-not-on-account' };
  };
  try {
    const onAccount = await rarity.getRarityEntries('CUSA-psn-1', 'shadps4', { gameName: 'Bloodborne', achievements, npCommId: 'NPWR05818_00', officialTrophyRates, forceRefresh: true });
    assert.deepEqual(onAccount, [
      { name: '0', percent: 36.1 },
      { name: '1', percent: 45.1 },
    ], 'a rate for a trophy the game does not list is dropped');
    assert.equal(rarity.readRarityCache('CUSA-psn-1').source, rarity.RARITY_SOURCES.psn);
    assert.deepEqual(asked[0], { npCommId: 'NPWR05818_00', service: 'trophy' });

    const elsewhere = await rarity.getRarityEntries('PPSA-psn-2', 'kytyps5', { gameName: 'Astro Bot', achievements, npCommId: 'NPWR40000_00', officialTrophyRates, forceRefresh: true });
    assert.equal(elsewhere[0].percent, 50, 'Exophase answers for a list the account does not have');
    assert.equal(asked[1].service, 'trophy2', 'a PS5 list is asked under the PS5 service');
  } finally {
    exophase.fetchExophaseRarity = real;
  }
});

test('when no title names a page, Exophase search finds it, and the page that knows the most achievements wins', async () => {
  const exophase = require('../../app/parser/exophase.js');
  const real = { byName: exophase.fetchExophaseRarity, search: exophase.searchExophaseTitles, bySlug: exophase.fetchExophaseRarityBySlug };
  exophase.fetchExophaseRarity = async () => {
    throw new Error('No working Exophase URL');
  };
  exophase.searchExophaseTitles = async () => [
    { title: 'Castlevania: Symphony of the Night', slug: 'japanese-release' },
    { title: 'Castlevania HD', slug: 'another-game' },
    { title: 'Castlevania: Symphony of the Night', slug: 'castlevania-sotn' },
  ];
  const visited = [];
  exophase.fetchExophaseRarityBySlug = async ({ slug, achievements }) => {
    visited.push(slug);
    const known = slug === 'castlevania-sotn' ? achievements : achievements.slice(0, 1);
    return known.map((a) => ({ name: a.name, percent: 50 }));
  };
  try {
    const entries = await rarity.getRarityEntries('x360-5841089D', 'Xbox 360 Recomp', {
      gameName: 'Castlevania: Symphony of the Night',
      achievements: [
        { name: '1', displayName: 'Rampage' },
        { name: '2', displayName: 'Apprentice' },
      ],
      forceRefresh: true,
    });
    assert.equal(entries.length, 2, 'the worldwide page, which knows both');
    assert.deepEqual(visited, ['japanese-release', 'castlevania-sotn'], 'a different game of the same series is never read');
  } finally {
    Object.assign(exophase, { fetchExophaseRarity: real.byName, searchExophaseTitles: real.search, fetchExophaseRarityBySlug: real.bySlug });
  }
});

test("a PS4 list Exophase files under another address (alan-wake-remastered-psn-4) is found through its trophy search, never the PS5 one", async () => {
  const exophase = require('../../app/parser/exophase.js');
  const real = { byName: exophase.fetchExophaseRarity, lists: exophase.searchExophaseTrophyLists, bySlug: exophase.fetchExophaseRarityBySlug };
  exophase.fetchExophaseRarity = async () => {
    throw new Error('No working Exophase URL');
  };
  exophase.searchExophaseTrophyLists = async () => [
    { title: 'Alan Wake Remastered', slug: 'alan-wake-remastered-psn', platform: 'ps5' },
    { title: 'Alan Wake Remastered', slug: 'alan-wake-remastered-psn-4', platform: 'ps4' },
  ];
  const visited = [];
  exophase.fetchExophaseRarityBySlug = async ({ slug, achievements }) => {
    visited.push(slug);
    return achievements.map((a) => ({ name: a.name, percent: 15 }));
  };
  try {
    const entries = await rarity.getRarityEntries('psn-NPWR21999_00', 'ShadPS4 Emulator', {
      gameName: 'Alan Wake Remastered',
      achievements: [{ name: '0', displayName: 'Platinum Trophy', type: 'P' }],
      forceRefresh: true,
    });
    assert.equal(entries.length, 1);
    assert.deepEqual(visited, ['alan-wake-remastered-psn-4']);
  } finally {
    Object.assign(exophase, { fetchExophaseRarity: real.byName, searchExophaseTrophyLists: real.lists, fetchExophaseRarityBySlug: real.bySlug });
  }
});

test('the Exophase search matches a title whatever its accents', async () => {
  const exophase = require('../../app/parser/exophase.js');
  const real = { byName: exophase.fetchExophaseRarity, search: exophase.searchExophaseTitles, bySlug: exophase.fetchExophaseRarityBySlug };
  exophase.fetchExophaseRarity = async () => {
    throw new Error('No working Exophase URL');
  };
  exophase.searchExophaseTitles = async () => [{ title: 'Brutal Legend', slug: 'brutal-legend' }];
  exophase.fetchExophaseRarityBySlug = async ({ achievements }) => achievements.map((a) => ({ name: a.name, percent: 50 }));
  try {
    const entries = await rarity.getRarityEntries('x360-45410856', 'Xbox 360 Recomp', {
      gameName: 'Brütal Legend',
      achievements: [{ name: '1', displayName: 'Rampage' }],
      forceRefresh: true,
    });
    assert.equal(entries.length, 1);
  } finally {
    Object.assign(exophase, { fetchExophaseRarity: real.byName, searchExophaseTitles: real.search, fetchExophaseRarityBySlug: real.bySlug });
  }
});
