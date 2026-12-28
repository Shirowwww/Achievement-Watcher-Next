'use strict';

/*
  The shortcut fields of Settings: recording one, and refusing a shortcut that could never work.
  A field keeps its previous value until the main process has judged the new one, so a save made in
  the meantime never writes a half-typed or unusable shortcut.

  `deps`: nameOf(event), show(field, text), say(field, 'needsKey' | 'taken' | 'own' | ''),
  probe(value, field) which answers 'own' for a shortcut another field holds, or 'free', 'taken',
  'unusable' or 'unknown' (electron/shortcutProbe.js), settled(field, kept), log(line).
*/
const PROMPT = '...';
const MESSAGES = { unusable: 'needsKey', taken: 'taken', own: 'own' };

function createShortcutFields({ nameOf, show, say, probe, settled, log }) {
  let recording = null;
  // Field -> its previous value, while its new one is being judged.
  const judging = new Map();
  // Field -> number of the last request: a late answer about an older value is dropped.
  const turns = new Map();

  function nextTurn(field) {
    const turn = (turns.get(field) || 0) + 1;
    turns.set(field, turn);
    return turn;
  }

  // The value to save for a field showing `shown`.
  function value(field, shown) {
    if (recording && recording.field === field) return recording.previous;
    return judging.has(field) ? judging.get(field) : String(shown || '').trim();
  }

  function begin(field, shown) {
    cancel();
    const previous = value(field, shown);
    nextTurn(field);
    judging.delete(field);
    recording = { field, previous, held: new Map(), text: '' };
    say(field, '');
    show(field, PROMPT);
  }

  function cancel() {
    if (!recording) return;
    const { field, previous } = recording;
    recording = null;
    show(field, previous);
  }

  // Keys are followed by position: Shift released first changes the name of the key still held.
  const positionOf = (event) => event.code || event.key;

  function press(event) {
    if (!recording || event.repeat) return;
    const name = nameOf(event);
    if (!name) return;
    recording.held.set(positionOf(event), name);
    recording.text = [...new Set(recording.held.values())].join(' + ');
    show(recording.field, recording.text);
  }

  async function release(event) {
    if (!recording || !recording.held.delete(positionOf(event)) || recording.held.size > 0) return;
    const { field, previous, text } = recording;
    recording = null;
    const turn = nextTurn(field);
    judging.set(field, previous);
    let verdict = null;
    try {
      verdict = await probe(text, field);
    } catch (err) {
      log(`[hotkey] could not check ${text}: ${err.message || err}`);
    }
    if (turns.get(field) !== turn) return;
    judging.delete(field);
    const kept = verdict !== null && verdict !== 'unusable' && verdict !== 'own';
    show(field, kept ? text : previous);
    say(field, MESSAGES[verdict] || '');
    settled(field, kept);
  }

  // Says whether the shortcut a field already holds works. Never changes it.
  async function check(field, shown) {
    if (recording && recording.field === field) return;
    const turn = nextTurn(field);
    try {
      const verdict = await probe(value(field, shown), field);
      if (turns.get(field) === turn) say(field, MESSAGES[verdict] || '');
    } catch (err) {
      log(`[hotkey] could not check ${field}: ${err.message || err}`);
    }
  }

  // Drops the message of a field and any answer still on its way.
  function clear(field) {
    nextTurn(field);
    judging.delete(field);
    say(field, '');
  }

  return { begin, cancel, press, release, check, clear, value, isRecording: () => recording !== null };
}

module.exports = { createShortcutFields };
