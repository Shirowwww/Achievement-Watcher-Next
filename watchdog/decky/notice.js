'use strict';

const { buildToastNotification } = require('../notification/transport/toast.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');
const { noticeStyle } = require(sharedAppModulePath('util/deckyToast.js'));

const KINDS = ['achievement', 'progress', 'playtime', 'platinum'];
const MAX_TEXT = 2000;

const text = (value) => (value == null ? '' : String(value).slice(0, MAX_TEXT));

/*
  The Steam toast for one notification, worded by the same builder as AW's own toast: the app's
  language, its progress count, its mute rules. Steam plays its sound only when AW would have
  played no file of its own; a chosen sound is played by AW once Steam took the toast.
  `look` is the `[notification_decky]` section; plugins older than these fields ignore them.
*/
function buildNotice(message, options, iconFor, look) {
  const { notification, soundFile } = buildToastNotification(message, options);
  const style = noticeStyle(look);
  const type = String(message.notificationType || (message.progress ? 'progress' : 'achievement')).toLowerCase();
  const kind = KINDS.includes(type) ? type : 'achievement';
  // `rarityPercent` stops at the rare cut-off; `unlockRate` carries every rate.
  const rarityRaw = message.rarityPercent != null && message.rarityPercent !== '' ? message.rarityPercent : message.unlockRate;
  const rarity = Number(rarityRaw);
  const icon = kind === 'playtime' ? message.gameIcon || message.icon : message.icon || message.gameIcon;
  const muted = message.silent === true || (options.toast && options.toast.customAudio === '0');
  // Steam's toast shows one line of body: the Windows "Achievement unlocked" + name + description
  // wording would cut the description, so the name is the title, as in Steam's own toast.
  const named = kind === 'achievement' || kind === 'progress';
  const title = named ? message.achievementDisplayName || notification.title : notification.title;
  const body = named || kind === 'platinum' ? message.achievementDescription : notification.message;
  return {
    notice: {
      kind,
      title: text(title),
      body: text(body),
      game: text(message.gameDisplayName),
      icon: iconFor(icon),
      progress: notification.progress ? { percent: notification.progress.value, label: text(notification.progress.status) } : null,
      rarity: rarityRaw != null && rarityRaw !== '' && Number.isFinite(rarity) ? rarity : null,
      platinum: kind === 'platinum' || message.realPlatinum === true || message.trophyGrade === 'platinum',
      steamSound: !muted && !soundFile,
      duration: style.duration,
      accent: style.accent,
      showRarity: style.showRarity,
      showProgress: style.showProgress,
    },
    soundFile: muted ? '' : soundFile,
    target: message.appid != null && message.appid !== '' ? { appid: String(message.appid), achievement: String(message.achievementName || '') } : null,
  };
}

module.exports = { buildNotice };
