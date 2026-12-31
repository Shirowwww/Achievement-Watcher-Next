'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const appUtil = path.join(__dirname, '..', '..', 'app', 'util');
const archive = require(path.join(appUtil, 'profileArchive.js'));
const { exportProfile } = require(path.join(appUtil, 'profileBackup.js'));
const restore = require(path.join(appUtil, 'profileRestore.js'));
const { isSaveEntry, listSaves } = require(path.join(appUtil, 'profileSaves.js'));

const OLD = Date.UTC(2026, 0, 10);
const RECENT = Date.UTC(2026, 5, 10);
const registry = { readPlaytime: () => [], mergePlaytime: () => {} };

function temp(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'aw-profile-saves-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function put(root, rel, content, mtime = OLD) {
  const file = path.join(root, ...rel.split('/'));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  fs.utimesSync(file, new Date(mtime), new Date(mtime));
  return file;
}
const read = (root, rel) => fs.readFileSync(path.join(root, ...rel.split('/')), 'utf8');

function host(root, { kind = 'native', prefix = null, user = 'player' } = {}) {
  const home = path.join(root, 'users', user);
  return {
    id: `${kind}:${root}`,
    kind,
    root: prefix,
    env: {
      APPDATA: path.join(home, 'AppData', 'Roaming'),
      LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
      PUBLIC: path.join(root, 'users', 'Public'),
      PROGRAMDATA: path.join(root, 'ProgramData'),
      USERPROFILE: home,
    },
    documents: () => path.join(home, 'Documents'),
  };
}

// A profile and a PC around it: `pc` holds the emulators' folders, `ud` is AW's own.
function machine(t, user) {
  const sandbox = temp(t);
  const pc = path.join(sandbox, 'pc');
  const ud = path.join(sandbox, 'ud');
  put(ud, 'cfg/options.ini', '[general]\ntheme=default\n');
  return { sandbox, pc, ud, home: `users/${user}`, hosts: [host(pc, { user })] };
}

async function backup(from, extra = {}) {
  const destination = path.join(from.sandbox, 'p.awbackup');
  const result = await exportProfile({ userDataDir: from.ud, destination, home: path.join(from.sandbox, 'home'), registry, saveHosts: from.hosts, ...extra });
  return { destination, result, manifest: (await archive.readManifest(destination)).manifest };
}

async function restoreOn(to, file, options = {}) {
  await restore.stageRestore(file, { userDataDir: to.ud, home: path.join(to.sandbox, 'home') });
  return restore.applyPendingRestore(to.ud, { registry, hosts: to.hosts, ...options });
}

test('emulator saves go back to the same folders under another user name, with their dates', async (t) => {
  const old = machine(t, 'old');
  put(old.pc, 'users/old/AppData/Roaming/GSE Saves/400/achievements.json', '{"A":1}');
  put(old.pc, 'users/old/AppData/Roaming/GSE Saves/400/remote/slot 1.key', 'slot');
  put(old.pc, 'users/old/AppData/Roaming/GSE Saves/400/remote/empty.sav', '');
  put(old.pc, 'users/old/AppData/Roaming/GSE Saves/settings/configs.user.ini', 'name');
  put(old.pc, 'users/Public/Documents/Steam/CODEX/620/achievements.ini', 'codex');
  put(old.pc, 'users/old/Documents/SkidRow/220/achieve.dat', 'skidrow');
  put(old.pc, 'users/old/AppData/Roaming/OtherApp/secret.txt', 'not a save');

  const { destination, manifest } = await backup(old);
  assert.equal(manifest.formatVersion, 2);
  assert.equal(manifest.saves.length, 6);
  assert.ok(!manifest.files.some((file) => file.path.includes('OtherApp')));

  const fresh = machine(t, 'new');
  const result = await restoreOn(fresh, destination);
  assert.deepEqual([result.ok, result.fileCount, result.savesKept, result.savesLeft], [true, manifest.files.length, 0, 0]);
  const placed = 'users/new/AppData/Roaming/GSE Saves/400/achievements.json';
  assert.equal(read(fresh.pc, placed), '{"A":1}');
  assert.equal(fs.statSync(path.join(fresh.pc, ...placed.split('/'))).mtimeMs, OLD);
  assert.equal(read(fresh.pc, 'users/new/AppData/Roaming/GSE Saves/400/remote/slot 1.key'), 'slot');
  assert.equal(read(fresh.pc, 'users/new/AppData/Roaming/GSE Saves/400/remote/empty.sav'), '');
  assert.equal(read(fresh.pc, 'users/Public/Documents/Steam/CODEX/620/achievements.ini'), 'codex');
  assert.equal(read(fresh.pc, 'users/new/Documents/SkidRow/220/achieve.dat'), 'skidrow');
});

