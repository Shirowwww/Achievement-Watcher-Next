'use strict';

const assert = require('node:assert/strict');
const Module = require('module');
const test = require('node:test');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') {
    return {
      ipcRenderer: {
        sendSync: () => false,
        invoke: async () => null,
      },
    };
  }
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const achievements = require('../../app/parser/achievements.js');

test('mergeDuplicate merges a Ubisoft product into its mapped Steam release', () => {
  const steam = {
    appid: '3751950',
    source: 'Steam (Miza)',
    data: { type: 'steamAPI', userID: '76561199129454711' },
  };
  const uplay = {
    appid: 'uplay-66088',
    source: 'Ubisoft Connect',
    data: { type: 'ubisoftOfficial', uplayId: '66088', spoolFilePath: 'C:\\spool\\66088.spool' },
  };
  const merged = achievements._internal.mergeCrossSourceDuplicates([uplay, steam]);

  assert.equal(merged.length, 1);
  assert.equal(merged[0].appid, '3751950');
  const sources = merged[0]._sources || [merged[0]];
  assert.ok(
    sources.some((s) => String(s.appid) === '3751950' && s.data.type === 'steamAPI'),
    'the Steam source survives'
  );
  assert.ok(
    sources.some((s) => String(s.appid) === 'uplay-66088' && s.data.type === 'ubisoftOfficial'),
    'the Ubisoft spool source is merged in so its unlocks feed the same tile'
  );
});

test('mergeDuplicate keeps an unmapped Ubisoft product separate', () => {
  const unknown = {
    appid: 'uplay-999999',
    source: 'Ubisoft Connect',
    data: { type: 'ubisoftOfficial', uplayId: '999999' },
  };
  const merged = achievements._internal.mergeCrossSourceDuplicates([unknown]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].appid, 'uplay-999999');
});

test('a GOG game dedupes a same-name Steam save phantom (Cyberpunk case)', () => {
  const gog = {
    appid: '1423049311',
    source: 'GOG Galaxy',
    data: { type: 'gogOfficial', title: 'Cyberpunk 2077', gameplayDbPath: 'C:\\gog\\gameplay.db' },
  };
  const steamPhantom = {
    appid: '1091500',
    name: 'Cyberpunk 2077',
    source: 'CODEX',
    data: { type: 'file', path: 'C:\\Users\\Public\\Documents\\Steam\\CODEX\\1091500' },
  };
  const merged = achievements._internal.mergeCrossSourceDuplicates([gog, steamPhantom]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].appid, '1423049311');
});

test('the dedupe does not depend on the order discovery happens to emit records in', () => {
  // The phantom is dropped while walking the list, so when it came BEFORE the GOG record it had
  // already been kept and both tiles survived. Discovery order is not stable: the same library
  // deduped correctly one day and showed two Cyberpunk 2077 tiles the next.
  const gog = {
    appid: '1423049311',
    source: 'GOG Galaxy',
    data: { type: 'gogOfficial', title: 'Cyberpunk 2077', gameplayDbPath: 'C:\\gog\\gameplay.db' },
  };
  const steamPhantom = {
    appid: '1091500',
    name: 'Cyberpunk 2077',
    source: 'CODEX',
    data: { type: 'file', path: 'C:\\Users\\Public\\Documents\\Steam\\CODEX\\1091500' },
  };
  const clone = (record) => JSON.parse(JSON.stringify(record));

  for (const [label, list] of [
    ['phantom first', [steamPhantom, gog]],
    ['GOG first', [gog, steamPhantom]],
  ]) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list.map(clone));
    assert.equal(merged.length, 1, `${label}: exactly one tile`);
    assert.equal(String(merged[0].appid), '1423049311', `${label}: the GOG install is the survivor`);
  }

  // Unrelated records must not be disturbed, whatever their position around the dropped one.
  const other = { appid: '367520', source: 'Goldberg', data: { type: 'file', path: 'C:\\x' } };
  const withNeighbours = achievements._internal.mergeCrossSourceDuplicates([other, steamPhantom, gog].map(clone));
  assert.deepEqual(withNeighbours.map((g) => String(g.appid)), ['367520', '1423049311']);
});

