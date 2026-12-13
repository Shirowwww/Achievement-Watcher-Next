'use strict';

/*
  GFWL games on the xlive-steamworks bridge, on synthetic installs: found from xlive_steamworks.json
  and the executable carrying that title's SPAFILE, the unlocks read from achievements.bin in the
  storage folder (offline and per-profile), and a half-written file left unread.
*/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-xlsw-'));
const realLocalAppData = process.env.LOCALAPPDATA;
process.env.LOCALAPPDATA = path.join(temp, 'LocalAppData');

const xlln = require(path.join(__dirname, '..', '..', 'app', 'parser', 'xlln.js'));
const sourceIdentity = require(path.join(__dirname, '..', '..', 'app', 'util', 'sourceIdentity.js'));
const { makeBridgeFolder, bridgeState, SAMPLE_TITLE_ID, SAMPLE_TITLE_ID_HEX } = require(path.join(__dirname, '..', 'helpers', 'xlln.js'));
const { withWinePrefix, LINUX_ONLY } = require(path.join(__dirname, '..', 'helpers', 'winePrefix.js'));

xlln.setIconRoot(path.join(temp, 'icons'));

test.after(() => {
  if (realLocalAppData === undefined) delete process.env.LOCALAPPDATA;
  else process.env.LOCALAPPDATA = realLocalAppData;
  fs.rmSync(temp, { recursive: true, force: true });
});

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return file;
}

test('achievements.bin: XLSA then whole 12-byte records, anything else unread', () => {
  const state = bridgeState([[1, 1765400000], [2, 0], [1, 1765300000]]);
  assert.deepEqual([...xlln.parseBridgeState(state)], [[1, 1765300000], [2, 0]], 'the earliest time of a repeated id is kept');
  assert.equal(xlln.parseBridgeState(state.subarray(0, state.length - 5)), null, 'a record cut short');
  assert.equal(xlln.parseBridgeState(Buffer.from('XLSB')), null, 'another signature');
  assert.equal(xlln.parseBridgeState(bridgeState([])).size, 0, 'the header alone is nothing unlocked');
});

test('a bridge install is a GFWL game labelled xlive-steamworks, its unlocks from every profile', () => {
  const library = path.join(temp, 'Games');
  const game = makeBridgeFolder(library, 'Bridge Game');
  write(path.join(game, 'xlive-storage', 'xlive', 'achievements.bin'), bridgeState([[1, 1765400000]]));
  write(path.join(game, 'xlive-storage', '123456789', 'xlive', 'achievements.bin'), bridgeState([[2, 1765400500]]));
  write(path.join(game, 'xlive-storage', 'notes', 'xlive', 'achievements.bin'), bridgeState([[9, 1]]));

  const [record, ...others] = xlln.scan(library);
  assert.equal(others.length, 0);
  assert.equal(record.appid, `xlln-${SAMPLE_TITLE_ID_HEX}`);
  assert.equal(record.source, 'xlive-steamworks');
  assert.equal(sourceIdentity.libraryBadgeOf(record.source), 'xbox');
  assert.equal(record.data.storageDir, path.join(game, 'xlive-storage'));
  const unlocked = xlln.getAchievements(record.data).map((entry) => [entry.id, entry.earned_time]).sort();
  assert.deepEqual(unlocked, [['1', 1765400000], ['2', 1765400500]], 'a folder that is not an xuid is not a profile');
});

test('storage.local_dir moves the storage; the title may be a hex string', () => {
  const library = path.join(temp, 'Moved');
  const game = makeBridgeFolder(library, 'Bridge Game', { titleId: `0x${SAMPLE_TITLE_ID.toString(16)}`, storage: '..\\Saves' });
  const [record] = xlln.scan(library);
  assert.equal(record.data.storageDir, path.join(library, 'Saves'));
  assert.equal(path.dirname(game), library);
});

test('a bridge whose title no executable carries, or that keeps no local unlocks, is no game', () => {
  const library = path.join(temp, 'Refused');
  makeBridgeFolder(library, 'Other Title', { titleId: 0x11111111 });
  makeBridgeFolder(library, 'No Fallback', { settings: { title: { title_id: SAMPLE_TITLE_ID }, achievements: { local_fallback: false } } });
  makeBridgeFolder(library, 'No Title', { settings: { title: { title_id: 'abc' } } });
  assert.deepEqual(xlln.scan(library), []);
});

test('a bridge storage named as a Windows path is found inside the Wine prefix', LINUX_ONLY, () =>
  withWinePrefix(({ driveC }) => {
    const library = path.join(driveC, 'Games');
    makeBridgeFolder(library, 'Bridge Game', { storage: 'C:\\BridgeSaves' });
    write(path.join(driveC, 'BridgeSaves', 'xlive', 'achievements.bin'), bridgeState([[1, 1765400000]]));
    const [record] = xlln.scan(library);
    assert.equal(record.data.storageDir, path.join(driveC, 'BridgeSaves'));
    assert.deepEqual(xlln.getAchievements(record.data).map((entry) => entry.id), ['1']);
  }));
