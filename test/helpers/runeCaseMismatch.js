'use strict';

/*
  A RUNE achievements.ini shaped like Clair Obscur: Expedition 33's (appid 1903340): Steam's 55 API
  names in upper case, LUMIERE_MIME unlocked under that name, and a 56th section "Lumiere" the game
  asked for in its own case, unlocked, while [LUMIERE] stays locked. Synthetic names past the first three.
*/

const SCHEMA_NAMES = ['LUMIERE', 'BREAK', 'LUMIERE_MIME', ...Array.from({ length: 52 }, (_, i) => `ACH_${String(i + 4).padStart(2, '0')}`)];

function section(name, achieved) {
  return [`[${name}]`, `Achieved=${achieved ? 1 : 0}`, 'CurProgress=0', 'MaxProgress=0', `UnlockTime=${achieved ? 1765200000 : 0}`, ''];
}

function runeIni({ stray = true } = {}) {
  const names = stray ? [...SCHEMA_NAMES, 'Lumiere'] : SCHEMA_NAMES;
  const lines = SCHEMA_NAMES.flatMap((name) => section(name, name === 'LUMIERE_MIME'));
  if (stray) lines.push(...section('Lumiere', true));
  lines.push('[SteamAchievements]', ...names.map((name, index) => `${String(index).padStart(5, '0')}=${name}`), `Count=${names.length}`, '');
  return lines.join('\r\n');
}

module.exports = { SCHEMA_NAMES, runeIni };
