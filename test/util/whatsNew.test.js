'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');

const whatsNew = require(path.join(__dirname, '../../app/util/whatsNew.js'));

const CHANGELOG = [
  '# Changelog',
  '',
  '## Unreleased',
  '',
  '### Added',
  '',
  '- **Sort a game under another name (#56).** Game settings > Sort as..., in a game\'s right-click menu,',
  '  files "The Witcher 3" under W. Leave the field empty to sort it by its name again.',
  '- **EA account sign-in.** Settings > Sources > EA account imports the [achievements](https://x.y) of',
  '  the EA games on your account.',
  '',
  '### Fixed',
  '',
  '- A plain line without a bold title, using `code`.',
  '',
  '### Removed',
  '',
  '## 3.12.8 - 2026-11-22',
  '',
  '- **An old entry.** Not part of the nightlies.',
].join('\n');

test('the nightly notes are the Unreleased section, one short line per entry', () => {
  assert.deepEqual(whatsNew.unreleasedBlocks(CHANGELOG), [
    { kind: 'heading', text: 'Added' },
    { kind: 'item', text: 'Sort a game under another name (#56). Game settings > Sort as..., in a game\'s right-click menu, files "The Witcher 3" under W.' },
    { kind: 'item', text: 'EA account sign-in. Settings > Sources > EA account imports the achievements of the EA games on your account.' },
    { kind: 'heading', text: 'Fixed' },
    { kind: 'item', text: 'A plain line without a bold title, using code.' },
  ]);
});

test('a changelog without an Unreleased section, or with an empty one, gives no nightly notes', () => {
  assert.deepEqual(whatsNew.unreleasedBlocks('# Changelog\n\n## 3.12.8\n\n- **x.** y.'), []);
  assert.deepEqual(whatsNew.unreleasedBlocks('## Unreleased\n\n## 3.12.8\n- **x.** y.'), []);
  assert.deepEqual(whatsNew.unreleasedBlocks(null), []);
});

const ENGLISH = {
  '3.12.7': [{ kind: 'text', text: 'Seven.' }],
  '3.12.8': [{ kind: 'text', text: 'Eight.' }, { kind: 'item', text: 'A change.' }],
  '3.12.10': [{ kind: 'text', text: 'Ten.' }],
};

test('stable versions come newest first, in the reader\'s language when its notes are whole', () => {
  const french = { '3.12.8': [{ kind: 'text', text: 'Huit.' }, { kind: 'item', text: 'Un changement.' }] };
  const versions = whatsNew.stableVersions(ENGLISH, french);
  assert.deepEqual(versions.map((v) => v.version), ['3.12.10', '3.12.8', '3.12.7']);
  assert.equal(versions[1].blocks[0].text, 'Huit.');
  assert.equal(versions[0].blocks[0].text, 'Ten.', 'a version the translation lacks keeps its English notes');
});

test('malformed notes are dropped rather than shown, a half-broken translation falls back to English', () => {
  const broken = { '3.12.8': [{ kind: 'text', text: 'Huit.' }, { kind: 'script', text: 'x' }], 'not-a-version': [{ kind: 'text', text: 'x' }] };
  const versions = whatsNew.stableVersions({ ...ENGLISH, '3.12.6': 'oops' }, broken);
  assert.deepEqual(versions.map((v) => v.version), ['3.12.10', '3.12.8', '3.12.7']);
  assert.equal(versions[1].blocks[0].text, 'Eight.');
  assert.deepEqual(whatsNew.stableVersions(null, null), []);
});

test('the versions since the last visit are the stable ones newer than it', () => {
  const versions = whatsNew.stableVersions(ENGLISH, null);
  assert.deepEqual(whatsNew.versionsSince(versions, '3.12.7').map((v) => v.version), ['3.12.10', '3.12.8']);
  assert.deepEqual(whatsNew.versionsSince(versions, '3.12.10'), []);
  assert.deepEqual(whatsNew.versionsSince(versions, ''), [], 'no visit recorded: nothing to catch up on');
});

test('an update to a newer stable version opens the page once, when the setting allows it', () => {
  assert.deepEqual(whatsNew.afterStart({ current: '3.12.9', seen: '3.12.8', enabled: true, onboarded: true }), { open: true, seen: '3.12.9' });
  assert.deepEqual(whatsNew.afterStart({ current: '3.12.9', seen: '3.12.8', enabled: false, onboarded: true }), { open: false, seen: '3.12.9' });
  assert.deepEqual(whatsNew.afterStart({ current: '3.12.9', seen: '3.12.9', enabled: true, onboarded: true }), { open: false, seen: '3.12.9' });
});

