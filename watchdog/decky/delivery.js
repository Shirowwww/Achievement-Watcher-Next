'use strict';

const { randomUUID } = require('crypto');

/*
  Notifications handed to the Decky plugin. The plugin's frontend holds a lease it renews every
  couple of seconds; its backend collects queued notices and reports each stage back: submitted to
  Steam, popup-rendered, clicked or failed. The duplicate rule of the notifications skill holds:
  AW's own popup is shown instead only on a definite failure, or when nothing was submitted in time.
*/

const LEASE_MS = 8000;
// The popup takes over when Steam was not handed the toast this soon.
const SUBMIT_DEADLINE_MS = 2500;
// A notice is no longer handed out past this, so a late hand-out cannot race the fallback.
const HANDOUT_MS = 2000;
const MAX_BATCH_BYTES = 1024 * 1024;
const MAX_BATCH = 8;
const MAX_JOBS = 64;
const CLICK_ROUTE_MS = 120000;
const MAX_ROUTES = 256;
const SESSION = /^[A-Za-z0-9-]{8,80}$/;
const STAGES = ['submitted', 'popup-rendered', 'clicked', 'failed'];

function createDelivery({ now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout, log = () => {}, onClick = () => {} } = {}) {
  const jobs = new Map();
  const routes = new Map();
  let frontend = '';
  let leaseUntil = 0;
  let disposed = false;

  const ready = () => !disposed && Boolean(frontend) && leaseUntil > now();

  function heartbeat({ session, active = true } = {}) {
    if (disposed || typeof session !== 'string' || !SESSION.test(session)) throw new Error('invalid-session');
    if (active === false) {
      if (session === frontend) {
        frontend = '';
        leaseUntil = 0;
      }
      return { ready: false };
    }
    // Two Steam UIs would show every toast twice: the first live lease keeps it.
    if (frontend && frontend !== session && ready()) throw new Error('another-frontend-is-active');
    if (frontend !== session) log(`[decky] frontend ${session.slice(0, 8)} took the lease`);
    frontend = session;
    leaseUntil = now() + LEASE_MS;
    return { ready: true };
  }

  function poll({ session } = {}) {
    if (!ready() || session !== frontend) return [];
    const batch = [];
    let bytes = 0;
    for (const job of jobs.values()) {
      if (job.sent || job.done || now() - job.queuedAt > HANDOUT_MS) continue;
      const size = Buffer.byteLength(JSON.stringify(job.notice), 'utf8') + 1;
      if (batch.length && bytes + size > MAX_BATCH_BYTES) break;
      bytes += size;
      job.sent = true;
      job.session = frontend;
      batch.push(job.notice);
      if (batch.length >= MAX_BATCH) break;
    }
    return batch;
  }

  function finish(job) {
    clearTimer(job.deadline);
    job.done = true;
    jobs.delete(job.notice.id);
  }

  function fallBack(job, reason) {
    if (job.done) return;
    finish(job);
    log(`[decky] ${job.notice.id}: ${reason} - showing AW's own popup instead`);
    if (job.fallback) job.fallback(reason);
  }

  function click(session, id) {
    const route = routes.get(id);
    if (!route || route.session !== session || route.expires < now()) return { accepted: false };
    routes.delete(id);
    onClick(route.target);
    return { accepted: true };
  }

  function acknowledge({ session, id, stage } = {}) {
    if (!STAGES.includes(stage)) throw new Error('invalid-stage');
    if (typeof session !== 'string' || session !== frontend) return { accepted: false };
    if (stage === 'clicked') return click(session, id);
    const job = jobs.get(id);
    if (!job || !job.sent || job.session !== session) {
      if (stage !== 'failed') log(`[decky] ${String(id).slice(0, 36)}: ${stage} after the popup took over`);
      return { accepted: false };
    }
    log(`[decky] ${id}: ${stage}`);
    if (stage === 'failed') {
      fallBack(job, 'the plugin could not show it');
      return { accepted: true };
    }
    finish(job);
    routes.set(id, { session, target: job.target, expires: now() + CLICK_ROUTE_MS });
    for (const [key, route] of routes) if (route.expires < now() || routes.size > MAX_ROUTES) routes.delete(key);
    if (job.onSubmitted) job.onSubmitted();
    return { accepted: true };
  }

  // Queues one notice; false when no frontend holds the lease, so the caller shows its popup itself.
  function show(content, { target = null, fallback = null, onSubmitted = null } = {}) {
    if (!ready() || jobs.size >= MAX_JOBS) return false;
    const id = randomUUID();
    const notice = { ...content, id, eventAt: now() };
    const job = { notice, target, fallback, onSubmitted, queuedAt: now(), sent: false, done: false, session: '' };
    job.deadline = setTimer(() => fallBack(job, job.sent ? 'not submitted in time' : 'never collected'), SUBMIT_DEADLINE_MS);
    if (job.deadline && job.deadline.unref) job.deadline.unref();
    jobs.set(id, job);
    return true;
  }

  function dispose() {
    disposed = true;
    frontend = '';
    leaseUntil = 0;
    routes.clear();
    for (const job of jobs.values()) finish(job);
  }

  return { ready, heartbeat, poll, acknowledge, show, dispose };
}

module.exports = { createDelivery, LEASE_MS, SUBMIT_DEADLINE_MS, HANDOUT_MS, MAX_BATCH_BYTES };