test('a GOG game keeps a genuinely installed Steam copy', () => {
  const gog = {
    appid: '1423049311',
    source: 'GOG Galaxy',
    data: { type: 'gogOfficial', title: 'Cyberpunk 2077', gameplayDbPath: 'C:\\gog\\gameplay.db' },
  };
  const steamInstalled = {
    appid: '1091500',
    name: 'Cyberpunk 2077',
    source: 'Steam',
    data: { type: 'steamAPI', gameDir: 'C:\\Jeux\\Cyberpunk 2077', userID: 'x' },
  };
  const merged = achievements._internal.mergeCrossSourceDuplicates([gog, steamInstalled]);
  assert.equal(merged.length, 2);
});

test('a GOG UniverseLAN repair dedupes a same-name Steam save phantom too, both orderings', () => {
  const universelan = {
    appid: '1423049311',
    source: 'gog',
    data: { type: 'gogUniverseLan', title: 'Cyberpunk 2077', gogAppId: '1423049311', gameDir: 'C:\\Jeux\\Cyberpunk 2077' },
  };
  const steamPhantom = {
    appid: '1091500',
    name: 'Cyberpunk 2077',
    source: 'CODEX',
    data: { type: 'file', path: 'C:\\Users\\Public\\Documents\\Steam\\CODEX\\1091500' },
  };
  const clone = (record) => JSON.parse(JSON.stringify(record));

  for (const [label, list] of [
    ['phantom first', [steamPhantom, universelan]],
    ['UniverseLAN first', [universelan, steamPhantom]],
  ]) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list.map(clone));
    assert.equal(merged.length, 1, `${label}: exactly one tile`);
    assert.equal(String(merged[0].appid), '1423049311', `${label}: the GOG install is the survivor`);
  }
});

test('consolidateDiscoveryList keeps gogOfficial as the tile identity over a UniverseLAN repair of the same GOG id, both orderings', () => {
  const gogOfficial = {
    appid: '1423049311',
    source: 'GOG Galaxy',
    name: 'Cyberpunk 2077',
    data: { type: 'gogOfficial', title: 'Cyberpunk 2077', gameplayDbPath: 'C:\\gog\\gameplay.db' },
  };
  const universelan = {
    appid: '1423049311',
    source: 'gog',
    data: { type: 'gogUniverseLan', title: 'Cyberpunk 2077', gogAppId: '1423049311', gameDir: 'C:\\Jeux\\Cyberpunk 2077' },
  };
  const clone = (record) => JSON.parse(JSON.stringify(record));

  for (const [label, list] of [
    ['UniverseLAN scanned first', [universelan, gogOfficial]],
    ['gogOfficial scanned first', [gogOfficial, universelan]],
  ]) {
    const result = achievements._internal.consolidateDiscoveryList(list.map(clone));
    assert.equal(result.length, 1, `${label}: exactly one tile`);
    assert.equal(result[0].data.type, 'gogOfficial', `${label}: gogOfficial wins the tile identity`);
    assert.equal(result[0].source, 'GOG Galaxy', `${label}: and its label, the one that says the copy is owned`);
    // The UniverseLAN-only field still rides along on the merged record's sources, so a repair
    // detail is never silently lost just because the native source won the tile.
    const sources = result[0]._sources || [];
    assert.ok(sources.some((s) => s.data.type === 'gogUniverseLan'), `${label}: the UniverseLAN source survives in _sources`);
  }
});

test('consolidateDiscoveryList keeps Galaxy as the tile over the GOG account, and the account over UniverseLAN, any order', () => {
  const galaxy = { appid: '1207658924', source: 'GOG Galaxy', name: 'UT2004', data: { type: 'gogOfficial', title: 'UT2004', gameplayDbPath: 'C:\\gog\\gameplay.db' } };
  const account = { appid: '1207658924', source: 'GOG Galaxy', name: 'UT2004', data: { type: 'gogAccount', productId: '1207658924', title: 'UT2004', path: 'C:\\aw\\cache\\gogAccount' } };
  const universelan = { appid: '1207658924', source: 'gog', data: { type: 'gogUniverseLan', title: 'UT2004', gogAppId: '1207658924', gameDir: 'C:\\Jeux\\UT2004' } };
  const clone = (record) => JSON.parse(JSON.stringify(record));
  const orders = (records) => [records, [...records].reverse(), [records[1], records[0], ...records.slice(2)]];

  for (const list of orders([galaxy, account, universelan])) {
    const result = achievements._internal.consolidateDiscoveryList(list.map(clone));
    const label = list.map((r) => r.data.type).join(' > ');
    assert.equal(result.length, 1, `${label}: one tile`);
    assert.equal(result[0].data.type, 'gogOfficial', `${label}: Galaxy's own record wins`);
    assert.deepEqual(result[0]._sources.map((s) => s.data.type).sort(), ['gogAccount', 'gogOfficial', 'gogUniverseLan'], `${label}: every source rides along`);
  }
  for (const list of [[account, universelan], [universelan, account]]) {
    const result = achievements._internal.consolidateDiscoveryList(list.map(clone));
    assert.equal(result[0].data.type, 'gogAccount', 'the account knows more than a UniverseLAN save');
  }
  // A record of another store under the same id keeps its place: the GOG ranking is between GOG records only.
  const other = { appid: '1207658924', source: 'Steam', data: { type: 'steamAPI', userID: '1' } };
  assert.equal(achievements._internal.consolidateDiscoveryList([other, account].map(clone))[0].data.type, 'steamAPI');
});

