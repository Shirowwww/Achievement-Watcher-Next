'use strict';

const ini = require('ini');

function coerceBooleans(value) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (Array.isArray(value)) return value.map(coerceBooleans);
  if (value && typeof value === 'object') {
    for (const key of Object.keys(value)) value[key] = coerceBooleans(value[key]);
  }
  return value;
}

// The library reads \\ back as \ but never writes the pair, so \\NAS\share lost a backslash at each
// save. A value it writes as JSON is escaped already.
function escapeBackslashes(value) {
  if (typeof value === 'string') return /\\[\\;#]/.test(value) && ini.safe(value) !== JSON.stringify(value) ? value.replaceAll('\\', '\\\\') : value;
  if (Array.isArray(value)) return value.map(escapeBackslashes);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, escapeBackslashes(child)]));
  return value;
}

module.exports = {
  parse(input) {
    // Notepad and PowerShell start a file with a byte order mark, which hid its first section.
    return coerceBooleans(ini.parse(input.replace(/^\ufeff/, '')));
  },
  stringify: (options) => ini.stringify(escapeBackslashes(options)),
};
