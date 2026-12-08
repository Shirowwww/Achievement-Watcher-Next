'use strict';

/*
  The game page keeps its action row (counters, Steps, Reset, Overview or All Games) at the top of the
  page once it is scrolled past, so the way back never needs a scroll up (#272). The whole header is
  sticky; it is lifted by the height above the row, so only the title scrolls away.
*/
(function () {
  const page = document.getElementById('achievement');
  const header = page && page.querySelector('.wrapper > .header');
  const row = header && header.querySelector('.game-actions');
  if (!row) return;
  // Room kept above the row once pinned, as much as the header leaves under it.
  const PINNED_GAP_PX = 8;
  let lift = 0;

  function syncPinned() {
    const top = header.getBoundingClientRect().top - page.getBoundingClientRect().top;
    header.classList.toggle('is-pinned', lift > 0 && page.scrollTop > 0 && top <= 0.5 - lift);
  }

  function measure() {
    // Hidden (the overview view) the header measures 0: keep the last lift rather than pin it whole.
    if (!header.offsetHeight) {
      page.style.scrollPaddingTop = '';
      return;
    }
    lift = Math.max(0, row.offsetTop - PINNED_GAP_PX);
    header.style.setProperty('--game-header-lift', `${-lift}px`);
    // A row scrolled to by the keyboard, the pad or a toast lands below the pinned bar, not under it.
    page.style.scrollPaddingTop = `${header.offsetHeight - lift}px`;
    syncPinned();
  }

  new ResizeObserver(measure).observe(header);
  page.addEventListener('scroll', syncPinned, { passive: true });
  measure();
})();