test('consolidateDiscoveryList keeps a Ubisoft game found on this PC and on the account as one tile, either order', () => {
  // As ubisoftOfficial.js builds them: the local record's path is its spool folder, the account's its cache.
  const local = { appid: 'uplay-990001', source: 'Ubisoft Connect', data: { type: 'ubisoftOfficial', uplayId: '990001', path: 'C:\\spool\\user-1', spoolFilePath: 'C:\\spool\\user-1\\990001.spool', trustedInstalled: true } };
  const account = { appid: 'uplay-990001', source: 'Ubisoft Connect', data: { type: 'ubisoftOfficial', uplayId: '990001', path: 'C:\\aw\\cache\\ubisoftAccount', spoolFilePath: null, account: true } };
  const clone = (record) => JSON.parse(JSON.stringify(record));
  for (const list of [
    [local, account],
    [account, local],
  ]) {
    const result = achievements._internal.consolidateDiscoveryList(list.map(clone));
    assert.equal(result.length, 1);
    assert.ok(result[0]._sources.some((s) => s.data.spoolFilePath), 'the local spool rides along whatever came first');
    assert.equal(result[0].data.spoolFilePath, 'C:\\spool\\user-1\\990001.spool', 'and the tile reads it');
    assert.equal(result[0].data.trustedInstalled, true);
  }
});

test('official launcher and library-name helpers are exposed for the scanner', () => {
  const os = require('node:os');
  const fs = require('node:fs');
  const path = require('node:path');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-merge-official-'));
  try {
    const dir = path.join(tmp, 'Legit Epic Game');
    fs.mkdirSync(path.join(dir, '.egstore'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'Game.exe'), Buffer.alloc(16, 1));
    assert.equal(achievements._internal.isOfficialLauncherInstall(dir), true);
    assert.equal(achievements._internal.isLibraryLikeFolderName('Jeux'), true);
    assert.equal(achievements._internal.isLibraryLikeFolderName('Desktop'), false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
    Module._load = originalLoad;
  }
});

test('an imported Xbox title merges into the local copy of the same game', () => {
  // The two ids have nothing in common - an Xbox titleId is not a Steam appid - so before this the
  // same game showed up twice: the copy installed here at 0%, and the account entry holding the
  // unlocks.
  const steam = {
    appid: '2483190',
    name: 'Forza Horizon 6',
    source: 'OnlineFix',
    data: { type: 'file', path: 'C:/saves/2483190', gameDir: 'C:/Games/Forza Horizon 6' },
  };
  const xbox = {
    appid: '2079757188',
    name: 'Forza Horizon 6',
    source: 'Xbox PC',
    data: { type: 'xboxPc', title: 'Forza Horizon 6' },
  };
  // Both ids are numeric, so the account entry could match itself: assert both arrival orders.
  for (const list of [[xbox, steam], [steam, xbox]]) {
    const ordered = achievements._internal.mergeCrossSourceDuplicates(list);
    assert.equal(ordered.length, 1);
    assert.equal(ordered[0].appid, '2483190', 'the local copy is the record kept');
  }
  const merged = achievements._internal.mergeCrossSourceDuplicates([xbox, steam]);
  const sources = merged[0]._sources || [merged[0]];
  assert.ok(
    sources.some((s) => String(s.appid) === '2079757188' && s.data.type === 'xboxPc'),
    'the Xbox entry is merged in so its unlocks feed the same tile'
  );
});

test('an imported Xbox title with no local copy stays on its own', () => {
  const xbox = {
    appid: '1717113201',
    name: 'Sea of Thieves',
    source: 'Xbox PC',
    data: { type: 'xboxPc', title: 'Sea of Thieves' },
  };
  const merged = achievements._internal.mergeCrossSourceDuplicates([xbox]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].appid, '1717113201');
});

