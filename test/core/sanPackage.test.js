'use strict';

/*
  Theme packages made for Steam Achievement Notifier that bring cards of their own (index.html +
  styles.css per card, themes as .san files, shared fonts and pictures, patch scripts). The fixture
  in test/fixtures/san-package is an invented stand-in with the same shape: one module, three
  states, a hostile line or two in its card, a tiny font that is only a font header.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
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

test('newer SAN text variables fill custom text, and {percent} replaces the printed rate', () => {
  const strings = { unlocked: 'Unlocked', congrats: 'Bravo', gameComplete: '100%', gameCompleteDesc: 'All' };
  const c = { usecustomtext: true, customtextunlockmsg: 'Rare - {percent}', customtextdesc: 'All {total} done in {game}' };
  const lines = engine.textLines(c, { type: 'rare', title: 'Ace', desc: 'Win', percent: 3.14, gameName: 'Quake' }, strings);
  assert.equal(lines.unlockmsg, 'Rare - 3.1%');
  assert.equal(lines.desc, 'All done in Quake', 'an unknown count leaves no double space');
  assert.equal(engine.textLines({ usecustomtext: true, customtexttitle: '{nope}' }, { type: 'main', title: 'Ace' }, strings).title, '{nope}');
});