test('a game played since the backup keeps its whole save, the others are put back', async (t) => {
  const pc = machine(t, 'me');
  const saves = 'users/me/AppData/Roaming/GSE Saves';
  put(pc.pc, `${saves}/400/achievements.json`, 'backup 400');
  put(pc.pc, `${saves}/400/remote/a.sav`, 'backup a');
  put(pc.pc, `${saves}/620/achievements.json`, 'backup 620');
  const { destination, manifest } = await backup(pc);

  put(pc.pc, `${saves}/400/remote/a.sav`, 'played since', RECENT);
  put(pc.pc, `${saves}/400/achievements.json`, 'older on disk', OLD - 86400000);
  put(pc.pc, `${saves}/620/achievements.json`, 'older 620', OLD - 86400000);
  put(pc.pc, `${saves}/620/remote/mine.sav`, 'only here', OLD - 86400000);
  const result = await restoreOn(pc, destination);

  assert.deepEqual([result.ok, result.savesKept, result.savesLeft, result.fileCount], [true, 1, 0, manifest.files.length - 2]);
  assert.equal(read(pc.pc, `${saves}/400/remote/a.sav`), 'played since');
  assert.equal(read(pc.pc, `${saves}/400/achievements.json`), 'older on disk');
  assert.equal(read(pc.pc, `${saves}/620/achievements.json`), 'backup 620');
  assert.equal(read(pc.pc, `${saves}/620/remote/mine.sav`), 'only here');
  const [previous] = fs.readdirSync(path.join(pc.ud, '.profile-restore', 'previous'));
  assert.equal(read(path.join(pc.ud, '.profile-restore', 'previous', previous), 'emulator-saves/windows/APPDATA/GSE Saves/620/achievements.json'), 'older 620');
});

test('saves of games without an appid are told apart by their own folder', async (t) => {
  const pc = machine(t, 'me');
  const saves = 'users/me/AppData/Roaming/NemirtingasEpicEmu/0a1b2c';
  put(pc.pc, `${saves}/Fennec/achievements.json`, 'backup F');
  put(pc.pc, `${saves}/Catnip/achievements.json`, 'backup C');
  const { destination } = await backup(pc);
  put(pc.pc, `${saves}/Fennec/achievements.json`, 'newer F', RECENT);
  fs.rmSync(path.join(pc.pc, ...saves.split('/'), 'Catnip'), { recursive: true });
  assert.equal((await restoreOn(pc, destination)).savesKept, 1);
  assert.equal(read(pc.pc, `${saves}/Fennec/achievements.json`), 'newer F');
  assert.equal(read(pc.pc, `${saves}/Catnip/achievements.json`), 'backup C');
});

test('a newer save behind a linked folder is kept', async (t) => {
  const pc = machine(t, 'me');
  const saves = 'users/me/AppData/Roaming/GSE Saves';
  put(pc.pc, `${saves}/400/achievements.json`, 'backup');
  const { destination } = await backup(pc);
  const game = path.join(pc.pc, ...saves.split('/'), '400');
  fs.rmSync(game, { recursive: true });
  put(pc.sandbox, 'synced/achievements.json', 'played since', RECENT);
  fs.symlinkSync(path.join(pc.sandbox, 'synced'), game, 'junction');
  fs.symlinkSync(path.join(pc.sandbox, 'synced'), path.join(pc.sandbox, 'synced', 'loop'), 'junction');
  assert.equal((await restoreOn(pc, destination)).savesKept, 1);
  assert.equal(read(pc.sandbox, 'synced/achievements.json'), 'played since');
});

