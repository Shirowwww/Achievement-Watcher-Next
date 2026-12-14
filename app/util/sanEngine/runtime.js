'use strict';

/*
  A SAN custom runtime: the card stylesheet and pictures a .san carries in `customfiles/`, described
  by its `san-runtime.json`, or the Xbox Series X adapter recognised from the theme's logo bytes.
  Ported from PSerban93/Achievements (utils/san-custom-runtime.js). Nothing in it runs: the
  stylesheet is checked so it can only draw, the pictures only replace the adapter's laurels.
*/

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const engine = require('./engine.js');
const { toCardUnits, withoutFontFaces } = require('./cardCss.js');

const MANIFEST = 'san-runtime.json';
const RUNTIME_DIR = 'customfiles';
const XBOX_ADAPTER = 'xbox-series-x-v1';
const XBOX_PRESET = 'xboxone';
const ASSET_KEYS = ['rareLaurel', 'platinumLaurel'];
const LIMITS = { manifestBytes: 32 * 1024, stylesBytes: 1024 * 1024, assetBytes: 16 * 1024 * 1024 };
const BOUNDS = { size: [10, 2000], offset: [0, 200], paintPadding: [0, 200] };
const COMPAT_DIR = path.join(__dirname, 'compat', 'xbox-series-x');
// The bundled adapter's own dimensions, as the original theme draws in SAN.
const XBOX_DIMENSIONS = { width: 420, height: 50, offset: 20 };
const XBOX_PAINT_PADDING = 80;

// SHA-256 of the logos the original Xbox Series X theme ships: a filename alone proves nothing.
const XBOX_LOGO_HASHES = new Set([
  '12266cc6b1b3f2cb0716613d39e4576ca95ad4abfa5589760639df447cacd37e',
  '75780092e3600c545dc579c52b71a8778a7a293e80de2a0e03c6071487ab55e1',
  '8924dce39bc56e7e72acb0d9b8d7cdc22b85e4423da0abda554f18b213a52415',
]);

const RUNTIME_FILE_RE = /\.(?:css|gif|png|webp|svg)$/i;
const ASSET_FILE_RE = /\.(?:gif|png|webp|svg)$/i;

