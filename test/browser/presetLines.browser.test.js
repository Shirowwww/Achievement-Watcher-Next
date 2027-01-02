'use strict';

// A card line with words of its own, and the box a line or an added text draws behind itself, as
// the popup shows them: the engine fills the words, the stylesheet draws the box.

const assert = require('node:assert/strict');
const path = require('node:path');
const { test } = require('node:test');
const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');

const appDir = path.join(__dirname, '..', '..', 'app');
const generator = require(path.join(appDir, 'util', 'customPreset.js'));

const artwork = require(path.join(appDir, 'electron', 'notificationArtwork.js'));
const presetWords = require(path.join(appDir, 'util', 'presetWords.js'));

const PAYLOAD = { displayName: 'Hello world', description: 'Beat the game', scale: 1, notificationType: 'achievement', rarityPercent: 4.2, gameName: 'Halo', level: 178, rank: 'Gold II', xp: 90 };

const OPTIONS = {
  showRarity: true,
  showGameName: true,
  canvas: {
    style: {
      title: { text: 'New: {title} ({rarity})' },
      detail: { text: '{tier} - {detail} +{xp}' },
      rarity: { fillMode: 'none', stroke: 2, strokeColor: 'accent', radius: 0, pad: 4 },
    },
    words: { gold: 'Gold' },
    items: [
      { kind: 'text', text: '{game}', x: 200, y: 4, w: 120, h: 20, fillMode: 'solid', fill: '#112233', radius: 6, pad: 3 },
      { kind: 'text', text: '{rarity}', x: 200, y: 40, w: 60, h: 20, stroke: 2 },
      { kind: 'text', text: 'Level {level} {rank} (+{xp})', x: 200, y: 70, w: 120, h: 20 },
      { kind: 'text', text: '{level}', x: 200, y: 100, w: 60, h: 20 },
      { kind: 'text', text: '{unlocked}/{total} {dlc}', x: 200, y: 120, w: 60, h: 20 },
      { kind: 'art', pic: 'logo', x: 0, y: 0, w: 40, h: 20 },
      { kind: 'art', pic: 'cover', x: 0, y: 0, w: 40, h: 60 },
    ],
  },
};

