'use strict';

/*
  A SAN custom runtime: the stylesheet and laurels a .san carries in customfiles/, described by its
  san-runtime.json. The archive is untrusted, so most of this is what is refused: a path out of the
  archive, an oversized or broken manifest, a stylesheet that could fetch or escape. A refused
  runtime never stops the theme itself: it installs with the stock card. Archives are synthetic.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const appRoot = path.join(__dirname, '..', '..', 'app');
const AdmZip = require(path.join(appRoot, 'node_modules', 'adm-zip'));
const sanImport = require(path.join(appRoot, 'util', 'sanImport.js'));
const sanEngine = require(path.join(appRoot, 'util', 'sanEngine', 'index.js'));
const sanRuntime = require(path.join(appRoot, 'util', 'sanEngine', 'runtime.js'));
const engine = require(path.join(appRoot, 'util', 'sanEngine', 'engine.js'));

const GIF = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(16, 1)]);
const CSS = '#laurel { display: block; filter: url(#san-xbox-tint); }\n.wrapper#bg { width: 30vw; }\n';

function workspace(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-san-runtime-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dirs = { presets: path.join(root, 'presets'), sounds: path.join(root, 'sounds'), out: path.join(root, 'out') };
  for (const dir of Object.values(dirs)) fs.mkdirSync(dir, { recursive: true });
  return dirs;
}

function theme(extra = {}) {
  return { label: 'Plate', usecustomfiles: true, customisation: { preset: 'xboxone', displaytime: 6, primarycolor: '#102030', secondarycolor: '#203040' }, ...extra };
}

const MANIFEST = {
  version: 1,
  preset: 'xboxone',
  adapter: 'xbox-series-x-v1',
  styles: 'customfiles/plate.css',
  assets: { rareLaurel: 'customfiles/rare.gif', platinumLaurel: 'customfiles/plat.gif' },
  dimensions: { width: 420, height: 50, offset: 20 },
  paintPadding: 80,
};

function writeSan(dirs, entries, name = 'plate.san') {
  const zip = new AdmZip();
  for (const [entry, content] of Object.entries(entries)) zip.addFile(entry, Buffer.isBuffer(content) ? content : Buffer.from(String(content), 'utf8'));
  const file = path.join(dirs.out, name);
  zip.writeZip(file);
  return file;
}

function sanWith(dirs, { manifest = MANIFEST, manifestText = null, css = CSS, themeExtra = {}, extra = {} } = {}) {
  return writeSan(dirs, {
    'usertheme.json': JSON.stringify(theme(themeExtra)),
    'san-runtime.json': manifestText !== null ? manifestText : JSON.stringify(manifest),
    'customfiles/plate.css': css,
    'customfiles/rare.gif': GIF,
    'customfiles/plat.gif': GIF,
    ...extra,
  });
}

const install = (dirs, file) => sanImport.installSanTheme({ file, presetsDir: dirs.presets, soundsDir: dirs.sounds, sanImagesDir: '' });
const presetHtml = (dirs, name) => fs.readFileSync(path.join(dirs.presets, name, 'index.html'), 'utf8');
const presetTheme = (dirs, name) => sanEngine.readEmbeddedTheme(presetHtml(dirs, name));

function assertStockCard(dirs, out, code) {
  assert.equal(out.ok, true, 'the theme itself still installs');
  assert.equal(presetTheme(dirs, out.name).sanRuntime, undefined);
  assert.ok(out.report.assets.some((entry) => entry.name === 'san-runtime.json' && entry.code === code), JSON.stringify(out.report.assets));
  const css = fs.readFileSync(path.join(dirs.presets, out.name, 'layout-xboxone.css'), 'utf8');
  assert.doesNotMatch(css, /custom runtime/, 'the stock card draws');
}

test('a .san with a custom runtime installs its stylesheet and laurels and draws with them', (t) => {
  const dirs = workspace(t);
  const out = install(dirs, sanWith(dirs));
  assert.equal(out.ok, true, out.error);
  assert.deepEqual(out.report.runtime, { status: 'ready', error: '', adapter: 'xbox-series-x-v1' });
  const block = presetTheme(dirs, out.name).sanRuntime;
  assert.deepEqual(block, {
    preset: 'xboxone',
    adapter: 'xbox-series-x-v1',
    styles: 'assets/san-runtime-styles.css',
    assets: { rareLaurel: 'assets/san-runtime-rareLaurel.gif', platinumLaurel: 'assets/san-runtime-platinumLaurel.gif' },
    dimensions: { width: 420, height: 50, offset: 20 },
    paintPadding: 80,
  });
  const dir = path.join(dirs.presets, out.name);
  for (const file of ['san-runtime-styles.css', 'san-runtime-rareLaurel.gif', 'san-runtime-platinumLaurel.gif']) assert.ok(fs.existsSync(path.join(dir, 'assets', file)), file);
  const css = fs.readFileSync(path.join(dir, 'layout-xboxone.css'), 'utf8');
  assert.match(css, /#laurel/, 'the runtime stylesheet replaces the stock card');
  assert.match(css, /calc\(30 \* var\(--sanvw\)\)/, 'its viewport units measure the card, as the bundled cards do');
  // The card's own size plus its paint room on each side.
  assert.match(presetHtml(dirs, out.name), /<meta width="580" height="210" \/>/);
  assert.match(presetHtml(dirs, out.name), /AWSanRuntime/, 'the runtime view is inlined');
});

test('a runtime survives a rebuild for a newer engine, and a tampered block is dropped', (t) => {
  const dirs = workspace(t);
  const out = install(dirs, sanWith(dirs));
  const dir = path.join(dirs.presets, out.name);
  const html = presetHtml(dirs, out.name).replace(/name="aw-san-engine" content="\d+"/, 'name="aw-san-engine" content="1"');
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  assert.equal(sanEngine.refreshPreset(dir), true);
  assert.equal(presetTheme(dirs, out.name).sanRuntime.adapter, 'xbox-series-x-v1');

  const tampered = presetHtml(dirs, out.name)
    .replace('"assets/san-runtime-styles.css"', '"assets/../../evil.css"')
    .replace(/name="aw-san-engine" content="\d+"/, 'name="aw-san-engine" content="1"');
  fs.writeFileSync(path.join(dir, 'index.html'), tampered);
  sanEngine.refreshPreset(dir);
  assert.equal(presetTheme(dirs, out.name).sanRuntime, undefined);
});

test('a stylesheet edited after import to fetch something draws the stock card', (t) => {
  const dirs = workspace(t);
  const out = install(dirs, sanWith(dirs));
  const dir = path.join(dirs.presets, out.name);
  fs.writeFileSync(path.join(dir, 'assets', 'san-runtime-styles.css'), '#bg { background: url(https://example.invalid/x.png); }');
  sanEngine.writePresetFiles(dir, presetTheme(dirs, out.name), { name: out.name });
  assert.equal(presetTheme(dirs, out.name).sanRuntime, undefined);
  assert.doesNotMatch(fs.readFileSync(path.join(dir, 'layout-xboxone.css'), 'utf8'), /example\.invalid/);
});

test('a manifest path out of customfiles is refused, and an entry out of the archive refuses the theme', (t) => {
  const dirs = workspace(t);
  for (const styles of ['customfiles/../usertheme.json', '../plate.css', '/customfiles/plate.css', 'customfiles\\..\\x.css', 'C:/plate.css']) {
    const out = install(dirs, sanWith(dirs, { manifest: { ...MANIFEST, styles } }));
    assertStockCard(dirs, out, 'asset-rejected');
    fs.rmSync(path.join(dirs.presets, out.name), { recursive: true, force: true });
  }
  const laurel = install(dirs, sanWith(dirs, { manifest: { ...MANIFEST, assets: { rareLaurel: 'customfiles/../usertheme.json' } } }));
  assertStockCard(dirs, laurel, 'asset-rejected');

  const escaping = writeSan(dirs, { 'usertheme.json': JSON.stringify(theme()), 'customfiles/../../escape.css': CSS }, 'escape.san');
  assert.equal(install(dirs, escaping).ok, false);
});

test('an oversized manifest or stylesheet is refused', (t) => {
  const dirs = workspace(t);
  const bigManifest = install(dirs, sanWith(dirs, { manifest: { ...MANIFEST, padding: 'x'.repeat(40 * 1024) } }));
  assertStockCard(dirs, bigManifest, 'asset-rejected');
  assert.match(bigManifest.report.runtime.error, /too large/);
  fs.rmSync(path.join(dirs.presets, bigManifest.name), { recursive: true, force: true });

  const bigCss = install(dirs, sanWith(dirs, { css: `#bg { color: red; }\n${'/* pad */\n'.repeat(120000)}` }));
  assertStockCard(dirs, bigCss, 'asset-rejected');
  assert.match(bigCss.report.runtime.error, /too large/);
});

