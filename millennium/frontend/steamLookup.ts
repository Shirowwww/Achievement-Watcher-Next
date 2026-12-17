/*
  Finds Steam's internals by signature, through three routes tried in order. Millennium's registry
  comes first: Millennium keeps it current for each Steam build, the webpack one and, since the
  2026-12 client, the rolldown ES modules where it also exports each chunk's top-level classes. Our
  own webpack probe serves a Millennium too old to have it, and React's live tree is the last resort.
*/

export type ExportTest = (value: unknown) => boolean;
/** Millennium's findModuleExport: the first export of any Steam module that passes the filter. */
export type RegistryFinder = (filter: (value: unknown, name?: unknown) => boolean) => unknown;

interface WebpackRequire {
  (id: string): unknown;
  m: Record<string, unknown>;
}

let cachedRequire: WebpackRequire | undefined;

// Steam before 2026-12 hands its webpack require to any chunk that asks: the documented runtime contract.
function webpackRequire(): WebpackRequire | undefined {
  if (cachedRequire) return cachedRequire;
  const chunks = Reflect.get(globalThis, 'webpackChunksteamui') as unknown[] | undefined;
  if (!Array.isArray(chunks)) return undefined;
  const key = `__awnext_probe_${Date.now()}`;
  chunks.push([[key], { [key]: (_m: unknown, _e: unknown, r: WebpackRequire) => (cachedRequire = r) }, (r: WebpackRequire & { s?: string }) => r((r.s = key))]);
  return cachedRequire;
}

function passes(test: ExportTest, value: unknown): boolean {
  try {
    return !!value && test(value);
  } catch {
    return false;
  }
}

function webpackExport(test: ExportTest): unknown {
  const req = webpackRequire();
  if (!req) return undefined;
  for (const id of Object.keys(req.m)) {
    let module: unknown;
    try {
      module = req(id);
    } catch {
      continue;
    }
    if (!module || (typeof module !== 'object' && typeof module !== 'function')) continue;
    for (const key of Object.keys(module as object)) {
      let value: unknown;
      try {
        value = (module as Record<string, unknown>)[key];
      } catch {
        continue; // a getter that throws outside its context
      }
      if (passes(test, value)) return value;
    }
  }
  return undefined;
}

interface Fiber {
  child?: Fiber | null;
  sibling?: Fiber | null;
  return?: Fiber | null;
  stateNode?: any;
  type?: unknown;
  memoizedProps?: { client?: unknown; value?: unknown } | null;
}

function fiberRoots(doc: Document): Fiber[] {
  const roots = new Set<Fiber>();
  for (const element of Array.from(doc.querySelectorAll('*'))) {
    const key = Object.keys(element).find((name) => name.startsWith('__reactFiber$') || name.startsWith('__reactContainer$'));
    let fiber = key ? ((element as unknown as Record<string, Fiber | undefined>)[key] ?? undefined) : undefined;
    if (!fiber) continue;
    while (fiber.return) fiber = fiber.return;
    roots.add(fiber.stateNode?.current ?? fiber);
  }
  return [...roots];
}

// What a mounted component exposes: its class and instance, and a provider's client or value.
function fiberExport(test: ExportTest): unknown {
  const doc = Reflect.get(globalThis, 'document') as Document | undefined;
  if (!doc?.querySelectorAll) return undefined;
  const seen = new Set<Fiber>();
  const stack = fiberRoots(doc);
  while (stack.length) {
    const fiber = stack.pop() as Fiber;
    if (seen.has(fiber)) continue;
    seen.add(fiber);
    for (const candidate of [fiber.stateNode?.constructor, fiber.stateNode, fiber.type, fiber.memoizedProps?.client, fiber.memoizedProps?.value]) {
      if (passes(test, candidate)) return candidate;
    }
    if (fiber.child) stack.push(fiber.child);
    if (fiber.sibling) stack.push(fiber.sibling);
  }
  return undefined;
}

let registry: RegistryFinder | undefined;

/** Millennium's registry, handed over by the entry point (the only file importing @steambrew/client). */
export function setModuleRegistry(finder: RegistryFinder | undefined): void {
  registry = typeof finder === 'function' ? finder : undefined;
  cachedRequire = undefined;
}

function registryExport(test: ExportTest): unknown {
  if (!registry) return undefined;
  try {
    return registry((value) => passes(test, value)) ?? undefined;
  } catch {
    return undefined;
  }
}

/** The first Steam export passing `test`, by signature: module ids and minified names move between builds. */
export function findExport(test: ExportTest): unknown {
  return registryExport(test) ?? webpackExport(test) ?? fiberExport(test);
}

function prototypeHas(proto: object | null | undefined, methods: string[]): boolean {
  if (!proto) return false;
  try {
    const names = Object.getOwnPropertyNames(proto);
    return methods.every((name) => names.includes(name));
  } catch {
    return false;
  }
}

export const isClassWith = (methods: string[]): ExportTest => (value) => typeof value === 'function' && prototypeHas((value as { prototype?: object }).prototype, methods);
export const isStoreWith = (methods: string[]): ExportTest => (value) => !!value && typeof value === 'object' && prototypeHas(Object.getPrototypeOf(value), methods);

/**
 * A store as Steam exposes it: the instance where a module exports it, or only its class (the
 * 2026-12 client keeps the achievements store's instance inside its chunk). The prototype is what
 * gets hooked either way; a class-only store's instance is learnt from its first call.
 */
export function storeParts(found: unknown): { proto: Record<string, any>; instance?: Record<string, any> } | undefined {
  if (typeof found === 'function') {
    const proto = (found as { prototype?: Record<string, any> }).prototype;
    return proto ? { proto } : undefined;
  }
  if (!found || typeof found !== 'object') return undefined;
  const proto = Object.getPrototypeOf(found) as Record<string, any> | null;
  return proto ? { proto, instance: found as Record<string, any> } : undefined;
}
