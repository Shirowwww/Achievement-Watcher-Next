'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const AdmZip = require('../../app/node_modules/adm-zip');
const machineInfo = require('../../app/util/machineInfo.js');
const { formatDiagnostics } = require('../../app/util/diagnostics.js');
const { exportLogs } = require('../../app/util/logArchive.js');

const GB = 1024 ** 3;
const fakeOs = {
  totalmem: () => 16 * GB,
  freemem: () => 6.5 * GB,
  cpus: () => Array.from({ length: 8 }, () => ({ model: ' AMD Ryzen 7 5800X 8-Core Processor ' })),
};

function statfsBy(table) {
  return (target) => {
    const stats = table[target];
    if (!stats) throw Object.assign(new Error(`ENOENT ${target}`), { code: 'ENOENT' });
    return { bsize: 4096, blocks: (stats.total * GB) / 4096, bavail: (stats.free * GB) / 4096 };
  };
}

test('Windows: one row per drive letter, the media type from one PowerShell call, no folder path', async () => {
  const calls = [];
  const execFile = (file, args, options, callback) => {
    calls.push({ file, script: args[args.length - 1], timeout: options.timeout });
    callback(null, 'C=SSD\r\nD=HDD\r\n');
  };
  const report = await machineInfo.machineReport({
    platform: 'win32',
    paths: ['C:\\Users\\Jane\\AppData\\Roaming', 'd:\\SteamLibrary', 'C:\\Games', '\\\\nas\\share\\games', ''],
    os: fakeOs,
    fs: { statfsSync: statfsBy({ 'C:\\': { total: 931.5, free: 120.25 }, 'D:\\': { total: 1863, free: 900 } }) },
    execFile,
    powershell: 'powershell.exe',
  });
  assert.equal(calls.length, 1, 'every drive in a single call');
  assert.match(calls[0].script, /'C','D'/);
  assert.ok(calls[0].timeout > 0 && calls[0].timeout <= 10000, 'bounded so a slow PowerShell cannot hold the export');
  assert.deepEqual(report.machine, { cpu: 'AMD Ryzen 7 5800X 8-Core Processor', cpuThreads: 8, ramTotal: '16.0 GB', ramFree: '6.5 GB' });
  assert.deepEqual(report.drives, ['C: SSD, 931.5 GB total, 120.3 GB free', 'D: HDD, 1863.0 GB total, 900.0 GB free']);
  assert.doesNotMatch(JSON.stringify(report), /Jane|SteamLibrary|Games|nas/);
});

test('Windows: a PowerShell that fails or times out leaves the type unknown and the rest intact', async () => {
  const report = await machineInfo.machineReport({
    platform: 'win32',
    paths: ['C:\\x'],
    os: fakeOs,
    fs: { statfsSync: () => { throw new Error('EPERM'); } },
    execFile: (file, args, options, callback) => callback(Object.assign(new Error('timed out'), { killed: true }), ''),
  });
  assert.deepEqual(report.drives, ['C: unknown, space unknown']);
});

test('Windows: an unexpected media type answer reads unknown, and a drive letter cannot inject script', async () => {
  let script = '';
  const report = await machineInfo.machineReport({
    platform: 'win32',
    paths: ['E:\\a', "C';Remove-Item x;'\\b"],
    os: fakeOs,
    fs: { statfsSync: statfsBy({ 'E:\\': { total: 10, free: 5 } }) },
    execFile: (file, args, options, callback) => {
      script = args[args.length - 1];
      callback(null, 'E=Unspecified\n');
    },
  });
  assert.doesNotMatch(script, /Remove-Item/);
  assert.deepEqual(report.drives, ['E: unknown, 10.0 GB total, 5.0 GB free']);
});

const MOUNTINFO = [
  '22 1 259:2 / / rw,relatime - ext4 /dev/nvme0n1p2 rw',
  '30 22 8:17 / /mnt/games rw,relatime - ext4 /dev/sdb1 rw',
  '31 22 8:33 / /run/media/jane/Big\\040Disk rw - ntfs3 /dev/sdc1 rw',
  '32 22 0:40 / /mnt/pool rw - zfs tank/home/jane rw',
].join('\n');

