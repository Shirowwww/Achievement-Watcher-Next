'use strict';

// Minimal sandbox-safe preload for the overlay window: requires only electron (the old preload pulled
// app modules that failed in this context). Game data arrives via show-overlay from the main process.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('customApi', {
  // Header x button. The overlay is a frameless always-on-top window, so it has no system
  // title bar to close it with.
  closeOverlay: () => ipcRenderer.send('overlay-close'),
});

contextBridge.exposeInMainWorld('api', {
  // Resolve an achievement icon to a local file path (same IPC as the main window).
  fetchIcon: (icon, appid) => ipcRenderer.invoke('fetch-icon', icon, appid),

  // Active app theme (built-in, user CSS, or Custom) resolved into overlay CSS.
  getThemePayload: () => ipcRenderer.invoke('get-theme-payload'),

  // Push channels used by overlay.html: initial data, locale, and refresh requests.
  onOverlay: (callback) => ipcRenderer.on('show-overlay', (event, data) => callback(data)),
  // Why no list is shown: { kind: 'loading' | 'noAchievements', name }.
  onOverlayNotice: (callback) => ipcRenderer.on('overlay-notice', (event, data) => callback(data)),
  // How the list was left, for the next opening while the same game runs.
  rememberView: (view) => ipcRenderer.send('overlay-view', view),
  onOverlayLanguage: (callback) => ipcRenderer.on('overlay-language', (event, data) => callback(data)),
  onOverlayTheme: (callback) => ipcRenderer.on('overlay-theme', (event, data) => callback(data)),
  onControllerConfig: (callback) => ipcRenderer.on('overlay-controller-config', (event, data) => callback(data)),
  onControllerMode: (callback) => ipcRenderer.on('overlay-controller-mode', (event, data) => callback(data)),
  onPadState: (callback) => ipcRenderer.on('overlay-pad-state', (event, data) => callback(data)),
  onOverlayVisibility: (callback) => ipcRenderer.on('overlay-visibility', (event, data) => callback(data)),
  onRefreshAchievementsTable: (callback) => ipcRenderer.on('refresh-achievements-table', (event, data) => callback(data)),

  // Screenshots and clips of the game, by achievement; the titles find captures older than the index.
  achievementCaptures: (request) => ipcRenderer.invoke('achievement-captures', request),
  revealCapture: (url) => ipcRenderer.invoke('achievement-capture-reveal', String(url)),

  // Steps under an achievement: the overlay ticks them, the main window edits them.
  onSteps: (callback) => ipcRenderer.on('overlay-steps', (event, data) => callback(data)),
  toggleStep: (appid, name, id, done) =>
    ipcRenderer.invoke('achievement-step-toggle', { appid: String(appid), name: String(name), id: String(id), done: done === true }),

  // Pinned achievements: set in either window, shown at the top of both lists.
  onPins: (callback) => ipcRenderer.on('overlay-pins', (event, data) => callback(data)),
  setPinned: (appid, name, pinned) =>
    ipcRenderer.invoke('achievement-pin-set', { appid: String(appid), name: String(name), pinned: pinned === true }),

  // The achievement menu: manual unlocks with a date (at, unix seconds), and a re-lock.
  setManualUnlock: ({ appid, names, action, at } = {}) =>
    ipcRenderer.invoke('overlay-manual-unlock', {
      appid: String(appid),
      names: Array.isArray(names) ? names.map(String) : [],
      action: String(action),
      ...(Number.isSafeInteger(at) ? { at } : {}),
    }),
  relockAchievements: ({ appid, names } = {}) =>
    ipcRenderer.invoke('overlay-relock', { appid: String(appid), names: Array.isArray(names) ? names.map(String) : [] }),

  // Resizing from the edges: the main process reads the cursor, the page says when.
  startOverlayResize: (direction, scale) => ipcRenderer.invoke('overlay-resize-start', String(direction), Number(scale)),
  moveOverlayResize: (token) => ipcRenderer.send('overlay-resize-move', token),
  endOverlayResize: (token) => ipcRenderer.send('overlay-resize-end', token),
  onOverlayResizeEnded: (callback) => ipcRenderer.on('overlay-resize-ended', (event, data) => callback(data)),

  // The held controller mode and what its d-pad, A, X and B ask for; the keyboard shortcut.
  onControlMode: (callback) => ipcRenderer.on('overlay-control-mode', (event, data) => callback(data)),
  onControllerNavigation: (callback) => ipcRenderer.on('overlay-controller-navigation', (event, data) => callback(data)),
  onKeyboard: (callback) => ipcRenderer.on('overlay-keyboard', (event, data) => callback(data)),
});
