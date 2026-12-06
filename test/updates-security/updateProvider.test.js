'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');

const appModules = path.join(__dirname, '..', '..', 'app', 'node_modules');
const semver = require(path.join(appModules, 'semver'));
const { HttpError } = require(path.join(appModules, 'builder-util-runtime'));
const { ChannelGitHubProvider, updateCandidates, releaseNotesBetween } = require('../../app/util/updateProvider.js');

const REPO = '/Shirowwww/Achievement-Watcher-Next/releases';

// The feed carries each release body as escaped HTML.
const escapeXml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function feedOf(entries) {
  const items = entries
    .map(
      ({ tag, note = '' }) =>
        `<entry><id>tag:github.com,2008:Repository/1/${tag}</id>` +
        `<link rel="alternate" type="text/html" href="https://github.com${REPO}/tag/${tag}"/>` +
        `<title>${tag}</title><content type="html">${escapeXml(note || 'No content.')}</content></entry>`
    )
    .join('');
  return `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom">${items}</feed>`;
}

const manifest = (version) => `version: ${version}\nfiles:\n  - url: Achievement.Watcher.Setup.${version}.exe\n    sha512: aGFzaA==\n    size: 1\npath: Achievement.Watcher.Setup.${version}.exe\nsha512: aGFzaA==\n`;

// A GitHub that answers the feed, releases/latest and the manifests it has; anything else is a 404.
function fakeGitHub({ feed, latestTag, files }) {
  const asked = [];
  const executor = {
    request(options) {
      const url = String(options.path);
      asked.push(url);
      if (url === `${REPO}.atom`) return Promise.resolve(feed);
      if (url === `${REPO}/latest`) return Promise.resolve(JSON.stringify({ tag_name: latestTag }));
      const file = /\/download\/([^/]+)\/([^/?]+)$/.exec(url);
      const body = file && files[`${file[1]}/${file[2]}`];
      return body ? Promise.resolve(body) : Promise.reject(new HttpError(404));
    },
  };
  return { executor, asked };
}

function providerFor({ channel, current, github, platform = 'win32' }) {
  const updater = {
    channel: channel === 'nightly' ? 'nightly' : 'latest',
    allowPrerelease: channel === 'nightly',
    currentVersion: semver.parse(current),
    fullChangelog: true,
  };
  return new ChannelGitHubProvider({ provider: 'custom', owner: 'Shirowwww', repo: 'Achievement-Watcher-Next' }, updater, {
    platform,
    executor: github.executor,
    isUseMultipleRangeRequest: false,
  });
}

const RELEASED = {
  feed: feedOf([{ tag: 'v3.13.0', note: '<p>Stable notes</p>' }, { tag: 'v3.12.10-nightly.53', note: '<p>N53</p>' }, { tag: 'v3.12.10-nightly.52' }]),
  latestTag: 'v3.13.0',
  files: {
    'v3.13.0/latest.yml': manifest('3.13.0'),
    'v3.13.0/latest-linux.yml': manifest('3.13.0'),
    'v3.12.10-nightly.53/nightly.yml': manifest('3.12.10-nightly.53'),
    'v3.12.10-nightly.52/nightly.yml': manifest('3.12.10-nightly.52'),
  },
};

test('a nightly copy is offered a stable release newer than the newest nightly', async () => {
  const github = fakeGitHub(RELEASED);
  const info = await providerFor({ channel: 'nightly', current: '3.12.10-nightly.53', github }).getLatestVersion();
  assert.equal(info.version, '3.13.0');
  assert.equal(info.tag, 'v3.13.0');
  assert.ok(github.asked.includes(`${REPO}/download/v3.13.0/latest.yml`), 'a stable offer reads latest.yml');
});

test('a nightly copy on Linux takes the stable from latest-linux.yml, whose SHA-512 the AppImage update checks', async () => {
  const github = fakeGitHub(RELEASED);
  const info = await providerFor({ channel: 'nightly', current: '3.12.10-nightly.53', github, platform: 'linux' }).getLatestVersion();
  assert.equal(info.version, '3.13.0');
  assert.ok(github.asked.includes(`${REPO}/download/v3.13.0/latest-linux.yml`));
});

