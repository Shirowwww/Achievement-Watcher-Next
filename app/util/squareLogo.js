'use strict';

/*
  Square game logos for notification cards: every preset paints its thumbnail in a square slot,
  but a library grid is 2:3, a header 2:1, and Steam's clienticon is a 32x32 sprite that turns to
  mush past 68px - handing any of those over unchanged sliced posters through their own logo.

  Two steps: ask for a real square logo (SteamGridDB icons) first, then cut one from the best art
  on disk. The cut is not a plain center crop for portraits: library grids put key art in the upper
  half and the logo across the bottom, so centering lands on the seam and keeps neither - biasing
  the window upwards keeps the art whole.
*/

const fs = require('fs');
const path = require('path');
const { imageSize } = require('./imageSize.js');
const { iconCacheDir } = require('./dataLayout.js');
const { writeFileAtomicSync } = require('./replaceFile.js');

// Big enough that a 68px slot at 200% display scaling is still sharp, small enough that the file
// stays a few tens of KB.
const SQUARE_SIDE = 256;
// Below this a source has nothing to give: upscaling a 32x32 clienticon to 256 only makes the
// blur bigger, so such a source is left for the preset to deal with.
const MIN_USABLE_SIDE = 96;
// Ratios within this band are already square as far as a thumbnail is concerned.
const SQUARE_RATIO_TOLERANCE = 0.1;

function isSquareRatio(width, height) {
  if (!width || !height) return false;
  return Math.abs(width / height - 1) <= SQUARE_RATIO_TOLERANCE;
}

/*
  The square window to cut out of a `width` x `height` image: horizontally always centered,
  vertically centered for landscape art (subject sits in the middle) and raised for portrait art
  (the bottom strip is the title treatment).
*/
function squareCrop(width, height) {
  const w = Math.max(0, Math.floor(Number(width) || 0));
  const h = Math.max(0, Math.floor(Number(height) || 0));
  if (!w || !h) return null;
  const side = Math.min(w, h);
  const portrait = h > w;
  const verticalBias = portrait ? 0.35 : 0.5;
  return {
    x: Math.max(0, Math.round((w - side) / 2)),
    y: Math.max(0, Math.round((h - side) * verticalBias)),
    width: side,
    height: side,
  };
}

// Cached beside the art it was cut from, keyed by the source file so a game whose cover changes
// gets a new square instead of the previous one.
/*
  Epic names its store art after the whole product and studio list, and a 170-character stem pushed
  the square past Windows' 260-character path limit: Node wrote and read it fine, but the window's
  file:// loader could not, so the page header stayed empty (Shadow of the Tomb Raider). A long stem
  keeps its start for readability and gets a digest for uniqueness.
*/
const MAX_STEM = 64;

function squareIconFile(root, appid, sourcePath) {
  let stem = path.basename(String(sourcePath || 'art')).replace(/\.[^.]+$/, '');
  if (stem.length > MAX_STEM) stem = `${stem.slice(0, 40)}-${require('crypto').createHash('sha1').update(stem).digest('hex').slice(0, 12)}`;
  return path.join(iconCacheDir(String(root || ''), appid || 'unknown'), `${stem}-logo.png`);
}

function loadNativeImage() {
  try {
    return require('electron').nativeImage;
  } catch {
    return null;
  }
}

/*
  Turns one local image into a cached square PNG. Returns the square's path, the source itself
  when it's already square and large enough, or null when there's nothing worth cutting.
*/
function makeSquareLogo(sourcePath, appid, options = {}) {
  const source = String(sourcePath || '');
  if (!source || /^https?:\/\//i.test(source) || !fs.existsSync(source)) return null;

  const size = imageSize(source);
  if (!size || !size.width || !size.height) return null;
  if (Math.min(size.width, size.height) < MIN_USABLE_SIDE) return null;
  // Already square: the preset can paint it as-is, and re-encoding would only lose a little.
  if (isSquareRatio(size.width, size.height)) return source;

  const target = options.outputFile || squareIconFile(options.userDataRoot || '', appid, source);
  if (fs.existsSync(target)) return target;

  const nativeImage = options.nativeImage || loadNativeImage();
  if (!nativeImage) return null;

  try {
    const image = nativeImage.createFromPath(source);
    if (image.isEmpty()) return null;
    const crop = squareCrop(size.width, size.height);
    if (!crop) return null;
    let square = image.crop(crop);
    if (crop.width > SQUARE_SIDE) square = square.resize({ width: SQUARE_SIDE, height: SQUARE_SIDE, quality: 'best' });
    const png = square.toPNG();
    if (!png || !png.length) return null;
    // Whole or not at all: a square that is there is never cut again.
    writeFileAtomicSync(target, png);
    return target;
  } catch {
    return null;
  }
}

// Under this a community icon is no better than the clienticon it would replace; past the ideal
// side it is bytes a 68px slot pays for and cannot show.
const COMMUNITY_ICON_MIN_SIDE = 128;
const COMMUNITY_ICON_IDEAL_SIDE = 512;

/*
  The best square icon in a SteamGridDB list: the largest up to 512, else the smallest above it.
  Only PNG/JPEG are taken - an .ico or animated .webp is read by neither the header reader above
  nor the preset that has to paint it.
*/
function pickSquareIcon(icons) {
  const square = (Array.isArray(icons) ? icons : [])
    .filter((icon) => icon && icon.url && /\.(?:png|jpe?g)(?:$|[?#])/i.test(String(icon.url)))
    .filter((icon) => Number(icon.width) > 0 && Number(icon.width) === Number(icon.height))
    .filter((icon) => Number(icon.width) >= COMMUNITY_ICON_MIN_SIDE);
  if (!square.length) return null;
  const usable = square.filter((icon) => Number(icon.width) <= COMMUNITY_ICON_IDEAL_SIDE);
  const best = usable.length
    ? usable.slice().sort((a, b) => Number(b.width) - Number(a.width))[0]
    : square.slice().sort((a, b) => Number(a.width) - Number(b.width))[0];
  return { url: String(best.url), width: Number(best.width), height: Number(best.height) };
}

module.exports = {
  SQUARE_SIDE,
  MIN_USABLE_SIDE,
  COMMUNITY_ICON_MIN_SIDE,
  COMMUNITY_ICON_IDEAL_SIDE,
  isSquareRatio,
  squareCrop,
  squareIconFile,
  makeSquareLogo,
  pickSquareIcon,
};
