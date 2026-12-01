'use strict';

/*
  The nightly builds' bookkeeping, run by .github/workflows/nightly.yml:
    node tools/nightly.js version          the next vX.Y.Z-nightly.N
    node tools/nightly.js notes <sha>      the release notes, from the commits since the last nightly
    node tools/nightly.js previous         the tag the notes start after
    node tools/nightly.js history <sha> [previous.json]
                                           nightly-notes.json: every nightly towards X.Y.Z, for What's new
    node tools/nightly.js plugins <sha>    the plugins changed since the last nightly, to ship with it
    node tools/nightly.js prune <keep>     the nightly tags to delete, oldest first
  X.Y.Z is the version dev works towards: app/package.json when it is ahead of the last stable tag,
  otherwise that tag's next patch, so a nightly always sorts below the release it leads to.
*/

const { execFileSync } = require('node:child_process');
const path = require('node:path');
const semver = require(path.join(__dirname, '..', 'app', 'node_modules', 'semver'));

const CHANNEL = 'nightly';
const MAX_BODY_LINES = 6;
const MAX_HISTORY = 200;

const versionOf = (tag) => semver.valid(String(tag || '').trim());
const isNightly = (version) => {
  const pre = semver.prerelease(version);
  return Boolean(pre) && pre[0] === CHANNEL && Number.isInteger(pre[1]);
};

/** @param {string[]} tags @returns {string[]} the nightly versions, newest first */
function nightlyVersions(tags) {
  return tags.map(versionOf).filter((v) => v && isNightly(v)).sort(semver.rcompare);
}

/** @param {string[]} tags @returns {string | null} the newest stable version */
function latestStable(tags) {
  return tags.map(versionOf).filter((v) => v && semver.prerelease(v) === null).sort(semver.rcompare)[0] || null;
}

/**
 * @param {{ packageVersion: string, tags: string[] }} input
 * @returns {string} the next nightly version, without the leading v
 */
function nextNightlyVersion({ packageVersion, tags }) {
  const stable = latestStable(tags) || '0.0.0';
  const declared = semver.valid(semver.coerce(packageVersion));
  const base = declared && semver.gt(declared, stable) ? declared : semver.inc(stable, 'patch');
  const sameBase = nightlyVersions(tags).filter((v) => semver.coerce(v).version === base);
  const last = sameBase.length ? semver.prerelease(sameBase[0])[1] : 0;
  return `${base}-${CHANNEL}.${last + 1}`;
}

/** @param {string[]} tags @param {number} keep @returns {string[]} the tags to delete, as v-prefixed tags */
function tagsToPrune(tags, keep) {
  return nightlyVersions(tags)
    .slice(Math.max(0, keep))
    .toReversed()
    .map((v) => `v${v}`);
}

/** @param {string[]} tags @returns {string | null} the tag the next notes start after */
function previousTag(tags) {
  const nightly = nightlyVersions(tags)[0];
  const stable = latestStable(tags);
  if (nightly) return `v${nightly}`;
  return stable ? `v${stable}` : null;
}

function commitLines({ subject, body }) {
  const lines = String(body || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, MAX_BODY_LINES);
  return [`- **${subject.trim()}**`, ...lines.map((line) => `  ${line}`)];
}

/**
 * @param {{ version: string, sha: string, since: string | null, commits: { subject: string, body: string }[] }} input
 * @returns {string} the release notes, Markdown
 */
function releaseNotes({ version, sha, since, commits }) {
  const head = [
    `Nightly build ${version} of the dev branch (${sha.slice(0, 7)}).`,
    '',
    'Built automatically from the latest changes, before they are tested in a release: expect new features early, and new bugs too. Settings > Update channel > Stable goes back to the latest stable version.',
    '',
    since ? `## Changes since ${since}` : '## Changes',
    '',
  ];
  const body = commits.length ? commits.flatMap(commitLines) : ['- No code change, a rebuild of the same commit.'];
  return [...head, ...body, ''].join('\n');
}

