'use strict';
/*
  Copies TrophyNX's Save Lab engine (tools/savelab/engine.js and formats.js) into
  app/parser/trophynxEngine, adapted as app/parser/trophynxEngine/SOURCES.md describes. Run it on a
  checkout of the commit to pin, then write that commit in SOURCES.md.

  node tools/sync-trophynx-engine.js <TrophyNX checkout>
*/
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const FILES = ['engine.js', 'formats.js'];
const REPO = 'https://github.com/Imp3r1us/TrophyNX';

// The repository forbids em and en dashes; they only appear in comments and messages there.
const adapt = (text) => text.replace(/\r\n?/g, '\n').replace(/[\u2013\u2014]/g, '-');

// A list is downloaded data: upstream's address pattern takes exponential time on "main" and a run of " ]".
const SLOW_ADDRESS = String.raw`(?:\s*\]\s*(?:[+-]\s*(?:0x)?[0-9a-f]{1,16})?)*`;
const FAST_ADDRESS = String.raw`(?:\s*\](?:\s*[+-]\s*(?:0x)?[0-9a-f]{1,16})?)*`;

function withFastAddress(file, text) {
  if (file !== 'engine.js' || text.includes(FAST_ADDRESS)) return text;
  if (!text.includes(SLOW_ADDRESS)) throw new Error('parseMemAddress changed upstream: check its pattern, then update this script');
  return text.replace(SLOW_ADDRESS, () => FAST_ADDRESS);
}

function header(file, commit) {
  return `// From TrophyNX (${REPO}, GPL-2.0-or-later), tools/savelab/${file} at ${commit}: see SOURCES.md.\n`;
}

function main() {
  const root = process.argv[2];
  const savelab = root && path.join(root, 'tools', 'savelab');
  if (!savelab || !FILES.every((file) => fs.existsSync(path.join(savelab, file)))) {
    console.error('usage: node tools/sync-trophynx-engine.js <TrophyNX checkout>');
    process.exit(2);
  }
  const commit = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const target = path.join(__dirname, '..', 'app', 'parser', 'trophynxEngine');
  fs.mkdirSync(target, { recursive: true });
  for (const file of FILES) {
    const text = withFastAddress(file, adapt(fs.readFileSync(path.join(savelab, file), 'utf8')));
    fs.writeFileSync(path.join(target, file), header(file, commit) + text);
  }
  console.log(`copied ${FILES.join(', ')} at ${commit}: update SOURCES.md if the commit changed`);
}

main();
