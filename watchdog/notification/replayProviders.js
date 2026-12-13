'use strict';

// Reads how NVIDIA Instant Replay or AMD Instant Replay is set up and asks it to save its buffer.
// Ported from PSerban93/Achievements (utils/replay-providers.js, MIT): NVIDIA through its local
// MCP server or its shortcut, AMD through its shortcut. Windows only; nothing here starts PowerShell.

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { performance } = require('perf_hooks');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const winHosts = require(sharedAppModulePath('util/winHosts.js'));

const fail = (code, message, details) => Object.assign(new Error(message), { code }, details ? { details } : {});
const readJson = async (file) => JSON.parse((await fs.promises.readFile(file, 'utf8')).replace(/^\uFEFF/, ''));
const on = (value) => value === true || Number(value) === 1;
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const MODIFIERS = { CTRL: 17, CONTROL: 17, SHIFT: 16, ALT: 18, MENU: 18, WIN: 91, WINDOWS: 91, LWIN: 91, RWIN: 92, LCTRL: 162, LEFTCTRL: 162, RCTRL: 163, RIGHTCTRL: 163, LSHIFT: 160, LEFTSHIFT: 160, RSHIFT: 161, RIGHTSHIFT: 161, LALT: 164, LEFTALT: 164, RALT: 165, RIGHTALT: 165 };
const NAMED_KEYS = { BACK: 8, BACKSPACE: 8, TAB: 9, RETURN: 13, ENTER: 13, PAUSE: 19, CAPSLOCK: 20, ESC: 27, ESCAPE: 27, SPACE: 32, PAGEUP: 33, PGUP: 33, PAGEDOWN: 34, PGDN: 34, END: 35, HOME: 36, LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, PRINTSCREEN: 44, INSERT: 45, INS: 45, DELETE: 46, DEL: 46, MULTIPLY: 106, ADD: 107, SUBTRACT: 109, DECIMAL: 110, DIVIDE: 111, NUMLOCK: 144, SCROLLLOCK: 145, PLUS: 187, '+': 187, COMMA: 188, ',': 188, MINUS: 189, '-': 189, PERIOD: 190, '.': 190 };
const EXTENDED_KEYS = new Set([33, 34, 35, 36, 37, 38, 39, 40, 44, 45, 46, 91, 92, 93, 111, 144, 163, 165]);
const keyName = (text) => text.trim().toUpperCase().replace(/^VK_/, '').replace(/[\s_]/g, '');
const family = (vk) => ([16, 160, 161].includes(vk) ? 'shift' : [17, 162, 163].includes(vk) ? 'ctrl' : [18, 164, 165].includes(vk) ? 'alt' : [91, 92].includes(vk) ? 'win' : null);

// AMD writes its shortcut as text ("Ctrl+Shift,S" or "Alt+F10"); returns virtual-key codes, main key last.
function parseAmdHotkey(raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text || text.length > 256) throw fail('replay-hotkey-invalid', 'AMD Save Instant Replay shortcut is missing or unsupported.');
  let modifiers;
  let key;
  const comma = text.indexOf(',');
  if (text.length === 1) [modifiers, key] = [[], keyName(text) || text];
  else if (comma >= 0) [modifiers, key] = [text.slice(0, comma).trim() ? text.slice(0, comma).split('+') : [], keyName(text.slice(comma + 1)) || ','];
  else if (text.endsWith('++')) [modifiers, key] = [text.slice(0, -2).split('+'), '+'];
  else {
    const tokens = text.split('+');
    key = keyName(tokens.pop());
    modifiers = tokens;
  }
  const keys = modifiers.map((m) => MODIFIERS[keyName(m)]);
  const main = /^[A-Z0-9]$/.test(key) ? key.charCodeAt(0) : /^F(?:[1-9]|1\d|2[0-4])$/.test(key) ? 111 + Number(key.slice(1)) : /^NUMPAD[0-9]$/.test(key) ? 96 + Number(key.slice(-1)) : NAMED_KEYS[key] || 0;
  const families = keys.map(family);
  if (!main || family(main) || keys.some((k) => !k) || new Set(families).size !== families.length) {
    throw fail('replay-hotkey-invalid', 'Unsupported AMD replay shortcut; no keys were sent.');
  }
  return [...keys, main];
}

