'use strict';

/*
  Clips from the GPU driver's Instant Replay (NVIDIA or AMD) instead of AW's own recorder: once the
  stretch after an unlock has passed, the driver is asked to save its buffer, the new file is found
  in its media folder, and the unlock is cut out of it by aw-next-clip.exe without re-encoding.
  Simplified from PSerban93/Achievements (utils/external-replay-controller.js, MIT). Windows only.
*/

const fs = require('fs');
const { execFile } = require('child_process');
const { performance } = require('perf_hooks');
const providers = require('./replayProviders.js');
const { observeReplayFolder } = require('./replayFiles.js');
const { ReplaySourceHistory, RETAIN_MS } = require('./replaySourceHistory.js');

const MAX_JOBS = 16;
// The save waits this long past the end of the last clip in its batch.
const SAVE_MARGIN_MS = 1000;
const PROBE_TIMEOUT_MS = 15000;
const TRIM_TIMEOUT_MS = 120000;

const fail = (code, message) => Object.assign(new Error(message), { code });

// What aw-next-clip.exe prints last: `probe ...`, `saved ...` or `error <code> <detail>`.
function runHelper(helper, args, timeout) {
  return new Promise((resolve, reject) => {
    execFile(helper, args, { windowsHide: true, timeout, maxBuffer: 1024 * 1024 }, (error, stdout) => {
      const lines = String(stdout || '').split(/\r?\n/).filter(Boolean);
      const last = lines[lines.length - 1] || '';
      if (!error && !last.startsWith('error ')) return resolve(last);
      reject(Object.assign(new Error(last.replace(/^error \S+ /, '') || (error && error.message) || 'aw-next-clip failed'), { helperLine: last }));
    });
  });
}

function nativeProbe(helper) {
  return async (file) => {
    try {
      const line = await runHelper(helper, ['--probe', file], PROBE_TIMEOUT_MS);
      const millis = Number((/duration=(\d+)/.exec(line) || [])[1]);
      if (!(millis > 0)) throw new Error(line);
      return { duration: millis / 1000 };
    } catch (error) {
      // The driver may still be writing it: the folder watcher looks again.
      throw Object.assign(error, { code: 'replay-invalid-media' });
    }
  };
}

// The asked stretch in milliseconds of the first file; later files by where they start in it.
function trimArgs({ sources, output, start, end }) {
  const origin = sources[0].start;
  const args = ['--trim', output, '--start', String(Math.max(0, Math.round(start - origin))), '--duration', String(Math.max(1, Math.round(end - start)))];
  for (const [index, source] of sources.entries()) {
    args.push('--source', source.file);
    if (index > 0) args.push('--offset', String(Math.round(source.start - origin)));
  }
  return args;
}

function nativeTrim(helper) {
  return (plan) => runHelper(helper, trimArgs(plan), TRIM_TIMEOUT_MS);
}

class DriverReplay {
  constructor({ provider, before, after, deleteOriginal = false, keepHistory = false, exclude = [], helper = '', log = () => {}, deps = {} }) {
    Object.assign(this, { provider, before, after, deleteOriginal, keepHistory, exclude, log });
    this.readers = deps.readers || providers.readers;
    this.validate = deps.validate || providers.validateSettings;
    this.observe = deps.observe || observeReplayFolder;
    this.probe = deps.probe || nativeProbe(helper);
    this.trim = deps.trim || nativeTrim(helper);
    this.now = deps.now || (() => performance.now());
    this.statFolder = deps.statFolder || ((dir) => fs.promises.stat(dir));
    this.history = new ReplaySourceHistory({ now: this.now, emit: (event, data) => this.log(`${event} ${data.source}${data.reason ? ` (${data.reason})` : ''}`), unlink: deps.unlink });
    this.jobs = [];
    this.accepting = true;
    this.chain = Promise.resolve();
    this.draining = false;
    this.abort = new AbortController();
    this.cleanupTimer = null;
  }

  // An unlock shown now: its clip goes to `output`. Null when it is not taken.
  enqueue(output, visibleAt = this.now()) {
    if (!this.accepting) return null;
    if (this.jobs.length >= MAX_JOBS) {
      this.log('replay queue is full, this unlock gets no clip');
      return null;
    }
    const job = { output, visibleAt, state: 'queued', protectedSources: [] };
    job.done = new Promise((resolve) => (job.resolve = resolve));
    this.jobs.push(job);
    if (this.wake) this.wake();
    this.startDrain();
    return job;
  }

  startDrain() {
    if (this.draining) return;
    clearTimeout(this.cleanupTimer);
    this.draining = true;
    this.chain = (async () => {
      let seed;
      while ((seed = this.jobs.find((j) => j.state === 'queued'))) await this.batch(seed);
      await this.history.cleanup({ jobs: this.jobs, deleteOriginal: this.deleteOriginal });
    })()
      .catch((error) => this.log(`replay drain failed: ${error.message}`))
      .finally(() => {
        this.draining = false;
        if (this.jobs.some((j) => j.state === 'queued')) this.startDrain();
        else this.scheduleCleanup();
      });
  }

  // History kept for following unlocks is let go once it is no longer needed.
  scheduleCleanup() {
    if (!this.accepting || !this.history.entries.length) return;
    this.cleanupTimer = setTimeout(() => this.startDrain(), RETAIN_MS);
    if (typeof this.cleanupTimer.unref === 'function') this.cleanupTimer.unref();
  }

