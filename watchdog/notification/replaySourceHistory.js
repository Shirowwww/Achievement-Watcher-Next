'use strict';

// The replay files a GPU driver saved lately, so a clip can be cut across two saves and each file
// is deleted only once no clip still needs it. Ported from PSerban93/Achievements
// (utils/replay-source-history.js, MIT). Times are performance.now() milliseconds.

const fs = require('fs');
const path = require('path');

// The longest clip before its unlock plus the wait for its save, with a margin.
const RETAIN_MS = 145000;
const MAX_SOURCES = 32;
const MAX_BYTES = 16 * 1024 ** 3;
// Only timestamp rounding is bridged between two saves, never missing video.
const JOIN_MS = 2;
const IDENTITY = ['size', 'mtimeMs', 'dev', 'ino', 'birthtimeMs'];

const failure = (message, code = 'replay-history-missing') => Object.assign(new Error(message), { code });
const contextKey = (settings) => JSON.stringify([settings.provider, settings.root, settings.fingerprint]);

class ReplaySourceHistory {
  constructor({ emit = () => {}, now = () => 0, unlink = (file) => fs.promises.unlink(file) } = {}) {
    Object.assign(this, { emit, now, unlink });
    this.entries = [];
  }

  checkCapacity() {
    const bytes = this.entries.reduce((total, entry) => total + entry.stat.size, 0);
    if (this.entries.length >= MAX_SOURCES || bytes >= MAX_BYTES) throw failure('Replay source history reached its safety limit. Existing sources were kept.', 'replay-history-full');
  }

  // `found.metadata.duration` is in seconds; the file ends at the moment its save was asked for.
  add(found, settings, sentAt, { sourceConfirmed = false } = {}) {
    const stat = Object.fromEntries(IDENTITY.map((k) => [k, found.stat[k]]));
    const entry = { id: `${sentAt}:${found.file}`, key: contextKey(settings), provider: settings.provider, file: found.file, stat, start: sentAt - found.metadata.duration * 1000, end: sentAt, published: false, pinned: false, sourceConfirmed: sourceConfirmed === true };
    this.entries.push(entry);
    return entry;
  }

  // The saves that cover [start, end] one after another, each starting inside the one before.
  plan(settings, start, end) {
    const entries = this.entries.filter((e) => e.key === contextKey(settings));
    let current = entries.filter((e) => e.start <= start && e.end > start).sort((a, b) => b.end - a.end)[0];
    if (!current) throw failure('Retained replay sources do not contain the requested history.');
    const chain = [current];
    while (current.end < end) {
      const from = current;
      const next = entries.filter((e) => e.start <= from.end + JOIN_MS && e.start > from.start && e.end > from.end).sort((a, b) => b.end - a.end)[0];
      if (!next) throw failure('There is a gap between the available replay segments.', 'replay-history-gap');
      chain.push(next);
      current = next;
    }
    return chain;
  }

  intervals(settings) {
    const ranges = [];
    for (const entry of this.entries.filter((e) => e.key === contextKey(settings)).sort((a, b) => a.start - b.start)) {
      const last = ranges[ranges.length - 1];
      if (last && entry.start <= last.end + JOIN_MS) last.end = Math.max(last.end, entry.end);
      else ranges.push({ start: entry.start, end: entry.end });
    }
    return ranges;
  }

  coveredUntil(settings, start) {
    const range = this.intervals(settings).find((r) => r.start <= start && r.end > start);
    return range ? range.end : start;
  }

  // The whole asked stretch when it is there, else the continuous part nearest the unlock.
  planAvailable(settings, start, end, visibleAt) {
    const ranges = this.intervals(settings);
    if (!ranges.length) throw failure('No replay source is available.');
    const overlap = (r) => Math.max(0, Math.min(end, r.end) - Math.max(start, r.start));
    const distance = (r) => Math.max(r.start - visibleAt, visibleAt - r.end, 0);
    const range = ranges.find((r) => r.start <= start && r.end >= end) || ranges.find((r) => r.start <= visibleAt && r.end >= visibleAt) || [...ranges].sort((a, b) => overlap(b) - overlap(a) || distance(a) - distance(b))[0];
    let actualStart = Math.max(start, range.start);
    let actualEnd = Math.min(end, range.end);
    if (actualEnd <= actualStart) {
      const length = end - start;
      if (end <= range.start) [actualStart, actualEnd] = [range.start, Math.min(range.end, range.start + length)];
      else [actualStart, actualEnd] = [Math.max(range.start, range.end - length), range.end];
    }
    const partial = actualStart > start + JOIN_MS || actualEnd < end - JOIN_MS || !(actualStart <= visibleAt && actualEnd >= visibleAt);
    return { sources: this.plan(settings, actualStart, actualEnd), start: actualStart, end: actualEnd, partial };
  }

  // A file replaced or changed since it was saved is neither joined nor deleted.
  async assertUnchanged(entries) {
    for (const entry of entries) {
      const stat = await fs.promises.lstat(entry.file);
      const real = await fs.promises.realpath(entry.file);
      const changed = !stat.isFile() || IDENTITY.some((k) => entry.stat[k] !== undefined && stat[k] !== entry.stat[k]) || real.toLowerCase() !== path.resolve(entry.file).toLowerCase();
      if (changed) {
        entry.pinned = true;
        throw failure('A retained GPU replay was replaced or modified; it will not be joined or deleted.', 'replay-source-changed');
      }
    }
  }

  mark(entries, published) {
    for (const entry of entries) {
      if (published) entry.published = true;
      else entry.pinned = true;
    }
  }

  /*
    Forgets the saves no running clip needs once they are older than the history keeps (all of
    them with `force`). A file is deleted only when asked, used by a published clip, confirmed as
    the one this save made, and unchanged; every other file stays where the driver put it.
  */
  async cleanup({ force = false, jobs = [], deleteOriginal = false } = {}) {
    const snapshot = this.entries.slice();
    for (const entry of snapshot) {
      if (!force && this.now() - entry.end < RETAIN_MS) continue;
      if (jobs.some((job) => (job.protectedSources || []).includes(entry))) continue;
      this.entries.splice(this.entries.indexOf(entry), 1);
      if (!deleteOriginal || entry.pinned || !entry.published || !entry.sourceConfirmed) {
        if (deleteOriginal) this.emit('source-retained', { source: entry.file, reason: entry.pinned ? 'pinned' : !entry.published ? 'unpublished' : 'ownership-unconfirmed' });
        continue;
      }
      try {
        await this.assertUnchanged([entry]);
        await this.unlink(entry.file);
        this.emit('source-removed', { source: entry.file });
      } catch (error) {
        this.emit('source-retained', { source: entry.file, reason: error.message });
      }
    }
  }
}

module.exports = { ReplaySourceHistory, contextKey, RETAIN_MS, MAX_SOURCES, MAX_BYTES };