test('once a nightly is newer than the stable it is the one offered', async () => {
  const github = fakeGitHub({
    feed: feedOf([{ tag: 'v3.13.1-nightly.1', note: '<p>N1</p>' }, { tag: 'v3.13.0' }]),
    latestTag: 'v3.13.0',
    files: { 'v3.13.1-nightly.1/nightly.yml': manifest('3.13.1-nightly.1'), 'v3.13.0/latest.yml': manifest('3.13.0') },
  });
  const info = await providerFor({ channel: 'nightly', current: '3.13.0', github }).getLatestVersion();
  assert.equal(info.version, '3.13.1-nightly.1');
  assert.deepEqual(info.releaseNotes, [{ version: '3.13.1-nightly.1', note: '<p>N1</p>' }]);
});

test('a tag left without its release is skipped quietly for the next valid version', async () => {
  const github = fakeGitHub({
    feed: feedOf([{ tag: 'v3.13.0-nightly.1' }, { tag: 'v3.12.10-nightly.53' }, { tag: 'v3.12.10-nightly.52' }]),
    latestTag: 'v3.12.9',
    files: { 'v3.12.10-nightly.53/nightly.yml': manifest('3.12.10-nightly.53'), 'v3.12.9/latest.yml': manifest('3.12.9') },
  });
  const info = await providerFor({ channel: 'nightly', current: '3.12.10-nightly.52', github }).getLatestVersion();
  assert.equal(info.version, '3.12.10-nightly.53');
});

test('an orphan nightly tag above the stable falls through to the stable release', async () => {
  const github = fakeGitHub({ ...RELEASED, feed: feedOf([{ tag: 'v3.13.1-nightly.4' }, { tag: 'v3.13.0' }]) });
  const info = await providerFor({ channel: 'nightly', current: '3.12.10-nightly.53', github }).getLatestVersion();
  assert.equal(info.version, '3.13.0');
});

test('the stable channel still reads releases/latest alone and never a nightly', async () => {
  const github = fakeGitHub({ ...RELEASED, feed: feedOf([{ tag: 'v3.13.1-nightly.1' }, { tag: 'v3.13.0' }]) });
  const info = await providerFor({ channel: 'stable', current: '3.12.9', github }).getLatestVersion();
  assert.equal(info.version, '3.13.0');
  assert.ok(!github.asked.some((url) => url.includes('nightly')), 'no nightly manifest is read on the stable channel');
});

test('the notes of a stable offer are the stable releases only, newest first', () => {
  const feed = [
    { version: '3.13.0', note: 'stable' },
    { version: '3.13.0-nightly.1', note: 'orphan' },
    { version: '3.12.10-nightly.53', note: 'current' },
  ];
  assert.deepEqual(releaseNotesBetween(feed, '3.12.10-nightly.53', '3.13.0'), [{ version: '3.13.0', note: 'stable' }]);
  assert.deepEqual(releaseNotesBetween(feed, '3.12.10-nightly.52', '3.12.10-nightly.53'), [{ version: '3.12.10-nightly.53', note: 'current' }]);
});

test('the candidates are the nightly tags and the stable one, highest first', () => {
  assert.deepEqual(updateCandidates(['v3.12.10-nightly.53', 'v3.13.0-beta.1', 'not-a-tag', 'v3.12.9'], 'v3.13.0'), ['v3.13.0', 'v3.12.10-nightly.53']);
  assert.deepEqual(updateCandidates(['v3.13.1-nightly.1', 'v3.13.0'], 'v3.13.0'), ['v3.13.1-nightly.1', 'v3.13.0']);
  assert.deepEqual(updateCandidates(['v3.13.1-nightly.1'], null), ['v3.13.1-nightly.1']);
});
