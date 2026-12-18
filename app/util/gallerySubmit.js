'use strict';

/*
  Sending one file to the community gallery's moderation queue: steps sets, presets and themes.
  Main process only, on a click. The address is fixed here, redirects are refused, the answer is
  read up to a cap, and every answer is narrowed to the few states the share dialog knows.
*/

const links = require('./links.js');

const SERVICE = links.community.galleryService;
const SUBMIT_TIMEOUT_MS = 30000;
const MAX_ANSWER_BYTES = 64 * 1024;
const REASON_LENGTH = 300;
// What the service keeps of each field a sender types (server: store NAME_MAX, build.js LIMITS).
const SUBMIT_LIMITS = Object.freeze({ name: 80, description: 200, by: 60 });
const KNOWN_STATUSES = new Set(['pending', 'published', 'rejected']);
const ROUTES = new Set(['/api/steps', '/api/presets', '/api/themes']);

const textOf = (value, max) =>
  typeof value === 'string'
    ? value
        .replace(/[\u0000-\u001f\u007f]+/g, ' ')
        .trim()
        .slice(0, max)
    : '';

// The answer's JSON, or null for anything else: a proxy page, a captive portal, or too many bytes.
async function answerOf(response) {
  try {
    const declared = response.headers && typeof response.headers.get === 'function' ? Number(response.headers.get('content-length')) : 0;
    if (declared > MAX_ANSWER_BYTES) return null;
    const buffer = await cappedBody(response);
    if (!buffer) return null;
    const answer = JSON.parse(buffer.toString('utf8'));
    return answer && typeof answer === 'object' ? answer : null;
  } catch {
    return null;
  }
}

// Reads the body as a stream when there is one, so an endless answer is cut at the cap.
async function cappedBody(response) {
  const reader = response.body && typeof response.body.getReader === 'function' ? response.body.getReader() : null;
  if (!reader) {
    const whole = Buffer.from(await response.arrayBuffer());
    return whole.length > MAX_ANSWER_BYTES ? null : whole;
  }
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX_ANSWER_BYTES) {
      reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks);
}

/**
 * Posts one package to a submission route of the gallery service, the typed fields clipped as the
 * service would keep them.
 * @param {{ route: string, body: string | Buffer, contentType: string, fields?: object }} request
 * @returns {Promise<{ ok: true, status: 'sent' | 'pending' | 'published' | 'rejected' } | { ok: false, error: 'busy' | 'refused' | 'offline', message?: string }>}
 */
async function submitPackage({ route, body, contentType, fields }, { fetchImpl = globalThis.fetch, timeoutMs = SUBMIT_TIMEOUT_MS } = {}) {
  if (!ROUTES.has(route)) throw new Error(`unknown gallery route: ${route}`);
  const source = fields && typeof fields === 'object' ? fields : {};
  const url = new URL(route, SERVICE);
  for (const [key, max] of Object.entries(SUBMIT_LIMITS)) {
    const value = textOf(source[key], max);
    if (value) url.searchParams.set(key, value);
  }
  let response;
  let answer;
  try {
    response = await fetchImpl(url.href, {
      method: 'POST',
      body,
      headers: { 'content-type': contentType, accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
    });
    answer = await answerOf(response);
  } catch {
    return { ok: false, error: 'offline' };
  }
  if (response.status === 429) return { ok: false, error: 'busy' };
  if (!response.ok) {
    // A proxy's own error page is not the gallery speaking: only its JSON carries a reason.
    const reason = answer && textOf(answer.error, REASON_LENGTH);
    return reason ? { ok: false, error: 'refused', message: reason } : { ok: false, error: 'offline' };
  }
  const status = answer && answer.status;
  if (response.status === 202 && status === 'pending') return { ok: true, status: 'sent' };
  if (response.status === 200 && KNOWN_STATUSES.has(status)) return { ok: true, status };
  return { ok: false, error: 'offline' };
}

module.exports = { submitPackage, textOf, SUBMIT_LIMITS, MAX_ANSWER_BYTES };
