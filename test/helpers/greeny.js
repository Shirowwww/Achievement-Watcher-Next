'use strict';

/*
  Synthetic Greeny folders, written as its INTEGRATIONS.md (1.0.6) describes sdmc:/config/greeny.
  Every game, achievement and date here is invented.
*/

const path = require('node:path');
const { write } = require('./trophynx.js');

const INFO = [
  '# Ejemplo',
  'game = Aventura Inventada',
  '',
  '[first_shrine]',
  'name = Primer santuario',
  'desc = Completa un santuario',
  'name.en = First shrine',
  'desc.en = Complete a shrine',
  'points = 10',
  '',
  '[all_towers]',
  'name = Todas las torres',
  'desc = Activa 15 torres',
  'name.en = Every tower',
  'desc.en = Activate 15 towers',
  'points = 25',
  '',
  '[solo_es]',
  'name = Solo en español',
  'desc = <b>Sin</b> traducción',
  'points = 5',
  'tier = oro',
  '',
].join('\n');

const file = (dataDir, folder, titleId, text) => write(path.join(dataDir, folder, `${titleId}.txt`), text);
const writeInfo = (dataDir, titleId, text = INFO) => file(dataDir, 'info', titleId, text);
// [id, unix time, verified] per line, as Greeny appends them.
const unlockText = (unlocks) => unlocks.map(([id, time, verified = 1]) => `${id}|${time}|${verified}\n`).join('');
const writeUnlocked = (dataDir, titleId, unlocks) => file(dataDir, 'unlocked', titleId, unlockText(unlocks));

module.exports = { INFO, file, writeInfo, unlockText, writeUnlocked };
