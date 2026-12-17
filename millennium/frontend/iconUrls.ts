/*
  The 2026-12 client keeps an achievement icon as a file name and builds its URL when it draws
  (urlStore.BuildCachedAchievementIconURL), which turned our whole URLs into blank icons.
*/

const WHOLE_URL = /^(https?:\/\/|data:image\/|blob:)/i;
const SHORTCUT_MIN = 0x80000000;
// Any urlStore method building an achievement icon URL; the name is the one seen on the 2026-12 client.
const ICON_BUILDER = /^Build\w*Achievement\w*URL$/i;
const WRAPPED = Symbol.for('aw-next.iconUrl');

/** True for a whole icon URL we gave Steam for a shortcut (appid as Steam's CEF hands it, signed or not). */
export function isOwnIconUrl(appid: unknown, icon: unknown): boolean {
  const id = typeof appid === 'string' ? Number(appid) : appid;
  if (typeof id !== 'number' || !Number.isInteger(id) || id >>> 0 < SHORTCUT_MIN) return false;
  return typeof icon === 'string' && WHOLE_URL.test(icon);
}

function methodNames(store: object): string[] {
  const names = new Set(Object.getOwnPropertyNames(store));
  const proto = Object.getPrototypeOf(store);
  if (proto && proto !== Object.prototype) for (const name of Object.getOwnPropertyNames(proto)) names.add(name);
  return [...names].filter((name) => ICON_BUILDER.test(name));
}

/** Wraps every achievement icon builder of `store` once; returns how many builders it now covers. */
export function passOwnIcons(store: unknown): number {
  if (!store || typeof store !== 'object') return 0;
  let covered = 0;
  for (const name of methodNames(store)) {
    const target = store as Record<string, any>;
    const original = target[name];
    if (typeof original !== 'function') continue;
    if (original[WRAPPED]) {
      covered += 1;
      continue;
    }
    const wrapped = function (this: unknown, appid: unknown, icon: unknown, ...rest: unknown[]) {
      if (isOwnIconUrl(appid, icon)) return icon;
      return original.call(this, appid, icon, ...rest);
    };
    Object.defineProperty(wrapped, WRAPPED, { value: true });
    try {
      target[name] = wrapped;
      if (target[name] === wrapped) covered += 1;
    } catch {
      // a frozen store: nothing to wrap, Steam's builder stays
    }
  }
  return covered;
}

/** Steam's global urlStore; cheap to repeat, so each publish re-checks in case Steam replaced it. */
export function passOwnIconsInSteam(): number {
  try {
    return passOwnIcons(Reflect.get(globalThis, 'urlStore'));
  } catch {
    return 0;
  }
}
