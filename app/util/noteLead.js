'use strict';

/*
  A release note opens on its subject ("GOG account (#299). Sign in from..."): split there, the
  subject can be shown as a title over the rest, in every language the notes are written in.
*/

const MAX_LEAD = 90;
const OPENING = new RegExp(`^(.{2,${MAX_LEAD}}?)(?:[.!?]\\s+|\\s?:\\s+|[。！？：]\\s*)(\\S.*)$`, 'su');
const ISSUES = /^(.*\S)\s*[(（]((?:#\d+[\s,、]*)+)[)）]$/su;
// A nightly without release notes lists its commits: "fix: ..." names a kind of change, not a subject.
const COMMIT_TYPE = /^(?:build|chore|ci|docs|feat|fix|perf|refactor|style|test)(?:\([^)]*\))?!?$/i;

const count = (text, pattern) => (text.match(pattern) || []).length;

/** @param {string} text @returns {{ lead: string, issues: string, body: string } | null} null for a note without a subject */
function splitLead(text) {
  const parts = OPENING.exec(String(text || '').trim());
  if (!parts) return null;
  const [, opening, body] = parts;
  // Cut inside brackets, the two halves would each lack one.
  if (COMMIT_TYPE.test(opening) || count(opening, /[(（]/g) !== count(opening, /[)）]/g)) return null;
  const issues = ISSUES.exec(opening);
  return { lead: issues ? issues[1] : opening, issues: issues ? issues[2].trim() : '', body };
}

module.exports = { splitLead };
