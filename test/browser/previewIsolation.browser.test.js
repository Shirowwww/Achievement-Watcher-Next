'use strict';

/*
  The gallery server photographs presets nobody has read yet: a page may load the files beside it and
  nothing else on the disk. Needs a real browser (skipped with none).
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const { launchBrowser, closeBrowser, skipReason } = require('../helpers/chromium');
const { makeTempDir } = require('../helpers/tempDir');

const { renderPreview } = require(path.join(__dirname, '..', '..', 'tools', 'gallery', 'render-preview.js'));
const { renderThemePreview } = require(path.join(__dirname, '..', '..', 'tools', 'gallery', 'render-theme-preview.js'));

// The render launches its own browser: the one the shared helper proved it can start, asked once.
let proven = null;
async function browserPath(t) {
  proven ??= launchBrowser().then(async (probe) => {
    const executable = probe.browser ? probe.browser.process().spawnfile : '';
    if (probe.browser) await closeBrowser(probe.browser, probe.userDataDir);
    return { executable, failures: probe.failures };
  });
  const { executable, failures } = await proven;
  if (!executable) t.skip(skipReason(failures));
  return executable;
}

function writePreset(dir, frame) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(
    path.join(dir, 'index.html'),
    `<meta width="200" height="100"><iframe src="${frame}" style="border:0;width:200px;height:100px"></iframe>`
  );
}

test('a preset cannot show a file from outside its own folder', async (t) => {
  const browser = await browserPath(t);
  if (!browser) return;
  const dir = makeTempDir('aw-isolation-');
  // A folder of its own for each colour, so the two renders can run side by side.
  const picture = async (colour) => {
    const source = path.join(dir, colour, 'preset');
    writePreset(source, '../outside.html');
    fs.writeFileSync(path.join(dir, colour, 'outside.html'), `<body style="background:${colour}">`);
    const output = path.join(dir, `${colour}.png`);
    await renderPreview({ source, output, browser });
    return fs.readFileSync(output);
  };

  const [red, blue] = await Promise.all([picture('red'), picture('blue')]);
  assert.ok(red.equals(blue), 'the outside file changed the picture');
});

test('a preset loads its own files however its path is spelled', async (t) => {
  const browser = await browserPath(t);
  if (!browser) return;
  const dir = makeTempDir('aw-isolation-');
  const picture = async (colour, spell = (source) => source) => {
    const source = path.join(dir, colour, "PRESET~1 [é] 100% #1 'x'");
    writePreset(source, 'inside.html');
    fs.writeFileSync(path.join(source, 'inside.html'), `<body style="background:${colour}">`);
    const output = path.join(dir, `${colour}.png`);
    await renderPreview({ source: spell(source), output, browser });
    return fs.readFileSync(output);
  };
  const differ = async (first, second, spell, message) => {
    const [a, b] = await Promise.all([picture(first, spell), picture(second, spell)]);
    assert.ok(!a.equals(b), message);
  };

  // A lowercase drive letter is the harder spelling on Windows and holds every other character, so it
  // stands for the plain one too.
  const lowerDrive = process.platform === 'win32' ? (source) => source[0].toLowerCase() + source.slice(1) : undefined;
  await differ('red', 'blue', lowerDrive, 'its own frame is missing');
});

test('a theme folder given with a lowercase drive letter is drawn', { skip: process.platform !== 'win32' }, async (t) => {
  const browser = await browserPath(t);
  if (!browser) return;
  const dir = makeTempDir('aw-isolation-');
  fs.writeFileSync(path.join(dir, 'mock.html'), '<body style="background:green">');
  const output = path.join(dir, 'theme.jpg');
  await renderThemePreview({ source: dir[0].toLowerCase() + dir.slice(1), output, browser });
  assert.ok(fs.statSync(output).size > 0);
});
