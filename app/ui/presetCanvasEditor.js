'use strict';

/*
  The free layout editor of the preset designer. Its value lives in the hidden #pd-canvas control like
  every other property, so undo, saving and layers work through the paths they already use.
  Coordinates are the card's own CSS pixels: the preview frame is zoomed from outside.
*/

const {
  ANIMATED_IMAGE_RE,
  CANVAS_DASHES,
  CANVAS_DURATION_MS,
  CANVAS_ICONS,
  CANVAS_LOOP_SPEED,
  CANVAS_MASK_SHAPES,
  CANVAS_MAX_DELAY_MS,
  CANVAS_MAX_ITEMS,
  CANVAS_MOTION_PARTS,
  CANVAS_PICTURES,
  CANVAS_POLYGON_SHAPES,
  CANVAS_GLOW_MAX,
  CANVAS_PROGRESS_HEIGHT,
  CANVAS_PROGRESS_WIDTH,
  CANVAS_SHADOW_ANGLE,
  CANVAS_SHADOW_DISTANCE_MAX,
  CANVAS_SHADOW_MAX,
  CANVAS_SHAPE_SETTINGS,
  CANVAS_SHAPES,
  CANVAS_STATES,
  CANVAS_STYLED_PARTS,
  CANVAS_DECOR_PARTS,
  CANVAS_TIER_FILLS,
  CANVAS_TOKENS,
  CANVAS_WORDED_PARTS,
  canvasEnterMs,
  canvasEntrances,
  canvasIn,
  canvasItemIn,
  canvasItemOn,
  canvasLoops,
  canvasOrder,
  canvasSaysTier,
  normalizeCanvas,
  normalizeCanvasItem,
} = require('../util/presetSchema.js');
const { createEditorHelp } = require('./presetEditorHelp.js');
const { createTimeline } = require('./presetTimeline.js');
const { el } = require('./domEl.js');
const { clone, drawnOnlyIn, foldEdit, itemOwns, partOwns, resetItem, resetPart } = require('./presetCanvasTiers.js');
const { CANVAS_EDIT_ROOM, CANVAS_PART_SELECTORS, CANVAS_STYLE_SELECTORS, canvasIconMask } = require('../util/customPreset.js');

// The designer controls that shape the card itself, shown alone while the card is selected.
const CARD_KEYS = [
  'width', 'minHeight', 'padX', 'padY', 'bgMode', 'bg', 'bg2', 'bgImage', 'artworkSource', 'opacity', 'bgOpacity', 'artworkGradient', 'artworkDim', 'bgAngle',
  'artworkBlur', 'artworkPosition', 'artworkZoom', 'bgPattern', 'bgPatternOpacity', 'radius', 'accentBar', 'accentBarSize', 'borderWidth', 'borderColor', 'shadow', 'glow', 'rareGlow',
  'platinumGlow', 'glowAnim', 'animIn', 'animOut', 'duration', 'entryDistance', 'animInMs', 'animOutMs', 'easing', 'easingOut',
];
const CARD_ID = 'card';

const TEXT_BLOCK = 'text';
// The lines the text block holds (the game line carries the game's name and the rarity).
const CANVAS_TEXT_LINES = new Set(['title', 'detail', 'meta', 'progress']);
const MARK = 'mark';
// Each decoration as the element that draws it (none: the card) and which of its pseudo-elements.
const DECOR_PSEUDOS = { cardBefore: ['', 'before'], cardAfter: ['', 'after'], iconBefore: ['.icon', 'before'], iconAfter: ['.icon', 'after'] };
// Drawn by the card itself, never stacked with the rest.
// Parts drawn inside another one, picked over it: the game's name and its rarity, in the game line.
const INNER_PARTS = { meta: ['game', 'rarity'] };
const INNER_IDS = new Set(Object.values(INNER_PARTS).flat().map((key) => `p:${key}`));
const UNSTACKED = new Set([MARK, TEXT_BLOCK, ...CANVAS_DECOR_PARTS, ...Object.values(INNER_PARTS).flat()]);
const WEIGHTS = [400, 600, 700, 800];
const TRANSFORM_PROPS = ['translate', 'rotate', 'scale'];
const HANDLES = { nw: [-1, -1], n: [0, -1], ne: [1, -1], e: [1, 0], se: [1, 1], s: [0, 1], sw: [-1, 1], w: [-1, 0] };
const CORNERS = ['nw', 'ne', 'se', 'sw'];
const SNAP_PX = 5;
// Close enough to place by eye: snapping would only fight a pixel-exact drag.
const SNAP_OFF_ZOOM = 3;
const DRAG_THRESHOLD_PX = 3;
const DOUBLE_PRESS_MS = 450;
const CROP_ZOOM_STEP = 1.08;
const ROTATOR_ROOM_PX = 26;
const PART_NAME_ROOM_PX = 22;
const NUDGE_BIG = 10;
// Inputs with no use for the arrows or Delete, which then still act on the element picked.
const KEYLESS_INPUTS = new Set(['checkbox', 'color', 'file']);
const PART_SCALE = [0.2, 4];
const TEXT_SIZE = [6, 96];
const LINE_ICONS = { text: 'fa-font', image: 'fa-image', art: 'fa-gamepad', shape: 'fa-shapes', icon: 'fa-trophy', part: 'fa-th-large' };
// The designer's own settings of a card part, offered beside it when it is picked on the card.
const PART_KEYS = { icon: ['iconSize', 'iconShape', 'iconRadius', 'iconBorder', 'iconGlow'] };
// The preview's state buttons already name each state; the platinum one is called 100%.
const STATE_BUTTONS = { platinum: 'completion' };
const MAX_SWATCHES = 16;
const PASTE_STEP_PX = 10;
// The shape each of the game's pictures has, width over height: the box a new one starts with.
const PICTURE_RATIOS = { logo: 2.5, cover: 2 / 3, banner: 460 / 215, icon: 1 };
// Where a new item may land: tried every few pixels, and kept this far from what is already there.
const FREE_SPOT_STEP = 4;
const FREE_SPOT_GAP = 4;
// The size a shadow or a glow starts at once it is picked: enough to be seen on any card.
const SHADOW_START = { drop: 8, glow: 12 };
// The card's entrance when its stylesheet does not say, as the engine takes it.
const CARD_ENTRANCE_MS = 520;
const TIME_STEP_MS = 10;
// A 16px glyph per way to line the selection up with the card: the edge, then two bars against it.
const ALIGN_GLYPHS = {
  left: ['M2 1v14', 'M4 3h9v4H4zM4 9h6v4H4z'],
  center: ['M8 1v14', 'M3 3h10v4H3zM5 9h6v4H5z'],
  right: ['M14 1v14', 'M3 3h9v4H3zM6 9h6v4H6z'],
  top: ['M1 2h14', 'M3 4h4v9H3zM9 4h4v6H9z'],
  middle: ['M1 8h14', 'M3 3h4v10H3zM9 5h4v6H9z'],
  bottom: ['M1 14h14', 'M3 3h4v9H3zM9 6h4v6H9z'],
};
// The mirror buttons: the axis, a solid triangle and its outlined reflection, as image editors draw it.
const FLIP_GLYPHS = {
  x: ['M8 1v14', 'M6 3v10L1 8z', 'M10 3.5v9L14.5 8z'],
  y: ['M1 8h14', 'M3 6h10L8 1z', 'M3.5 10h9L8 14.5z'],
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round1 = (value) => Math.round(value * 10) / 10;
const isLine = (item) => item.kind === 'shape' && item.shape === 'line';
function rotVec(x, y, deg) {
  const rad = (deg * Math.PI) / 180;
  return { x: x * Math.cos(rad) - y * Math.sin(rad), y: x * Math.sin(rad) + y * Math.cos(rad) };
}
function icon(name) {
  const node = el('i', `fas ${name}`);
  node.setAttribute('aria-hidden', 'true');
  return node;
}
// A 16px glyph from [path, 'stroke' | 'fill'] pairs, drawn in the button's own colour.
function svgGlyph(parts) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  for (const [d, paint] of parts) {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', d);
    path.setAttribute(paint, 'currentColor');
    if (paint === 'stroke') path.setAttribute('fill', 'none');
    svg.appendChild(path);
  }
  return svg;
}
const alignGlyph = (edge) => svgGlyph([[ALIGN_GLYPHS[edge][0], 'stroke'], [ALIGN_GLYPHS[edge][1], 'fill']]);
const flipGlyph = (axis) => svgGlyph([[FLIP_GLYPHS[axis][0], 'stroke'], [FLIP_GLYPHS[axis][1], 'fill'], [FLIP_GLYPHS[axis][2], 'stroke']]);

/**
 * @param {object} options
 * @param {HTMLElement} options.root     the designer (#options-notify-designer)
 * @param {HTMLElement} options.stage    the preview stage the handles are drawn over
 * @param {HTMLInputElement} options.input  the hidden #pd-canvas control
 * @param {() => HTMLIFrameElement|null} options.frame  the preview frame
 * @param {() => boolean} options.enabled  true while the single-card preview is on screen
 * @param {() => boolean} [options.otherView]  true while Compare or Screen shows instead of the card
 * @param {() => void} [options.showCard]  brings the single card back on screen
 * @param {() => boolean} options.active   true while the designer tab is on screen
 * @param {() => void} options.apply     repaint the preview from the controls, synchronously
 * @param {(name: string) => string} options.assetUrl  a picture's URL for the crop ghost
 * @param {() => string} options.markPseudo  'after', 'before', 'after,before' or '' for the base's brand mark
 * @param {() => boolean} [options.isLayer]  true over a bundled preset, which cannot be cut through
 * @param {() => Promise<object|null>} options.importImage  {name, width, height}, {refused}, or null
 * @param {() => Promise<object|null>} options.importFont  {name}, or null when cancelled or refused (it reports a refusal itself)
 * @param {(text: string, kind?: string) => void} options.status
 * @param {(size: {width: number, minHeight?: number}, done: boolean) => void} options.resizeCard  live while dragging, one history step when done
 * @param {() => string} [options.lang]  the app's language, for the timeline's times
 * @param {(on: boolean) => void} [options.motion]  the preview with its entrances, or holding still
 * @param {() => void} [options.restart]  the preview's popup again, from its start
 */
