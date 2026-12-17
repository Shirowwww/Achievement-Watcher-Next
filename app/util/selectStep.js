'use strict';

// An option marked for the other system is hidden by app.css, so the Settings arrows step over it too.
function shownHere(option, platform) {
  if (platform !== 'win32' && option.hasAttribute('data-windows-only')) return false;
  if (platform !== 'linux' && option.hasAttribute('data-linux-only')) return false;
  return true;
}

// The index the arrows land on from `from`, moving by `delta` (1 or -1) and wrapping round.
function steppedIndex(options, from, delta, platform = process.platform) {
  const count = options.length;
  if (!count) return -1;
  let index = from < 0 ? (delta > 0 ? -1 : 0) : from;
  for (let tries = 0; tries < count; tries += 1) {
    index = (((index + delta) % count) + count) % count;
    if (shownHere(options[index], platform)) return index;
  }
  return from;
}

module.exports = { steppedIndex };
