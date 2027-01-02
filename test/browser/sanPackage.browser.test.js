'use strict';

// A theme package's own card (test/fixtures/san-package), imported, then drawn by the preset page
// the import wrote: the engine fills the card's own markup, the page contract dresses it, and
// nothing the package wrote as script or handler runs.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { sharedBrowser } = require('../helpers/chromium');

const inContext = sharedBrowser(['--allow-file-access-from-files']);
const { rawZip } = require('../helpers/rawZip.js');

const appDir = path.join(__dirname, '..', '..', 'app');
const AdmZip = require(path.join(appDir, 'node_modules', 'adm-zip'));
const sanPackage = require(path.join(appDir, 'util', 'sanPackage.js'));
const artwork = require(path.join(appDir, 'electron', 'notificationArtwork.js'));
const sanEngine = require(path.join(appDir, 'util', 'sanEngine', 'index.js'));
const FIXTURE = path.join(__dirname, '..', 'fixtures', 'san-package');

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function bridge() {
  window.__aw = { ready: 0, show: null };
  window.api = {
    onNotification: (callback) => {
      window.__aw.show = callback;
    },
    notificationRenderReady: () => {
      window.__aw.ready += 1;
    },
    closeNotificationWindow: () => {},
  };
}

function entries(dir = FIXTURE, rel = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const name = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...entries(full, name));
    else if (/\/themes\/[^/]+\.json$/.test(name)) {
      const zip = new AdmZip();
      zip.addFile('usertheme.json', fs.readFileSync(full));
      out.push({ name: name.replace(/\.json$/, '.san'), data: zip.toBuffer() });
    } else out.push({ name, data: fs.readFileSync(full) });
  }
  return out;
}