let keyboard;
function nativeKeyboard() {
  if (keyboard) return keyboard;
  if (process.platform !== 'win32') throw new Error('Replay shortcuts need Windows');
  const koffi = require('koffi');
  const user32 = koffi.load('user32.dll');
  const Mouse = koffi.struct('AW_REPLAY_MOUSEINPUT', { dx: 'int32', dy: 'int32', mouseData: 'uint32', dwFlags: 'uint32', time: 'uint32', dwExtraInfo: 'uintptr_t' });
  const Key = koffi.struct('AW_REPLAY_KEYBDINPUT', { wVk: 'uint16', wScan: 'uint16', dwFlags: 'uint32', time: 'uint32', dwExtraInfo: 'uintptr_t' });
  const Union = koffi.union('AW_REPLAY_INPUT_UNION', { mi: Mouse, ki: Key });
  const Input = koffi.struct('AW_REPLAY_INPUT', { type: 'uint32', u: Union });
  keyboard = {
    size: koffi.sizeof(Input),
    held: user32.func('short __stdcall GetAsyncKeyState(int vKey)'),
    send: user32.func('uint32 __stdcall SendInput(uint32 cInputs, _In_ AW_REPLAY_INPUT *pInputs, int cbSize)'),
  };
  return keyboard;
}

// Presses the driver's save shortcut once the user holds none of its keys, and releases them all.
async function sendShortcut(keys, signal, api = nativeKeyboard()) {
  const valid = Array.isArray(keys) && keys.length >= 1 && keys.length <= 5 && keys.every((k) => Number.isInteger(k) && k > 0 && k < 255) && keys.slice(0, -1).every(family) && !family(keys[keys.length - 1]);
  if (!valid) throw fail('replay-hotkey-invalid', 'Invalid replay shortcut.');
  const watched = [...new Set([...keys, 16, 17, 18, 91, 92])];
  const deadline = performance.now() + 2000;
  while (watched.some((vk) => (api.held(vk) & 0x8000) !== 0)) {
    if (signal) signal.throwIfAborted();
    if (performance.now() >= deadline) throw fail('replay-hotkey-held', 'Release the replay shortcut and modifier keys before saving.');
    await pause(25);
  }
  const send = (vk, up) => {
    const input = { type: 1, u: { ki: { wVk: vk, wScan: 0, dwFlags: (up ? 2 : 0) | (EXTENDED_KEYS.has(vk) ? 1 : 0), time: 0, dwExtraInfo: 0 } } };
    if (api.send(1, [input], api.size) !== 1) throw fail('replay-input-rejected', 'Windows rejected the replay shortcut.');
  };
  const pressed = [];
  let sentAt;
  try {
    for (const [index, vk] of keys.entries()) {
      if (index === keys.length - 1) sentAt = performance.now();
      send(vk, false);
      pressed.push(vk);
      await pause(70);
    }
  } finally {
    for (const vk of pressed.toReversed()) {
      try {
        send(vk, true);
      } catch {}
    }
  }
  return { sentAt, transport: 'shortcut' };
}

// NVIDIA App's local MCP server (127.0.0.1 only): reads the overlay status and saves the replay.
class NvidiaClient {
  constructor(endpoint, { fetchImpl = fetch } = {}) {
    Object.assign(this, { endpoint, fetchImpl, protocol: '2025-11-25', id: 0, session: null, ready: null });
  }

  async request(method, params, signal, notification = false) {
    const id = ++this.id;
    const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': this.protocol };
    if (this.session) headers['Mcp-Session-Id'] = this.session;
    const signals = [AbortSignal.timeout(15000), ...(signal ? [signal] : [])];
    const response = await this.fetchImpl(this.endpoint, { method: 'POST', headers, redirect: 'error', signal: AbortSignal.any(signals), body: JSON.stringify({ jsonrpc: '2.0', ...(notification ? {} : { id }), method, params }) });
    if (method === 'initialize' && response.ok) this.session = response.headers.get('mcp-session-id') || null;
    if (!response.ok) throw Object.assign(fail('replay-api-error', `NVIDIA returned HTTP ${response.status}`), { httpStatus: response.status });
    const body = await response.text();
    if (notification) return null;
    if (body.length > 1024 * 1024) throw fail('replay-api-error', 'Oversized NVIDIA response');
    const events = response.headers.get('content-type')?.includes('text/event-stream')
      ? body.split(/\r?\n\r?\n/).map((block) => block.split(/\r?\n/).filter((l) => l.startsWith('data:')).map((l) => l.slice(5).replace(/^ /, '')).join('\n')).filter((d) => d.trim())
      : [body];
    const value = events.map((text) => JSON.parse(text)).find((item) => item && item.id === id);
    const result = value && value.result;
    if (!result || value.error || result.isError) {
      const message = (value && value.error && value.error.message) || 'NVIDIA replay request failed.';
      throw fail('replay-api-error', String(message).slice(0, 500));
    }
    return result;
  }

