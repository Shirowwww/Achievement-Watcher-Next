'use strict';

/*
  A picked sound or picture keeps the name of its file. Glued behind "file:///", a name holding "#"
  was cut there: the popup and the Settings preview stayed silent, the collection preview blank.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { fileURLToPath, pathToFileURL } = require('node:url');
const { mainProcessSource, electronDir } = require('../helpers/mainProcessSource.js');

const readUi = (name) => fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'ui', name), 'utf8');
const settingsSource = readUi('settings.js');
const SOUND = path.join(path.resolve('/sounds'), 'Fanfare #1 50%.wav');
const PICTURE = path.join(path.resolve('/pictures'), 'wall #2.png');

function cut(source, from, to) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  assert.ok(start > 0 && end > start, `the code from "${from}" was found`);
  return source.slice(start, end);
}

test('the popup plays an imported sound whatever its name', () => {
  const block = cut(mainProcessSource(), 'if (data.soundPath) {', '// Reposition mode: overlay');
  let script = '';
  const notif = {
    webContents: {
      executeJavaScript: async (code) => {
        script = code;
      },
    },
  };
  const mainRequire = (id) => require(id.startsWith('.') ? path.join(electronDir, id) : id);
  new Function('data', 'notif', 'volumePercent', 'require', 'path', '__dirname', block)({ soundPath: SOUND }, notif, 100, mainRequire, path, electronDir);

  const played = [];
  new Function('Audio', 'window', script)(
    function Audio(url) {
      played.push(fileURLToPath(url));
      this.play = async () => {};
    },
    {}
  );
  assert.deepEqual(played, [SOUND]);
});

test('Settings previews an imported sound whatever its name', () => {
  const block = cut(settingsSource, 'function previewSoundAtVolume(name) {', '\n    }\n');
  const played = [];
  const run = new Function('require', 'resolveSoundFile', 'soundForPreview', '$', 'window', 'Audio', `let previewAudioCtx = null; ${block}\n    }\nreturn previewSoundAtVolume;`);
  run(
    require,
    () => SOUND,
    (name) => name,
    () => ({ val: () => '100' }),
    {},
    function Audio(url) {
      played.push(fileURLToPath(url));
      this.play = async () => {};
    }
  )('Fanfare #1 50%.wav');
  assert.deepEqual(played, [SOUND]);
});

test('a picked collection picture shows in the editor whatever its name', () => {
  const line = cut(readUi('collections.js'), 'const fileUrl = ', '\n');
  const fileUrl = new Function('pathToFileURL', `${line}\nreturn fileUrl;`)(pathToFileURL);
  assert.equal(fileURLToPath(fileUrl(PICTURE)), PICTURE);
});
