'use strict';

/*
  Whether a shortcut chosen in Settings can work: 'unusable' when no key can be registered from it,
  'taken' when another application holds it, 'free' otherwise. One AW Next already holds counts as
  free and is left registered. 'unknown' where trying proves nothing (native Wayland, where the
  compositor may ask the user or accept a shortcut it never delivers).
*/
function probeShortcut(value, { globalShortcut, toAccelerator, canProbe = true, log = () => {} }) {
  let accelerator;
  try {
    accelerator = toAccelerator(value);
  } catch {
    return 'unusable';
  }
  if (!canProbe) return 'unknown';
  try {
    if (globalShortcut.isRegistered(accelerator)) return 'free';
    if (!globalShortcut.register(accelerator, () => {})) return 'taken';
    globalShortcut.unregister(accelerator);
    return 'free';
  } catch (err) {
    log(`[hotkey] ${accelerator} was refused: ${err.message || err}`);
    return 'unusable';
  }
}

module.exports = { probeShortcut };
