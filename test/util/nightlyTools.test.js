'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { changedPlugins, pluginsSince, logArgs, nextNightlyVersion, tagsToPrune, previousTag, releaseNotes, nightlyHistory, addedSections } = require('../../tools/nightly.js');

const STABLES = ['v3.12.5', 'v3.12.6', 'v3.12.7'];

test('the first nightly after a release leads to its next patch', () => {
  assert.equal(nextNightlyVersion({ packageVersion: '3.12.7', tags: STABLES }), '3.12.8-nightly.1');
});

test('the counter follows the newest nightly of the same base', () => {
  const tags = [...STABLES, 'v3.12.8-nightly.9', 'v3.12.8-nightly.10', 'v3.12.8-nightly.8'];
  assert.equal(nextNightlyVersion({ packageVersion: '3.12.7', tags }), '3.12.8-nightly.11');
});

test('a stable release restarts the counter on the next patch', () => {
  const tags = [...STABLES, 'v3.12.8-nightly.12', 'v3.12.8'];
  assert.equal(nextNightlyVersion({ packageVersion: '3.12.8', tags }), '3.12.9-nightly.1');
});

test('a version bumped ahead on dev becomes the base', () => {
  assert.equal(nextNightlyVersion({ packageVersion: '3.13.0', tags: STABLES }), '3.13.0-nightly.1');
  assert.equal(nextNightlyVersion({ packageVersion: '3.13.0-beta.2', tags: STABLES }), '3.13.0-nightly.1');
});

test('betas and odd tags neither count as stable nor as nightly', () => {
  const tags = [...STABLES, 'v3.13.0-beta.1', 'latest', 'v3.12.8-nightly'];
  assert.equal(nextNightlyVersion({ packageVersion: '3.12.7', tags }), '3.12.8-nightly.1');
});

test('only the newest nightlies are kept, the oldest pruned first', () => {
  const tags = [...STABLES, 'v3.12.8-nightly.1', 'v3.12.8-nightly.2', 'v3.12.8-nightly.3', 'v3.12.8-nightly.4', 'v3.12.9-nightly.1'];
  assert.deepEqual(tagsToPrune(tags, 3), ['v3.12.8-nightly.1', 'v3.12.8-nightly.2']);
  assert.deepEqual(tagsToPrune(STABLES, 3), []);
});

test('the notes start after the last nightly, or the last release when there is none', () => {
  assert.equal(previousTag([...STABLES, 'v3.12.8-nightly.2', 'v3.12.8-nightly.1']), 'v3.12.8-nightly.2');
  assert.equal(previousTag(STABLES), 'v3.12.7');
  assert.equal(previousTag([]), null);
});

