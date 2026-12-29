'use strict';

const os = require('os');
const path = require('path');

/*
  Where the Linux builds of the emulators keep their files. A native build (package, AppImage) uses
  its XDG folder; the Flatpak build the same folder inside its sandbox, ~/.var/app/<id>/<data|config>.
  On Windows these emulators live in folders the hosts of winHosts.js already cover, so there is
  nothing to add.
*/
const EMULATORS = {
  rpcs3: { xdg: 'config', name: 'rpcs3', flatpak: 'net.rpcs3.RPCS3' },
  shadps4: { xdg: 'data', name: 'shadPS4', flatpak: 'net.shadps4.shadPS4' },
  xenia: { xdg: 'data', name: 'Xenia' },
  retroarch: { xdg: 'config', name: 'retroarch', flatpak: 'org.libretro.RetroArch' },
  // .NET's ApplicationData is ~/.config; Ryubing's Flatpak id, then the one before Ryubing.
  ryujinx: { xdg: 'config', name: 'Ryujinx', flatpak: 'io.github.ryubing.Ryujinx' },
  ryujinxLegacy: { xdg: 'config', name: 'Ryujinx', flatpak: 'org.ryujinx.Ryujinx' },
  eden: { xdg: 'data', name: 'eden' },
  citron: { xdg: 'data', name: 'citron' },
  sudachi: { xdg: 'data', name: 'sudachi' },
  suyu: { xdg: 'data', name: 'suyu' },
  yuzu: { xdg: 'data', name: 'yuzu', flatpak: 'org.yuzu_emu.yuzu' },
  // VODKA's Linux launcher (GTA VI): its settings, not its saves.
  vodka: { xdg: 'config', name: 'vodka' },
  // PengVIn (GTA VI): what it records, its settings, and its default mods folder.
  pengvin: { xdg: 'state', name: 'PengVIn' },
  pengvinConfig: { xdg: 'config', name: 'PengVIn' },
  pengvinData: { xdg: 'data', name: 'PengVIn' },
};

const XDG_DEFAULTS = {
  config: { variable: 'XDG_CONFIG_HOME', segments: ['.config'] },
  data: { variable: 'XDG_DATA_HOME', segments: ['.local', 'share'] },
  state: { variable: 'XDG_STATE_HOME', segments: ['.local', 'state'] },
};

function xdgAppDirs(emulator, { platform = process.platform, env = process.env, home = os.homedir() } = {}) {
  const app = EMULATORS[emulator];
  if (!app || platform === 'win32') return [];
  const xdg = XDG_DEFAULTS[app.xdg];
  const dirs = [path.join(env[xdg.variable] || path.join(home, ...xdg.segments), app.name)];
  if (app.flatpak) dirs.push(path.join(home, '.var', 'app', app.flatpak, app.xdg, app.name));
  return dirs;
}

module.exports = { xdgAppDirs };
