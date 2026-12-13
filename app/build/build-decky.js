'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawnSync } = require('child_process');

/*
  The Decky plugin's installable ZIP: one achievement-watcher/ folder with what Decky loads. Node
  only, no package from app/, so the nightly's plugin job can run it with just decky/ installed.
  `--verify <zip>` checks an existing archive.
*/

const ROOT = path.resolve(__dirname, '../../decky');
const FOLDER = 'achievement-watcher';
const FILES = ['plugin.json', 'package.json', 'main.py', 'README.md', 'dist/index.js'];
const EXPECTED = FILES.map((file) => `${FOLDER}/${file}`);
const DEFAULT_OUT = path.resolve(__dirname, '../dist/aw-next-decky.zip');

function dosDateTime(date) {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { time, day };
}

function zipBuffer(entries, date = new Date()) {
  const { time, day } = dosDateTime(date);
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const packed = zlib.deflateRawSync(data);
    const crc = zlib.crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(day, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBytes, packed);
    centrals.push(central, nameBytes);
    offset += local.length + nameBytes.length + packed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

// Names and contents from the central directory, enough to check what an archive holds.
function readZip(buffer) {
  const endAt = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (endAt < 0) throw new Error('not a ZIP archive');
  const count = buffer.readUInt16LE(endAt + 10);
  let at = buffer.readUInt32LE(endAt + 16);
  const entries = [];
  for (let i = 0; i < count; i += 1) {
    if (buffer.readUInt32LE(at) !== 0x02014b50) throw new Error('broken ZIP directory');
    const method = buffer.readUInt16LE(at + 10);
    const size = buffer.readUInt32LE(at + 20);
    const nameLength = buffer.readUInt16LE(at + 28);
    const extra = buffer.readUInt16LE(at + 30) + buffer.readUInt16LE(at + 32);
    const localAt = buffer.readUInt32LE(at + 42);
    const name = buffer.toString('utf8', at + 46, at + 46 + nameLength);
    const dataAt = localAt + 30 + buffer.readUInt16LE(localAt + 26) + buffer.readUInt16LE(localAt + 28);
    const raw = buffer.subarray(dataAt, dataAt + size);
    entries.push({ name, data: method === 8 ? zlib.inflateRawSync(raw) : Buffer.from(raw) });
    at += 46 + nameLength + extra;
  }
  return entries;
}

// The problems with an archive, none when Decky can install it.
function zipProblems(buffer) {
  let entries;
  try {
    entries = readZip(buffer);
  } catch (err) {
    return [err.message];
  }
  const names = entries.map((entry) => entry.name);
  const problems = [];
  for (const name of EXPECTED) if (!names.includes(name)) problems.push(`missing ${name}`);
  for (const name of names) if (!EXPECTED.includes(name)) problems.push(`unexpected ${name}`);
  const byName = new Map(entries.map((entry) => [entry.name, entry.data]));
  const bundle = byName.get(`${FOLDER}/dist/index.js`);
  if (bundle && bundle.length === 0) problems.push('dist/index.js is empty');
  for (const file of ['plugin.json', 'package.json']) {
    const data = byName.get(`${FOLDER}/${file}`);
    try {
      if (data) JSON.parse(data.toString('utf8'));
    } catch {
      problems.push(`${file} is not JSON`);
    }
  }
  return problems;
}

function packagePlugin({ pluginRoot = ROOT, out = DEFAULT_OUT } = {}) {
  const entries = FILES.map((file) => {
    const source = path.join(pluginRoot, file);
    if (!fs.existsSync(source) || !fs.statSync(source).isFile()) throw new Error(`missing plugin file: ${file}`);
    return { name: `${FOLDER}/${file}`, data: fs.readFileSync(source) };
  });
  const buffer = zipBuffer(entries);
  const problems = zipProblems(buffer);
  if (problems.length) throw new Error(`the plugin ZIP is wrong: ${problems.join(', ')}`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, buffer);
  return out;
}

function run(command, args) {
  // npm and npx are .cmd shims on Windows, which only start through a shell; the arguments are constants.
  const result =
    process.platform === 'win32'
      ? spawnSync([command, ...args].join(' '), { cwd: ROOT, stdio: 'inherit', shell: true })
      : spawnSync(command, args, { cwd: ROOT, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed (exit ${result.status})`);
}

function main(argv = process.argv.slice(2)) {
  const verifyAt = argv.indexOf('--verify');
  if (verifyAt >= 0) {
    const problems = zipProblems(fs.readFileSync(argv[verifyAt + 1]));
    if (problems.length) throw new Error(problems.join(', '));
    return argv[verifyAt + 1];
  }
  const outAt = argv.indexOf('--out');
  if (!fs.existsSync(path.join(ROOT, 'node_modules', '@decky', 'rollup'))) run('npm', ['install', '--no-audit', '--no-fund']);
  run('npx', ['tsc', '--noEmit']);
  run('npx', ['rollup', '-c']);
  return packagePlugin({ out: outAt >= 0 ? path.resolve(argv[outAt + 1]) : DEFAULT_OUT });
}

if (require.main === module) {
  try {
    process.stdout.write(`${main()}\n`);
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    process.exitCode = 1;
  }
}

module.exports = { packagePlugin, zipBuffer, readZip, zipProblems, EXPECTED, FOLDER };