test('a manifest that is not JSON, or says the wrong things, is refused', (t) => {
  const dirs = workspace(t);
  const cases = [
    { manifestText: '{ not json' },
    { manifestText: '[1, 2]' },
    { manifest: { ...MANIFEST, version: 2 } },
    { manifest: { ...MANIFEST, preset: 'ps5' } },
    { manifest: { ...MANIFEST, adapter: 'run-this' } },
    { manifest: { ...MANIFEST, assets: { script: 'customfiles/rare.gif' } } },
    { manifest: { ...MANIFEST, dimensions: { width: 1e9, height: 50, offset: 20 } } },
    { manifest: { ...MANIFEST, paintPadding: -5 } },
    { manifest: { ...MANIFEST, paintPadding: '80' } },
  ];
  for (const options of cases) {
    const out = install(dirs, sanWith(dirs, options));
    assertStockCard(dirs, out, 'asset-rejected');
    fs.rmSync(path.join(dirs.presets, out.name), { recursive: true, force: true });
  }
});

test('a stylesheet that could fetch, import or escape is refused whole', () => {
  const refused = [
    '#bg { background: url(https://example.invalid/a.png); }',
    '#bg { background: url("//example.invalid/a.png"); }',
    '#bg { background: url(file:///C:/Windows/win.ini); }',
    '@import "other.css";',
    '#bg { background: u\\72l(x.png); }',
    '#bg { background: image-set("a.png" 1x); }',
    '#bg { background: url(../plate.png); }',
    '</style><script>alert(1)</script>',
    '#bg { behavior: url(#x); }',
    '#bg { background: url(data:text/html,<b>x</b>); }',
  ];
  for (const css of refused) assert.equal(sanRuntime.runtimeCss(css), '', css);

  const kept = sanRuntime.runtimeCss('/* a */ @font-face { font-family: "X"; src: url("../../../fonts/x.ttf"); }\n#logo { filter: url(#san-xbox-tint); --s: url("../../../img/s.svg"); width: 2vw; }');
  assert.match(kept, /url\(#san-xbox-tint\)/);
  assert.match(kept, /--s: url\("data:image\/svg\+xml;base64,/, "SAN's own picture comes from the bundled card");
  assert.doesNotMatch(kept, /@font-face|fonts\/x\.ttf/);
  assert.match(kept, /calc\(2 \* var\(--sanvw\)\)/);
});

test('the bundled Xbox Series X stylesheet passes the same checks', () => {
  const css = fs.readFileSync(path.join(appRoot, 'util', 'sanEngine', 'compat', 'xbox-series-x', 'styles.css'), 'utf8');
  assert.notEqual(sanRuntime.runtimeCss(css), '');
});

test('a theme that asks for custom files and brings none is reported, and draws the stock card', (t) => {
  const dirs = workspace(t);
  const file = writeSan(dirs, { 'usertheme.json': JSON.stringify(theme()) });
  const out = install(dirs, file);
  assertStockCard(dirs, out, 'asset-missing');
  assert.equal(out.report.runtime.status, 'missing');
});

test('the Xbox Series X adapter comes from the logo bytes or an explicit marker, never a name alone', (t) => {
  const dirs = workspace(t);
  const looksLikeIt = theme({ label: 'XBOX SERIES X', usecustomfiles: undefined });
  looksLikeIt.customisation.customicons = { xboxone: { logo: 'C:\\SAN\\logo.png' } };
  const named = install(dirs, writeSan(dirs, { 'usertheme.json': JSON.stringify(looksLikeIt), 'assets/logo.png': GIF }, 'named.san'));
  assert.equal(named.ok, true);
  assert.equal(presetTheme(dirs, named.name).sanRuntime, undefined, 'a label and a logo name prove nothing');

  const marked = install(dirs, writeSan(dirs, { 'usertheme.json': JSON.stringify(theme({ label: 'Marked', achievementsCompatibility: 'xbox-series-x-v1' })) }, 'marked.san'));
  const block = presetTheme(dirs, marked.name).sanRuntime;
  assert.equal(block.adapter, 'xbox-series-x-v1');
  assert.deepEqual(block.dimensions, { width: 420, height: 50, offset: 20 });
  const dir = path.join(dirs.presets, marked.name);
  const bundled = path.join(appRoot, 'util', 'sanEngine', 'compat', 'xbox-series-x');
  assert.ok(fs.readFileSync(path.join(dir, 'assets', 'san-runtime-rareLaurel.gif')).equals(fs.readFileSync(path.join(bundled, 'xbox_laurel_rare.gif'))));
  assert.match(fs.readFileSync(path.join(dir, 'layout-xboxone.css'), 'utf8'), /san-xbox-tint-star/);

  const otherCard = theme({ label: 'Marked PS5', achievementsCompatibility: 'xbox-series-x-v1' });
  otherCard.customisation.preset = 'ps5';
  const ps5 = install(dirs, writeSan(dirs, { 'usertheme.json': JSON.stringify(otherCard) }, 'ps5.san'));
  assert.equal(presetTheme(dirs, ps5.name).sanRuntime, undefined, 'the adapter only fits the Xbox One card');
});

test('the runtime block is cleaned: only its own assets, numbers in bounds', () => {
  const exists = (name) => ['a.css', 'r.gif'].includes(name);
  const raw = { preset: 'xboxone', adapter: '', styles: 'assets/a.css', assets: { rareLaurel: 'assets/r.gif', platinumLaurel: 'assets/missing.gif', other: 'assets/r.gif' }, dimensions: null, paintPadding: 999 };
  assert.deepEqual(sanRuntime.cleanRuntime(raw, exists), { preset: 'xboxone', adapter: '', styles: 'assets/a.css', assets: { rareLaurel: 'assets/r.gif' }, dimensions: null, paintPadding: 0 });
  assert.equal(sanRuntime.cleanRuntime({ ...raw, preset: 'nope' }, exists), null);
  assert.equal(sanRuntime.cleanRuntime({ ...raw, adapter: 'xbox-series-x-v1', preset: 'ps5' }, exists), null);
  assert.equal(sanRuntime.cleanRuntime({ ...raw, styles: 'assets/missing.css' }, exists), null);
  assert.equal(sanRuntime.cleanRuntime({ ...raw, dimensions: { width: 5, height: 50, offset: 0 } }, exists), null);
});

test('the window holds the runtime card and its paint room at the theme scale', () => {
  const look = { preset: 'xboxone', scale: 150 };
  const runtime = { preset: 'xboxone', adapter: '', styles: 'assets/a.css', assets: {}, dimensions: { width: 420, height: 50, offset: 20 }, paintPadding: 80 };
  assert.deepEqual(sanEngine.windowSize({ types: { main: look }, sanRuntime: runtime }), { width: 870, height: 315 });
  assert.deepEqual(sanEngine.windowSize({ types: { main: { ...look, preset: 'ps5' } }, sanRuntime: runtime }), { width: 450, height: 75 });
  // (420 x 1.2 + 2 x 80) x 1.5.
  assert.deepEqual(sanEngine.windowSize({ types: { main: { ...look, awwidth: 120 } }, sanRuntime: runtime }), { width: 996, height: 315 });
  // (50 x 1.2 + 2 x 80) x 1.5.
  assert.deepEqual(sanEngine.windowSize({ types: { main: { ...look, awheight: 120 } }, sanRuntime: runtime }), { width: 870, height: 330 });
});

test('the Xbox Series X runtime prints a rare rate as " - 12.3%"', () => {
  const ctx = { type: 'rare', percent: 12.34, showpercent: 'rareonly' };
  assert.equal(engine.percentSuffix({}, ctx), '(12.3%)');
  assert.equal(engine.percentSuffix({}, { ...ctx, dash: true }), '- 12.3%');
  assert.equal(engine.percentSuffix({}, { ...ctx, type: 'main', showpercent: 'all', dash: true }), '(12.3%)');
});
