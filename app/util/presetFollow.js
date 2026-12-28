'use strict';

/**
 * How the preset designer shows a preset picked elsewhere: 'load' opens the user's own, 'layer'
 * customizes a bundled one, 'fixed' only pictures one that draws its card with its own code.
 * @returns {'load'|'layer'|'fixed'|null} null when it is already shown, unknown, or would replace unsaved work
 */
function followMenu({ name, shown = '', untouched = true, own = [], bases = [], fixed = [] }) {
  if (!name || name === shown || !untouched) return null;
  if (own.includes(name)) return 'load';
  if (bases.includes(name)) return 'layer';
  return fixed.includes(name) ? 'fixed' : null;
}

module.exports = { followMenu };
