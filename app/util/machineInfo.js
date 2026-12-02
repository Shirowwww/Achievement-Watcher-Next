'use strict';

/*
  The [machine] and [drives] sections of an export's diagnostics.txt: CPU, RAM, and for each drive
  holding a library or save folder its type (SSD or HDD) and space. Gathered only when the user
  exports. A drive is named by its letter on Windows and by its kernel device on Linux, never by a
  folder. Dependency-injected so the tests run without the real disks.
*/

const nodeFs = require('fs');
const nodeOs = require('os');
const path = require('path');

const UNKNOWN = 'unknown';
const MEDIA_TYPE_TIMEOUT_MS = 8000;
const GB = 1024 ** 3;

const formatGb = (bytes) => `${(bytes / GB).toFixed(1)} GB`;

function windowsDriveOf(p) {
  const match = /^([A-Za-z]):(?:[\\/]|$)/.exec(String(p || ''));
  return match ? `${match[1].toUpperCase()}:` : null;
}

// mountinfo writes a space, tab, newline or backslash inside a path as an octal escape ("\040").
function parseMountInfo(text) {
  const mounts = [];
  for (const line of String(text || '').split('\n')) {
    const [left, right] = line.split(' - ');
    if (!right) continue;
    const mountPoint = (left.split(' ')[4] || '').replace(/\\([0-7]{3})/g, (whole, octal) => String.fromCharCode(parseInt(octal, 8)));
    const [fsType, source] = right.split(' ');
    if (mountPoint.startsWith('/')) mounts.push({ mountPoint, fsType, source: source || '' });
  }
  return mounts;
}

function mountOf(p, mounts) {
  let best = null;
  for (const mount of mounts) {
    const root = mount.mountPoint;
    const inside = root === '/' ? p.startsWith('/') : p === root || p.startsWith(`${root}/`);
    if (inside && (!best || root.length >= best.mountPoint.length)) best = mount;
  }
  return best;
}

function readQuietly(fn, fallback) {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

// A partition has no queue of its own: sda2 -> sda, nvme0n1p2 -> nvme0n1, mmcblk0p1 -> mmcblk0.
function linuxDiskType(device, fs) {
  const disk = device.replace(/^((?:nvme\d+n\d+|mmcblk\d+|loop\d+))p\d+$/, '$1').replace(/^([a-z]+)\d+$/, '$1');
  for (const name of new Set([device, disk])) {
    const value = readQuietly(() => String(fs.readFileSync(`/sys/block/${name}/queue/rotational`, 'utf8')).trim(), null);
    if (value === '1') return 'HDD';
    if (value === '0') return 'SSD';
  }
  return UNKNOWN;
}

function linuxDrives(paths, { fs, mountInfo }) {
  const mounts = parseMountInfo(mountInfo === undefined ? readQuietly(() => fs.readFileSync('/proc/self/mountinfo', 'utf8'), '') : mountInfo);
  const drives = new Map();
  for (const p of paths) {
    const mount = p && p.startsWith('/') ? mountOf(p, mounts) : null;
    if (!mount || drives.has(mount.mountPoint)) continue;
    // A pool or network source names a dataset or a share, which may hold a user name: only /dev counts.
    const device = mount.source.startsWith('/dev/') ? path.posix.basename(readQuietly(() => fs.realpathSync(mount.source), mount.source)) : null;
    drives.set(mount.mountPoint, {
      name: device || `(${mount.fsType})`,
      type: device ? linuxDiskType(device, fs) : UNKNOWN,
      spaceOf: mount.mountPoint,
    });
  }
  return [...drives.values()];
}

// One PowerShell for every letter. Get-PhysicalDisk's DeviceId is the disk number Get-Partition gives.
function mediaTypeScript(letters) {
  return [
    '$ErrorActionPreference = "Stop"',
    '$types = @{}',
    'try { Get-PhysicalDisk | ForEach-Object { $types[[string]$_.DeviceId] = [string]$_.MediaType } } catch {}',
    `foreach ($l in @(${letters.map((letter) => `'${letter}'`).join(',')})) { $t = 'Unknown'; try { $n = [string]@(Get-Partition -DriveLetter $l)[0].DiskNumber; if ($types.ContainsKey($n)) { $t = $types[$n] } } catch {}; [Console]::Out.WriteLine("$l=$t") }`,
  ].join('; ');
}

function windowsMediaTypes(letters, { execFile, powershell, timeoutMs }) {
  const safe = letters.filter((letter) => /^[A-Z]$/.test(letter));
  if (safe.length === 0 || typeof execFile !== 'function') return Promise.resolve(new Map());
  return new Promise((resolve) => {
    const types = new Map();
    try {
      execFile(powershell, ['-NoProfile', '-NonInteractive', '-Command', mediaTypeScript(safe)], { windowsHide: true, timeout: timeoutMs }, (err, stdout) => {
        if (!err) {
          for (const line of String(stdout || '').split(/\r?\n/)) {
            const match = /^([A-Z])=(\w+)$/.exec(line.trim());
            if (match) types.set(match[1], match[2] === 'HDD' ? 'HDD' : match[2] === 'SSD' || match[2] === 'SCM' ? 'SSD' : UNKNOWN);
          }
        }
        resolve(types);
      });
    } catch {
      resolve(types);
    }
  });
}

async function windowsDrives(paths, options) {
  const letters = [...new Set(paths.map(windowsDriveOf).filter(Boolean))];
  const types = await windowsMediaTypes(
    letters.map((drive) => drive[0]),
    options
  );
  return letters.map((drive) => ({ name: drive, type: types.get(drive[0]) || UNKNOWN, spaceOf: `${drive}\\` }));
}

function describeDrive({ name, type, spaceOf }, fs) {
  const stats = readQuietly(() => fs.statfsSync(spaceOf), null);
  const space = stats ? `${formatGb(stats.blocks * stats.bsize)} total, ${formatGb(stats.bavail * stats.bsize)} free` : 'space unknown';
  return `${name} ${type}, ${space}`;
}

async function machineReport({
  paths = [],
  platform = process.platform,
  fs = nodeFs,
  os = nodeOs,
  execFile = require('child_process').execFile,
  powershell = 'powershell.exe',
  mountInfo,
  timeoutMs = MEDIA_TYPE_TIMEOUT_MS,
} = {}) {
  const cpus = readQuietly(() => os.cpus(), []) || [];
  const machine = {
    cpu: String((cpus[0] && cpus[0].model) || UNKNOWN).trim(),
    cpuThreads: cpus.length || UNKNOWN,
    ramTotal: formatGb(os.totalmem()),
    ramFree: formatGb(os.freemem()),
  };
  const wanted = paths.filter((p) => typeof p === 'string' && p);
  let drives = [];
  if (platform === 'win32') drives = await windowsDrives(wanted, { execFile, powershell, timeoutMs });
  else if (platform === 'linux') drives = linuxDrives(wanted, { fs, mountInfo });
  return { machine, drives: drives.map((drive) => describeDrive(drive, fs)) };
}

module.exports = { machineReport, windowsDriveOf, parseMountInfo };