test('a line says its own words and a box is drawn behind a line or a text', { concurrency: 1, timeout: 120000 }, async (t) => {
  const { browser, userDataDir, failures } = await launchBrowser();
  if (!browser) {
    t.skip(skipReason(failures));
    return;
  }
  try {
    const page = await browser.newPage();
    const box = generator.presetBoxSize(OPTIONS);
    await page.setViewport({ width: box.width, height: box.height });
    await page.setContent(generator.buildPresetPreviewHtml(OPTIONS), { waitUntil: 'load' });
    const seen = await page.evaluate((payload) => {
      window.awPreviewApply(payload);
      const detail = document.querySelector('.detail');
      const rarity = getComputedStyle(document.querySelector('.rarity'));
      const item = getComputedStyle(document.querySelector('.aw-canvas > [data-kind="text"]'));
      return {
        title: document.querySelector('.title').textContent,
        detail: detail.textContent,
        tier: getComputedStyle(detail.querySelector('[data-tok="tier"]'), '::after').content,
        rarityRing: rarity.boxShadow,
        rarityBorder: `${rarity.borderTopWidth} ${rarity.borderTopStyle}`,
        rarityRadius: rarity.borderTopLeftRadius,
        itemBack: item.backgroundColor,
        itemPad: item.paddingLeft,
        level: document.querySelectorAll('.aw-canvas > [data-kind="text"]')[2].textContent,
      };
    }, PAYLOAD);
    assert.equal(seen.title, 'New: Hello world (4.2%)');
    assert.equal(seen.detail, ' - Beat the game +90', 'the {tier} span holds no text of its own');
    assert.equal(seen.level, 'Level 178 Gold II (+90)');
    assert.equal(seen.tier, '"Gold"', 'a gold unlock reads its tier word');
    assert.equal(seen.rarityRing, 'none', "the line's own outline replaces the preset's ring");
    assert.equal(seen.rarityBorder, '2px solid');
    assert.equal(seen.rarityRadius, '0px', 'square corners are kept on a line');
    assert.equal(seen.itemBack, 'rgb(17, 34, 51)');
    assert.equal(seen.itemPad, '3px');

    // A common unlock carries no rarity: the badge that only says it is not drawn.
    const common = await page.evaluate((payload) => {
      window.awPreviewApply({ ...payload, rarityPercent: null });
      const badge = [...document.querySelectorAll('.aw-canvas > [data-kind="text"]')][1];
      return { empty: badge.hasAttribute('data-empty'), visibility: getComputedStyle(badge).visibility };
    }, PAYLOAD);
    assert.deepEqual(common, { empty: true, visibility: 'hidden' });

    // Before the library was counted once there is no level to say.
    const uncounted = await page.evaluate((payload) => {
      window.awPreviewApply({ ...payload, level: null });
      return [...document.querySelectorAll('.aw-canvas > [data-kind="text"]')][3].hasAttribute('data-empty');
    }, PAYLOAD);
    assert.equal(uncounted, true);

    // The game's own pictures and counts: the banner stands in for a cover, a missing logo leaves.
    const ofGame = (own) =>
      page.evaluate((data) => {
        window.awPreviewApply(data);
        const counts = [...document.querySelectorAll('.aw-canvas > [data-kind="text"]')][4];
        const drawn = (name) => {
          const node = document.querySelector(`[data-pic="${name}"]`);
          return node.hasAttribute('data-empty') ? null : getComputedStyle(node.firstElementChild).backgroundImage.match(/name-[a-z]+/)[0];
        };
        return { counts: counts.hasAttribute('data-empty') ? null : counts.textContent, logo: drawn('logo'), cover: drawn('cover') };
      }, { ...PAYLOAD, ...own });
    const art = (name) => `https://pictures.example.invalid/name-${name}.png`;
    const whole = { gameUnlocked: 12, gameTotal: 48, dlcName: 'Season pass', imagePath: art('banner'), pictures: { logo: art('logo'), cover: art('cover') } };
    assert.deepEqual(await ofGame(whole), { counts: '12/48 Season pass', logo: 'name-logo', cover: 'name-cover' });
    assert.deepEqual(await ofGame({ imagePath: art('banner') }), { counts: null, logo: null, cover: 'name-banner' });
    assert.deepEqual(await ofGame({ gameUnlocked: 0, gameTotal: 48 }), { counts: '0/48', logo: null, cover: null }, 'none unlocked is still a count');

    // The banner that lands after the popup fills what was waiting for it, never a cover already there.
    const landed = async (own) => {
      await ofGame(own);
      await page.evaluate(artwork.artworkSource(art('late')));
      return page.evaluate(() => {
        const cover = document.querySelector('[data-pic="cover"]');
        return { empty: cover.hasAttribute('data-empty'), picture: getComputedStyle(cover.firstElementChild).backgroundImage.match(/name-[a-z]+/)[0] };
      });
    };
    assert.deepEqual(await landed({}), { empty: false, picture: 'name-late' });
    assert.deepEqual(await landed({ pictures: { cover: art('cover') } }), { empty: false, picture: 'name-cover' });

    // With the level off, its symbol, its pill and the words around it leave too; the star stays.
    const levelled = {
      width: 570,
      canvas: {
        style: { title: { text: '{title} (+{xp} XP)' } },
        items: [
          { kind: 'icon', icon: 'bolt', x: 498, y: 34, w: 14, h: 20 },
          { kind: 'text', text: '{xp}', x: 515, y: 30, w: 50, h: 25, size: 20 },
          { kind: 'shape', shape: 'rect', x: 400, y: 60, w: 84, h: 26 },
          { kind: 'text', text: 'Level {level}', x: 408, y: 62, w: 70, h: 18, size: 14 },
          { kind: 'icon', icon: 'star', x: 110, y: 34, w: 20, h: 20 },
        ],
      },
    };
    await page.setContent(generator.buildPresetPreviewHtml(levelled), { waitUntil: 'load' });
    const shown = (payload) =>
      page.evaluate((data) => {
        window.awPreviewApply(data);
        const seenItems = [...document.querySelectorAll('.aw-canvas > div')].filter((node) => getComputedStyle(node).visibility === 'visible');
        return [document.querySelector('.title').textContent, ...seenItems.map((node) => (node.dataset.kind === 'text' ? node.textContent : node.dataset.i))];
      }, payload);
    assert.deepEqual(await shown(PAYLOAD), ['Hello world (+90 XP)', '0', '90', '2', 'Level 178', '4']);
    assert.deepEqual(await shown({ ...PAYLOAD, level: null, rank: '', xp: '' }), ['Hello world', '4']);
    assert.deepEqual(await shown({ ...PAYLOAD, xp: 0 }), ['Hello world', '2', 'Level 178', '4'], 'a popup that earns nothing keeps the level');
    assert.deepEqual(await shown(PAYLOAD), ['Hello world (+90 XP)', '0', '90', '2', 'Level 178', '4'], 'the next popup finds them again');
    // The designer compares the card with the generated markup: words cut from a text must not count.
    const cutShort = { items: [{ kind: 'text', text: '{title} (+{xp} XP)\n<b> & {tier}', x: 9, y: 9, w: 90 }] };
    await page.setContent(generator.buildPresetPreviewHtml({ canvas: cutShort }), { waitUntil: 'load' });
    const markup = await page.evaluate(
      (source, payload) => {
        window.awPreviewApply(payload);
        return new Function(`return ${source}`)().markupOf(document.querySelector('.aw-canvas'));
      },
      presetWords.source,
      { ...PAYLOAD, xp: 0 }
    );
    assert.equal(markup, generator.canvasMarkup(cutShort));
    await page.setContent(generator.buildPresetPreviewHtml(OPTIONS), { waitUntil: 'load' });
    await page.evaluate((payload) => window.awPreviewApply(payload), PAYLOAD);

    // The designer swaps the stylesheet alone: the title goes back to the popup's own words.
    const plain = await page.evaluate((css) => {
      document.getElementById('aw-preview-css').textContent = css;
      window.awWords();
      return document.querySelector('.title').textContent;
    }, generator.buildCustomPresetCss({ showRarity: true, showGameName: true }));
    assert.equal(plain, 'Hello world');
  } finally {
    await closeBrowser(browser, userDataDir);
  }
});