function createCanvasEditor(options) {
  const { root, stage, input } = options;
  const isLayer = options.isLayer || (() => false);
  const preview = root.querySelector('.pd-preview');
  const props = root.querySelector('#pd-cv-props');
  const cardPanel = root.querySelector('#pd-cv-card');
  const cardTitle = root.querySelector('#pd-cv-card-title');
  const cardHint = root.querySelector('#pd-cv-card-hint');
  const barToggle = root.querySelector('#pd-cv-bar-toggle');
  const barSelect = root.querySelector('#pd-accentBar');
  let lastBar = 'left';
  const progressAdder = root.querySelector('#pd-cv-add-progress');
  const progressToggle = root.querySelector('#pd-showProgress');
  // A part asked for before the card draws it, picked once it is measured.
  let pendingPick = null;
  const controls = root.querySelector('.pd-controls');
  const controlsHome = document.createComment('pd-controls');
  // The designer's messages ("Copied", a refused picture) are read where the editor is.
  const status = document.getElementById('pd-status');
  const statusHome = document.createComment('pd-status');
  // What full screen covers, kept from taking focus while it is covered.
  let covered = [];
  const layerTier = root.querySelector('#pd-cv-layer-tier');
  const layerList = root.querySelector('#pd-cv-layer-list');
  const summary = root.querySelector('#pd-canvas-summary');
  const overlay = el('div', 'pd-cv-overlay');
  stage.appendChild(overlay);
  // The colours the design already uses, offered by every colour picker of the designer.
  const swatches = el('datalist');
  swatches.id = 'pd-cv-swatches';
  document.body.appendChild(swatches);
  for (const control of controls.querySelectorAll('input[type="color"]')) control.setAttribute('list', swatches.id);
  const help = createEditorHelp({ root, label: (key) => label(key) });
  // How the elements come in, under the card: drawn with the panels, played in the preview.
  const timelineHost = root.querySelector('#pd-timeline');
  const timeline = createTimeline({
    host: timelineHost,
    label: (key) => label(key),
    lang: options.lang || (() => 'english'),
    rows: () => timelineRows(),
    shown: () => full && !(options.fixedCard && options.fixedCard()) && Boolean(current),
    change: (id, patch, done) => setTiming(id, patch, done),
    select: (id) => select(id),
    selected: () => selected,
    doc: () => frameDocument(),
    motion: (on) => options.motion && options.motion(on),
    restart: () => options.restart && options.restart(),
    rested: () => render(),
    life: () => (options.cardLife ? options.cardLife() : 0),
    // The exit is named as its own setting is in the Motion group.
    exitLabel: () => {
      const field = root.querySelector('.pd-field[data-key="animOut"] > span');
      return field ? field.textContent.trim() : '';
    },
  });
  for (const field of controls.querySelectorAll('.pd-field[data-key]')) {
    if (CARD_KEYS.includes(field.dataset.key)) field.dataset.card = '1';
  }
  controls.addEventListener('input', (event) => {
    if (full && event.target.closest('.pd-group[data-group="motion"]')) timeline.unfold();
  });

  /*
    `layout` is what is stored, with what each state changes; `canvas` is the layout as the preview's
    state draws it, which every edit works on and store() folds back in. `alone` sends an edit to
    that state only, rather than to what every state shares.
  */
  let layout = normalizeCanvas(input.value);
  let canvas = null;
  let viewState = 'normal';
  let lastView = null;
  let sources = new WeakMap();
  // A copy not stored yet, by the stored item it copies, so every state keeps its look on it.
  const seeds = new WeakMap();
  let alone = false;
  let selected = null;
  let cropping = false;
  let drag = null;
  let guides = [];
  let current = null;
  // The parts the card drew when last measured, for the layers listed while it is not on screen.
  let measuredParts = new Set();
  let full = false;
  let watchedDoc = null;
  let snapOn = true;
  // Two or more boxes picked together: Shift or Ctrl + click, a box drawn round them, or Ctrl+A.
  let picks = [];
  // The element of an imported SAN card last clicked, named in the card panel's title.
  let pickedPartName = '';
  const snapButton = root.querySelector('#pd-cv-snap');
  const snapping = () => snapOn && current && current.g.zoom < SNAP_OFF_ZOOM;

  const label = (key) => {
    const node = root.querySelector(`#pd-cv-text [data-cv="${key}"]`);
    return (node && node.textContent) || key;
  };

  // The state the preview shows, by its button: the one the layout is edited in.
  function previewState() {
    const button = root.querySelector('#pd-state button.is-on');
    const name = button ? button.dataset.state : 'normal';
    const state = Object.keys(STATE_BUTTONS).find((key) => STATE_BUTTONS[key] === name) || name;
    return CANVAS_STATES.includes(state) ? state : 'normal';
  }
  function editAll() {
    alone = false;
  }
  // The view the next edit is told apart from, and where each of its items is stored.
  function settle() {
    lastView = clone(canvas);
    sources = new WeakMap(canvas.items.map((item, index) => [item, index]));
  }
  function project() {
    viewState = previewState();
    canvas = canvasIn(layout, viewState);
    settle();
  }
  project();

  // A live edit repaints the preview, which calls refresh(): re-reading our own value there would
  // swap `canvas` for a copy while the panel still edits the old item, losing the next keystroke.
  let stored = null;
  // True when it did swap: an undo or a load, after which the panel holds items that are gone.
  function read() {
    if (input.value === stored) return false;
    layout = normalizeCanvas(input.value);
    stored = input.value;
    project();
    return true;
  }
  // The preview went to another state: the layout as that state draws it is the one edited now.
  // A "Gold only" becomes a "Silver only" there, and never holds into another preset.
  function restate() {
    if (previewState() === viewState) return false;
    project();
    return true;
  }
  // The preview swaps states in place, without a repaint that would call refresh(). Its own
  // handler, on the button, has run by the time the click reaches the group.
  root.querySelector('#pd-state').addEventListener('click', () => {
    if (drag || !restate()) return;
    render();
    renderPanels(true);
    timeline.changed();
  });
  // Live: the preview follows the pointer. Committed: one history step, through the change event
  // every designer control fires.
  function store() {
    refitSurrounds();
    layout = foldEdit(layout, lastView, canvas, { state: viewState, alone, sourceOf: (item) => sources.get(item), seedOf: (item) => seeds.get(item) });
    settle();
    // {tier} shows the tier's name in the words of whoever edits the layout last.
    if (canvasSaysTier(layout)) layout.words = Object.fromEntries(CANVAS_TIER_FILLS.map((tier) => [tier, label(`fill.${tier}`)]));
    else delete layout.words;
    input.value = JSON.stringify(layout);
    stored = input.value;
  }
  // An item fitted around the card is stored at the size it had on another card: one that was placed,
  // turned or reshaped is first given the size it shows now, which is the one that stays.
  function refitSurrounds() {
    const g = current && current.g;
    if (!g) return;
    for (const item of canvas.items) {
      if (!item.card) continue;
      const was = lastView.items[sources.get(item)];
      if (was && ['x', 'y', 'w', 'h', 'r', 'shape', 'cut'].every((key) => was[key] === item[key])) continue;
      const { w, h } = canvasItemOn(item, g.cardW, g.cardH);
      Object.assign(item, { w, h, card: [g.cardW, g.cardH] });
    }
  }
  // A drag is folded into the layout once, when it ends: until then the preview draws the view.
  function write() {
    if (drag) {
      refitSurrounds();
      input.value = JSON.stringify(canvas);
      stored = input.value;
    } else store();
    options.apply();
  }
  function commit() {
    store();
    input.dispatchEvent(new Event('change', { bubbles: true }));
    repaint();
  }
  // Boxes first: the panels describe the selection, which may be an item added a moment ago.
  function repaint() {
    render();
    renderPanels();
  }

  /* ---------- geometry ---------- */

  function frameDocument() {
    try {
      const frame = options.frame();
      return frame ? frame.contentDocument : null;
    } catch {
      return null;
    }
  }

  function geometry() {
    if (!options.enabled()) return null;
    const frame = options.frame();
    let doc = null;
    try {
      doc = frame && frame.contentDocument;
    } catch {
      // A frame between documents has nothing to measure yet: no overlay this time.
      return null;
    }
    const card = doc && doc.querySelector('.ach');
    if (!card || !frame.offsetWidth) return null;
    // The entry animation moves the card for a moment after every replay; measure again once it lands.
    if (doc !== watchedDoc) {
      watchedDoc = doc;
      doc.addEventListener('animationend', () => drag || render(), true);
    }
    const frameRect = frame.getBoundingClientRect();
    const overlayRect = overlay.getBoundingClientRect();
    const cardRect = card.getBoundingClientRect();
    return {
      doc,
      card,
      zoom: frameRect.width / frame.offsetWidth,
      ox: cardRect.left + card.clientLeft,
      oy: cardRect.top + card.clientTop,
      sx: frameRect.left - overlayRect.left,
      sy: frameRect.top - overlayRect.top,
      cardW: card.clientWidth,
      cardH: card.clientHeight,
      // Items sit inside the borders; the card's own box, and its width setting, include them.
      edgeL: card.clientLeft,
      edgeT: card.clientTop,
      outerW: card.offsetWidth,
      outerH: card.offsetHeight,
    };
  }

  // The pointer in the frame's page, and on the card, from its inner top-left corner.
  function framePoint(g, event) {
    const rect = overlay.getBoundingClientRect();
    return { x: (event.clientX - rect.left - g.sx) / g.zoom, y: (event.clientY - rect.top - g.sy) / g.zoom };
  }
  function toCanvas(g, event) {
    const at = framePoint(g, event);
    return { x: at.x - g.ox, y: at.y - g.oy };
  }

  /*
    A card drawn by its own theme (an imported SAN one) has elements that are not the layout's
    parts: the one under the pointer is outlined and named, and a click on the card opens its
    settings (options.cardPartAt, options.openCardPart). `hoverAt` is in the frame's coordinates.
  */
  const partHint = el('div', 'pd-cv-part');
  const partName = el('span', 'pd-cv-part-name');
  partHint.appendChild(partName);
  let hoverAt = null;
  const cardPart = (g, at) => (at && options.cardPartAt ? options.cardPartAt(g.doc, at.x, at.y) : null);

  // Null when there is nothing to outline.
  function placePartHint(g) {
    const part = drag ? null : cardPart(g, hoverAt);
    partHint.hidden = !part;
    if (!part) return null;
    const top = g.sy + part.rect.top * g.zoom;
    Object.assign(partHint.style, {
      left: `${g.sx + part.rect.left * g.zoom}px`,
      top: `${top}px`,
      width: `${part.rect.width * g.zoom}px`,
      height: `${part.rect.height * g.zoom}px`,
    });
    partHint.classList.toggle('is-below', top < PART_NAME_ROOM_PX);
    partName.textContent = part.name;
    return partHint;
  }

  // Where a part sits without its own move. Presets animate their parts, so transitions stay off
  // until the restored transform is computed, or the part would glide home and back each time.
  function measurePart(g, key) {
    if (key === MARK) return measureMark(g);
    if (DECOR_PSEUDOS[key]) return measureDecor(g, key);
    const node = g.card.querySelector(CANVAS_PART_SELECTORS[key]);
    if (!node || !node.getClientRects().length) return null;
    node.style.setProperty('transition', 'none', 'important');
    for (const prop of TRANSFORM_PROPS) node.style.setProperty(prop, 'none', 'important');
    const rect = node.getBoundingClientRect();
    for (const prop of TRANSFORM_PROPS) node.style.removeProperty(prop);
    void g.doc.defaultView.getComputedStyle(node).translate;
    node.style.removeProperty('transition');
    if (rect.width < 1 || rect.height < 1) return null;
    return { cx: rect.left + rect.width / 2 - g.ox, cy: rect.top + rect.height / 2 - g.oy, w: rect.width, h: rect.height };
  }

  /*
    A bundled preset's brand mark is a pseudo-element, which has no rect of its own. Its offsets come
    resolved in pixels from the card's padding box, the same origin as the canvas, and the move's
    translate, rotate and scale never change them.
  */
  function measureMark(g) {
    // The first is the mark itself; a ring that follows it is not what the handles frame.
    const pseudo = options.markPseudo().split(',')[0];
    return pseudo ? measurePseudo(g, g.card, pseudo) : null;
  }

  // Over a bundled card only, and not the pseudo-element its mark already is.
  function measureDecor(g, key) {
    const [host, pseudo] = DECOR_PSEUDOS[key];
    if (!options.isLayer() || (!host && options.markPseudo().split(',').includes(pseudo))) return null;
    const node = host ? g.card.querySelector(host) : g.card;
    if (!node || !node.getClientRects().length) return null;
    // Offsets come from the host's padding box: moved into the card's, where the canvas starts.
    const rect = node.getBoundingClientRect();
    const box = measurePseudo(g, node, pseudo);
    return box && host ? { ...box, cx: box.cx + rect.left + node.clientLeft - g.ox, cy: box.cy + rect.top + node.clientTop - g.oy } : box;
  }

  function measurePseudo(g, node, pseudo) {
    const style = g.doc.defaultView.getComputedStyle(node, `::${pseudo}`);
    if (style.display === 'none' || style.content === 'none' || style.position !== 'absolute') return null;
    const px = (prop) => parseFloat(style.getPropertyValue(prop)) || 0;
    const extra = (a, b) => (style.boxSizing === 'border-box' ? 0 : px(`padding-${a}`) + px(`padding-${b}`) + px(`border-${a}-width`) + px(`border-${b}-width`));
    const w = px('width') + extra('left', 'right');
    const h = px('height') + extra('top', 'bottom');
    if (w < 1 || h < 1) return null;
    return { cx: px('left') + px('margin-left') + w / 2, cy: px('top') + px('margin-top') + h / 2, w, h };
  }

  const freshMove = () => ({ x: 0, y: 0, r: 0, s: 1 });
  const moveOf = (key) => canvas.move[key] || freshMove();

  function partBox(g, key) {
    // The part being dragged keeps the home it started from, unless stretching gave it a new one.
    const home = drag && drag.box && drag.box.id === `p:${key}` ? (drag.live || drag.box).home : measurePart(g, key);
    if (!home) return null;
    const m = moveOf(key);
    return { id: `p:${key}`, type: 'part', key, home, cx: home.cx + m.x, cy: home.cy + m.y, w: home.w * m.s, h: home.h * m.s, r: m.r };
  }

  function itemHeight(g, item, index) {
    if (item.kind !== 'text') return canvasItemOn(item, g.cardW, g.cardH).h;
    // A tier may draw the item its own way, as another element: the one on screen is this state's.
    const node = [...g.doc.querySelectorAll(`.aw-canvas > [data-i="${index}"]`)].find((one) => one.getClientRects().length);
    return node && node.offsetHeight ? node.offsetHeight : Math.round(item.size * 1.25);
  }

  function itemBox(g, item, index) {
    const { w } = canvasItemOn(item, g.cardW, g.cardH);
    const h = itemHeight(g, item, index);
    return { id: `i:${index}`, type: 'item', index, cx: item.x + w / 2, cy: item.y + h / 2, w, h, r: item.r };
  }

  function sizeItem(g, item, w, h) {
    item.w = round1(w);
    if (item.kind !== 'text') item.h = round1(h);
    if (item.card && g) item.card = [g.cardW, g.cardH];
  }

  // Bottom first, as the card stacks them. The text block, which holds the lines, comes before all,
  // so a line wins a click over it.
  function collectBoxes(g) {
    const layers = canvasOrder(canvas).flatMap((entry) =>
      Number.isInteger(entry) ? [itemBox(g, canvas.items[entry], entry)] : [partBox(g, entry), ...(INNER_PARTS[entry] || []).map((key) => partBox(g, key))]
    );
    // The mark is drawn by the card itself, under or over its content, so it never joins the order.
    return [partBox(g, MARK), ...CANVAS_DECOR_PARTS.map((key) => partBox(g, key)), partBox(g, TEXT_BLOCK), ...layers].filter(Boolean);
  }

  // The same stack with nothing measured, while Compare or Screen has the card off the stage.
  function unmeasuredBoxes() {
    const part = (key) => (measuredParts.has(key) ? { id: `p:${key}`, type: 'part', key } : null);
    const layers = canvasOrder(canvas).flatMap((entry) =>
      Number.isInteger(entry) ? [{ id: `i:${entry}`, type: 'item', index: entry }] : [part(entry), ...(INNER_PARTS[entry] || []).map(part)]
    );
    return [part(MARK), ...CANVAS_DECOR_PARTS.map(part), part(TEXT_BLOCK), ...layers].filter(Boolean);
  }

  const selectedBox = () => (current && current.boxes.find((box) => box.id === selected)) || null;
  const selectedItem = () => (selected && selected.startsWith('i:') ? canvas.items[Number(selected.slice(2))] : null);
  const grouped = () => picks.length > 1;
  const selection = () => (grouped() ? picks : selected && selected !== CARD_ID ? [selected] : []);
  const selectionBoxes = () => (current ? selection().map((id) => current.boxes.find((box) => box.id === id)).filter(Boolean) : []);
  const selectedItems = () => selection().filter((id) => id.startsWith('i:')).map((id) => canvas.items[Number(id.slice(2))]).filter(Boolean);
  const movable = () => selectionBoxes().filter((box) => !isLocked(box));
  const addsToGroup = (event) => event.shiftKey || event.ctrlKey;
  // The text block holds the lines: picked with one of them, it would carry that line twice.
  // A half of the game line likewise rides with the line.
  const groupable = (id) => id !== CARD_ID && id !== `p:${TEXT_BLOCK}` && !INNER_IDS.has(id);
  // What a drawn box or Ctrl+A sweeps up: nothing locked or switched off either.
  const pickable = (box) => groupable(box.id) && !isLocked(box) && !(box.type === 'item' && canvas.items[box.index].off);

  // A box's outline on the card, a turned one included.
  function extentOf(box) {
    const rad = (box.r * Math.PI) / 180;
    const halfW = (Math.abs(box.w * Math.cos(rad)) + Math.abs(box.h * Math.sin(rad))) / 2;
    const halfH = (Math.abs(box.w * Math.sin(rad)) + Math.abs(box.h * Math.cos(rad))) / 2;
    return { left: box.cx - halfW, right: box.cx + halfW, top: box.cy - halfH, bottom: box.cy + halfH };
  }
  function boundsOf(boxes) {
    const all = boxes.map(extentOf);
    return {
      left: Math.min(...all.map((e) => e.left)),
      right: Math.max(...all.map((e) => e.right)),
      top: Math.min(...all.map((e) => e.top)),
      bottom: Math.max(...all.map((e) => e.bottom)),
    };
  }
  const frameBox = (b) => ({ cx: (b.left + b.right) / 2, cy: (b.top + b.bottom) / 2, w: b.right - b.left, h: b.bottom - b.top, r: 0 });
  const areaOf = ({ start, end }) => ({ left: Math.min(start.x, end.x), right: Math.max(start.x, end.x), top: Math.min(start.y, end.y), bottom: Math.max(start.y, end.y) });
  const touches = (a, b) => a.left <= b.right && a.right >= b.left && a.top <= b.bottom && a.bottom >= b.top;

  /* ---------- drawing ---------- */

  function place(node, g, box) {
    node.style.left = `${g.sx + (g.ox + box.cx - box.w / 2) * g.zoom}px`;
    node.style.top = `${g.sy + (g.oy + box.cy - box.h / 2) * g.zoom}px`;
    node.style.width = `${Math.max(2, box.w * g.zoom)}px`;
    node.style.height = `${Math.max(2, box.h * g.zoom)}px`;
    node.style.transform = box.r ? `rotate(${box.r}deg)` : '';
  }

  function handlesFor(box) {
    if (box.type === 'part') return box.key === 'progress' ? [...CORNERS, 'e', 'w'] : CORNERS;
    const item = canvas.items[box.index];
    if (item.kind === 'text') return [...CORNERS, 'e', 'w'];
    if (isLine(item)) return ['e', 'w'];
    return Object.keys(HANDLES);
  }

  function cropGhost(g, item) {
    const ghost = el('div', 'pd-cv-ghost');
    ghost.dataset.id = selected;
    ghost.style.left = `${item.fit.x * g.zoom}px`;
    ghost.style.top = `${item.fit.y * g.zoom}px`;
    ghost.style.width = `${item.fit.w * g.zoom}px`;
    ghost.style.height = `${(item.fit.w / item.fit.ar) * g.zoom}px`;
    const url = item.file ? options.assetUrl(item.file) : '';
    if (url) ghost.style.backgroundImage = `url("${url}")`;
    return ghost;
  }

  const cardBox = (g) => ({ id: CARD_ID, type: 'card', cx: g.outerW / 2 - g.edgeL, cy: g.outerH / 2 - g.edgeT, w: g.outerW, h: g.outerH, r: 0 });

  // The card is resized from its edges and never moved or turned: the popup is placed by the host.
  function cardSelectionNode(g) {
    const node = el('div', 'pd-cv-sel is-card');
    node.dataset.id = CARD_ID;
    place(node, g, cardBox(g));
    if (isLayer() || (options.fixedCard && options.fixedCard())) return node;
    for (const key of Object.keys(HANDLES)) {
      const handle = el('span', 'pd-cv-h');
      handle.dataset.h = key;
      node.appendChild(handle);
    }
    return node;
  }

  function selectionNode(g, box) {
    const node = el('div', 'pd-cv-sel');
    node.dataset.id = box.id;
    place(node, g, box);
    const item = selectedItem();
    if (cropping && item && item.kind === 'image') {
      node.classList.add('is-cropping');
      node.appendChild(cropGhost(g, item));
      return node;
    }
    if (isLocked(box)) {
      node.classList.add('is-locked');
      return node;
    }
    for (const key of handlesFor(box)) {
      const handle = el('span', 'pd-cv-h');
      handle.dataset.h = key;
      node.appendChild(handle);
    }
    const rotator = el('span', 'pd-cv-rot');
    if (parseFloat(node.style.top) < ROTATOR_ROOM_PX) rotator.classList.add('is-below');
    node.appendChild(rotator);
    return node;
  }

  // Each member outlined, and one frame round them all that lets clicks through to them.
  function groupNodes(g) {
    const boxes = selectionBoxes();
    const frame = el('div', 'pd-cv-group');
    place(frame, g, frameBox(boundsOf(boxes)));
    const members = boxes.map((box) => {
      const node = el('div', isLocked(box) ? 'pd-cv-sel is-member is-locked' : 'pd-cv-sel is-member');
      node.dataset.id = box.id;
      place(node, g, box);
      return node;
    });
    return [frame, ...members];
  }

  function marqueeNode(g) {
    const node = el('div', 'pd-cv-marquee');
    place(node, g, frameBox(areaOf(drag)));
    return node;
  }

  function guideNode(g, guide) {
    const node = el('div', `pd-cv-guide is-${guide.axis}`);
    if (guide.axis === 'x') node.style.left = `${g.sx + (g.ox + guide.pos) * g.zoom}px`;
    else node.style.top = `${g.sy + (g.oy + guide.pos) * g.zoom}px`;
    return node;
  }

  // A line too long for the card scrolls on its own (the engine's marquee): at rest the editor holds
  // it at its start, so the frames drawn round the lines stay on them, and lets it go on leaving.
  // Held, it ends in an ellipsis as a line that fits would, rather than cut mid-word at the edge.
  function holdMarquees(doc, hold = true) {
    for (const line of doc ? doc.querySelectorAll('.marquee, [data-aw-held]') : []) {
      const animations = line.getAnimations();
      for (const animation of animations) {
        if (!hold) animation.play();
        else {
          animation.pause();
          animation.currentTime = 0;
        }
      }
      line.classList.toggle('marquee', animations.length > 0 && !hold);
      line.toggleAttribute('data-aw-held', animations.length > 0 && hold);
    }
  }

  function render() {
    const g = geometry();
    overlay.hidden = !g;
    if (!g) {
      current = null;
      overlay.replaceChildren();
      return;
    }
    if (!timeline.moving()) holdMarquees(g.doc);
    current = { g, boxes: collectBoxes(g) };
    measuredParts = new Set(current.boxes.filter((box) => box.type === 'part').map((box) => box.key));
    if (pendingPick && current.boxes.some((box) => box.id === pendingPick)) {
      selected = pendingPick;
      picks = [];
      pendingPick = null;
    }
    snapButton.classList.toggle('is-suspended', snapOn && !snapping());
    if (selected && selected !== CARD_ID && !selectedBox()) selected = null;
    // A member gone (an undo, a part this card hides) leaves the group; the last one left is a plain pick.
    if (grouped()) {
      picks = picks.filter((id) => current.boxes.some((box) => box.id === id));
      if (picks.length === 1) selected = picks[0];
      if (!grouped()) picks = [];
    }
    // Under everything else, so a click on a part or an item still picks that.
    const card = el('div', 'pd-cv-box is-card');
    card.dataset.id = CARD_ID;
    card.title = label('card');
    place(card, g, cardBox(g));
    const nodes = [
      card,
      ...current.boxes.map((box) => {
        const node = el('div', isLocked(box) ? 'pd-cv-box is-locked' : 'pd-cv-box');
        node.dataset.id = box.id;
        node.title = boxName(box);
        place(node, g, box);
        return node;
      }),
    ];
    const box = selectedBox();
    if (grouped()) nodes.push(...groupNodes(g));
    else if (box) nodes.push(selectionNode(g, box));
    else if (selected === CARD_ID) nodes.push(cardSelectionNode(g));
    if (drag && drag.kind === 'marquee' && drag.moved) nodes.push(marqueeNode(g));
    for (const guide of guides) nodes.push(guideNode(g, guide));
    if (placePartHint(g)) nodes.push(partHint);
    overlay.replaceChildren(...nodes);
  }

  const iconFor = (box) => LINE_ICONS[box.type === 'part' ? 'part' : canvas.items[box.index].kind];

  // An added icon is a "symbol", so it is never confused with the card's own Icon part.
  const kindName = (item) => label(item.kind === 'icon' ? 'kind.symbol' : `kind.${item.kind}`);
  // A token reads as the word it stands for, so no layer is named in braces.
  const readableText = (text) => text.replace(/\{(\w+)\}/g, (all, token) => (CANVAS_TOKENS.includes(token) ? label(`token.${token}`) : all));

  function boxName(box) {
    if (box.type === 'part') return label(`part.${box.key}`);
    const item = canvas.items[box.index];
    if (item.kind === 'text') return readableText(item.text.split('\n')[0]).slice(0, 28) || label('kind.text');
    // The toolbar buttons already name each shape; three rows called "Shape" tell nothing apart.
    // An added symbol says what it is first: the card's own Icon is another layer.
    if (item.kind === 'icon') return `${kindName(item)} · ${label(`icon.${item.icon}`)}`;
    if (item.kind === 'art') return `${kindName(item)} · ${label(`pic.${item.pic}`)}`;
    return item.kind === 'shape' ? shapeName(item.shape) : kindName(item);
  }

  const isLocked = (box) => box.type === 'item' && Boolean(canvas.items[box.index] && canvas.items[box.index].lock);

  /* ---------- snapping ---------- */

  function snapCenter(box, cx, cy) {
    const { g } = current;
    const xs = [0, g.cardW / 2, g.cardW];
    const ys = [0, g.cardH / 2, g.cardH];
    for (const other of current.boxes) {
      if (other.id === box.id) continue;
      xs.push(other.cx);
      ys.push(other.cy);
      if (other.r) continue;
      xs.push(other.cx - other.w / 2, other.cx + other.w / 2);
      ys.push(other.cy - other.h / 2, other.cy + other.h / 2);
    }
    const reach = SNAP_PX / g.zoom;
    const offsets = (half) => (box.r ? [0] : [-half, 0, half]);
    const best = (pos, offs, targets) => {
      let found = null;
      for (const off of offs) {
        for (const target of targets) {
          const distance = Math.abs(pos + off - target);
          if (distance < reach && (!found || distance < found.distance)) found = { distance, value: target - off, target };
        }
      }
      return found;
    };
    const bx = best(cx, offsets(box.w / 2), xs);
    const by = best(cy, offsets(box.h / 2), ys);
    guides = [];
    if (bx) guides.push({ axis: 'x', pos: bx.target });
    if (by) guides.push({ axis: 'y', pos: by.target });
    return { cx: bx ? bx.value : cx, cy: by ? by.value : cy };
  }

  /* ---------- editing ---------- */

  const entryOf = (id) => (id.startsWith('i:') ? Number(id.slice(2)) : id.slice(2));
  const idOf = (entry) => (Number.isInteger(entry) ? `i:${entry}` : `p:${entry}`);

  // `back` follows the order, so a build that only knows `back` still draws what is closest to it.
  function setOrder(order) {
    canvas.order = order;
    const firstPart = order.findIndex((entry) => !Number.isInteger(entry));
    order.forEach((entry, position) => {
      if (Number.isInteger(entry)) canvas.items[entry].back = position < firstPart;
    });
  }

  function ensureMove(key) {
    if (!canvas.move[key]) canvas.move[key] = freshMove();
    return canvas.move[key];
  }

  function setCenter(box, cx, cy) {
    if (box.type === 'part') {
      const m = ensureMove(box.key);
      m.x = round1(cx - box.home.cx);
      m.y = round1(cy - box.home.cy);
      return;
    }
    const item = canvas.items[box.index];
    item.x = round1(cx - box.w / 2);
    item.y = round1(cy - box.h / 2);
  }

  // Past the working area an item would leave the preview, and nothing could pick it up again.
  function roomFor(g, box) {
    const item = canvas.items[box.index];
    const h = itemHeight(g, item, box.index);
    return {
      x: [-CANVAS_EDIT_ROOM.x, g.cardW + CANVAS_EDIT_ROOM.x - Math.min(canvasItemOn(item, g.cardW, g.cardH).w, g.cardW + CANVAS_EDIT_ROOM.x * 2)],
      y: [-CANVAS_EDIT_ROOM.y, g.cardH + CANVAS_EDIT_ROOM.y - Math.min(h, g.cardH + CANVAS_EDIT_ROOM.y * 2)],
    };
  }

  function keepInside(g, box) {
    if (box.type !== 'item') return;
    const item = canvas.items[box.index];
    const room = roomFor(g, box);
    item.x = round1(clamp(item.x, ...room.x));
    item.y = round1(clamp(item.y, ...room.y));
  }

  // A group stops as one at the first edge any of its items meets, so it never changes shape.
  // Measured once per drag: the boxes it starts from do not move while it lasts.
  function groupRoom(g, boxes) {
    let [loX, hiX, loY, hiY] = [-Infinity, Infinity, -Infinity, Infinity];
    for (const box of boxes) {
      if (box.type !== 'item') continue;
      const room = roomFor(g, box);
      const left = box.cx - box.w / 2;
      const top = box.cy - box.h / 2;
      loX = Math.max(loX, room.x[0] - left);
      hiX = Math.min(hiX, room.x[1] - left);
      loY = Math.max(loY, room.y[0] - top);
      hiY = Math.min(hiY, room.y[1] - top);
    }
    return { loX, hiX, loY, hiY };
  }

  function groupShift(room, dx, dy) {
    const within = (d, lo, hi) => (lo > hi ? d : clamp(d, lo, hi));
    return { dx: within(dx, room.loX, room.hiX), dy: within(dy, room.loY, room.hiY) };
  }

  function setRotation(box, deg) {
    if (box.type === 'part') ensureMove(box.key).r = deg;
    else canvas.items[box.index].r = deg;
  }

  // The picture always covers its frame: the crop can only show less of it, never a gap.
  function clampFit(item) {
    const fit = item.fit;
    fit.w = Math.max(fit.w, item.w, item.h * fit.ar);
    fit.x = round1(clamp(fit.x, item.w - fit.w, 0));
    fit.y = round1(clamp(fit.y, item.h - fit.w / fit.ar, 0));
    fit.w = round1(fit.w);
  }

  function resizeItem(event, p) {
    const { box, orig } = drag;
    const item = canvas.items[box.index];
    const [hx, hy] = HANDLES[drag.handle];
    const local = rotVec(p.x - drag.start.x, p.y - drag.start.y, -box.r);
    const corner = hx !== 0 && hy !== 0;
    let w = box.w;
    let h = box.h;
    if (item.kind === 'text') {
      if (corner) {
        const factor = Math.max(0.2, (box.w + hx * local.x) / box.w);
        item.size = clamp(round1(orig.size * factor), TEXT_SIZE[0], TEXT_SIZE[1]);
        w = box.w * factor;
        h = box.h * factor;
      } else {
        w = Math.max(16, box.w + hx * local.x);
      }
    } else {
      if (hx) w = box.w + hx * local.x;
      if (hy) h = box.h + hy * local.y;
      // A picture keeps its shape unless Shift says otherwise; a shape is free unless Shift says so.
      if (corner && ['image', 'art'].includes(item.kind) !== event.shiftKey) {
        const factor = Math.max(w / box.w, h / box.h);
        w = box.w * factor;
        h = box.h * factor;
      }
      w = Math.max(4, w);
      h = Math.max(isLine(item) ? 1 : 4, h);
    }
    const shift = rotVec(hx ? (hx * (w - box.w)) / 2 : 0, hy ? (hy * (h - box.h)) / 2 : 0, box.r);
    sizeItem(g, item, w, h);
    item.x = round1(box.cx + shift.x - w / 2);
    item.y = round1(box.cy + shift.y - h / 2);
    if (item.kind === 'image') refitAfterResize(item, orig, corner, hx, hy);
  }

  function refitAfterResize(item, orig, corner, hx, hy) {
    if (corner) {
      const factor = item.w / orig.w;
      item.fit = { ...orig.fit, x: orig.fit.x * factor, y: orig.fit.y * factor, w: orig.fit.w * factor };
    } else {
      item.fit = { ...orig.fit, x: orig.fit.x + (hx === -1 ? item.w - orig.w : 0), y: orig.fit.y + (hy === -1 ? item.h - orig.h : 0) };
    }
    clampFit(item);
  }

  /*
    The progress bar also stretches from its sides, into a width of its own. The new width moves it
    within the line it sits in, so it is measured again and shifted back: the side not held stays.
  */
  function stretchPart(p) {
    const { box, orig } = drag;
    const [hx] = HANDLES[drag.handle];
    const s = orig.s || 1;
    const local = rotVec(p.x - drag.start.x, p.y - drag.start.y, -box.r);
    const w = Math.round(clamp(box.home.w + (hx * local.x) / s, CANVAS_PROGRESS_WIDTH[0], CANVAS_PROGRESS_WIDTH[1]));
    canvas.style = { ...canvas.style, [box.key]: { ...(canvas.style && canvas.style[box.key]), w } };
    write();
    const home = measurePart(current.g, box.key);
    if (!home) return;
    const m = ensureMove(box.key);
    m.x = round1(box.cx - (hx * box.w) / 2 + (hx * home.w * s) / 2 - home.cx);
    drag.live = { ...box, home, cx: home.cx + m.x, w: home.w * s };
  }

  // A part only scales evenly, around its centre, as its own `scale` property does.
  function resizePart(p) {
    const { box, orig } = drag;
    const before = Math.hypot(drag.start.x - box.cx, drag.start.y - box.cy) || 1;
    const after = Math.hypot(p.x - box.cx, p.y - box.cy);
    ensureMove(box.key).s = Math.round(clamp(orig.s * (after / before), PART_SCALE[0], PART_SCALE[1]) * 1000) / 1000;
  }

  function rotateTo(event, p) {
    const { box } = drag;
    let angle = (Math.atan2(p.y - box.cy, p.x - box.cx) * 180) / Math.PI + 90;
    if (event.shiftKey) angle = Math.round(angle / 15) * 15;
    else if (Math.abs(angle - Math.round(angle / 90) * 90) < 4) angle = Math.round(angle / 90) * 90;
    setRotation(box, Math.round((((angle % 360) + 540) % 360) - 180));
  }

  function pan(p) {
    const { box, orig } = drag;
    const item = canvas.items[box.index];
    const local = rotVec(p.x - drag.start.x, p.y - drag.start.y, -box.r);
    item.fit = { ...orig.fit, x: orig.fit.x + local.x, y: orig.fit.y + local.y };
    clampFit(item);
  }

  /* ---------- pointer ---------- */

  function follow(event) {
    event.preventDefault();
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
  }

  function startDrag(kind, event, extra = {}) {
    const box = selectedBox();
    if (!box || !current || isLocked(box)) return;
    const orig = box.type === 'part' ? clone(moveOf(box.key)) : clone(canvas.items[box.index]);
    drag = { kind, box: { ...box }, orig, start: toCanvas(current.g, event), moved: false, ...extra };
    follow(event);
  }

  // A press on the card leaves the focus where it was: a slider or a field used before would go on
  // taking the arrows, and the panel would stay on the element whose field is being typed in.
  function leaveControl() {
    const focused = document.activeElement;
    if (focused && root.contains(focused)) focused.blur();
  }

  // The group moves as one and does not snap: each member would pull towards a different line.
  // Pressed and let go without moving, it picks the one element under the press.
  function startGroupDrag(event, id) {
    const boxes = movable();
    if (!boxes.length) return select(id);
    drag = { kind: 'group', id, boxes: boxes.map((box) => ({ ...box })), start: toCanvas(current.g, event), moved: false };
    follow(event);
  }

  // From the card or around it a drag draws a box that picks what it touches, and a click picks
  // `clickId` (the card, or nothing). With Shift or Ctrl held, both add to what is picked already.
  function startMarquee(event, clickId) {
    if (!current) return;
    leaveControl();
    const add = addsToGroup(event);
    const start = toCanvas(current.g, event);
    drag = { kind: 'marquee', clickId, add, base: add ? selection() : [], start, end: start, moved: false };
    follow(event);
  }

  // An element of a card drawn by its own theme (an imported SAN one), dragged where that theme draws
  // it; a press that never moves opens its settings, as a click on the card does.
  function startCardPart(event) {
    if (addsToGroup(event) || !options.moveCardPart) return false;
    const part = cardPart(current.g, framePoint(current.g, event));
    if (!part || !options.cardPartMovable(part.id)) return false;
    leaveControl();
    drag = { kind: 'cardPart', part, start: toCanvas(current.g, event), moved: false };
    follow(event);
    return true;
  }

  function openCardPart(part) {
    if (selected !== CARD_ID) select(CARD_ID);
    pickedPartName = part.name || '';
    repaint();
    options.openCardPart(part.id);
  }

  function endCardPart(done) {
    if (done.moved) return void options.moveCardPart(done.part.id, done.dx, done.dy, true);
    openCardPart(done.part);
  }

  function endMarquee(done) {
    if (done.moved) {
      const area = areaOf(done);
      const touched = current ? current.boxes.filter((box) => pickable(box) && touches(extentOf(box), area)).map((box) => box.id) : [];
      return pickMany([...new Set([...done.base, ...touched])]);
    }
    if (done.add) return render();
    if (done.clickId === CARD_ID) {
      const part = current && cardPart(current.g, { x: done.start.x + current.g.ox, y: done.start.y + current.g.oy });
      if (part) return openCardPart(part);
      if (selected === CARD_ID) render();
      else select(CARD_ID);
      return;
    }
    if (selected || grouped() || cropping) return select(null);
    render();
  }

  const moveBoxes = (boxes, dx, dy) => boxes.forEach((box) => setCenter(box, box.cx + dx, box.cy + dy));

  function onMove(event) {
    if (!drag || !current) return;
    // A release outside the window never reaches it; the next move with no button ends the drag.
    if (event.buttons === 0) return void endDrag();
    const p = toCanvas(current.g, event);
    const dx = p.x - drag.start.x;
    const dy = p.y - drag.start.y;
    if (!drag.moved && Math.hypot(dx, dy) * current.g.zoom < DRAG_THRESHOLD_PX) return;
    drag.moved = true;
    if (drag.kind === 'marquee') {
      drag.end = p;
      return void render();
    }
    if (drag.kind === 'cardPart') {
      Object.assign(drag, { dx, dy });
      return void options.moveCardPart(drag.part.id, dx, dy, false);
    }
    if (drag.kind === 'group') {
      drag.room = drag.room || groupRoom(current.g, drag.boxes);
      const shift = groupShift(drag.room, dx, dy);
      moveBoxes(drag.boxes, shift.dx, shift.dy);
    } else if (drag.kind === 'move') {
      const free = event.altKey || !snapping();
      const target = free ? { cx: drag.box.cx + dx, cy: drag.box.cy + dy } : snapCenter(drag.box, drag.box.cx + dx, drag.box.cy + dy);
      if (free) guides = [];
      setCenter(drag.box, target.cx, target.cy);
    } else if (drag.kind === 'resize') {
      if (drag.box.type === 'part' && HANDLES[drag.handle][1] === 0) stretchPart(p);
      else if (drag.box.type === 'part') resizePart(p);
      else resizeItem(event, p);
    } else if (drag.kind === 'rotate') {
      rotateTo(event, p);
    } else if (drag.kind === 'pan') {
      pan(p);
    }
    for (const box of drag.boxes || [drag.box]) keepInside(current.g, box);
    write();
  }

  /*
    The card grows from its centre, where the host keeps it, so each edge moves by half the change.
    Measured in screen pixels from where the drag began: the card moves inside the frame as it grows,
    which would shift any coordinate taken relative to it.
  */
  function startCardResize(event, handle) {
    const g = current.g;
    // How tall the content makes the card, its minimum height left out: below that, the drag can
    // only take the height out of the vertical padding.
    g.card.style.setProperty('min-height', '0px', 'important');
    const natural = g.card.offsetHeight;
    g.card.style.removeProperty('min-height');
    const padY = parseFloat(g.doc.defaultView.getComputedStyle(g.card).paddingTop) || 0;
    drag = { kind: 'card', handle, zoom: g.zoom, x: event.clientX, y: event.clientY, w: g.outerW, h: g.outerH, natural, padY, moved: false };
    event.preventDefault();
    window.addEventListener('pointermove', onCardMove);
    window.addEventListener('pointerup', endCardResize);
    window.addEventListener('pointercancel', endCardResize);
  }

  function cardSizeFor(event) {
    const [hx, hy] = HANDLES[drag.handle];
    const size = { width: Math.round(drag.w + (2 * hx * (event.clientX - drag.x)) / drag.zoom) };
    if (!hy) return size;
    const height = Math.round(drag.h + (2 * hy * (event.clientY - drag.y)) / drag.zoom);
    if (height >= drag.natural) return { ...size, minHeight: height, padY: Math.round(drag.padY) };
    const content = drag.natural - drag.padY * 2;
    return { ...size, minHeight: 0, padY: Math.max(0, Math.floor((height - content) / 2)), floor: height < content };
  }

  function onCardMove(event) {
    if (!drag) return;
    if (event.buttons === 0) return void endCardResize(event);
    drag.moved = true;
    const size = cardSizeFor(event);
    // Said once per drag: the card stops at its content, and only a smaller icon or text goes lower.
    if (size.floor && !drag.toldFloor) {
      drag.toldFloor = true;
      options.status(label('heightFloor'), 'info');
    }
    options.resizeCard(size, false);
  }

  function endCardResize(event) {
    window.removeEventListener('pointermove', onCardMove);
    window.removeEventListener('pointerup', endCardResize);
    window.removeEventListener('pointercancel', endCardResize);
    const size = drag && drag.moved ? cardSizeFor(event) : null;
    drag = null;
    if (size) options.resizeCard(size, true);
    render();
  }

  function endDrag() {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', endDrag);
    window.removeEventListener('pointercancel', endDrag);
    const done = drag;
    drag = null;
    guides = [];
    if (done && done.kind === 'marquee') return endMarquee(done);
    if (done && done.kind === 'cardPart') return endCardPart(done);
    if (done && done.moved) commit();
    else if (done && done.kind === 'group') return select(done.id);
    else if (done && done.under && done.under !== selected) return select(done.under);
    render();
  }

  // The topmost box under the pointer. A picked frame lies over whatever is stacked above the box it
  // frames, so a press on the frame alone cannot tell which one was meant.
  function boxUnder(event) {
    const hit = document.elementsFromPoint(event.clientX, event.clientY).find((node) => node.classList.contains('pd-cv-box') && overlay.contains(node));
    return hit ? hit.dataset.id : null;
  }

  overlay.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || !current) return;
    leaveControl();
    // Picking repaints the overlay, so the stage below could no longer tell this was a pick and
    // would clear it again.
    if (event.target.closest('[data-id], [data-h], .pd-cv-rot')) event.stopPropagation();
    const handle = event.target.closest('[data-h]');
    if (handle && selected === CARD_ID) return startCardResize(event, handle.dataset.h);
    if (handle) return startDrag('resize', event, { handle: handle.dataset.h });
    if (event.target.closest('.pd-cv-rot')) return startDrag('rotate', event);
    const node = event.target.closest('[data-id]');
    if (!node) return;
    const id = node.dataset.id;
    if (id === CARD_ID) return void (startCardPart(event) || startMarquee(event, CARD_ID));
    if (grouped() && picks.includes(id) && !addsToGroup(event)) return startGroupDrag(event, id);
    // A press on the picked frame still drags the pick; a click that never moves picks what is on
    // top under the pointer, as an image editor does.
    const under = node.classList.contains('pd-cv-sel') ? boxUnder(event) : null;
    const meant = under || id;
    if (addsToGroup(event)) return toggleMember(meant);
    if (secondPress(meant, event) && meant === selected) {
      event.preventDefault();
      return openSelected();
    }
    if (cropping && id === selected) return startDrag('pan', event);
    if (id !== selected) select(id);
    startDrag('move', event, { under });
  });

  // Only over the card itself: any box above it is a part or an item of the layout's own.
  overlay.addEventListener('pointermove', (event) => {
    const box = !drag && current && options.cardPartAt ? event.target.closest('.pd-cv-box.is-card') : null;
    hoverAt = box ? framePoint(current.g, event) : null;
    const shown = current && placePartHint(current.g);
    if (shown && !shown.isConnected) overlay.appendChild(shown);
    // The card's own name would contradict the element's.
    if (box) box.title = shown ? '' : label('card');
  });
  overlay.addEventListener('pointerleave', () => {
    hoverAt = null;
    partHint.hidden = true;
  });

  stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target.closest('.pd-cv-overlay [data-id], .pd-cv-overlay [data-h], .pd-cv-rot')) return;
    // A press on the stage's own scroll bar scrolls it.
    if (event.target === stage && (event.offsetX >= stage.clientWidth || event.offsetY >= stage.clientHeight)) return;
    startMarquee(event, null);
  });

  // Two presses on the same box: its text to type, or its picture to crop. Told apart here because
  // each press repaints the overlay, so the browser never sees a click, let alone a double one.
  let lastPress = null;
  function secondPress(id, event) {
    const twice = lastPress && lastPress.id === id && event.timeStamp - lastPress.at < DOUBLE_PRESS_MS;
    lastPress = twice ? null : { id, at: event.timeStamp };
    return twice;
  }
  function openSelected() {
    const item = selectedItem();
    if (!item) return;
    if (item.kind === 'image') return toggleCrop();
    if (item.kind === 'text') {
      const field = props.querySelector('[data-prop="text"]');
      if (field) field.focus();
    }
  }

  // In crop mode the wheel zooms the picture inside its frame, around the frame's centre.
  overlay.addEventListener(
    'wheel',
    (event) => {
      if (!croppedItem()) return;
      event.preventDefault();
      zoomPicture(event.deltaY < 0 ? CROP_ZOOM_STEP : 1 / CROP_ZOOM_STEP);
    },
    { passive: false }
  );

  const croppedItem = () => {
    const item = selectedItem();
    return cropping && item && item.kind === 'image' ? item : null;
  };
  function zoomPicture(factor) {
    const item = croppedItem();
    const fit = item.fit;
    const rx = (item.w / 2 - fit.x) / fit.w;
    const ry = (item.h / 2 - fit.y) / (fit.w / fit.ar);
    fit.w = fit.w * factor;
    fit.x = item.w / 2 - rx * fit.w;
    fit.y = item.h / 2 - ry * (fit.w / fit.ar);
    clampFit(item);
    write();
    commit();
  }
  // The keyboard's way to crop: arrows move the picture inside its frame.
  function panPicture(dx, dy) {
    const item = croppedItem();
    item.fit = { ...item.fit, x: item.fit.x + dx, y: item.fit.y + dy };
    clampFit(item);
    write();
    commit();
  }

  /* ---------- actions ---------- */

  function select(id) {
    if (id !== selected) {
      cropping = false;
      pickedPartName = '';
    }
    selected = id;
    picks = [];
    if (!id) cropping = false;
    repaint();
    // The panel opens the settings of what was picked: a layout part by its key, the card as 'card'.
    if (id && options.partSelected) options.partSelected(id === CARD_ID ? CARD_ID : String(id).startsWith('p:') ? String(id).slice(2) : null);
  }

  // Two or more make a group; one is a plain pick, with its handles and its own panel.
  function pickMany(ids) {
    if (ids.length < 2) return select(ids[0] || null);
    picks = ids;
    selected = null;
    cropping = false;
    repaint();
  }

  function toggleMember(id) {
    if (!groupable(id)) return;
    const ids = selection();
    pickMany(ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]);
  }

  function toggleCrop() {
    const item = selectedItem();
    if (!item || item.kind !== 'image' || (!cropping && item.lock)) return;
    cropping = !cropping;
    repaint();
  }

  // What was added comes in picked: one item alone, several (a pasted group) as a group.
  function addItems(raws, copied = []) {
    if (canvas.items.length + raws.length > CANVAS_MAX_ITEMS) return void options.status(label('maxItems'), 'error');
    const before = canvas.items.length;
    const made = raws.map(normalizeCanvasItem);
    made.forEach((item, index) => {
      if (item && copied[index]) seeds.set(item, copied[index]);
    });
    canvas.items.push(...made.filter(Boolean));
    const added = canvas.items.length - before;
    if (!added) return void options.status(label('imageRefused'), 'error');
    const ids = Array.from({ length: added }, (_, offset) => `i:${before + offset}`);
    picks = added > 1 ? ids : [];
    selected = added > 1 ? null : ids[0];
    cropping = false;
    commit();
  }
  const addItem = (raw) => addItems([raw]);

  /*
    A new item lands on the card where nothing is yet, nearest the spot it prefers (the middle by
    default): clear of everything if the card has room, else clear of the other added items. A card
    with no room left steps each one down and right, so they still do not land on one another.
  */
  function freeSpot(w, h, prefer) {
    const g = current ? current.g : { cardW: 400, cardH: 100 };
    const want = prefer || { x: Math.round(g.cardW / 2 - w / 2), y: Math.round(g.cardH / 2 - h / 2) };
    const boxes = current ? current.boxes.filter((box) => box.type === 'item' || !UNSTACKED.has(box.key)).map(extentOf) : [];
    const added = current ? current.boxes.filter((box) => box.type === 'item').map(extentOf) : [];
    const spots = [];
    for (let y = 0; y <= Math.max(0, g.cardH - h); y += FREE_SPOT_STEP) {
      for (let x = 0; x <= Math.max(0, g.cardW - w); x += FREE_SPOT_STEP) spots.push({ x, y });
    }
    spots.sort((a, b) => Math.hypot(a.x - want.x, a.y - want.y) - Math.hypot(b.x - want.x, b.y - want.y));
    const clearOf = (spot, others) =>
      others.every((e) => spot.x >= e.right + FREE_SPOT_GAP || spot.x + w <= e.left - FREE_SPOT_GAP || spot.y >= e.bottom + FREE_SPOT_GAP || spot.y + h <= e.top - FREE_SPOT_GAP);
    const found = spots.find((spot) => clearOf(spot, boxes)) || spots.find((spot) => clearOf(spot, added));
    if (found) return { ...found, w, h };
    const step = (canvas.items.length % 5) * 14;
    return { x: want.x + step, y: want.y + step, w, h };
  }

  const ADDERS = {
    text: () => addItem({ kind: 'text', text: label('newText'), size: 16, weight: 700, color: 'text', align: 'center', ...freeSpot(140, 20) }),
    // A badge that says the unlock's rarity, outlined in the tier's colour, in the card's corner.
    rarity: () => {
      const g = current ? current.g : { cardW: 400 };
      addItem({ kind: 'text', text: '{rarity}', size: 15, weight: 700, color: 'accent', align: 'center', radius: 8, pad: 4, stroke: 2, strokeColor: 'accent', ...freeSpot(76, 32, { x: g.cardW - 86, y: 10 }) });
    },
    rect: () => addItem({ kind: 'shape', shape: 'rect', fill: '#ffffff', fillMode: 'accent', o: 0.85, radius: 6, ...freeSpot(80, 36) }),
    ellipse: () => addItem({ kind: 'shape', shape: 'ellipse', fill: '#ffffff', fillMode: 'accent', o: 0.85, ...freeSpot(48, 48) }),
    line: () => addItem({ kind: 'shape', shape: 'line', fill: '#ffffff', o: 0.85, ...freeSpot(120, 2) }),
    icon: () => addItem({ kind: 'icon', icon: 'trophy', fillMode: 'accent', ...freeSpot(40, 40) }),
    image: addImage,
    art: () => addItem({ kind: 'art', pic: 'logo', ...freeSpot(100, 100 / PICTURE_RATIOS.logo) }),
    // Around the card's own edge and behind what it holds, so a press still picks the texts.
    light: () => addItem({ kind: 'shape', shape: 'rect', fillMode: 'none', stroke: 2, strokeColor: 'accent', loop: 'orbit', shadow: 10, shadowStyle: 'glow', shadowColor: 'accent', back: true, ...cardEdge() }),
  };

  function cardEdge() {
    const g = current && current.g;
    if (!g) return { x: 0, y: 0, w: 400, h: 100, radius: 0 };
    const radius = parseFloat(g.doc.defaultView.getComputedStyle(g.card).borderTopLeftRadius) || 0;
    return { x: -g.edgeL, y: -g.edgeT, w: g.outerW, h: g.outerH, radius: Math.round(radius), card: [g.cardW, g.cardH] };
  }

  async function addImage() {
    const picked = await options.importImage();
    if (!picked) return;
    if (picked.refused) return void options.status(picked.message || label('imageRefused'), 'error');
    const ar = picked.width > 0 && picked.height > 0 ? picked.width / picked.height : 1;
    const w = ar >= 1 ? 80 : Math.round(80 * ar);
    const h = ar >= 1 ? Math.round(80 / ar) : 80;
    addItem({ kind: 'image', file: picked.name, fit: { x: 0, y: 0, w, ar }, ...freeSpot(w, h) });
  }

  const isHidden = (key) => Boolean(canvas.hidden && canvas.hidden.includes(key));

  // A part goes back where the preset puts it, and is shown again if it had been removed.
  function homeSelected() {
    if (!selected || !selected.startsWith('p:')) return;
    const key = selected.slice(2);
    delete canvas.move[key];
    if (canvas.hidden) canvas.hidden = canvas.hidden.filter((part) => part !== key);
    commit();
  }

  function dropItem(index) {
    canvas.items.splice(index, 1);
    if (canvas.order) canvas.order = canvas.order.filter((entry) => entry !== index).map((entry) => (Number.isInteger(entry) && entry > index ? entry - 1 : entry));
  }

  /*
    A part of the card cannot be deleted, only hidden: the preset still draws it. A locked item
    holds, deleting included, until it is unlocked. Edited for one state alone, an item another
    state still draws is only switched off in this one.
  */
  function removeSelected() {
    const ids = selection();
    const parts = ids.filter((id) => id.startsWith('p:')).map(entryOf).filter((key) => !isHidden(key));
    const items = ids.filter((id) => id.startsWith('i:')).map(entryOf).filter((index) => canvas.items[index] && !canvas.items[index].lock);
    if (!parts.length && !items.length) return;
    if (parts.length) canvas.hidden = [...(canvas.hidden || []), ...parts];
    // Highest first, so each index still names its item when its turn comes.
    for (const index of items.sort((a, b) => b - a)) {
      const from = sources.get(canvas.items[index]);
      if (alone && from !== undefined && !drawnOnlyIn(layout, from, viewState)) canvas.items[index].off = true;
      else dropItem(index);
    }
    if (items.length) {
      selected = null;
      picks = [];
      cropping = false;
    }
    commit();
  }

  // A copy is a new element to place, so it never comes in locked. It takes what each state changes.
  function looseCopy(item, step) {
    const copy = clone(item);
    delete copy.lock;
    for (const own of [copy, ...Object.values(copy.tiers || {})]) {
      if (typeof own.x === 'number') own.x += step;
      if (typeof own.y === 'number') own.y += step;
    }
    return copy;
  }
  const storedOf = (item) => layout.items[sources.get(item)] || item;
  function addCopies(items, step) {
    const copies = items.map((item) => looseCopy(item, step));
    addItems(copies.map((copy) => canvasItemIn(copy, viewState)), copies);
  }

  function duplicateSelected() {
    const items = selectedItems();
    if (items.length) addCopies(items.map(storedOf), PASTE_STEP_PX);
  }

  // Kept for the editor's lifetime, so elements can go from one preset to another.
  let clipboard = null;
  let pastes = 0;
  function copySelected() {
    const items = selectedItems();
    if (!items.length) return;
    clipboard = clone(items.map(storedOf));
    pastes = 0;
    options.status(label('copied'), 'info');
  }
  function pasteItem() {
    if (!clipboard) return;
    pastes += 1;
    addCopies(clipboard, PASTE_STEP_PX * pastes);
  }

  // How far a box must go so that its outline meets an edge or the middle of `frame`.
  function alignShift(extent, frame, edge) {
    const dx = { left: frame.left - extent.left, center: (frame.left + frame.right - extent.left - extent.right) / 2, right: frame.right - extent.right }[edge];
    const dy = { top: frame.top - extent.top, middle: (frame.top + frame.bottom - extent.top - extent.bottom) / 2, bottom: frame.bottom - extent.bottom }[edge];
    return [dx || 0, dy || 0];
  }

  // On the card, the selection moves as one block; among themselves, each member meets the
  // group's own outline, a locked member included, which holds still and shows where.
  function alignSelected(edge, onCard = true) {
    const boxes = selectionBoxes();
    const free = movable();
    if (!free.length) return;
    if (onCard) {
      const [dx, dy] = alignShift(boundsOf(free), { left: 0, top: 0, right: current.g.cardW, bottom: current.g.cardH }, edge);
      moveBoxes(free, dx, dy);
    } else {
      const frame = boundsOf(boxes);
      for (const box of free) {
        const [dx, dy] = alignShift(extentOf(box), frame, edge);
        setCenter(box, box.cx + dx, box.cy + dy);
      }
    }
    commit();
  }

  // The eye: an item is switched off, a part of the card is removed (and can be put back).
  function toggleShown(box) {
    if (box.type === 'item') {
      const item = canvas.items[box.index];
      if (item.off) delete item.off;
      else item.off = true;
    } else if (isHidden(box.key)) {
      canvas.hidden = canvas.hidden.filter((part) => part !== box.key);
    } else {
      canvas.hidden = [...(canvas.hidden || []), box.key];
    }
    commit();
  }

  function toggleLock(box) {
    const item = canvas.items[box.index];
    if (item.lock) delete item.lock;
    else item.lock = true;
    if (item.lock && box.id === selected) cropping = false;
    commit();
  }

  // One step past the next layer on screen: a part this card hides is not one to step over by hand.
  function reorder(id, step) {
    const order = canvasOrder(canvas);
    const entry = entryOf(id);
    const visible = new Set((current ? current.boxes : unmeasuredBoxes()).map((box) => box.id));
    const shown = order.filter((other) => visible.has(idOf(other)));
    const target = shown[shown.indexOf(entry) + step];
    if (target === undefined) return;
    const rest = order.filter((other) => other !== entry);
    rest.splice(rest.indexOf(target) + (step > 0 ? 1 : 0), 0, entry);
    setOrder(rest);
    commit();
  }

  // To the very bottom or the very top of the stack.
  function sendItem(index, back) {
    const rest = canvasOrder(canvas).filter((entry) => entry !== index);
    setOrder(back ? [index, ...rest] : [...rest, index]);
    commit();
  }

  function nudge(dx, dy) {
    const boxes = movable();
    if (!boxes.length) return;
    const shift = current ? groupShift(groupRoom(current.g, boxes), dx, dy) : { dx, dy };
    moveBoxes(boxes, shift.dx, shift.dy);
    write();
    commit();
  }

  // Every state at once, whichever is edited.
  function resetAll() {
    layout = normalizeCanvas(null);
    project();
    selected = null;
    cropping = false;
    commit();
  }

  /* ---------- panels ---------- */

  function propRow(key, control) {
    const row = el('label', 'pd-cv-prop');
    row.append(el('span', '', label(key)), control);
    return row;
  }

  function groupRow(key, control) {
    const row = el('div', 'pd-cv-prop');
    const name = el('span', '', label(key));
    name.id = `pd-cv-row-${key.replace(/\W+/g, '-')}`;
    control.setAttribute('aria-labelledby', name.id);
    row.append(name, control);
    return row;
  }

  // One number with the letter of its axis in front, for the rows that hold two.
  function axisControl(letter, value, min, max, apply) {
    const cell = el('span', 'pd-cv-axis');
    // A drag places to a tenth of a pixel; the field shows whole pixels, as it steps.
    const control = numberControl(Math.round(value), min, max, 1, apply);
    control.setAttribute('aria-label', letter);
    cell.append(el('b', '', letter), control);
    return cell;
  }

  // Every control edits live and settles one history step when the browser says it is done.
  // `rebuild`: the choice changes which rows the panel shows, so it is drawn again around it.
  function bind(control, apply, { rebuild = false } = {}) {
    control.addEventListener('input', () => {
      apply(control);
      write();
    });
    control.addEventListener('change', () => {
      apply(control);
      commit();
      if (rebuild) renderProps(true);
    });
    return control;
  }

  function numberControl(value, min, max, step, apply) {
    const control = el('input');
    Object.assign(control, { type: 'number', min, max, step, value });
    bind(control, (node) => {
      const number = parseFloat(node.value);
      if (Number.isFinite(number)) apply(clamp(number, min, max));
    });
    // Once settled, the field shows what was applied rather than the out-of-range number typed.
    control.addEventListener('change', () => {
      const number = parseFloat(control.value);
      if (Number.isFinite(number)) control.value = String(clamp(number, min, max));
    });
    return control;
  }

  function selectControl(choices, value, apply, bindOptions) {
    const control = el('select');
    for (const [key, text] of choices) control.appendChild(Object.assign(el('option', '', text), { value: String(key) }));
    control.value = String(value);
    return bind(control, (node) => apply(node.value), bindOptions);
  }

  // Icon buttons for a short list of values; each click is one history step.
  function segmentControl(choices, value, apply) {
    const group = el('span', 'pd-cv-seg');
    group.setAttribute('role', 'group');
    for (const [key, iconName, text] of choices) {
      const button = el('button');
      button.type = 'button';
      button.title = text;
      button.setAttribute('aria-label', text);
      button.setAttribute('aria-pressed', String(key === value));
      button.appendChild(icon(iconName));
      button.addEventListener('click', (event) => {
        event.preventDefault();
        apply(key);
        commit();
      });
      group.appendChild(button);
    }
    return group;
  }

  function colorControl(value, apply) {
    const control = el('input');
    Object.assign(control, { type: 'color', value: /^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff' });
    control.setAttribute('list', swatches.id);
    return bind(control, (node) => apply(node.value));
  }

  // A colour that can follow something else: `named` lists those as [value, label key], and the
  // picker beside them only shows for a colour of the user's own.
  function colorChoice(value, named, apply) {
    const own = !named.some(([key]) => key === value);
    const custom = colorControl(own ? value : '#ffffff', (hex) => apply(hex));
    custom.hidden = !own;
    const choices = [...named.map(([key, text]) => [key, label(text)]), ['custom', label('prop.colorCustom')]];
    const mode = selectControl(choices, own ? 'custom' : value, (picked) => {
      custom.hidden = picked !== 'custom';
      apply(picked === 'custom' ? custom.value : picked);
    });
    return pair(mode, custom);
  }

  function switchControl(on, apply, opts) {
    const control = el('input', 'pd-cv-switch');
    Object.assign(control, { type: 'checkbox', checked: Boolean(on) });
    control.setAttribute('role', 'switch');
    return bind(control, (node) => apply(node.checked), opts);
  }

  // A field at its default is left out, so the layout keeps one spelling of it.
  function setOrDrop(item, key, value, fallback) {
    if (value === fallback) delete item[key];
    else item[key] = value;
  }

  // The panel shows more rows once a number leaves zero (a stroke, a shadow), and fewer when it
  // comes back: drawn again only then, so typing a width keeps the caret.
  function rebuildAcrossZero(control, valueNow) {
    const was = valueNow() > 0;
    control.addEventListener('change', () => {
      if (valueNow() > 0 !== was) renderProps(true);
    });
    return control;
  }

  function actionButton(key, iconName, onClick, on = false) {
    const button = el('button', `pd-cv-btn${on ? ' is-on' : ''}`);
    button.type = 'button';
    button.append(icon(iconName), document.createTextNode(` ${label(key)}`));
    button.addEventListener('click', onClick);
    return button;
  }

  // The card's own Alignment and Font menus already name these values in the user's language.
  function menuName(menu, value) {
    const option = root.querySelector(`#${menu} option[value="${value}"]`);
    return (option && option.textContent) || value;
  }
  const fontChoices = () => [
    ['card', label('prop.fontCard')],
    ...[...root.querySelectorAll('#pd-fontFamily option')].map((option) => [option.value, option.textContent]),
  ];

  // The imported fonts are the ones the card's own font-file menu lists, its "none" entry first.
  function fontFileControl(item) {
    const choices = [...root.querySelectorAll('#pd-fontFile option')].map((option) => [option.value, option.textContent]);
    if (item.fontFile && !choices.some(([value]) => value === item.fontFile)) choices.push([item.fontFile, item.fontFile]);
    const cell = el('span', 'pd-cv-pair');
    const importButton = el('button', 'pd-cv-btn');
    importButton.type = 'button';
    const importLabel = label('act.importFont');
    importButton.title = importLabel;
    importButton.setAttribute('aria-label', importLabel);
    importButton.appendChild(icon('fa-folder-open'));
    importButton.addEventListener('click', async () => {
      const picked = await options.importFont();
      if (!picked) return;
      item.fontFile = picked.name;
      commit();
    });
    cell.append(selectControl(choices, item.fontFile, (v) => (item.fontFile = v)), importButton);
    return cell;
  }

  // `item` is an added text, or a card line seen through partStyle(); only the first has words to edit.
  function textRows(item, withText = true) {
    const text = el('input');
    Object.assign(text, { type: 'text', value: item.text, maxLength: 160 });
    text.dataset.prop = 'text';
    bind(text, (node) => (item.text = node.value || ' '));
    const colorCell = colorChoice(item.color, [['accent', 'prop.colorAccent'], ['text', 'prop.colorText']], (value) => (item.color = value));
    const upper = switchControl(item.upper, (on) => (item.upper = on));
    const align = segmentControl(
      ['left', 'center', 'right'].map((a) => [a, `fa-align-${a}`, menuName('pd-align', a)]),
      item.align,
      (v) => (item.align = v)
    );
    return {
      text: [
        withText ? propRow('prop.text', text) : null,
        withText ? tokenRow(text, item) : null,
        propRow('prop.font', selectControl(fontChoices(), item.font, (v) => (item.font = v))),
        propRow('prop.fontFile', fontFileControl(item)),
        propRow('prop.size', numberControl(item.size, TEXT_SIZE[0], TEXT_SIZE[1], 1, (v) => (item.size = v))),
        propRow('prop.weight', selectControl(WEIGHTS.map((w) => [w, String(w)]), item.weight, (v) => (item.weight = Number(v)))),
        propRow('prop.align', align),
        propRow('prop.upper', upper),
      ].filter(Boolean),
      // A card line keeps the preset's own shadow; only an added text gets one of its own.
      look: [propRow('prop.color', colorCell), ...(withText ? shadowRows(item, false) : [])],
    };
  }

  // Puts a word of the popup where the caret is, written the way the engine reads it.
  function tokenRow(field, item) {
    const group = el('span', 'pd-cv-tokens');
    group.setAttribute('role', 'group');
    for (const token of CANVAS_TOKENS) {
      const button = el('button', '', label(`token.${token}`));
      button.type = 'button';
      button.title = label('prop.insertHint');
      // The text field keeps its caret, so the word lands where the user was typing.
      button.addEventListener('mousedown', (event) => event.preventDefault());
      button.addEventListener('click', (event) => {
        event.preventDefault();
        const start = field.selectionStart ?? field.value.length;
        const end = field.selectionEnd ?? start;
        const word = `{${token}}`;
        const value = `${field.value.slice(0, start)}${word}${field.value.slice(end)}`;
        if (value.length > field.maxLength) return;
        field.value = value;
        field.setSelectionRange(start + word.length, start + word.length);
        item.text = value;
        commit();
      });
      group.appendChild(button);
    }
    return groupRow('prop.insert', group);
  }

  function shapeName(shape) {
    const adder = root.querySelector(`[data-cv-add="${shape}"] span`);
    return (adder && adder.textContent) || label(`shape.${shape}`);
  }

  function pair(...cells) {
    const cell = el('span', 'pd-cv-pair');
    cell.append(...cells);
    return cell;
  }

  /*
    What fills a shape, an icon or the box behind a text: a colour, a gradient, the colour of the
    popup's tier, or one tier's. `unset` is the choice stored as nothing: no box behind a text, and
    on a card line "as the card", which keeps the preset's own.
  */
  function paintRows(item, { none = false, card = false, unset, key = 'prop.fill' } = {}) {
    const modes = card ? [['card', label('prop.fontCard')]] : [];
    modes.push(['solid', label('fill.solid')], ['gradient', label('fill.gradient')], ['radial', label('fill.radial')], ['accent', label('fill.state')]);
    for (const tier of CANVAS_TIER_FILLS) modes.push([tier, label(`fill.${tier}`)]);
    if (none) modes.push(['none', label('fill.none')]);
    const mode = item.fillMode || unset;
    const pick = (v) => {
      setOrDrop(item, 'fillMode', v, unset);
      if (key === 'prop.back' && ['solid', 'gradient', 'radial'].includes(v) && !item.fill) item.fill = backFill(item);
    };
    const rows = [propRow(key, selectControl(modes, mode, pick, { rebuild: true }))];
    const fill = item.fill || '#ffffff';
    if (mode === 'solid') rows.push(propRow('prop.color', colorControl(fill, (hex) => (item.fill = hex))));
    if (mode === 'gradient' || mode === 'radial') {
      rows.push(propRow('prop.gradient', pair(colorControl(fill, (hex) => (item.fill = hex)), colorControl(item.fill2 || '#4aa3ff', (hex) => (item.fill2 = hex)))));
    }
    // A radial gradient spreads from the middle, so it has no direction to set.
    if (mode === 'gradient') rows.push(propRow('prop.angle', numberControl(item.angle ?? 135, 0, 360, 5, (v) => (item.angle = v))));
    return rows;
  }

  // A box behind a text starts in the tone opposite to its words, rather than white under white.
  function backFill(item) {
    const named = { accent: '#pd-accent', text: '#pd-text' };
    const own = /^#[0-9a-f]{6}$/i.test(item.color || '') ? item.color : null;
    const control = own ? null : root.querySelector(named[item.color] || '#pd-text');
    const n = parseInt((own || (control && control.value) || '#ffffff').slice(1), 16);
    const light = 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255) > 140;
    return light ? '#1b1f2a' : '#ffffff';
  }

  // Round corners, room inside and an outline, round a text's box or a card line (a bar's track).
  function boxRows(target, { bar = false } = {}) {
    const rows = [propRow('prop.radius', numberControl(target.radius ?? 0, 0, 200, 1, (v) => (target.radius = v)))];
    if (!bar) rows.push(propRow('prop.pad', numberControl(target.pad ?? 0, 0, 40, 1, (v) => (target.pad = v))));
    const stroke = rebuildAcrossZero(numberControl(target.stroke || 0, 0, 20, 1, (v) => setOrDrop(target, 'stroke', v, 0)), () => target.stroke || 0);
    rows.push(propRow('prop.stroke', stroke));
    if (target.stroke) rows.push(propRow('prop.strokeColor', colorChoice(target.strokeColor || '#ffffff', [['accent', 'fill.state']], (value) => (target.strokeColor = value))));
    return rows;
  }

  // A card line's words, its own token standing for what the popup says there.
  function wordsRows(look, key) {
    const own = `{${key}}`;
    const field = el('input');
    Object.assign(field, { type: 'text', value: look.text || own, maxLength: 160 });
    field.dataset.prop = 'text';
    bind(field, (node) => setOrDrop(look, 'text', node.value.trim() ? node.value : own, own));
    return [propRow('prop.text', field), tokenRow(field, look)];
  }

  // What a card line takes besides its text: a box behind it (on the progress bar, the bar's own
  // fill, track and thickness), an opacity and a shadow.
  function lineLookRows(look, bar) {
    const rows = paintRows(look, { none: !bar, card: true, unset: 'card', key: bar ? 'prop.fill' : 'prop.back' });
    if (bar) {
      rows.push(propRow('prop.track', colorControl(look.track || '#000000', (hex) => (look.track = hex))));
      rows.push(propRow('prop.thickness', numberControl(look.h, CANVAS_PROGRESS_HEIGHT[0], CANVAS_PROGRESS_HEIGHT[1], 1, (v) => (look.h = v))));
    }
    rows.push(...boxRows(look, { bar }));
    rows.push(propRow('prop.opacity', numberControl(Math.round((look.o ?? 1) * 100), 0, 100, 5, (v) => setOrDrop(look, 'o', v / 100, 1))));
    return [...rows, ...shadowRows(look, false)];
  }

  // Picked by name, so "no shadow" is a choice rather than a size of 0. A glow is seen at once, lit
  // in the tier's colour: a black glow reads as a smudge.
  function setShadow(item, kind) {
    if (kind === 'none') {
      item.shadow = 0;
      delete item.shadowStyle;
      delete item.shadowColor;
      delete item.shadowAngle;
      delete item.shadowDistance;
      return;
    }
    setOrDrop(item, 'shadowStyle', kind, 'drop');
    // A glow has no direction, and stops at the size it always had.
    if (kind === 'glow') {
      delete item.shadowAngle;
      delete item.shadowDistance;
      item.shadow = Math.min(item.shadow || 0, CANVAS_GLOW_MAX);
    }
    if (!item.shadow) item.shadow = SHADOW_START[kind];
    if (kind === 'glow' && !item.shadowColor) item.shadowColor = 'accent';
  }

  // A drop shadow or a glow, in black, in the colour of the popup's tier or in any colour.
  function shadowRows(item, withBlur) {
    // The blur softens the element itself, so it comes first and the shadow's rows stay together.
    const rows = withBlur ? [propRow('prop.blur', numberControl(item.blur, 0, 20, 1, (v) => (item.blur = v)))] : [];
    const kind = item.shadow ? item.shadowStyle || 'drop' : 'none';
    const choices = ['none', 'drop', 'glow'].map((name) => [name, label(`shadow.${name}`)]);
    rows.push(propRow('prop.shadow', selectControl(choices, kind, (value) => setShadow(item, value), { rebuild: true })));
    if (!item.shadow) return rows;
    const isGlow = kind === 'glow';
    const size = rebuildAcrossZero(numberControl(item.shadow, 0, isGlow ? CANVAS_GLOW_MAX : CANVAS_SHADOW_MAX, 1, (v) => (item.shadow = v)), () => item.shadow || 0);
    const color = colorChoice(item.shadowColor || 'black', [['black', 'shadow.black'], ['accent', 'fill.state']], (value) => setOrDrop(item, 'shadowColor', value, 'black'));
    rows.push(propRow('prop.shadowSize', size));
    if (!isGlow) {
      // Straight down by a third of the size is what a shadow has always done, until one is set.
      const angle = numberControl(item.shadowAngle ?? CANVAS_SHADOW_ANGLE, 0, 360, 15, (v) => setOrDrop(item, 'shadowAngle', v, CANVAS_SHADOW_ANGLE));
      const distance = numberControl(item.shadowDistance ?? Math.round(item.shadow / 3), 0, CANVAS_SHADOW_DISTANCE_MAX, 1, (v) => (item.shadowDistance = v));
      rows.push(propRow('prop.shadowAngle', angle), propRow('prop.shadowDistance', distance));
    }
    rows.push(propRow('prop.shadowColor', color));
    return rows;
  }

  // The settings one shape has of its own: a star's points, an arrow's head, a triangle's top.
  const shapeSettingRows = (item, shape) =>
    Object.entries(CANVAS_SHAPE_SETTINGS[shape] || {}).map(([key, [min, max, fallback]]) =>
      propRow(`prop.${key}`, numberControl(item[key] ?? fallback, min, max, 1, (v) => setOrDrop(item, key, v, fallback)))
    );

  // Another shape keeps none of the last one's settings, so the layout holds only what it draws.
  // A picture's plain rectangle is no shape at all.
  function setShape(item, shape) {
    for (const key of Object.keys(CANVAS_SHAPE_SETTINGS[item.shape] || {})) delete item[key];
    const polygon = CANVAS_POLYGON_SHAPES.includes(shape);
    if (!polygon) delete item.round;
    // A plain shape looks the same mirrored, and the panel no longer offers to undo it.
    if (item.kind === 'shape' && !polygon) {
      delete item.flipX;
      delete item.flipY;
    }
    if (shape) item.shape = shape;
    else delete item.shape;
  }

  function dashControl(item) {
    return selectControl(CANVAS_DASHES.map((dash) => [dash, label(`dash.${dash}`)]), item.dash || 'solid', (v) => setOrDrop(item, 'dash', v, 'solid'));
  }

  // Mirrors the item; a shape that is the same both ways round has nothing to mirror.
  function flipRow(item) {
    const group = el('span', 'pd-cv-seg');
    group.setAttribute('role', 'group');
    for (const [key, axis] of [['flipX', 'x'], ['flipY', 'y']]) {
      const button = el('button');
      button.type = 'button';
      button.title = label(`flip.${axis}`);
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(Boolean(item[key])));
      button.appendChild(flipGlyph(axis));
      button.addEventListener('click', (event) => {
        event.preventDefault();
        setOrDrop(item, key, !item[key], false);
        commit();
      });
      group.appendChild(button);
    }
    return groupRow('prop.flip', group);
  }

  // How round the corners are: a rectangle's in pixels, a polygon's as a share of its size.
  function cornerRow(item) {
    if (item.shape === 'rect') return propRow('prop.radius', numberControl(item.radius, 0, 200, 1, (v) => (item.radius = v)));
    if (!CANVAS_POLYGON_SHAPES.includes(item.shape)) return null;
    return propRow('prop.radius', numberControl(item.round || 0, 0, 100, 1, (v) => setOrDrop(item, 'round', v, 0)));
  }

  function shapeRows(item) {
    const rows = [
      propRow('prop.shape', selectControl(CANVAS_SHAPES.map((shape) => [shape, shapeName(shape)]), item.shape, (v) => setShape(item, v), { rebuild: true })),
    ];
    if (isLine(item)) {
      rows.push(propRow('prop.color', colorControl(item.fill, (hex) => (item.fill = hex))), propRow('prop.dash', dashControl(item)));
      return rows;
    }
    // See-through: only the outline counts. A bundled preset's engine cannot cut its card.
    if (!isLayer()) rows.push(propRow('prop.cut', switchControl(item.cut, (on) => setOrDrop(item, 'cut', on, false), { rebuild: true })));
    if (item.cut) {
      rows.push(...shapeSettingRows(item, item.shape), cornerRow(item));
      if (CANVAS_POLYGON_SHAPES.includes(item.shape)) rows.push(flipRow(item));
      rows.push(el('p', 'pd-cv-note', label('cutHint')));
      return rows.filter(Boolean);
    }
    rows.push(...shapeSettingRows(item, item.shape), cornerRow(item), ...paintRows(item, { none: true }));
    const stroke = rebuildAcrossZero(numberControl(item.stroke, 0, 20, 1, (v) => (item.stroke = v)), () => item.stroke);
    rows.push(propRow('prop.stroke', stroke));
    if (item.stroke) {
      rows.push(propRow('prop.strokeColor', colorChoice(item.strokeColor, [['accent', 'fill.state']], (value) => (item.strokeColor = value))), propRow('prop.dash', dashControl(item)));
    }
    if (CANVAS_POLYGON_SHAPES.includes(item.shape)) rows.push(flipRow(item));
    rows.push(...shadowRows(item, true));
    return rows.filter(Boolean);
  }

  // One of the game's own pictures. Another one has another shape: the box takes it, at the same height.
  function artRows(item) {
    const choices = CANVAS_PICTURES.map((pic) => [pic, label(`pic.${pic}`)]);
    const pick = (pic) => {
      item.pic = pic;
      item.w = round1(item.h * PICTURE_RATIOS[pic]);
    };
    return [propRow('prop.pic', selectControl(choices, item.pic, pick, { rebuild: true })), ...pictureShapeRows(item), flipRow(item), ...shadowRows(item, true)];
  }

  function imageRows(item) {
    const rows = [...pictureShapeRows(item), flipRow(item)];
    // An animated picture plays from where it is; this starts it over each time the popup shows.
    if (ANIMATED_IMAGE_RE.test(item.file)) rows.push(propRow('prop.replay', switchControl(item.replay, (on) => setOrDrop(item, 'replay', on, false))));
    return rows;
  }

  // A picture can be cut to any shape but a line, with that shape's own settings.
  function pictureShapeRows(item) {
    const shape = item.shape || 'rect';
    const choices = CANVAS_MASK_SHAPES.map((name) => [name, shapeName(name)]);
    const rows = [propRow('prop.shape', selectControl(choices, shape, (v) => setShape(item, v === 'rect' ? undefined : v), { rebuild: true }))];
    rows.push(...shapeSettingRows(item, shape));
    if (shape !== 'ellipse') rows.push(propRow('prop.radius', numberControl(item.radius, 0, 50, 1, (v) => (item.radius = v))));
    return rows;
  }

  function iconRows(item) {
    const grid = el('span', 'pd-cv-icons');
    grid.setAttribute('role', 'group');
    for (const name of Object.keys(CANVAS_ICONS)) {
      const button = el('button');
      button.type = 'button';
      button.title = label(`icon.${name}`);
      button.setAttribute('aria-label', button.title);
      button.setAttribute('aria-pressed', String(item.icon === name));
      const glyph = el('span');
      glyph.style.maskImage = canvasIconMask(name);
      button.appendChild(glyph);
      button.addEventListener('click', (event) => {
        event.preventDefault();
        item.icon = name;
        commit();
      });
      grid.appendChild(button);
    }
    return [groupRow('prop.icon', grid), ...paintRows(item), flipRow(item), ...shadowRows(item, true)];
  }

  const stateName = (state) => {
    const button = root.querySelector(`#pd-state [data-state="${STATE_BUTTONS[state] || state}"]`);
    return (button && button.textContent) || state;
  };

  // The layer's eye, as a setting like the others: for every state, or for the shown one alone.
  const visibleRow = (item) => propRow('prop.visible', switchControl(!item.off, (on) => setOrDrop(item, 'off', !on, false)));

  /*
    Where an edit goes: to what every state shares, or to the shown state alone. A state that has
    its own values for the selection says so, with the way back to the shared look.
  */
  function tierBar(box) {
    const name = stateName(viewState);
    const bar = el('div', 'pd-cv-tier');
    const choice = el('span', 'pd-cv-tier-choice');
    choice.setAttribute('role', 'group');
    choice.setAttribute('aria-label', label('tier.edit'));
    for (const [only, text] of [[false, label('tier.all')], [true, label('tier.only').replace('{tier}', name)]]) {
      const button = el('button', '', text);
      button.type = 'button';
      button.setAttribute('aria-pressed', String(alone === only));
      button.addEventListener('click', (event) => {
        event.preventDefault();
        alone = only;
        renderProps(true);
      });
      choice.appendChild(button);
    }
    bar.append(el('span', 'pd-cv-tier-label', label('tier.edit')), choice);
    const owns = box && (box.type === 'item' ? itemOwns(layout, sources.get(canvas.items[box.index]), viewState) : partOwns(layout, box.key, viewState));
    if (owns) {
      const note = el('p', 'pd-cv-tier-note', label('tier.changed').replace('{tier}', name));
      note.appendChild(actionButton('tier.reset', 'fa-undo', () => resetToShared(box)));
      bar.appendChild(note);
    }
    return bar;
  }

  function resetToShared(box) {
    layout = box.type === 'item' ? resetItem(layout, sources.get(canvas.items[box.index]), viewState) : resetPart(layout, box.key, viewState);
    project();
    commit();
  }

  function alignRow(onCard = true) {
    const group = el('span', 'pd-cv-seg pd-cv-align');
    group.setAttribute('role', 'group');
    for (const edge of Object.keys(ALIGN_GLYPHS)) {
      const button = el('button');
      button.type = 'button';
      button.title = label(`align.${edge}`);
      button.setAttribute('aria-label', button.title);
      button.appendChild(alignGlyph(edge));
      button.addEventListener('click', (event) => {
        event.preventDefault();
        alignSelected(edge, onCard);
      });
      group.appendChild(button);
    }
    return groupRow(onCard ? 'prop.alignCard' : 'prop.alignGroup', group);
  }

  // A picture keeps its proportions and its crop when its width is typed. Scaled from the size the
  // panel opened with, so each keystroke starts over instead of compounding the last one's rounding.
  function scaleImage(item, w, base) {
    const factor = w / base.w;
    item.h = round1(base.h * factor);
    item.fit = { ...base.fit, x: base.fit.x * factor, y: base.fit.y * factor, w: base.fit.w * factor };
    item.w = w;
    clampFit(item);
  }

  function sizeRows(item) {
    const g = current && current.g;
    // The bounds a drag keeps to, so a typed position never sends the item off the stage.
    const xMax = g ? Math.round(g.cardW + CANVAS_EDIT_ROOM.x) : 1200;
    const yMax = g ? Math.round(g.cardH + CANVAS_EDIT_ROOM.y) : 800;
    const w = label('axis.w');
    const h = label('axis.h');
    const rows = [
      propRow('prop.position', pair(axisControl('X', item.x, -CANVAS_EDIT_ROOM.x, xMax, (v) => (item.x = v)), axisControl('Y', item.y, -CANVAS_EDIT_ROOM.y, yMax, (v) => (item.y = v)))),
    ];
    // A text's own size is its letters ("Size" above); this is how wide its box is.
    if (item.kind === 'text') rows.push(propRow('prop.boxWidth', axisControl(w, item.w, 16, 1200, (v) => (item.w = v))));
    else if (item.kind === 'image') {
      const base = { w: item.w, h: item.h, fit: { ...item.fit } };
      rows.push(propRow('prop.dims', axisControl(w, item.w, 4, 1200, (v) => scaleImage(item, v, base))));
    } else {
      const minH = isLine(item) ? 1 : 4;
      const drawn = () => (g ? canvasItemOn(item, g.cardW, g.cardH) : item);
      const resize = (size) => sizeItem(g, item, size.w ?? drawn().w, size.h ?? drawn().h);
      rows.push(propRow('prop.dims', pair(axisControl(w, drawn().w, 4, 1200, (v) => resize({ w: v })), axisControl(h, drawn().h, minH, 800, (v) => resize({ h: v })))));
    }
    return rows;
  }

  // Shown unless its own data-shown-for says otherwise, read off the controls rather than the
  // `hidden` the designer sets later, so the panel never lags one change behind.
  function fieldShown(field) {
    if (field.hidden && !field.dataset.shownFor) return false;
    if (root.classList.contains('is-layered') && !field.dataset.layerSection) return false;
    if (!field.dataset.shownFor) return true;
    const [key, allowed] = field.dataset.shownFor.split(':');
    const control = root.querySelector(`#pd-${key}`);
    return Boolean(control) && String(allowed).split(',').includes(control.value);
  }

  // One of the designer's own controls, mirrored: edits go through it, so history and saving see them.
  function proxyRow(key) {
    const field = controls.querySelector(`.pd-field[data-key="${key}"]`);
    const real = field && field.querySelector('input, select');
    if (!real || !fieldShown(field)) return null;
    const name = field.querySelector('[data-lang]');
    let control;
    if (real.tagName === 'SELECT') {
      control = el('select');
      for (const option of real.options) control.appendChild(Object.assign(el('option', '', option.textContent), { value: option.value }));
    } else {
      control = el('input');
      Object.assign(control, { type: real.type === 'range' ? 'number' : real.type, min: real.min, max: real.max, step: real.step });
    }
    if (control.type === 'checkbox') control.checked = real.checked;
    else control.value = real.value;
    const pass = (type) => {
      if (control.type === 'checkbox') real.checked = control.checked;
      else if (control.value === '' && real.type === 'range') return;
      else real.value = control.value;
      real.dispatchEvent(new Event(type, { bubbles: true }));
    };
    control.addEventListener('input', () => pass('input'));
    control.addEventListener('change', () => {
      pass('change');
      // The real control has the last word: a slider keeps its value inside its own range.
      if (control.type !== 'checkbox') control.value = real.value;
      if (control.tagName === 'SELECT') renderProps(true);
    });
    const row = el('label', 'pd-cv-prop');
    row.dataset.key = key;
    row.append(el('span', '', name ? name.textContent : key), control);
    return row;
  }

  // Rows by section: what the item says, how it looks, where it sits.
  function itemRows(item) {
    const { text = [], look = [] } = item.kind === 'text' ? textRows(item) : {};
    // A text can sit in a box of its own: a badge, a label, a tag.
    if (item.kind === 'text') look.push(...paintRows(item, { none: true, unset: 'none', key: 'prop.back' }), ...boxRows(item));
    if (item.kind === 'shape') look.push(...shapeRows(item));
    if (item.kind === 'icon') look.push(...iconRows(item));
    if (item.kind === 'image') look.push(...imageRows(item));
    if (item.kind === 'art') look.push(...artRows(item));
    // A see-through shape paints nothing and holds still: the cut is made once the card is in.
    if (!item.cut) look.push(propRow('prop.opacity', numberControl(Math.round(item.o * 100), 0, 100, 5, (v) => (item.o = v / 100))));
    const where = item.lock ? [] : [...sizeRows(item), propRow('prop.rotation', numberControl(item.r, -180, 180, 1, (v) => (item.r = v))), alignRow()];
    return { text, look, motion: item.cut ? null : motionRows(`i:${canvas.items.indexOf(item)}`, item), place: [...where, visibleRow(item)] };
  }

  // How an element comes in, counted from the card's own start, then how an item keeps moving; the
  // layout editor itself holds still.
  function motionRows(id, item = null) {
    const timing = timingOf(id);
    const enter = timing.get('enter');
    const choices = entranceChoices(item || { part: id.slice(2) });
    const rows = [propRow('prop.entrance', selectControl(choices, enter || 'none', (value) => retime(timing, { enter: value }), { rebuild: true }))];
    if (enter) {
      rows.push(propRow('prop.delay', numberControl(timing.get('delay') || 0, 0, CANVAS_MAX_DELAY_MS, 50, (value) => retime(timing, { delay: value }))));
      const length = numberControl(canvasEnterMs(enter, timing.get('dur')), CANVAS_DURATION_MS[0], CANVAS_DURATION_MS[1], 50, (value) => retime(timing, { dur: value }));
      rows.push(propRow('prop.duration', length));
    }
    if (item) {
      const loops = canvasLoops(item).map((name) => [name, label(`loop.${name}`)]);
      rows.push(propRow('prop.loop', selectControl(loops, item.loop || 'none', (v) => setOrDrop(item, 'loop', v, 'none'), { rebuild: true })));
      if (item.loop) {
        const [min, max, usual] = CANVAS_LOOP_SPEED;
        rows.push(propRow('prop.speed', numberControl(item.speed ?? usual, min, max, 25, (v) => setOrDrop(item, 'speed', v, usual))));
      }
    }
    // The card holds still while it is edited, so say where the movement can be seen.
    if (enter || (item && item.loop)) rows.push(el('p', 'pd-cv-note', label('motionHint')));
    return rows;
  }

  /* ---------- timing ---------- */

  // The effects an element may take, by name. On the progress bar a count also fills the bar.
  const entranceChoices = (target) =>
    canvasEntrances(target).map((name) => [name, label(target.part === 'progress' && name === 'count' ? 'enter.countFill' : `enter.${name}`)]);

  // Where an element's entrance is kept: on the item itself, or under the part's name in `motion`.
  function timingOf(id) {
    if (id.startsWith('i:')) {
      const item = canvas.items[Number(id.slice(2))];
      return { get: (field) => item[field], put: (field, value) => setOrDrop(item, field, value, undefined) };
    }
    const key = id.slice(2);
    const own = () => (canvas.motion && canvas.motion[key]) || {};
    return {
      get: (field) => own()[field],
      put: (field, value) => {
        const next = { ...own() };
        setOrDrop(next, field, value, undefined);
        const motion = { ...canvas.motion };
        setOrDrop(motion, key, next.enter ? next : undefined, undefined);
        setOrDrop(canvas, 'motion', Object.keys(motion).length ? motion : undefined, undefined);
      },
    };
  }

  // The effect first, so a start or a length lands on the effect it is for; a length that is the
  // effect's own is left out.
  function retime(timing, { enter, delay, dur }) {
    if (enter === 'none') {
      for (const field of ['enter', 'delay', 'dur']) timing.put(field, undefined);
      return;
    }
    if (enter !== undefined) timing.put('enter', enter);
    if (delay !== undefined) timing.put('delay', delay || undefined);
    if (dur !== undefined) timing.put('dur', dur === canvasEnterMs(timing.get('enter')) ? undefined : dur);
  }

  // The card's own entrance is the designer's: its controls move, so the readouts, undo and saving
  // see the change.
  function cardTiming({ enter, dur }, done) {
    const control = root.querySelector(enter !== undefined ? '#pd-animIn' : '#pd-animInMs');
    control.value = String(enter !== undefined ? enter : dur);
    control.dispatchEvent(new Event(done ? 'change' : 'input', { bubbles: true }));
  }

  function setTiming(id, patch, done) {
    if (id === CARD_ID) return cardTiming(patch, done);
    retime(timingOf(id), patch);
    if (done) commit();
    else write();
  }

  // The card's entrance as its stylesheet times it, read the way the engine reads it.
  function cardEntranceMs() {
    const raw = current ? current.g.doc.defaultView.getComputedStyle(current.g.card).getPropertyValue('--ach-in').trim() : '';
    const value = parseFloat(raw);
    if (!Number.isFinite(value)) return CARD_ENTRANCE_MS;
    return raw.includes('ms') ? value : value * 1000;
  }

  // Over a bundled preset the card comes in as its own stylesheet says, which nothing here edits.
  function cardTimelineRow() {
    const base = { id: CARD_ID, name: label('card'), icon: 'fa-id-card', card: true, delay: 0, maxDelay: 0 };
    if (options.isLayer()) return { ...base, enter: 'own', dur: cardEntranceMs(), fixed: true, effect: label('tl.cardFixed') };
    const effect = root.querySelector('#pd-animIn');
    const length = root.querySelector('#pd-animInMs');
    const choices = [...effect.options].map((option) => [option.value, option.textContent]);
    return { ...base, enter: effect.value, dur: Number(length.value), min: Number(length.min), max: Number(length.max), step: Number(length.step) || TIME_STEP_MS, choices };
  }

  function entranceRow(box, item) {
    const timing = timingOf(box.id);
    const enter = timing.get('enter') || 'none';
    return {
      id: box.id,
      name: boxName(box),
      icon: iconFor(box),
      enter,
      delay: timing.get('delay') || 0,
      dur: canvasEnterMs(enter, timing.get('dur')),
      min: CANVAS_DURATION_MS[0],
      max: CANVAS_DURATION_MS[1],
      step: TIME_STEP_MS,
      maxDelay: CANVAS_MAX_DELAY_MS,
      choices: entranceChoices(item || { part: box.key }),
      loop: item && item.loop ? label(`loop.${item.loop}`) : '',
    };
  }

  // The card, then every element that can come in on its own, in the order the layers list them.
  function timelineRows() {
    if (!current) return [];
    const rows = [cardTimelineRow()];
    for (const box of current.boxes.toReversed()) {
      const item = box.type === 'item' ? canvas.items[box.index] : null;
      if (item ? item.cut || item.off : !CANVAS_MOTION_PARTS.includes(box.key)) continue;
      rows.push(entranceRow(box, item));
    }
    return rows;
  }

  function itemActions(item) {
    const actions = [
      // Named for what it does: an element behind the card is brought forward, and the other way round.
      actionButton(item.back ? 'act.front' : 'act.back', item.back ? 'fa-level-up-alt' : 'fa-level-down-alt', () => sendItem(canvas.items.indexOf(item), !item.back)),
    ];
    // Locked: nothing that changes it, and the way out where the delete button was.
    if (item.lock) {
      const box = { index: canvas.items.indexOf(item), id: selected };
      actions.push(actionButton('act.duplicate', 'fa-clone', duplicateSelected), actionButton('act.unlock', 'fa-lock-open', () => toggleLock(box)));
      return actions;
    }
    if (item.kind === 'image') actions.push(actionButton(cropping ? 'act.cropDone' : 'act.crop', 'fa-crop-alt', toggleCrop, cropping));
    actions.push(actionButton('act.duplicate', 'fa-clone', duplicateSelected), actionButton('act.delete', 'fa-trash-alt', removeSelected));
    return actions;
  }

  // What a line looks like before the user restyles it, read off the preview.
  function partLook(key) {
    const g = current && current.g;
    const node = g && g.card.querySelector(CANVAS_STYLE_SELECTORS[key]);
    const look = { color: 'text', font: 'card', fontFile: '', size: 16, weight: 400, align: 'left', upper: false };
    if (key === 'title') {
      const mode = root.querySelector('#pd-titleColorMode');
      const custom = root.querySelector('#pd-titleColor');
      look.color = mode && mode.value === 'custom' ? (custom && custom.value) || '#ffffff' : (mode && mode.value) || 'accent';
    }
    if (!node) return look;
    const style = g.doc.defaultView.getComputedStyle(node);
    look.size = clamp(round1(parseFloat(style.fontSize) || 16), TEXT_SIZE[0], TEXT_SIZE[1]);
    const weight = parseFloat(style.fontWeight) || 400;
    look.weight = WEIGHTS.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) ? w : best), WEIGHTS[0]);
    look.align = /center/.test(style.textAlign) ? 'center' : /right|end/.test(style.textAlign) ? 'right' : 'left';
    look.upper = style.textTransform === 'uppercase';
    // The box the preset draws: a bar's is its track.
    const box = key === 'progress' ? g.card.querySelector('.progress_track') || node : node;
    const boxStyle = box === node ? style : g.doc.defaultView.getComputedStyle(box);
    look.radius = clamp(Math.round(parseFloat(boxStyle.borderTopLeftRadius) || 0), 0, 200);
    look.pad = clamp(Math.round(parseFloat(boxStyle.paddingLeft) || 0), 0, 40);
    if (key === 'progress') look.h = clamp(Math.round(parseFloat(boxStyle.height) || 8), CANVAS_PROGRESS_HEIGHT[0], CANVAS_PROGRESS_HEIGHT[1]);
    return look;
  }

  // A stand-in item whose fields read the line's own style, or else its look, and write the style;
  // deleting a field gives the line back the preset's.
  function partStyle(key) {
    const look = partLook(key);
    const own = () => canvas.style && canvas.style[key];
    return new Proxy(
      {},
      {
        get: (_, prop) => (own() && own()[prop] !== undefined ? own()[prop] : look[prop]),
        set: (_, prop, value) => {
          if (!canvas.style) canvas.style = {};
          if (!canvas.style[key]) canvas.style[key] = {};
          canvas.style[key][prop] = value;
          return true;
        },
        deleteProperty: (_, prop) => {
          if (own()) delete own()[prop];
          return true;
        },
      }
    );
  }

  // A decoration's colour is the accent it is drawn with, offered only where its rules read it.
  function decorLook(key) {
    if (!options.decorUsesAccent(key)) return [];
    const own = canvas.style && canvas.style[key] && canvas.style[key].color;
    const g = current && current.g;
    const accent = g ? g.doc.defaultView.getComputedStyle(g.card).getPropertyValue('--accent').trim() : '';
    return [
      propRow(
        'prop.color',
        colorControl(own || accent, (hex) => {
          if (!canvas.style) canvas.style = {};
          canvas.style[key] = { color: hex };
        })
      ),
    ];
  }

  function partRows(key) {
    const m = moveOf(key);
    const decor = CANVAS_DECOR_PARTS.includes(key);
    const styled = CANVAS_STYLED_PARTS.includes(key) && !decor ? partStyle(key) : null;
    const { text = [], look = decor ? decorLook(key) : [] } = styled ? textRows(styled, false) : {};
    if (styled) {
      // A bundled preset's own engine never reads a line's words, so they are not offered over it.
      if (CANVAS_WORDED_PARTS.includes(key) && !isLayer()) text.unshift(...wordsRows(styled, key));
      look.push(...lineLookRows(styled, key === 'progress'));
    }
    const proxied = (PART_KEYS[key] || []).map(proxyRow).filter(Boolean);
    look.push(...proxied);
    const offset = pair(axisControl('X', m.x, -600, 600, (v) => (ensureMove(key).x = v)), axisControl('Y', m.y, -400, 400, (v) => (ensureMove(key).y = v)));
    // The icon has a size of its own: a scale beside it would be a second size for one thing, so it
    // shows only once the handles have scaled the icon, to be read and undone there.
    const ownSize = proxied.some((row) => row.dataset.key === 'iconSize');
    const scale = propRow('prop.scale', numberControl(Math.round(m.s * 100), PART_SCALE[0] * 100, PART_SCALE[1] * 100, 5, (v) => (ensureMove(key).s = v / 100)));
    return {
      text,
      look,
      motion: CANVAS_MOTION_PARTS.includes(key) ? motionRows(`p:${key}`) : null,
      place: [
        propRow('prop.offset', offset),
        ...(ownSize && m.s === 1 ? [] : [scale]),
        propRow('prop.rotation', numberControl(m.r, -180, 180, 1, (v) => (ensureMove(key).r = v))),
        alignRow(),
      ],
    };
  }

  function section(key, rows, actions = []) {
    const block = el('div', 'pd-cv-section');
    block.appendChild(el('span', 'pd-cv-section-title', label(key)));
    block.append(...rows);
    if (actions.length) {
      const bar = el('div', 'pd-cv-props-actions');
      bar.append(...actions);
      block.appendChild(bar);
    }
    return block;
  }

  function groupProps() {
    const head = el('div', 'pd-cv-props-head');
    head.append(icon('fa-object-group'), el('b', '', label('group.count').replace('{count}', picks.length)));
    const actions = [];
    if (selectedItems().length) actions.push(actionButton('act.duplicate', 'fa-clone', duplicateSelected));
    actions.push(actionButton('act.delete', 'fa-trash-alt', removeSelected));
    const body = el('div', 'pd-cv-sections');
    // Among themselves first: that is what a group is usually lined up for.
    body.appendChild(section('section.place', [alignRow(false), alignRow(true), el('p', 'pd-cv-note', label('group.hint'))], actions));
    return [head, tierBar(null), body];
  }

  function renderProps(force = false) {
    const box = selectedBox();
    // The controls panel: every control with nothing selected, only the card's own with the card.
    const cardOnly = selected === CARD_ID;
    // A card of fixed size (an imported SAN theme) has only its theme's settings, card or not.
    const fixed = Boolean(options.fixedCard && options.fixedCard());
    cardPanel.hidden = !full || Boolean(box) || grouped();
    cardPanel.classList.toggle('is-card-only', cardOnly && !fixed);
    cardTitle.textContent = cardOnly && fixed && pickedPartName ? `${label('card')} · ${pickedPartName}` : label(cardOnly ? 'card' : 'general');
    // A theme of fixed size keeps its settings per tier; the card's own hold for every popup.
    const hint = label(fixed ? 'fixedHint' : cardOnly ? 'cardHint' : 'generalHint');
    cardHint.textContent = alone && !fixed ? `${label('tier.card')} ${hint}` : hint;
    // Over a bundled preset the bar is only drawn once its section is ticked.
    const inherited = barSelect.closest('.pd-field[data-layer-section]') && barSelect.closest('.pd-field').classList.contains('is-inherited');
    barToggle.checked = barSelect.value !== 'none' && !inherited;
    // With nothing picked the layers still act on one state alone, so they say it.
    layerTier.hidden = !full || !alone || Boolean(box) || grouped();
    layerTier.replaceChildren(...(layerTier.hidden ? [] : [tierBar(null)]));
    // Rebuilding the panel under the caret would throw away what is being typed.
    if (!force && props.contains(document.activeElement) && document.activeElement.tagName !== 'BUTTON') return;
    if (grouped()) {
      props.hidden = false;
      return void props.replaceChildren(...groupProps());
    }
    if (!box) {
      props.hidden = true;
      return void props.replaceChildren();
    }
    props.hidden = false;
    const head = el('div', 'pd-cv-props-head');
    head.append(icon(iconFor(box)), el('b', '', boxName(box)));
    const item = box.type === 'item' ? canvas.items[box.index] : null;
    if (item) head.appendChild(el('span', 'pd-cv-chip', kindName(item)));
    const rows = item ? itemRows(item) : partRows(box.key);
    const actions = item ? itemActions(item) : [actionButton('act.home', 'fa-undo', homeSelected)];
    // A part of the card is only taken off it, never deleted: named for what it does.
    if (!item && !isHidden(box.key)) actions.push(actionButton('act.hide', 'fa-eye-slash', removeSelected));
    const sections = [];
    if (rows.text && rows.text.length) sections.push(section('section.text', rows.text));
    if (rows.look && rows.look.length) sections.push(section('section.look', rows.look));
    if (rows.motion) {
      const motion = section('section.motion', rows.motion);
      // The timeline opens folded; an animation edit is seen there, so it opens for it.
      motion.addEventListener('input', () => timeline.unfold());
      sections.push(motion);
    }
    sections.push(section('section.place', rows.place, actions));
    const body = el('div', 'pd-cv-sections');
    body.append(...sections);
    props.replaceChildren(head, tierBar(box), body);
  }

  function layerButton(box, kind, on, iconName, key, onClick) {
    const button = el('button', `pd-cv-layer-step pd-cv-layer-${kind}${on ? '' : ' is-off'}`);
    button.type = 'button';
    button.title = label(key);
    button.setAttribute('aria-label', `${label(key)}: ${boxName(box)}`);
    button.appendChild(icon(iconName));
    button.addEventListener('click', onClick);
    return button;
  }

  function layerRow(box) {
    const item = box.type === 'item' ? canvas.items[box.index] : null;
    const shown = item ? !item.off : !isHidden(box.key);
    const row = el('div', selection().includes(box.id) ? 'pd-cv-layer-row is-on' : 'pd-cv-layer-row');
    if (!shown) row.classList.add('is-hidden');
    if (INNER_IDS.has(box.id)) row.classList.add('is-inner');
    row.setAttribute('role', 'listitem');
    const pick = el('button', 'pd-cv-layer');
    pick.type = 'button';
    pick.dataset.id = box.id;
    pick.title = boxName(box);
    pick.append(icon(iconFor(box)), el('span', '', boxName(box)));
    pick.addEventListener('click', (event) => {
      // The layout is edited on the card alone: from Compare or Screen a pick goes back to it.
      if (options.otherView && options.otherView()) options.showCard();
      if (addsToGroup(event)) toggleMember(box.id);
      else select(box.id);
    });
    row.appendChild(pick);
    row.appendChild(layerButton(box, 'eye', shown, shown ? 'fa-eye' : 'fa-eye-slash', shown ? 'act.hide' : 'act.show', () => toggleShown(box)));
    if (item) row.appendChild(layerButton(box, 'lock', !item.lock, item.lock ? 'fa-lock' : 'fa-lock-open', item.lock ? 'act.unlock' : 'act.lock', () => toggleLock(box)));
    else {
      // A part cannot be locked: its lock stands greyed in the same column and says why.
      const none = el('span', 'pd-cv-layer-step pd-cv-layer-lock is-na');
      none.title = label('lockParts');
      none.appendChild(icon('fa-lock-open'));
      row.appendChild(none);
    }
    if (!UNSTACKED.has(box.key)) {
      for (const [step, name, key] of [[1, 'fa-chevron-up', 'act.layerUp'], [-1, 'fa-chevron-down', 'act.layerDown']]) {
        const move = el('button', 'pd-cv-layer-step');
        move.type = 'button';
        move.title = label(key);
        move.setAttribute('aria-label', `${label(key)}: ${boxName(box)}`);
        move.dataset.step = String(step);
        move.appendChild(icon(name));
        move.addEventListener('click', () => reorder(box.id, step));
        row.appendChild(move);
      }
    }
    return row;
  }

  function renderSummary() {
    const moved = Object.keys(canvas.move).length;
    const items = canvas.items.length;
    const parts = [];
    if (moved) parts.push(label('summaryMoved').replace('{count}', moved));
    if (items) parts.push(label('summaryItems').replace('{count}', items));
    summary.textContent = parts.length ? parts.join(' · ') : label('summaryNone');
  }

  function refreshSwatches() {
    const seen = new Set();
    const add = (value) => {
      if (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)) seen.add(value.toLowerCase());
    };
    for (const control of controls.querySelectorAll('input[type="color"]')) add(control.value);
    for (const item of canvas.items) [item.fill, item.fill2, item.strokeColor, item.color, item.shadowColor].forEach(add);
    for (const style of Object.values(canvas.style || {})) add(style.color);
    swatches.replaceChildren(...[...seen].slice(0, MAX_SWATCHES).map((value) => Object.assign(el('option'), { value })));
  }

  /*
    The list is rebuilt on every repaint, including the one a moment after a click: the keyboard
    stays on the same button of the same layer, wherever the layer went.
  */
  function layerFocus() {
    const node = document.activeElement;
    const row = node && layerList.contains(node) ? node.closest('.pd-cv-layer-row') : null;
    const pick = row && row.querySelector('[data-id]');
    return pick ? { id: pick.dataset.id, index: [...row.children].indexOf(node) } : null;
  }
  function restoreLayerFocus(spot) {
    const pick = spot && layerList.querySelector(`[data-id="${spot.id}"]`);
    if (pick) (pick.parentNode.children[spot.index] || pick).focus({ preventScroll: true });
  }

  function renderPanels(force = false) {
    const focusSpot = layerFocus();
    refreshSwatches();
    renderProps(force);
    // Top first, parts and added items in one stack, as the card draws them; the halves of the game
    // line come right under it, set in.
    const away = !current && options.otherView && options.otherView();
    const stack = (current ? current.boxes : away ? unmeasuredBoxes() : []).toReversed();
    const innerOf = (box) => (box.type === 'part' && INNER_PARTS[box.key]) || [];
    const listed = stack
      .filter((box) => !INNER_IDS.has(box.id))
      .flatMap((box) => [box, ...stack.filter((inner) => inner.type === 'part' && innerOf(box).includes(inner.key))]);
    // The text block holds the lines: it is listed above the first of them, as their container,
    // though the card draws it under everything.
    const block = listed.find((box) => box.id === `p:${TEXT_BLOCK}`);
    const rest = listed.filter((box) => box !== block);
    const firstLine = rest.findIndex((box) => box.type === 'part' && CANVAS_TEXT_LINES.has(box.key));
    const boxes = block ? rest.toSpliced(firstLine < 0 ? rest.length : firstLine, 0, block) : listed;
    // The card itself, first, under which everything else is drawn.
    const cardRow = el('div', selected === CARD_ID ? 'pd-cv-layer-row is-on' : 'pd-cv-layer-row');
    const cardPick = el('button', 'pd-cv-layer');
    cardPick.type = 'button';
    cardPick.dataset.id = CARD_ID;
    cardPick.append(icon('fa-id-card'), el('span', '', label('card')));
    cardPick.addEventListener('click', () => select(CARD_ID));
    cardRow.appendChild(cardPick);
    const rows = el('div', 'pd-cv-layer-group');
    rows.setAttribute('role', 'list');
    rows.append(...boxes.map(layerRow));
    layerList.replaceChildren(cardRow, ...(boxes.length ? [rows] : []));
    restoreLayerFocus(focusSpot);
    renderSummary();
    const atCap = canvas.items.length >= CANVAS_MAX_ITEMS;
    for (const button of root.querySelectorAll('[data-cv-add]')) button.disabled = atCap;
    if (progressAdder) progressAdder.hidden = !canAddProgress();
    timeline.render();
    // Its own Play replaces the preview's while it is on screen.
    preview.classList.toggle('has-timeline', !timelineHost.hidden);
  }

  /*
    A design with "Progress bar" off draws no bar at all, so the card has no part to pick or show
    again: on a progress popup the bar is offered with the other additions, and comes back as the
    part every other preset has, picked at once.
  */
  function canAddProgress() {
    const field = progressToggle && progressToggle.closest('.pd-field');
    return viewState === 'progress' && Boolean(field) && fieldShown(field) && progressToggle.value === 'false';
  }

  function addProgress() {
    if (!canAddProgress()) return;
    if (isHidden('progress')) {
      canvas.hidden = canvas.hidden.filter((part) => part !== 'progress');
      commit();
    }
    pendingPick = 'p:progress';
    progressToggle.value = 'true';
    progressToggle.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /* ---------- wiring ---------- */

  if (progressAdder) progressAdder.addEventListener('click', addProgress);

  for (const button of root.querySelectorAll('[data-cv-add]')) {
    button.addEventListener('click', () => ADDERS[button.dataset.cvAdd]());
  }
  root.querySelector('#pd-canvas-reset').addEventListener('click', resetAll);
  root.querySelector('#pd-cv-full').addEventListener('click', () => setFull(true));
  // Switching the bar off remembers its side, so switching it back on restores it.
  barToggle.addEventListener('change', () => {
    if (barSelect.value !== 'none') lastBar = barSelect.value;
    barSelect.value = barToggle.checked ? lastBar : 'none';
    barSelect.dispatchEvent(new Event('change', { bubbles: true }));
  });
  root.querySelector('#pd-cv-close').addEventListener('click', () => setFull(false));
  snapButton.addEventListener('click', () => {
    snapOn = !snapOn;
    snapButton.setAttribute('aria-pressed', String(snapOn));
    render();
  });
  // The stage scrolls once zoomed in; the handles follow the card.
  stage.addEventListener('scroll', () => render(), { passive: true });
  // A press on the card stops the timeline first, so what it picks is drawn where it ends.
  stage.addEventListener(
    'pointerdown',
    () => {
      if (timeline.moving()) timeline.rest();
    },
    true
  );

  function onKey(event) {
    if (!options.active()) return;
    // A drag holds its element by position: removing or pasting one meanwhile would hand it another.
    if (drag) {
      event.preventDefault();
      return void event.stopPropagation();
    }
    const focused = document.activeElement;
    // An open colour picker spends its own keys, Escape included: it closes the picker alone.
    if (focused && focused.closest && focused.closest('.aw-color-popover')) return;
    if (focused && /^(?:input|textarea|select)$/i.test(focused.tagName) && !KEYLESS_INPUTS.has(focused.type)) {
      // Escape leaves the field; passed on, it would close Settings under the editor.
      if (event.key !== 'Escape' || !full) return;
      focused.blur();
      // Back to the selection's layer, rather than to nowhere.
      const layer = selected && layerList.querySelector(`[data-id="${selected}"]`);
      if (layer) layer.focus({ preventScroll: true });
      event.preventDefault();
      return void event.stopPropagation();
    }
    // The timeline's sliders spend their own arrows and Delete.
    if (focused && timelineHost.contains(focused) && event.key !== 'Escape') return;
    const ctrl = event.ctrlKey && !event.altKey;
    const key = event.key.toLowerCase();
    // The sheet and the tour sit over the card: only their own keys get through.
    if (help.isOpen() && event.key !== 'Escape' && event.key !== '?') return;
    if (event.key === 'Escape') {
      if (help.isOpen()) help.close();
      else if (timeline.moving()) timeline.rest();
      else if (cropping) toggleCrop();
      else if (selected || grouped()) select(null);
      else if (full) setFull(false);
      else return;
    } else if (event.key === '?' && full) {
      help.toggle();
    } else if (ctrl && key === 'v' && full) {
      pasteItem();
    } else if (ctrl && key === 'a' && full) {
      pickMany(current ? current.boxes.filter(pickable).map((box) => box.id) : []);
    } else if (!selected && !grouped()) {
      return;
    } else if (ctrl && key === 'c') {
      // Text selected on the page is the user's copy, not the element's.
      if (String(window.getSelection())) return;
      copySelected();
    } else if (event.key.startsWith('Arrow')) {
      const step = event.shiftKey ? NUDGE_BIG : 1;
      const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
      if (croppedItem()) panPicture(delta[0], delta[1]);
      else nudge(delta[0], delta[1]);
    } else if ((event.key === '+' || event.key === '-') && croppedItem()) {
      zoomPicture(event.key === '+' ? CROP_ZOOM_STEP : 1 / CROP_ZOOM_STEP);
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      removeSelected();
    } else if (event.ctrlKey && event.key.toLowerCase() === 'd') {
      duplicateSelected();
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }
  // Capture, so Escape is spent here before it can close Settings.
  document.addEventListener('keydown', onKey, true);

  // Moved, never copied: the controls keep their ids, values and handlers, and saving reads them.
  function placeControls() {
    if (full && controls.parentNode !== cardPanel) {
      controls.before(controlsHome);
      cardPanel.appendChild(controls);
      if (status) {
        status.before(statusHome);
        preview.appendChild(status);
      }
    } else if (!full && controlsHome.parentNode) {
      controlsHome.replaceWith(controls);
      if (status && statusHome.parentNode) statusHome.replaceWith(status);
    }
  }

  // Everything of Settings beside the editor, up to the panel: Tab would otherwise walk buttons
  // nobody can see under it.
  function coverRest(on) {
    covered.forEach((node) => (node.inert = false));
    covered = [];
    if (!on) return;
    const top = preview.closest('#settings');
    for (let node = preview; node && node !== top && node.parentElement; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        if (sibling === node || sibling.inert) continue;
        sibling.inert = true;
        covered.push(sibling);
      }
    }
  }

  function setFull(on) {
    full = Boolean(on);
    if (full) timeline.fold();
    else {
      selected = null;
      picks = [];
      cropping = false;
      editAll();
      timeline.rest();
      holdMarquees(frameDocument(), false);
    }
    placeControls();
    coverRest(full);
    preview.classList.toggle('is-cv-full', full);
    document.body.classList.toggle('pd-cv-open', full);
    // Full screen edits around the card, the normal view shows the popup as it ships: a new stylesheet.
    options.apply();
    repaint();
    if (full) help.maybeTour();
    else help.close();
  }

  // Settings closed under the editor, whichever way it closed: the editor goes with it, tour included,
  // rather than leaving the tour over the library.
  new ResizeObserver(() => {
    if (full && !preview.offsetWidth) setFull(false);
  }).observe(preview);

  // Called after anything repainted the preview: undo, a load, a state switch, a resize.
  function refresh() {
    const swapped = !drag && (read() || restate());
    render();
    if (!drag) renderPanels(swapped);
    timeline.changed();
  }

  return { refresh, editAll, setFull, isFull: () => full, isDragging: () => Boolean(drag && drag.moved) };
}

module.exports = { createCanvasEditor };
