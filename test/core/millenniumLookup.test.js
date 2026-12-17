'use strict';

/*
  The Millennium plugin finds Steam's internals by signature. Steam before 2026-12 was one webpack
  registry; the 2026-12 client is rolldown ES modules, where only Millennium's registry (which also
  exports each chunk's top-level classes) or React's live tree reach them. Both shapes are simulated.
*/

const test = require('node:test');
const assert = require('node:assert/strict');
const { findExport, isClassWith, isStoreWith, setModuleRegistry, storeParts } = require('../../millennium/frontend/steamLookup.ts');

const SECTIONS = ['GetSections', 'SeekToSection', 'RegisterSection'];
const FULL_STORE = ['GetMyAchievements', 'GetGlobalAchievements', 'LoadMyAchievements'];

class Sections {
  GetSections() {}
  SeekToSection() {}
  RegisterSection() {}
}

class FullStore {
  m_mapMyAchievements = new Map();
  GetMyAchievements() {}
  GetGlobalAchievements() {}
  LoadMyAchievements() {}
}

// Webpack 5's JSONP contract: a pushed chunk's modules join the registry, then its runtime gets require.
function webpackChunks(modules) {
  const factories = { ...modules };
  const cache = {};
  const req = (id) => {
    if (!(id in cache)) {
      const module = { exports: {} };
      factories[id](module, module.exports, req);
      cache[id] = module.exports;
    }
    return cache[id];
  };
  req.m = factories;
  return { push: ([, more, runtime]) => (Object.assign(factories, more), runtime(req)) };
}

// Millennium's findModuleExport over ES module namespaces, top-level classes under __millennium_x_.
function millenniumRegistry(namespaces) {
  return (filter) => {
    for (const namespace of namespaces) for (const [name, value] of Object.entries(namespace)) if (value && filter(value, name)) return value;
    return undefined;
  };
}

function withGlobals(globals, run) {
  const saved = Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  try {
    return run();
  } finally {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
    setModuleRegistry(undefined);
  }
}

function chunkArray(modules) {
  const chunks = [];
  const runtime = webpackChunks(modules);
  chunks.push = runtime.push;
  return chunks;
}

test('Steam before 2026-12: the webpack registry gives the sections class and the store instance', () => {
  const store = new FullStore();
  const chunks = chunkArray({ 101: (m) => (m.exports = { a: Sections }), 202: (m, e) => (e.Q = store) });

  withGlobals({ webpackChunksteamui: chunks }, () => {
    assert.equal(findExport(isClassWith(SECTIONS)), Sections);
    assert.equal(findExport(isStoreWith(FULL_STORE)), store);
  });
});

test('Steam 2026-12: no webpack global, the classes come from Millennium registry exports', () => {
  const queryClient = { setQueryData() {}, getQueryCache() {} };
  // ui.js keeps `var QW = new ZW()` private; Millennium exports the class ZW, not the instance.
  const registry = millenniumRegistry([{ g: queryClient }, { a: () => 1, __millennium_x_RJ: Sections, __millennium_x_ZW: FullStore }]);

  withGlobals({ webpackChunksteamui: undefined }, () => {
    setModuleRegistry(registry);
    assert.equal(findExport(isClassWith(SECTIONS)), Sections);
    assert.equal(findExport(isStoreWith(FULL_STORE)), undefined, 'the instance is not exported');
    assert.equal(findExport(isClassWith(FULL_STORE)), FullStore);
    assert.equal(findExport((value) => typeof value.setQueryData === 'function'), queryClient);
  });
});

test('a registry that throws or finds nothing leaves the webpack probe to answer', () => {
  const chunks = chunkArray({ 7: (m) => (m.exports = { s: Sections }) });

  withGlobals({ webpackChunksteamui: chunks }, () => {
    setModuleRegistry(() => {
      throw new Error('not ready');
    });
    assert.equal(findExport(isClassWith(SECTIONS)), Sections);
  });
});

test('with no registry at all, a mounted component and a provider client are found in the React tree', () => {
  const client = { setQueryData() {}, getQueryCache() {} };
  const page = { stateNode: new Sections() };
  const provider = { memoizedProps: { client }, child: page };
  const root = { child: provider };
  const element = { ['__reactContainer$x']: { stateNode: { current: root } } };
  const document = { querySelectorAll: () => [element] };

  withGlobals({ webpackChunksteamui: undefined, document }, () => {
    assert.equal(findExport(isClassWith(SECTIONS)), Sections, 'the class of the mounted instance');
    assert.equal(findExport((value) => typeof value.setQueryData === 'function'), client);
    assert.equal(findExport(isClassWith(FULL_STORE)), undefined);
  });
});

test('a store is hooked on its prototype, with its instance only when Steam exports one', () => {
  const store = new FullStore();
  assert.deepEqual(storeParts(store), { proto: FullStore.prototype, instance: store });
  assert.deepEqual(storeParts(FullStore), { proto: FullStore.prototype });
  assert.equal(storeParts(undefined), undefined);
  assert.equal(storeParts('x'), undefined);
});
