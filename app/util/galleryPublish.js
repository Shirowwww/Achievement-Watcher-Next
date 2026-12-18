'use strict';

/*
  Presets and themes sent to the community gallery from the app. The package is written by the
  app's own exporter into a throwaway folder, read back by the app's own reader (the one the
  gallery runs too), and only then sent; nothing is kept once the call returns.
*/

const fs = require('fs');
const os = require('os');
const path = require('path');
const { lazyRequire } = require('./lazyRequire.js');
const { submitPackage } = require('./gallerySubmit.js');

const presetPackage = lazyRequire(path.join(__dirname, 'presetPackage.js'));
const themePackage = lazyRequire(path.join(__dirname, 'themePackage.js'));

const MB = 1024 * 1024;
const MAX_SWATCHES = 8;
const COLOR_RE = /^#[0-9a-f]{3,8}$/i;

// Upload ceilings are the service's defaults (aw-gallery-server config.js maxUploadBytes, maxThemeUploadBytes).
const KINDS = {
  preset: {
    route: '/api/presets',
    extension: '.awpreset',
    maxBytes: 4 * MB,
    read: (file, appVersion) => presetPackage.readPackage(file, { appVersion }),
    summary: (read) => ({ files: read.presetFiles.length + read.soundFiles.length }),
  },
  theme: {
    route: '/api/themes',
    extension: '.awtheme',
    maxBytes: 8 * MB,
    read: (file, appVersion) => themePackage.readThemePackage(file, { appVersion }),
    summary: (read) => ({ images: read.assets.length, swatches: swatchesOf(read.theme) }),
  },
};

// The distinct layer colours of a theme, for the few dots the dialog draws.
function swatchesOf(theme) {
  const colors = [];
  for (const layer of Object.values(theme || {})) {
    const color = layer && typeof layer.color === 'string' ? layer.color.toLowerCase() : '';
    if (COLOR_RE.test(color) && !colors.includes(color)) colors.push(color);
    if (colors.length >= MAX_SWATCHES) break;
  }
  return colors;
}

const megabytes = (bytes) => Math.round((bytes / MB) * 10) / 10;

/*
  Writes the package through `plan.write`, reads it back, and hands both to `use`. `plan` is what
  the Export button would write: `{ ok, name, write(destination) }` or `{ ok: false, error }`.
*/
async function withPackage(kind, plan, appVersion, use) {
  if (!plan || !plan.ok) return { stage: 'plan', error: (plan && plan.error) || 'invalid-name', plan };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-gallery-'));
  try {
    const file = path.join(dir, `package${kind.extension}`);
    const written = plan.write(file);
    if (!written || !written.ok) return { stage: 'export', error: (written && written.error) || 'export-failed' };
    const read = kind.read(file, appVersion);
    if (!read.ok) return { stage: 'read', error: `The app's own reader refused this package: ${read.error}` };
    const bytes = fs.statSync(file).size;
    if (bytes > kind.maxBytes) {
      return { stage: 'read', error: `The package weighs ${megabytes(bytes)} MB, over the ${megabytes(kind.maxBytes)} MB the gallery accepts.` };
    }
    return await use(file, read, bytes);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function kindOf(name) {
  const kind = Object.prototype.hasOwnProperty.call(KINDS, name) ? KINDS[name] : null;
  if (!kind) throw new Error(`unknown gallery kind: ${name}`);
  return kind;
}

/**
 * What the share dialog shows before anything is sent. An export that cannot happen answers like
 * Export does (`ok: false`); a package the reader refuses answers `ok: true` with the reason in `problem`.
 * @returns {Promise<{ ok: false, error: string } | { ok: true, name: string, description: string, author: string, summary: object, problem: string }>}
 */
async function preparePackage(kindName, plan, { appVersion = '' } = {}) {
  const kind = kindOf(kindName);
  const done = await withPackage(kind, plan, appVersion, async (file, read, bytes) => ({
    ok: true,
    name: read.manifest.name,
    description: read.manifest.description || '',
    author: read.manifest.author || '',
    summary: { ...kind.summary(read), bytes },
    problem: '',
  }));
  if (done.ok) return done;
  if (done.stage === 'read') return { ok: true, name: (plan && plan.name) || '', description: '', author: '', summary: null, problem: done.error };
  return { ok: false, error: done.error, ...(done.plan && done.plan.name ? { name: done.plan.name } : {}) };
}

/**
 * Builds the package again, checks it, and posts it. Whatever stops it before the network is a
 * refusal with its reason, so the dialog never says "sent" for a file the gallery never saw.
 */
async function publishPackage(kindName, plan, fields, { appVersion = '', fetchImpl, timeoutMs } = {}) {
  const kind = kindOf(kindName);
  const done = await withPackage(kind, plan, appVersion, (file) =>
    submitPackage({ route: kind.route, body: fs.readFileSync(file), contentType: 'application/octet-stream', fields }, { fetchImpl, timeoutMs })
  );
  if (done.stage) return { ok: false, error: 'refused', message: String(done.error) };
  return done;
}

module.exports = { preparePackage, publishPackage, swatchesOf, KINDS };
