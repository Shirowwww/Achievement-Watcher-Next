'use strict';

/*
  The recompiled ports recompPorts.js knows. For each: `exe` names the executable that marks an
  install, `repos` the source repositories Quiver records for it (lowercase), `saves({ root, host,
  hostPath })` the unlock files in the order the game picks them, a portable install first, and
  `format` the reader in recompPortFormats.js. Every path comes from the port's own source code.
  `icons` says where recompPortArt.js finds the achievement pictures (none for a port that draws
  them in code). `console` is the console of the game ported, for the game page, and `detailsTitle`
  the game whose page a mod or fan game borrows. `nested` names folders of an install holding
  another port (Pikmin 2 in Open Nectar). `binary` hands the reader the file's bytes, not its text.
  `beside` is a file or folder that must sit next to a program whose name others use too, and `list`
  the port whose achievement list this one shares (the same game, recompiled by someone else).
  A Switch game also names its title id (`switchTitle`) and where its saves sit (`gameSaves`, with
  recomplauncher.json's own tokens), for TrophyNX's list (switchPorts.js). One without `format` has no
  achievements of its own; `keepsList({ root })` tells the builds that have them from those that do not.
*/

const path = require('path');
const fs = require('fs');
const { isFile: exists, readStrictText } = require(path.join(__dirname, '..', 'util', 'fsProbe.js'));

const MAX_DESCRIPTOR_BYTES = 64 * 1024;
const MAX_SETTINGS_BYTES = 256 * 1024;

