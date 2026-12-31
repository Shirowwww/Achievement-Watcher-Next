"use strict";

/*
  The user's notification duration, as the popup's whole time on screen. A longer one freezes the
  animations and the preset's own timers a moment in, a shorter one plays them faster, so the exit is
  always seen and ends on time. A scrolling line (class `marquee`) is left running, or a long
  description would stop halfway, and so is an endless animation: a glow keeps its own pace.
*/

// The latest moment the popup is frozen; its entrance is over by then.
const FREEZE_AT_MS = 3000;
// By then the preset has drawn its card, so its own time is known.
const DRAWN_MS = 300;
// The presets' engine shows 6 seconds when a page states no duration.
const DEFAULT_DURATION_MS = 6000;

// The page script, to run before the popup receives its payload: that is when a preset sets its timers.
function holdScript(durationMs) {
  const wanted = Math.max(0, Number(durationMs) || 0);
  return `(function(){
  var wanted=${wanted},meta=document.querySelector('meta[name="duration"]');
  var stated=Number(meta&&meta.content)||${DEFAULT_DURATION_MS};
  var start=performance.now(),later=window.setTimeout.bind(window);
  window.setTimeout=function(fn,ms){
    var args=Array.prototype.slice.call(arguments,2),wait=Number(ms)||0,own=natural(moving());
    if(wanted<own)wait*=wanted/own;
    else if(performance.now()-start+wait>freezeAt(own))wait+=wanted-own;
    return later.apply(null,[fn,wait].concat(args));
  };
  function freezeAt(own){return Math.min(${FREEZE_AT_MS},own/2);}
  function moving(){
    return document.getAnimations().filter(function(a){
      var el=a.effect&&a.effect.target;
      if(a.effect&&a.effect.getComputedTiming().iterations===Infinity)return false;
      return a.playState!=='finished'&&!(el&&el.classList&&el.classList.contains('marquee'));
    });
  }
  // An imported Steam Achievement Notifier theme states each card's time in its own CSS.
  function natural(list){
    for(var i=0;i<list.length;i++){
      var el=list[i].effect&&list[i].effect.target,css=el?getComputedStyle(el).getPropertyValue('--displaytime').trim():'';
      if(parseFloat(css)>0)return parseFloat(css)*(css.indexOf('ms')>0?1:1000);
    }
    return stated;
  }
  // Every 50 ms, for the animations a preset starts later too, and for a card whose time changes once
  // drawn: its speed follows, or a 3 s card seen at the engine's 10 s would close in a blink.
  var rates=new Map(),speed=setInterval(function(){
    moving().forEach(function(a){
      var rate=Math.max(1,natural([a])/wanted),before=rates.get(a)||1;
      if(rate===before)return;
      rates.set(a,rate);
      try{a.currentTime=Number(a.currentTime)*rate/before;a.playbackRate=rate;}catch(e){}
    });
  },50);
  later(function(){clearInterval(speed);},wanted);
  later(function(){
    var own=natural(moving()),extra=wanted-own;
    if(extra<=0)return;
    // Such a theme changes its text along the way: a longer time of its own beats a frozen moment.
    if(document.querySelector('meta[name="aw-san-engine"]')){
      var sheet=new CSSStyleSheet();
      sheet.replaceSync('*{--displaytime:'+wanted+'ms !important}');
      document.adoptedStyleSheets=document.adoptedStyleSheets.concat(sheet);
      return;
    }
    function pause(){moving().forEach(function(a){try{a.pause();}catch(e){}});}
    later(function(){
      pause();
      var hold=setInterval(pause,100);
      later(function(){clearInterval(hold);moving().forEach(function(a){try{a.play();}catch(e){}});},extra);
    },freezeAt(own)-(performance.now()-start));
  },${DRAWN_MS});
})();`;
}

// Until when the window refuses the preset's own close call, for a page that keeps time another way.
function frozenUntil(durationMs, now = Date.now()) {
  return now + Math.max(0, Number(durationMs) || 0);
}

module.exports = { holdScript, frozenUntil };
