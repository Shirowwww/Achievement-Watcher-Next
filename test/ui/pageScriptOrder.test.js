'use strict';

/*
  app.html loads its scripts one after the other into one shared scope. A script that reads, while it
  loads, a name a later script declares throws there, and everything below that line never runs: the
  Settings window then does not open at all. Here each script runs in the page's order with its
  modules and the DOM replaced by stand-ins, so only such a name can fail.
*/

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const view = path.join(__dirname, '..', '..', 'app', 'view');
const pageScripts = [...fs.readFileSync(path.join(view, 'app.html'), 'utf8').matchAll(/<script src="(\.\.\/[^"]+\.js)" type="text\/javascript"/g)].map((match) => match[1]);

// Answers anything: a call, a property, a loop (empty), a piece of text, a promise that never settles.
function standIn() {
  return new Proxy(function () {}, {
    get: (target, key) => {
      if (key === Symbol.toPrimitive) return () => '';
      if (key === Symbol.iterator) return () => [][Symbol.iterator]();
      return key === 'prototype' ? target.prototype : standIn();
    },
    apply: standIn,
    construct: standIn,
    set: () => true,
  });
}

function pageContext() {
  const context = { require: standIn(), module: { exports: {} }, console, URL, setTimeout: () => 0, setInterval: () => 0 };
  for (const name of ['window', 'document', 'navigator', 'localStorage', '$', 'jQuery', 'process', 'HTMLElement', 'customElements', 'MutationObserver', 'IntersectionObserver', 'ResizeObserver', 'matchMedia', 'CSS', 'Image', 'performance', 'requestAnimationFrame', 'addEventListener', 'Event', 'CustomEvent', 'queueMicrotask', 'location', 'Buffer', '__dirname', 'getComputedStyle']) {
    context[name] = standIn();
  }
  return vm.createContext(context);
}

test('no page script reads, while it loads, a name that a later script declares', () => {
  const context = pageContext();
  const broken = [];
  for (const script of pageScripts) {
    try {
      vm.runInContext(fs.readFileSync(path.join(view, script), 'utf8'), context, { filename: script, timeout: 5000 });
    } catch (err) {
      broken.push(`${script}: ${err.message}`);
    }
  }
  assert.ok(pageScripts.includes('../ui/settings.js') && pageScripts.includes('../app.js'));
  assert.deepEqual(broken, []);
});
