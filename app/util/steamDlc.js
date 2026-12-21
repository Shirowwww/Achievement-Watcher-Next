'use strict';

// A game's DLC as Steam's product info knows them, hidden and delisted ones included: the store page
// only lists what is on sale.

const NAME_BATCH = 100;

// Distinct positive ids, without the game's own.
function cleanDlcIds(appid, values) {
  const own = Number(appid);
  const ids = (Array.isArray(values) ? values : [])
    .map((value) => String(value ?? '').trim())
    .filter((value) => /^\d+$/.test(value))
    .map(Number);
  return [...new Set(ids)].filter((id) => Number.isSafeInteger(id) && id > 0 && id !== own);
}

// `listofdlc` stops at 64 entries, so the depots can name DLC it leaves out.
function dlcIdsFromAppInfo(appid, appinfo) {
  const listed = String(appinfo?.extended?.listofdlc ?? '').split(',');
  const depots = Object.values(appinfo?.depots || {}).map((depot) => depot?.dlcappid);
  return cleanDlcIds(appid, [...listed, ...depots]);
}

// The DLC ids; null when Steam gave no usable answer, which is not "no DLC".
// `fetchProductInfo(ids)` resolves to steam-user's { apps, unknownApps }, or null.
async function fetchProductDlcIds(appid, fetchProductInfo) {
  const id = Number(appid);
  const answer = await fetchProductInfo([id]);
  const record = answer?.apps?.[id];
  if (!record) return answer?.unknownApps?.map(Number).includes(id) ? [] : null;
  const ids = dlcIdsFromAppInfo(id, record.appinfo);
  return ids.length === 0 && (record.missingToken || !record.appinfo) ? null : ids;
}

// { id: name } for the ids Steam names; whatever was read before a failure is kept.
async function fetchProductNames(ids, fetchProductInfo) {
  const names = {};
  for (let i = 0; i < ids.length; i += NAME_BATCH) {
    const chunk = ids.slice(i, i + NAME_BATCH);
    const apps = (await fetchProductInfo(chunk))?.apps;
    if (!apps) break;
    for (const id of chunk) {
      const name = String(apps[id]?.appinfo?.common?.name ?? '').trim();
      if (name) names[id] = name;
    }
  }
  return names;
}

module.exports = { cleanDlcIds, dlcIdsFromAppInfo, fetchProductDlcIds, fetchProductNames };