async function draw(context, dir, theme, unlock, lateLogo = '') {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error.message || error)));
  const size = sanEngine.windowSize(theme);
  await page.setViewport({ width: size.width, height: size.height });
  await page.evaluateOnNewDocument(bridge);
  await page.goto(pathToFileURL(path.join(dir, 'index.html')).href, { waitUntil: 'load' });
  await page.evaluate(
    (data) => window.__aw.show(data),
    Object.assign({ displayName: 'Ace', description: 'Win a match', iconPath: PNG, gameIconPath: PNG, gameName: 'Quake', position: 'bottom-center', fallback: {} }, unlock)
  );
  await page.waitForFunction(() => window.__aw.ready > 0, { timeout: 10000 });
  if (lateLogo) await page.evaluate(artwork.pictureSource('logo', lateLogo));
  const drawn = await page.evaluate(() => ({
    iconSrc: document.getElementById('achicon').getAttribute('src'),
    frame: Boolean(document.querySelector('.glow-frame')),
    title: document.getElementById('title').textContent,
    desc: document.getElementById('desc').textContent,
    unlockmsg: document.getElementById('unlockmsg').textContent,
    icon: Boolean(document.getElementById('achicon').getAttribute('src')),
    tier: document.body.getAttribute('tier'),
    rarity: getComputedStyle(document.documentElement).getPropertyValue('--raritycolor1').trim(),
    logo: getComputedStyle(document.documentElement).getPropertyValue('--gamelogo').trim(),
    evil: window.evil,
    colours: { title: getComputedStyle(document.getElementById('title')).color, desc: getComputedStyle(document.getElementById('desc')).color, bg: getComputedStyle(document.getElementById('bg')).backgroundColor },
    bgPicture: getComputedStyle(document.getElementById('bg')).backgroundImage,
    weights: { title: getComputedStyle(document.getElementById('title')).fontWeight, desc: getComputedStyle(document.getElementById('desc')).fontWeight },
    fonts: { title: getComputedStyle(document.getElementById('title')).fontFamily, desc: getComputedStyle(document.getElementById('desc')).fontFamily },
    lineFont: [...document.fonts].filter((face) => /aw-line-title/.test(face.family)).map((face) => face.status),
    font: [...document.fonts].some((face) => face.family.replace(/"/g, '') === 'Glow Sans'),
  }));
  await page.close();
  return { drawn, errors };
}

test('a card a theme package brought is drawn and filled like SAN own cards', { timeout: 60000 }, (t) =>
  inContext(t, async (context) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-san-package-page-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const file = path.join(root, 'patcher.san');
    fs.writeFileSync(file, rawZip(entries()));
    const out = sanPackage.installPackage({ file, groups: ['Glow/GLOW'], presetsDir: path.join(root, 'presets'), soundsDir: path.join(root, 'sounds'), sanImagesDir: '' });
    assert.equal(out.ok, true, out.error);
    const dir = path.join(root, 'presets', 'GLOW');
    const theme = out.installed[0].theme;

    const main = await draw(context, dir, theme, { rarityTier: 'bronze', rarityMode: 'trophy', unlockRate: 60 });
    assert.deepEqual(main.errors, []);
    assert.equal(main.drawn.frame, true, 'the card own markup is in the page');
    assert.equal(main.drawn.title, 'Ace');
    assert.equal(main.drawn.desc, 'Win a match');
    assert.equal(main.drawn.icon, true, 'the achievement picture is set by the engine');
    assert.equal(main.drawn.tier, 'bronze');
    assert.equal(main.drawn.rarity, '#cd7f32');
    assert.match(main.drawn.logo, /^url\(/);
    assert.equal(main.drawn.evil, undefined, 'nothing the package wrote ran');
    assert.equal(main.drawn.font, true, 'the package font is declared from the preset own file');

    const late = `${PNG}#late`;
    const waited = await draw(context, dir, theme, { rarityTier: 'bronze', rarityMode: 'trophy', unlockRate: 60 }, late);
    assert.ok(waited.drawn.logo.includes('#late'), 'a logo that lands after the card takes its place');
    assert.equal(waited.drawn.iconSrc, PNG, 'the achievement keeps its own picture');
    sanEngine.updateLook(dir, { type: 'main', changes: { usegameicon: true, gameicontype: 'logo' } });
    assert.equal((await draw(context, dir, theme, { rarityTier: 'bronze', rarityMode: 'trophy', unlockRate: 60 }, late)).drawn.iconSrc, late);
    sanEngine.restoreLook(dir);

    const rare = await draw(context, dir, theme, { rarityTier: 'gold', rarityMode: 'trophy', unlockRate: 3.1 });
    assert.equal(rare.drawn.unlockmsg, 'Rare unlock - 3.1%');
    assert.equal(rare.drawn.title, 'Ace', '{percent} in the custom text means no second rate after the title');
    assert.equal(rare.drawn.rarity, '#ffd700');

    const plat = await draw(context, dir, theme, { isPlatinum: true, unlockRate: 1 });
    assert.equal(plat.drawn.tier, 'plat');
    assert.equal(plat.drawn.title, 'Absolute Perfection');
    assert.equal(plat.drawn.desc, 'Completed all achievements');
  }));

test('colours changed in the designer win over those a brought card fixes in its stylesheet', { timeout: 60000 }, (t) =>
  inContext(t, async (context) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-san-package-colours-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const file = path.join(root, 'patcher.san');
    const fixed = Buffer.from('\nbody .wrapper#bg { background: #15161a !important; }\n#title, #desc { color: #b8c5c6 !important; }\n');
    const listed = entries().map((entry) => (entry.name.endsWith('styles.css') ? { ...entry, data: Buffer.concat([entry.data, fixed]) } : entry));
    fs.writeFileSync(file, rawZip(listed));
    const out = sanPackage.installPackage({ file, groups: ['Glow/GLOW'], presetsDir: path.join(root, 'presets'), soundsDir: path.join(root, 'sounds'), sanImagesDir: '' });
    assert.equal(out.ok, true, out.error);
    const dir = path.join(root, 'presets', 'GLOW');
    const colours = async () => {
      const { drawn, errors } = await draw(context, dir, out.installed[0].theme, { rarityTier: 'bronze', rarityMode: 'trophy', unlockRate: 60 });
      assert.deepEqual(errors, []);
      return drawn.colours;
    };
    const theirs = { title: 'rgb(184, 197, 198)', desc: 'rgb(184, 197, 198)', bg: 'rgb(21, 22, 26)' };
    assert.deepEqual(await colours(), theirs);

    sanEngine.updateLook(dir, { type: 'main', changes: { glowsize: 80 } });
    assert.deepEqual(await colours(), theirs, 'another setting leaves the card its own colours');

    sanEngine.updateLook(dir, { type: 'main', changes: { usecustomfontcolors: true, titlefontcolor: '#ff0000', bgstyle: 'solid', primarycolor: '#00ff00' } });
    const changed = await colours();
    assert.equal(changed.title, 'rgb(255, 0, 0)');
    assert.equal(changed.bg, 'rgb(0, 255, 0)');

    const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    sanEngine.updateLook(dir, { type: 'main', changes: { bgstyle: 'bgimg', bgimg: 'assets/aw-picture-mine.png' }, readPicture: () => pixel });
    const pictured = await draw(context, dir, out.installed[0].theme, { rarityTier: 'bronze', rarityMode: 'trophy', unlockRate: 60 });
    assert.match(pictured.drawn.bgPicture, /aw-picture-mine\.png/, 'so does a picture chosen for the background');

    sanEngine.restoreLook(dir);
    assert.deepEqual(await colours(), theirs);
  }));