// Borealis' data_location.json ({ version: 1, mode, customPath }), or null.
function readDescriptor(file) {
  try {
    if (!file || fs.statSync(file).size > MAX_DESCRIPTOR_BYTES) return null;
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
    return parsed && parsed.version === 1 && typeof parsed.mode === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

/*
  Where Borealis (Dusklight's data layer) puts a game's data: the folder a data_location.json beside
  the exe or in the default folder names (portable: <exe>\data, custom: its customPath), else the
  SDL pref path <APPDATA>\<org>\<app>, else a legacy one the game has not moved yet.
*/
function borealisFolders({ root, host, hostPath }, org, app, legacyApps = []) {
  const preferred = hostPath(host, 'APPDATA', org, app);
  const descriptor = [root && path.join(root, 'data_location.json'), preferred && path.join(preferred, 'data_location.json')].map(readDescriptor).find(Boolean);
  // A portable or custom folder is the only one the game writes: an older default file there is stale.
  if (descriptor && descriptor.mode === 'portable' && root) return [path.join(root, 'data')];
  if (descriptor && descriptor.mode === 'custom' && typeof descriptor.customPath === 'string') {
    const custom = typeof host.localPath === 'function' ? host.localPath(descriptor.customPath) : descriptor.customPath;
    if (custom && path.isAbsolute(custom)) return [custom];
  }
  return [preferred, ...legacyApps.map((legacy) => hostPath(host, 'APPDATA', org, legacy))].filter(Boolean);
}

/*
  SMS Launcher passes the game a file in its own Electron userData: SMS-Launcher-Portable beside a
  portable launcher, else "sms-launcher" (the package name, which Electron uses; "SMS Launcher", the
  product name, is read too) under %APPDATA%, or under ~/.config on Linux.
*/
function smsLauncherFolders({ root, host, hostPath }) {
  const portable = root ? path.join(root, 'SMS-Launcher-Portable') : '';
  if (portable && fs.existsSync(portable)) return [portable];
  const base = host.kind === 'linux' ? ['USERPROFILE', '.config'] : ['APPDATA'];
  return [hostPath(host, ...base, 'sms-launcher'), hostPath(host, ...base, 'SMS Launcher')].filter(Boolean);
}

const SMS_LAUNCHER = /^SMS[- ]Launcher.*\.(?:exe|appimage)$/i;

// Where the achievement pictures are fetched from, at the commit the lists were read from.
const GHOSTSHIP_ICONS = 'https://raw.githubusercontent.com/HarbourMasters/Ghostship/aefb89b85e7b78daff62b491ebb2669d2d9270f0/port/textures/achievements/';
const SMB1R_ICON_SHEET =
  'https://raw.githubusercontent.com/JHDev2006/Super-Mario-Bros.-Remastered-Public/7610559d5477c6e3606cf7c35dfeea5ffa25c1a5/Assets/Sprites/UI/AchievementIcons.png';

// DKR-R: <exe>\dkr-runtime-data with portable.txt, else %APPDATA%\DKRPort, or ~/.config/dkr-port on Linux.
function dkrFolders({ root, host, hostPath }) {
  if (root && exists(path.join(root, 'portable.txt'))) return [path.join(root, 'dkr-runtime-data')];
  const folder = host.kind === 'linux' ? hostPath(host, 'USERPROFILE', '.config', 'dkr-port') : hostPath(host, 'APPDATA', 'DKRPort');
  return folder ? [folder] : [];
}

// Pictures of Road Rash 64, at the commit its list was read from (native/assets/achievements/<id>.png).
const RR64_ICONS = 'https://raw.githubusercontent.com/linkssy2/RoadRash64Recompiled/37e33d4f832857a60a34f1369b83b32afe00d25d/native/assets/achievements/';

// RecompFrontend's get_app_folder_path(): the exe folder with portable.txt, else %LOCALAPPDATA%\<id>, or ~/.config/<id>.
function rr64Folders({ root, host, hostPath }) {
  if (root && exists(path.join(root, 'portable.txt'))) return [root];
  const folder = host.kind === 'linux' ? hostPath(host, 'USERPROFILE', '.config', 'RoadRash64Recompiled') : hostPath(host, 'LOCALAPPDATA', 'RoadRash64Recompiled');
  return folder ? [folder] : [];
}

// The game's folder is its working directory (the launcher chdirs there), so its files sit beside the exe.
const besideExe = (name) => ({ root }) => (root ? [path.join(root, name)] : []);

/*
  The FH2 mod's profiles: every User_<id>.ini in <azimuth>\fh2-mods\Achievements (its .bak and .damaged
  left out), then Achievements.txt, its report with the progress of each locked achievement. Before the
  first unlock, the offline profile's file gives the Watchdog a folder to wait on.
  shortcut: a profile created after the scan is read from the next scan on, not watched live before.
*/
const FH2_OFFLINE_PROFILE = 'User_9000000000000.ini';
const FH2_REPORT = 'Achievements.txt';
const FH2_ICONS = 'https://m.exophase.com/xbox/awards/m/';
const PSN_ICONS = 'https://m.exophase.com/psn/awards/m/';

// issn_pc keeps user/ beside its launcher, one trophies-<title id>.txt per release of a game.
const issnTrophies = (titles) => ({ root }) => (root ? titles.map((title) => path.join(root, 'user', `trophies-${title}.txt`)) : []);
const ISSN_LAUNCHER = /^(?:Play )?inFAMOUS Second Son\.exe$/i;

const MAX_PATHS_INI_BYTES = 64 * 1024;

// One key of an ini without sections that matter (Dead Nation's paths.ini), or '' when it is missing.
function iniValue(file, wanted) {
  try {
    if (fs.statSync(file).size > MAX_PATHS_INI_BYTES) return '';
    for (const line of fs.readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/)) {
      const pair = /^\s*([^=;#[\s][^=]*?)\s*=\s*"?(.*?)"?\s*$/.exec(line);
      if (pair && pair[1].toLowerCase() === wanted && pair[2]) return pair[2];
    }
  } catch {
    // No paths.ini yet: the default folder.
  }
  return '';
}

// Savage Wind: beside savagewind.exe, or ~/.local/share/savagewind for its Linux build.
function savageWindSaves({ root, host, hostPath }) {
  const data = host.kind === 'linux' ? hostPath(host, 'USERPROFILE', '.local', 'share', 'savagewind') : root;
  return data ? [path.join(data, 'achievements.txt')] : [];
}

// Dead Nation's launcher: save= of paths.ini beside the exe (relative to it), else <exe>\save.
function deadNationSaves({ root, host }) {
  if (!root) return [];
  const value = iniValue(path.join(root, 'paths.ini'), 'save');
  const absolute = /^(?:[A-Za-z]:|[\\/])/.test(value);
  const folder = !value ? path.join(root, 'save') : !absolute ? path.join(root, value) : typeof host.localPath === 'function' ? host.localPath(value) : value;
  return folder ? [path.join(folder, 'trophies.dat')] : [];
}

/*
  SulphurS16's ports: <exe>\user with portable.txt beside the exe, else %APPDATA%\<folder>, or
  ~/.local/share/<linux> on Linux. shortcut: <NAME>_HOME and the --own switch are not followed; read them if asked.
*/
function sulphurFolder({ root, host, hostPath }, folder, linux) {
  if (root && exists(path.join(root, 'portable.txt'))) return path.join(root, 'user');
  return hostPath(host, 'APPDATA', host.kind === 'linux' ? linux : folder);
}
const sulphurFile = (folder, linux, name) => (where) => [sulphurFolder(where, folder, linux)].filter(Boolean).map((user) => path.join(user, name));
// Two of them keep the unlocks with the saves, which `setting` of their settings.txt can move: one file per release of the game.
const sulphurSaves = (folder, linux, { setting, inside, titles }) => (where) => {
  const user = sulphurFolder(where, folder, linux);
  if (!user) return [];
  const value = iniValue(path.join(user, 'settings.txt'), setting);
  const moved = value && typeof where.host.localPath === 'function' ? where.host.localPath(value) : value;
  const saves = moved && path.isAbsolute(moved) ? path.join(moved, inside) : path.join(user, 'saves');
  return titles.map((title) => path.join(saves, `trophies-${title}.txt`));
};

function fh2Profiles({ root }) {
  if (!root) return [];
  const folder = path.join(root, 'fh2-mods', 'Achievements');
  let names = [];
  try {
    names = fs.readdirSync(folder).filter((name) => /^User_\w+\.ini$/i.test(name)).sort();
  } catch {
    names = [];
  }
  return [...(names.length > 0 ? names : [FH2_OFFLINE_PROFILE]), FH2_REPORT].map((name) => path.join(folder, name));
}

// SuperNova's repositories name each achievement's RetroAchievements id: the pictures are that set's.
const RA_BADGES = 'https://media.retroachievements.org/Badge/';

// SuperNova 1 and 2: beside the program (its README says user/), or ~/.local/share/<name> for a Linux build that cannot write there.
const superNovaSaves = (name, file) => ({ root, host, hostPath }) => [
  ...(root ? [path.join(root, file), path.join(root, 'user', file)] : []),
  ...(host.kind === 'linux' ? [hostPath(host, 'USERPROFILE', '.local', 'share', name, file)].filter(Boolean) : []),
];

// TotK Recomp and the ports built on it: profile/ sits beside totk.exe, achievements/ in it from 0.6.0 on.
const totkFile = (name) => ({ root }) => (root ? [path.join(root, 'profile', 'achievements', name)] : []);
// Its setup writes totk.ini from the build's own example: a build with achievements names the setting there before it first runs.
function totkOffersList({ root }) {
  const settings = (root && readStrictText(path.join(root, 'totk.ini'), MAX_SETTINGS_BYTES)) || '';
  return /^[ \t]*[#;]?[ \t]*(?:totk_)?achievements[ \t]*=/im.test(settings) && !/^[ \t]*(?:totk_)?achievements[ \t]*=[ \t]*0\b/im.test(settings);
}
const totkKeepsList = (where) => [...totkFile('goals.ini')(where), ...totkFile('unlocked.txt')(where)].some(exists) || totkOffersList(where);

const TOTK = { switchTitle: '0100F2C0115B6000', game: 'The Legend of Zelda: Tears of the Kingdom' };
const ODYSSEY = { switchTitle: '0100000000010000', game: 'Super Mario Odyssey' };
const ORIGAMI_KING = { switchTitle: '0100A3900C3E2000', game: 'Paper Mario: The Origami King' };
const SKYWARD_SWORD = { switchTitle: '01002DA013484000', game: 'The Legend of Zelda: Skyward Sword HD' };

// A Switch game recompiled without achievements of its own.
const switchPort = (id, { switchTitle, game }, name, exe, repos, gameSaves) => ({
  id,
  console: 'Nintendo Switch',
  title: `${game} (${name})`,
  detailsTitle: game,
  exe,
  repos,
  switchTitle,
  gameSaves,
});

// Nebula: <copy>/data for a portable copy, whose programs may sit in versions/<version>, else %LOCALAPPDATA%\Nebula or $XDG_DATA_HOME/Nebula.
function nebulaSaves({ root, host, hostPath }) {
  const copy = root ? [root, path.dirname(path.dirname(root))].find((folder) => exists(path.join(folder, 'portable.txt'))) : '';
  const data = copy ? path.join(copy, 'data') : hostPath(host, 'LOCALAPPDATA', 'Nebula');
  return data ? [path.join(data, 'achievements.ini')] : [];
}

module.exports = [
  {
    id: 'dusklight',
    console: 'GameCube',
    title: 'The Legend of Zelda: Twilight Princess (Dusklight)',
    exe: /^dusklight(?:\.exe)?$/i,
    repos: ['twilitrealm/dusklight'],
    format: 'keyedProgress',
    saves: (where) => borealisFolders(where, 'TwilitRealm', 'Dusklight', ['Dusk']).map((folder) => path.join(folder, 'achievements.json')),
  },
  {
    // libultraship built portable: saves sit beside the game, one file per slot A to D.
    id: 'ghostship',
    console: 'Nintendo 64',
    icons: { from: 'files', url: GHOSTSHIP_ICONS },
    title: 'Super Mario 64 (Ghostship)',
    exe: /^Ghostship(?:\.exe|\.appimage)?$/i,
    repos: ['harbourmasters/ghostship'],
    format: 'shipSlot',
    slots: true,
    saves: ({ root }) => (root ? [0, 1, 2, 3].map((slot) => path.join(root, 'saves', `save_${slot}.json`)) : []),
  },
  {
    id: 'sms',
    console: 'GameCube',
    icons: { from: 'launcher', folder: ['achievement-icons'] },
    title: 'Super Mario Sunshine (SMS Launcher)',
    exe: SMS_LAUNCHER,
    repos: ['chasem-dev/sms-launcher'],
    format: 'idTimeLines',
    saves: (where) => smsLauncherFolders(where).map((folder) => path.join(folder, 'achievements.txt')),
  },
  {
    // The Super Mario Eclipse mod, launched from the same launcher with its own list. The launcher
    // alone does not say the mod is installed: listed once it has saved an unlock (`ifSaved`).
    id: 'smseclipse',
    console: 'GameCube',
    detailsTitle: 'Super Mario Sunshine',
    icons: { from: 'launcher', folder: ['achievement-icons', 'eclipse'] },
    title: 'Super Mario Eclipse (SMS Launcher)',
    exe: SMS_LAUNCHER,
    ifSaved: true,
    repos: [],
    format: 'idTimeLines',
    saves: (where) => smsLauncherFolders(where).map((folder) => path.join(folder, 'achievements-eclipse.txt')),
  },
  {
    // Godot: user:// is %APPDATA%\SMB1R (config/name, use_custom_user_dir), or <exe>\config with portable.txt.
    id: 'smb1r',
    console: 'NES/Famicom',
    detailsTitle: 'Super Mario Bros.',
    icons: { from: 'sheet', url: SMB1R_ICON_SHEET, cell: 32 },
    title: 'Super Mario Bros. Remastered',
    exe: /^(?:SMB1R|SuperMarioBrosRemastered)\.(?:exe|x86_64|arm64)$/i,
    repos: ['jhdev2006/super-mario-bros.-remastered-public'],
    format: 'indexBits',
    saves: ({ root, host, hostPath }) =>
      root && exists(path.join(root, 'portable.txt')) ? [path.join(root, 'config', 'achievements.sav')] : [hostPath(host, 'APPDATA', 'SMB1R', 'achievements.sav')],
  },
  {
    id: 'dkrr',
    console: 'Nintendo 64',
    title: 'Diddy Kong Racing (DKR-R)',
    exe: /^DKR-R(?:\.exe|-.+\.appimage)$/i,
    repos: ['thatguymcd/dkr-r'],
    format: 'catalogueEntries',
    saves: (where) => dkrFolders(where).map((folder) => path.join(folder, 'achievements', 'progress-v1.json')),
  },
  {
    // Darhkfox/SuperMarioAllStars @ 0c49e5e: src/app/achstore.cpp (local-time dates), src/game/achievements.cpp,
    // app_win.cpp (exe folder), platform/linux/app_linux.cpp dataDir ($XDG_DATA_HOME/SuperMarioAllStars).
    id: 'smas',
    console: 'SNES/Super Famicom',
    title: 'Super Mario All-Stars (PC port)',
    exe: /^SuperMarioAllStars(?:\.exe|-.+\.appimage)?$/i,
    repos: ['darhkfox/supermarioallstars'],
    format: 'iniUnlocked',
    saves: ({ root, host, hostPath }) =>
      host.kind === 'linux' ? [hostPath(host, 'APPDATA', 'SuperMarioAllStars', 'achievements.ini')].filter(Boolean) : besideExe('achievements.ini')({ root }),
  },
  {
    // linkssy2/RoadRash64Recompiled @ 37e33d4: native/src/rr64_achievements.cpp; folder from RecompFrontend
    // @ b1a1477 (recompui/src/util/file.cpp), program id "RoadRash64Recompiled" (native/src/main.cpp).
    id: 'rr64',
    console: 'Nintendo 64',
    icons: { from: 'files', url: RR64_ICONS },
    // The game, then the port in brackets: covers and the game page look the game up without it.
    title: 'Road Rash 64 (Recompiled)',
    exe: /^RoadRash64Recompiled(?:\.exe|-.+\.appimage)?$/i,
    repos: ['linkssy2/roadrash64recompiled'],
    format: 'idList',
    saves: (where) => rr64Folders(where).map((folder) => path.join(folder, 'achievements.txt')),
  },
  {
    // Zorkats/G-Diffuser @ 257c93b: port/gdx_achievements.cpp. saves/ is beside the exe on Windows and in the
    // working directory elsewhere (assumed to be the exe folder).
    id: 'gdiffuser',
    console: 'Nintendo 64',
    title: 'F-Zero X (G-Diffuser)',
    exe: /^G-Diffuser(?:-JP)?(?:\.exe|\.appimage)?$/i,
    repos: ['zorkats/g-diffuser'],
    format: 'unlockPairs',
    saves: ({ root }) => (root ? [path.join(root, 'saves', 'achievements.txt')] : []),
  },
  {
    // SSunnKing/Open-Nectar---Pikmin-Native-PC-Port @ ae283b5: games/pikmin1/pc_port/pc_achievements.cpp, the file
    // in the working directory; launcher_main.cpp starts nectar in the install folder (nectar-pal is the PAL build).
    id: 'nectar',
    console: 'GameCube',
    title: 'Pikmin (Open Nectar)',
    exe: /^nectar(?:-pal)?(?:\.exe)?$/i,
    nested: ['pikmin2'],
    repos: ['ssunnking/open-nectar---pikmin-native-pc-port'],
    format: 'idList',
    saves: besideExe('pikmin_achievements.txt'),
  },
  {
    // Same repository and commit: games/pikmin2/pc_port/pc_achievements.cpp. Pikmin 2 lives in <install>\pikmin2,
    // its exe is pikmin2_pc (EU) or pikmin2_pc-usa once packaged, nectar2 / nectar2-pal in a build tree.
    id: 'nectar2',
    console: 'GameCube',
    title: 'Pikmin 2 (Open Nectar)',
    exe: /^(?:nectar2(?:-pal)?|pikmin2_pc(?:-usa)?)(?:\.exe)?$/i,
    repos: [],
    format: 'idList',
    saves: besideExe('pikmin2_achievements.txt'),
  },
  {
    // Trinculo54/fh2-achievements @ 884bb56: a mod for Azimuth (azimuth.exe, Forza Horizon 2's Xbox One build).
    // src/rules.cpp kDefs, src/achievements.cpp: one <azimuth>\fh2-mods\Achievements\<user>.ini per profile, UTC dates.
    id: 'fh2azimuth',
    console: 'Xbox One',
    title: 'Forza Horizon 2 (Azimuth)',
    // Goals from the rules' P(have, need); pictures are the Xbox ones Exophase serves (ids matched by title).
    exe: /^azimuth\.exe$/i,
    repos: ['trinculo54/fh2-achievements'],
    icons: { from: 'files', url: FH2_ICONS },
    format: 'fh2Mod',
    ifSaved: true,
    slots: true,
    saves: fh2Profiles,
  },
  {
    // CaduGimenes/SanctuaryPort @ c3592c5: src/runtime_services.c (trophy_record), launcher-rust/src/core/paths.rs
    // (user folder: <exe>\user by default), assets/trophies/Diablo_III.json; pictures from Exophase by title.
    // shortcut: a user folder moved by SANCTUARY_USER_DIR or the launcher's settings is not followed; read it if asked.
    id: 'sanctuary',
    console: 'PlayStation 4',
    title: 'Diablo III (SanctuaryPort)',
    exe: /^SanctuaryPort\.exe$/i,
    repos: ['cadugimenes/sanctuaryport'],
    icons: { from: 'files', url: PSN_ICONS },
    format: 'trophyIdLines',
    saves: besideExe(path.join('user', 'trophies.txt')),
  },
  {
    // Liondarkz/issn_pc @ 4c73f69: src/runtime_trophy.c, scripts/trophies.py, scripts/trophy_list.py; list and
    // pictures from PlayStation's NPWR05740_00 and Exophase. shortcut: ISSN_USER_DIR / ISSN_DATA_DIR are not followed.
    id: 'issn',
    console: 'PlayStation 4',
    title: 'inFAMOUS Second Son (issn_pc)',
    exe: ISSN_LAUNCHER,
    repos: ['liondarkz/issn_pc'],
    icons: { from: 'files', url: PSN_ICONS },
    format: 'trophyDateLines',
    slots: true,
    saves: issnTrophies(['CUSA00004', 'CUSA00223']),
  },
  {
    // The same launcher plays First Light from its own dump (NPWR06685_00): listed once it has a trophy.
    id: 'issnfl',
    console: 'PlayStation 4',
    title: 'inFAMOUS First Light (issn_pc)',
    exe: ISSN_LAUNCHER,
    ifSaved: true,
    repos: [],
    icons: { from: 'files', url: PSN_ICONS },
    format: 'trophyDateLines',
    slots: true,
    saves: issnTrophies(['CUSA00575', 'CUSA00897', 'CUSA01064']),
  },
  {
    // SulphurS16/ISS-Port @ 8d215af: crates/iss/src/trophies.rs, crates/config/src/paths.rs (#330).
    id: 'issport',
    console: 'PlayStation 4',
    title: 'inFAMOUS Second Son (ISS-Port)',
    exe: /^iss(?:\.exe)?$/i,
    beside: /^iss-launcher(?:\.exe)?$/i,
    repos: ['sulphurs16/iss-port'],
    list: 'issn',
    icons: { from: 'files', url: PSN_ICONS },
    format: 'trophyIdLines',
    saves: sulphurFile('ISS', 'iss', 'trophies.txt'),
  },
  {
    // SulphurS16/IFL-Port @ 4aa27c1: crates/ifl/src/trophies.rs.
    id: 'iflport',
    console: 'PlayStation 4',
    title: 'inFAMOUS First Light (IFL-Port)',
    exe: /^ifl(?:\.exe)?$/i,
    beside: /^ifl-launcher(?:\.exe)?$/i,
    repos: ['sulphurs16/ifl-port'],
    list: 'issnfl',
    icons: { from: 'files', url: PSN_ICONS },
    format: 'trophyIdLines',
    saves: sulphurFile('IFL', 'ifl', 'trophies.txt'),
  },
  {
    // SulphurS16/SOTC-Port @ adaa2e0: crates/runtime/src/hle/libs/savedata.rs (trophy_file), crates/config/src/paths.rs
    // (save_dirs); list NPWR13427_00. One title id whichever release is played, the others from its first versions.
    id: 'sotcport',
    console: 'PlayStation 4',
    title: 'Shadow of the Colossus (SOTC-Port)',
    exe: /^sotc(?:\.exe)?$/i,
    beside: /^sotc-launcher(?:\.exe)?$/i,
    repos: ['sulphurs16/sotc-port'],
    icons: { from: 'files', url: PSN_ICONS },
    format: 'trophyIdLines',
    slots: true,
    saves: sulphurSaves('SOTC', 'sotc', { setting: 'save_dir', inside: 'saves', titles: ['CUSA08809', 'CUSA08034', 'CUSA06648', 'CUSA08804', 'CUSA08805'] }),
  },
  {
    // SulphurS16/TLG-Port @ 0d27c1a: crates/runtime/src/hle/libs/savedata.rs (trophy_file, folder_for); list NPWR11189_00.
    id: 'tlgport',
    console: 'PlayStation 4',
    title: 'The Last Guardian (TLG-Port)',
    exe: /^tlg(?:\.exe)?$/i,
    beside: /^tlg-launcher(?:\.exe)?$/i,
    repos: ['sulphurs16/tlg-port'],
    icons: { from: 'files', url: PSN_ICONS },
    format: 'trophyIdLines',
    slots: true,
    saves: sulphurSaves('TLG', 'TLG', { setting: 'save_folder', inside: '', titles: ['CUSA03627', 'CUSA03745', 'CUSA05152', 'CUSA04936', 'CUSA04937'] }),
  },
  {
    // SulphurS16/Regaliant @ 8a2e94b: achievements.txt in crates/dsconfig/src/paths.rs's user folder; list NPWR20277_00.
    id: 'regaliant',
    console: 'PlayStation 5',
    title: "Demon's Souls (Regaliant)",
    exe: /^regaliant(?:\.exe)?$/i,
    repos: ['sulphurs16/regaliant'],
    icons: { from: 'files', url: PSN_ICONS },
    format: 'trophyIdLines',
    saves: sulphurFile('Regaliant', 'Regaliant', 'achievements.txt'),
  },
  {
    // rcostanza/dead-nation-ps4-recomp @ 9283e6d: src/runtime_services.c (trophies.dat), src/launcher.c (paths.ini);
    // list NPWR05433_00. shortcut: a DEADNATION_SAVE_DIR set by hand is not followed.
    id: 'deadnation',
    console: 'PlayStation 4',
    title: 'Dead Nation: Apocalypse Edition (Recompiled)',
    exe: /^deadnation(?:\.exe)?$/i,
    repos: ['rcostanza/dead-nation-ps4-recomp'],
    icons: { from: 'files', url: PSN_ICONS },
    format: 'trophyFlags',
    binary: true,
    saves: deadNationSaves,
  },
  {
    // Revivedx/SavageWindRecomp @ b418bd1: runtime/achievements.c (file), runtime/achievements_defs.c (list). Its
    // pictures come from the player's own dump. shortcut: SAVAGEWIND_DATA_ROOT is not followed; read it if asked.
    id: 'savagewind',
    console: 'Nintendo Switch',
    title: 'The Legend of Zelda: Breath of the Wild (Savage Wind)',
    detailsTitle: 'The Legend of Zelda: Breath of the Wild',
    exe: /^(?:savagewind(?:\.exe)?|Savage_Wind-x86_64\.AppImage)$/i,
    repos: ['revivedx/savagewindrecomp'],
    format: 'savedTimeLines',
    saves: savageWindSaves,
    switchTitle: '01007EF00011E000',
    gameSaves: ['{install}/save', '{install}/save-profiles', '{local}/savagewind/save', '{local}/savagewind/save-profiles'],
  },
  {
    // valentderah/totk-pc-recomp 0.6.0 and Dittobyte/Zonith 0.11.0: runtime/achievements.c (file and list, the same
    // in both). TOTK-Unbound and kingdom-recomp build the same totk.exe without them.
    // shortcut: goals edited in goals.ini are not followed; read it if asked.
    id: 'totk',
    console: 'Nintendo Switch',
    title: `${TOTK.game} (Recompiled)`,
    detailsTitle: TOTK.game,
    exe: /^totk(?:\.exe)?$/i,
    beside: /^(?:profile|totk\.ini|totk_xlate(?:\.exe)?)$/i,
    repos: ['valentderah/totk-pc-recomp', 'dittobyte/zonith', 'emperorrk/totk-unbound', 'aismor/kingdom-recomp'],
    format: 'namedTimeLines',
    saves: totkFile('unlocked.txt'),
    keepsList: totkKeepsList,
    switchTitle: TOTK.switchTitle,
    gameSaves: ['{install}/profile/save'],
  },
  switchPort('uitears', TOTK, 'Ultra Instinct Tears', /^UltraInstinctTears(?:Launcher)?(?:\.exe)?$/i, ['supersenad/ultra-instinct-tears'], ['{install}/userdata']),
  switchPort('ultratears', TOTK, 'UltraTears', /^UltraTears(?: Launcher)?(?:\.exe|\.AppImage)?$/i, ['kuraeow/ultratears'], ['{install}/userdata/save']),
  switchPort('totkns2e', TOTK, 'TotK NS2E', /^TotK-NS2E(?:\.exe)?$/i, [], ['{config}/TotK NS2E/saves/save', '{config}/TotK NS2E/save', '{local}/totk-ns2e/save']),
  switchPort('odysseyrecomp', ODYSSEY, 'Odyssey Recomp', /^OdysseyRecomp(?:\.exe|-.+\.AppImage)?$/i, ['rwwo8/odysseyrecomp'], ['{install}/save', '{local}/odyssey-recomp/save']),
  switchPort('powermoon', ODYSSEY, 'Power Moon Recomp', /^PowerMoonRecomp(?:\.exe|-.+\.AppImage)?$/i, ['dos-ise/power-moon-recomp-k10'], ['{install}/save', '{local}/power-moon-recomp/save']),
  switchPort('superodyssey', ODYSSEY, 'Super Odyssey PC Recomp', /^(?:SuperOdysseyRecomp(?:\.exe)?|Super\.Odyssey\.PC\.Recomp-.+\.AppImage)$/i, ['simon3sarkis/super-odyssey-pc-recomp'], ['{install}/save', '{local}/super-odyssey-pc-recomp/save']),
  switchPort('origamikingrecomp', ORIGAMI_KING, 'Origami King Recomp', /^OrigamiKingRecomp(?:\.exe|-.+\.AppImage)?$/i, ['wenvil/origamikingrecomp'], ['{install}/save']),
  switchPort('origamirecomp', ORIGAMI_KING, 'OrigamiRecomp', /^OrigamiRecomp(?:\.exe|\.AppImage)?$/i, ['gminustwo/origamirecomp'], ['{install}/user/save', '{local}/origamirecomp/user/save']),
  switchPort('pmtok', ORIGAMI_KING, 'PMTOK Recomp', /^pmtok-recomp(?:\.exe|-.+\.AppImage)?$/i, ['elkiro1311/pmtok-recompiled'], ['{install}/save', '{local}/pmtok-recomp/save']),
  switchPort('skywardrecomp', SKYWARD_SWORD, 'Skyward Recomp', /^SkywardRecomp(?:\.exe|\.AppImage)?$/i, ['ramasanjaya22/skywardrecomp'], ['{install}/save', '{local}/skywardrecomp/save']),
  switchPort('sshdrecomp', SKYWARD_SWORD, 'SSHD Recomp', /^SSHDRecomp(?:\.exe)?$/i, ['shadowrebuild/sshd-recompiled'], ['{data}/saves']),
  switchPort(
    'overcooked',
    { switchTitle: '0100F28011892000', game: 'Overcooked! All You Can Eat' },
    'Overcooked Recomp',
    /^(?:OvercookedPort(?:\.exe)?|overcooked-port)$/i,
    ['pedrocavalcanti-coder/overcooked_recomp'],
    ['{data}/saves', '{local}/overcooked-port/saves']
  ),
  switchPort('ssbuarena', { switchTitle: '01006A800016E000', game: 'Super Smash Bros. Ultimate' }, 'SSBU Arena', /^(?:ssbu_native|SSBU Arena)(?:\.exe)?$/i, ['ssbuarena/ssbu-arena'], [
    '{install}/userdata/save',
    '{install}/../userdata/save',
  ]),
  {
    // gminustwo/SuperNova1 @ 2749a69 and SuperNova2 @ d09a796: runtime/hle/ach.c (file), ach_list.c (both lists).
    id: 'supernova1',
    console: 'Nintendo Switch',
    title: 'Super Mario Galaxy (SuperNova1)',
    exe: /^(?:nova1recomp(?:\.exe)?|SuperNova1(?:-.+)?\.AppImage)$/i,
    repos: ['gminustwo/supernova1'],
    icons: { from: 'files', url: RA_BADGES },
    format: 'namedTimeLines',
    saves: superNovaSaves('supernova1', 'achievements-smg1.txt'),
  },
  {
    id: 'supernova2',
    console: 'Nintendo Switch',
    title: 'Super Mario Galaxy 2 (SuperNova2)',
    exe: /^(?:nova2recomp(?:\.exe)?|SuperNova2(?:-.+)?\.AppImage)$/i,
    repos: ['gminustwo/supernova2'],
    icons: { from: 'files', url: RA_BADGES },
    format: 'namedTimeLines',
    saves: superNovaSaves('supernova2', 'achievements-smg2.txt'),
  },
  {
    // keepvaibin/nebula @ 05ddbaf (2.0.0): runtime/src/achievements.cpp (file, list), localization/NebulaText.tsv (texts).
    // Its pictures are drawn from the player's own game files.
    id: 'nebula',
    console: 'Wii',
    title: 'Super Mario Galaxy (Nebula)',
    exe: /^(?:Nebula(?:Vk|D11)?(?:-x86-64-v2)?(?:\.exe)?|Nebula-Linux-x86_64\.AppImage)$/i,
    beside: /^(?:versions|smg_game\.dll|nebula-files\.txt|Nebula-Linux-x86_64\.AppImage)$/i,
    repos: ['keepvaibin/nebula'],
    format: 'isoPairs',
    saves: nebulaSaves,
  },
];