  init(signal) {
    if (!this.ready) {
      this.ready = (async () => {
        const init = await this.request('initialize', { protocolVersion: this.protocol, capabilities: {}, clientInfo: { name: 'Achievement Watcher Next', version: '1' } }, signal);
        if (!['2025-11-25', '2025-03-26', '2024-11-05'].includes(init.protocolVersion)) throw fail('replay-api-unsupported', 'NVIDIA negotiated an unsupported MCP protocol.');
        this.protocol = init.protocolVersion;
        await this.request('notifications/initialized', {}, signal, true);
        const list = await this.request('tools/list', {}, signal);
        const names = new Set((list.tools || []).map((tool) => tool.name));
        if (!names.has('nvapp_overlay_get_status') || !names.has('nvapp_overlay_capture')) throw fail('replay-api-unsupported', 'NVIDIA replay API is unavailable.');
      })();
      this.ready.catch(() => {
        this.ready = null;
        this.session = null;
      });
    }
    return this.ready;
  }

  async status(signal) {
    await this.init(signal);
    let result;
    try {
      result = await this.request('tools/call', { name: 'nvapp_overlay_get_status', arguments: {} }, signal);
    } catch (error) {
      // An expired session answers 404: one new session, then the read again.
      if (error.httpStatus !== 404) throw error;
      this.ready = null;
      this.session = null;
      await this.init(signal);
      result = await this.request('tools/call', { name: 'nvapp_overlay_get_status', arguments: {} }, signal);
    }
    if (result.structuredContent && typeof result.structuredContent === 'object') return result.structuredContent;
    for (const content of result.content || []) {
      try {
        const status = JSON.parse(content.text);
        if (status && typeof status === 'object') return status;
      } catch {}
    }
    throw fail('replay-api-status', 'NVIDIA did not return a readable replay status.');
  }

  // Only a path in this exact response proves which file the save made.
  async save(signal) {
    const sentAt = performance.now();
    const result = await this.request('tools/call', { name: 'nvapp_overlay_capture', arguments: { action: 'save_instant_replay' } }, signal);
    const receipts = [result.structuredContent];
    for (const content of result.content || []) {
      try {
        receipts.push(JSON.parse(content.text));
      } catch {}
    }
    const paths = receipts
      .filter((r) => r && typeof r === 'object' && r.success !== false && !r.error)
      .flatMap((r) => [r.filePath, r.outputPath])
      .filter((value) => typeof value === 'string' && path.isAbsolute(value));
    const unique = [...new Set(paths.map((value) => path.resolve(value)))];
    return { sentAt, transport: 'nvidia-api', sourcePath: unique.length === 1 ? unique[0] : null };
  }
}

function localAppData() {
  const [folder] = winHosts.hostPaths('LOCALAPPDATA');
  if (!folder) throw fail('replay-provider-missing', 'The local application data folder is unknown.');
  return folder;
}

let nvidiaClient = null;
async function discoverNvidia(local) {
  for (const relative of ['NVIDIA Corporation/NvAppMcpServer/server.json', 'NVIDIA Corporation/NVIDIA App/McpServer/server.json']) {
    let info;
    try {
      info = await readJson(path.join(local, relative));
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    if (!info.http) return null;
    const endpoint = new URL(info.http);
    if (endpoint.protocol !== 'http:' || endpoint.hostname !== '127.0.0.1' || endpoint.username || endpoint.password || !['/mcp', '/mcp/'].includes(endpoint.pathname) || endpoint.search || endpoint.hash) {
      throw fail('replay-api-unsupported', 'Invalid NVIDIA local API endpoint');
    }
    endpoint.pathname = '/mcp';
    if (!nvidiaClient || nvidiaClient.endpoint.href !== endpoint.href) nvidiaClient = new NvidiaClient(endpoint);
    return nvidiaClient;
  }
  nvidiaClient = null;
  return null;
}

function regExe(args, signal) {
  return new Promise((resolve) => {
    const file = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'reg.exe');
    execFile(file, args, { windowsHide: true, signal, timeout: 5000 }, (error, stdout) => resolve(error ? '' : String(stdout)));
  });
}

