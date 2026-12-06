'use strict';

/*
  electron-updater's GitHub provider with one change on the nightly channel. Its own nightly search
  takes the newest nightly tag of the feed and stops there, so a stable release published after the
  last nightly was never offered, and a tag left without its release (no nightly.yml) failed every
  check. Here the nightly channel offers the highest version among the nightly tags of the feed and
  releases/latest, skipping any tag whose manifest is missing. The stable channel is left as it was.
*/

const semver = require('semver');
const { CancellationToken, HttpError, newError, parseXml } = require('builder-util-runtime');
const { GitHubProvider } = require('electron-updater/out/providers/GitHubProvider');
const { parseUpdateInfo } = require('electron-updater/out/providers/Provider');

const NIGHTLY = 'nightly';
const TAG_IN_LINK = /\/tag\/(v?[^/]+)$/;

const isNightly = (version) => {
  const pre = semver.prerelease(version);
  return Boolean(pre) && pre[0] === NIGHTLY;
};

/**
 * The tags worth a manifest request on the nightly channel, highest version first.
 * @param {string[]} feedTags the tags of the release feed
 * @param {string | null} stableTag the tag of releases/latest
 * @returns {string[]}
 */
function updateCandidates(feedTags, stableTag) {
  const nightlies = feedTags.filter((tag) => semver.valid(tag) && isNightly(semver.valid(tag)));
  const stable = stableTag && semver.valid(stableTag) && semver.prerelease(stableTag) === null ? [stableTag] : [];
  return [...new Set([...nightlies, ...stable])].sort((a, b) => semver.rcompare(a, b));
}

/**
 * The notes of the releases between the running version and the offered one, newest first. A
 * stable offer keeps the stable releases only: their notes already cover the nightlies before them.
 * @param {{ version: string, note: string }[]} feed
 * @param {string} current
 * @param {string} offered
 * @returns {{ version: string, note: string }[]}
 */
function releaseNotesBetween(feed, current, offered) {
  const stableOnly = !isNightly(offered);
  return feed
    .filter(({ version }) => semver.gt(version, current) && semver.lte(version, offered))
    .filter(({ version }) => !stableOnly || semver.prerelease(version) === null)
    .sort((a, b) => semver.rcompare(a.version, b.version));
}

function feedEntries(feed) {
  return feed.getElements('entry').flatMap((entry) => {
    const match = TAG_IN_LINK.exec(entry.element('link').attribute('href'));
    if (!match || !semver.valid(match[1])) return [];
    const note = entry.elementValueOrEmpty('content');
    // GitHub reports an empty body as "No content.".
    return [{ tag: match[1], version: semver.valid(match[1]), title: entry.elementValueOrEmpty('title'), note: note === 'No content.' ? '' : note }];
  });
}

class ChannelGitHubProvider extends GitHubProvider {
  async getLatestVersion() {
    if (!this.updater.allowPrerelease || this.updater.channel !== NIGHTLY) return super.getLatestVersion();
    const token = new CancellationToken();
    const feedXml = await this.httpRequest(new URL(`${this.basePath}.atom`, this.baseUrl), { accept: 'application/xml, application/atom+xml, text/xml, */*' }, token);
    const entries = feedEntries(parseXml(feedXml));
    const stableTag = await this.getLatestTagName(token);
    for (const tag of updateCandidates(entries.map((entry) => entry.tag), stableTag)) {
      const info = await this.manifestOf(tag, token);
      if (info) return this.withNotes(tag, info, entries);
    }
    throw newError('No published versions on GitHub', 'ERR_UPDATER_NO_PUBLISHED_VERSIONS');
  }

  // The tag's manifest, or null when the release is gone and only its tag is left.
  async manifestOf(tag, token) {
    const channelFile = `${this.getCustomChannelName(isNightly(semver.valid(tag)) ? NIGHTLY : 'latest')}.yml`;
    const url = new URL(this.getBaseDownloadPath(tag, channelFile), this.baseUrl);
    try {
      return parseUpdateInfo(await this.executor.request(this.createRequestOptions(url), token), channelFile, url);
    } catch (err) {
      if (err instanceof HttpError && err.statusCode === 404) return null;
      throw err;
    }
  }

  withNotes(tag, info, entries) {
    const entry = entries.find((candidate) => candidate.tag === tag);
    const current = this.updater.currentVersion.version;
    const result = { ...info };
    if (result.releaseName == null) result.releaseName = entry ? entry.title : tag;
    if (result.releaseNotes == null) {
      result.releaseNotes = this.updater.fullChangelog ? releaseNotesBetween(entries, current, semver.valid(tag)).map(({ version, note }) => ({ version, note })) : entry ? entry.note : '';
    }
    return { tag, ...result };
  }
}

module.exports = { ChannelGitHubProvider, updateCandidates, releaseNotesBetween };
