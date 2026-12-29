'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { isDirectory: isDir, isWinePrefix } = require(path.join(__dirname, 'fsProbe.js'));
const manualPrefixes = require(path.join(__dirname, 'manualPrefixes.js'));

/*
  Where Windows games keep their files on Linux: one Wine prefix per launcher setup. Each source
  below only lists candidates; a candidate counts once it holds `drive_c` and `user.reg`, and two
  spellings of one folder (a symlinked Steam root, say) are kept once.
*/

function listDirs(p) {
  try {
    return fs
      .readdirSync(p, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() || entry.isSymbolicLink())
      .map((entry) => path.join(p, entry.name));
  } catch {
    return [];
  }
}

function readText(p) {
  try {
    return fs.readFileSync(p, 'utf8');
  } catch {
    return null;
  }
}

// Loaded on first use: only a Linux launcher's own files are YAML here.
function readYaml(file) {
  try {
    return require('js-yaml').load(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function xdgDirs({ env, home }) {
  return {
    data: env.XDG_DATA_HOME || path.join(home, '.local', 'share'),
    config: env.XDG_CONFIG_HOME || path.join(home, '.config'),
  };
}

// Native, the usual ~/.steam symlink, Flatpak and Snap installs of the Linux Steam client.
function steamRoots({ env, home }) {
  const { data } = xdgDirs({ env, home });
  return [
    path.join(data, 'Steam'),
    path.join(home, '.steam', 'steam'),
    path.join(home, '.var', 'app', 'com.valvesoftware.Steam', 'data', 'Steam'),
    path.join(home, 'snap', 'steam', 'common', '.local', 'share', 'Steam'),
  ].filter(isDir);
}

function steamLibraries(root) {
  const libraries = [root];
  const vdf = readText(path.join(root, 'steamapps', 'libraryfolders.vdf'));
  if (vdf) {
    for (const match of vdf.matchAll(/"path"\s+"((?:[^"\\]|\\.)*)"/g)) libraries.push(match[1].replace(/\\\\/g, '\\'));
  }
  return libraries;
}

// The folder of every Steam library that holds its Proton prefixes, one per game run under Proton.
function compatdataDirs(ctx = { env: process.env, home: os.homedir() }) {
  return steamRoots(ctx).flatMap((root) => steamLibraries(root).map((library) => path.join(library, 'steamapps', 'compatdata')));
}

function protonPrefixes(ctx) {
  const out = [];
  for (const compatdata of compatdataDirs(ctx)) {
    for (const dir of listDirs(compatdata)) {
      out.push({ path: path.join(dir, 'pfx'), kind: 'proton', appid: path.basename(dir) });
    }
  }
  return out;
}

// The Steam game a path belongs to: .../steamapps/compatdata/<appid>/... (its Proton prefix), or
// .../steamapps/common/<installdir>/... with the install manifest that names that folder.
// Each manifest's install folder and appid, in one steamapps folder. Null when it cannot be listed.
function readManifests(steamapps) {
  let names;
  try {
    names = fs.readdirSync(steamapps).filter((name) => /^appmanifest_\d+\.acf$/.test(name));
  } catch {
    return null;
  }
  return names.map((name) => {
    const text = readText(path.join(steamapps, name)) || '';
    return { installdir: /"installdir"\s+"([^"]*)"/i.exec(text)?.[1], appid: /"appid"\s+"(\d+)"/i.exec(text)?.[1] };
  });
}

// `memo`, a Map kept for the length of a scan, reads each steamapps folder's manifests once.
function steamAppidForPath(p, memo = null) {
  const parts = path.resolve(String(p || '')).split(path.sep);
  const at = parts.lastIndexOf('steamapps');
  if (at < 0 || at + 2 >= parts.length) return '';
  const steamapps = parts.slice(0, at + 1).join(path.sep) || path.sep;
  const numeric = (id) => (/^[0-9]+$/.test(String(id || '')) ? String(id) : '');
  if (parts[at + 1] === 'compatdata') return numeric(parts[at + 2]);
  if (parts[at + 1] !== 'common') return '';
  if (memo && !memo.has(steamapps)) memo.set(steamapps, readManifests(steamapps));
  const manifests = memo ? memo.get(steamapps) : readManifests(steamapps);
  const own = (manifests || []).find((manifest) => manifest.installdir === parts[at + 2]);
  return own ? numeric(own.appid) : '';
}

// Lutris keeps its game configs under ~/.config/lutris, or under its data folder when that is absent.
function lutrisGameDirs(ctx) {
  const { config, data } = xdgDirs(ctx);
  const flatpak = path.join(ctx.home, '.var', 'app', 'net.lutris.Lutris');
  return [
    path.join(config, 'lutris', 'games'),
    path.join(data, 'lutris', 'games'),
    path.join(flatpak, 'config', 'lutris', 'games'),
    path.join(flatpak, 'data', 'lutris', 'games'),
  ];
}

function lutrisPrefixes(ctx) {
  const out = [];
  for (const dir of lutrisGameDirs(ctx)) {
    let names = [];
    try {
      names = fs.readdirSync(dir).filter((name) => /\.ya?ml$/i.test(name));
    } catch {
      continue;
    }
    for (const name of names) {
      const prefix = readYaml(path.join(dir, name))?.game?.prefix;
      if (typeof prefix === 'string') out.push({ path: prefix.replace(/^~(?=\/)/, ctx.home), kind: 'lutris' });
    }
  }
  return out;
}

function heroicPrefixes(ctx) {
  const { config } = xdgDirs(ctx);
  const out = [];
  const configDirs = [path.join(config, 'heroic'), path.join(ctx.home, '.var', 'app', 'com.heroicgameslauncher.hgl', 'config', 'heroic')];
  for (const dir of configDirs) {
    let names = [];
    try {
      names = fs.readdirSync(path.join(dir, 'GamesConfig')).filter((name) => name.endsWith('.json'));
    } catch {
      continue;
    }
    for (const name of names) {
      try {
        const parsed = JSON.parse(readText(path.join(dir, 'GamesConfig', name)) || '{}');
        for (const settings of Object.values(parsed)) {
          if (settings && typeof settings.winePrefix === 'string') out.push({ path: settings.winePrefix, kind: 'heroic' });
        }
      } catch {
        /* a half-written game config is skipped, not fatal */
      }
    }
  }
  for (const dir of listDirs(path.join(ctx.home, 'Games', 'Heroic', 'Prefixes'))) out.push({ path: dir, kind: 'heroic' });
  return out;
}

// Bottles in their default folder, in a custom one (data.yml), or moved elsewhere (placeholder.yml).
function bottlesPrefixes(ctx) {
  const { data } = xdgDirs(ctx);
  const bases = [path.join(data, 'bottles'), path.join(ctx.home, '.var', 'app', 'com.usebottles.bottles', 'data', 'bottles')];
  const roots = [...bases.map((base) => path.join(base, 'bottles')), ...bases.map((base) => readYaml(path.join(base, 'data.yml'))?.custom_bottles_path)];
  return roots
    .filter(Boolean)
    .flatMap(listDirs)
    .map((dir) => ({ path: readYaml(path.join(dir, 'placeholder.yml'))?.Path || dir, kind: 'bottles' }));
}

// VODKA's Linux launcher (GTA VI): a prefix per runner in its data folder, or where its settings put it.
// umu makes the Proton one in that folder or in its pfx.
function vodkaPrefixes(ctx) {
  const { config, data } = xdgDirs(ctx);
  let chosen = {};
  try {
    chosen = (JSON.parse(readText(path.join(config, 'vodka', 'launcher-config.json')) || '{}') || {}).linux || {};
  } catch {
    /* half-written settings: the default folders still count */
  }
  return [chosen.protonPrefix, chosen.winePrefix, path.join(data, 'vodka', 'proton'), path.join(data, 'vodka', 'wine')]
    .map((dir) => (typeof dir === 'string' ? dir.replace(/^~(?=\/)/, ctx.home) : ''))
    .filter((dir) => path.isAbsolute(dir))
    .flatMap((dir) => [dir, path.join(dir, 'pfx')])
    .map((dir) => ({ path: dir, kind: 'vodka' }));
}

// XSEmu's Linux launcher (GTA VI): a prefix per runner in its data folder (launcher/src/core/WineLauncher.cpp).
function xsemuPrefixes(ctx) {
  return listDirs(path.join(xdgDirs(ctx).data, 'XSEmu', 'XSEmuLauncher', 'prefixes')).map((dir) => ({ path: path.join(dir, 'pfx'), kind: 'xsemu' }));
}

function plainWinePrefixes(ctx) {
  return [ctx.env.WINEPREFIX, path.join(ctx.home, '.wine')].filter(Boolean).map((dir) => ({ path: dir, kind: 'wine' }));
}

// `manual` is the list the user added in the first-run guide (manualPrefixes.js).
function discoverPrefixes({ env = process.env, home = os.homedir(), extra = [], manual = () => manualPrefixes.list() } = {}) {
  const ctx = { env, home };
  const candidates = [
    ...plainWinePrefixes(ctx),
    ...protonPrefixes(ctx),
    ...lutrisPrefixes(ctx),
    ...heroicPrefixes(ctx),
    ...bottlesPrefixes(ctx),
    ...vodkaPrefixes(ctx),
    ...xsemuPrefixes(ctx),
    ...[...extra, ...manual()].map((dir) => ({ path: dir, kind: 'manual' })),
  ];
  const seen = new Set();
  const prefixes = [];
  for (const candidate of candidates) {
    if (!candidate.path || !isWinePrefix(candidate.path)) continue;
    let real;
    try {
      real = fs.realpathSync(candidate.path);
    } catch {
      continue;
    }
    if (seen.has(real)) continue;
    seen.add(real);
    prefixes.push({ ...candidate, path: real });
  }
  return prefixes;
}

module.exports = { discoverPrefixes, readYaml, steamRoots, lutrisGameDirs, bottlesPrefixes, compatdataDirs, steamAppidForPath };
