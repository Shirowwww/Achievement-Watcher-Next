'use strict';

/*
  The DLC an unlocked achievement belongs to and how far that DLC is, for imported SAN themes whose
  card has a DLC tab: { name, unlocked, total }, or undefined for one of the base game. The whole
  DLC counts, whatever the platinum waits for; archived and removed achievements do not.
*/
function dlcSetOf(list, achievement, { categoryOf = (entry) => entry.category, isEarned }) {
  const keyOf = (entry) => String(categoryOf(entry) || '').trim();
  const name = achievement ? keyOf(achievement) : '';
  if (!name) return undefined;
  const members = list.filter((entry) => entry && !entry.archived && !entry.removed && keyOf(entry) === name);
  return { name, unlocked: members.filter(isEarned).length, total: members.length };
}

module.exports = { dlcSetOf };
