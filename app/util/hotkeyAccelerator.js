'use strict';

// Translates the hotkey format stored in cfg/options.ini ("Ctrl + Shift + K") into an Electron
// accelerator ("Control+Shift+K"), replacing a ~90 MB resident PowerShell helper the Watchdog kept
// alive just to call RegisterHotKey - Electron's own globalShortcut hits the same Win32 API for
// free. Accepted vocabulary matches the old parser so already-saved hotkeys keep working.

const MODIFIERS = new Map([
  ['alt', 'Alt'],
  ['ctrl', 'Control'],
  ['control', 'Control'],
  ['shift', 'Shift'],
  ['cmd', 'Super'],
  ['meta', 'Super'],
  ['super', 'Super'],
  ['win', 'Super'],
]);

// Only the keys whose Electron name differs from what the user types. Anything else (a letter, a
// digit, a function key, a punctuation mark) is already the accelerator spelling.
const NAMED_KEYS = new Map([
  ['backspace', 'Backspace'],
  ['tab', 'Tab'],
  ['enter', 'Return'],
  ['escape', 'Escape'],
  ['esc', 'Escape'],
  ['space', 'Space'],
  ['pageup', 'PageUp'],
  ['pagedown', 'PageDown'],
  ['end', 'End'],
  ['home', 'Home'],
  ['arrowleft', 'Left'],
  ['left', 'Left'],
  ['arrowup', 'Up'],
  ['up', 'Up'],
  ['arrowright', 'Right'],
  ['right', 'Right'],
  ['arrowdown', 'Down'],
  ['down', 'Down'],
  ['insert', 'Insert'],
  ['delete', 'Delete'],
  ['+', 'Plus'],
  ['=', 'Plus'],
  ['numdec', 'numdec'],
  ['numpaddecimal', 'numdec'],
  ['numadd', 'numadd'],
  ['numpadadd', 'numadd'],
  ['numsub', 'numsub'],
  ['numpadsubtract', 'numsub'],
  ['nummult', 'nummult'],
  ['numpadmultiply', 'nummult'],
  ['numdiv', 'numdiv'],
  ['numpaddivide', 'numdiv'],
]);

const PUNCTUATION = new Set([',', '-', '.', '/', '`', '[', '\\', ']', "'"]);

// Electron names each key by what it prints on a US keyboard; these are the virtual keys behind
// those names. The OEM key left of Z on ISO keyboards (0xE2) has no Electron name.
const VK_NAMES = new Map([
  [0xba, ';'],
  [0xbb, 'Plus'],
  [0xbc, ','],
  [0xbd, '-'],
  [0xbe, '.'],
  [0xbf, '/'],
  [0xc0, '`'],
  [0xdb, '['],
  [0xdc, '\\'],
  [0xdd, ']'],
  [0xde, "'"],
]);

function nameOfVk(vk) {
  if ((vk >= 0x30 && vk <= 0x39) || (vk >= 0x41 && vk <= 0x5a)) return String.fromCharCode(vk);
  return VK_NAMES.get(vk) ?? null;
}

// A character of another layout ("º", "ñ") is registered as the key that types it.
function acceleratorKeyFor(value, vkForChar) {
  const key = String(value || '').trim();
  const lower = key.toLowerCase();
  if (NAMED_KEYS.has(lower)) return NAMED_KEYS.get(lower);
  const digit = /^num(?:pad)?([0-9])$/.exec(lower);
  if (digit) return `num${digit[1]}`;
  if (PUNCTUATION.has(key)) return key;
  if (/^[a-z0-9]$/i.test(key)) return key.toUpperCase();
  const fn = /^f([1-9]|1\d|2[0-4])$/i.exec(key);
  if (fn) return `F${Number(fn[1])}`;
  // Settings stores letters upper case, and "Ù" has no key of its own on a French keyboard: "ù" does.
  const vk = [...key].length === 1 && typeof vkForChar === 'function' ? (vkForChar(key) ?? vkForChar(lower)) : null;
  return vk == null ? null : nameOfVk(vk);
}

// Electron throws on a non-ASCII accelerator on Linux, and no Windows layout table is there to map it.
const NON_ASCII = /[^\x20-\x7e]/;

