'use strict';

// Runs top-level functions lifted out of a file that cannot be required (init.js, app.js).
const assert = require('node:assert/strict');

function functionSource(source, name) {
  const found = new RegExp(`^(?:async )?function ${name}\\(`, 'm').exec(source);
  assert.ok(found, `function ${name} not found`);
  return source.slice(found.index, source.indexOf('\n}', found.index) + 2);
}

function lineSource(source, name) {
  const found = new RegExp(`^(?:const|let) ${name} = .*;`, 'm').exec(source);
  assert.ok(found, `${name} not found`);
  return found[0];
}

// `globals` stand in for everything the lifted code reaches; `lines` are one-line declarations it needs.
function lift(source, names, globals = {}, lines = []) {
  const code = [...lines.map((name) => lineSource(source, name)), ...names.map((name) => functionSource(source, name))].join('\n');
  return new Function(...Object.keys(globals), `${code}\nreturn { ${[...names, ...lines].join(', ')} };`)(...Object.values(globals));
}

module.exports = { functionSource, lift };