test('a first install records its version quietly, an existing profile meeting the page for the first time sees it', () => {
  assert.deepEqual(whatsNew.afterStart({ current: '3.12.9', seen: '', enabled: true, onboarded: false }), { open: false, seen: '3.12.9' });
  assert.deepEqual(whatsNew.afterStart({ current: '3.12.9', seen: '', enabled: true, onboarded: true }), { open: true, seen: '3.12.9' });
});

test('nightly builds never open the page on their own and leave the last visit alone', () => {
  assert.deepEqual(whatsNew.afterStart({ current: '3.12.9-nightly.39', seen: '3.12.8', enabled: true, onboarded: true }), { open: false, seen: '3.12.8' });
  assert.deepEqual(whatsNew.afterStart({ current: '3.12.9-nightly.39', seen: '', enabled: true, onboarded: true }), { open: false, seen: '' });
  assert.deepEqual(whatsNew.afterStart({ current: 'garbage', seen: 'junk', enabled: true, onboarded: true }), { open: false, seen: '' });
});

function fakeFetch(routes) {
  const calls = [];
  const impl = async (url) => {
    calls.push(url);
    const body = routes[url];
    if (body === undefined) return { ok: false, text: async () => '' };
    if (body instanceof Error) throw body;
    return { ok: true, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) };
  };
  return { impl, calls };
}

test('loading reads the English and the reader\'s notes from the site, and the changelog only for nightlies', async () => {
  const { impl, calls } = fakeFetch({
    [whatsNew.notesUrl('english')]: ENGLISH,
    [whatsNew.notesUrl('french')]: { '3.12.8': [{ kind: 'text', text: 'Huit.' }] },
    [whatsNew.CHANGELOG_URL]: CHANGELOG,
  });
  const stableOnly = await whatsNew.load({ locale: 'french', nightly: false, fetchImpl: impl });
  assert.equal(stableOnly.failed, false);
  assert.equal(stableOnly.versions[1].blocks[0].text, 'Huit.');
  assert.equal(stableOnly.nightly, null);
  assert.ok(!calls.includes(whatsNew.CHANGELOG_URL));

  const withNightly = await whatsNew.load({ locale: 'english', nightly: true, fetchImpl: impl });
  assert.equal(withNightly.nightly.blocks[0].text, 'Added');
});

test('a site that cannot be reached says so instead of showing an empty page', async () => {
  const { impl } = fakeFetch({ [whatsNew.notesUrl('english')]: new Error('offline') });
  const result = await whatsNew.load({ locale: 'english', nightly: true, fetchImpl: impl });
  assert.equal(result.failed, true);
  assert.deepEqual(result.versions, []);
  assert.equal(result.nightly, null);
});

test('a missing translation or changelog only loses that part', async () => {
  const { impl } = fakeFetch({ [whatsNew.notesUrl('english')]: ENGLISH });
  const result = await whatsNew.load({ locale: 'german', nightly: true, fetchImpl: impl });
  assert.equal(result.failed, false);
  assert.equal(result.versions[0].blocks[0].text, 'Ten.');
  assert.equal(result.nightly, null);
});

const REPO = 'https://github.com/Shirowwww/Achievement-Watcher-Next';
const HISTORY_URL = `${REPO}/releases/download/v3.12.11-nightly.3/nightly-notes.json`;
const nightlyRelease = (tag, url) => ({ tag_name: tag, prerelease: true, assets: url ? [{ name: 'nightly-notes.json', browser_download_url: url }] : [] });
const HISTORY = {
  base: '3.12.11',
  nightlies: [
    { version: '3.12.11-nightly.2', sha: 'b'.repeat(40), date: '2026-12-01T02:04:12Z', sections: [], commits: ["fix: style the What's new retry button", 'refactor(ui): tidy the `nav` (#12)'] },
    { version: '3.12.11-nightly.3', sha: 'a'.repeat(40), date: '2026-12-01T10:29:51Z', sections: [{ heading: 'Fixed', entries: ['**The Playnite window is readable.** It dims the screen. More.'] }], commits: ['fix: x'] },
    { version: '../evil', sha: 'c'.repeat(40), date: 'x', sections: [], commits: ['fix: y'] },
  ],
};

