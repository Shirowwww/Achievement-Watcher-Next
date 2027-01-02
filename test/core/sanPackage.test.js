'use strict';

/*
  Theme packages made for Steam Achievement Notifier that bring cards of their own (index.html +
  styles.css per card, themes as .san files, shared fonts and pictures, patch scripts). The fixture
  in test/fixtures/san-package is an invented stand-in with the same shape: one module, three
  states, a hostile line or two in its card, a tiny font that is only a font header.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const appRoot = path.join(__dirname, '..', '..', 'app');
const AdmZip = require(path.join(appRoot, 'node_modules', 'adm-zip'));
const sanPackage = require(path.join(appRoot, 'util', 'sanPackage.js'));
const sanImport = require(path.join(appRoot, 'util', 'sanImport.js'));
const sanEngine = require(path.join(appRoot, 'util', 'sanEngine', 'index.js'));
const engine = require(path.join(appRoot, 'util', 'sanEngine', 'engine.js'));
const packageLayout = require(path.join(appRoot, 'util', 'sanEngine', 'packageLayout.js'));
const layoutView = require(path.join(appRoot, 'util', 'sanEngine', 'layoutView.js'));
const { rawZip } = require('../helpers/rawZip.js');

const FIXTURE = path.join(__dirname, '..', 'fixtures', 'san-package');

function workspace(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-san-package-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dirs = { root, presets: path.join(root, 'presets'), sounds: path.join(root, 'sounds') };
  for (const dir of Object.values(dirs)) fs.mkdirSync(dir, { recursive: true });
  return dirs;
}

function sanOf(jsonFile) {
  const zip = new AdmZip();
  zip.addFile('usertheme.json', fs.readFileSync(jsonFile));
  return zip.toBuffer();
}

// The fixture folder as the archive a package is: each theme JSON becomes the .san it stands for.
function fixtureEntries(dir = FIXTURE, rel = '') {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const name = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...fixtureEntries(full, name));
    else if (/\/themes\/[^/]+\.json$/.test(name)) out.push({ name: name.replace(/\.json$/, '.san'), data: sanOf(full) });
    else out.push({ name, data: fs.readFileSync(full) });
  }
  return out;
}

function fixturePackage(dirs, extra = []) {
  const file = path.join(dirs.root, 'patcher.san');
  fs.writeFileSync(file, rawZip([...fixtureEntries(), ...extra]));
  return file;
}

function install(dirs, file, groups = ['Glow/GLOW']) {
  return sanPackage.installPackage({ file, groups, presetsDir: dirs.presets, soundsDir: dirs.sounds, sanImagesDir: '' });
}

test('a theme package lists its themes, the cards they bring and the scripts it leaves unread', (t) => {
  const dirs = workspace(t);
  const file = fixturePackage(dirs);
  assert.equal(sanPackage.isLayoutPackage(file), true);
  const listed = sanPackage.listPackage(file);
  assert.equal(listed.ok, true, listed.error);
  assert.deepEqual(listed.groups, [{ id: 'Glow/GLOW', module: 'Glow', label: 'GLOW', types: ['main', 'rare', 'plat'], cards: ['glow'], brought: ['glow'] }]);
  assert.equal(listed.scripts, 2, 'expand.js and patch_core.ps1');
  // A plain .san stays a plain .san.
  const plain = new AdmZip();
  plain.addFile('usertheme.json', fs.readFileSync(path.join(FIXTURE, 'Glow', 'themes', 'Glow_main.json')));
  plain.writeZip(path.join(dirs.root, 'plain.san'));
  assert.equal(sanPackage.isLayoutPackage(path.join(dirs.root, 'plain.san')), false);
});

test('an imported package theme keeps its own card, cleaned, with the files it names', (t) => {
  const dirs = workspace(t);
  const out = install(dirs, fixturePackage(dirs));
  assert.equal(out.ok, true, out.error);
  const [one] = out.installed;
  assert.equal(one.name, 'GLOW');
  assert.deepEqual(one.report.brought, ['glow']);
  assert.deepEqual(one.report.layouts, ['glow']);
  const dir = path.join(dirs.presets, 'GLOW');
  const theme = sanEngine.readEmbeddedTheme(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'));
  assert.deepEqual(Object.keys(theme.types).sort(), ['main', 'plat', 'rare']);
  assert.equal(theme.types.main.preset, 'glow', 'the card id survives cleaning because the package brought it');
  assert.ok(theme.types.main.customicons.glow, 'and so does its per-card picture set');
  assert.deepEqual(theme.sanLayouts.glow, { html: 'assets/san-layout-glow.html', styles: 'assets/san-layout-glow.css', width: 400, height: 80, offset: 20 });

  const html = fs.readFileSync(path.join(dir, 'assets', 'san-layout-glow.html'), 'utf8');
  assert.match(html, /class="glow-frame"/);
  assert.doesNotMatch(html, /script|iframe|onclick|onerror|example\.invalid|src=|aw-san-theme/i);
  const css = fs.readFileSync(path.join(dir, 'layout-glow.css'), 'utf8');
  assert.match(css, /url\("assets\/san-layout-glow_font\.ttf"\)/, 'the package font is the preset own');
  assert.match(css, /url\("assets\/san-layout-glow_bg\.png"\)/);
  assert.doesNotMatch(css, /missing_mono/, 'a font the package does not carry is dropped');
  assert.match(css, /syntax: "<angle>"/, '@property keeps its syntax');
  assert.match(css, /url\(#glow-filter\)/);
  for (const name of ['san-layout-glow_font.ttf', 'san-layout-glow_bg.png']) assert.ok(fs.existsSync(path.join(dir, 'assets', name)), name);
  assert.ok(!fs.readdirSync(path.join(dir, 'assets')).some((name) => /\.(js|ps1)$/.test(name)), 'no script is ever copied');
  const page = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  assert.match(page, /<template id="aw-san-layout-glow">[\s\S]*glow-frame/);
});

test('a card keeps a picture whose name holds a space, brackets, an apostrophe or a query', (t) => {
  const picture = fs.readFileSync(path.join(FIXTURE, 'Asset', 'img', 'glow_bg.png'));
  const names = { '"../img/bg (1).png"': 'bg (1).png', '"../img/player\'s bg.png"': "player's bg.png", '"../img/bg%20(2).png"': 'bg (2).png', "'../img/bg.png?v=2'": 'bg.png' };
  for (const [written, name] of Object.entries(names)) {
    const dirs = workspace(t);
    const entries = fixtureEntries().map((entry) =>
      entry.name === 'Glow/presets/glow/styles.css' ? { name: entry.name, data: entry.data.toString('utf8').replace('"../../../img/glow_bg.png"', written) } : entry
    );
    const file = path.join(dirs.root, 'patcher.san');
    fs.writeFileSync(file, rawZip([...entries, { name: `Asset/img/${name}`, data: picture }]));

    const [one] = install(dirs, file).installed;

    assert.deepEqual(one.report.brought, ['glow'], `${written} lost the card`);
    const dir = path.join(dirs.presets, 'GLOW');
    const drawn = /background: var\(--primarycolor\) url\("(assets\/[^"]+)"\)/.exec(fs.readFileSync(path.join(dir, 'layout-glow.css'), 'utf8'));
    assert.ok(drawn && fs.existsSync(path.join(dir, drawn[1])), `${written} is not drawn`);
  }
});

test('a package entry that leaves the package, or is too large, refuses the whole import', (t) => {
  const dirs = workspace(t);
  for (const name of ['../evil.san', 'Glow/../../evil.png', 'C:/evil.png', 'Glow\\..\\..\\evil.png']) {
    const file = fixturePackage(dirs, [{ name, data: 'x' }]);
    const listed = sanPackage.listPackage(file);
    assert.equal(listed.error, 'unsafe-path', `${name}: ${listed.error}`);
    assert.equal(install(dirs, file).ok, false);
  }
  const huge = fixturePackage(dirs, [{ name: 'Asset/img/huge.png', data: 'x', declaredSize: sanImport.SAN_LIMITS.fileBytes + 1 }]);
  assert.equal(sanPackage.listPackage(huge).error, 'asset-too-large');
  const nested = fixturePackage(dirs, [{ name: 'Glow/themes/Glow_semi.san', data: 'x', declaredSize: sanPackage.NESTED_LIMITS.bytes + 1 }]);
  assert.equal(install(dirs, nested).installed.length, 1, 'an oversized inner theme is skipped, the rest imports');
  assert.deepEqual(fs.readdirSync(dirs.presets).filter((name) => !name.startsWith('.')), ['GLOW']);
});

test('a font or picture that is not what its name says stays out of the card', (t) => {
  const dirs = workspace(t);
  const file = path.join(dirs.root, 'patcher.san');
  const entries = fixtureEntries().map((entry) => (entry.name === 'Asset/fonts/glow_font.ttf' ? { name: entry.name, data: 'MZ not a font at all' } : entry));
  fs.writeFileSync(file, rawZip(entries));
  const out = install(dirs, file);
  assert.equal(out.ok, true, out.error);
  assert.ok(out.installed[0].report.assets.some((entry) => entry.name === 'glow_font.ttf' && entry.code === 'asset-rejected'));
  assert.ok(!fs.existsSync(path.join(dirs.presets, 'GLOW', 'assets', 'san-layout-glow_font.ttf')));
});

test('a single theme from that package borrows the card an earlier import brought', (t) => {
  const dirs = workspace(t);
  assert.equal(install(dirs, fixturePackage(dirs)).ok, true);
  const single = path.join(dirs.root, 'Glow_rare.san');
  fs.writeFileSync(single, sanOf(path.join(FIXTURE, 'Glow', 'themes', 'Glow_rare.json')));
  const out = sanImport.installSanTheme({ file: single, presetsDir: dirs.presets, soundsDir: dirs.sounds, duplicate: 'rename', sanImagesDir: '' });
  assert.equal(out.ok, true, out.error);
  assert.deepEqual(out.report.brought, ['glow']);
  assert.equal(out.report.borrowedFrom, 'GLOW');
  assert.equal(out.theme.types.main.preset, 'glow');
  assert.ok(fs.existsSync(path.join(dirs.presets, out.name, 'layout-glow.css')));
});

test('a theme naming a card nobody brought still draws SAN default card', (t) => {
  const dirs = workspace(t);
  const single = path.join(dirs.root, 'Glow_main.san');
  fs.writeFileSync(single, sanOf(path.join(FIXTURE, 'Glow', 'themes', 'Glow_main.json')));
  const out = sanImport.installSanTheme({ file: single, presetsDir: dirs.presets, soundsDir: dirs.sounds, sanImagesDir: '' });
  assert.equal(out.ok, true, out.error);
  assert.equal(out.theme.types.main.preset, undefined, 'an unknown card id is dropped');
  assert.equal(out.theme.sanLayouts, undefined);
  assert.deepEqual(out.report.layouts, ['default']);
  assert.equal(engine.layoutOf('glow'), 'default');
  assert.equal(engine.layoutOf('glow', { glow: { width: 400, height: 80 } }), 'glow');
});

test('a card markup keeps only plain elements, and a card stylesheet can load nothing from outside', () => {
  const clean = packageLayout.cleanLayoutHtml('<meta width="300" height="60"><div id="a" onclick="x()" style="color:red"><svg><script>1</script></svg><b>&amp; &lt;</b></div><p>t<i>open');
  assert.equal(clean.html, '<meta width="300" height="60"><div id="a"><b>&amp; &lt;</b></div><p>t<i>open</i></p>');
  assert.deepEqual(clean.dims, { width: 300, height: 60, offset: 20 });
  assert.equal(packageLayout.cleanLayoutHtml('<script>1</script>'), null);
  assert.equal(packageLayout.cleanLayoutHtml('x'.repeat(packageLayout.LIMITS.htmlBytes + 1)), null);

  const exists = (name) => name === 'mine.png';
  assert.ok(packageLayout.layoutCss('a { background: url("assets/mine.png"); }', exists));
  for (const hostile of [
    'a { background: url("https://example.invalid/x.png"); }',
    'a { background: url(file:///C:/x.png); }',
    'a { background: url("assets/other.png"); }',
    'a { background: url("assets/../x.png"); }',
    '@import "https://example.invalid/x.css";',
    'a { background: image-set("x.png" 1x); }',
    'a { content: "\\3c script"; }',
    'a { --x: "<b>"; }',
    'a { background: url(https://example.invalid/(x).png); }',
  ]) {
    assert.equal(packageLayout.layoutCss(hostile, exists), '', hostile);
  }
});

test('a card inline SVG picture, written raw as browsers accept it, imports re-encoded; a hostile one is blanked', () => {
  const raw = `a { background: url("data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg'><linearGradient id='g'/><rect fill='url(#g)'/></svg>") center; }`;
  const encoded = `b { background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Crect fill='url(%23g)'/%3E%3C/svg%3E"); }`;
  const hostile = `c { background: url('data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"><script>1</script></svg>'); color: red; }`;
  const adapted = packageLayout.adaptPackageCss(`${raw}\n${encoded}\n${hostile}`, () => '');
  const css = packageLayout.layoutCss(adapted.css);
  assert.ok(css, 'the card is kept');
  assert.doesNotMatch(css, /script|<|'/, 'nothing raw is left in the stylesheet');
  assert.equal((css.match(/%3Crect%20/g) || []).length, 2, 'both safe pictures keep their SVG');
  assert.match(css, /fill%3D%27url%28%23g%29%27/, 'the nested url(#g) survives, encoded');
  assert.match(css, /c \{ background: url\("data:image\/svg\+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww\.w3\.org%2F2000%2Fsvg%27%2F%3E"\); color: red; \}/, 'only the hostile picture is blanked');
  assert.equal(packageLayout.layoutCss(packageLayout.adaptPackageCss('a { background: url("data:image/svg+xml;base64,<x>"); }', () => '').css), '', 'other data forms stay strict');
});

test('the brought cards of a theme are checked again whenever the preset is built', (t) => {
  const dirs = workspace(t);
  assert.equal(install(dirs, fixturePackage(dirs)).ok, true);
  const dir = path.join(dirs.presets, 'GLOW');
  // A shared copy edited by hand: the stylesheet now fetches, so the card is dropped on rebuild.
  fs.writeFileSync(path.join(dir, 'assets', 'san-layout-glow.css'), 'a { background: url("https://example.invalid/x.png"); }');
  const theme = sanEngine.readEmbeddedTheme(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'));
  sanEngine.writePresetFiles(dir, theme, { name: 'GLOW' });
  const rebuilt = sanEngine.readEmbeddedTheme(fs.readFileSync(path.join(dir, 'index.html'), 'utf8'));
  assert.equal(rebuilt.sanLayouts, undefined);
  assert.ok(!fs.existsSync(path.join(dir, 'layout-glow.css')));
  assert.ok(fs.existsSync(path.join(dir, 'layout-default.css')), 'SAN default card draws instead');
});

test('the page contract gives package cards their rarity colours and attributes', () => {
  const gold = layoutView.contract({ glow: true, glowanim: 'pulse', glowopacity: 40 }, { tier: 'gold', type: 'rare', layout: 'aether' });
  assert.equal(gold.props['--raritycolor1'], '#ffd700');
  assert.equal(gold.props['--glowopacity'], '0.4');
  assert.deepEqual(gold.attrs, { tier: 'gold', glow: '', glowanim: 'pulse' });
  const plat = layoutView.contract({}, { tier: 'gold', type: 'plat', layout: 'epicgames' });
  assert.equal(plat.attrs.tier, 'plat');
  assert.equal(plat.props['--epictrophycolor'], '#5855ff');
  assert.equal(plat.props['--glowcolor'], 'var(--epictrophycolor)');
  const badge = layoutView.contract({}, { tier: 'silver', type: 'main', layout: 'default' });
  assert.equal(badge.props['--badgefontcolor'], '#000000');
  assert.deepEqual(layoutView.logoFit(300, 100), { width: '91.1%', height: '30.4%' });
  assert.equal(layoutView.hasAlpha(Uint8ClampedArray.from([1, 2, 3, 255, 4, 5, 6, 10])), true);
});

test('the Aether card gets the count of the game and the tab of the DLC its theme asks for', () => {
  const theme = { dlcbadge: true, progressbadge: true, setprogress: 'replacetotal', aetherribbon: 'flared-tab' };
  const unlock = { layout: 'aether', type: 'main', gameName: 'Vampire Survivors', game: { unlocked: 499, total: 501 } };
  const dlc = { name: 'Vampire Survivors: Tides of the Foscari DLC', unlocked: 21, total: 22 };

  assert.deepEqual(layoutView.extras(theme, unlock), { ribbon: 'flared-tab', dlc: false, label: '', badge: { text: '499/501', kind: 'base' } });
  assert.deepEqual(layoutView.extras(theme, { ...unlock, dlc }), { ribbon: 'flared-tab', dlc: true, label: 'Tides of the Foscari', badge: { text: '21/22', kind: 'set' } });
  const onTab = layoutView.extras({ ...theme, setprogress: 'ondlc' }, { ...unlock, dlc });
  assert.equal(onTab.label, 'Tides of the Foscari \u00B7 21/22');
  assert.deepEqual(onTab.badge, { text: '499/501', kind: '' });
  assert.equal(layoutView.extras(theme, { ...unlock, dlc: { name: 'DLC' } }).label, 'DLC', 'a store that names no DLC keeps the word');
  const named = (gameName, name) => layoutView.extras(theme, { ...unlock, gameName, dlc: { name } }).label;
  assert.equal(named('Control', 'Controlled Chaos'), 'Controlled Chaos', 'only whole words are the name of the game');
  assert.equal(layoutView.extras({ ...theme, setprogress: 'off' }, { ...unlock, dlc }).label, 'Tides of the Foscari', 'its own count is turned off');
  assert.equal(layoutView.extras({ ...theme, setprogress: '' }, { ...unlock, dlc }).label, 'Tides of the Foscari \u00B7 21/22', 'on the tab by default');
  assert.equal(layoutView.extras({ ...theme, aetherribbon: 'toptab' }, unlock).ribbon, 'flared-tab', 'an older name of the shape');
  assert.equal(layoutView.extras({ ...theme, aetherribbon: '"]{}' }, unlock).ribbon, 'inset-notch', 'an unknown shape is the default one');
});

test('a card without those settings, a 100% and an unknown count get neither', () => {
  const nothing = { ribbon: '', dlc: false, label: '', badge: null };
  const theme = { dlcbadge: true, progressbadge: true };
  const unlock = { type: 'main', game: { unlocked: 3, total: 5 }, dlc: { name: 'Extra', unlocked: 1, total: 2 } };

  assert.deepEqual(layoutView.extras({}, { ...unlock, layout: 'aether' }), nothing, 'an older version of the pack');
  assert.deepEqual(layoutView.extras(theme, { ...unlock, layout: 'prism' }), nothing);
  assert.deepEqual(layoutView.extras(theme, { ...unlock, layout: 'aether', type: 'plat' }), nothing);
  for (const game of [undefined, {}, { unlocked: null, total: null }, { unlocked: 6, total: 5 }])
    assert.equal(layoutView.extras(theme, { layout: 'aether', type: 'main', game }).badge, null);
});

test('newer SAN text variables fill custom text, and {percent} replaces the printed rate', () => {
  const strings = { unlocked: 'Unlocked', congrats: 'Bravo', gameComplete: '100%', gameCompleteDesc: 'All' };
  const c = { usecustomtext: true, customtextunlockmsg: 'Rare - {percent}', customtextdesc: 'All {total} done in {game}' };
  const lines = engine.textLines(c, { type: 'rare', title: 'Ace', desc: 'Win', percent: 3.14, gameName: 'Quake' }, strings);
  assert.equal(lines.unlockmsg, 'Rare - 3.1%');
  assert.equal(lines.desc, 'All done in Quake', 'an unknown count leaves no double space');
  const counted = engine.textLines({ usecustomtext: true, customtextdesc: '{total} ({totalpercent})' }, { type: 'main', title: 'Ace', game: { unlocked: 12, total: 50 } }, strings);
  assert.equal(counted.desc, '12/50 (24%)');
  assert.equal(engine.textLines({ usecustomtext: true, customtexttitle: '{nope}' }, { type: 'main', title: 'Ace' }, strings).title, '{nope}');
});

// One byte of the stored data changed: the archive still opens, the entry no longer matches its checksum.
function damaged(san) {
  const bytes = Buffer.from(san);
  bytes[40 + bytes.readUInt16LE(26)] ^= 0xff;
  return bytes;
}

test('a damaged theme in a package leaves the others importable', (t) => {
  const dirs = workspace(t);
  const good = sanOf(path.join(FIXTURE, 'Glow', 'themes', 'Glow_main.json'));
  const file = fixturePackage(dirs, [{ name: 'Glow/themes/Broken_main.san', data: damaged(good) }]);

  const listed = sanPackage.listPackage(file);

  assert.deepEqual(listed.groups.map((group) => group.id), ['Glow/GLOW']);
  assert.deepEqual(listed.refused, [{ name: 'Glow/themes/Broken_main.san', code: 'unreadable-theme' }]);
  assert.equal(install(dirs, file).ok, true);
});

test('a damaged .san fails with the same code as one that does not open', (t) => {
  const dirs = workspace(t);
  const file = path.join(dirs.root, 'broken.san');
  fs.writeFileSync(file, damaged(sanOf(path.join(FIXTURE, 'Glow', 'themes', 'Glow_main.json'))));

  const out = sanImport.installSanTheme({ file, presetsDir: dirs.presets, soundsDir: dirs.sounds, sanImagesDir: '', sanCustomFilesDir: '' });

  assert.deepEqual(out, { ok: false, error: 'unreadable-theme' });
});

const pngOf = (mark) => Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex'), Buffer.from([mark, mark, mark, mark])]);

function themeFile(label, customisation, assets = {}) {
  const zip = new AdmZip();
  zip.addFile('usertheme.json', Buffer.from(JSON.stringify({ label, customisation })));
  for (const [name, data] of Object.entries(assets)) zip.addFile(`assets/${name}`, data);
  return zip.toBuffer();
}

function packageOf(dirs, entries) {
  const file = path.join(dirs.root, 'pack.san');
  fs.writeFileSync(file, rawZip(Object.entries(entries).map(([name, data]) => ({ name, data: Buffer.from(data) }))));
  return { file, groups: sanPackage.listPackage(file).groups.map((group) => group.id) };
}

// The last byte of each picture a preset holds: which of the pictures above it was given.
function pictures(dirs, preset) {
  const dir = path.join(dirs.presets, preset, 'assets');
  return fs.readdirSync(dir).filter((name) => name.endsWith('.png')).sort().map((name) => fs.readFileSync(path.join(dir, name)).at(-1));
}

test('two themes that name their picture alike each keep their own', (t) => {
  const dirs = workspace(t);
  const { file, groups } = packageOf(dirs, {
    'M/themes/One_main.san': themeFile('One', { preset: 'default', bgimg: 'bg.png' }, { 'bg.png': pngOf(1) }),
    'M/themes/Two_main.san': themeFile('Two', { preset: 'default', bgimg: 'bg.png' }, { 'bg.png': pngOf(2) }),
    'M/themes/Two_rare.san': themeFile('Two', { preset: 'default', bgimg: 'bg.png' }, { 'bg.png': pngOf(3) }),
  });
  assert.equal(install(dirs, file, groups).ok, true);
  assert.deepEqual(pictures(dirs, 'One'), [1]);
  assert.deepEqual(pictures(dirs, 'Two'), [3, 2], 'its rare state has another one');
});

test('the shared files of a module are its own before those of another module', (t) => {
  const dirs = workspace(t);
  const { file, groups } = packageOf(dirs, {
    'A/assets/bg.png': pngOf(1),
    'A/themes/One_main.san': themeFile('One', { preset: 'default', bgimg: 'bg.png', soundmode: 'folder', sounddir: 'sounds' }),
    'A/sounds/a.wav': Buffer.from('RIFFa'),
    'B/assets/bg.png': pngOf(2),
    'B/themes/Two_main.san': themeFile('Two', { preset: 'default', bgimg: 'bg.png', soundmode: 'folder', sounddir: 'sounds' }),
    'B/sounds/b.wav': Buffer.from('RIFFb'),
  });
  const out = install(dirs, file, groups);
  assert.deepEqual([pictures(dirs, 'One'), pictures(dirs, 'Two')], [[1], [2]]);
  const sounds = out.installed.map((one) => one.report.assets.filter((asset) => asset.kind === 'sound').map((asset) => asset.name));
  assert.deepEqual(sounds, [['a.wav'], ['b.wav']]);
});

test('themes of the same name from two modules are two presets, each refreshed by a second import', (t) => {
  const dirs = workspace(t);
  const { file, groups } = packageOf(dirs, {
    'A/themes/Dark_main.san': themeFile('Dark', { preset: 'default', bgimg: 'bg.png' }, { 'bg.png': pngOf(1) }),
    'B/themes/Dark_main.san': themeFile('Dark', { preset: 'default', bgimg: 'bg.png' }, { 'bg.png': pngOf(2) }),
  });
  for (const round of ['first', 'second']) {
    assert.deepEqual(install(dirs, file, groups).installed.map((one) => one.name), ['Dark', 'Dark (2)'], round);
    assert.deepEqual([pictures(dirs, 'Dark'), pictures(dirs, 'Dark (2)')], [[1], [2]]);
  }
});

test('card pictures whose names have no Latin letter stay apart', (t) => {
  const dirs = workspace(t);
  const { file, groups } = packageOf(dirs, {
    'M/presets/mycard/index.html': '<div id="c"><span>x</span></div>',
    'M/presets/mycard/styles.css': '.a{background:url("../../assets/背景.png")}\n.b{background:url("../../assets/边框.png")}',
    'M/assets/背景.png': pngOf(3),
    'M/assets/边框.png': pngOf(4),
    'M/themes/T_main.san': themeFile('T', { preset: 'mycard' }),
  });
  assert.equal(install(dirs, file, groups).ok, true);
  assert.deepEqual(pictures(dirs, 'T').sort(), [3, 4]);
  const css = fs.readFileSync(path.join(dirs.presets, 'T', 'assets', 'san-layout-mycard.css'), 'utf8');
  assert.equal(new Set(css.match(/san-layout-[^"')]*\.png/g)).size, 2);
});

test('an unpacked package with its cards at the top is read alone, whatever lies beside it', (t) => {
  const dirs = workspace(t);
  const pack = path.join(dirs.root, 'Downloads', 'Pack');
  for (const dir of ['presets/mycard', 'themes']) fs.mkdirSync(path.join(pack, dir), { recursive: true });
  fs.writeFileSync(path.join(pack, 'presets', 'mycard', 'index.html'), '<div>x</div>');
  fs.writeFileSync(path.join(pack, 'presets', 'mycard', 'styles.css'), '.a{}');
  fs.writeFileSync(path.join(pack, 'themes', 'T_main.san'), themeFile('T', { preset: 'mycard' }));
  for (let i = 0; i <= sanImport.SAN_LIMITS.entries; i += 1) fs.writeFileSync(path.join(dirs.root, 'Downloads', `${i}.txt`), 'x');
  const listed = sanPackage.listPackage(path.join(pack, 'presets', 'mycard', 'index.html'));
  assert.equal(listed.ok, true, listed.error);
  assert.deepEqual(listed.groups.map((group) => [group.label, group.brought]), [['T', ['mycard']]]);
});

// The main process's import, with a stand-in for Electron: the picker ticks every theme by default.
function importHandler(dirs) {
  const handlers = new Map();
  const file = path.join(appRoot, 'electron', 'presetLibrary.js');
  const load = Module._load;
  const cached = require.cache[file];
  delete require.cache[file];
  Module._load = (request, ...rest) =>
    request === 'electron' ? { app: { getVersion: () => '0', on() {}, getPath: () => dirs.root }, ipcMain: { handle: (channel, run) => handlers.set(channel, run), on() {} }, dialog: {} } : load(request, ...rest);
  try {
    require(file).register({
      debug: { log() {} },
      usersPresetsDir: () => dirs.presets,
      userSoundsDir: () => dirs.sounds,
      bundledPresetRoots: () => [],
      invalidateNotificationPresetFolders() {},
    });
  } finally {
    Module._load = load;
    delete require.cache[file];
    if (cached) require.cache[file] = cached;
  }
  return (opts) => handlers.get('import-san-package')({}, opts);
}

test('every theme picked from a large package is imported', async (t) => {
  const dirs = workspace(t);
  const names = Array.from({ length: 70 }, (_, i) => `Theme ${i}`);
  const { file, groups } = packageOf(dirs, Object.fromEntries(names.map((name) => [`M/themes/${name}_main.san`, themeFile(name, { preset: 'default' })])));
  const out = await importHandler(dirs)({ file, groups });
  assert.deepEqual([out.ok, out.installed.length, out.failed], [true, 70, []]);
});
