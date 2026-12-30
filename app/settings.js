'use strict';

const appPath = __dirname;
const path = require('path');
const ini = require('./util/ini');
const fs = require('fs');
const aes = require(path.join(appPath, 'util/aes.js'));
const { writeFileAtomicSync, readStoreSync, readFileRetrySync } = require(path.join(appPath, 'util/replaceFile.js'));
const { decodeText, utf16Encoding } = require(path.join(appPath, 'util/textBytes.js'));
const { optionsFile } = require(path.join(appPath, 'util/dataLayout.js'));
const notificationPlacement = require(path.join(appPath, 'util/notificationPlacement.js'));
const playtimeText = require(path.join(appPath, 'util/playtimeText.js'));
const { normalize, defaults, ...schemaDefaults } = require(path.join(appPath, 'util/settingsSchema.js'));

let filename;
module.exports.setUserDataPath = (p) => {
  if (p) filename = optionsFile(p);
};

/*
  A crash or a full disk during a plain writeFileSync leaves a truncated options.ini behind, which
  costs the settings it lost on the next launch; a complete file moved into place cannot produce one
  (replaceFile.js, read-only files included).
*/
function writeOptionsFile(options) {
  writeFileAtomicSync(filename, ini.stringify(options));
}

const isBlank = (text) => !/[^\s\0\ufeff]/.test(text);

/*
  A power cut can leave options.ini empty or full of zero bytes. That parses as a file with every
  setting missing, so its .bak is put back when there is one; without it the text is simply empty.
*/
function restoreBlankOptions(file, text) {
  if (!isBlank(text)) return text;
  let kept = '';
  try {
    kept = fs.readFileSync(`${file}.bak`, 'utf8');
  } catch {
    return '';
  }
  if (isBlank(kept)) return '';
  try {
    writeFileAtomicSync(file, kept);
  } catch (err) {
    console.log(`could not restore ${file} from its .bak: ${err}`);
  }
  return kept;
}

// Read as UTF-8 everywhere, so a UTF-16 file is written back as UTF-8: a save would erase it all.
function convertUtf16Options(file, text) {
  if (!text.startsWith('\ufffd\ufffd')) return text;
  const bytes = readFileRetrySync(file);
  if (!utf16Encoding(bytes)) return text;
  const converted = decodeText(bytes);
  try {
    writeFileAtomicSync(file, converted);
  } catch (err) {
    console.log(`could not convert ${file} to UTF-8: ${err}`);
  }
  return converted;
}

// The text of options.ini as the app and the Watchdog parse it, given what a UTF-8 read returned.
module.exports.usableOptionsText = (file, text) => restoreBlankOptions(file, convertUtf16Options(file, text));

Object.assign(module.exports, { normalize, defaults, ...schemaDefaults });

const TRANSLATION_KEYS = ['deeplKey', 'geminiKey'];

// Set while the session runs on defaults because the settings file is there but could not be read.
let unreadFile = '';

// The encrypted values this session could not open, by key name: a save puts them back as they were.
let sealedValues = {};

module.exports.load = () => {
  let options;
  sealedValues = {};
  try {
    options = normalize(ini.parse(module.exports.usableOptionsText(filename, readFileRetrySync(filename, 'utf8'))));
    unreadFile = '';

    // The translators' keys, encrypted the same way.
    for (const name of TRANSLATION_KEYS) {
      if (!options.translation[name]) continue;
      try {
        options.translation[name] = aes.decrypt(options.translation[name]);
      } catch {
        sealedValues[name] = options.translation[name];
        options.translation[name] = '';
      }
    }

    // Emulator Steam-login password - AES-encrypted on disk.
    if (options.emulator && typeof options.emulator.loginPassword === 'string' && options.emulator.loginPassword.includes(':')) {
      try {
        options.emulator.loginPassword = aes.decrypt(options.emulator.loginPassword);
      } catch {
        sealedValues.loginPassword = options.emulator.loginPassword;
        options.emulator.loginPassword = '';
      }
    }
  } catch (err) {
    console.log(`failed to load settings: ${err}`);
    // Locked or refused says nothing about its contents: it is left alone, and save() will not replace it.
    if (err && err.code && err.code !== 'ENOENT') {
      unreadFile = filename;
      options = defaults();
      options.general.onboardingCompleted = true;
      return options;
    }
    unreadFile = '';
    // Everything below replaces the user's whole configuration with defaults. Keep whatever was
    // there as options.ini.bak first: it is the only copy, and a file this code could not read is
    // still one a person can.
    try {
      if (filename && fs.existsSync(filename)) fs.copyFileSync(filename, `${filename}.bak`);
    } catch (backupErr) {
      console.log(`could not keep ${filename}.bak before resetting settings: ${backupErr}`);
    }
    options = defaults();
    // A read-only or full profile must not keep the app from starting.
    try {
      writeOptionsFile(options);
    } catch (writeErr) {
      console.log(`could not write ${filename}: ${writeErr}`);
    }
  }

  return options;
};