/*
  Which record survives a merge decides what the tile launches and what Game Health repairs. Both
  records are always merged, so no unlock is ever lost either way.
*/
test('between two official stores, Steam is the record kept', () => {
  const steam = {
    appid: '2483190',
    name: 'Forza Horizon 6',
    source: 'Steam (Shirow)',
    data: { type: 'steamAPI', userID: '76561199129454711' },
  };
  const xbox = {
    appid: '2079757188',
    name: 'Forza Horizon 6',
    source: 'Xbox PC',
    data: { type: 'xboxPc', title: 'Forza Horizon 6' },
  };
  for (const list of [[xbox, steam], [steam, xbox]]) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].appid, '2483190');
  }
});

test('a game installed from Steam and from another store keeps its Steam tile', () => {
  const steam = { appid: '2483190', name: 'Forza Horizon 6', source: 'Steam', data: { type: 'steamAPI', gameDir: 'C:/Steam/Forza Horizon 6' } };
  const xbox = { appid: '2079757188', name: 'Forza Horizon 6', source: 'Xbox PC', data: { type: 'xboxPc', title: 'Forza Horizon 6', gameDir: 'C:/XboxGames/Forza Horizon 6' } };
  for (const list of [[xbox, steam], [steam, xbox]]) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list);
    assert.deepEqual(merged.map((record) => record.appid), ['2483190']);
  }
});

test('an installed copy beats the store listing of the same game', () => {
  const cracked = {
    appid: '2483190',
    name: 'Forza Horizon 6',
    source: 'OnlineFix',
    data: { type: 'file', path: 'C:/saves/2483190', gameDir: 'C:/Games/Forza Horizon 6' },
  };
  const xbox = {
    appid: '2079757188',
    name: 'Forza Horizon 6',
    source: 'Xbox PC',
    data: { type: 'xboxPc', title: 'Forza Horizon 6' },
  };
  for (const list of [[xbox, cracked], [cracked, xbox]]) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].appid, '2483190', 'the copy that can actually be launched is kept');
    const sources = merged[0]._sources || [merged[0]];
    assert.ok(sources.some((s) => s.data.type === 'xboxPc'), 'the account entry comes with it');
  }
});

test('a local record is kept even before its install folder is known', () => {
  /*
    The install folder and the executable are resolved after the merge runs, so at this point an
    installed crack is indistinguishable from a bare save folder. Judging "is it installed" on those
    fields here is what handed four installed games to their Xbox listing, taking the Play button,
    the playtime and Game Health with them.
  */
  const local = {
    appid: '2483190',
    name: 'Forza Horizon 6',
    source: 'OnlineFix',
    data: { type: 'file', path: 'C:/saves/2483190' },
  };
  const xbox = {
    appid: '2079757188',
    name: 'Forza Horizon 6',
    source: 'Xbox PC',
    data: { type: 'xboxPc', title: 'Forza Horizon 6' },
  };
  for (const list of [[xbox, local], [local, xbox]]) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].appid, '2483190');
    const sources = merged[0]._sources || [merged[0]];
    assert.ok(sources.some((s) => s.data.type === 'xboxPc'), 'the account entry is merged in, so its unlocks count');
  }
});

test('the copy the scan found installed is the one kept', () => {
  // A store listing that carries a folder and an executable is a copy on this disk, not a claim
  // about an account, so it outranks everything - including a save folder for the same game.
  const installedEpic = {
    appid: 'ns-tobacco',
    name: 'Tobacco Shop Simulator',
    source: 'epic-official',
    data: {
      type: 'epicOfficial',
      title: 'Tobacco Shop Simulator',
      gameDir: 'C:/Games/Tobacco Shop Simulator',
      exe: 'C:/Games/Tobacco Shop Simulator/game.exe',
    },
  };
  const save = {
    appid: '1878910',
    name: 'Tobacco Shop Simulator',
    source: 'Goldberg',
    data: { type: 'file', path: 'C:/saves/1878910' },
  };
  for (const list of [[installedEpic, save], [save, installedEpic]]) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].appid, 'ns-tobacco', 'the installed copy is the record kept');
    const sources = merged[0]._sources || [merged[0]];
    assert.ok(sources.some((s) => s.data.type === 'file'), 'the save is merged in, so its unlocks count');
  }
});

