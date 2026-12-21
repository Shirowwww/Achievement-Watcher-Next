'use strict';

/*
  Fails unless <outDir>/SHA256SUMS lists exactly the hashes PROXY_SHA256 pins in app/parser/uplayProxy.js,
  so a release never attaches a zip the shipped app would refuse. Read as text: no app dependency.
  Usage: node check-pins.js <outDir>
*/

const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '..', '..', 'app', 'parser', 'uplayProxy.js'), 'utf8');
const pins = Object.fromEntries([...source.matchAll(/'(uplay_r[12]_proxy(?:32|64)\.dll)':\s*'([0-9a-f]*)'/g)].map((m) => [m[1], m[2]]));
const built = Object.fromEntries(
  fs
    .readFileSync(path.join(process.argv[2] || '.', 'SHA256SUMS'), 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.trim().split(/\s+\*?/))
    .map(([hash, name]) => [name, hash])
);

let failed = 0;
for (const name of ['uplay_r1_proxy32.dll', 'uplay_r1_proxy64.dll', 'uplay_r2_proxy32.dll', 'uplay_r2_proxy64.dll']) {
  const ok = pins[name] && pins[name] === built[name];
  if (!ok) failed++;
  process.stdout.write(`${ok ? 'ok  ' : 'DIFF'} ${name} built ${built[name] || '(missing)'} pinned ${pins[name] || '(missing)'}\n`);
}
if (failed) {
  process.stdout.write('The build differs from the pins: re-pin PROXY_SHA256 if the proxy source changed on purpose.\n');
  process.exit(1);
}