/*
  Keys under [general] that only the main process ever writes: which update was skipped, until
  when one was postponed, and the note an automatic install leaves for the next start. The
  renderer holds its own copy of the settings for the whole session and saves it whole, so without this a later save of any unrelated setting wrote back the stale values
  it had loaded and silently undid "skip this version". The main process passes
  { keepMainOwnedKeys: false } when it is the one changing them.
*/
const MAIN_OWNED_GENERAL_KEYS = ['skippedVersion', 'updatePostponedVersion', 'updatePostponedUntil', 'nightlyOfferedAt', 'autoUpdateInstalled', 'autoUpdateHidden', 'autoUpdateFailed'];

function carryMainOwnedKeys(options) {
  let onDisk;
  try {
    onDisk = ini.parse(readStoreSync(filename, 'utf8'));
  } catch {
    return; // no file yet, or unreadable: there is nothing to preserve
  }
  const stored = (onDisk && onDisk.general) || {};
  if (!options.general) options.general = {};
  for (const key of MAIN_OWNED_GENERAL_KEYS) {
    if (Object.prototype.hasOwnProperty.call(stored, key)) options.general[key] = stored[key];
    else delete options.general[key];
  }
}

module.exports.MAIN_OWNED_GENERAL_KEYS = MAIN_OWNED_GENERAL_KEYS;

module.exports.save = (config, { keepMainOwnedKeys = true } = {}) => {
  return new Promise((resolve, reject) => {
    if (unreadFile && unreadFile === filename) return reject(new Error(`${filename} could not be read at startup, restart AW Next to change settings`));
    let options;
    try {
      options = JSON.parse(JSON.stringify(config)); // deep copy: mutations below must not touch the caller's object.
      if (keepMainOwnedKeys) carryMainOwnedKeys(options);

      // Encrypt the emulator Steam-login password before it touches disk (kept plaintext in memory).
      if (options.emulator && typeof options.emulator.loginPassword === 'string' && options.emulator.loginPassword.length > 0) {
        options.emulator.loginPassword = aes.encrypt(config.emulator.loginPassword);
      } else if (options.emulator && sealedValues.loginPassword) options.emulator.loginPassword = sealedValues.loginPassword;

      for (const name of TRANSLATION_KEYS) {
        if (options.translation && options.translation[name]) options.translation[name] = aes.encrypt(config.translation[name]);
        else if (options.translation && sealedValues[name]) options.translation[name] = sealedValues[name];
      }

      if (!options.steam) options.steam = {};
      delete options.steam.apiKey;
      // Held as text everywhere: an object here would become one ini section per preset name.
      if (options.overlay) {
        options.overlay.notificationPresetPlacement = notificationPlacement.normalizePresetPlacements(options.overlay.notificationPresetPlacement);
      }
      if (options.notification) playtimeText.normalizePlaytimeTexts(options.notification);

    } catch (err) {
      return reject(err);
    }
    writeOptionsFile(options);
    // Tell the main process to reload its cached config (loaded once at startup, kept in memory
    // otherwise). Also require()d by the main process itself, where ipcRenderer is absent, so guard it.
    try {
      const { ipcRenderer } = require('electron');
      if (ipcRenderer) ipcRenderer.send('config-saved');
    } catch {}
    return resolve();
  });
};
