'use strict';

/*
  A preset card pages through the popup in every state, and the render tool is what makes the
  pictures. Both need a real browser (skipped with none): the card is built by gallery.js at runtime,
  and the render is a photograph of a preset page.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { describe, test: serialTest } = require('node:test');

const { sharedBrowser, launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { serveOnOpenPort } = require('../helpers/openPort');
const { makeTempDir } = require('../helpers/tempDir');

const root = path.join(__dirname, '..', '..');
const { start } = require(path.join(root, 'tools', 'site', 'serve.js'));
const { renderPreview, renderPreviews } = require(path.join(root, 'tools', 'gallery', 'render-preview.js'));

const { buildCustomPresetHtml, buildCustomPresetCss, customPresetNumbers } = require(path.join(root, 'app', 'util', 'customPreset.js'));

const inContext = sharedBrowser();

const API_HOST = 'aw-gallery.shirow.dedyn.io';
const EXAMPLE = path.join(root, 'tools', 'gallery', 'examples', 'blueprint', 'preset');

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
}

// The cases mostly wait on the page, each in a context of its own, so they run side by side.
const cases = [];
const test = (...args) => cases.push(args);

test('several states of one preset come out of one call, under the names the listing reads', async (t) => {
  // The render launches its own browser: the one the shared helper proved it can start.
  const probe = await launchBrowser();
  if (!probe.browser) return t.skip(skipReason(probe.failures));
  const browser = probe.browser.process().spawnfile;
  await closeBrowser(probe.browser, probe.userDataDir);

  const dir = makeTempDir('aw-states-');
  const output = path.join(dir, 'demo.png');

  // Each call launches a browser of its own, so they run side by side.
  const [result, single] = await Promise.all([
    renderPreviews({ source: EXAMPLE, output, states: ['normal', 'gold', 'progress'], browser }),
    renderPreview({ source: EXAMPLE, output: path.join(dir, 'single.png'), state: 'silver', browser }),
  ]);

  assert.deepEqual(Object.keys(result), ['normal', 'gold', 'progress']);
  assert.equal(result.normal.path, output);
  assert.equal(result.gold.path, path.join(dir, 'demo.gold.png'));
  assert.equal(result.progress.path, path.join(dir, 'demo.progress.png'));
  for (const picture of Object.values(result)) {
    assert.ok(picture.bytes > 1000 && picture.bytes === fs.statSync(picture.path).size);
    assert.equal(picture.width, result.normal.width);
    assert.equal(picture.height, result.normal.height);
  }
  assert.notDeepEqual(fs.readFileSync(result.gold.path), fs.readFileSync(result.normal.path), 'the gold popup is not the normal one');

  assert.deepEqual(Object.keys(single).sort(), ['bytes', 'height', 'path', 'width']);
  assert.notDeepEqual(fs.readFileSync(single.path), fs.readFileSync(result.gold.path), 'silver and gold are different popups');
});

test('a counter that is still climbing is photographed at its last number', async (t) => {
  const probe = await launchBrowser();
  if (!probe.browser) return t.skip(skipReason(probe.failures));
  const browser = probe.browser.process().spawnfile;
  await closeBrowser(probe.browser, probe.userDataDir);

  const dir = makeTempDir('aw-counter-');
  const draw = async (name, item) => {
    const options = { width: 420, canvas: { items: [{ kind: 'text', text: '{xp}', x: 340, y: 20, w: 70, size: 16, ...item }] } };
    const source = path.join(dir, name);
    fs.mkdirSync(source);
    fs.writeFileSync(path.join(source, 'index.html'), buildCustomPresetHtml(options));
    fs.writeFileSync(path.join(source, 'style.css'), buildCustomPresetCss(customPresetNumbers(options)));
    const output = path.join(dir, `${name}.png`);
    await renderPreview({ source, output, state: 'gold', browser });
    return fs.readFileSync(output);
  };
  const [still, counting] = await Promise.all([draw('still', {}), draw('counting', { enter: 'count', delay: 200, dur: 4000 })]);
  assert.deepEqual(counting, still);
});

test('an unknown state is refused before anything is drawn', async () => {
  const dir = makeTempDir('aw-states-');
  await assert.rejects(renderPreviews({ source: EXAMPLE, output: path.join(dir, 'demo.png'), states: ['normal', 'diamond'] }), /Unknown state diamond/);
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('a card pages through its states with real buttons, and only fetches what it is about to show', (t) => inContext(t, async (context) => {
  const server = await serveOnOpenPort(start, { port: 0 });
  t.after(() => server.close());

  const page = await context.newPage();
  const errors = [];
  const pictures = [];
  page.on('pageerror', (err) => errors.push(String(err.message || err)));
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (hostOf(request.url()) === API_HOST) return request.abort('failed');
    if (/\/community\/[^/]+\.png$/.test(request.url())) pictures.push(path.basename(request.url()));
    return request.continue();
  });

  await page.setViewport({ width: 1100, height: 900 });
  await page.goto(`${server.url}/gallery/?lang=en`, { waitUntil: 'domcontentloaded' });
  // The language is applied last, and draws every card again under the button being clicked.
  await page.waitForFunction(() => document.querySelector('.lang-picker') && document.querySelectorAll('[data-gallery] .preset-card').length > 0, { timeout: 20000 });

  const card = '[data-gallery] .preset-card:first-child';
  const read = () =>
    page.evaluate((selector) => {
      const node = document.querySelector(selector);
      return {
        name: node.querySelector('h3').textContent,
        src: node.querySelector('img').getAttribute('src'),
        href: node.querySelector('.preview-zoom').getAttribute('href'),
        label: node.querySelector('.state-label').textContent,
        alt: node.querySelector('img').alt,
        buttons: Array.prototype.map.call(node.querySelectorAll('button.state-step'), (button) => {
          const box = button.getBoundingClientRect();
          return { label: button.getAttribute('aria-label'), width: box.width, height: box.height, visible: getComputedStyle(button).visibility === 'visible' };
        }),
      };
    }, card);

  const first = await read();
  assert.equal(first.buttons.length, 2, 'a previous and a next button');
  for (const button of first.buttons) {
    assert.ok(button.label, 'a button needs an accessible name');
    assert.ok(button.width >= 32 && button.height >= 32 && button.visible, `a ${button.width}x${button.height} button is too small to hit`);
  }
  assert.equal(first.label, 'Normal');
  assert.match(first.src, /community\/[a-z]+\.png$/);
  assert.ok(first.alt.endsWith('(Normal)'), first.alt);

  // Nothing but the normal pictures is requested until somebody asks for a state.
  assert.deepEqual(
    pictures.filter((file) => /\.(bronze|silver|gold|platinum|progress)\.png$/.test(file)),
    [],
    'the other states are not fetched with the page'
  );

  await page.click(`${card} .state-step-next`);
  const second = await read();
  assert.equal(second.label, 'Bronze');
  assert.match(second.src, /\.bronze\.png$/);
  assert.equal(second.href, second.src, 'the link follows the picture');
  assert.ok(second.alt.endsWith('(Bronze)'), second.alt);

  // The next one was asked for in advance, the far ones were not.
  for (let wait = 0; wait < 50 && !pictures.some((file) => file.endsWith('.silver.png')); wait += 1) {
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const asked = pictures.filter((file) => /\.(bronze|silver|gold|platinum|progress)\.png$/.test(file)).map((file) => file.split('.').at(-2));
  assert.ok(asked.includes('bronze') && asked.includes('silver'), `asked for ${asked.join(', ')}`);
  assert.ok(!asked.includes('gold') && !asked.includes('platinum'), `asked too early for ${asked.join(', ')}`);

  // Paging goes the whole way round, both ways.
  const seen = [];
  for (let step = 0; step < 6; step += 1) {
    await page.click(`${card} .state-step-next`);
    seen.push((await read()).label);
  }
  assert.deepEqual(seen, ['Silver', 'Gold', '100%', 'Progress', 'Normal', 'Bronze']);
  await page.click(`${card} .state-step-prev`);
  await page.click(`${card} .state-step-prev`);
  assert.equal((await read()).label, 'Progress', 'previous wraps from normal to the last state');

  // The keyboard does it too: a button takes Enter, and the arrows work from anywhere on the card.
  await page.focus(`${card} .state-step-next`);
  await page.keyboard.press('Enter');
  assert.equal((await read()).label, 'Normal');
  await page.keyboard.press('ArrowRight');
  assert.equal((await read()).label, 'Bronze');
  await page.keyboard.press('ArrowLeft');
  assert.equal((await read()).label, 'Normal');

  // The enlarged picture is the state on show, and says which.
  await page.click(`${card} .state-step-next`);
  await page.click(`${card} .state-step-next`);
  const shown = await read();
  await page.click(`${card} .preview-zoom`);
  await page.waitForSelector('dialog.lightbox[open]', { timeout: 5000 });
  const open = await page.evaluate(() => {
    const frame = document.querySelector('dialog.lightbox[open]');
    return { src: frame.querySelector('img').getAttribute('src'), caption: frame.querySelector('.lightbox-caption').textContent };
  });
  assert.equal(open.src, shown.src);
  assert.equal(open.caption, `${shown.name} · ${shown.label}`);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('dialog.lightbox[open]'), { timeout: 5000 });

  // Drawn again by a search, the card keeps the state it was on.
  await page.type('[data-gallery-search]', shown.name.slice(0, 3));
  assert.equal((await read()).label, shown.label);

  assert.deepEqual(errors, []);
}));

// Each language shows its own names for the states and for the buttons, read from its dictionary.
test('every site language names the states and the buttons of a card', (t) => inContext(t, async (context) => {
  const server = await serveOnOpenPort(start, { port: 0 });
  t.after(() => server.close());

  const KEYS = ['presets.stateNormal', 'gallery.stateBronze', 'gallery.stateSilver', 'gallery.stateGold', 'presets.statePlatinum', 'presets.stateProgress'];
  const languages = JSON.parse(fs.readFileSync(path.join(root, 'docs', 'assets', 'i18n', 'languages.json'), 'utf8'));

  // All side by side: each in a context of its own, so none reads the choice another stored.
  await Promise.all(languages.map(async ({ code }) => {
    const own = await context.browser().createBrowserContext();
    const dictionary = JSON.parse(fs.readFileSync(path.join(root, 'docs', 'assets', 'i18n', `${code}.json`), 'utf8'));
    const page = await own.newPage();
    await page.setRequestInterception(true);
    page.on('request', (request) => (hostOf(request.url()) === API_HOST ? request.abort('failed') : request.continue()));
    await page.goto(`${server.url}/gallery/?lang=${code}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction((lang) => document.documentElement.lang === lang && document.querySelector('[data-gallery] .preset-card .state-label'), { timeout: 20000 }, code);

    const names = [];
    for (let step = 0; step < KEYS.length; step += 1) {
      names.push(await page.evaluate(() => document.querySelector('[data-gallery] .preset-card .state-label').textContent));
      await page.click('[data-gallery] .preset-card .state-step-next');
    }
    assert.deepEqual(names, KEYS.map((key) => dictionary[key]), `${code}: the state names`);
    assert.equal(await page.evaluate(() => document.querySelector('.state-step-prev').getAttribute('aria-label')), dictionary['gallery.statePrev'], `${code}: previous`);
    assert.equal(await page.evaluate(() => document.querySelector('.state-step-next').getAttribute('aria-label')), dictionary['gallery.stateNext'], `${code}: next`);
    await own.close();
  }));
}));

test('a card sits inside a phone screen with its buttons in reach, and a theme has none', (t) => inContext(t, async (context) => {
  const server = await serveOnOpenPort(start, { port: 0 });
  t.after(() => server.close());

  const page = await context.newPage();
  await page.setRequestInterception(true);
  page.on('request', (request) => (hostOf(request.url()) === API_HOST ? request.abort('failed') : request.continue()));
  await page.setViewport({ width: 375, height: 800, isMobile: true, hasTouch: true });
  await page.goto(`${server.url}/gallery/`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('[data-gallery] .preset-card').length > 0, { timeout: 20000 });

  const geometry = await page.evaluate(() => {
    const figure = document.querySelector('[data-gallery] .preset-card figure').getBoundingClientRect();
    const boxes = Array.prototype.map.call(document.querySelectorAll('[data-gallery] .preset-card:first-child .state-step, [data-gallery] .preset-card:first-child .state-label'), (node) => node.getBoundingClientRect());
    return { figure: { left: figure.left, right: figure.right }, boxes: boxes.map((box) => ({ left: box.left, right: box.right, width: box.width, height: box.height })), scroll: document.documentElement.scrollWidth };
  });
  assert.equal(geometry.boxes.length, 3);
  for (const box of geometry.boxes) {
    assert.ok(box.left >= geometry.figure.left && box.right <= geometry.figure.right, 'a control hangs outside the picture');
  }
  assert.ok(geometry.boxes.slice(0, 2).every((box) => box.width >= 32 && box.height >= 32), 'touch targets are at least 32px');
  assert.ok(geometry.scroll <= 375, 'the page does not scroll sideways');

  const themes = await context.newPage();
  await themes.goto(`${server.url}/gallery/themes/`, { waitUntil: 'domcontentloaded' });
  await themes.waitForFunction(() => document.querySelectorAll('[data-gallery] .preset-card').length > 0, { timeout: 20000 });
  assert.equal(await themes.evaluate(() => document.querySelectorAll('.state-step, .state-label').length), 0, 'a single picture looks as it always did');
  await themes.close();
}));

// The gallery page with its service answering, so the panel to send a preset is shown.
async function openWithService(t, context, answer, address = '/gallery/?lang=en') {
  const server = await serveOnOpenPort(start, { port: 0 });
  t.after(() => server.close());
  const page = await context.newPage();
  await page.setRequestInterception(true);
  page.on('request', (request) => (hostOf(request.url()) === API_HOST ? answer(request) : request.continue()));
  await page.goto(`${server.url}${address}`, { waitUntil: 'domcontentloaded' });
  return page;
}

const emptyListing = (request) => request.respond({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"presets":[]}' });

// Chooses a package whose manifest says `manifest`: a zip holding that one file, stored.
const choosePackage = (page, manifest) =>
  page.evaluate(async (written) => {
    const data = new TextEncoder().encode(JSON.stringify(written));
    const name = new TextEncoder().encode('manifest.json');
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(26, name.length, true);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint32(20, data.length, true);
    central.setUint16(28, name.length, true);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(10, 1, true);
    end.setUint32(16, 30 + name.length + data.length, true);
    const files = new DataTransfer();
    files.items.add(new File([local, name, data, central, name, end], `${written.name}.awpreset`));
    const input = document.querySelector('[data-gallery-file]');
    input.files = files.files;
    input.dispatchEvent(new Event('change'));
    await new Promise((resolve) => setTimeout(resolve, 100));
  }, manifest);

const form = (page) =>
  page.evaluate(() => ({
    name: document.querySelector('[data-upload-name]').value,
    credit: document.querySelector('[data-upload-credit]').value,
    tags: Array.from(document.querySelectorAll('[data-tag-list] .tag-chip'), (chip) => chip.firstChild.data),
    chosen: document.querySelector('[data-upload-chosen]').textContent.split(' ')[0],
  }));

test('changing the preset to send changes what the form says, except the words typed in it', (t) => inContext(t, async (context) => {
  const page = await openWithService(t, context, emptyListing);
  await page.waitForFunction(() => !document.querySelector('[data-gallery-upload]').hidden, { timeout: 20000 });
  await choosePackage(page, { name: 'Neon', author: 'Ann', tags: ['bright'] });
  assert.deepEqual(await form(page), { name: 'Neon', credit: 'Ann', tags: ['bright'], chosen: 'Neon.awpreset' });

  await choosePackage(page, { name: 'Paper', tags: ['calm'] });
  assert.deepEqual(await form(page), { name: 'Paper', credit: '', tags: ['calm'], chosen: 'Paper.awpreset' });

  await page.evaluate(() => (document.querySelector('[data-upload-name]').value = 'My own title'));
  await choosePackage(page, { name: 'Neon', author: 'Ann' });
  assert.deepEqual(await form(page), { name: 'My own title', credit: 'Ann', tags: [], chosen: 'Neon.awpreset' });

  // The page in another language still shows the file it holds.
  await page.evaluate(() => window.awI18n.set('fr'));
  assert.equal((await form(page)).chosen, 'Neon.awpreset');
}));

test('choosing another steps file renames the set, unless the sender named it', (t) => inContext(t, async (context) => {
  const server = await serveOnOpenPort(start, { port: 0 });
  t.after(() => server.close());
  const page = await context.newPage();
  await page.setRequestInterception(true);
  page.on('request', (request) =>
    hostOf(request.url()) === API_HOST
      ? request.respond({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"games":[]}' })
      : request.continue()
  );
  await page.goto(`${server.url}/gallery/steps/?lang=en`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.awSteps && window.awSteps.openUpload, { timeout: 20000 });
  const names = await page.evaluate(async () => {
    window.awSteps.openUpload('plus');
    const dialog = document.querySelector('[data-upload-name]').closest('dialog');
    const input = dialog.querySelector('input[type="file"]');
    const box = dialog.querySelector('[data-upload-name]');
    const choose = async (name) => {
      const set = { format: 'aw-next-achievement-steps', version: 2, game: { appid: '10', name }, achievements: [{ name: 'A', steps: ['One', { text: 'Two' }] }] };
      const files = new DataTransfer();
      files.items.add(new File([JSON.stringify(set)], 'steps.json'));
      input.files = files.files;
      input.dispatchEvent(new Event('change'));
      await new Promise((resolve) => setTimeout(resolve, 100));
      return box.value;
    };
    const first = await choose('Hades');
    const second = await choose('Celeste');
    box.value = 'My guide';
    return [first, second, await choose('Hades')];
  });
  assert.deepEqual(names, ['Hades', 'Celeste', 'My guide']);
}));

test('a gallery service that never answers gives way to the committed listing', (t) => inContext(t, async (context) => {
  const server = await serveOnOpenPort(start, { port: 0 });
  t.after(() => server.close());
  // No steps set is committed yet: that page shows its "Try again" instead of a card.
  for (const [address, shown] of [['/gallery/', '[data-gallery] .preset-card'], ['/gallery/steps/', '[data-retry]']]) {
    const page = await context.newPage();
    // The wait the page asks for, shortened: what is tested is that it ends.
    await page.evaluateOnNewDocument(() => {
      const real = AbortSignal.timeout.bind(AbortSignal);
      AbortSignal.timeout = () => real(300);
    });
    await page.setRequestInterception(true);
    page.on('request', (request) => (hostOf(request.url()) === API_HOST ? undefined : request.continue()));
    await page.goto(`${server.url}${address}?lang=en`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector(shown, { visible: true, timeout: 8000 });
    await page.close();
  }
}));

const reply = (request, body, status = 200) =>
  request.respond({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const PRESET = { slug: 'neon', name: 'Neon', summary: '', tags: ['bright'], file: { path: 'neon.awpreset', bytes: 10, sha256: 'a' }, preview: { file: 'community/blueprint.png', width: 10, height: 10 } };

test('one entry a card cannot be drawn from does not take the listing with it', (t) => inContext(t, async (context) => {
  const page = await openWithService(t, context, (request) => reply(request, { presets: [PRESET, { slug: 'odd', name: 'Odd' }, null] }));
  await page.waitForSelector('[data-gallery] .preset-card', { timeout: 20000 });
  const shown = await page.evaluate(() => ({
    names: Array.from(document.querySelectorAll('.preset-card h3'), (node) => node.textContent),
    chips: document.querySelectorAll('[data-gallery-tags] .chip').length,
    canSend: !document.querySelector('[data-gallery-upload]').hidden,
  }));
  assert.deepEqual(shown, { names: ['Neon'], chips: 1, canSend: true });
}));

test('an answer that is no listing gives way to the committed one', (t) => inContext(t, async (context) => {
  const page = await openWithService(t, context, (request) => reply(request, { error: 'maintenance' }));
  await page.waitForSelector('[data-gallery] .preset-card', { timeout: 8000 });
}));

test('typing in the search keeps the message of a gallery with nothing to search', (t) => inContext(t, async (context) => {
  const page = await openWithService(t, context, emptyListing);
  await page.waitForFunction(() => !document.querySelector('[data-gallery-upload]').hidden, { timeout: 20000 });
  const titles = await page.evaluate(() => {
    const title = () => document.querySelector('[data-gallery-status] h3').textContent;
    const before = title();
    const search = document.querySelector('[data-gallery-search]');
    search.value = 'neon';
    search.dispatchEvent(new Event('input'));
    return [before, title()];
  });
  assert.equal(titles[1], titles[0]);
}));

test('a preset chosen while another is being sent stays chosen, with its words', (t) => inContext(t, async (context) => {
  let sending = null;
  const page = await openWithService(t, context, (request) => {
    if (request.method() === 'POST') sending = request;
    else if (request.method() === 'OPTIONS') request.respond({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
    else emptyListing(request);
  });
  await page.waitForFunction(() => !document.querySelector('[data-gallery-upload]').hidden, { timeout: 20000 });
  await choosePackage(page, { name: 'Neon' });
  await page.evaluate(() => document.querySelector('[data-upload-send]').click());
  for (let wait = 0; !sending && wait < 100; wait += 1) await new Promise((resolve) => setTimeout(resolve, 50));
  await choosePackage(page, { name: 'Paper', tags: ['calm'] });
  await reply(sending, { status: 'pending' }, 201);
  await page.waitForFunction(() => !document.querySelector('[data-gallery-upload]').hasAttribute('data-busy'), { timeout: 8000 });
  assert.deepEqual(await form(page), { name: 'Paper', credit: '', tags: ['calm'], chosen: 'Paper.awpreset' });
}));

test('a link to a game says what went wrong when its steps cannot be loaded', (t) => inContext(t, async (context) => {
  const game = { appid: '10', name: 'Hades', steps: 2, withSteps: 1, achievements: 3, authors: 1 };
  const page = await openWithService(t, context, (request) => reply(request, request.url().endsWith('/games/10') ? '<html>' : { games: [game] }), '/gallery/steps/?lang=en&game=10');
  await page.waitForSelector('[data-ach-empty] h3', { visible: true, timeout: 20000 });
  assert.deepEqual(await page.evaluate(() => [document.querySelector('[data-ach-status]').textContent, document.querySelectorAll('[data-steps-gallery] .bone').length]), ['', 0]);

  // Neither the service nor the committed listing: the page still says so.
  const offline = await context.newPage();
  await offline.setRequestInterception(true);
  offline.on('request', (request) => (hostOf(request.url()) === API_HOST || /steps\/index\.json/.test(request.url()) ? request.abort('failed') : request.continue()));
  await offline.goto(page.url(), { waitUntil: 'domcontentloaded' });
  await offline.waitForSelector('[data-games-empty] h3', { visible: true, timeout: 8000 });
}));

test('the answer to a steps file leaves alone the one chosen since', (t) => inContext(t, async (context) => {
  let sending = null;
  const page = await openWithService(
    t,
    context,
    (request) => {
      if (request.method() === 'POST') sending = request;
      else if (request.method() === 'OPTIONS') request.respond({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } });
      else reply(request, { games: [] });
    },
    '/gallery/steps/?lang=en'
  );
  await page.waitForFunction(() => window.awSteps && window.awSteps.openUpload && window.awSteps.state.online, { timeout: 20000 });
  const choose = (name) =>
    page.evaluate(async (game) => {
      const dialog = document.querySelector('[data-upload-name]').closest('dialog');
      if (!dialog.open) window.awSteps.openUpload('plus');
      const files = new DataTransfer();
      files.items.add(new File([JSON.stringify({ format: 'aw-next-achievement-steps', version: 2, game: { appid: '10', name: game }, achievements: [{ name: 'A', steps: ['One'] }] })], 'steps.json'));
      const input = dialog.querySelector('input[type="file"]');
      input.files = files.files;
      input.dispatchEvent(new Event('change'));
      await new Promise((resolve) => setTimeout(resolve, 100));
    }, name);
  await choose('Hades');
  await page.evaluate(() => {
    document.querySelector('[data-upload-send]').click();
    document.querySelector('[data-up-close]').click();
  });
  for (let wait = 0; !sending && wait < 100; wait += 1) await new Promise((resolve) => setTimeout(resolve, 50));
  await choose('Celeste');
  await reply(sending, { status: 'pending' }, 201);
  await new Promise((resolve) => setTimeout(resolve, 400));
  const left = await page.evaluate(() => ({ name: document.querySelector('[data-upload-name]').value, status: document.querySelector('[data-up-status]').textContent, canSend: !document.querySelector('[data-upload-send]').disabled }));
  assert.deepEqual(left, { name: 'Celeste', status: '', canSend: true });
}));

test('without scripting the galleries say where the files are, not that they are loading', (t) => inContext(t, async (context) => {
  const server = await serveOnOpenPort(start, { port: 0 });
  t.after(() => server.close());
  const page = await context.newPage();
  await page.setJavaScriptEnabled(false);
  for (const gallery of ['/gallery/', '/gallery/themes/']) {
    await page.goto(`${server.url}${gallery}`, { waitUntil: 'domcontentloaded' });
    const text = await page.$eval('main', (main) => main.innerText);
    assert.doesNotMatch(text, /Loading|One moment/, gallery);
    assert.match(text, /With scripting off/, gallery);
  }
}));

describe('gallery states', { concurrency: 3 }, () => {
  for (const args of cases) serialTest(...args);
});