test('a font and a weight chosen for a line win over the card stylesheet, on that line only', { timeout: 60000 }, (t) =>
  inContext(t, async (context) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-san-package-fonts-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const file = path.join(root, 'patcher.san');
    const fixed = Buffer.from('\n#title, #desc { font-family: "Arial" !important; font-weight: 700 !important; }\n');
    const listed = entries().map((entry) => (entry.name.endsWith('styles.css') ? { ...entry, data: Buffer.concat([entry.data, fixed]) } : entry));
    fs.writeFileSync(file, rawZip(listed));
    const out = sanPackage.installPackage({ file, groups: ['Glow/GLOW'], presetsDir: path.join(root, 'presets'), soundsDir: path.join(root, 'sounds'), sanImagesDir: '' });
    assert.equal(out.ok, true, out.error);
    const dir = path.join(root, 'presets', 'GLOW');
    const face = fs.readFileSync(path.join(__dirname, '../../app/util/sanEngine/fonts/Mandali-Regular.woff2'));
    sanEngine.updateLook(dir, { type: 'main', changes: { titleawfont: 'My font.woff2', titleawweight: '400' }, readFont: () => face });
    const { drawn, errors } = await draw(context, dir, out.installed[0].theme, { rarityTier: 'bronze', rarityMode: 'trophy', unlockRate: 60 });
    assert.deepEqual(errors, []);
    assert.match(drawn.fonts.title, /^"?aw-line-title/);
    assert.notDeepEqual(drawn.lineFont, ['error'], 'read from the preset own copy');
    assert.equal(drawn.weights.title, '400');
    assert.equal(drawn.weights.desc, '700');
    assert.match(drawn.fonts.desc, /Arial/);
  }));

test('a weight picks the closest face when a card names each weight as its own family', { timeout: 60000 }, (t) =>
  inContext(t, async (context) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-san-package-weights-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const css = `
  @font-face { font-family: "SST Light"; src: url("../../../fonts/glow_font.ttf"); }
  @font-face { font-family: "SST Regular"; src: url("../../../fonts/glow_font.ttf"); }
  @font-face { font-family: "SST Medium"; src: url("../../../fonts/glow_font.ttf"); }
  @font-face { font-family: "Source Sans Pro Light"; src: url("../../../fonts/glow_font.ttf"); }
  #title { font-family: "SST Light", "customfont", "Roboto" !important; font-weight: 300 !important; }
  #desc { font-family: "Source Sans Pro Light", "Roboto" !important; }
  `;
    const listed = entries().map((entry) => (entry.name.endsWith('styles.css') ? { ...entry, data: Buffer.concat([entry.data, Buffer.from(css)]) } : entry));
    const file = path.join(root, 'patcher.san');
    fs.writeFileSync(file, rawZip(listed));
    const out = sanPackage.installPackage({ file, groups: ['Glow/GLOW'], presetsDir: path.join(root, 'presets'), soundsDir: path.join(root, 'sounds'), sanImagesDir: '' });
    assert.equal(out.ok, true, out.error);
    const at = async (weight) => {
      sanEngine.updateLook(path.join(root, 'presets', 'GLOW'), { type: 'main', changes: { titleawweight: weight, descawweight: weight } });
      const { drawn, errors } = await draw(context, path.join(root, 'presets', 'GLOW'), out.installed[0].theme, { rarityTier: 'bronze', rarityMode: 'trophy', unlockRate: 60 });
      assert.deepEqual(errors, []);
      const first = (families) => families.split(',')[0].replace(/"/g, '');
      return [first(drawn.fonts.title), drawn.weights.title, first(drawn.fonts.desc)];
    };
    assert.deepEqual(await at('300'), ['SST Light', '400', 'Source Sans Pro Light']);
    assert.deepEqual(await at('400'), ['SST Regular', '400', 'Source Sans Pro Regular']);
    assert.deepEqual(await at('500'), ['SST Medium', '400', 'Source Sans Pro Regular']);
    assert.deepEqual(await at('700'), ['SST Medium', '700', 'Source Sans Pro Regular'], 'thickened by the browser past the last face');
  }));