test('the notes list each commit with its description and warn that it is a nightly', () => {
  const notes = releaseNotes({
    version: '3.12.8-nightly.2',
    sha: 'abcdef1234567',
    since: 'v3.12.8-nightly.1',
    commits: [{ subject: 'fix: give the platinum its own icon', body: 'The popup showed the last unlock.\n\nNow the game icon.\n' }],
  });
  assert.match(notes, /Nightly build 3\.12\.8-nightly\.2 of the dev branch \(abcdef1\)/);
  assert.match(notes, /Settings > Update channel > Stable/);
  assert.match(notes, /## Changes since v3\.12\.8-nightly\.1/);
  assert.match(notes, /- \*\*fix: give the platinum its own icon\*\*\n {2}The popup showed the last unlock\.\n {2}Now the game icon\./);
});

test('the notes only list commits that change what ships', () => {
  const args = logArgs('v3.12.8-nightly.1', 'abc1234');
  assert.deepEqual(args.slice(args.indexOf('--') + 1), [
    'app', 'watchdog', ':(exclude)watchdog/test', 'NOTICE', 'millennium', 'playnite', 'decky', ':(exclude)playnite/Tests',
  ]);
  assert.ok(args.includes('v3.12.8-nightly.1..abc1234'));
});

test('the push filter of the workflow lists the same shipped paths', () => {
  const workflow = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', '..', '.github', 'workflows', 'nightly.yml'), 'utf8');
  const paths = ['app/**', 'watchdog/**', '!watchdog/test/**', 'NOTICE', 'millennium/**', 'playnite/**', '!playnite/Tests/**', 'decky/**'];
  for (const entry of paths) assert.ok(workflow.includes(`- '${entry}'`), entry);
});

test('a plugin ships with the nightly only when its own files changed', () => {
  assert.deepEqual(changedPlugins(['millennium/backend/main.lua', 'decky/src/feed.ts', 'app/app.js']), ['millennium', 'decky']);
  assert.deepEqual(changedPlugins(['playnite/Tests/BridgeTests.cs']), [], 'a test-only change ships nothing');
  assert.deepEqual(changedPlugins(['playnite/BridgeClient.cs']), ['playnite']);
  assert.deepEqual(changedPlugins([]), []);
});

// A throwaway repository: base, then a Playnite change tagged as a nightly, then that commit amended.
function amendedNightlyRepo() {
  const fs = require('node:fs');
  const os = require('node:os');
  const path = require('node:path');
  const { execFileSync } = require('node:child_process');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-nightly-'));
  const run = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' });
  const write = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
    run('add', rel);
  };
  run('init', '-q');
  write('app/app.js', 'base');
  run('commit', '-q', '-m', 'base');
  write('playnite/AwNextPlugin.cs', 'feature');
  run('commit', '-q', '-m', 'feat');
  run('tag', 'v3.12.9-nightly.36');
  write('playnite/Tests/Fixtures/LICENSE', 'x');
  run('commit', '-q', '--amend', '--no-edit');
  return { dir, run, sha: run('rev-parse', 'HEAD').trim() };
}

test('a plugin changed in an amended, force-pushed commit still ships with the next nightly', () => {
  const { dir, run, sha } = amendedNightlyRepo();
  try {
    assert.deepEqual(pluginsSince('v3.12.9-nightly.36', sha, run), ['playnite']);
    assert.deepEqual(pluginsSince(sha, sha, run), [], 'nothing new since a nightly of this very commit');
  } finally {
    require('node:fs').rmSync(dir, { recursive: true, force: true });
  }
});

test('a rebuild without new commits still says what it is', () => {
  assert.match(releaseNotes({ version: '3.12.8-nightly.3', sha: 'abc1234', since: 'v3.12.8-nightly.2', commits: [] }), /No code change/);
});

const changelog = (...entries) => ['# Changelog', '', '## Unreleased', '', ...entries, '', '## 3.12.9 - 2026-11-30', '', '### Fixed', '', '- **Old.** Shipped.', ''].join('\n');
const SHA = (n) => String(n).repeat(40).slice(0, 40);

// A repository reduced to what the history reads: each ref's changelog, commits and date, a ref named by its tag or its sha.
function fakeRead(refs) {
  const at = (ref) => refs[ref] || Object.values(refs).find((r) => r.sha === ref) || { changelog: '', commits: [] };
  return {
    sha: (ref) => at(ref).sha,
    date: (ref) => at(ref).date,
    changelog: (ref) => at(ref).changelog,
    commits: (since, ref) => at(ref).commits.map((subject) => ({ subject, body: '' })),
  };
}