// A path inside the archive, or '' when it could reach anywhere else.
function archivePath(value) {
  if (typeof value !== 'string' || !value || value.length > 260 || /[\x00-\x1f:#?*<>|"]/.test(value)) return '';
  const name = value.replace(/\\/g, '/');
  if (name.startsWith('/') || name.split('/').some((part) => !part || part === '..' || part === '.')) return '';
  return name;
}

// Whether an archive entry belongs to a runtime at all (kept aside from the theme's own assets).
function isRuntimeEntry(name) {
  return name === MANIFEST || (name.startsWith(`${RUNTIME_DIR}/`) && RUNTIME_FILE_RE.test(name));
}

function bounded(value, [min, max]) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function cleanDimensions(raw) {
  if (raw == null) return null;
  if (!raw || typeof raw !== 'object') throw new Error('invalid dimensions');
  if (!bounded(raw.width, BOUNDS.size) || !bounded(raw.height, BOUNDS.size) || !bounded(raw.offset, BOUNDS.offset)) throw new Error('invalid dimensions');
  return { width: raw.width, height: raw.height, offset: raw.offset };
}

let sanImages = null;
// SAN's own pictures a card names by `../../../img/<name>`, as the bundled stylesheets inline them.
function knownSanImages() {
  if (sanImages) return sanImages;
  const grab = (file, prop) => {
    try {
      const match = new RegExp(`${prop}:\\s*(url\\("data:[^"]+"\\))`).exec(fs.readFileSync(path.join(__dirname, file), 'utf8'));
      return match ? match[1] : '';
    } catch {
      return '';
    }
  };
  sanImages = { 's.svg': grab('layouts/xboxone.css', '--s'), 'base64.png': grab('base.css', '--base64') };
  return sanImages;
}

const FORBIDDEN_CSS = /[\\<]|@import|@namespace|@charset|expression\s*\(|javascript:|vbscript:|-moz-binding|behavior\s*:|image-set\s*\(|src\s*\(/i;
const DATA_URL_RE = /^data:(?:image\/(?:png|gif|webp|jpeg|svg\+xml)|font\/[a-z0-9-]+)[;,][^"'()\s]*$/i;

/*
  A runtime stylesheet as the preset draws it, or '' when it is refused: no import, no escape, no
  URL but a fragment, a data URI or one of SAN's own pictures, so it can neither fetch nor run.
*/
function runtimeCss(text) {
  if (typeof text !== 'string' || !text.trim() || Buffer.byteLength(text, 'utf8') > LIMITS.stylesBytes) return '';
  let css = withoutFontFaces(text.replace(/\r\n?/g, '\n').replace(/\/\*[\s\S]*?\*\//g, ''));
  if (FORBIDDEN_CSS.test(css)) return '';
  const calls = (css.match(/url\s*\(/gi) || []).length;
  let accepted = 0;
  css = css.replace(/url\(\s*(['"]?)([^'"()]*)\1\s*\)/gi, (whole, quote, target) => {
    const value = target.trim();
    const san = /^(?:\.\.\/)+img\/([\w.-]+)$/.exec(value);
    let out = '';
    if (/^#[A-Za-z][\w-]*$/.test(value)) out = `url(${value})`;
    else if (DATA_URL_RE.test(value)) out = `url("${value}")`;
    else if (san && knownSanImages()[san[1]]) out = knownSanImages()[san[1]];
    if (out) accepted += 1;
    return out || whole;
  });
  if (accepted !== calls) return '';
  return toCardUnits(css);
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function bundledRecord(name) {
  const file = path.join(COMPAT_DIR, name);
  return { name, size: fs.statSync(file).size, read: () => fs.readFileSync(file) };
}

function presetOf(theme) {
  return String((theme.customisation && theme.customisation.preset) || '').trim().toLowerCase();
}

// The original Xbox Series X theme, from its authored identity and its logo's bytes, or explicitly.
function recogniseOriginal(theme, lookupFile) {
  if (presetOf(theme) !== XBOX_PRESET || theme.usecustomfiles === false) return null;
  if (theme.achievementsCompatibility !== XBOX_ADAPTER) {
    const label = String(theme.label || '').trim().toUpperCase();
    const folder = String(theme.userthemedir || '');
    if (label !== 'XBOX SERIES X' && !/^XboxSeriesX_(?:Main_main|Rare_rare|Plat_plat)$/i.test(folder)) return null;
    const icons = theme.customisation.customicons;
    const logo = icons && icons.xboxone && icons.xboxone.logo;
    const record = typeof logo === 'string' ? lookupFile(logo) : null;
    if (!record || record.size > LIMITS.assetBytes || !XBOX_LOGO_HASHES.has(sha256(record.read()))) return null;
  }
  return {
    preset: XBOX_PRESET,
    adapter: XBOX_ADAPTER,
    styles: bundledRecord('styles.css'),
    assets: { rareLaurel: bundledRecord('xbox_laurel_rare.gif'), platinumLaurel: bundledRecord('xbox_laurel_mythic.gif') },
    dimensions: { ...XBOX_DIMENSIONS },
    paintPadding: XBOX_PAINT_PADDING,
  };
}

/*
  What a .san's runtime is: `standard` (none), `missing` (the theme asks for custom files but brought
  no manifest), `disabled`, `invalid` (with `error`), or `ready` with the files to install.
  `manifest` is the manifest record, `files` maps a clean archive path to its record, `lookupFile`
  finds a theme asset by the value naming it.
*/
function inspect({ theme, manifest = null, files = new Map(), lookupFile = () => null }) {
  if (!manifest) {
    const original = recogniseOriginal(theme, lookupFile);
    if (original) return { status: 'ready', runtime: original };
    return { status: theme.usecustomfiles === true ? 'missing' : 'standard' };
  }
  if (theme.usecustomfiles === false) return { status: 'disabled' };
  try {
    if (manifest.size > LIMITS.manifestBytes) throw new Error('manifest too large');
    let parsed;
    try {
      parsed = JSON.parse(manifest.read().toString('utf8'));
    } catch {
      throw new Error('manifest is not JSON');
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('manifest is not an object');
    const preset = presetOf(theme);
    if (parsed.version !== 1 || typeof parsed.preset !== 'string' || parsed.preset.toLowerCase() !== preset || !engine.LAYOUT_IDS.includes(preset)) {
      throw new Error('version or base card does not match');
    }
    const adapter = parsed.adapter == null || parsed.adapter === '' ? '' : parsed.adapter;
    if (adapter && (adapter !== XBOX_ADAPTER || preset !== XBOX_PRESET)) throw new Error('unsupported adapter');
    const stylesName = archivePath(parsed.styles);
    const styles = stylesName.startsWith(`${RUNTIME_DIR}/`) && stylesName.endsWith('.css') ? files.get(stylesName) : null;
    if (!styles) throw new Error('stylesheet missing');
    if (styles.size > LIMITS.stylesBytes) throw new Error('stylesheet too large');
    if (!runtimeCss(styles.read().toString('utf8'))) throw new Error('stylesheet refused');
    const rawAssets = parsed.assets == null ? {} : parsed.assets;
    if (!rawAssets || typeof rawAssets !== 'object' || Array.isArray(rawAssets)) throw new Error('invalid assets');
    const assets = {};
    for (const [key, value] of Object.entries(rawAssets)) {
      if (!ASSET_KEYS.includes(key)) throw new Error('unsupported asset');
      const name = archivePath(value);
      const record = name.startsWith(`${RUNTIME_DIR}/`) && ASSET_FILE_RE.test(name) ? files.get(name) : null;
      if (!record || record.size > LIMITS.assetBytes) throw new Error('asset missing');
      assets[key] = record;
    }
    const dimensions = cleanDimensions(parsed.dimensions);
    const paintPadding = parsed.paintPadding == null ? 0 : parsed.paintPadding;
    if (!bounded(paintPadding, BOUNDS.paintPadding)) throw new Error('invalid paint padding');
    return { status: 'ready', runtime: { preset, adapter, styles, assets, dimensions, paintPadding } };
  } catch (err) {
    return { status: 'invalid', error: err.message };
  }
}

/*
  The runtime block kept in a preset's theme, made safe to draw: every file must be one of the
  preset's own assets (`exists(name)`), every number in bounds. null when nothing usable is left.
*/
function cleanRuntime(raw, exists = () => false) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const asset = (value, re) => {
    const match = /^assets\/([^/\\]+)$/.exec(String(value || ''));
    return match && re.test(match[1]) && archivePath(match[1]) && exists(match[1]) ? match[0] : '';
  };
  const preset = String(raw.preset || '');
  if (!engine.LAYOUT_IDS.includes(preset)) return null;
  const adapter = raw.adapter === XBOX_ADAPTER && preset === XBOX_PRESET ? XBOX_ADAPTER : '';
  if (raw.adapter && !adapter) return null;
  const styles = asset(raw.styles, /\.css$/i);
  if (!styles) return null;
  const assets = {};
  for (const key of ASSET_KEYS) {
    const value = raw.assets && typeof raw.assets === 'object' ? asset(raw.assets[key], ASSET_FILE_RE) : '';
    if (value) assets[key] = value;
  }
  let dimensions = null;
  try {
    dimensions = cleanDimensions(raw.dimensions);
  } catch {
    return null;
  }
  const paintPadding = bounded(raw.paintPadding, BOUNDS.paintPadding) ? raw.paintPadding : 0;
  return { preset, adapter, styles, assets, dimensions, paintPadding };
}

module.exports = {
  MANIFEST,
  RUNTIME_DIR,
  XBOX_ADAPTER,
  XBOX_PRESET,
  XBOX_DIMENSIONS,
  XBOX_PAINT_PADDING,
  ASSET_KEYS,
  ASSET_FILE_RE,
  LIMITS,
  BOUNDS,
  FORBIDDEN_CSS,
  DATA_URL_RE,
  knownSanImages,
  bundledRecord,
  archivePath,
  isRuntimeEntry,
  runtimeCss,
  inspect,
  cleanRuntime,
};
