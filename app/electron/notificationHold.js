'use strict';

/*
  The user's notification duration: the popup is held on screen by freezing its animations a little
  after it opened, for that long, then letting them play out. A scrolling line (class `marquee`) is
  left running, or a long description would stop halfway through the hold.
*/

// How long after the popup opens its animations are frozen.
const FREEZE_AFTER_MS = 3000;
// Room left after the hold for the preset's exit before its own close call goes through.
const EXIT_TAIL_MS = 1200;

// The page script that does it, for executeJavaScript (an interval catches newly started animations).
function holdScript(holdMs, freezeAfterMs = FREEZE_AFTER_MS) {
  const hold = Math.max(0, Number(holdMs) || 0);
  const after = Math.max(0, Number(freezeAfterMs) || 0);
  return (
    '(function(){var F=' + after + ',H=' + hold + ';' +
    'function scrolls(a){var el=a.effect&&a.effect.target;return !!(el&&el.classList&&el.classList.contains("marquee"));}' +
    'function all(){try{return document.getAnimations?document.getAnimations().filter(function(a){return !scrolls(a);}):[];}catch(e){return [];}}' +
    'setTimeout(function(){' +
    'all().forEach(function(a){try{a.pause();}catch(e){}});' +
    'var iv=setInterval(function(){all().forEach(function(a){try{a.pause();}catch(e){}});},100);' +
    'setTimeout(function(){clearInterval(iv);all().forEach(function(a){try{a.play();}catch(e){}});},H);' +
    '},F);})();'
  );
}

// Until when the window must refuse the preset's own close call.
function frozenUntil(holdMs, now = Date.now()) {
  return now + FREEZE_AFTER_MS + Math.max(0, Number(holdMs) || 0) + EXIT_TAIL_MS;
}

module.exports = { holdScript, frozenUntil, FREEZE_AFTER_MS, EXIT_TAIL_MS };