/** @param {string} markdown CHANGELOG.md @returns {{ heading: string, entry: string }[]} its Unreleased entries */
function unreleasedEntries(markdown) {
  const parts = String(markdown || '').split(/^## Unreleased[ \t]*$/m);
  if (parts.length < 2) return [];
  return parts[1]
    .split(/^## /m)[0]
    .split(/^### /m)
    .slice(1)
    .flatMap((group) => {
      const [heading, ...rest] = group.split('\n');
      return rest
        .join('\n')
        .split(/^- /m)
        .slice(1)
        .map((entry) => ({ heading: heading.trim(), entry: entry.replace(/\s+/g, ' ').trim() }))
        .filter(({ entry }) => entry);
    });
}

/** The Unreleased entries `after` has and `before` has not, grouped under their headings in order. */
function addedSections(before, after) {
  const known = new Set(unreleasedEntries(before).map(({ entry }) => entry));
  const sections = [];
  for (const { heading, entry } of unreleasedEntries(after)) {
    if (known.has(entry)) continue;
    const section = sections.find((s) => s.heading === heading);
    if (section) section.entries.push(entry);
    else sections.push({ heading, entries: [entry] });
  }
  return sections;
}

const SHA_RE = /^[0-9a-f]{40}$/;
const isTextList = (list) => Array.isArray(list) && list.every((item) => typeof item === 'string');

// The carried file's nightlies of this base, the malformed ones left out: CI wrote it, but a release asset can be replaced by hand.
function carriedNightlies(previous, base) {
  const list = previous && Array.isArray(previous.nightlies) ? previous.nightlies : [];
  return list.filter(
    (n) =>
      n &&
      typeof n.version === 'string' &&
      isNightly(versionOf(n.version) || '') &&
      semver.coerce(n.version).version === base &&
      SHA_RE.test(String(n.sha)) &&
      typeof n.date === 'string' &&
      isTextList(n.commits) &&
      Array.isArray(n.sections) &&
      n.sections.every((s) => s && typeof s.heading === 'string' && isTextList(s.entries)),
  );
}

/*
  Every nightly of the version dev works towards, newest first, with what each added to the
  changelog's Unreleased section and its commits. The previous nightly's file is carried over, so a
  nightly whose release was pruned keeps its entry; one it lacks is rebuilt from its tag when the
  nightly before it is known. `read` reaches git: sha, date, changelog and commits of a ref.
*/
function nightlyHistory({ version, sha, date, previous, tags, read }) {
  const base = semver.coerce(version).version;
  const known = new Map(carriedNightlies(previous, base).map((n) => [n.version, n]));
  const tagSet = new Set(tags);
  const stable = latestStable(tags);
  const refOf = (v) => (known.has(v) ? known.get(v).sha : tagSet.has(`v${v}`) ? `v${v}` : null);
  const sinceOf = (v) => {
    const n = semver.prerelease(v)[1];
    if (n === 1) return stable ? `v${stable}` : null;
    return refOf(`${base}-${CHANNEL}.${n - 1}`);
  };
  const entryFor = (v, ref, since, when) => ({
    version: v,
    sha: read.sha(ref),
    date: when || read.date(ref),
    sections: since ? addedSections(read.changelog(since), read.changelog(ref)) : [],
    commits: read.commits(since, ref).map((c) => c.subject.trim()),
  });
  const missing = nightlyVersions(tags).filter((v) => semver.coerce(v).version === base && v !== version && !known.has(v));
  for (const v of missing.toReversed()) {
    const since = sinceOf(v);
    if (since) known.set(v, entryFor(v, `v${v}`, since));
  }
  known.set(version, entryFor(version, sha, sinceOf(version) || previousTag(tags), date));
  const nightlies = [...known.values()].sort((a, b) => semver.rcompare(a.version, b.version)).slice(0, MAX_HISTORY);
  return { base, nightlies };
}

function readChangelog(ref) {
  try {
    return git('show', `${ref}:CHANGELOG.md`);
  } catch {
    return '';
  }
}

const gitRead = {
  sha: (ref) => git('rev-parse', `${ref}^{commit}`).trim(),
  date: (ref) => git('log', '-1', '--format=%cI', ref).trim(),
  changelog: readChangelog,
  commits: (since, ref) => readCommits(since, ref),
};

function readJsonFile(file) {
  try {
    return file ? JSON.parse(require('node:fs').readFileSync(file, 'utf8')) : null;
  } catch {
    return null;
  }
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });

function readTags() {
  return git('tag', '--list', 'v*').split('\n').map((t) => t.trim()).filter(Boolean);
}

// What ships, as the workflow's push filter lists it: the notes keep only the commits that change it.
const PLUGINS = Object.freeze(['millennium', 'playnite', 'decky']);
const SHIPPED_PATHS = Object.freeze([
  'app', 'watchdog', ':(exclude)watchdog/test', 'NOTICE', ...PLUGINS, ':(exclude)playnite/Tests',
]);

/** @param {string[]} files paths changed since the last nightly @returns {string[]} the plugins to ship again */
function changedPlugins(files) {
  return PLUGINS.filter((plugin) =>
    files.some((file) => file.startsWith(`${plugin}/`) && !file.startsWith('playnite/Tests/')));
}

/*
  Compared from the last commit both nightlies share: when the previous nightly's commit was amended
  and force-pushed, it is no ancestor of this one, and a plain tree diff only saw what the amend
  changed, so a plugin changed in that commit shipped with neither (3.12.9-nightly.37).
*/
/** @param {string | null} since @param {string} sha @returns {string[]} the plugins to ship */
function pluginsSince(since, sha, run = git) {
  const base = since ? run('merge-base', since, sha).trim() : null;
  const files = run('diff', '--name-only', base ? `${base}..${sha}` : sha, '--', ...PLUGINS).split('\n').filter(Boolean);
  return changedPlugins(files);
}

/** @param {string | null} since @param {string} sha @returns {string[]} the git log arguments */
function logArgs(since, sha) {
  return ['log', '--no-merges', '--format=%s%x1f%b%x1e', since ? `${since}..${sha}` : sha, '--', ...SHIPPED_PATHS];
}

function readCommits(since, sha) {
  return git(...logArgs(since, sha))
    .split('\x1e')
    .map((record) => record.replace(/^\n/, ''))
    .filter((record) => record.trim())
    .map((record) => {
      const [subject, body] = record.split('\x1f');
      return { subject, body };
    });
}

function main([command, arg]) {
  const tags = readTags();
  if (command === 'version') {
    const packageVersion = require(path.join(__dirname, '..', 'app', 'package.json')).version;
    return nextNightlyVersion({ packageVersion, tags });
  }
  if (command === 'notes') {
    const version = process.env.NIGHTLY_VERSION;
    if (!arg || !version) throw new Error('usage: NIGHTLY_VERSION=<version> nightly.js notes <sha>');
    const since = previousTag(tags);
    return releaseNotes({ version, sha: arg, since, commits: readCommits(since, arg) });
  }
  if (command === 'previous') return previousTag(tags) || '';
  if (command === 'history') {
    const version = process.env.NIGHTLY_VERSION;
    if (!arg || !version) throw new Error('usage: NIGHTLY_VERSION=<version> nightly.js history <sha> [previous.json]');
    const previous = readJsonFile(process.argv[4]);
    return JSON.stringify(nightlyHistory({ version, sha: arg, date: new Date().toISOString(), previous, tags, read: gitRead }));
  }
  if (command === 'plugins') {
    if (!arg) throw new Error('usage: nightly.js plugins <sha>');
    return pluginsSince(previousTag(tags), arg).join(' ');
  }
  if (command === 'prune') {
    const keep = Number(arg);
    if (!Number.isInteger(keep) || keep < 1) throw new Error('usage: nightly.js prune <keep, 1 or more>');
    return tagsToPrune(tags, keep).join('\n');
  }
  throw new Error('usage: nightly.js version | notes <sha> | previous | history <sha> [previous.json] | plugins <sha> | prune <keep>');
}

if (require.main === module) {
  try {
    process.stdout.write(`${main(process.argv.slice(2))}\n`);
  } catch (err) {
    process.stderr.write(`${err.message}\n`);
    process.exit(1);
  }
}

module.exports = { changedPlugins, pluginsSince, logArgs, nextNightlyVersion, tagsToPrune, previousTag, releaseNotes, nightlyVersions, latestStable, nightlyHistory, addedSections };