test('a listing that says it is not installed never displaces anything', () => {
  const ownedElsewhere = {
    appid: 'ns-owned',
    name: 'Forza Horizon 6',
    source: 'epic-official',
    data: { type: 'epicOfficial', title: 'Forza Horizon 6', installed: false },
  };
  const save = {
    appid: '2483190',
    name: 'Forza Horizon 6',
    source: 'OnlineFix',
    data: { type: 'file', path: 'C:/saves/2483190' },
  };
  for (const list of [[ownedElsewhere, save], [save, ownedElsewhere]]) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list);
    assert.equal(merged.length, 1);
    assert.equal(merged[0].appid, '2483190');
  }
});

test('a RetroAchievements game never folds into the Steam game of the same name', () => {
  const steam = { appid: '71113', name: 'Sonic the Hedgehog', source: 'Steam (Miza)', data: { type: 'steamAPI' } };
  const retro = {
    appid: 'ra-1',
    name: 'Sonic the Hedgehog',
    source: 'RetroAchievements',
    data: { type: 'retroAchievements', title: 'Sonic the Hedgehog' },
  };
  for (const list of [[retro, steam], [steam, retro]]) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list);
    assert.deepEqual(merged.map((g) => g.appid).sort(), ['71113', 'ra-1']);
  }
});

// #111: a Watchdog cache import has nothing on disk behind it and is never rendered, so an Xbox
// title folded into it disappeared with it. It yields to the listing instead, in either order.
test('an imported Xbox title is never folded into a phantom cache import', () => {
  const phantom = { appid: '638970', name: 'Yakuza 0 for Windows 10', source: 'Achievement Watcher : Watchdog', data: { type: 'cached' } };
  const xbox = {
    appid: '1144039928',
    name: 'Yakuza 0 for Windows 10',
    source: 'Xbox PC',
    data: { type: 'xboxPc', title: 'Yakuza 0 for Windows 10' },
  };
  for (const list of [[phantom, xbox], [xbox, phantom]]) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list);
    assert.deepEqual(merged.map((g) => g.appid), ['1144039928']);
    assert.equal(merged[0].data.type, 'xboxPc', 'the listing keeps its own reader');
  }
});

test('a cache import backed by a save folder still keeps the tile, as before', () => {
  const cachedWithSave = { appid: '638970', name: 'Yakuza 0 for Windows 10', source: 'Watchdog', data: { type: 'cached', path: 'C:/saves/638970' } };
  const xbox = { appid: '1144039928', name: 'Yakuza 0 for Windows 10', source: 'Xbox PC', data: { type: 'xboxPc', title: 'Yakuza 0 for Windows 10' } };
  for (const list of [[cachedWithSave, xbox], [xbox, cachedWithSave]]) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list);
    assert.deepEqual(merged.map((g) => g.appid), ['638970']);
  }
});

/*
  Issue #111. A scan reuses the discovery list of the previous one, and the merge used to write into
  those records: the Steam entry kept the Xbox listing's name ("Yakuza 3 Remastered for Windows 10"),
  so the next scan matched Yakuza 0 against that borrowed name and the game vanished into it.
*/
function yakuzaList() {
  return [
    { appid: '1088710', source: 'Steam', data: { type: 'steamAPI' } },
    { appid: '2092055351', name: 'Yakuza 3 Remastered for Windows 10', source: 'Xbox PC', data: { type: 'xboxPc', title: 'Yakuza 3 Remastered for Windows 10' } },
    { appid: '1917938753', name: 'Yakuza 0 for Windows 10', source: 'Xbox PC', data: { type: 'xboxPc', title: 'Yakuza 0 for Windows 10' } },
  ];
}

test('the cross-source merge leaves the records it was given untouched', () => {
  const list = yakuzaList();
  list[0].name = 'Yakuza 3 Remastered';
  const before = JSON.parse(JSON.stringify(list));
  achievements._internal.mergeCrossSourceDuplicates(list);
  assert.deepEqual(list, before);
});

