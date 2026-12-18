'use strict';

const { buildToastNotification } = require('../notification/transport/toast.js');

const KINDS = ['achievement', 'progress', 'playtime', 'platinum'];
const MAX_TEXT = 2000;
const DURATION_MS = 5000;

const text = (value) => (value == null ? '' : String(value).slice(0, MAX_TEXT));

/*
  The Steam toast for one notification, worded by the same builder as AW's own toast: the app's
  language, its progress count, its mute rules. Steam plays its sound only when AW would have
  played no file of its own; a chosen sound is played by AW once Steam took the toast.
*/
function buildNotice(message, options, iconFor) {
  const { notification, soundFile } = buildToastNotification(message, options);
  const type = String(message.notificationType || (message.progress ? 'progress' : 'achievement')).toLowerCase();
  const kind = KINDS.includes(type) ? type : 'achievement';
  const rarity = Number(message.rarityPercent);
  const icon = kind === 'playtime' ? message.gameIcon || message.icon : message.icon || message.gameIcon;
  const muted = message.silent === true || (options.toast && options.toast.customAudio === '0');
  // Steam's toast shows one line of body: the Windows "Achievement unlocked" + name + description
  // wording would cut the description, so the name is the title, as in Steam's own toast.
  const unlock = kind === 'achievement' && !notification.progress;
  const title = unlock ? message.achievementDisplayName || notification.title : notification.title;
  const body = unlock || kind === 'platinum' ? message.achievementDescription : notification.message;
  return {
    notice: {
      kind,
      title: text(title),
      body: text(body),
      game: text(message.gameDisplayName),
      icon: iconFor(icon),
      progress: notification.progress ? { percent: notification.progress.value, label: text(notification.progress.status) } : null,
      rarity: message.rarityPercent != null && message.rarityPercent !== '' && Number.isFinite(rarity) ? rarity : null,
      platinum: kind === 'platinum' || message.realPlatinum === true || message.trophyGrade === 'platinum',
      steamSound: !muted && !soundFile,
      duration: DURATION_MS,
    },
    soundFile: muted ? '' : soundFile,
    target: message.appid != null && message.appid !== '' ? { appid: String(message.appid), achievement: String(message.achievementName || '') } : null,
  };
}

module.exports = { buildNotice };
