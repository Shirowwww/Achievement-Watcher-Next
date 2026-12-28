'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ui = require('../../app/util/overlayUi.js');

test('overlayUi helpers', async () => {
  // HTML escaping keeps game-provided text from injecting markup into the overlay.
  assert.equal(ui.escapeHtml(`<b>"x" & 'y'</b>`), '&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;');
  assert.equal(ui.escapeHtml(null), '');
  assert.equal(ui.escapeHtml(0), '0');

  assert.equal(ui.safeLocalizedText('  Hello  ', 'french', 'Hidden'), 'Hello');
  assert.equal(ui.safeLocalizedText({ french: 'Bonjour', english: 'Hello' }, 'french', 'Hidden'), 'Bonjour');
  assert.equal(ui.safeLocalizedText({ english: 'Hello' }, 'french', 'Hidden'), 'Hello');
  assert.equal(ui.safeLocalizedText(null, 'french', 'Hidden'), 'Hidden');
  assert.equal(ui.safeLocalizedText(42, 'french', 'Hidden'), 'Hidden');

  // App locale ids map to BCP-47 tags for Intl date formatting.
  assert.equal(ui.toBcp47('french'), 'fr-FR');
  assert.equal(ui.toBcp47('brazilian'), 'pt-BR');
  assert.equal(ui.toBcp47('schinese'), 'zh-CN');

  assert.equal(ui.formatTimestamp(0, 'english', 'N/A'), 'N/A');
  assert.match(ui.formatTimestamp(1700000000, 'english', 'N/A'), /2023/);
  assert.equal(ui.formatTimestamp('garbage', 'english', 'N/A'), 'N/A');

  // Progress is only shown when meaningful: a MaxProgress without CurProgress on a
  // locked row is a schema artifact and must not render a misleading "0 / 1".
  assert.deepEqual(ui.progressInfo({}), { hasProgress: false, current: 0, max: 0, percent: 0 });
  assert.deepEqual(ui.progressInfo({ MaxProgress: 1 }), { hasProgress: false, current: 0, max: 1, percent: 0 });
  // A max of 1 is the locked/unlocked state, never a counter, whatever the row claims alongside it.
  // Schemas shipped with min_val and max_val both at 1 make the emulator write 1/1 on rows that were
  // never earned; those must not read as a completed bar here when the list view already refuses them.
  assert.deepEqual(ui.progressInfo({ MaxProgress: 1, CurProgress: 1 }), { hasProgress: false, current: 0, max: 1, percent: 0 });
  assert.deepEqual(ui.progressInfo({ MaxProgress: 1, CurProgress: 0, Achieved: true }), { hasProgress: false, current: 0, max: 1, percent: 0 });
  assert.deepEqual(ui.progressInfo({ MaxProgress: 10, CurProgress: 3 }), { hasProgress: true, current: 3, max: 10, percent: 30 });
  assert.deepEqual(ui.progressInfo({ MaxProgress: 10, CurProgress: 3, Achieved: true }), { hasProgress: true, current: 10, max: 10, percent: 100 });
  assert.deepEqual(ui.progressInfo({ MaxProgress: 5, CurProgress: 99 }), { hasProgress: true, current: 5, max: 5, percent: 100 });

  assert.equal(ui.rarityPercent({ rarityPercent: 12.5 }), 12.5);
  assert.equal(ui.rarityPercent({ globalPercent: '6,2' }), 6.2);
  assert.equal(ui.rarityPercent({ rarity: { percent: 3 } }), 3);
  assert.equal(ui.rarityPercent({ rarity: 88 }), 88);
  assert.equal(ui.rarityPercent({}), null);
  assert.equal(ui.rarityPercent({ rarity: '' }), null);
  assert.equal(ui.rarityPercent({ rarityPercent: 250 }), 100);
  assert.equal(ui.rarityPercent({}), null);

  // Rarity tiers: shared with the main window - gold ≤5%, silver ≤10%, bronze ≤15%, nothing above.
  assert.equal(ui.rarityTier(0), 'gold');
  assert.equal(ui.rarityTier(5), 'gold');
  assert.equal(ui.rarityTier(5.1), 'silver');
  assert.equal(ui.rarityTier(10), 'silver');
  assert.equal(ui.rarityTier(10.1), 'bronze');
  assert.equal(ui.rarityTier(15), 'bronze');
  assert.equal(ui.rarityTier(15.1), null);
  assert.equal(ui.rarityTier(88), null);
  assert.equal(ui.rarityTier(null), null);
  assert.equal(ui.rarityTier('garbage'), null);

  // Sorting: status first when active, then localized title.
  const list = [
    { name: 'b', displayName: 'Zeta', Achieved: true },
    { name: 'a', displayName: 'Alpha', Achieved: false },
    { name: 'c', displayName: 'Beta', Achieved: true },
  ];
  assert.deepEqual(
    ui.sortAchievements(list, { status: -1, achievement: null }, (a) => a.displayName).map((a) => a.name),
    ['b', 'c', 'a']
  );
  assert.deepEqual(
    ui.sortAchievements(list, { status: null, achievement: 1 }, (a) => a.displayName).map((a) => a.name),
    ['a', 'c', 'b']
  );
  assert.deepEqual(
    ui.sortAchievements(list, { status: 1, achievement: 1 }, (a) => a.displayName).map((a) => a.name),
    ['a', 'c', 'b']
  );

  const stats = ui.buildStats([
    { Achieved: true },
    { Achieved: false },
    { Achieved: false, MaxProgress: 10, CurProgress: 4 },
    { Achieved: false, MaxProgress: 1 },
  ]);
  assert.deepEqual(stats, { total: 4, unlocked: 1, locked: 3, progress: 1, percent: 25 });
  assert.deepEqual(ui.buildStats([]), { total: 0, unlocked: 0, locked: 0, progress: 0, percent: 0 });
});

test('a row wears its own trophy grade before its unlock rate', () => {
  const rare = { mode: 'rare' };
  assert.deepEqual(ui.rowTier({ type: 'G' }, null, rare), { own: true, tier: 'gold' });
  assert.deepEqual(ui.rowTier({ type: 'B' }, 2, { mode: 'trophy' }), { own: true, tier: 'bronze' });
  assert.deepEqual(ui.rowTier({ type: 'progression' }, 3, rare), { own: false, tier: 'gold' });
  assert.deepEqual(ui.rowTier({}, 60, rare), { own: false, tier: 'common' });
  assert.deepEqual(ui.rowTier({}, null, rare), { own: false, tier: null });
  assert.deepEqual(ui.rowTier({}, null, { mode: 'trophy' }), { own: false, tier: 'bronze' });
});

test('the right stick scrolls the list the overlay page really has', () => {
  const app = path.join(__dirname, '../../app');
  const main = fs.readFileSync(path.join(app, 'electron/init.js'), 'utf8');
  const start = main.indexOf('function scrollOverlayPage(');
  const target = /querySelector\('#([\w-]+)'\)/.exec(main.slice(start, main.indexOf('\n}', start)));
  assert.ok(target, 'the scroll aims at an element by its id');
  assert.match(fs.readFileSync(path.join(app, 'view/overlay.html'), 'utf8'), new RegExp(`class="overlay-body" id="${target[1]}"`));
});