test('a reused discovery list merges the same way on every scan', () => {
  const list = yakuzaList();
  list[0].name = 'Yakuza 3 Remastered';
  for (let scan = 1; scan <= 3; scan++) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list);
    assert.deepEqual(merged.map((g) => g.appid), ['1088710', '1917938753'], `scan ${scan}`);
    assert.equal(merged[0].name, 'Yakuza 3 Remastered');
  }
});

test('an account listing folds only into the same title, not into a remaster of it', () => {
  const steam = { appid: '911400', name: "Assassin's Creed III Remastered", source: 'Steam', data: { type: 'steamAPI' } };
  const xbox = { appid: '1234567', name: "Assassin's Creed III", source: 'Xbox PC', data: { type: 'xboxPc', title: "Assassin's Creed III" } };
  for (const list of [[steam, xbox], [xbox, steam]]) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list);
    assert.deepEqual(merged.map((g) => g.appid).sort(), ['1234567', '911400']);
  }
});

test('a cached discovery list is handed out as a copy', () => {
  const cached = yakuzaList();
  cached[0]._sources = [{ appid: '1088710', data: { type: 'steamAPI' } }];
  const copy = achievements._internal.copyDiscoveryList(cached);
  copy[0].name = 'changed';
  copy[0].data.title = 'changed';
  copy[0]._sources.push({ appid: 'x' });
  assert.equal(cached[0].name, undefined);
  assert.equal(cached[0].data.title, undefined);
  assert.equal(cached[0]._sources.length, 1);
});

// A listing often names the edition it sold and Steam the bare game. The two are still one game,
// however much longer one name is than the other.
test('an account listing named after its edition folds into the bare Steam title', () => {
  const pairs = [
    ['870780', 'Control', 'Control Ultimate Edition'],
    ['377160', 'Fallout 4', 'Fallout 4: Game of the Year Edition'],
    ['1172620', 'Sea of Thieves 2024 Edition', 'Sea of Thieves'],
  ];
  for (const [appid, steamName, title] of pairs) {
    const steam = { appid, name: steamName, source: 'Steam', data: { type: 'steamAPI' } };
    const xbox = { appid: '99' + appid, name: title, source: 'Xbox PC', data: { type: 'xboxPc', title } };
    for (const list of [[steam, xbox], [xbox, steam]]) {
      const merged = achievements._internal.mergeCrossSourceDuplicates(list);
      assert.deepEqual(merged.map((g) => g.appid), [appid], title);
    }
  }
});

test('a bracketed year tells a remake from its original, and two equal candidates take neither', () => {
  const remake = { appid: '1693980', name: 'Dead Space', source: 'Steam', data: { type: 'steamAPI' } };
  const original = { appid: '17470', name: 'Dead Space (2008)', source: 'Steam', data: { type: 'steamAPI' } };
  const xbox = { appid: '2041234', name: 'Dead Space', source: 'Xbox PC', data: { type: 'xboxPc', title: 'Dead Space' } };
  for (const list of [[original, xbox, remake], [remake, xbox, original]]) {
    const merged = achievements._internal.mergeCrossSourceDuplicates(list);
    assert.deepEqual(merged.map((g) => g.appid).sort(), ['1693980', '17470']);
    assert.ok(merged.find((g) => g.appid === '1693980')._sources.some((s) => s.appid === '2041234'), 'the listing joins the remake');
  }

  const twins = [
    { appid: '1', name: 'Hades', source: 'Steam', data: { type: 'steamAPI' } },
    { appid: '2', name: 'HADES', source: 'Steam', data: { type: 'file', path: 'C:/saves/2' } },
    { appid: '3', name: 'Hades', source: 'Xbox PC', data: { type: 'xboxPc', title: 'Hades' } },
  ];
  assert.equal(achievements._internal.mergeCrossSourceDuplicates(twins).length, 3, 'two equal candidates are ambiguous');
});

/*
  An EA game bought on Steam and launched through the EA app is found twice: by Steam under its appid
  and by the EA source under EA's own masterTitleId. One tile, Steam's, in either discovery order.
*/
const steamCopyOfEaGame = () => ({
  appid: '1237950',
  name: 'STAR WARS Battlefront II',
  source: 'Steam',
  data: { type: 'steamAPI', gameDir: 'D:\\SteamLibrary\\steamapps\\common\\STAR WARS Battlefront II' },
});
const eaRecord = (extra = {}) => ({
  appid: '193864',
  name: 'STAR WARS Battlefront II',
  source: 'ea',
  ...extra,
  data: { type: 'ea', achievementSet: '1_193864_1', gameDir: 'D:\\SteamLibrary\\steamapps\\common\\STAR WARS Battlefront II' },
});

