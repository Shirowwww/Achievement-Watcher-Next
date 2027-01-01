'use strict';

// The Settings > Notification preset designer writes a real preset folder, so a generated preset has
// to satisfy the same contract createNotificationWindow expects from a bundled one - and every
// property the designer offers has to survive the round trip through the generator unchanged.

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { mainProcessSource } = require('../helpers/mainProcessSource');

const appRoot = path.join(__dirname, '..', '..', 'app');
const generator = require(path.join(appRoot, 'util', 'customPreset.js'));
const schema = require(path.join(appRoot, 'util', 'presetSchema.js'));
const { customPresetNumbers, buildCustomPresetCss, buildCustomPresetHtml, buildPresetPreviewHtml, presetBoxSize, presetEdge } = generator;

// A design that moves every property off its default, so a value that silently fails to reach the
// stylesheet cannot pass by looking like the default.
const FULL = {
  layout: 'icon-top',
  align: 'center',
  width: 520,
  minHeight: 120,
  padX: 24,
  padY: 20,
  gap: 6,
  fontFamily: 'condensed',
  fontSize: 22,
  detailScale: 80,
  titleWeight: 900,
  titleCase: 'uppercase',
  letterSpacing: 1.5,
  bgMode: 'gradient',
  bg: '#221100',
  bg2: '#00ff88',
  bgAngle: 45,
  artworkDim: 30,
  artworkBlur: 8,
  text: '#eeeeee',
  accent: '#00ff88',
  opacity: 0.6,
  bgOpacity: 0.5,
  artworkGradient: 40,
  iconSize: 90,
  iconRadius: 50,
  iconBorder: 3,
  radius: 4,
  accentBar: 'outline',
  accentBarSize: 2,
  borderWidth: 2,
  borderColor: '#123456',
  shadow: 20,
  glow: 65,
  animIn: 'left',
  animOut: 'zoom',
  duration: 4000,
  animInMs: 300,
  animOutMs: 240,
  easing: 'back',
  rareAccent: '#ff0000',
  rareGlow: 25,
  platinumAccent: '#0000ff',
  platinumGlow: 40,
  showProgress: false,
  showRarity: true,
  progressHeight: 14,
  rareSilver: '#aaaaaa',
  rareBronze: '#884400',
  hiddenLock: true,
  showGameName: true,
  descriptionLines: 3,
  textShadow: 45,
  textShadowAngle: 45,
  textShadowDistance: 5,
  iconGlow: 70,
  titleColorMode: 'custom',
  titleColor: '#ff00ff',
  entryDistance: 60,
  artworkPosition: 'top',
  artworkSource: 'wide',
  artworkZoom: 8,
  textStroke: 1.5,
  textStrokeColor: '#00ffcc',
  glowAnim: 'breathe',
  bgImage: 'backdrop.png',
  sound: 'Xbox.wav',
  iconShape: 'hexagon',
  bgPattern: 'grid',
  bgPatternOpacity: 45,
  easingOut: 'elastic',
  stateTint: 30,
  fontFile: 'Face.woff2',
  logoImage: 'mark.png',
  logoPosition: 'bottom-left',
  logoSize: 48,
  logoOffset: 14,
  canvas: { move: { icon: { x: 10, y: 0, r: 0, s: 1 } }, items: [{ kind: 'text', text: 'GG' }] },
};

test('the reference design covers every property, so nothing new is silently untested', () => {
  // Everything below asserts against FULL. A property added to the schema without a value here would
  // be checked against `undefined` and pass by looking like nothing.
  for (const property of schema.PRESET_PROPERTIES) {
    assert.ok(FULL[property.key] !== undefined, `FULL is missing ${property.key}`);
    assert.notDeepEqual(FULL[property.key], property.def, `FULL must move ${property.key} off its default`);
  }
});

test('every option is clamped to the range the designer offers', () => {
  const tooBig = {};
  const tooSmall = {};
  for (const property of schema.PRESET_PROPERTIES) {
    if (property.type !== 'number') continue;
    tooBig[property.key] = 99999;
    tooSmall[property.key] = -99999;
  }
  const high = customPresetNumbers(tooBig);
  const low = customPresetNumbers(tooSmall);
  for (const property of schema.PRESET_PROPERTIES) {
    if (property.type !== 'number') continue;
    assert.equal(high[property.key], property.max, `${property.key} not clamped to its maximum`);
    assert.equal(low[property.key], property.min, `${property.key} not clamped to its minimum`);
  }

  // No options at all is the same as the built-in defaults, so an empty payload still renders.
  const defaults = customPresetNumbers();
  for (const property of schema.PRESET_PROPERTIES) {
    assert.deepEqual(defaults[property.key], property.def, `${property.key} has no usable default`);
  }
  // A select or a sound that is not one of the values the designer can produce falls back too.
  const nonsense = customPresetNumbers({ layout: 'diagonal', animIn: 'sideways', sound: '../../evil.exe', showProgress: 'maybe' });
  assert.equal(nonsense.layout, 'icon-left');
  assert.equal(nonsense.animIn, 'bottom');
  assert.equal(nonsense.sound, '');
  assert.equal(nonsense.showProgress, true);

  // A preset's own picture is a bare filename, never a path, and never a document that can carry
  // script: everything else falls back to no picture at all.
  for (const hostile of ['../../../windows/system32/x.png', 'C:\\x.png', 'a/b.png', 'payload.svg', 'script.html', 'no-extension']) {
    assert.equal(customPresetNumbers({ bgImage: hostile }).bgImage, '', `bgImage accepted ${hostile}`);
  }
  assert.equal(customPresetNumbers({ bgImage: 'my backdrop.jpg' }).bgImage, 'my backdrop.jpg');
});

