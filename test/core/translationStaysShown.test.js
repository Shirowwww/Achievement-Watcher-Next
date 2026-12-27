'use strict';

/*
  A machine translation is only ever shown: what a repair writes into the emulator's files, what the
  platinum rule reads and what the unlock rates are matched by stay the game's own texts.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { rendererSource, appDir } = require('../helpers/rendererSource.js');

const machineTranslation = require(path.join(appDir, 'util', 'machineTranslation.js'));
const platinumLike = require(path.join(appDir, 'util', 'platinumLike.js'));

const source = rendererSource();
const take = (name) => source.match(new RegExp(`^(?:async )?function ${name}\\([\\s\\S]*?^}`, 'm'))[0];

const own = () => [
  { name: 'ACH_ALL', displayName: 'Perfect Run', description: 'Obtain all achievements' },
  { name: 'ACH_ONE', displayName: 'First Blood', description: 'Win a match' },
];

function translatedGame() {
  const list = own();
  const texts = {
    'Obtain all achievements': { text: 'Obtenir toutes les réalisations', by: 'local' },
    'Perfect Run': { text: 'Course parfaite', by: 'local' },
    'Win a match': { text: 'Gagner un match', by: 'local' },
    'First Blood': { text: 'Premier sang', by: 'local' },
  };
  assert.equal(machineTranslation.applyToList(list, texts, { names: true }), 2);
  return { appid: '10', name: 'Test', achievement: { total: 2, list } };
}

function page(names, globals) {
  const context = vm.createContext({ machineTranslation, platinumLike, console, ...globals });
  vm.runInContext(names.map(take).join('\n'), context);
  return context;
}

const textsOf = (list) => JSON.parse(JSON.stringify(list.map(({ name, displayName, description }) => ({ name, displayName, description }))));

test('the game keeps its own platinum once its texts are translated', () => {
  const context = page(['inOwnTexts', 'ownPlatinumName'], {
    ownPlatinumNames: new WeakMap(),
    cachedEnglishList: () => null,
    app: { config: { achievement: { lang: 'french' } } },
  });
  assert.equal(context.ownPlatinumName(translatedGame(), { readEnglish: true }), 'ACH_ALL');
});

test('unlock rates are asked for with the texts the rate sites know', async () => {
  let asked = null;
  const context = page(['inOwnTexts', 'fetchTrophyRates'], {
    ipcRenderer: {},
    rarityCache: { getRarityEntries: async (cacheId, from, options) => ((asked = options.achievements), []) },
  });
  await context.fetchTrophyRates(translatedGame(), { kind: 'emulator', source: 'RPCS3 Emulator', cacheId: '10' });
  assert.deepEqual(textsOf(asked), own());
  const painted = source.slice(source.indexOf('const rarityContext = resolveGameRarityContext(game);'), source.indexOf('showGameOverview(self, game);'));
  assert.doesNotMatch(painted, /getGlobalStat\([^)]*game\.achievement\.list/, 'the game page asks the same way');
});

test('a repair writes the game\'s own texts, not the translated ones', async () => {
  let written = null;
  const context = page(['inOwnTexts', 'ghWritableAppid', 'ghDiagnosedGoldberg', 'ghRewriteAchievementSchema'], {
    path,
    app: { config: { achievement: { lang: 'french' } } },
    ghUsesGenerator: () => false,
    gameHealth: { ACTION: { REPAIR_DATA: 'repair-data' } },
    gameHealthRepair: { planSchemaRewrite: () => ({ target: 'C:/g/steam_settings' }), rewriteAchievementSchema: async ({ schema }) => (written = schema) },
    t: (key, text) => text,
    steamParser: { refreshListBeforeWrite: async () => 0 },
    schemaLanguage: { get: () => null },
    ghSchemaReference: { load: async () => ({ progress: [], stats: [] }) },
    getUserDataPath: () => '',
    healthToolCaches: { toolCacheDir: () => '' },
    debug: { log() {} },
    repairJournal: { gbeRoots: () => [] },
    journaledRepair: async (appid, action, roots, run) => run(),
    ghSchemaFiles: {},
    ghIconDownloader: () => null,
  });
  await context.ghRewriteAchievementSchema('10', translatedGame(), { report: { technical: { goldberg: {} } }, bulk: true });
  assert.deepEqual(textsOf(written.achievement.list), own());
});

test('every other writer of the emulator list is given the own texts too', () => {
  const read = (file) => fs.readFileSync(path.join(appDir, file), 'utf8');
  for (const [file, call] of [
    ['app.js', 'goldberg.repair({'],
    ['ui/gameHealthPanel.js', 'gameHealthRepair.switchToSupportedRuntime({'],
  ]) {
    const text = read(file);
    assert.match(text.slice(text.indexOf(call), text.indexOf(call) + 400), /schema: inOwnTexts\(game\),/, `${file}: ${call}`);
  }
  const generate = read('app.js').slice(read('app.js').indexOf("t('choose-where-to-generate-achievements-json'"));
  assert.match(generate.slice(0, generate.indexOf('request.download(')), /const achievements = inOwnTexts\(gameList\.find\(.*\)\)\.achievement\.list;/);
  const fixAll = read('app.js').slice(read('app.js').indexOf("$('#fix-all-games').on('click'"));
  assert.match(fixAll.slice(0, fixAll.indexOf('autoApplyEmulatorFix(')), /game\.achievement\.list\.map\(\(a\) => \(\{ \.\.\.machineTranslation\.sourceTextsOf\(a\) \}\)\)/);
});
