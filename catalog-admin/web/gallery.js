'use strict';
for (const gallery of document.querySelectorAll('[data-product-gallery]')) {
  const main = gallery.querySelector('.detail-picture img');
  const buttons = gallery.querySelectorAll('.gallery button');
  if (!main || !buttons.length) continue;
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const thumbnail = button.querySelector('img');
      if (!thumbnail || button.getAttribute('aria-pressed') === 'true') return;
      main.src = thumbnail.src;
      main.alt = button.dataset.galleryAlt;
      for (const option of buttons) option.setAttribute('aria-pressed', String(option === button));
    });
  }
}