test('each nightly lists the changelog entries it added, under their headings, newest first', () => {
  const refs = {
    'v3.12.9': { sha: SHA(1), changelog: changelog() },
    'v3.12.10-nightly.1': { sha: SHA(2), date: '2026-11-30T20:59:37Z', commits: ['fix: a'], changelog: changelog('### Fixed', '', '- **Updates install again.** After 3.12.9.') },
    [SHA(3)]: { sha: SHA(3), commits: ['feat: b', 'fix: c'], changelog: changelog('### Improved', '', '- **Solaris shows AW.** More.', '', '### Fixed', '', '- **Updates install again.** After 3.12.9.', '- **Playnite window.** Readable.') },
  };
  const history = nightlyHistory({ version: '3.12.10-nightly.2', sha: SHA(3), date: '2026-12-01T10:29:51Z', previous: null, tags: ['v3.12.9', 'v3.12.10-nightly.1'], read: fakeRead(refs) });
  assert.equal(history.base, '3.12.10');
  assert.deepEqual(history.nightlies.map((n) => n.version), ['3.12.10-nightly.2', '3.12.10-nightly.1']);
  assert.deepEqual(history.nightlies[0], {
    version: '3.12.10-nightly.2',
    sha: SHA(3),
    date: '2026-12-01T10:29:51Z',
    sections: [{ heading: 'Improved', entries: ['**Solaris shows AW.** More.'] }, { heading: 'Fixed', entries: ['**Playnite window.** Readable.'] }],
    commits: ['feat: b', 'fix: c'],
  });
  assert.deepEqual(history.nightlies[1].sections, [{ heading: 'Fixed', entries: ['**Updates install again.** After 3.12.9.'] }]);
});

test('a nightly whose release was deleted stays in the history the next one carries', () => {
  const carried = { base: '3.12.10', nightlies: [{ version: '3.12.10-nightly.1', sha: SHA(2), date: '2026-11-30T20:59:37Z', sections: [{ heading: 'Fixed', entries: ['**A.** a.'] }], commits: ['fix: a'] }] };
  const refs = {
    [SHA(2)]: { sha: SHA(2), changelog: changelog('### Fixed', '', '- **A.** a.') },
    [SHA(3)]: { sha: SHA(3), commits: ['fix: b'], changelog: changelog('### Fixed', '', '- **A.** a.', '- **B.** b.') },
  };
  const history = nightlyHistory({ version: '3.12.10-nightly.2', sha: SHA(3), date: '2026-12-01T00:00:00Z', previous: carried, tags: ['v3.12.9'], read: fakeRead(refs) });
  assert.deepEqual(history.nightlies.map((n) => n.version), ['3.12.10-nightly.2', '3.12.10-nightly.1']);
  assert.deepEqual(history.nightlies[0].sections, [{ heading: 'Fixed', entries: ['**B.** b.'] }]);
  assert.deepEqual(history.nightlies[1], carried.nightlies[0]);
});

test('a new stable starts the history over, and a malformed carried file is ignored', () => {
  const old = { base: '3.12.9', nightlies: [{ version: '3.12.9-nightly.39', sha: SHA(2), date: '2026-11-29T00:00:00Z', sections: [], commits: [] }] };
  const refs = {
    'v3.12.9': { sha: SHA(1), changelog: changelog() },
    [SHA(3)]: { sha: SHA(3), commits: ['fix: a'], changelog: changelog('### Fixed', '', '- **A.** a.') },
  };
  const read = fakeRead(refs);
  for (const previous of [old, { nightlies: 'nope' }, { nightlies: [{ version: '../x', sha: 'zz' }] }]) {
    const history = nightlyHistory({ version: '3.12.10-nightly.1', sha: SHA(3), date: '2026-12-01T00:00:00Z', previous, tags: ['v3.12.9'], read });
    assert.deepEqual(history.nightlies.map((n) => n.version), ['3.12.10-nightly.1']);
    assert.deepEqual(history.nightlies[0].sections, [{ heading: 'Fixed', entries: ['**A.** a.'] }]);
  }
});

test('an edited entry counts for the nightly that changed it', () => {
  assert.deepEqual(addedSections(changelog('### Improved', '', '- **Themes (extension 1.3.3).** x'), changelog('### Improved', '', '- **Themes (extension 1.3.4).** x')), [{ heading: 'Improved', entries: ['**Themes (extension 1.3.4).** x'] }]);
  assert.deepEqual(addedSections(changelog('### Fixed', '', '- **A.** a'), changelog('### Fixed', '', '- **A.**', '  a')), [], 'rewrapped is not changed');
});
