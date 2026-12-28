'use strict';

/*
  A card a SAN theme package brings of its own (`<Module>/presets/<id>/index.html` + `styles.css`),
  kept in the preset's assets/ and named by the theme block's `sanLayouts`. Its markup and its
  stylesheet are a stranger's: the markup is rebuilt from an allowlist (no script, no handler, no
  source, no style), the stylesheet may load nothing but the preset's own fonts and pictures. Both
  are checked again each time the preset is built, since a shared .awpreset carries them too.
*/

const fs = require('fs');
const path = require('path');
const sanRuntime = require('./runtime.js');
const { toCardUnits } = require('./cardCss.js');

const LAYOUT_ID_RE = /^[a-z][a-z0-9]{0,31}$/;
const LIMITS = { htmlBytes: 64 * 1024, elements: 400, cssBytes: 1024 * 1024, layouts: 8 };

// What the markup may hold. Everything else is dropped, with its content for these.
const ALLOWED_TAGS = new Set(['meta', 'div', 'span', 'img', 'p', 'b', 'i', 'em', 'strong', 'small', 'br', 'section']);
const VOID_TAGS = new Set(['meta', 'img', 'br']);
const DROPPED_WITH_CONTENT = new Set([
  'script', 'style', 'template', 'iframe', 'object', 'embed', 'svg', 'math', 'noscript', 'textarea', 'title',
  'link', 'base', 'form', 'select', 'video', 'audio', 'canvas', 'frame', 'frameset', 'applet', 'button', 'input',
]);
const ALLOWED_ATTRS = new Set(['id', 'class', 'draggable', 'alt', 'role', 'aria-hidden', 'aria-label']);
const META_ATTRS = ['width', 'height', 'offset'];
const FONT_EXT_RE = /\.(?:ttf|otf|woff2?)$/i;
const IMAGE_EXT_RE = /\.(?:png|jpe?g|gif|webp|svg)$/i;