  async waitFor(ms) {
    const signal = this.abort.signal;
    await new Promise((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', finish);
        if (this.wake === finish) this.wake = null;
        resolve();
      };
      const timer = setTimeout(finish, ms);
      this.wake = finish;
      signal.addEventListener('abort', finish, { once: true });
    });
    signal.throwIfAborted();
  }

  // The save waits for the end of every clip in the batch, unless waiting longer would let the
  // driver's buffer drop the start of one of them: then the end is what gives.
  saveDue(group, settings) {
    const wanted = Math.max(...group.map((job) => job.visibleAt + this.after)) + SAVE_MARGIN_MS;
    const margin = Math.min(3, settings.bufferSeconds / 4) * 1000;
    const deadlines = group.map((job) => this.history.coveredUntil(settings, job.visibleAt - this.before) + settings.bufferSeconds * 1000 - margin);
    return Math.min(wanted, ...deadlines);
  }

  async readSettings(signal) {
    const settings = this.validate(await this.readers[this.provider]({ signal }));
    const folder = await this.statFolder(settings.root);
    if (!folder.isDirectory()) throw fail('replay-folder-missing', 'GPU replay save location is not a directory.');
    return settings;
  }

  async gather(group, settings) {
    for (;;) {
      for (const candidate of this.jobs) {
        if (candidate.state !== 'queued') continue;
        const combined = this.saveDue([...group, candidate], settings);
        if (combined < this.saveDue(group, settings) || combined < candidate.visibleAt) continue;
        candidate.state = 'batched';
        group.push(candidate);
      }
      const due = this.saveDue(group, settings);
      if (this.now() >= due) return;
      await this.waitFor(due - this.now());
    }
  }

  async save(settings, signal) {
    await this.history.cleanup({ jobs: this.jobs, deleteOriginal: this.deleteOriginal });
    this.history.checkCapacity();
    const observer = await this.observe(settings.root, this.provider, { signal, exclude: this.exclude });
    try {
      const command = await settings.save(signal);
      const found = await observer.wait(command.sentAt, { probe: this.probe });
      const receipt = typeof command.sourcePath === 'string' && command.sourcePath.toLowerCase() === found.file.toLowerCase();
      if (command.sourcePath && !receipt) throw fail('replay-source-receipt-mismatch', 'The driver points to another file; the observed one is kept.');
      const sourceConfirmed = receipt || (await found.confirm());
      return this.history.add(found, settings, command.sentAt, { sourceConfirmed });
    } finally {
      observer.close();
    }
  }

  async cut(job, settings) {
    const selection = this.history.planAvailable(settings, job.visibleAt - this.before, job.visibleAt + this.after, job.visibleAt);
    job.protectedSources = selection.sources;
    try {
      await this.history.assertUnchanged(selection.sources);
      await this.trim({ sources: selection.sources, output: job.output, start: selection.start, end: selection.end });
      this.history.mark(selection.sources, true);
      this.log(`clip cut from the driver's replay${selection.sources.length > 1 ? ` (${selection.sources.length} saves joined)` : ''}${selection.partial ? ', partly' : ''}: ${job.output}`);
    } catch (error) {
      this.history.mark(selection.sources, false);
      throw error;
    }
  }

  async batch(seed) {
    const group = [seed];
    seed.state = 'batched';
    const signal = this.abort.signal;
    try {
      const settings = await this.readSettings(signal);
      await this.gather(group, settings);
      const latest = await this.readSettings(signal);
      if (latest.fingerprint !== settings.fingerprint) throw fail('replay-settings-changed', 'GPU replay settings changed; no save was asked.');
      const source = await this.save(latest, signal);
      for (const job of group) {
        try {
          await this.cut(job, latest);
        } catch (error) {
          this.history.mark([source], false);
          this.log(`no clip for ${job.output}: ${error.message}`);
        }
      }
    } catch (error) {
      this.log(`no clip for ${group.length} unlock(s): ${error.message}`);
    } finally {
      this.jobs = this.jobs.filter((job) => !group.includes(job));
      // Without history each save only serves its own batch.
      if (!this.keepHistory) await this.history.cleanup({ force: true, jobs: this.jobs, deleteOriginal: this.deleteOriginal }).catch((error) => this.log(`replay cleanup failed: ${error.message}`));
      for (const job of group) job.resolve();
    }
  }

  // Pending clips are finished first, then the saves kept for later ones are let go.
  stop() {
    if (this.stopping) return this.stopping;
    this.accepting = false;
    clearTimeout(this.cleanupTimer);
    this.stopping = (async () => {
      while (this.draining || this.jobs.length) {
        if (!this.draining) this.startDrain();
        await this.chain;
      }
      await this.history.cleanup({ force: true, deleteOriginal: this.deleteOriginal });
    })();
    return this.stopping;
  }

  // The process is leaving: nothing waits, and nothing is deleted.
  cancel() {
    this.accepting = false;
    clearTimeout(this.cleanupTimer);
    this.abort.abort(new Error('the Watchdog is exiting'));
  }
}

module.exports = { DriverReplay, trimArgs, runHelper, nativeProbe, nativeTrim };