for (const order of ['EA first', 'Steam first']) {
  test(`an EA game owned on Steam folds into the Steam tile by its install folder (${order})`, () => {
    const records = [eaRecord({ steamappid: '1237950' }), steamCopyOfEaGame()];
    const merged = achievements._internal.mergeCrossSourceDuplicates(order === 'EA first' ? records : records.toReversed());

    assert.equal(merged.length, 1);
    assert.equal(merged[0].appid, '1237950');
    assert.equal(merged[0].data.type, 'steamAPI');
    assert.ok(merged[0]._sources.some((s) => s.data.type === 'ea' && s.appid === '193864'));
  });

  test(`an EA game folds into a Steam record of the same title (${order})`, () => {
    const steamSave = { appid: '1237950', name: 'STAR WARS Battlefront II', source: 'Goldberg', data: { type: 'file', path: 'C:\\saves\\1237950' } };
    const records = [eaRecord(), steamSave];
    const merged = achievements._internal.mergeCrossSourceDuplicates(order === 'EA first' ? records : records.toReversed());

    assert.equal(merged.length, 1);
    assert.equal(merged[0].appid, '1237950');
  });
}

test('an EA masterTitleId is never taken for a Steam appid by another source', () => {
  const xbox = { appid: '9999', source: 'Xbox', data: { type: 'xboxPc', title: 'STAR WARS Battlefront II' } };
  const merged = achievements._internal.mergeCrossSourceDuplicates([eaRecord(), xbox]);

  assert.equal(merged.length, 2);
});

/*
  An Xbox 360 titleId is hex, and EA's are often digits only (45410869): read as a Steam appid it
  pulled the EA app's Dead Space remake into the Xbox 360 Dead Space tile.
*/
const x360Records = [
  { appid: '45410869', name: 'Dead Space', source: 'Xenia Emulator', data: { type: 'xenia', path: 'C:\\xenia\\45410869.gpd' } },
  { appid: '45410869', name: 'Dead Space', source: 'Xbox 360', data: { type: 'x360profile', path: 'C:\\x360\\45410869.gpd', titleId: '45410869' } },
];
for (const x360 of x360Records) {
  for (const order of ['EA first', 'Xbox 360 first']) {
    test(`an EA game never folds into an Xbox 360 game whose titleId is all digits (${x360.data.type}, ${order})`, () => {
      const ea = { appid: '196716', name: 'Dead Space', source: 'ea', data: { type: 'ea', achievementSet: '1_196716_1' } };
      const records = order === 'EA first' ? [ea, x360] : [x360, ea];
      const merged = achievements._internal.mergeCrossSourceDuplicates(records);

      assert.equal(merged.length, 2);
      assert.deepEqual(merged.map((g) => g.data.type).sort(), ['ea', x360.data.type].sort());
    });
  }

  test(`an Xbox PC account entry never folds into an Xbox 360 game of the same name (${x360.data.type})`, () => {
    const xbox = { appid: '1820063577', source: 'Xbox', data: { type: 'xboxPc', title: 'Dead Space' } };
    const merged = achievements._internal.mergeCrossSourceDuplicates([xbox, x360]);

    assert.equal(merged.length, 2);
  });
}

for (const order of ['GOG copy first', 'account first']) {
  test(`an account entry of a game whose Steam save joined its GOG copy joins that copy too (${order})`, () => {
    const gameDir = 'C:\\Games\\Hollow Knight';
    const gog = { appid: 'gog-1308320804', source: 'GOG', data: { type: 'gogUniverseLan', inPlace: true, gameDir } };
    const save = { appid: '367520', name: 'Hollow Knight', source: 'GBE Fork', data: { type: 'file', path: 'C:\\Saves\\367520', gameDir } };
    const epic = { appid: 'epicns', source: 'Epic Games', data: { type: 'epicOfficial', title: 'Hollow Knight' } };
    const merged = achievements._internal.mergeCrossSourceDuplicates(order === 'GOG copy first' ? [gog, save, epic] : [epic, save, gog]);

    const sources = merged.flatMap((g) => (g._sources || [g]).map((record) => record.data.type));
    assert.deepEqual(sources.sort(), ['epicOfficial', 'file', 'gogUniverseLan']);
  });
}