test('a newer save whose name no backup can hold still counts as newer', async (t) => {
  const pc = machine(t, 'me');
  const saves = 'users/me/AppData/Roaming/GSE Saves';
  put(pc.pc, `${saves}/400/achievements.json`, 'backup');
  const { destination } = await backup(pc);
  put(pc.pc, `${saves}/400/achievements.json`, 'mine', OLD - 86400000);
  put(pc.pc, `${saves}/400/remote/${'x'.repeat(220)}.sav`, 'played since', RECENT);
  assert.equal((await restoreOn(pc, destination)).savesKept, 1);
  assert.equal(read(pc.pc, `${saves}/400/achievements.json`), 'mine');
});

for (const [root, account, one, other] of [
  ['users/me/AppData/Roaming/NemirtingasGalaxyEmu', '46988', '111', '222'],
  ['users/me/AppData/Roaming/NemirtingasEpicEmu', 'account', 'Fennec', 'Catnip'],
  ['ProgramData/Steam', '1234', '400', '620'],
]) {
  test(`games under an account folder are told apart, each kept whole (${root})`, async (t) => {
    const pc = machine(t, 'me');
    const saves = `${root}/${account}`;
    put(pc.pc, `${saves}/${one}/achievements.json`, 'backup');
    put(pc.pc, `${saves}/${one}/remote/a.sav`, 'backup');
    put(pc.pc, `${saves}/${other}/achievements.json`, 'other');
    const { destination } = await backup(pc);
    put(pc.pc, `${saves}/${one}/achievements.json`, 'mine', OLD - 86400000);
    put(pc.pc, `${saves}/${one}/remote/a.sav`, 'played since', RECENT);
    fs.rmSync(path.join(pc.pc, ...saves.split('/'), other), { recursive: true });
    assert.equal((await restoreOn(pc, destination)).savesKept, 1);
    assert.equal(read(pc.pc, `${saves}/${one}/achievements.json`), 'mine');
    assert.equal(read(pc.pc, `${saves}/${other}/achievements.json`), 'other');
  });
}

test('without the setting no save is read, and the file still opens in older versions', async (t) => {
  const pc = machine(t, 'me');
  put(pc.pc, 'users/me/AppData/Roaming/GSE Saves/400/achievements.json', '{}');
  const { manifest } = await backup(pc, { saveHosts: null });
  assert.equal(manifest.formatVersion, 1);
  assert.deepEqual(manifest.saves, []);
});

test('a restore stopped between the profile and the saves is finished at the next start', async (t) => {
  const old = machine(t, 'old');
  put(old.ud, 'cfg/marker.json', '"restored"');
  put(old.pc, 'users/old/AppData/Roaming/GSE Saves/400/achievements.json', 'saved');
  const { destination } = await backup(old);
  const fresh = machine(t, 'new');
  const stopped = await restoreOn(fresh, destination, {
    hooks: {
      beforeSaves: () => {
        throw new Error('power cut');
      },
    },
  });
  assert.equal(stopped.ok, false);
  const result = restore.applyPendingRestore(fresh.ud, { registry, hosts: fresh.hosts });
  assert.deepEqual([result.ok, result.savesLeft], [true, 0]);
  assert.equal(read(fresh.ud, 'cfg/marker.json'), '"restored"');
  assert.equal(read(fresh.pc, 'users/new/AppData/Roaming/GSE Saves/400/achievements.json'), 'saved');
  assert.equal(restore.applyPendingRestore(fresh.ud, { registry, hosts: fresh.hosts }), null);
});

test('a save its game holds open is left out of the backup, which still completes', async (t) => {
  const dir = temp(t);
  const rel = 'emulator-saves/windows/APPDATA/GSE Saves/400/achievements.json';
  const result = await archive.writeArchive({
    destination: path.join(dir, 'p.awbackup'),
    entries: [
      { rel: 'cfg/a.json', buffer: Buffer.from('{}') },
      { rel, abs: path.join(dir, 'gone.json'), mtime: OLD, optional: true },
    ],
    describe: () => ({}),
  });
  assert.deepEqual([result.files.map((file) => file.path), result.skipped], [['cfg/a.json'], 1]);
  await archive.readManifest(path.join(dir, 'p.awbackup'));
});

