'use strict';

/*
  What an achievement asks of the player (can be missed, needs other people...), from the tags
  Steam Hunters' members give to Steam achievements. Only the ones worth knowing before playing are
  kept, in the order they are shown; the full list is at steamhunters.com/api/achievement-tags.
*/
const TAG_IDS = {
  missable: [1],
  story: [3, 28],
  choice: [13],
  difficulty: [4, 5],
  multiplayer: [2],
  online: [10],
  collectible: [9],
};

const TAGS = Object.keys(TAG_IDS);

function tagsOf(tagIds) {
  const ids = new Set(Array.isArray(tagIds) ? tagIds : []);
  const found = TAGS.filter((tag) => TAG_IDS[tag].some((id) => ids.has(id)));
  // Playing with others already says it is online.
  return found.includes('multiplayer') ? found.filter((tag) => tag !== 'online') : found;
}

// { apiName: [tag, ...] } for the achievements that have one, null when none has.
function tagsByAchievement(list) {
  const tagged = [];
  for (const entry of Array.isArray(list) ? list : []) {
    const name = entry && typeof entry.apiName === 'string' ? entry.apiName : '';
    const tags = name ? tagsOf(entry.tagIds) : [];
    if (tags.length) tagged.push([name, tags]);
  }
  return tagged.length ? Object.fromEntries(tagged) : null;
}

module.exports = { TAGS, tagsByAchievement };
