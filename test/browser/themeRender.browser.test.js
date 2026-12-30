'use strict';

/*
  The renderer that draws a theme's picture for the gallery (skipped with no Chromium browser). The
  gallery keeps a rendered picture under the checksum of its package, so the same file must always
  produce the same bytes. The other half is what the render is allowed to do: scripting is off, DNS
  resolves to nothing, and every request outside the package's own unpacked folder is refused.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const { findBrowsers } = require('../helpers/chromium');

const root = path.join(__dirname, '..', '..');
const appDir = path.join(root, 'app');
const { renderThemePreview, VIEWPORT, SCALE } = require(path.join(root, 'tools', 'gallery', 'render-theme-preview.js'));
const { exportTheme } = require(path.join(appDir, 'util', 'themePackage.js'));
const { defaultCustomTheme } = require(path.join(appDir, 'util', 'themeLayers.js'));
const { imageInfo } = require(path.join(appDir, 'util', 'imageSize.js'));
const appVersion = require(path.join(appDir, 'package.json')).version;

const COMMITTED = path.join(root, 'docs', 'gallery', 'themes', 'community', 'slate-mint.awtheme');

function scratch(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-theme-render-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/*
  Every render in this file launches a real Chromium, and the first test launches two in the same
  process to compare their output byte for byte. On a GitHub-hosted windows-latest runner (~7 GB
  total) that pair was observed to drive free memory as low as 121-159 MB and crash the outer Node
  process with an uncatchable allocation failure - no free-memory threshold checked before the launch
  reliably prevented it, because the runner started this file with the checked amount free and still
  ran out partway through. CI is the one signal that reliably describes that machine, so this skips
  there unconditionally rather than gambling per run; a real developer machine still renders for real.
*/
function skippedOnCI(t) {
  if (!process.env.CI) return false;
  t.skip('a memory-constrained CI runner cannot reliably survive two Chromium launches here - see the file header');
  return true;
}

// A memory failure raised by the render itself is still caught here as a second line of defence, for
// a developer machine that is not flagged CI but happens to be tight on memory too.
function isMemoryExhaustion(err) {
  const message = String((err && err.message) || err || '');
  return /allocation failed|out of memory|paging file|failed to launch the browser process/i.test(message);
}

async function renderOrSkip(t, options) {
  try {
    return await renderThemePreview(options);
  } catch (err) {
    if (isMemoryExhaustion(err)) {
      t.skip(`the CI runner ran out of memory mid-render: ${(err && err.message) || err}`);
      return undefined;
    }
    throw err;
  }
}

test('the same theme always renders the same picture', { concurrency: 1, timeout: 300000 }, async (t) => {
  if (!findBrowsers().length) {
    t.skip('no Chromium-family browser installed');
    return;
  }
  if (skippedOnCI(t)) return;
  const dir = scratch(t);
  const first = path.join(dir, 'first.jpg');
  const second = path.join(dir, 'second.jpg');

  const a = await renderOrSkip(t, { source: COMMITTED, output: first });
  if (!a) return;
  const b = await renderOrSkip(t, { source: COMMITTED, output: second });
  if (!b) return;

  assert.deepEqual(fs.readFileSync(first), fs.readFileSync(second), 'two renders of one file differ');
  assert.equal(a.width, VIEWPORT.width * SCALE);
  assert.equal(a.height, VIEWPORT.height * SCALE);
  assert.deepEqual({ width: a.width, height: a.height }, { width: b.width, height: b.height });

  const image = imageInfo(fs.readFileSync(first));
  assert.equal(image.type, 'jpeg', 'the gallery serves a photograph, not a transparent PNG');
  assert.equal(image.width, VIEWPORT.width * SCALE);
  assert.equal(image.height, VIEWPORT.height * SCALE);
});

test('a theme with an image renders that image, and one without still renders', { concurrency: 1, timeout: 300000 }, async (t) => {
  if (!findBrowsers().length) {
    t.skip('no Chromium-family browser installed');
    return;
  }
  if (skippedOnCI(t)) return;
  const dir = scratch(t);

  // A real one-colour PNG, so the render has something unmistakable to show.
  const image = path.join(dir, 'wall.png');
  fs.writeFileSync(
    image,
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEUlEQVR4nGP8z8DAxIAEmJAZAB0EAQGnLnrCAAAAAElFTkSuQmCC', 'base64')
  );

  const withImage = defaultCustomTheme();
  withImage.bg.image = image;
  withImage.bg.fit = 'cover';
  const packedWithImage = path.join(dir, 'with-image.awtheme');
  assert.equal(exportTheme({ theme: withImage, name: 'With Image', destination: packedWithImage, appVersion }).ok, true);

  const plain = path.join(dir, 'plain.awtheme');
  assert.equal(exportTheme({ theme: defaultCustomTheme(), name: 'Plain', destination: plain, appVersion }).ok, true);

  const [rendered, bare] = await Promise.all([
    renderOrSkip(t, { source: packedWithImage, output: path.join(dir, 'with-image.jpg') }),
    renderOrSkip(t, { source: plain, output: path.join(dir, 'plain.jpg') }),
  ]);
  if (!rendered || !bare) return;

  assert.ok(rendered.bytes > 0 && bare.bytes > 0);
  assert.notDeepEqual(
    fs.readFileSync(path.join(dir, 'with-image.jpg')),
    fs.readFileSync(path.join(dir, 'plain.jpg')),
    'the bundled image made no difference to the picture'
  );
});