async function readNvidia({ signal, local = localAppData(), discover = discoverNvidia, readFlag = regExe } = {}) {
  const root = path.join(local, 'NVIDIA Corporation', 'NVIDIA Overlay');
  const [share, gallery] = await Promise.all([readJson(path.join(root, 'ShareSettings.json')), readJson(path.join(root, 'GallerySettings.json'))]);
  const s = share.settings || {};
  const g = gallery.settings || {};
  const client = await discover(local);
  let status = null;
  let desktop;
  if (client) {
    status = await client.status(signal);
    if (typeof status.desktopCapture !== 'boolean' || typeof status.instantReplayEnabled !== 'boolean') throw fail('replay-api-status', 'NVIDIA did not return all required replay status fields.');
    desktop = status.desktopCapture;
  } else {
    // An older overlay without the API: Desktop Capture is a flag of the current user, never assumed on.
    const text = await readFlag(['query', 'HKCU\\Software\\NVIDIA Corporation\\Global\\ShadowPlay\\NVSPCAPS', '/v', 'DwmEnabled'], signal);
    const flag = text.match(/DwmEnabled\s+REG_DWORD\s+0x([01])\b/i);
    desktop = flag ? flag[1] === '1' : null;
  }
  const video = s.video || {};
  const settings = {
    provider: 'nvidia',
    root: g.currentDirectoryV2,
    bufferSeconds: Number(video.irBufferLength),
    enabled: on(video.irEnabled) && (!status || status.instantReplayEnabled === true),
    desktop: desktop === true,
    keys: s.shortcuts && s.shortcuts.DVRSave,
  };
  return { ...settings, fingerprint: JSON.stringify(settings), save: (sig) => (client ? client.save(sig) : sendShortcut(settings.keys, sig)) };
}

const AMD_KEY = 'Software/AMD/DVR';
const AMD_NAMES = ['CaptureFileOutput', 'SaveInstantReplayHotkey', 'InstantReplayEnabled', 'InstantReplayDuration', 'DesktopRecordingEnabled', 'DvrEnabled', 'HotkeysDisabled'];

// A user value wins; a value the user never set comes from the machine-wide key.
async function readAmdRegistry(regedit) {
  const read = (root, name) => {
    try {
      const type = regedit.regQueryValueType(root, AMD_KEY, name);
      if (type === 'DWORD' || type === 'QWORD') return Number(regedit.regQueryIntegerValue(root, AMD_KEY, name));
      if (type === 'SZ' || type === 'EXPAND_SZ') return regedit.regQueryStringValue(root, AMD_KEY, name);
      if (type === 'MULTI_SZ') return (regedit.regQueryMultiStringValue(root, AMD_KEY, name) || []).join(',');
    } catch {}
    return null;
  };
  const values = {};
  for (const name of AMD_NAMES) {
    const user = read('HKCU', name);
    values[name] = user != null ? user : read('HKLM', name);
  }
  if (AMD_NAMES.every((name) => values[name] == null)) throw fail('replay-provider-missing', 'No AMD replay settings were found in the registry.');
  return values;
}

function normalizeAmd(values, { running, env = process.env } = {}) {
  const root = String(values.CaptureFileOutput || '').replace(/%([^%]+)%/g, (whole, name) => env[name] || whole);
  const keys = parseAmdHotkey(values.SaveInstantReplayHotkey);
  return {
    provider: 'amd',
    root,
    bufferSeconds: Number(values.InstantReplayDuration),
    enabled: on(values.InstantReplayEnabled) && on(values.DvrEnabled) && running === true,
    desktop: on(values.DesktopRecordingEnabled),
    hotkeysDisabled: on(values.HotkeysDisabled),
    keys,
  };
}

async function readAmd({ loadRegistry, isRunning } = {}) {
  const regedit = await (loadRegistry || (() => require('../util/regodit.js').loadRegodit()))();
  const values = await readAmdRegistry(regedit);
  const running = await (isRunning || (() => require('../util/tasklist.js').isProcessRunning('AMDRSServ.exe')))().catch(() => false);
  const settings = normalizeAmd(values, { running });
  return { ...settings, fingerprint: JSON.stringify(settings), save: (sig) => sendShortcut(settings.keys, sig) };
}

function validateSettings(s) {
  if (!s.enabled || !s.desktop || s.hotkeysDisabled) throw fail('replay-not-enabled', 'Enable Instant Replay and Desktop Capture in the GPU recording software first.');
  if (!Number.isFinite(s.bufferSeconds) || s.bufferSeconds <= 0) throw fail('replay-buffer-short', 'The GPU Instant Replay buffer length is missing or invalid.');
  if (!path.isAbsolute(s.root || '')) throw fail('replay-folder-missing', 'The GPU replay save folder is unavailable.');
  return s;
}

const readers = { nvidia: readNvidia, amd: readAmd };

module.exports = { parseAmdHotkey, sendShortcut, NvidiaClient, readNvidia, readAmd, readAmdRegistry, normalizeAmd, validateSettings, readers };
