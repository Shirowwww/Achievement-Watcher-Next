'use strict';

// A real Steam account number: Steam's own "0" placeholder and empty names are not accounts.
const isRealAccountId = (user) => /^[1-9]\d*$/.test(String(user == null ? '' : user).trim());

// The local account ids worth listing, each once.
function realAccountIds(users) {
  return [...new Set((users || []).map((user) => String(user).trim()).filter(isRealAccountId))];
}

/*
  The rows of the "Filter by user" dropdown: the "all accounts" row (value "0", text null so the
  caller keeps its translated option), then one row per real account, each once. A saved account
  missing from the list (offline) stays selectable.
*/
function steamUserOptions(list, selected) {
  const chosen = String(selected == null ? '0' : selected);
  const rows = [];
  const seen = new Set();
  for (const user of Array.isArray(list) ? list : []) {
    const value = user && String(user.user == null ? '' : user.user).trim();
    if (!isRealAccountId(value) || seen.has(value)) continue;
    seen.add(value);
    rows.push({ value, text: String(user.name || value), selected: value === chosen });
  }
  if (isRealAccountId(chosen) && !seen.has(chosen)) rows.push({ value: chosen, text: chosen, selected: true });
  return [{ value: '0', text: null, selected: !rows.some((row) => row.selected) }, ...rows];
}

module.exports = { isRealAccountId, realAccountIds, steamUserOptions };
