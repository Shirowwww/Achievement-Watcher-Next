/*
  SAN's notification page (src/notify/base.ts, see SOURCES.md) inside an AW Next preset page: the
  same custom properties, body attributes and text slots, so SAN's cards in ./layouts read every
  option a theme carries. UMD so the pure parts run under node:test as well as inlined in the page.
*/
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.AWSanEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /*
    What changes with the base card a theme was built on. `partial` cards shift their text up a slot
    when the theme shows fewer than three lines; `fastBelow` cards play a quicker animation under
    that many seconds on screen; `score` cards print a gamerscore on their text lines.
  */
  const LAYOUTS = {
    default: { width: 300, height: 50 },
    xqjan: { width: 353, height: 58, fastBelow: 8 },
    steamdeck: { width: 300, height: 50, partial: true },
    epicgames: { width: 325, height: 100, partial: true, unit: ' XP', keepDecoration: true },
    xboxone: { width: 300, height: 50, fastBelow: 8, score: true },
    xbox360: { width: 300, height: 45, score: true, unit: 'G' },
    ps5: { width: 300, height: 50, partial: true },
    ps4: { width: 300, height: 45, offset: 0 },
    ps3: { width: 300, height: 65 },
    windows: { width: 300, height: 100 },
    gfwl: { width: 300, height: 75, offset: 0, score: true, unit: 'G' },
  };
  const LAYOUT_IDS = Object.keys(LAYOUTS);
  const FALLBACK_LAYOUT = 'default';

  // The element ids a layout fills; every layout carries all three, hidden or not.
  const TEXT_SLOTS = ['unlockmsg', 'title', 'desc'];

  // The elements the designer may move or hide (`awparts`), by the ids SAN's layouts give them. A
  // two-part card repeats its ids: both halves follow.
  // Fonts chosen in the designer sit beside the theme's own files under this prefix.
  const FONT_FILE_PREFIX = 'aw-font-';
  // The same for a picture chosen in the designer.
  const PICTURE_FILE_PREFIX = 'aw-picture-';
  // Cards name each weight of a typeface as a family of its own ("SST Light", "SST Medium"). The
  // bundled families that do not say theirs come last.
  const WEIGHT_WORDS = {
    thin: 100, extralight: 200, ultralight: 200, light: 300, regular: 400, normal: 400, book: 400, medium: 500,
    semibold: 600, demibold: 600, bold: 700, extrabold: 800, ultrabold: 800, black: 900, heavy: 900,
  };
  const WEIGHT_SUFFIX = /[ _-]+((?:extra|ultra|semi|demi)?[ _-]?(?:light|bold)|thin|regular|normal|book|medium|black|heavy)$/i;
  const UNSAID_WEIGHTS = { 'Titillium Web': 600, Roboto: 500, 'Open Sans': 500, 'Noto Sans': 300 };
  const PART_ELEMENTS = { unlockmsg: ['unlockmsg'], title: ['title'], desc: ['desc'], icon: ['achiconwrapper', 'iconbg'], logo: ['logo'], decoration: [] };
  // The cards draw the small trophy beside a line as a pseudo-element of one of these, on no element
  // of its own.
  const DECORATION_HOSTS = ['achcontent', 'xpwrapper'];

  // SAN's tier names for an unlock rate, rarest last.
  const TYPES = ['main', 'semi', 'rare', 'plat'];

  const BADGE_ANCHORS = {
    topleft: ['20%', '10%'],
    topcenter: ['50%', '10%'],
    topright: ['80%', '10%'],
    bottomleft: ['20%', '90%'],
    bottomcenter: ['50%', '90%'],
    bottomright: ['80%', '90%'],
  };

  // `custom` maps the ids of the cards a theme brought in its own package (index.js `sanLayouts`).
  function hasCustom(custom, id) {
    return Boolean(custom && typeof id === 'string' && Object.prototype.hasOwnProperty.call(custom, id) && custom[id]);
  }

  function layoutOf(id, custom) {
    if (hasCustom(custom, id)) return id;
    return Object.prototype.hasOwnProperty.call(LAYOUTS, id) ? id : FALLBACK_LAYOUT;
  }

  /*
    What a card is: a brought card keeps the switches of SAN's card of the same name (its page code
    keys them on the name), with its own size.
  */
  function layoutSpec(id, custom) {
    const base = LAYOUTS[id] || (hasCustom(custom, id) ? {} : LAYOUTS[FALLBACK_LAYOUT]);
    if (!hasCustom(custom, id)) return base;
    const own = custom[id];
    return Object.assign({}, base, {
      width: num(own.width, base.width || LAYOUTS[FALLBACK_LAYOUT].width),
      height: num(own.height, base.height || LAYOUTS[FALLBACK_LAYOUT].height),
      offset: num(own.offset, base.offset != null ? base.offset : 20),
    });
  }

  // Number(null) and Number('') are 0, which would read a missing setting as a real zero.
  function num(value, fallback) {
    if (value == null || value === '') return fallback;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  // A state's own size as a factor: SAN's scale setting runs from 10% to 1000%.
  function scaleOf(customisation) {
    return Math.min(1000, Math.max(10, num(customisation && customisation.scale, 100))) / 100;
  }

  // AW Next's own settings: the card's width and height as percentages of the theme's own.
  const CARD_STRETCH = { min: 70, max: 200 };
  // What SAN's window has beyond the card, both sides together, in pixels.
  const SAN_ROOM = 50;
  function stretchOf(customisation) {
    const factor = (value) => Math.min(CARD_STRETCH.max, Math.max(CARD_STRETCH.min, num(value, 100))) / 100;
    return { width: factor(customisation && customisation.awwidth), height: factor(customisation && customisation.awheight) };
  }

  // SAN's own defaults for its two rarity cut-offs, in percent.
  const DEFAULT_RARITY = 10;
  const DEFAULT_SEMIRARITY = 25;

  function cutOffs(thresholds) {
    return {
      rarity: num(thresholds && thresholds.rarity, DEFAULT_RARITY),
      semirarity: num(thresholds && thresholds.semirarity, DEFAULT_SEMIRARITY),
    };
  }

  /*
    Which of the four SAN themes paints this unlock. A completion is always `plat`; otherwise the
    unlock rate against the theme's own two cut-offs, and an unknown rate is an ordinary unlock.
  */
  function notifyType(percent, thresholds, platinum) {
    if (platinum) return 'plat';
    if (percent == null || percent === '') return 'main';
    const value = Number(percent);
    if (!Number.isFinite(value)) return 'main';
    const cut = cutOffs(thresholds);
    if (value <= cut.rarity) return 'rare';
    if (value <= cut.semirarity) return 'semi';
    return 'main';
  }

  /*
    The state for AW Next's own rarity tier, so an imported theme follows the cut-offs and the mode
    set in AW Next like every other preset. Rare mode grades only the rarest: gold and silver are
    SAN's rare, bronze its semi-rare. Trophy mode grades everything, one state per grade. A payload
    with no tier at all (from an older build) falls back to the theme's own cut-offs.
  */
  const TIER_STATE = { platinum: 'plat', gold: 'rare', silver: 'semi', bronze: 'main' };
  function stateOf(opts) {
    const o = opts || {};
    if (o.platinum || o.tier === 'platinum') return 'plat';
    if (typeof o.tier !== 'string') return notifyType(o.percent, o.thresholds, false);
    if (o.tier === 'bronze' && o.mode !== 'trophy') return 'semi';
    if (o.tier === 'silver' && o.mode !== 'trophy') return 'rare';
    return TIER_STATE[o.tier] || 'main';
  }

  // The tier a state paints its per-tier pictures and glow with, as SAN pairs them.
  const STATE_TIER = { plat: 'gold', rare: 'gold', semi: 'silver', main: 'bronze' };
  const PICTURE_TIERS = ['bronze', 'silver', 'gold'];

  // bronze/silver/gold for an unlock rate, by the same two cut-offs.
  function tierOf(percent, thresholds) {
    const value = num(percent, 100);
    const cut = cutOffs(thresholds);
    if (value <= cut.rarity) return 'gold';
    if (value <= cut.semirarity) return 'silver';
    return 'bronze';
  }

  /*
    The tier the per-tier pictures and colours are drawn in. SAN grades them by the unlock rate, so
    its state and its picture always agree; AW Next's tier is the grade shown to the user, so a
    silver unlock gets the silver trophy even though rare mode paints it with SAN's rare state.
    `fixed` is the preset's own choice to always show one tier.
  */
  function pictureTier(opts) {
    const o = opts || {};
    if (PICTURE_TIERS.indexOf(o.fixed) !== -1) return o.fixed;
    if (o.platinum || o.tier === 'platinum') return 'gold';
    if (typeof o.tier !== 'string') return tierOf(o.percent, o.thresholds);
    return PICTURE_TIERS.indexOf(o.tier) !== -1 ? o.tier : 'bronze';
  }

  function cardIcons(c) {
    return (c.customicons && c.customicons[c.preset]) || {};
  }

  // One picture, or the one of a bronze/silver/gold triple that matches the tier.
  function iconForTier(value, tier) {
    const picked = Array.isArray(value) ? value[tier === 'bronze' ? 0 : tier === 'silver' ? 1 : 2] : value;
    return typeof picked === 'string' ? picked : '';
  }

  /*
    The trophy picture the theme puts beside a title for this tier (its card's decoration), even
    where the theme hides it on the popup, so the enlarged card can show it; '' when it has none.
  */
  function trophyPicture(customisation, tier, url) {
    const name = iconForTier(cardIcons(customisation || {}).decoration, tier);
    return name ? String((url || String)(name) || '') : '';
  }

  // AW Next's own states, each of which a preset may give a theme of its own.
  const AW_STATES = ['normal', 'bronze', 'silver', 'gold', 'platinum'];
  const TYPE_AW_STATE = { plat: 'platinum', rare: 'gold', semi: 'silver', main: 'normal' };

  function awStateOf(opts) {
    const o = opts || {};
    if (o.platinum || o.tier === 'platinum') return 'platinum';
    if (typeof o.tier !== 'string') return TYPE_AW_STATE[notifyType(o.percent, o.thresholds, false)];
    return PICTURE_TIERS.indexOf(o.tier) !== -1 ? o.tier : 'normal';
  }

  // A notification payload as the unlock the functions here read: AW Next's tier and rarity mode.
  function unlockOf(data) {
    const d = data || {};
    return { tier: d.rarityTier, mode: d.rarityMode, platinum: d.isPlatinum, percent: d.unlockRate != null ? d.unlockRate : d.rarityPercent };
  }

  /*
    The theme that draws one unlock: the one the preset gave that AW Next state, else the SAN state's
    own, else `main`. `type` stays SAN's state, which decides the wording (a completion's lines).
  */
  function customisationFor(theme, opts) {
    const t = theme || {};
    const o = Object.assign({}, opts || {}, { thresholds: t.thresholds });
    const type = stateOf(o);
    const state = awStateOf(o);
    const own = t.states && Object.prototype.hasOwnProperty.call(t.states, state) ? t.states[state] : null;
    const types = t.types || {};
    return { type: type, state: state, customisation: own || types[type] || types.main || {} };
  }

  /*
    The three lines a popup prints. SAN's "custom text" replaces any of them with a fixed string or
    the game's title; a completion has its own wording. `strings` holds the localized defaults.
    A real platinum (the game's own trophy) keeps its name and description: SAN's 100% look has no
    such trophy, so the fixed title and description it carries were written for the plain 100%.
  */
  function textLines(customisation, info, strings) {
    const c = customisation || {};
    const s = strings || {};
    const platinum = info.type === 'plat';
    const realPlatinum = platinum && info.realPlatinum === true;
    const sanCompletion = platinum && !realPlatinum;
    const gameName = String(info.gameName || '').trim();
    const game = gameName || s.gameTitle || '';
    // A plain 100% names the game it completes, as AW Next's own platinum popup does.
    const title = (sanCompletion && (gameName || s.gameComplete)) || String(info.title || '');
    const desc = (sanCompletion && s.gameCompleteDesc) || String(info.desc || '');
    const vars = textVariables(info, { game: game, title: title, desc: desc, platinum: platinum });
    const custom = (slot) => {
      if (!c.usecustomtext) return '';
      if (c['usegametitle' + slot]) return game;
      const raw = String(c['customtext' + slot] || '');
      if (realPlatinum && slot !== 'unlockmsg' && !/\{\w+\}/.test(raw)) return '';
      if (!/\{\w+\}/.test(raw)) return raw;
      // An empty variable must not leave a double space behind ("all {total} achievements").
      return raw
        .replace(/\{(\w+)\}/g, (match, key) => (Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : match))
        .replace(/ {2,}/g, ' ')
        .trim();
    };
    return {
      unlockmsg: custom('unlockmsg') || (platinum ? s.congrats : s.unlocked) || '',
      title: custom('title') || title,
      desc: custom('desc') || desc,
    };
  }

  /*
    Newer SAN's custom text variables ({game}, {percent}...). {total} is the game's count ("12/50")
    and {totalpercent} its share; both read empty for a source that tells no count.
  */
  function textVariables(info, lines) {
    const count = info.game || {};
    const unlocked = num(count.unlocked, NaN);
    const total = num(count.total, NaN);
    const counted = unlocked >= 0 && total > 0 && unlocked <= total;
    return {
      game: lines.game,
      title: lines.title,
      desc: lines.desc,
      progresslbl: '',
      percent: lines.platinum ? '100%' : knownRate(info.percent) ? percentValue(info.percent) + '%' : '',
      emulator: '',
      total: counted ? unlocked + '/' + total : '',
      totalpercent: lines.platinum ? '100%' : counted ? Math.floor((unlocked / total) * 100) + '%' : '',
    };
  }

  // A theme that prints the rate through {percent} has it already: SAN's own suffix would repeat it.
  function printsPercent(customisation) {
    const c = customisation || {};
    return Boolean(c.usecustomtext) && ['unlockmsg', 'title', 'desc'].some((slot) => /\{percent\}/.test(String(c['customtext' + slot] || '')));
  }

  // The percentage as SAN prints it: one decimal, never below 0.1.
  function percentValue(percent) {
    return Math.max(Math.round(num(percent, 0) * 10) / 10, 0.1);
  }

  // SAN always has a rate. With none (an emulator, a test), the score reads like SAN's own test popup.
  const UNKNOWN_RATE = 50;
  function knownRate(percent) {
    return num(percent, null) !== null;
  }
  function scoreRate(percent) {
    return knownRate(percent) ? percentValue(percent) : UNKNOWN_RATE;
  }

  /*
    Every custom property SAN's page sets, from one customisation. `ctx.url(value)` turns a theme
    asset into something a stylesheet can load; nothing here touches the DOM.
  */
  function computeProperties(customisation, ctx) {
    const c = customisation || {};
    const url = ctx.url || ((value) => value);
    const percent = num(ctx.percent, 100);
    const thresholds = ctx.thresholds || {};
    const tier = ctx.tier || tierOf(percent, thresholds);
    const scale = num(c.scale, 100) / 100;
    const spec = layoutSpec(layoutOf(c.preset, ctx.layouts), ctx.layouts);
    const props = {};
    const set = (name, value) => {
      props['--' + name] = value;
    };
    const cssUrl = (value) => {
      const resolved = value ? url(value) : '';
      return resolved ? "url('" + String(resolved).replace(/['\\]/g, '\\$&') + "')" : '';
    };
    const byTier = (bronze, silver, gold) => (tier === 'bronze' ? bronze : tier === 'silver' ? silver : gold);
    const sizeOf = (key) => (c.usecustomfontsizes ? num(c[key], 100) : num(c.fontsize, 100)) / 100;
    const colorOf = (key) => (c.usecustomfontcolors ? c[key] : c.fontcolor);

    set('displaytime', num(c.displaytime, 10) + 's');
    set('scale', String(scale));
    set('gradientangle', num(c.gradientangle, 90) + 'deg');
    set('bgimg', ctx.background ? cssUrl(ctx.background) : 'none');
    set('bgimgbrightness', num(c.bgimgbrightness, 100) + '%');
    set('brightness', num(c.brightness, 100) + '%');
    set('roundness', (num(c.roundness, 25) / 4) * scale + 'px');
    set('fontsize', String(c.usecustomfontsizes ? 1 : num(c.fontsize, 100) / 100));
    set('opacity', String(num(c.opacity, 100) / 100));
    set('iconroundness', num(c.iconroundness, 0) === 100 ? '50%' : (num(c.iconroundness, 0) / 6) * scale + 'px');
    set('fontoutline', c.fontoutline ? scale * num(c.fontoutlinescale, 1) + 'px ' + c.fontoutlinecolor : 'none');
    set(
      'fontshadow',
      c.fontshadow
        ? ('drop-shadow(' + num(c.fontshadowx, 0) + 'px ' + num(c.fontshadowy, 0) + 'px ' + scale * num(c.fontshadowscale, 1.5) + 'px ' + c.fontshadowcolor + ') ').repeat(3)
        : 'none'
    );

    // The logo and decoration a base card draws, per card, optionally one picture per tier.
    const icons = cardIcons(c);
    const iconUrl = (kind) => {
      const which = kind === 'logo' && icons.decoration && c.replacelogo ? 'decoration' : kind;
      return cssUrl(iconForTier(icons[which], tier));
    };
    set('logo', iconUrl('logo'));
    set('decoration', iconUrl('decoration'));
    set('decorationdisplaytype', 'block');

    set('gs', c.usepercent ? percent.toFixed(1) : String(100 - Math.round(percent / 5) * 5));
    set('unit', c.usepercent ? '%' : spec.unit || '');
    set('raritycolor', byTier('#a05526', '#828282', '#b4904a'));
    set('hiddenicon', c.hiddenicon ? cssUrl(c.hiddenicon) : ctx.lockIcon ? cssUrl(ctx.lockIcon) : 'none');
    set('glow', c.glow ? 'drop-shadow(' + (num(c.glowx, 0) * scale) / 10 + 'px ' + (num(c.glowy, 0) * scale) / 10 + 'px var(--glowsize) var(--glowcolor))' : 'none');
    set('glowsize', (num(c.glowsize, 50) / 100) * 0.6 + 'rem');
    set('glowcolor', c.glowrarity ? byTier(c.glowcolorbronze, c.glowcolorsilver, c.glowcolorgold) : c.glowcolor);
    set('glowanim', c.glow && c.glowanim && c.glowanim !== 'off' ? c.glowanim + ' calc(var(--transition) * var(--glowspeed)) linear infinite' : 'none');
    set('glowspeed', String(num(c.glowspeed, 50)));
    set('blur', (num(c.blur, 0) * scale) / 50 + 'px');
    set('mask', c.mask && c.maskimg ? cssUrl(c.maskimg) + ' center / cover no-repeat' : 'none');
    set('outline', c.useoutline ? c.outline || 'solid' : 'none');
    set('outlinecolor', c.outlinecolor);
    set('outlinewidth', (num(c.outlinewidth, 50) / 25) * scale + 'px');

    const anchor = BADGE_ANCHORS[c.percentbadgepos] || BADGE_ANCHORS.bottomcenter;
    const badgeX = num(c.percentbadgex, 0) * scale;
    const badgeY = num(c.percentbadgey, 0) * scale;
    set('badgeposx', 'calc(' + anchor[0] + ' + ' + badgeX + 'px) calc(' + (100 - parseInt(anchor[0], 10)) + '% - ' + badgeX + 'px)');
    set('badgeposy', 'calc(' + anchor[1] + ' + ' + badgeY + 'px) 0');
    set('badgecolor', String(c.percentbadgecolor || ''));
    set('badgefontcolor', String(c.percentbadgefontcolor || ''));
    set('badgesize', (num(c.percentbadgefontsize, 100) / 10) * scale + 'px');
    const badgeRound = num(c.percentbadgeroundness, 50);
    set('badgeroundness', badgeRound === 100 ? '50%' : num(c.percentbadgefontsize, 100) / 4 / (badgeRound / 10) + 'px');
    set('badgeimg', c.percentbadgeimg ? cssUrl(byTier(c.percentbadgeimgbronze, c.percentbadgeimgsilver, c.percentbadgeimggold)) || ctx.badgeIcon || 'none' : 'none');

    set('iconscale', String(num(c.iconscale, 100) / 100));
    set('iconshadowcolor', String(c.iconshadowcolor || ''));
    set('iconanimcolor', String(c.iconanimcolor || ''));
    set('logoscale', String(num(c.logoscale, 100) / 100));
    set('decorationscale', String(num(c.decorationscale, 100) / 100));
    set('unlockmsgfontsize', String(sizeOf('unlockmsgfontsize')));
    set('titlefontsize', String(sizeOf('titlefontsize')));
    set('descfontsize', String(sizeOf('descfontsize')));
    set('unlockmsgfontcolor', String(colorOf('unlockmsgfontcolor') || ''));
    set('titlefontcolor', String(colorOf('titlefontcolor') || ''));
    set('descfontcolor', String(colorOf('descfontcolor') || ''));
    const border = c.iconborderrarity ? byTier(c.iconborderimgbronze, c.iconborderimgsilver, c.iconborderimg) : c.iconborderimg;
    set('iconborder', c.showiconborder ? cssUrl(border) : '');
    set('iconborderpos', c.iconborderpos === 'back' ? '-1' : '99');
    set('iconborderscale', String(num(c.iconborderscale, 100) / 100));
    set('iconborderx', String(num(c.iconborderx, 0)));
    set('iconbordery', String(num(c.iconbordery, 0)));
    set('textvspace', String(num(c.textvspace, 0)));

    for (const key of ['primarycolor', 'secondarycolor', 'tertiarycolor', 'fontcolor']) set(key, String(c[key] || ''));

    // A theme that hides its decoration hides the slot too, except on the card whose layout is built
    // around it.
    if (!num(c.decorationpos, 0) && !spec.keepDecoration) {
      set('decoration', 'none');
      set('decorationdisplaytype', 'none');
    }
    set('decorationindex', String(num(c.decorationpos, 0)));
    return props;
  }

  /*
    The body attributes a layout styles against: the state, the background style, the screen
    position, and a few switches. Returned as a list so the page and the tests read the same thing.
  */
  function bodyAttributes(customisation, ctx) {
    const c = customisation || {};
    const layout = layoutSpec(layoutOf(c.preset, ctx.layouts), ctx.layouts);
    const attrs = [ctx.type || 'main'];
    if (!c.iconanim) attrs.push('noiconanim');
    if (ctx.notify1line) attrs.push('notify1line');
    if (c.decorationshadow === false) attrs.push('nodecorationshadow');
    if (layout.fastBelow && num(c.displaytime, 10) < layout.fastBelow) attrs.push('fastanim');
    if (c.bgstyle) attrs.push(String(c.bgstyle));
    if (c.bgonly) attrs.push('bgonly');
    if (ctx.pos) attrs.push(String(ctx.pos));
    return attrs.filter((name) => /^[a-z][a-z0-9-]*$/.test(name));
  }

  /*
    What goes in each text slot: the decoration, lock and percentage are placed by their own
    position number (1-3) next to the line in that position. Returned as data, built into nodes by
    the page, so a theme's text is never parsed as markup.
  */
  function slotContents(customisation, ctx) {
    const c = customisation || {};
    const lines = ctx.lines || {};
    const elems = (Array.isArray(c.elems) ? c.elems : TEXT_SLOTS).filter((elem) => elem !== null && TEXT_SLOTS.includes(elem));
    const all = elems.length === 3;
    const shift = layoutSpec(layoutOf(c.preset, ctx.layouts), ctx.layouts).partial && !all ? 1 : 0;
    const placements = { unlockmsg: [1, 0], title: [2 - shift, 1 - shift], desc: [3 - shift, 2 - shift] };
    const at = (key, pos) => num(c[key + 'pos'], 0) !== 0 && num(c[key + 'pos'], 0) === pos;
    const slots = {};
    for (const slot of TEXT_SLOTS) {
      const [pos, index] = placements[slot];
      const text = elems[index] ? String(lines[elems[index]] || '') : '';
      const percent = at('percent', pos) && ctx.percentText ? ' ' + ctx.percentText : '';
      if (!text && !percent.trim()) {
        slots[slot] = null;
        continue;
      }
      slots[slot] = {
        decoration: at('decoration', pos),
        hiddenIcon: at('hiddenicon', pos) && Boolean(c.showhiddenicon) && Boolean(ctx.hidden),
        text: text,
        percent: percent,
      };
    }
    return { slots: slots, alldetails: all };
  }

  // The " (12.3%)" SAN appends to a line, or '' when its setting says not to. `dash` is the Xbox
  // Series X runtime's " - 12.3%" for a rare unlock.
  function percentSuffix(customisation, ctx) {
    if ((customisation && customisation.percentbadge) || !knownRate(ctx.percent) || printsPercent(customisation)) return '';
    const show = ctx.showpercent || 'rareonly';
    const type = ctx.type;
    const shown = ((type === 'main' || type === 'semi') && show === 'all') || (type === 'rare' && show !== 'off');
    if (!shown) return '';
    return ctx.dash && type === 'rare' ? '- ' + percentValue(ctx.percent) + '%' : '(' + percentValue(ctx.percent) + '%)';
  }

  // ---- the page ----------------------------------------------------------------------------------

  function fillSlot(element, content) {
    while (element.firstChild) element.removeChild(element.firstChild);
    if (!content) return;
    const doc = element.ownerDocument;
    const marker = (id) => {
      const span = doc.createElement('span');
      span.id = id;
      return span;
    };
    if (content.decoration) element.appendChild(marker('decoration'));
    if (content.hiddenIcon) element.appendChild(marker('hiddenicon'));
    if (content.text) element.appendChild(doc.createTextNode(content.text));
    if (content.percent) element.appendChild(doc.createTextNode(content.percent));
    // A slot whose only content would be its markers is left empty, as an unused line.
    if (!element.textContent) while (element.firstChild) element.removeChild(element.firstChild);
  }

  // Through `translate`, which adds to the transforms SAN's own animations play on the same element.
  // A card may bring a stylesheet that fixes its colours: those changed in the designer go before it.
  function applyChosenColours(doc, c, props) {
    const own = c.awown;
    if (!own || typeof own !== 'object') return;
    const paint = (id, name, value) => {
      for (const element of doc.querySelectorAll('#' + id)) element.style.setProperty(name, value, 'important');
    };
    const colourOf = (look, key) => (look.usecustomfontcolors ? look[key] : look.fontcolor);
    for (const line of ['unlockmsg', 'title', 'desc']) {
      const key = line + 'fontcolor';
      if (props['--' + key] && colourOf(c, key) !== colourOf(own, key)) paint(line, 'color', props['--' + key]);
    }
    const chosenPicture = c.bgstyle === 'bgimg' && String(c.bgimg || '').indexOf('assets/' + PICTURE_FILE_PREFIX) === 0;
    if (!chosenPicture && !['bgstyle', 'primarycolor', 'secondarycolor', 'gradientangle'].some((key) => c[key] !== own[key])) return;
    if (c.bgstyle === 'solid') {
      paint('bg', 'background-image', 'none');
      paint('bg', 'background-color', props['--primarycolor']);
    } else if (c.bgstyle === 'gradient') {
      paint('bg', 'background-image', 'linear-gradient(' + props['--gradientangle'] + ', ' + props['--primarycolor'] + ', ' + props['--secondarycolor'] + ')');
    } else if (c.bgstyle === 'gameart' || c.bgstyle === 'bgimg') {
      paint('bg', 'background', props['--bgimg'] + ' center / cover no-repeat');
      if (c.bgstyle === 'bgimg') paint('bg', 'filter', 'brightness(' + props['--bgimgbrightness'] + ')');
    }
  }

  // The typeface a family name stands for, and the weight it holds.
  function faceOf(family) {
    const suffix = WEIGHT_SUFFIX.exec(family);
    if (!suffix) return { family: family, typeface: family.toLowerCase(), weight: UNSAID_WEIGHTS[family] || 400 };
    return { family: family, typeface: family.slice(0, suffix.index).toLowerCase(), weight: WEIGHT_WORDS[suffix[1].toLowerCase().replace(/[ _-]/g, '')] };
  }

  const unquoted = (name) => name.trim().replace(/^["']|["']$/g, '');

  // The closest face to `weight` in the typeface a line is drawn with, or null when the browser picks
  // among the family's own weights itself, or the card brings one unknown font file.
  function closestFace(doc, drawn, weight) {
    const faces = [];
    // A card may declare a font AW Next also bundles: two copies of one weight are still one face.
    const ownWeights = new Set();
    doc.fonts.forEach((face) => {
      const family = unquoted(face.family);
      if (family === drawn) ownWeights.add(face.weight);
      faces.push(faceOf(family));
    });
    if (ownWeights.size !== 1 || /\d\s+\d/.test([...ownWeights][0]) || drawn === 'customfont') return null;
    const typeface = faceOf(drawn).typeface;
    const away = (face) => Math.abs(face.weight - weight);
    return faces.filter((face) => face.typeface === typeface).sort((a, b) => away(a) - away(b) || a.weight - b.weight)[0];
  }

  /*
    The font and weight chosen for a line, over whatever the card's stylesheet says. A font is loaded
    from the preset's own copy; a variable one, told by its usual name, opens its whole weight range.
  */
  function applyChosenFonts(doc, c, url) {
    let faces = '';
    for (const line of ['unlockmsg', 'title', 'desc']) {
      const file = c[line + 'awfont'];
      const weight = c[line + 'awweight'];
      if (!file && !weight) continue;
      const family = 'aw-line-' + line;
      if (file) {
        const range = /variable|wght/i.test(file) ? ' font-weight: 100 900;' : '';
        const source = String(url('assets/' + FONT_FILE_PREFIX + file)).replace(/["\\]/g, '\\$&');
        faces += '@font-face { font-family: "' + family + '"; src: url("' + source + '");' + range + ' font-display: block; }\n';
      }
      for (const element of doc.querySelectorAll('#' + line)) {
        if (file) element.style.setProperty('font-family', '"' + family + '", "Segoe UI", sans-serif', 'important');
        if (weight) element.style.setProperty('font-weight', weight, 'important');
        if (file || !weight) continue;
        const families = doc.defaultView.getComputedStyle(element).fontFamily;
        const drawn = families.split(',').map(unquoted).find((name) => name !== 'customfont' || c.customfont);
        const face = closestFace(doc, drawn, Number(weight));
        if (!face) continue;
        element.style.setProperty('font-family', '"' + face.family + '", ' + families, 'important');
        // Already that bold: asking again would have the browser thicken it.
        if (face.weight >= Number(weight)) element.style.setProperty('font-weight', 'normal', 'important');
      }
    }
    return faces;
  }

  function placeDecoration(doc, place) {
    if (!place || typeof place !== 'object') return;
    const rules = [];
    if (place.x || place.y) rules.push('translate: ' + num(place.x, 0) + 'px ' + num(place.y, 0) + 'px !important;');
    if (place.hidden === true) rules.push('visibility: hidden !important;');
    if (!rules.length) return;
    const style = doc.createElement('style');
    style.id = 'aw-san-decoration';
    style.textContent = DECORATION_HOSTS.map((id) => '#' + id + '::before').join(', ') + ' { ' + rules.join(' ') + ' }';
    doc.head.appendChild(style);
  }

  function placeParts(doc, parts) {
    if (!parts || typeof parts !== 'object') return;
    placeDecoration(doc, parts.decoration);
    for (const part of Object.keys(PART_ELEMENTS)) {
      const place = parts[part];
      if (!place || typeof place !== 'object') continue;
      const shift = num(place.x, 0) + 'px ' + num(place.y, 0) + 'px';
      for (const id of PART_ELEMENTS[part]) {
        for (const element of doc.querySelectorAll('#' + id)) {
          if (place.x || place.y) element.style.translate = shift;
          if (place.hidden === true) element.style.visibility = 'hidden';
        }
      }
    }
  }

  /*
    Draws one notification. `opts.layoutHtml` is the base card's markup; `opts.customisation` the
    theme for this state with every asset already resolved through `opts.url`. Calls `opts.onEnd`
    when the card has played out and faded, which is when the host closes the window.
  */
  function render(opts) {
    const doc = opts.document || document;
    const body = doc.body;
    const html = doc.documentElement;
    const c = Object.assign({}, opts.customisation || {});
    const custom = opts.layouts || null;
    c.preset = layoutOf(c.preset, custom);
    const spec = layoutSpec(c.preset, custom);
    // The state's own scale zooms the card, as SAN's window does; the host's page zoom (AW Next's
    // size setting) comes on top. The properties below are then computed at the design size.
    const zoom = scaleOf(c);
    if (zoom !== 1) {
      body.style.zoom = String(zoom);
      html.style.setProperty('--sanzoom', String(zoom));
    }
    c.scale = 100;
    const info = opts.info || {};
    const type = TYPES.includes(info.type) ? info.type : 'main';

    for (const name of bodyAttributes(c, { type: type, notify1line: opts.notify1line, pos: opts.pos, layouts: custom })) body.setAttribute(name, '');

    const mount = doc.getElementById('aw-san-card') || body;
    mount.insertAdjacentHTML('beforeend', opts.layoutHtml || '');
    const meta = mount.querySelector('meta[width]');
    // getAttribute answers null for a missing attribute, and Number(null) is 0, not "absent".
    const attr = (name, fallback) => (meta && meta.hasAttribute(name) ? num(meta.getAttribute(name), fallback) : fallback);
    const dims = {
      width: attr('width', spec.width),
      height: attr('height', spec.height),
      offset: attr('offset', spec.offset != null ? spec.offset : 20),
    };
    // The texts are sized from the card's own dimensions: they keep their size as it changes.
    const stretch = stretchOf(c);
    if (stretch.width !== 1) {
      html.style.setProperty('--sanvw', (dims.width + SAN_ROOM) / 100 + 'px');
      dims.width = Math.round(dims.width * stretch.width);
    }
    if (stretch.height !== 1) {
      html.style.setProperty('--sanvh', (dims.height + SAN_ROOM) / 100 + 'px');
      dims.height = Math.round(dims.height * stretch.height);
    }
    html.style.setProperty('--notifywidth', dims.width + 'px');
    html.style.setProperty('--notifyheight', dims.height + 'px');

    const url = opts.url || ((value) => value);
    let icon = info.icon || '';
    if (c.usecustomimgicon && c.customimgicon) icon = url(c.customimgicon);
    else if (c.usegameicon) icon = (c.gameicontype === 'logo' ? info.gameLogo : info.gameIcon) || info.icon || '';
    // SAN's completion popup shows the theme's own 100% picture, unless the game has a real platinum.
    else if (type === 'plat' && !(info.realPlatinum && icon) && c.customicons && typeof c.customicons.plat === 'string' && c.customicons.plat)
      icon = url(c.customicons.plat);
    for (const img of doc.querySelectorAll('#achicon')) {
      if (icon) img.setAttribute('src', icon);
      else img.removeAttribute('src');
    }

    const percent = percentValue(info.percent);
    const thresholds = opts.thresholds || {};
    if (c.percentbadge && knownRate(info.percent)) {
      for (const wrapper of doc.querySelectorAll('.wrapper#achiconwrapper')) {
        const badge = doc.createElement('span');
        badge.id = 'badge';
        if (c.percentbadgeimg) badge.setAttribute('badgeimg', '');
        else badge.textContent = percent + '%';
        wrapper.appendChild(badge);
      }
    }

    const lines = textLines(c, Object.assign({}, info, { type: type }), opts.strings);
    const placed = slotContents(c, {
      layouts: custom,
      lines: lines,
      hidden: info.hidden,
      percentText: percentSuffix(c, { type: type, percent: info.percent, showpercent: opts.showpercent, dash: opts.percentDash === true }),
    });
    body.toggleAttribute('alldetails', placed.alldetails);
    for (const slot of TEXT_SLOTS) {
      const element = doc.getElementById(slot);
      if (element) fillSlot(element, placed.slots[slot]);
    }
    placeParts(doc, c.awparts);

    let background = '';
    if (c.bgstyle === 'bgimg') background = c.bgachicon ? icon : c.bgimg ? url(c.bgimg) : '';
    else if (c.bgstyle === 'gameart') background = info.gameArt || '';

    const props = computeProperties(c, {
      layouts: custom,
      url: url,
      percent: scoreRate(info.percent),
      tier: PICTURE_TIERS.indexOf(opts.tier) !== -1 ? opts.tier : STATE_TIER[type],
      thresholds: thresholds,
      background: background,
      lockIcon: opts.lockIcon,
      badgeIcon: opts.badgeIcon,
    });

    // Score cards print the gamerscore from attributes, on a dedicated wrapper or their text lines.
    if (spec.score || doc.getElementById('xpwrapper')) {
      const wrapper = doc.getElementById('xpwrapper');
      const targets = wrapper ? [wrapper] : [doc.getElementById('title'), doc.getElementById('desc')];
      if (targets.every(Boolean)) {
        for (const target of targets) {
          target.setAttribute('gs', props['--gs']);
          target.setAttribute('unit', props['--unit']);
        }
      }
    }

    let fontCss = applyChosenFonts(doc, c, url);
    if (c.customfont) {
      fontCss +=
        '@font-face { font-family: "customfont"; src: url("' + String(url(c.customfont)).replace(/["\\]/g, '\\$&') + '"); }\n' +
        '.wrapper#achcont > .wrapper#achcontent { font-family: "customfont" !important; }';
    }
    if (fontCss) {
      const face = doc.createElement('style');
      face.id = 'aw-san-font';
      face.textContent = fontCss;
      doc.head.appendChild(face);
    }

    for (const name of Object.keys(props)) html.style.setProperty(name, props[name]);
    html.style.setProperty('--bodyopacity', '1');
    applyChosenColours(doc, c, props);

    // The card says when it is done: SAN's `animend` runs for the display time, then the page fades.
    let ended = false;
    const finish = () => {
      if (ended) return;
      ended = true;
      if (typeof opts.onEnd === 'function') opts.onEnd();
    };
    // The designer's live preview draws many cards on one page: only the last one may end it.
    if (body.awSanEnd) body.removeEventListener('animationend', body.awSanEnd);
    body.awSanEnd = (event) => {
      if (event.animationName !== 'animend') return;
      body.addEventListener('transitionend', (fade) => {
        if (fade.propertyName === 'opacity') finish();
      });
      html.style.setProperty('--bodyopacity', '0');
      // A layout without a fade transition would never answer; give it the transition's own length.
      setTimeout(finish, 1500);
    };
    body.addEventListener('animationend', body.awSanEnd);

    const images = Array.from(doc.querySelectorAll('img'));
    if (background) {
      const probe = new doc.defaultView.Image();
      probe.src = background;
      images.push(probe);
    }
    return { dims: dims, type: type, images: images };
  }

  // Resolves once every picture the card needs has loaded or failed, so the first frame is whole.
  function whenImagesSettle(images, timeoutMs) {
    const pending = (images || []).filter((img) => img && img.getAttribute && img.getAttribute('src') && !img.complete);
    if (!pending.length) return Promise.resolve();
    return new Promise((resolve) => {
      let left = pending.length;
      const done = () => {
        left -= 1;
        if (left <= 0) resolve();
      };
      for (const img of pending) {
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
      }
      setTimeout(resolve, timeoutMs || 3000);
    });
  }

  return {
    LAYOUTS: LAYOUTS,
    LAYOUT_IDS: LAYOUT_IDS,
    TYPES: TYPES,
    TEXT_SLOTS: TEXT_SLOTS,
    PART_ELEMENTS: PART_ELEMENTS,
    DECORATION_HOSTS: DECORATION_HOSTS,
    FONT_FILE_PREFIX: FONT_FILE_PREFIX,
    PICTURE_FILE_PREFIX: PICTURE_FILE_PREFIX,
    faceOf: faceOf,
    placeParts: placeParts,
    layoutOf: layoutOf,
    layoutSpec: layoutSpec,
    scaleOf: scaleOf,
    stretchOf: stretchOf,
    CARD_STRETCH: CARD_STRETCH,
    notifyType: notifyType,
    stateOf: stateOf,
    tierOf: tierOf,
    pictureTier: pictureTier,
    trophyPicture: trophyPicture,
    AW_STATES: AW_STATES,
    awStateOf: awStateOf,
    unlockOf: unlockOf,
    customisationFor: customisationFor,
    textLines: textLines,
    percentValue: percentValue,
    scoreRate: scoreRate,
    percentSuffix: percentSuffix,
    computeProperties: computeProperties,
    bodyAttributes: bodyAttributes,
    slotContents: slotContents,
    render: render,
    whenImagesSettle: whenImagesSettle,
  };
});