/*
  A Steam-emulator save given up to another card stayed a merge target: the account entries matched
  to it afterwards vanished with it, unlocks and all, depending on the order of the list.
*/
const cyberpunk = (type, appid, data = {}) => ({ appid, source: type, data: { type, title: 'Cyberpunk 2077', ...data } });
const cyberpunkSave = () => ({ appid: '1091500', name: 'Cyberpunk 2077', source: 'CODEX', data: { type: 'file', path: 'C:\\Saves\\1091500' } });
const cyberpunkEa = () => ({ appid: '555', name: 'Cyberpunk 2077', source: 'ea', data: { type: 'ea', achievementSet: '1_555_1' } });
const installedEpic = () => cyberpunk('epicOfficial', 'epicns', { gameDir: 'D:\\Epic\\Cyberpunk 2077' });
for (const [label, records] of [
  ['an Xbox account entry beside an installed Epic copy', [installedEpic(), cyberpunkSave(), cyberpunk('xboxPc', '1820063577')]],
  ['an EA app game beside an installed Epic copy', [installedEpic(), cyberpunkSave(), cyberpunkEa()]],
  ['an Epic account entry beside a GOG copy', [cyberpunk('gogOfficial', '1423049311'), cyberpunkSave(), cyberpunk('epicOfficial', 'epicns')]],
  ['an EA app game beside a GOG copy', [cyberpunk('gogOfficial', '1423049311'), cyberpunkSave(), cyberpunkEa()]],
]) {
  for (const order of ['as listed', 'reversed']) {
    test(`${label} and a Steam save keeps its unlocks in the library (${order})`, () => {
      const list = order === 'reversed' ? records.toReversed() : records;
      const merged = achievements._internal.mergeCrossSourceDuplicates(list);

      const types = merged.flatMap((g) => (g._sources || [g]).map((record) => record.data.type));
      for (const record of records) assert.ok(types.includes(record.data.type), record.data.type);
    });
  }
}

test('an EA record read for a Steam tile has its unlocks moved onto the Steam schema', async () => {
  const ea = require('../../app/parser/ea.js');
  const original = ea.unlocksForSchema;
  let asked = null;
  ea.unlocksForSchema = async (record, list) => {
    asked = { record, list };
    return { ACH_FIRST: { earned: true, earned_time: 1, name: 'ACH_FIRST' } };
  };
  try {
    const game = { appid: '1237950', achievement: { list: [{ name: 'ACH_FIRST', displayName: 'First' }] } };
    const option = { achievement: { lang: 'english' } };
    const unlocks = await achievements._internal.readRecordUnlocks('steamAPI', eaRecord(), game, option, {});

    assert.deepEqual(Object.keys(unlocks), ['ACH_FIRST']);
    assert.equal(asked.list, game.achievement.list);
  } finally {
    ea.unlocksForSchema = original;
  }
});

// An account numbers or names its achievements its own way, whatever the card it joined is read from.
for (const cardType of ['reg', 'steamAPI', 'file']) {
  test(`EA and Epic account unlocks move onto the Steam schema of a ${cardType} card`, async () => {
    const accounts = [
      { parser: require('../../app/parser/ea.js'), record: eaRecord() },
      { parser: require('../../app/parser/epicOfficial.js'), record: { appid: 'epicns', source: 'Epic Games', data: { type: 'epicOfficial', title: 'STAR WARS Battlefront II' } } },
    ];
    const game = { appid: '1237950', achievement: { list: [{ name: 'ACH_FIRST', displayName: 'First' }] } };
    for (const { parser, record } of accounts) {
      const original = parser.unlocksForSchema;
      parser.unlocksForSchema = async () => ({ ACH_FIRST: { earned: true, earned_time: 1, name: 'ACH_FIRST' } });
      try {
        const unlocks = await achievements._internal.readRecordUnlocks(cardType, record, game, { achievement: { lang: 'english' } }, {});
        assert.deepEqual(Object.keys(unlocks), ['ACH_FIRST'], record.data.type);
      } finally {
        parser.unlocksForSchema = original;
      }
    }
  });
}