test('Linux: the device under each folder, rotational from sysfs, never the mount point or folder', async () => {
  const files = {
    '/sys/block/nvme0n1/queue/rotational': '0\n',
    '/sys/block/sdb/queue/rotational': '1\n',
  };
  const report = await machineInfo.machineReport({
    platform: 'linux',
    paths: ['/home/jane/.local/share/Steam', '/mnt/games/SteamLibrary', '/run/media/jane/Big Disk/Games', '/mnt/pool/x', '/home/jane/other'],
    mountInfo: MOUNTINFO,
    os: fakeOs,
    fs: {
      readFileSync: (file) => {
        if (!(file in files)) throw new Error(`ENOENT ${file}`);
        return files[file];
      },
      realpathSync: (p) => p,
      statfsSync: statfsBy({ '/': { total: 500, free: 100 }, '/mnt/games': { total: 2000, free: 1000 }, '/run/media/jane/Big Disk': { total: 4, free: 1 }, '/mnt/pool': { total: 8, free: 2 } }),
    },
  });
  assert.deepEqual(report.drives, [
    'nvme0n1p2 SSD, 500.0 GB total, 100.0 GB free',
    'sdb1 HDD, 2000.0 GB total, 1000.0 GB free',
    'sdc1 unknown, 4.0 GB total, 1.0 GB free',
    '(zfs) unknown, 8.0 GB total, 2.0 GB free',
  ]);
  assert.doesNotMatch(JSON.stringify(report), /jane|Steam|games|Big|tank|pool/i);
});

test('Linux: a mapper device is named by the kernel device it resolves to', async () => {
  const report = await machineInfo.machineReport({
    platform: 'linux',
    paths: ['/'],
    mountInfo: '22 1 253:0 / / rw - btrfs /dev/mapper/luks-0123abcd rw',
    os: fakeOs,
    fs: {
      readFileSync: (file) => {
        if (file === '/sys/block/dm-0/queue/rotational') return '0';
        throw new Error('ENOENT');
      },
      realpathSync: () => '/dev/dm-0',
      statfsSync: statfsBy({ '/': { total: 1, free: 1 } }),
    },
  });
  assert.deepEqual(report.drives, ['dm-0 SSD, 1.0 GB total, 1.0 GB free']);
});

test('the export carries the machine sections in diagnostics.txt, masked like every other file', async () => {
  const report = await machineInfo.machineReport({
    platform: 'win32',
    paths: ['C:\\Users\\Jane'],
    os: { ...fakeOs, cpus: () => [{ model: 'CPU of C:\\Users\\Jane' }] },
    fs: { statfsSync: statfsBy({ 'C:\\': { total: 100, free: 50 } }) },
    execFile: (file, args, options, callback) => callback(null, 'C=SSD'),
  });
  const logsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-machine-logs-'));
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aw-machine-out-')), 'logs.zip');
  try {
    fs.writeFileSync(path.join(logsDir, 'renderer.log'), 'line\n');
    exportLogs({
      logsDir,
      destination: out,
      Zip: AdmZip,
      usernames: ['Jane'],
      extras: [{ name: 'diagnostics.txt', text: formatDiagnostics(report) }],
    });
    const text = new AdmZip(out).readAsText('diagnostics.txt');
    assert.match(text, /\[machine\]\n {2}cpu: CPU of C:\\Users\\\[username\]\n {2}cpuThreads: 1\n {2}ramTotal: 16\.0 GB/);
    assert.match(text, /\[drives\]\n {2}C: SSD, 100\.0 GB total, 50\.0 GB free/);
    assert.doesNotMatch(text, /Jane/);
  } finally {
    fs.rmSync(logsDir, { recursive: true, force: true });
    fs.rmSync(path.dirname(out), { recursive: true, force: true });
  }
});
