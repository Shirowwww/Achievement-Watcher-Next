'use strict';

/*
  options.ini is documented as hand-editable, and app/settings.js reads it as `options.<section>.<key>`
  with no check that the section is there. A file missing one header threw on the first read, the
  catch replaced the WHOLE configuration with defaults, and it wrote that over the original - so one
  bad line reset the theme, the Steam account, the sources and the onboarding flag, irrecoverably.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const settings = require('../../app/settings.js');

function withConfig(contents) {
  const userData = makeTempDir('aw-settings-');
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  fs.writeFileSync(path.join(userData, 'cfg', 'options.ini'), contents, 'utf8');
  settings.setUserDataPath(userData);
  return { userData, file: path.join(userData, 'cfg', 'options.ini') };
}

const COMPLETE = `[achievement]
lang=english
[general]
theme=user:MyTheme
startWithWindows=false
onboardingCompleted=true
[achievement_source]
legitSteam=2
[steam]
main=76561198000000000
[overlay]
hotkey=Ctrl+Shift+K
`;

test('a settings file missing a section keeps every setting it does have', () => {
  // Exactly the file above with [overlay] and its key removed.
  const withoutOverlay = COMPLETE.replace('[overlay]\nhotkey=Ctrl+Shift+K\n', '');
  const { file } = withConfig(withoutOverlay);
  const options = settings.load();

  assert.equal(options.general.theme, 'user:MyTheme');
  assert.equal(options.general.startWithWindows, false);
  assert.equal(options.general.onboardingCompleted, true);
  assert.equal(String(options.achievement_source.legitSteam), '2');
  assert.equal(options.steam.main, '76561198000000000');
  // The missing section itself is filled in from defaults, and only it.
  assert.equal(options.overlay.hotkey, 'Ctrl+Shift+K');
  assert.equal(options.overlay.notificationPreset, 'AW Next');

  // And the file on disk still describes the same settings.
  const rewritten = fs.readFileSync(file, 'utf8');
  assert.match(rewritten, /theme\s*=\s*user:MyTheme/);
});

test('every section a load can touch survives being absent', () => {
  // One at a time: the point is that no single missing header can take the others with it.
  const sections = ['achievement', 'general', 'achievement_source', 'steam', 'overlay'];
  for (const section of sections) {
    const stripped = COMPLETE.split(/\r?\n/)
      .filter((line, index, lines) => {
        const header = lines.slice(0, index + 1).findLast((l) => l.startsWith('['));
        return header !== `[${section}]`;
      })
      .join('\n');
    withConfig(stripped);
    const options = settings.load();
    for (const name of sections) {
      assert.equal(typeof options[name], 'object', `[${name}] missing after dropping [${section}]`);
    }
  }
});

test('a first run with no settings file writes defaults and backs nothing up', () => {
  const userData = makeTempDir('aw-settings-firstrun-');
  settings.setUserDataPath(userData);

  const options = settings.load();
  assert.equal(options.general.theme, 'default');
  assert.equal(options.general.onboardingCompleted, false); // only a missing file starts onboarding
  assert.equal(fs.existsSync(path.join(userData, 'cfg', 'options.ini')), true);
  assert.equal(fs.existsSync(path.join(userData, 'cfg', 'options.ini.bak')), false);
});

test('the settings file is replaced atomically, never truncated in place', async () => {
  const { userData, file } = withConfig(COMPLETE);
  const options = settings.load();
  await settings.save(options);
  assert.equal(fs.existsSync(file), true);
  // No temp file is left behind next to it.
  const leftovers = fs.readdirSync(path.join(userData, 'cfg')).filter((name) => name.endsWith('.tmp'));
  assert.deepEqual(leftovers, []);
});

// A copied profile or a backup tool can leave options.ini read-only; Windows then refuses the rename.
test('a read-only settings file is still saved', async () => {
  const { file } = withConfig(COMPLETE);
  const options = settings.load();
  fs.chmodSync(file, 0o444);
  options.achievement.showHidden = !options.achievement.showHidden;
  await settings.save(options);
  assert.equal(settings.load().achievement.showHidden, options.achievement.showHidden);
});

// Another process saving the file, or an antivirus scan, can hold it for a moment: a read refused
// then is retried, never taken as a broken file to replace with defaults.
test('a settings file locked for a moment is read again, not reset', (t) => {
  const { file } = withConfig(COMPLETE);
  const realRead = fs.readFileSync;
  let refused = 0;
  t.mock.method(fs, 'readFileSync', (target, ...rest) => {
    if (target === file && refused < 2) {
      refused += 1;
      throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });
    }
    return realRead(target, ...rest);
  });

  const options = settings.load();

  assert.equal(refused, 2);
  assert.equal(options.general.theme, 'user:MyTheme');
  assert.match(realRead(file, 'utf8'), /theme\s*=\s*user:MyTheme/);
});

test('a settings file that stays locked is never replaced by the defaults, at load or at the next save', async (t) => {
  const { file } = withConfig(COMPLETE);
  const realRead = fs.readFileSync;
  const locked = t.mock.method(fs, 'readFileSync', (target, ...rest) => {
    if (target === file) throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' });
    return realRead(target, ...rest);
  });

  const options = settings.load();
  locked.mock.restore();

  assert.equal(options.general.onboardingCompleted, true, 'only a missing file starts onboarding');
  await assert.rejects(settings.save(options), /could not be read/);
  assert.equal(fs.readFileSync(file, 'utf8'), COMPLETE);

  await settings.save(settings.load());
  assert.equal(settings.load().general.theme, 'user:MyTheme', 'once read again, it saves as usual');
});

// A capture folder on a network share came back as \NAS\share, so the captures went to the local disk.
test('a network folder or a doubled backslash comes back from the file as it was saved', async () => {
  withConfig(COMPLETE);
  const options = settings.load();
  for (const dir of ['\\\\NAS\\share\\captures', '\\\\NAS\\a=b', 'D:\\\\clips\\\\', 'D:\\clips\\#best', 'D:\\a\\;b', 'D:\\clips\\']) {
    options.souvenir.dir = dir;
    await settings.save(options);
    assert.equal(settings.load().souvenir.dir, dir);
    await settings.save(settings.load());
    assert.equal(settings.load().souvenir.dir, dir, 'and it stays so at the next save');
  }
});

// A full or read-only profile at the very first start: the window has to open all the same.
test('a first run that cannot write its settings file still starts on the defaults', (t) => {
  const userData = makeTempDir('aw-settings-readonly-');
  settings.setUserDataPath(userData);
  const refused = t.mock.method(fs, 'writeFileSync', () => {
    throw Object.assign(new Error('EROFS: read-only file system'), { code: 'EROFS' });
  });

  const options = settings.load();
  refused.mock.restore();

  assert.equal(options.overlay.notificationPreset, 'AW Next');
});

// The key that opens them can be missing for one start: a Linux keyring that has not answered yet, or
// a Windows key file that did not open. Saving any setting then erased the password and both keys.
test('a password that could not be opened this time is kept by the next save', async (t) => {
  const aes = require('../../app/util/aes.js');
  const before = process.env.AW_SECRET;
  t.after(() => {
    if (before === undefined) delete process.env.AW_SECRET;
    else process.env.AW_SECRET = before;
    aes.resetKeyCache();
  });
  withConfig(COMPLETE);
  process.env.AW_SECRET = 'a1'.repeat(32);
  const options = settings.load();
  options.emulator.loginPassword = 'hunter2';
  options.translation.deeplKey = 'deepl-key';
  await settings.save(options);

  delete process.env.AW_SECRET;
  aes.resetKeyCache();
  const locked = settings.load();
  assert.equal(locked.emulator.loginPassword, '');
  locked.achievement.showHidden = true;
  locked.translation.geminiKey = 'typed-now';
  await settings.save(locked);

  process.env.AW_SECRET = 'a1'.repeat(32);
  const reopened = settings.load();
  assert.equal(reopened.emulator.loginPassword, 'hunter2');
  assert.equal(reopened.translation.deeplKey, 'deepl-key');
  assert.equal(reopened.translation.geminiKey, 'typed-now');
});

// What a power cut leaves of a file that was being replaced: nothing, or its length in zero bytes.
for (const [state, contents] of [['empty', ''], ['zeroed', '\0'.repeat(4096)], ['blank', '\r\n  \n']]) {
  test(`an ${state} settings file is read from its .bak, which stays`, () => {
    const { file } = withConfig(contents);
    fs.writeFileSync(`${file}.bak`, COMPLETE);

    assert.equal(settings.load().general.theme, 'user:MyTheme');

    assert.match(fs.readFileSync(file, 'utf8'), /theme=user:MyTheme/, 'the settings file is whole again');
    assert.equal(fs.readFileSync(`${file}.bak`, 'utf8'), COMPLETE);
  });
}

test('a zeroed settings file with no usable .bak gives the defaults and none of its zero bytes', async () => {
  const { file } = withConfig('\0'.repeat(4096));
  fs.writeFileSync(`${file}.bak`, '\0'.repeat(10));

  const options = settings.load();
  await settings.save(options);

  assert.equal(options.overlay.hotkey, 'Ctrl+Shift+K');
  assert.equal(fs.readFileSync(file, 'utf8').includes('\0'), false);
});

// Notepad's "Unicode" and PowerShell's Out-File write UTF-16: every setting read as missing, then the next save erased them.
test('a settings file saved as UTF-16 keeps its settings and is written back as UTF-8', async () => {
  const { file } = withConfig('');
  const littleEndian = Buffer.from(`\ufeff${COMPLETE}`, 'utf16le');
  for (const bytes of [littleEndian, Buffer.from(littleEndian).swap16()]) {
    fs.writeFileSync(file, bytes);
    const options = settings.load();
    assert.equal(options.general.theme, 'user:MyTheme');
    assert.equal(options.steam.main, '76561198000000000');
    assert.equal(fs.readFileSync(file, 'utf8'), COMPLETE, 'the Watchdog and the main process read it too');
    await settings.save(options);
    assert.equal(settings.load().general.theme, 'user:MyTheme');
  }
});
