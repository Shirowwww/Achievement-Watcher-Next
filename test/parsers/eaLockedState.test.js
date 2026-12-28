'use strict';

// The EA log rotates: a game it no longer lists only has its unlocks in the cache, which a scan
// rewrites. A state file locked during that scan must keep what it holds.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');
const { whileLocked } = require('../helpers/failingFile.js');

const ea = require('../../app/parser/ea.js');

const SET = '196716_1234567_50844';

test('a kept EA game whose state is locked for a moment keeps its unlocks', () => {
  const userData = makeTempDir('aw-ea-locked-');
  ea.setUserDataPath(userData);
  const logs = path.join(userData, 'Electronic Arts', 'EA Desktop', 'Logs');
  fs.mkdirSync(logs, { recursive: true });
  const log = path.join(logs, ea.EA_VERBOSE_LOG_NAME);
  fs.writeFileSync(
    log,
    [
      'Launched game details: titleName[Synthetic Game] offerId[Origin.OFR.50.0001234] masterTitleId[1234567]',
      `<AchievementSet Name="${SET}" GameName="Synthetic Game"><Achievement Id="1" Name="First" Count="1" GrantDate="2026-09-01T10:00:00Z" ImageId="achieve:${SET}-1"/></AchievementSet>`,
    ].join('\n')
  );
  const earned = () => ea.readEaAchievementStates(logs).map(({ snapshot }) => snapshot['1']?.earned === true);
  assert.deepEqual(earned(), [true]);
  fs.writeFileSync(log, 'a new log, without this game\n');

  whileLocked(path.join(ea.cacheRoot(), '1234567', 'state.json'), earned);

  assert.deepEqual(earned(), [true]);
});
