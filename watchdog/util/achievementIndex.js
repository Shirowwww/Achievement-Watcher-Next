'use strict';

// crc checksums are only built for the emulators that key achievements by crc32 of the api name.
const crc = require('./lazyRequire.js').lazyRequire('crc');

function normalizeName(value) {
  return String(value == null ? '' : value)
    .trim()
    .toUpperCase();
}

// Building these indexes once per scan avoids walking the whole schema and prior cache per
// achievement, while keeping Array.find's "first matching entry wins" behaviour for duplicates.
function buildSchemaIndex(entries, { includeCrc = false } = {}) {
  const byName = new Map();
  const crcEntries = [];

  for (const achievement of Array.isArray(entries) ? entries : []) {
    if (!achievement || achievement.name == null) continue;
    const name = String(achievement.name);
    const normalized = normalizeName(name);
    if (!byName.has(normalized)) byName.set(normalized, achievement);
    if (includeCrc) crcEntries.push({ checksum: crc.crc32(name).toString(16), achievement });
  }

  return { byName, crcEntries };
}

function findSchemaAchievement(index, parsedAchievement) {
  if (!index || !parsedAchievement) return undefined;

  if (parsedAchievement.crc) {
    const crcValues = parsedAchievement.crc;
    return index.crcEntries.find(({ checksum }) => crcValues.includes(checksum))?.achievement;
  }

  return index.byName.get(normalizeName(parsedAchievement.name));
}

// Of two save entries for one achievement, the one to keep: unlocked first, then its earliest time.
function preferredTwin(kept, other) {
  if (Boolean(other.Achieved) !== Boolean(kept.Achieved)) return other.Achieved ? other : kept;
  if (kept.Achieved) {
    const a = Number(kept.UnlockTime) || 0;
    const b = Number(other.UnlockTime) || 0;
    return b > 0 && (a === 0 || b < a) ? other : kept;
  }
  return (Number(other.CurProgress) || 0) > (Number(kept.CurProgress) || 0) ? other : kept;
}

/*
  One entry per schema achievement, under its schema name. A save can hold one achievement in two
  spellings (RUNE keeps [LUMIERE] locked beside the [Lumiere] the game asked for), and the locked
  twin made the other read as a fresh unlock on every read. Entries the schema lacks stay as they are.
*/
function foldOntoSchema(entries, schemaIndex) {
  const folded = [];
  const slotOf = new Map();
  for (const entry of Array.isArray(entries) ? entries : []) {
    const schema = entry && findSchemaAchievement(schemaIndex, entry);
    if (!schema) {
      folded.push(entry);
      continue;
    }
    const named = { ...entry, name: schema.name };
    delete named.crc;
    const key = normalizeName(schema.name);
    if (slotOf.has(key)) folded[slotOf.get(key)] = preferredTwin(folded[slotOf.get(key)], named);
    else {
      slotOf.set(key, folded.length);
      folded.push(named);
    }
  }
  return folded;
}

// Matched like the schema is; a baseline saved before the fold may still hold both spellings.
function buildPreviousAchievementIndex(entries) {
  const byName = new Map();

  for (const achievement of Array.isArray(entries) ? entries : []) {
    if (!achievement) continue;
    const key = normalizeName(achievement.name);
    const kept = byName.get(key);
    if (!kept || (achievement.Achieved && !kept.Achieved)) byName.set(key, achievement);
  }

  return { byName, get: (name) => byName.get(normalizeName(name)) };
}

// The schema names (upper-cased) of the `limit` most recent unlocks. A crc-keyed record (SmartSteamEmu)
// is named by its index until the schema resolves it, so it is resolved here first.
// An unlock the save stamps at or after `since` (unix seconds) was earned while watching, so it is
// never cut by the limit: a save empty at startup may receive several unlocks in one write.
function seedPreviewNames(unlocked, schemaIndex, limit, { since = 0 } = {}) {
  const nameOf = (a) => normalizeName((findSchemaAchievement(schemaIndex, a) || a).name);
  const byTime = unlocked.slice().sort((a, b) => Number(b.UnlockTime || 0) - Number(a.UnlockTime || 0));
  const fresh = since > 0 ? byTime.filter((a) => Number(a.UnlockTime) >= since) : [];
  return new Set([...byTime.slice(0, limit), ...fresh].map(nameOf));
}

/*
  What 100% means: Steam no longer counts an archived achievement for players who never earned it,
  nor one it removed. `inScope` (app/util/platinumScope.js) narrows it to what the platinum waits
  for, the base game's by default; without it the whole list counts.
*/
const counts = (achievement, inScope) => !achievement.archived && !achievement.removed && (!inScope || inScope(achievement));

function requiredEntries(schemaEntries, inScope = null) {
  return (Array.isArray(schemaEntries) ? schemaEntries : []).filter((achievement) => achievement && counts(achievement, inScope));
}

const requiredCount = (schemaEntries, inScope = null) => requiredEntries(schemaEntries, inScope).length;

function requiredUnlockedCount(entries, schemaIndex, inScope = null) {
  let count = 0;
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (!entry || entry.Achieved != 1) continue;
    const schema = findSchemaAchievement(schemaIndex, entry);
    // A save entry the schema does not know counts only when the whole list does.
    if (schema ? counts(schema, inScope) : !inScope) count += 1;
  }
  return count;
}

// The schema entries a read unlocks that the baseline had not, among those the platinum waits for.
function freshRequiredUnlocks(entries, schemaIndex, previousIndex, inScope = null) {
  return (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry && entry.Achieved == 1)
    .map((entry) => findSchemaAchievement(schemaIndex, entry))
    .filter((schema) => schema && counts(schema, inScope) && !(previousIndex.get(schema.name) || {}).Achieved);
}

// The indexes of one read in the order to notify them: the save's own, with the game's platinum
// (any of `lastNames`) moved after the rest, as PlayStation pops it after the trophy that earns it.
function platinumLastOrder(entries, schemaIndex, lastNames) {
  const last = new Set((lastNames || []).filter(Boolean).map(normalizeName));
  const list = Array.isArray(entries) ? entries : [];
  const isLast = (entry) => {
    if (last.size === 0 || !entry) return false;
    return last.has(normalizeName((findSchemaAchievement(schemaIndex, entry) || entry).name));
  };
  const order = list.map((_, i) => i);
  return [...order.filter((i) => !isLast(list[i])), ...order.filter((i) => isLast(list[i]))];
}

// Unlocks the schema does not know that the baseline had not recorded as unlocked yet: a DLC or an
// update added them. An unknown entry already in the baseline is old news and asks for nothing.
function newUnknownUnlocks(entries, schemaIndex, previousIndex) {
  return (Array.isArray(entries) ? entries : []).filter((entry) => {
    if (!entry || !entry.Achieved || findSchemaAchievement(schemaIndex, entry)) return false;
    const previous = previousIndex.get(entry.name);
    return !(previous && previous.Achieved);
  });
}

module.exports = {
  buildSchemaIndex,
  findSchemaAchievement,
  buildPreviousAchievementIndex,
  foldOntoSchema,
  seedPreviewNames,
  requiredEntries,
  requiredCount,
  requiredUnlockedCount,
  freshRequiredUnlocks,
  platinumLastOrder,
  newUnknownUnlocks,
};