test('a save on another drive than the profile is copied when it cannot be renamed there', async (t) => {
  const old = machine(t, 'old');
  put(old.pc, 'users/old/Documents/SkidRow/220/achieve.dat', 'saved');
  const { destination } = await backup(old);
  const fresh = machine(t, 'new');
  put(fresh.pc, 'users/new/Documents/SkidRow/220/achieve.dat', 'older', OLD - 86400000);
  const rename = fs.renameSync;
  const inside = (file, root) => String(file).startsWith(root);
  t.mock.method(fs, 'renameSync', (from, to) => {
    if (inside(from, fresh.pc) !== inside(to, fresh.pc)) throw Object.assign(new Error('EXDEV'), { code: 'EXDEV' });
    return rename(from, to);
  });
  assert.deepEqual([(await restoreOn(fresh, destination)).savesLeft], [0]);
  const target = path.join(fresh.pc, 'users', 'new', 'Documents', 'SkidRow', '220');
  assert.deepEqual(fs.readdirSync(target), ['achieve.dat']);
  assert.equal(fs.readFileSync(path.join(target, 'achieve.dat'), 'utf8'), 'saved');
  assert.equal(fs.statSync(path.join(target, 'achieve.dat')).mtimeMs, OLD);
});

test('the save of a Wine prefix goes back to that prefix in the new home, or is counted as left', async (t) => {
  const old = machine(t, 'old');
  const linux = (sandbox, names) => names.map((name) => host(path.join(sandbox, 'home', name, 'drive_c'), { kind: 'proton', prefix: path.join(sandbox, 'home', name), user: 'steamuser' }));
  old.hosts = linux(old.sandbox, ['pfx-a', 'pfx-b']);
  for (const name of ['pfx-a', 'pfx-b']) put(old.sandbox, `home/${name}/drive_c/users/steamuser/AppData/Roaming/GSE Saves/400/achievements.json`, name);
  const { destination, manifest } = await backup(old);
  assert.equal(manifest.savePrefixes.length, 2);

  const fresh = machine(t, 'new');
  fresh.hosts = linux(fresh.sandbox, ['other', 'pfx-b']);
  const result = await restoreOn(fresh, destination);
  assert.deepEqual([result.ok, result.savesLeft], [true, 1]);
  assert.equal(result.warnings.length, 1);
  assert.equal(read(fresh.sandbox, 'home/pfx-b/drive_c/users/steamuser/AppData/Roaming/GSE Saves/400/achievements.json'), 'pfx-b');
  assert.equal(fs.existsSync(path.join(fresh.sandbox, 'home', 'other')), false);
});

test('an archive can only name files of the known emulator folders', async (t) => {
  assert.equal(isSaveEntry('emulator-saves/windows/APPDATA/GSE Saves/400/achievements.json'), true);
  for (const rel of [
    'emulator-saves/windows/APPDATA/Microsoft/Windows/Start Menu/Programs/Startup/x.bat',
    'emulator-saves/windows/APPDATA/GSE Saves',
    'emulator-saves/windows/APPDATA/GSE Saves/../x',
    'emulator-saves/windows/APPDATA/GSE Saves2/x',
    'emulator-saves/elsewhere/APPDATA/GSE Saves/x',
    'GSE Saves/400/achievements.json',
  ]) {
    assert.equal(isSaveEntry(rel), false, rel);
  }
  const file = path.join(temp(t), 'p.awbackup');
  const rel = 'emulator-saves/windows/APPDATA/GSE Saves/400/achievements.json';
  await archive.writeArchive({ destination: file, entries: [{ rel, buffer: Buffer.from('{}') }], describe: () => ({}) });
  await assert.rejects(archive.readManifest(file), { code: 'corrupt' });
});

test('two names Windows would write to one file are listed once', { skip: process.platform === 'win32' && 'Linux-only' }, (t) => {
  const pc = temp(t);
  put(pc, 'users/player/Documents/SkidRow/220/achieve.dat', 'a');
  put(pc, 'users/player/Documents/SKIDROW/220/achieve.dat', 'b');
  assert.equal(listSaves([host(pc)]).files.length, 1);
});
