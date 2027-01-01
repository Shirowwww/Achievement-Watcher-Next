'use strict';

/*
  The words of the two playtime popups (game launch, end of session), which the user may write
  themselves in Settings > Notification. Shared by the Watchdog (live popups and toasts), the
  Settings test buttons and the preset designer, so every transport shows the same text.
  Plain text only: every place that shows it sets text, never markup.
*/

// [notification] keys in options.ini, one per text box.
const PLAYTIME_TEXT_KEYS = Object.freeze({
  launchTitle: 'playtimeLaunchTitle',
  launchText: 'playtimeLaunchText',
  endTitle: 'playtimeEndTitle',
  endText: 'playtimeEndText',
});

const PLAYTIME_TEXT_MAX = 120;
// The achievements a sample playtime popup counts, when its bar is on.
const PLAYTIME_SAMPLE_PROGRESS = Object.freeze({ unlocked: 12, total: 50 });
const PLACEHOLDERS = ['game', 'duration'];

// One line of at most PLAYTIME_TEXT_MAX characters; '' means "the localized default".
function normalizePlaytimeText(value) {
  if (value == null || typeof value === 'object' || typeof value === 'function') return '';
  return Array.from(
    String(value)
      // Control characters, then every run of white space (line separators included) as one space.
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f-\u009f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  )
    .slice(0, PLAYTIME_TEXT_MAX)
    .join('')
    .trim();
}

// The four texts of a [notification] section, cleaned, keyed by their short names.
function playtimeTextsOf(notification) {
  const source = notification && typeof notification === 'object' ? notification : {};
  const out = {};
  for (const [name, key] of Object.entries(PLAYTIME_TEXT_KEYS)) out[name] = normalizePlaytimeText(source[key]);
  return out;
}

// Writes the cleaned texts back into a [notification] section.
function normalizePlaytimeTexts(notification) {
  if (!notification || typeof notification !== 'object') return notification;
  const texts = playtimeTextsOf(notification);
  for (const [name, key] of Object.entries(PLAYTIME_TEXT_KEYS)) notification[key] = texts[name];
  return notification;
}

// {game} and {duration}, in any case; anything else in braces stays as written.
function fillPlaytimeText(template, values = {}) {
  return String(template || '')
    .replace(/\{(\w+)\}/g, (match, name) => {
      const key = name.toLowerCase();
      return PLACEHOLDERS.includes(key) ? String(values[key] == null ? '' : values[key]) : match;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/*
  { title, text } for one popup. `phase` is 'launch' or 'end'; a launch has no duration. A text
  left empty, or one that is empty once filled ("{duration}" at launch), gives the default.
*/
function resolvePlaytimeText({ phase, texts, game = '', duration = '', defaultTitle = '', defaultText = '' } = {}) {
  const own = texts && typeof texts === 'object' ? texts : {};
  const end = phase === 'end';
  const values = { game: String(game || ''), duration: end ? String(duration || '') : '' };
  const title = fillPlaytimeText(normalizePlaytimeText(end ? own.endTitle : own.launchTitle), values);
  const text = fillPlaytimeText(normalizePlaytimeText(end ? own.endText : own.launchText), values);
  return { title: title || String(defaultTitle || ''), text: text || String(defaultText || '') };
}

module.exports = {
  PLAYTIME_TEXT_KEYS,
  PLAYTIME_TEXT_MAX,
  PLAYTIME_SAMPLE_PROGRESS,
  fillPlaytimeText,
  normalizePlaytimeText,
  normalizePlaytimeTexts,
  playtimeTextsOf,
  resolvePlaytimeText,
};