test('the eight options that predate the designer still normalize to the same values', () => {
  // An aw-preset.json or an .awpreset manifest written before the designer existed carries only
  // these, and must keep producing exactly the design it always did.
  const legacy = { bg: '#101010', text: '#f0f0f0', accent: '#ff8800', opacity: 0.8, fontSize: 20, radius: 6, iconSize: 80, width: 500 };
  const values = customPresetNumbers(legacy);
  for (const [key, value] of Object.entries(legacy)) assert.equal(values[key], value, `${key} changed meaning`);
  // …and the properties it never knew about arrive at the look it used to hard-code.
  assert.equal(values.layout, 'icon-left');
  assert.equal(values.accentBar, 'left');
  assert.equal(values.accentBarSize, 4);
  assert.equal(values.padX, 18);
  assert.equal(values.padY, 12);
  assert.equal(values.gap, 12);
  assert.equal(values.animIn, 'bottom');
  assert.equal(values.duration, 6000);
  assert.equal(values.iconRadius, 14);
  assert.equal(values.rareAccent, '#ffd24e');
  assert.equal(values.rareSilver, '#9fb2cc');
  assert.equal(values.rareBronze, '#cd7f32');
});

test('a colour that is not a colour cannot smuggle CSS into the generated stylesheet', () => {
  const hostile = {
    bg: 'red; } body { display: none } .x {',
    accent: 'url(http://evil/x)',
    text: 'expression(alert(1))',
    borderColor: '#fff; background-image: url(http://evil/y)',
    rareAccent: '</style><script>alert(1)</script>',
  };
  const values = customPresetNumbers(hostile);
  assert.equal(values.bg, '#16181d');
  assert.equal(values.accent, '#4aa3ff');
  assert.equal(values.text, '#ffffff');
  assert.equal(values.borderColor, '#ffffff');
  assert.equal(values.rareAccent, '#ffd24e');
  // None of the hostile payloads reach the stylesheet (`display: none` on its own would match the
  // preset's own legitimate `.progress_line[hidden]` rule, so match the injected text itself).
  const css = buildCustomPresetCss(hostile);
  for (const payload of ['body { display: none }', 'evil', 'expression(', '<script']) {
    assert.ok(!css.includes(payload), `generated CSS leaked ${payload}`);
  }
});

