'use strict';

// Lists shaped like TrophyNX's for the Switch games the recompiled ports are made of. Synthetic.

const TOTK = '0100F2C0115B6000';
const ODYSSEY = '0100000000010000';

const flag = (id, name) => ({ id, name, desc: `About ${name}`, points: 10, rule: { type: 'flag', path: `flags/${id}`, target: 1 } });

// Two save slots in folders of their own, as Tears of the Kingdom writes them.
const totkList = {
  title_id: TOTK,
  name: 'The Legend of Zelda: Tears of the Kingdom',
  reader: 'json',
  save_files: ['slot_00/progress.sav', 'slot_01/progress.sav'],
  achievements: [flag('shrine', 'First Shrine'), flag('sword', 'The Blade'), { id: 'koroks', name: 'Ten Seeds', points: 10, rule: { type: 'count', paths: ['flags/k1', 'flags/k2', 'flags/k3'], target: 3 } }],
};

const odysseyList = {
  title_id: ODYSSEY,
  name: 'Super Mario Odyssey',
  reader: 'json',
  save_files: ['File0.bin', 'File1.bin'],
  achievements: [
    flag('moon', 'First Moon'),
    flag('cappy', 'Hat Trick'),
    { id: 'hours', name: 'Globetrotter', points: 10, rule: { type: 'playtime_hours', target: 3 } },
    { id: 'launches', name: 'Regular', points: 10, rule: { type: 'launches', target: 2 } },
  ],
};

const saveOf = (...met) => JSON.stringify({ flags: Object.fromEntries(met.map((id) => [id, 1])) });

module.exports = { TOTK, ODYSSEY, totkList, odysseyList, saveOf };
