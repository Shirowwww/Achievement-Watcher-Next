'use strict';

// The scripts app.html loads with plain <script> tags share one scope: a const declared by two of
// them stops the second from loading at all, which no per-file check sees.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const viewDir = path.join(__dirname, '..', '..', 'app', 'view');

test('no two scripts of the main window declare the same top-level name', () => {
  const html = fs.readFileSync(path.join(viewDir, 'app.html'), 'utf8');
  const scripts = [...html.matchAll(/<script src="([^"]+)"([^>]*)>/g)].filter((match) => !match[2].includes('module')).map((match) => path.join(viewDir, match[1])).filter((file) => !file.includes(`${path.sep}lib${path.sep}`));
  assert.ok(scripts.length > 5);
  const owners = new Map();
  for (const file of scripts) {
    for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
      const single = /^(?:const|let|class) ([\w$]+)/.exec(line);
      const several = /^(?:const|let) \{([^}]*)\}/.exec(line);
      const names = several ? several[1].split(',').map((name) => name.split(':').pop().split('=')[0].trim()) : single ? [single[1]] : [];
      for (const name of names.filter(Boolean)) {
        assert.ok(!owners.has(name) || owners.get(name) === file, `${name} is declared by ${path.basename(owners.get(name) || '')} and ${path.basename(file)}`);
        owners.set(name, file);
      }
    }
  }
});