function toAccelerator(value, { vkForChar, platform = process.platform } = {}) {
  const parts = String(value || '')
    .split('+')
    .map((part) => part.trim())
    .filter(Boolean);

  const modifiers = [];
  let key = null;

  for (const part of parts) {
    const modifier = MODIFIERS.get(part.toLowerCase());
    if (modifier) {
      // A shortcut written "Ctrl + Control + K" must not produce a duplicated accelerator.
      if (!modifiers.includes(modifier)) modifiers.push(modifier);
      continue;
    }
    if (key !== null) throw new Error(`Hotkey must contain exactly one non-modifier key: ${value}`);
    key = acceleratorKeyFor(part, vkForChar);
    // A layout table may still map the character; only an unmapped one is Linux's to refuse.
    if (key === null && platform === 'linux' && NON_ASCII.test(part)) {
      throw new Error(`Hotkey has a key Linux cannot register, record it again: ${value}`);
    }
    if (key === null) throw new Error(`Unsupported hotkey key: ${part}`);
  }

  if (key === null) throw new Error(`Hotkey has no non-modifier key: ${value}`);
  return [...modifiers, key].join('+');
}

// With NumLock off a numpad key sends its navigation key instead (Windows reports VK_UP for
// numpad 8), so a numpad shortcut also listens to that one. Only with a modifier, as a bare arrow
// would fire on every press; Linux grabs the key itself whatever NumLock says.
const NUMPAD_NAVIGATION = {
  num0: 'Insert',
  num1: 'End',
  num2: 'Down',
  num3: 'PageDown',
  num4: 'Left',
  num6: 'Right',
  num7: 'Home',
  num8: 'Up',
  num9: 'PageUp',
  numdec: 'Delete',
};

function acceleratorAliases(accelerator, { platform = process.platform } = {}) {
  if (platform !== 'win32') return [];
  const parts = String(accelerator || '').split('+');
  const key = parts.pop();
  const alias = NUMPAD_NAVIGATION[key];
  return alias && parts.length > 0 ? [[...parts, alias].join('+')] : [];
}

// Electron's names for the keys a US layout prints, from KeyboardEvent.code.
const CODE_KEYS = {
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Backquote: '`',
  Comma: ',',
  Period: '.',
  Slash: '/',
};
const NUMPAD_CODES = { NumpadDecimal: 'NumDec', NumpadAdd: 'NumAdd', NumpadSubtract: 'NumSub', NumpadMultiply: 'NumMult', NumpadDivide: 'NumDiv' };

/*
  The name Settings stores for a key pressed while a shortcut is recorded. A numpad key is named by
  its position, so NumLock off does not record it as an arrow. On Linux a character another layout
  prints is named by its physical key instead, since Electron cannot register it; null when that
  key has no name Electron knows.
*/
function recordedKeyName(event, { platform = process.platform } = {}) {
  const key = String((event && event.key) || '');
  const code = String((event && event.code) || '');
  const numpad = /^Numpad([0-9])$/.exec(code);
  if (numpad) return `Num${numpad[1]}`;
  if (NUMPAD_CODES[code]) return NUMPAD_CODES[code];
  if (key === ' ') return 'Space';
  if (key === 'Control') return 'Ctrl';
  if (key === 'Meta') return 'Cmd';
  if (platform === 'linux' && NON_ASCII.test(key)) {
    const letter = /^Key([A-Z])$/.exec(code);
    if (letter) return letter[1];
    const digit = /^Digit([0-9])$/.exec(code);
    if (digit) return digit[1];
    return CODE_KEYS[code] || null;
  }
  return key.length === 1 ? key.toUpperCase() : key;
}

// False only for a shortcut no keyboard could make work. A single character is given the benefit of
// the doubt: whether a key types it depends on the layout in use.
function canBeShortcut(value) {
  try {
    toAccelerator(value, { vkForChar: () => 0x41, platform: 'win32' });
    return true;
  } catch {
    return false;
  }
}

module.exports = { toAccelerator, acceleratorAliases, recordedKeyName, canBeShortcut };