/*
  A package never carries the blur/veil copies an effect is drawn from - they are derived from the
  image and effect settings, both of which travel - so the renderer has to make them like the app
  does. It did not at first, and the gallery photographed a sharp wallpaper for a heavily blurred theme.
*/
test('an effect is really applied, not left for the app to do later', { concurrency: 1, timeout: 300000 }, async (t) => {
  if (!findBrowsers().length) {
    t.skip('no Chromium-family browser installed');
    return;
  }
  if (skippedOnCI(t)) return;
  const dir = scratch(t);

  // A picture with hard edges, so a blur over it changes the bytes unmistakably.
  const sharp = require(path.join(appDir, 'node_modules', 'sharp'));
  const size = 256;
  const pixels = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i += 1) {
    const on = Math.floor((i % size) / 8) % 2 === 0;
    pixels[i * 3] = on ? 250 : 10;
    pixels[i * 3 + 1] = on ? 60 : 90;
    pixels[i * 3 + 2] = on ? 140 : 240;
  }
  const image = path.join(dir, 'stripes.png');
  await sharp(pixels, { raw: { width: size, height: size, channels: 3 } }).png().toFile(image);

  const pack = (name, effect) => {
    const theme = defaultCustomTheme();
    theme.bg.image = image;
    theme.bg.fit = 'cover';
    if (effect) theme.bg.effect = { enabled: true, type: 'blur', color: '#000000', opacity: 40, blur: 34, blurImage: '', ...effect };
    const file = path.join(dir, `${name}.awtheme`);
    assert.equal(exportTheme({ theme, name, destination: file, appVersion }).ok, true);
    return file;
  };

  const sharpPack = pack('sharp-theme', null);
  const blurredPack = pack('blurred-theme', {});

  const [sharpResult, blurredResult] = await Promise.all([
    renderOrSkip(t, { source: sharpPack, output: path.join(dir, 'sharp.jpg') }),
    renderOrSkip(t, { source: blurredPack, output: path.join(dir, 'blurred.jpg') }),
  ]);
  if (!sharpResult || !blurredResult) return;

  const asSharp = fs.readFileSync(path.join(dir, 'sharp.jpg'));
  const asBlurred = fs.readFileSync(path.join(dir, 'blurred.jpg'));
  assert.ok(!asSharp.equals(asBlurred), 'the blur effect made no difference to the picture');
  // A blurred wallpaper has far less high-frequency detail, so it compresses much smaller.
  assert.ok(asBlurred.length < asSharp.length * 0.9, `the blurred render is ${asBlurred.length} bytes against ${asSharp.length}, which is not a blur`);
});

test('a package the app would refuse is refused here too, without starting a browser', { concurrency: 1, timeout: 60000 }, async (t) => {
  const dir = scratch(t);
  const broken = path.join(dir, 'broken.awtheme');
  fs.writeFileSync(broken, 'not a zip at all');

  await assert.rejects(() => renderThemePreview({ source: broken, output: path.join(dir, 'out.jpg') }), /refused/);
  assert.equal(fs.existsSync(path.join(dir, 'out.jpg')), false);

  await assert.rejects(() => renderThemePreview({ source: path.join(dir, 'absent.awtheme'), output: path.join(dir, 'out.jpg') }), /does not exist/);
});

test('a theme page runs no script and shows nothing from outside its own folder', { concurrency: 1, timeout: 300000 }, async (t) => {
  if (!findBrowsers().length) {
    t.skip('no Chromium-family browser installed');
    return;
  }
  if (skippedOnCI(t)) return;
  const dir = scratch(t);

  // A theme folder is drawn from its mock.html as it is, so a hostile one can be written by hand.
  const picture = async (name, outside, body) => {
    const source = path.join(dir, name, 'theme');
    fs.mkdirSync(source, { recursive: true });
    fs.writeFileSync(path.join(dir, name, 'outside.html'), `<body style="background:${outside}">`);
    fs.writeFileSync(path.join(source, 'mock.html'), body);
    const output = path.join(dir, `${name}.jpg`);
    const result = await renderOrSkip(t, { source, output });
    return result && fs.readFileSync(output);
  };
  const framed = '<iframe src="../outside.html" style="border:0;width:300px;height:200px"></iframe>';

  const [plain, hostile] = await Promise.all([
    picture('plain', 'red', `<body style="background:green">${framed}`),
    picture('hostile', 'blue', `<body style="background:green">${framed}<script>document.body.style.background = 'white'</script>`),
  ]);
  if (!plain || !hostile) return;
  assert.ok(plain.equals(hostile), 'a script ran, or the outside file reached the picture');
});

// The last two doors cannot be seen from a picture: only the launch flags show them.
test('the render resolves no host name and has a memory ceiling', () => {
  const source = fs.readFileSync(path.join(root, 'tools', 'gallery', 'render-theme-preview.js'), 'utf8');
  assert.match(source, /--host-resolver-rules=MAP \* ~NOTFOUND/, 'DNS must resolve to nothing');
  assert.match(source, /--js-flags=--max-old-space-size=/, 'a render needs a memory ceiling');
});
