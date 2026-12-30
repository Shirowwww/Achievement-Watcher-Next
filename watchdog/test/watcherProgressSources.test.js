'use strict';

/*
  A game's own files are written again with a counter further along: every source that has counters
  shows it once, with the words of its list, and what it held when watching began stays quiet. Each
  watcher runs whole (start, real files, real folder watch), on synthetic saves.
*/

require('../../test/helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../../test/helpers/tempDir');
const { shortDelays } = require('../../test/helpers/shortDelays.js');

const temp = makeTempDir('aw-progress-sources-');
process.env.AW_USER_DATA = path.join(temp, 'userData');
process.env.APPDATA = path.join(temp, 'Roaming');
process.env.LOCALAPPDATA = path.join(temp, 'Local');
process.env.HOME = path.join(temp, 'home');
process.env.XDG_DATA_HOME = process.env.APPDATA;
delete process.env.WINEPREFIX;
test.after(shortDelays({ 200: 20, 120: 20, 1500: 100 }));

const switchEmuLists = require('../../app/parser/switchEmuLists.js');
const switchSaves = require('../../test/helpers/switchEmu.js');
const trophynx = require('../../test/helpers/trophynx.js');
const meritline = require('../../app/parser/meritline.js');
const { createProgressNotify } = require('../util/watcherProgress.js');

const CARD_GAME = '01007EF00011E000';
const EA_SET = '196716_1234567_50844';
const card = path.join(temp, 'card');
const cardData = path.join(card, 'switch', 'TrophyNX');
const ryujinx = path.join(process.env.APPDATA, 'Ryujinx');
const windowsOnly = process.platform === 'win32' ? false : 'Windows-only';

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

const writeEa = (progress) =>
  write(
    path.join(process.env.LOCALAPPDATA, 'Electronic Arts', 'EA Desktop', 'Logs', 'EADesktopVerbose.log'),
    `Launched game details: titleName[Game] offerId[Origin.OFR.50.0001234] masterTitleId[1234567]
<AchievementSet Name="${EA_SET}" GameName="Game"><Achievement Id="7" Name="Collector" Description="Find 40 parts" Count="0" Progress="${progress}" Total="40" ImageId="achieve:${EA_SET}-7"/></AchievementSet>\n`
  );

const SOURCES = [
  {
    watcher: 'switchEmuWatch',
    before: async () => {
      switchSaves.ryujinx(ryujinx, [{ titleId: switchSaves.HOLLOW, saveId: 1 }]);
      await switchEmuLists.refresh({ fetchImpl: switchSaves.fakeFetch(switchSaves.publish([switchSaves.hollowList()])) });
    },
    save: (grubs) => write(path.join(switchSaves.ryujinxSaveDir(ryujinx, 1), 'user1.dat'), switchSaves.hollowSave({ grub1: grubs > 0, grub2: grubs > 1 })),
    from: 1,
    to: 2,
    shown: [`switch-${switchSaves.HOLLOW}`, 'Hollow Knight', 'grubs_10', 'Grub Friend', { current: 2, max: 3 }],
  },
  {
    watcher: 'trophynxWatch',
    before: () => {
      trophynx.writeStore(cardData, {});
      trophynx.writeSnapshot(cardData, CARD_GAME, 'Breath of the Wild', [
        { id: 'koroks', name: 'Seed Hunter', desc: 'Find 90 seeds', progress: true, target: 90 },
        { id: 'slate', name: 'Sheikah Slate' },
      ]);
    },
    save: (seeds) => write(path.join(cardData, 'overlay', `${CARD_GAME}.live.json`), JSON.stringify({ koroks: seeds, slate: 0 })),
    from: 12,
    to: 13,
    shown: [`switch-${CARD_GAME}`, 'Breath of the Wild', 'koroks', 'Seed Hunter', { current: 13, max: 90 }],
  },
  {
    watcher: 'recompPortsWatch',
    save: (bugs) => write(path.join(process.env.APPDATA, 'TwilitRealm', 'Dusklight', 'achievements.json'), JSON.stringify({ princess_of_bugs: { progress: bugs, unlocked: false } })),
    from: 5,
    to: 6,
    shown: ['pcports-dusklight', undefined, 'princess_of_bugs', 'The Princess of Bugs', { current: 6, max: 24 }],
  },
  {
    watcher: 'meritlineWatch',
    save: (percent) => write(meritline.stateFiles()[0], `# id percent unlocked_unix\n14 ${percent} 0\n`),
    from: 74,
    to: 80,
    shown: ['meritline-gta6', 'Grand Theft Auto VI', '14', 'Stunt enthusiasts', { current: 80, max: 100 }],
  },
  {
    watcher: 'eaWatch',
    skip: windowsOnly,
    save: writeEa,
    from: 3,
    to: 9,
    shown: ['1234567', 'Game', '7', 'Collector', { current: 9, max: 40 }],
  },
];

function context() {
  const popups = [];
  const unlocks = [];
  const reports = [];
  const options = {
    achievement: { lang: 'english' },
    achievement_source: {},
    notification: { notify: true, notifyOnProgress: true, progressStep: 0, rumble: false },
    notification_transport: { mode: 'toast' },
    notification_toast: { customToastAudio: '0' },
  };
  return {
    popups,
    unlocks,
    reports,
    options,
    notify: async (payload) => unlocks.push(payload.achievementName),
    notifyProgress: createProgressNotify(async (payload) => popups.push(payload), {
      getOptions: () => options,
      getToastId: () => '',
      report: (game, name, current, max) => reports.push([game.appid, name, current, max]),
      isMuted: () => false,
    }),
  };
}

const settle = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(condition, ms = 8000) {
  const end = performance.now() + ms;
  while (!condition() && performance.now() < end) await settle(20);
}

test.before(() => write(path.join(process.env.AW_USER_DATA, 'cfg', 'userdir.db'), JSON.stringify([{ path: card, enabled: true }])));

for (const { watcher: name, skip = false, before = () => {}, save, from, to, shown } of SOURCES) {
  test(`${name}: a counter that moved while watching is shown once`, { skip }, async (t) => {
    await before();
    save(from);
    const watcher = require(`../console/${name}.js`);
    const ctx = context();
    t.after(() => watcher.stop());
    await watcher.start(ctx);
    await settle(300);
    save(from);
    await settle(300);
    assert.deepEqual([ctx.popups, ctx.reports], [[], []], 'what it held at the start is no news');

    save(to);
    await waitFor(() => ctx.popups.length > 0);
    await settle(200);
    assert.deepEqual(
      ctx.popups.map((p) => [p.appid, shown[1] && p.gameDisplayName, p.achievementName, p.achievementDisplayName, p.progress]),
      [shown]
    );
    assert.deepEqual(ctx.reports, [[shown[0], shown[2], to, shown[4].max]]);
    assert.deepEqual(ctx.unlocks, [], 'a counter is not an unlock');
  });
}
