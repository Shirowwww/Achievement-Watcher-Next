'use strict';

/*
  A date and time typed in the user's local time, as the <input type="date"> and type="time" pair
  give them. A local time the clocks skipped (spring forward) is refused rather than silently moved,
  and so is a moment still to come: an unlock or a session cannot have happened yet.
*/
// A function scope: the overlay page loads this as a plain script (window.LocalDateTime).
(function (root) {
const pad = (n, width = 2) => String(n).padStart(width, '0');

function dateValue(ms) {
  const d = new Date(ms);
  return `${pad(d.getFullYear(), 4)}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function timeValue(ms) {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

// { ok: true, ms } or { ok: false, reason: 'invalid' | 'dst-gap' | 'future' }.
function parseLocal(date, time, { now = Date.now() } = {}) {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(date || ''));
  const t = /^(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(String(time || ''));
  if (!d || !t) return { ok: false, reason: 'invalid' };
  const [year, month, day] = d.slice(1).map(Number);
  const [hour, minute, second] = [Number(t[1]), Number(t[2]), Number(t[3] || 0)];
  if (year < 1970 || month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) return { ok: false, reason: 'invalid' };
  const at = new Date(year, month - 1, day, hour, minute, second, 0);
  if (at.getFullYear() !== year || at.getMonth() !== month - 1 || at.getDate() !== day) return { ok: false, reason: 'invalid' };
  if (at.getHours() !== hour || at.getMinutes() !== minute || at.getSeconds() !== second) return { ok: false, reason: 'dst-gap' };
  const ms = at.getTime();
  if (!(ms > 0)) return { ok: false, reason: 'invalid' };
  if (ms > now) return { ok: false, reason: 'future' };
  return { ok: true, ms };
}

const exported = { dateValue, timeValue, parseLocal };
if (typeof module === 'object' && module.exports) module.exports = exported;
else root.LocalDateTime = exported;
})(typeof globalThis !== 'undefined' ? globalThis : this);
