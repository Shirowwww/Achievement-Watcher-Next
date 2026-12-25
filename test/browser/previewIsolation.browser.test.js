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

// The render launches its own browser: the one the shared helper proved it can start.
async function browserPath(t) {
  const probe = await launchBrowser();
  if (!probe.browser) {
    t.skip(skipReason(probe.failures));
    return '';
  }
  const executable = probe.browser.process().spawnfile;
  await closeBrowser(probe.browser, probe.userDataDir);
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
  const source = path.join(dir, 'preset');
  writePreset(source, '../outside.html');
  const picture = async (colour) => {
    fs.writeFileSync(path.join(dir, 'outside.html'), `<body style="background:${colour}">`);
    const output = path.join(dir, `${colour}.png`);
    await renderPreview({ source, output, browser });
    return fs.readFileSync(output);
  };

  assert.ok((await picture('red')).equals(await picture('blue')), 'the outside file changed the picture');
});

test('a preset loads its own files however its path is spelled', async (t) => {
  const browser = await browserPath(t);
  if (!browser) return;
  const dir = makeTempDir('aw-isolation-');
  const picture = async (source, colour) => {
    writePreset(source, 'inside.html');
    fs.writeFileSync(path.join(source, 'inside.html'), `<body style="background:${colour}">`);
    const output = path.join(dir, `${colour}.png`);
    await renderPreview({ source, output, browser });
    return fs.readFileSync(output);
  };

  const odd = path.join(dir, "PRESET~1 [é] 100% #1 'x'");
  assert.ok(!(await picture(odd, 'red')).equals(await picture(odd, 'blue')), 'its own frame is missing');
  if (process.platform === 'win32') {
    const lowerDrive = odd[0].toLowerCase() + odd.slice(1);
    assert.ok(!(await picture(lowerDrive, 'green')).equals(await picture(lowerDrive, 'black')), 'lowercase drive letter');
  }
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