test('the generated stylesheet carries every option through to CSS', () => {
  const css = buildCustomPresetCss(FULL);

  // Everything with a direct CSS mapping is declared exactly once, with the value the schema says.
  for (const property of schema.PRESET_PROPERTIES) {
    if (!property.css) continue;
    const expected = `${property.css}: ${schema.cssValue(property.key, FULL[property.key])};`;
    assert.ok(css.includes(expected), `stylesheet is missing ${expected}`);
  }

  // …and the properties resolved through a table rather than written out by the user.
  assert.match(css, /--font: 'AW Custom Font', 'Bahnschrift'/, 'font stack not applied behind the preset font');
  assert.match(css, /--ease: cubic-bezier\(0\.34, 1\.56, 0\.64, 1\)/, 'easing not applied');
  // The offsets are the edge's own distance scaled by the travel distance (60% of -130% = -78%).
  assert.match(css, /--in-dx: -78%; --in-dy: 0%; --in-scale: 1;/, 'entry direction not applied');
  assert.match(css, /--out-dx: 0%; --out-dy: 0%; --out-scale: 0\.82;/, 'exit direction not applied');
  assert.match(css, /color: var\(--title-color\)/, 'a custom title colour is not applied');
  assert.match(buildCustomPresetCss({}), /--in-dy: 170%/, 'the default travel must be the full distance');
  assert.match(buildCustomPresetCss({ entryDistance: 200 }), /--in-dy: 340%/, 'travel distance does not scale the offsets');
  assert.match(buildCustomPresetCss({ titleColorMode: 'text' }), /\.ach \.title \{[^}]*color: var\(--text\)/);
  assert.match(buildCustomPresetCss({}), /\.ach \.title \{[^}]*color: var\(--accent\)/, 'the title must follow the accent by default');
  assert.match(css, /background: linear-gradient\(var\(--bg-angle\)/, 'gradient background not applied');
  assert.match(css, /flex-direction: column; align-items: center;/, 'icon-on-top layout not applied');
  assert.match(css, /text-align: center;/, 'alignment not applied');
  assert.match(css, /border: var\(--bar-size\) solid var\(--accent\);/, 'outline accent bar not applied');
  assert.match(css, /\.progress_line \{ display: none;/, 'progress bar cannot be switched off');

  // The card must read the width variable rather than a baked-in literal.
  assert.match(css, /width: var\(--width\)/);
  assert.doesNotMatch(css, /width: 420px/);
});

test('rare and completion notifications repaint the card from one accent variable', () => {
  const css = buildCustomPresetCss({});
  // Everything accent-coloured reads --accent…
  assert.match(css, /--accent: var\(--accent-base\); --glow-strength: var\(--glow\);/);
  assert.match(css, /\.ach \.title \{[^}]*color: var\(--accent\)/);
  assert.match(css, /\.progress_meter \{[^}]*var\(--accent\)/);
  // …and the states re-point it, so one stylesheet paints all three without a second card.
  assert.match(css, /\.ach\.state-rare \{ --accent: var\(--rare-accent\); --glow-strength: var\(--rare-glow\); \}/);
  assert.match(css, /\.ach\.state-rare\.tier-silver \{ --accent: var\(--rare-silver\); \}/);
  assert.match(css, /\.ach\.state-rare\.tier-bronze \{ --accent: var\(--rare-bronze\); \}/);
  assert.match(css, /\.ach\.state-platinum \{ --accent: var\(--platinum-accent\); --glow-strength: var\(--platinum-glow\); \}/);
});

/*
  The four properties added to the designer after the first release. Each one has to cost nothing at
  its default - a preset saved before it existed must generate the same stylesheet it always did -
  and each one has to actually reach the CSS when it is asked for.
*/
test('the later design properties cost nothing until a preset asks for them', () => {
  const plain = buildCustomPresetCss({});
  assert.doesNotMatch(plain, /\.ach::after/, 'the texture layer is built for a preset that has none');
  assert.doesNotMatch(plain, /\.ach\.state-rare, \.ach\.state-platinum/, 'the state tint is emitted at zero');
  assert.match(plain, /--ease-out: ease-in;/, 'the exit curve must default to the one presets always had');
  assert.match(plain, /\.ach \.icon img \{[^}]*border-radius: var\(--icon-radius\)/, 'the default icon is still the rounded square');
  assert.doesNotMatch(plain, /clip-path/, 'the default icon should not be clipped');
});

test('a texture is its own layer, above the background and below the text', () => {
  const css = buildCustomPresetCss({ bgPattern: 'dots', bgPatternOpacity: 40 });
  assert.match(css, /\.ach::after \{[^}]*background-image: radial-gradient/);
  assert.match(css, /--pattern-opacity: 0\.4;/);
  // Its ink is mixed from the card's own text colour, so a texture never needs a colour of its own.
  assert.match(css, /--pattern-ink: color-mix\(in srgb, var\(--text\) calc\(var\(--pattern-opacity\) \* 100%\), transparent\);/);
  // An absolutely positioned pseudo-element paints over ordinary content unless the content is
  // given a position of its own; without this the texture is drawn on top of the title.
  assert.match(css, /\.ach > \* \{ position: relative; z-index: 1; \}/);
  assert.match(css, /\.ach \{[\s\S]*?overflow: hidden;[\s\S]*?\}/, 'a texture has to be clipped to the card');

  // Every pattern the schema offers really builds one, and none of them is the same as another.
  const drawn = new Set();
  for (const name of Object.keys(schema.BG_PATTERNS)) {
    const rule = buildCustomPresetCss({ bgPattern: name }).split('\n').find((line) => line.startsWith('.ach::after'));
    if (name === 'none') {
      assert.equal(rule, undefined, 'the "none" texture must emit nothing');
      continue;
    }
    assert.ok(rule, `the "${name}" texture generates no layer`);
    assert.ok(!drawn.has(rule), `the "${name}" texture is identical to another one`);
    drawn.add(rule);
  }
});

test('every icon shape keeps a border and a glow, drawn where its outline cannot cut them off', () => {
  assert.ok(schema.ICON_SHAPES.square, 'there is a plain square shape');
  for (const [name, shape] of Object.entries(schema.ICON_SHAPES)) {
    const lines = buildCustomPresetCss({ iconShape: name, iconBorder: 4, iconGlow: 60 }).split('\n');
    const rule = lines.find((line) => line.startsWith('.ach .icon img'));
    assert.ok(rule, `${name}: no icon rule`);
    if (!shape.clip) {
      assert.ok(rule.includes(`border-radius: ${shape.radius};`), `${name}: the shape does not reach the CSS`);
      assert.match(rule, /border: var\(--icon-border\)/, `${name}: the border is lost`);
      assert.match(rule, /box-shadow: 0 0 calc\(var\(--icon-glow\)/, `${name}: the glow is lost`);
      continue;
    }
    // A clip cuts off its own element's border and shadows: the picture is clipped inside its
    // padding, the ring is a copy of the outline behind it, and the glow sits on the wrapper.
    assert.ok(rule.includes(`clip-path: ${shape.clip} content-box;`), `${name}: the shape does not reach the CSS`);
    assert.match(rule, /padding: var\(--icon-border\)/, `${name}: the picture does not leave room for the ring`);
    assert.doesNotMatch(rule, /box-shadow|border:/, `${name}: a border or a box-shadow would be clipped away`);
    const ring = lines.find((line) => line.startsWith('.ach .icon::before'));
    assert.ok(ring && ring.includes(`clip-path: ${shape.clip};`) && ring.includes('background: var(--accent)'), `${name}: no ring`);
    assert.ok(
      lines.some((line) => line.startsWith('.ach .icon {') && /filter: drop-shadow\(0 0 calc\(var\(--icon-glow\)/.test(line)),
      `${name}: the glow is lost`
    );
    const bare = buildCustomPresetCss({ iconShape: name, iconBorder: 0 }).split('\n');
    assert.ok(!bare.some((line) => line.startsWith('.ach .icon::before')), `${name}: a ring is drawn with no border`);
  }
});

test('a state can wash the card in its own colour, and the exit can leave on its own curve', () => {
  const tinted = buildCustomPresetCss({ stateTint: 25 });
  assert.match(tinted, /--state-tint: 0\.25;/);
  // Mixed from --accent, which the state rules above have already re-pointed, so one rule covers
  // rare, each of its tiers, and completion.
  assert.match(
    tinted,
    /\.ach\.state-rare, \.ach\.state-platinum \{ --bg: color-mix\(in srgb, var\(--accent\) calc\(var\(--state-tint\) \* 100%\), var\(--bg-base\)\); \}/
  );
  const rules = tinted.split('\n');
  assert.ok(
    rules.findIndex((line) => line.startsWith('.ach.state-platinum {')) < rules.findIndex((line) => line.startsWith('.ach.state-rare, .ach.state-platinum')),
    'the tint has to be written after the rules that set --accent'
  );

  // `same` is the exit every preset had before this existed, spelled out rather than left implicit.
  assert.match(buildCustomPresetCss({ easingOut: 'same' }), /--ease-out: ease-in;/);
  for (const name of Object.keys(schema.EASINGS)) {
    assert.ok(
      buildCustomPresetCss({ easingOut: name }).includes(`--ease-out: ${schema.EASINGS[name]};`),
      `the ${name} exit curve does not reach the CSS`
    );
  }
  assert.match(buildCustomPresetCss({}), /aw_out var\(--ach-out\) var\(--ease-out\) forwards/);
});

test('the artwork background is only built when a preset actually paints one', () => {
  const plain = buildCustomPresetCss({ bgMode: 'solid' });
  assert.doesNotMatch(plain, /\.ach::before/, 'a solid preset still pays for the artwork layer');

  const artwork = buildCustomPresetCss({ bgMode: 'artwork' });
  assert.match(artwork, /\.ach::before \{[^}]*background-image: var\(--artwork\)/);
  assert.match(artwork, /filter: blur\(var\(--artwork-blur\)\)/);
  assert.match(artwork, /opacity: calc\(1 - var\(--artwork-dim\)\)/);
  // The engine publishes the payload's image under that variable, for any preset that wants it.
  assert.match(generator.PRESET_ENGINE, /setProperty\('--artwork'/);
});

const cardRule = (css) => css.match(/^\.ach \{\n([\s\S]*?)\n\}/m)[1];
const pictureRule = (css) => css.split('\n').find((line) => line.startsWith('.ach::before'));

test('background opacity and the picture gradient leave an existing design exactly as it was', () => {
  const designs = [{}, { bgMode: 'gradient' }, { bgMode: 'artwork', artworkDim: 30 }, { bgMode: 'image', bgImage: 'back.png', bgPattern: 'dots' }];
  for (const design of designs) {
    const css = buildCustomPresetCss(design);
    assert.equal(css, buildCustomPresetCss({ ...design, bgOpacity: 1, artworkGradient: 0 }), 'the defaults must be the absent keys');
    assert.doesNotMatch(css, /color-mix\(in srgb, var\(--bg2?\) [\d.]+%, transparent\)/, `${JSON.stringify(design)} fades its background at 100%`);
    assert.doesNotMatch(css, /--bg-opacity|background-color: var\(--bg\)/);
  }
  assert.match(cardRule(buildCustomPresetCss({})), /^ {2}background: var\(--bg\);$/m);
  assert.match(cardRule(buildCustomPresetCss({ bgMode: 'gradient' })), /^ {2}background: linear-gradient\(var\(--bg-angle\), var\(--bg\) 0%, var\(--bg2\) 100%\);$/m);
  assert.equal(
    pictureRule(buildCustomPresetCss({ bgMode: 'artwork' })),
    ".ach::before { content: ''; position: absolute; inset: 0; z-index: 0; border-radius: inherit; background-image: var(--artwork); background-size: cover; background-position: center center; filter: blur(var(--artwork-blur)); opacity: calc(1 - var(--artwork-dim)); }"
  );
  assert.match(buildCustomPresetCss({ bgPattern: 'grid' }), /--pattern-ink: color-mix\(in srgb, var\(--text\) calc\(var\(--pattern-opacity\) \* 100%\), transparent\);/);
});

test('background opacity fades only the background, never the text, icon, bar or border', () => {
  const solid = buildCustomPresetCss({ bgOpacity: 0.6, borderWidth: 2 });
  assert.match(cardRule(solid), /^ {2}background: color-mix\(in srgb, var\(--bg\) 60%, transparent\);$/m);
  assert.match(cardRule(solid), /border: var\(--border-width\) solid var\(--border-color\);/, 'the border keeps its own colour');
  assert.doesNotMatch(cardRule(solid), /opacity: (?!0;)/, 'the card itself must not fade');
  // The whole card still fades only by the card opacity, in every keyframe.
  for (const name of ['aw_in', 'aw_hold', 'aw_out']) {
    assert.match(solid, new RegExp(`@keyframes ${name} \\{[^\\n]*opacity: var\\(--opacity\\)`), `${name} lost the card opacity`);
  }
  assert.doesNotMatch(solid, /\.ach \.(?:title|detail|icon|progress_line|progress_meter) \{[^}]*opacity: 0\.6/);

  const gradient = cardRule(buildCustomPresetCss({ bgMode: 'gradient', bgOpacity: 0.25 }));
  assert.match(gradient, /linear-gradient\(var\(--bg-angle\), color-mix\(in srgb, var\(--bg\) 25%, transparent\) 0%, color-mix\(in srgb, var\(--bg2\) 25%, transparent\) 100%\)/);

  // A picture card paints its colour inside the picture layer, which fades as one piece.
  const picture = buildCustomPresetCss({ bgMode: 'image', bgImage: 'back.png', bgOpacity: 0.6 });
  assert.match(cardRule(picture), /^ {2}background: transparent;$/m);
  const layer = pictureRule(picture);
  assert.match(layer, /background-color: var\(--bg\);/);
  assert.match(layer, /background-image: linear-gradient\(color-mix\(in srgb, var\(--bg\) calc\(var\(--artwork-dim\) \* 100%\), transparent\)[^;]*\), var\(--bg-image\);/);
  assert.match(layer, /opacity: 0\.6; \}$/);

  // The texture fades with the background it sits on.
  assert.match(buildCustomPresetCss({ bgPattern: 'dots', bgOpacity: 0.5 }), /--pattern-ink: color-mix\(in srgb, var\(--text\) calc\(var\(--pattern-opacity\) \* 0\.5 \* 100%\), transparent\);/);
});

test('a picture can carry a gradient of the card colours, at its own strength', () => {
  for (const bgMode of ['image', 'artwork']) {
    const layer = pictureRule(buildCustomPresetCss({ bgMode, bgImage: 'back.png', artworkGradient: 40 }));
    const source = bgMode === 'artwork' ? 'var\\(--artwork\\)' : 'var\\(--bg-image\\)';
    assert.match(
      layer,
      new RegExp(`background-image: linear-gradient\\(var\\(--bg-angle\\), color-mix\\(in srgb, var\\(--bg\\) 40%, transparent\\), color-mix\\(in srgb, var\\(--bg2\\) 40%, transparent\\)\\), ${source};`),
      `${bgMode}: the gradient must sit over the picture`
    );
  }
  // At full strength the colours are written as they are; with no picture there is no layer to tint.
  assert.match(pictureRule(buildCustomPresetCss({ bgMode: 'image', artworkGradient: 100 })), /linear-gradient\(var\(--bg-angle\), var\(--bg\), var\(--bg2\)\)/);
  assert.doesNotMatch(buildCustomPresetCss({ bgMode: 'solid', artworkGradient: 60 }), /\.ach::before/);
  // With a see-through background the gradient sits under the dimming veil and over the picture.
  const both = pictureRule(buildCustomPresetCss({ bgMode: 'image', artworkGradient: 40, bgOpacity: 0.5 }));
  assert.match(both, /background-image: linear-gradient\(color-mix[^;]*, linear-gradient\(var\(--bg-angle\)[^;]*, var\(--bg-image\);/);
});

test('the two background settings are clamped like every other number', () => {
  assert.equal(customPresetNumbers({}).bgOpacity, 1);
  assert.equal(customPresetNumbers({}).artworkGradient, 0);
  assert.equal(customPresetNumbers({ bgOpacity: -3, artworkGradient: 400 }).bgOpacity, 0);
  assert.equal(customPresetNumbers({ bgOpacity: 'x', artworkGradient: 400 }).artworkGradient, 100);
  assert.equal(customPresetNumbers({ bgOpacity: 'x' }).bgOpacity, 1);
  assert.equal(customPresetNumbers({ bgOpacity: 0.123, artworkGradient: 37 }).bgOpacity, 0.12);
  assert.equal(customPresetNumbers({ artworkGradient: 37 }).artworkGradient, 35);
});

const shadowOf = (design) => cardRule(buildCustomPresetCss(design)).match(/^ {2}text-shadow: (.*);$/m)[1];

test('the text shadow keeps its old rule at the defaults, whatever the strength up to 100%', () => {
  const old = '0 1px calc(var(--text-shadow) * 6px) rgba(0, 0, 0, var(--text-shadow))';
  for (const design of [{}, { textShadow: 45 }, { textShadow: 100 }, { textShadowAngle: 180, textShadowDistance: 1 }]) {
    assert.equal(shadowOf(design), old, JSON.stringify(design));
  }
});

test('the text shadow falls where the angle says, as far as the distance says', () => {
  assert.match(shadowOf({ textShadow: 60, textShadowAngle: 135, textShadowDistance: 4 }), /^2\.83px 2\.83px calc\(var\(--text-shadow\) \* 6px\) rgba\(0, 0, 0, var\(--text-shadow\)\)$/);
  assert.match(shadowOf({ textShadow: 60, textShadowAngle: 270, textShadowDistance: 3 }), /^-3px 0px /);
  assert.match(shadowOf({ textShadow: 60, textShadowAngle: 0, textShadowDistance: 3 }), /^0px -3px /);
  assert.match(shadowOf({ textShadow: 60, textShadowAngle: 180, textShadowDistance: 0 }), /^0px 0px /);
});

test('past 100% the text shadow gets wider and denser with a second layer', () => {
  const strong = shadowOf({ textShadow: 160, textShadowAngle: 90, textShadowDistance: 2 });
  assert.equal(strong, '2px 0px calc(var(--text-shadow) * 6px) rgba(0, 0, 0, var(--text-shadow)), 2px 0px calc(calc(var(--text-shadow) - 1) * 6px) rgba(0, 0, 0, calc(var(--text-shadow) - 1))');
  assert.equal(customPresetNumbers({ textShadow: 400 }).textShadow, 200);
});

test('a shadow past the old reach gets room inside the clipping lines, an old one changes nothing', () => {
  const room = (design) => buildCustomPresetCss(design).split('\n').filter((line) => /^\.ach \.text_wrap(?:,|:has)/.test(line) || line.startsWith('.ach .detail { padding-bottom'));
  assert.deepEqual(room({ textShadow: 100 }), [], 'the old straight drop keeps its stylesheet');
  assert.deepEqual(room({ textShadow: 0, textShadowAngle: 90, textShadowDistance: 8 }), [], 'no shadow, no room');
  const [pad, scrolling] = room({ textShadow: 100, textShadowAngle: 135, textShadowDistance: 4 });
  assert.equal(pad, '.ach .text_wrap, .ach .title, .ach .detail, .ach .game { padding: 10px; margin: -10px; }');
  assert.match(scrolling, /^\.ach \.text_wrap:has\(\.marquee\) \{ padding-left: 0; padding-right: 0; margin-left: 0; margin-right: 0; \}$/);
  assert.equal(room({ textShadow: 200, textShadowDistance: 12 })[0].match(/padding: (\d+)px/)[1], '24');
  assert.equal(room({ textShadow: 100, textShadowDistance: 4, descriptionLines: 2 }).length, 3, 'a clamped description gets no room below');
});

test('the text shadow direction and distance are clamped like every other number', () => {
  assert.equal(customPresetNumbers({}).textShadowAngle, 180);
  assert.equal(customPresetNumbers({}).textShadowDistance, 1);
  assert.equal(customPresetNumbers({ textShadowAngle: 999, textShadowDistance: 99 }).textShadowAngle, 360);
  assert.equal(customPresetNumbers({ textShadowAngle: 'x', textShadowDistance: -4 }).textShadowAngle, 180);
  assert.equal(customPresetNumbers({ textShadowDistance: -4 }).textShadowDistance, 0);
});

test('the host window is sized from the design, so a taller or glowing preset is never clipped', () => {
  for (const width of [280, 420, 620]) {
    const options = { width, glow: 0, rareGlow: 0, platinumGlow: 0 };
    const html = buildCustomPresetHtml(options);
    const meta = /<meta width="(\d+)" height="(\d+)"/.exec(html);
    assert.ok(meta, `no window-size metadata for width ${width}`);
    assert.equal(Number(meta[1]), width + presetEdge(customPresetNumbers(options)).x * 2, `window too narrow for a ${width}px popup`);
    assert.ok(Number(meta[2]) > 0);
  }
  // An out-of-range width is clamped identically in the CSS and in the metadata.
  const clamped = customPresetNumbers({ width: 5000 }).width;
  assert.equal(Number(/<meta width="(\d+)"/.exec(buildCustomPresetHtml({ width: 5000, glow: 0, rareGlow: 0, platinumGlow: 0 }))[1]), clamped + presetEdge(customPresetNumbers({ glow: 0, rareGlow: 0, platinumGlow: 0 })).x * 2);

  // The slack is what the shadow and glow paint past the card: a flat card gets almost none.
  const flat = presetBoxSize({ shadow: 0, glow: 0, rareGlow: 0, platinumGlow: 0 });
  assert.ok(flat.width - 420 <= 10 && flat.height - presetBoxSize({ glow: 0, rareGlow: 0, platinumGlow: 0 }).height < 0, 'empty room around a card that paints nothing outside it');

  // A stacked layout is taller than the row layout it replaced, and the box has to follow or the
  // popup is cropped on screen - the meta box is the whole window the notification gets.
  const row = presetBoxSize({ layout: 'icon-left', iconSize: 96 });
  const stacked = presetBoxSize({ layout: 'icon-top', iconSize: 96 });
  assert.ok(stacked.height > row.height + 60, 'stacking the icon above the text did not grow the window');

  // A glow paints outside the card, so it widens the box - but only past the slack already there.
  const calm = presetBoxSize({ glow: 0, rareGlow: 0, platinumGlow: 0 });
  const glowing = presetBoxSize({ glow: 100, rareGlow: 100, platinumGlow: 100 });
  assert.ok(glowing.width > calm.width, 'a strong glow is not given room');
  assert.equal(presetBoxSize({ glow: 10, rareGlow: 0, platinumGlow: 0 }).width, calm.width, 'a faint glow should not move the popup');
});

test('the generated preset satisfies the notification-window contract', () => {
  const html = buildCustomPresetHtml(FULL);
  assert.match(html, /<meta\s+name="duration"\s+content="4000"/i, 'the chosen display time is not the preset duration');
  assert.match(html, /<link rel="stylesheet" href="style\.css"/, 'does not load its generated stylesheet');
  assert.match(html, /window\.api\.onNotification/, 'does not consume the notification payload');
  assert.match(html, /window\.api\.closeNotificationWindow/, 'never closes its own window');
  assert.match(html, /notificationRenderReady/, 'never signals that it has rendered');

  let scripts = 0;
  for (const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script(?:\s[^>]*)?>/gi)) {
    new vm.Script(match[1], { filename: 'generated-preset.html' }); // throws on a syntax error
    scripts += 1;
  }
  assert.equal(scripts, 1, 'expected exactly one inline engine script');
});

test('the designer previews the real preset rather than a second renderer', () => {
  const preview = buildPresetPreviewHtml(FULL);
  // Same engine, same markup, same generated stylesheet - the preview only adds the bridge that
  // stands in for the notification window's IPC.
  assert.ok(preview.includes(generator.PRESET_ENGINE), 'the preview does not run the preset engine');
  assert.ok(preview.includes(generator.markupWithCanvas(FULL.canvas)), 'the preview does not use the preset markup');
  assert.ok(preview.includes(buildCustomPresetCss(FULL)), 'the preview does not use the generated stylesheet');
  assert.match(preview, /<style id="aw-preview-css">/, 'the designer cannot swap the stylesheet live');
  assert.match(preview, /window\.awPreviewApply/, 'the designer cannot feed it a sample notification');

  // Holding keeps the card on screen while it is being designed; playing it once uses the preset's
  // own display time, so what the user watches is the timing they picked.
  assert.match(buildPresetPreviewHtml(FULL, { hold: false }), /<meta name="duration" content="4000"/);
  const held = /<meta name="duration" content="(\d+)"/.exec(buildPresetPreviewHtml(FULL))[1];
  assert.ok(Number(held) > 60000, 'the held preview closes itself while the user is still working');
});

test('the preview scripts are pinned in the Settings page CSP, or the preview silently dies', () => {
  /*
    The preview frame is a srcdoc document, which inherits the embedder's Content-Security-Policy -
    so its two inline scripts only run because view/app.html lists their hashes. Nothing else fails
    loudly when they drift: the frame just renders an empty card.
  */
  const appHtml = fs.readFileSync(path.join(appRoot, 'view', 'app.html'), 'utf8');
  const csp = /content="(default-src[^"]+)"/.exec(appHtml);
  assert.ok(csp, 'the Settings page has no CSP to pin against');
  for (const hash of generator.PREVIEW_SCRIPT_HASHES) {
    assert.ok(csp[1].includes(`'${hash}'`), `CSP is missing ${hash} - regenerate it from PREVIEW_SCRIPT_HASHES`);
  }
  // The hashes have to be over exactly what is embedded, or they would be decorative. Match the tag
  // case-insensitively and allow attributes: a bare lowercase `<script>` pattern would quietly find
  // nothing the day the generator changes the tag, leaving this loop asserting nothing at all.
  const embedded = [...buildPresetPreviewHtml({}).matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\b[^>]*>/gi)];
  assert.equal(embedded.length, generator.PREVIEW_SCRIPT_HASHES.length, 'every embedded preview script must have a published hash');
  for (const match of embedded) {
    const hash = `sha256-${crypto.createHash('sha256').update(match[1], 'utf8').digest('base64')}`;
    assert.ok(generator.PREVIEW_SCRIPT_HASHES.includes(hash), 'an inline preview script is not covered by a published hash');
  }
});

test('a preset can carry its own sound, and anything that is not a sound file is ignored', () => {
  assert.equal(customPresetNumbers({ sound: 'Xbox Rare.wav' }).sound, 'Xbox Rare.wav');
  assert.equal(customPresetNumbers({ sound: 'beep.mp3' }).sound, 'beep.mp3');
  // '' means "use the sound the Notifications tab is set to", which is what every preset says until
  // the designer gives it one.
  assert.equal(customPresetNumbers({}).sound, '');
  for (const hostile of ['..\\..\\windows\\system32\\evil.wav', 'sounds/deep.wav', 'evil.exe', 'C:\\x.wav', 'x.wav\0']) {
    assert.equal(customPresetNumbers({ sound: hostile }).sound, '', `${hostile} was accepted as a sound`);
  }
});

test('presetSound reads what a preset asks for, and never becomes a reason for silence', () => {
  const dir = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'aw-preset-sound-'));
  try {
    assert.equal(generator.presetSound(dir), '', 'a preset with no options file must defer to the app setting');
    assert.equal(generator.presetSound(''), '');
    fs.writeFileSync(path.join(dir, generator.PRESET_OPTIONS_FILE), '{ not json', 'utf8');
    assert.equal(generator.presetSound(dir), '', 'an unreadable options file must defer to the app setting');
    fs.writeFileSync(path.join(dir, generator.PRESET_OPTIONS_FILE), JSON.stringify({ name: 'x', sound: 'Steam.wav' }), 'utf8');
    assert.equal(generator.presetSound(dir), 'Steam.wav');
    fs.writeFileSync(path.join(dir, generator.PRESET_OPTIONS_FILE), JSON.stringify({ name: 'x', sound: '../evil.wav' }), 'utf8');
    assert.equal(generator.presetSound(dir), '', 'a sound path from a hand-edited file must not be trusted');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// Which of the preset, random and main sounds wins is the shared rule (test/core/chooseSound.test.js).
test('the notification path hands the preset sound to the shared sound rule', () => {
  const init = mainProcessSource();
  // An imported SAN theme answers first, with the sound of the state it paints.
  assert.match(init, /const presetOwnSound = sanSound != null \? sanSound : customPreset\.presetSound\(presetFolder\);/, 'the preset folder is never asked for its sound');
  assert.match(init, /notificationSounds\.chooseSound\([\s\S]{0,400}presetSound: presetOwnSound,/, 'the preset sound never reaches the sound choice');
});

test('the main process reserves the preview preset name and hides it from the preset list', () => {
  const init = mainProcessSource();
  const { PREVIEW_PRESET_NAME } = require(path.join(appRoot, 'util', 'notificationPreset.js'));
  assert.ok(PREVIEW_PRESET_NAME, 'no reserved preview preset name');
  // The scratch preset the Preview button writes must never be offered as a real preset...
  assert.match(init, /filter\(\(name\) => name !== PREVIEW_PRESET_NAME\)/, 'list-presets does not skip the preview preset');
  assert.match(init, /name !== PREVIEW_PRESET_NAME/, 'list-custom-presets does not skip the preview preset');
  // ...nor be creatable by hand under that name.
  assert.match(init, /if \(name === PREVIEW_PRESET_NAME\) return \{ ok: false, error: 'reserved-name' \};/);
});

test('a generated preset stores the builder options that produced it, so it can be re-opened', () => {
  const init = mainProcessSource();
  // The name lives in customPreset.js so the designer and the package importer share one spelling.
  assert.equal(generator.PRESET_OPTIONS_FILE, 'aw-preset.json');
  assert.match(init, /const \{[^}]*\bPRESET_OPTIONS_FILE \} = customPreset;/);
  assert.match(init, /writeFileAtomicSync\(path\.join\(dir, PRESET_OPTIONS_FILE\)/, 'writeCustomPreset does not persist its options');
  // read-custom-preset re-clamps what it read, so a hand-edited options file cannot widen the ranges.
  assert.match(init, /return \{ name: safe, editable: true, \.\.\.customPresetNumbers\(parsed\) \};/);
});

test('generated presets are written under userData, never inside the packaged app', () => {
  const { generatedPresetsDir, GENERATED_PRESETS_SUBPATH } = generator;

  const userData = path.join('C:', 'Users', 'someone', 'AppData', 'Roaming', 'Achievement Watcher Next');
  const dir = generatedPresetsDir(userData);

  assert.ok(dir.startsWith(userData + path.sep), `${dir} is not under userData`);
  assert.equal(dir, path.join(userData, ...GENERATED_PRESETS_SUBPATH));
  // Packaging puts app/presets inside app.asar, which is a file: mkdir below it fails with ENOTDIR,
  // so Preview and Save silently died on every installed build. Nothing may point back at the app.
  assert.doesNotMatch(dir, /app\.asar/i);
  assert.throws(() => generatedPresetsDir(''), /userData path is required/);
});

test('the main process resolves generated presets from userData and reads the bundled libraries separately', () => {
  const init = mainProcessSource();

  // The single writable root, taken from the tested helper rather than rebuilt by hand.
  assert.match(init, /const usersPresetsDir = \(\) => customPreset\.generatedPresetsDir\(userData\);/);
  // Every write goes through it...
  const write = /function writeCustomPreset[\s\S]*?\n}/.exec(init);
  assert.ok(write, 'writeCustomPreset not found');
  assert.match(write[0], /path\.join\(usersPresetsDir\(\), name\)/);
  assert.doesNotMatch(write[0], /__dirname/, 'writeCustomPreset still targets the app folder');
  // ...and the notification lookup still finds both the generated and the bundled presets.
  assert.match(init, /const roots = \[usersPresetsDir\(\), \.\.\.bundledPresetRoots\(\)/);
  assert.match(init, /refreshNotificationPresetFolders\(\)\.keys\(\)/, 'the preset menu is built from the same generated and bundled index');
});

test('a hidden achievement wears a padlock only when the design asks for one', () => {
  const on = buildCustomPresetCss({ hiddenLock: true });
  assert.match(on, /\.ach\.is-hidden \.title::before \{[^}]*mask: url\("data:image\/svg\+xml,/);
  assert.match(on, /background: currentColor;/, 'the padlock takes the colour of the title it sits in');
  assert.doesNotMatch(buildCustomPresetCss({}), /is-hidden/, 'off by default, so an existing design does not change');
  // The engine marks the card from the payload, for the stylesheet to act on.
  assert.match(buildCustomPresetHtml({}), /root\.classList\.toggle\('is-hidden', data\.hidden === true\);/);
});

test('the slow zoom costs nothing at zero, and only ever moves a picture', () => {
  const art = { bgMode: 'artwork' };
  assert.equal(buildCustomPresetCss({ ...art, artworkZoom: 0 }), buildCustomPresetCss(art));
  assert.doesNotMatch(buildCustomPresetCss({ bgMode: 'solid', artworkZoom: 12 }), /aw_zoom/);
  const css = buildCustomPresetCss({ ...art, artworkZoom: 12 });
  assert.match(css, /@keyframes aw_zoom \{ to \{ transform: scale\(1\.12\); \} \}/);
  const rule = css.split('\n').find((line) => line.includes('animation: aw_zoom'));
  assert.match(rule, /^@media \(prefers-reduced-motion: no-preference\) \{ \.ach\.active::before \{/);
});

test('the slow zoom follows the card under cut-outs, holds full in the editor and lasts a popup in the preview', () => {
  const options = { bgMode: 'artwork', artworkZoom: 12, duration: 4000 };
  const cut = { ...options, canvas: { items: [{ kind: 'shape', shape: 'circle', x: 10, y: 10, w: 20, h: 20, cut: true }] } };
  assert.match(buildCustomPresetCss(cut), /\.ach\.active > \.aw-canvas > \.aw-card::before \{ animation: aw_zoom/);
  const held = buildCustomPresetCss(options, { editing: true });
  assert.match(held, /\.ach\.active::before \{ transform: scale\(1\.12\); \}/);
  assert.doesNotMatch(held, /animation: aw_zoom/);
  assert.match(buildPresetPreviewHtml(options), /--zoom-max: 4000ms/);
  assert.doesNotMatch(buildCustomPresetHtml(options), /--zoom-max: \d/);
});