// A character reference the source wrote stays one; it can only ever decode to text.
function escapeText(value) {
  return String(value)
    .replace(/&(?![a-zA-Z][a-zA-Z0-9]{0,31};|#\d{1,7};|#x[0-9a-fA-F]{1,6};)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(value) {
  return escapeText(value).replace(/"/g, '&quot;');
}

function readAttrs(raw) {
  const attrs = [];
  const re = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = re.exec(raw))) {
    const value = match[2] != null ? match[2] : match[3] != null ? match[3] : match[4] != null ? match[4] : '';
    attrs.push([match[1].toLowerCase(), value]);
  }
  return attrs;
}

function keptAttrs(tag, attrs) {
  if (tag === 'meta') {
    const own = new Map(attrs);
    return META_ATTRS.filter((name) => own.has(name) && /^\d{1,4}(?:\.\d+)?$/.test(own.get(name))).map((name) => [name, own.get(name)]);
  }
  // An id is the page's to read (#aw-san-theme holds the theme), so a card keeps plain ids of its own.
  const plainId = (value) => /^[A-Za-z][\w-]{0,63}$/.test(value) && !/^aw-/i.test(value);
  return attrs.filter(([name, value]) => (ALLOWED_ATTRS.has(name) || /^data-[a-z0-9-]{1,40}$/.test(name)) && value.length <= 200 && (name !== 'id' || plainId(value)));
}

/*
  The card's markup rebuilt from what may stay: the page parses only what this writes, so nothing
  the package spelled survives unless it was read here as an allowed tag, attribute or text.
  `dims` is the <meta> SAN reads the card's size from; null when the markup is refused.
*/
function cleanLayoutHtml(text) {
  if (typeof text !== 'string' || !text.trim() || Buffer.byteLength(text, 'utf8') > LIMITS.htmlBytes) return null;
  const out = [];
  const open = [];
  let skipping = '';
  let elements = 0;
  const re = /<!--[\s\S]*?(?:-->|$)|<!\[CDATA\[[\s\S]*?(?:\]\]>|$)|<![^>]*>?|<\?[^>]*>?|<\/?([A-Za-z][A-Za-z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|[^<]+|</g;
  let match;
  while ((match = re.exec(text))) {
    const token = match[0];
    if (token.startsWith('<!') || token.startsWith('<?')) continue;
    if (!match[1]) {
      if (!skipping) out.push(escapeText(token));
      continue;
    }
    const tag = match[1].toLowerCase();
    const closing = token.startsWith('</');
    if (skipping) {
      if (closing && tag === skipping) skipping = '';
      continue;
    }
    if (DROPPED_WITH_CONTENT.has(tag)) {
      if (!closing && !/\/\s*$/.test(match[2] || '')) skipping = tag;
      continue;
    }
    if (!ALLOWED_TAGS.has(tag)) continue;
    if (closing) {
      const at = open.lastIndexOf(tag);
      if (at === -1) continue;
      while (open.length > at) out.push(`</${open.pop()}>`);
      continue;
    }
    if ((elements += 1) > LIMITS.elements) return null;
    const attrs = keptAttrs(tag, readAttrs(match[2] || ''));
    out.push(`<${tag}${attrs.map(([name, value]) => ` ${name}="${escapeAttr(value)}"`).join('')}>`);
    if (!VOID_TAGS.has(tag)) open.push(tag);
  }
  while (open.length) out.push(`</${open.pop()}>`);
  const html = out.join('').trim();
  if (!html) return null;
  return { html, dims: dimsOf(html) };
}

function dimsOf(html) {
  const meta = /<meta([^>]*)>/.exec(html);
  if (!meta) return null;
  const own = new Map(readAttrs(meta[1]));
  const value = (name, [min, max]) => {
    const parsed = Number(own.get(name));
    return own.has(name) && Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : null;
  };
  const width = value('width', sanRuntime.BOUNDS.size);
  const height = value('height', sanRuntime.BOUNDS.size);
  if (width === null || height === null) return null;
  const offset = value('offset', sanRuntime.BOUNDS.offset);
  return { width, height, offset: offset === null ? 20 : offset };
}

// `@property` declares the type of a custom property by name in angle brackets, the only `<` a
// card's stylesheet needs; it is set aside while the stylesheet is checked.
const PROPERTY_SYNTAX_RE = /(syntax\s*:\s*)(["'])<([a-z-]{1,40})>\2/gi;
const SYNTAX_MARK = (name) => `"aw-syntax-${name}"`;

function withoutComments(css) {
  return css.replace(/\r\n?/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '');
}

function baseOf(value) {
  const raw = String(value || '').replace(/\\/g, '/');
  return raw.slice(raw.lastIndexOf('/') + 1);
}

// The file names a url() may mean: as written, without what follows `?` or `#`, and with its `%20` read.
function namesOf(value) {
  const base = baseOf(value);
  const bare = base.replace(/[?#].*$/, '');
  try {
    return [...new Set([base, bare, decodeURIComponent(bare)])];
  } catch {
    return [base, bare];
  }
}

// Between quotes, a name may hold brackets and the other quote.
const PACKAGE_URL_RE = /url\(\s*(?:"([^"\n]*)"|'([^'\n]*)'|([^'"()]*))\s*\)/i;
const EVERY_PACKAGE_URL_RE = new RegExp(PACKAGE_URL_RE.source, 'gi');
const urlValue = (match) => (match[1] ?? match[2] ?? match[3]).trim();

const SVG_DATA_URL_RE = /url\(\s*(["'])(data:image\/svg\+xml(?!;base64)[,;][\s\S]*?)\1\s*\)/gi;
const UNSAFE_SVG_RE = /<script|<foreignobject|<!entity|<style|\son[a-z]+\s*=|javascript:|href\s*=\s*["']?(?:https?:|\/\/)/i;
const BLANK_SVG_URL = 'url("data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%27%2F%3E")';

/*
  An inline SVG picture, as browsers accept it, is written with raw `<`, quotes and nested
  `url(#id)` that the strict check below cannot tell from an attack. It is read as the SVG it is,
  and rewritten percent-encoded (no quote, bracket, space or parenthesis left), which draws the
  same. An SVG that holds a script, a handler or an outside link is replaced by an empty one:
  only that picture is lost, not the card.
*/
function encodedSvgUrls(css) {
  return css.replace(SVG_DATA_URL_RE, (whole, quote, uri) => {
    const body = uri.slice(uri.indexOf(',') + 1);
    let svg = body;
    try {
      svg = decodeURIComponent(body);
    } catch {
      /* not percent-encoded: read as is */
    }
    if (!/<svg[\s>]/i.test(svg) || UNSAFE_SVG_RE.test(svg)) return BLANK_SVG_URL;
    const encoded = encodeURIComponent(svg).replace(/[!'()*~]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
    return `url("data:image/svg+xml,${encoded}")`;
  });
}

/*
  The stylesheet as the package wrote it, pointed at the preset's own files: a url() whose file the
  package carries becomes `assets/<name>` (`fileFor(basename, 'font' | 'image')` answers the stored
  name or ''), and a @font-face whose file is not there is dropped so AW Next's own faces of that
  family draw instead. Answers the stylesheet and the names it needs; checked by layoutCss after.
*/
function adaptPackageCss(text, fileFor) {
  if (typeof text !== 'string' || Buffer.byteLength(text, 'utf8') > LIMITS.cssBytes) return { css: '', files: [] };
  const files = new Set();
  const local = (value, kind) => {
    const known = kind === 'font' ? FONT_EXT_RE : IMAGE_EXT_RE;
    for (const base of namesOf(value)) {
      const name = known.test(base) ? fileFor(base, kind) : '';
      if (!name) continue;
      files.add(name);
      return `assets/${name}`;
    }
    return '';
  };
  let css = encodedSvgUrls(withoutComments(text));
  css = css.replace(/@font-face\s*\{([^}]*)\}\s*/g, (whole, body) => {
    const src = PACKAGE_URL_RE.exec(body);
    const family = /font-family\s*:\s*(["'][\w .-]{1,60}["'])\s*;?/i.exec(body);
    const target = src && family ? local(urlValue(src), 'font') : '';
    if (!target) return '';
    const weight = /font-weight\s*:\s*([\w ]{1,20});?/i.exec(body);
    const style = /font-style\s*:\s*([a-z]{1,20});?/i.exec(body);
    const extra = `${weight ? ` font-weight: ${weight[1].trim()};` : ''}${style ? ` font-style: ${style[1]};` : ''}`;
    return `@font-face { font-family: ${family[1]}; src: url("${target}");${extra} }\n`;
  });
  css = css.replace(EVERY_PACKAGE_URL_RE, (whole, ...parts) => {
    const target = urlValue([whole, ...parts]);
    if (target.startsWith('assets/') || /^(?:#|data:)/i.test(target)) return whole;
    const name = local(target, 'image');
    return name ? `url("${name}")` : whole;
  });
  return { css, files: [...files] };
}

/*
  A card stylesheet as the preset draws it, or '' when it is refused: no import, no escape, and no
  URL but a fragment, a data URI, one of SAN's own pictures or one of the preset's own font or
  picture files (`exists(name)`), so it can neither fetch nor run. The card units become AW Next's.
*/
function layoutCss(text, exists = () => false) {
  if (typeof text !== 'string' || !text.trim() || Buffer.byteLength(text, 'utf8') > LIMITS.cssBytes) return '';
  const syntaxes = [];
  let css = withoutComments(text).replace(PROPERTY_SYNTAX_RE, (whole, lead, quote, name) => {
    syntaxes.push(name);
    return `${lead}${SYNTAX_MARK(name)}`;
  });
  if (sanRuntime.FORBIDDEN_CSS.test(css)) return '';
  const calls = (css.match(/url\s*\(/gi) || []).length;
  let accepted = 0;
  css = css.replace(/url\(\s*(['"]?)([^'"()]*)\1\s*\)/gi, (whole, quote, target) => {
    const value = target.trim();
    const own = /^assets\/([\w .()+-]{1,120})$/.exec(value);
    const san = /^(?:\.\.\/)+img\/([\w.-]+)$/.exec(value);
    let out = '';
    if (/^#[A-Za-z][\w-]*$/.test(value)) out = `url(${value})`;
    else if (sanRuntime.DATA_URL_RE.test(value)) out = `url("${value}")`;
    else if (own && (FONT_EXT_RE.test(own[1]) || IMAGE_EXT_RE.test(own[1])) && exists(own[1])) out = `url("${value}")`;
    else if (san && sanRuntime.knownSanImages()[san[1]]) out = sanRuntime.knownSanImages()[san[1]];
    if (out) accepted += 1;
    return out || whole;
  });
  if (accepted !== calls) return '';
  for (const name of syntaxes) css = css.replace(SYNTAX_MARK(name), `"<${name}>"`);
  return toCardUnits(css);
}

const ENTRY_FILE_RE = /^assets\/(san-layout-[a-z0-9]+\.(?:html|css))$/;

function bounded(value, [min, max]) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

/*
  The `sanLayouts` block of a theme made safe to draw: ids, file names (each an existing preset
  asset, `exists(name)`), sizes in bounds, and the Xbox Series X adapter's laurels. null when none
  is left.
*/
function cleanLayouts(raw, exists = () => false) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const id of Object.keys(raw).slice(0, LIMITS.layouts)) {
    const entry = raw[id];
    if (!LAYOUT_ID_RE.test(id) || !entry || typeof entry !== 'object') continue;
    const html = ENTRY_FILE_RE.exec(String(entry.html || ''));
    const styles = ENTRY_FILE_RE.exec(String(entry.styles || ''));
    if (!html || !styles || !html[1].endsWith('.html') || !styles[1].endsWith('.css') || !exists(html[1]) || !exists(styles[1])) continue;
    if (!bounded(entry.width, sanRuntime.BOUNDS.size) || !bounded(entry.height, sanRuntime.BOUNDS.size)) continue;
    const clean = { html: html[0], styles: styles[0], width: entry.width, height: entry.height, offset: bounded(entry.offset, sanRuntime.BOUNDS.offset) ? entry.offset : 20 };
    if (bounded(entry.paintPadding, sanRuntime.BOUNDS.paintPadding) && entry.paintPadding) clean.paintPadding = entry.paintPadding;
    if (entry.adapter === sanRuntime.XBOX_ADAPTER && id === sanRuntime.XBOX_PRESET) {
      clean.adapter = sanRuntime.XBOX_ADAPTER;
      const assets = {};
      for (const key of sanRuntime.ASSET_KEYS) {
        const match = /^assets\/([^/\\]+)$/.exec(String((entry.assets && entry.assets[key]) || ''));
        if (match && sanRuntime.ASSET_FILE_RE.test(match[1]) && exists(match[1])) assets[key] = match[0];
      }
      clean.assets = assets;
    }
    out[id] = clean;
  }
  return Object.keys(out).length ? out : null;
}

/*
  The checked markup and stylesheet of each card a preset folder holds for its theme, by id; a card
  whose files are missing or refused is left out, and the theme draws SAN's card of that name, or
  its default one.
*/
function readLayoutFiles(dir, theme) {
  const layouts = theme && theme.sanLayouts;
  const files = {};
  if (!layouts || typeof layouts !== 'object') return files;
  const assets = path.join(dir, 'assets');
  const exists = (name) => {
    try {
      return fs.statSync(path.join(assets, name)).isFile();
    } catch {
      return false;
    }
  };
  for (const [id, entry] of Object.entries(cleanLayouts(layouts, exists) || {})) {
    try {
      const html = cleanLayoutHtml(fs.readFileSync(path.join(dir, entry.html), 'utf8'));
      const css = layoutCss(fs.readFileSync(path.join(dir, entry.styles), 'utf8'), exists);
      if (html && css) files[id] = { html: html.html, css };
    } catch {}
  }
  return files;
}

module.exports = {
  LAYOUT_ID_RE,
  LIMITS,
  FONT_EXT_RE,
  IMAGE_EXT_RE,
  cleanLayoutHtml,
  adaptPackageCss,
  layoutCss,
  cleanLayouts,
  readLayoutFiles,
};