test('each nightly comes from the newest nightly carrying the history: its changelog lines, else its commits', async () => {
  const { impl } = fakeFetch({
    [whatsNew.notesUrl('english')]: ENGLISH,
    [whatsNew.CHANGELOG_URL]: CHANGELOG,
    [whatsNew.NIGHTLY_RELEASES_URL]: [nightlyRelease('v3.12.11-nightly.4'), nightlyRelease('v3.12.11-nightly.3', HISTORY_URL), { tag_name: 'v3.12.9', prerelease: false, assets: [] }],
    [HISTORY_URL]: HISTORY,
  });
  const result = await whatsNew.load({ locale: 'english', nightly: true, fetchImpl: impl });
  assert.equal(result.nightly.blocks[0].text, 'Added', 'the whole of the next version is still there');
  assert.deepEqual(result.nightly.builds, [
    { version: '3.12.11-nightly.3', date: '2026-12-01T10:29:51Z', blocks: [{ kind: 'heading', text: 'Fixed' }, { kind: 'item', text: 'The Playnite window is readable. It dims the screen.' }] },
    { version: '3.12.11-nightly.2', date: '2026-12-01T02:04:12Z', blocks: [{ kind: 'item', text: "Style the What's new retry button" }, { kind: 'item', text: 'Tidy the nav (#12)' }] },
  ]);
});

test('without a history file, or with one outside this repository, the next version is shown whole and alone', async () => {
  for (const releases of [[nightlyRelease('v3.12.11-nightly.3')], [nightlyRelease('v3.12.11-nightly.3', 'https://example.com/nightly-notes.json')], { message: 'API rate limit exceeded' }]) {
    const { impl, calls } = fakeFetch({ [whatsNew.notesUrl('english')]: ENGLISH, [whatsNew.CHANGELOG_URL]: CHANGELOG, [whatsNew.NIGHTLY_RELEASES_URL]: releases });
    const result = await whatsNew.load({ locale: 'english', nightly: true, fetchImpl: impl });
    assert.equal(result.nightly.blocks[0].text, 'Added');
    assert.deepEqual(result.nightly.builds, []);
    assert.ok(!calls.includes('https://example.com/nightly-notes.json'));
  }
});

// Right after a stable release: Unreleased is empty, the first nightly of the next version has no change.
const EMPTY_CHANGELOG = '# Changelog\n\n## Unreleased\n\n## 3.13.0 - 2026-12-06\n\n- **Old.** Released.';
const FRESH_URL = `${REPO}/releases/download/v3.13.1-nightly.1/nightly-notes.json`;
const FRESH = { base: '3.13.1', nightlies: [{ version: '3.13.1-nightly.1', sha: 'd'.repeat(40), date: '2026-12-06T21:56:23Z', sections: [], commits: [] }] };
const STALE = { base: '3.12.10', nightlies: [{ version: '3.12.10-nightly.53', sha: 'e'.repeat(40), date: '2026-12-06T21:02:47Z', sections: [{ heading: 'Added', entries: ['**Old news.** Already stable.'] }], commits: [] }] };
const STABLE_3_13 = { ...ENGLISH, '3.13.0': [{ kind: 'text', text: 'Thirteen.' }] };

test('right after a stable release the nightly part is still there, empty, instead of vanishing', async () => {
  const { impl } = fakeFetch({
    [whatsNew.notesUrl('english')]: STABLE_3_13,
    [whatsNew.CHANGELOG_URL]: EMPTY_CHANGELOG,
    [whatsNew.NIGHTLY_RELEASES_URL]: [nightlyRelease('v3.13.1-nightly.1', FRESH_URL)],
    [FRESH_URL]: FRESH,
  });
  const result = await whatsNew.load({ locale: 'english', nightly: true, fetchImpl: impl });
  assert.deepEqual(result.nightly, { blocks: [], builds: [] });
});

test('nightlies of a version that is already stable are not listed as news', async () => {
  const { impl } = fakeFetch({
    [whatsNew.notesUrl('english')]: STABLE_3_13,
    [whatsNew.CHANGELOG_URL]: CHANGELOG,
    [whatsNew.NIGHTLY_RELEASES_URL]: [nightlyRelease('v3.12.10-nightly.53', HISTORY_URL)],
    [HISTORY_URL]: STALE,
  });
  const result = await whatsNew.load({ locale: 'english', nightly: true, fetchImpl: impl });
  assert.deepEqual(result.nightly.builds, []);
});

test('the stable channel never asks GitHub for the nightlies', async () => {
  const { impl, calls } = fakeFetch({ [whatsNew.notesUrl('english')]: ENGLISH });
  await whatsNew.load({ locale: 'english', nightly: false, fetchImpl: impl });
  assert.ok(!calls.includes(whatsNew.NIGHTLY_RELEASES_URL));
});

test('an unknown locale id never reaches the network', () => {
  assert.equal(whatsNew.notesUrl('../x'), null);
  assert.match(whatsNew.notesUrl('english'), /\/data\/notes\/english\.json$/);
});
