// Opens the tour video from the link in the hero, or straight away on #tour (the README's link).
(() => {
  const dialog = document.getElementById('tour');
  const trigger = document.querySelector('[data-tour]');
  if (!dialog || !trigger) return;
  const video = dialog.querySelector('video');
  const open = () => {
    dialog.showModal();
    video.currentTime = 0;
    video.play().catch(() => {}); // a browser that refuses sound without a click shows the play button
  };
  trigger.addEventListener('click', open);
  dialog.querySelector('[data-tour-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => video.pause());
  if (location.hash === '#tour') open();
})();
