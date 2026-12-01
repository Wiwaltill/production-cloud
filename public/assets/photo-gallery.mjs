import {bindPhotoZoom} from './photo-zoom.mjs';
import {bindPhotoSwipe} from './photo-swipe.mjs';

// Delegation also covers images added by background uploads.
let dialog;
let images = [];
let current = 0;
let opener;
let image;
let caption;
let status;
let previous;
let next;
let zoom;

function showPhoto(index) {
  zoom?.reset();
  current = (index + images.length) % images.length;
  const item = images[current];
  image.hidden = true;
  status.textContent = 'Bild wird geladen …';
  image.alt = item.title;
  image.src = item.url;
  caption.textContent = `${current + 1} / ${images.length} · ${item.title}`;
  previous.hidden = next.hidden = images.length < 2;
}

function createGallery() {
  dialog = document.createElement('dialog');
  dialog.className = 'photo-gallery';
  dialog.setAttribute('aria-label', 'Fotovorschau');
  dialog.innerHTML = `<div class="photo-gallery-toolbar"><p data-gallery-caption aria-live="polite"></p><button type="button" class="button" data-gallery-reset hidden>Zoom zurücksetzen</button><button type="button" class="button" data-gallery-close aria-label="Fotovorschau schließen">Schließen ✕</button></div><div class="photo-gallery-stage"><button type="button" class="photo-gallery-arrow" data-gallery-previous aria-label="Vorheriges Bild">‹</button><div class="photo-gallery-image"><p data-gallery-status role="status"></p><img alt=""></div><button type="button" class="photo-gallery-arrow" data-gallery-next aria-label="Nächstes Bild">›</button></div>`;
  document.body.append(dialog);
  image = dialog.querySelector('img');
  caption = dialog.querySelector('[data-gallery-caption]');
  status = dialog.querySelector('[data-gallery-status]');
  previous = dialog.querySelector('[data-gallery-previous]');
  next = dialog.querySelector('[data-gallery-next]');
  image.addEventListener('load', () => { image.hidden = false; status.textContent = ''; });
  image.addEventListener('error', () => { image.hidden = true; status.textContent = 'Bild konnte nicht geladen werden. Bitte erneut versuchen.'; });
  const surface = dialog.querySelector('.photo-gallery-image');
  const resetZoom = dialog.querySelector('[data-gallery-reset]');
  zoom = bindPhotoZoom(surface, image, scale => { resetZoom.hidden = scale <= 1; });
  resetZoom.addEventListener('click', () => zoom.reset());
  window.addEventListener('resize', () => { if (dialog.open) zoom.reset(); });
  const resetSwipe = bindPhotoSwipe(surface, direction => {
    if (dialog.open && images.length > 1) showPhoto(current + direction);
  }, () => ({scale: Math.max(zoom.scale, window.visualViewport?.scale ?? 1)}));
  previous.addEventListener('click', () => showPhoto(current - 1));
  next.addEventListener('click', () => showPhoto(current + 1));
  dialog.querySelector('[data-gallery-close]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      showPhoto(current + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  dialog.addEventListener('close', () => {
    resetSwipe();
    zoom.reset();
    document.documentElement.classList.remove('photo-gallery-open');
    image.removeAttribute('src');
    images = [];
    if (opener?.isConnected) opener.focus();
  });
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[data-photo-preview]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || typeof HTMLDialogElement === 'undefined') return;
  const section = link.closest('[data-documents]');
  if (!section) return;
  const thumbnails = [...section.querySelectorAll('a.document-thumbnail[data-photo-preview]')];
  const index = thumbnails.findIndex(thumbnail => thumbnail.closest('[data-document-id]') === link.closest('[data-document-id]'));
  if (index < 0) return;
  event.preventDefault();
  if (!dialog) createGallery();
  images = thumbnails.map(thumbnail => ({url: thumbnail.href, title: thumbnail.querySelector('img').alt}));
  opener = link;
  showPhoto(index);
  dialog.showModal();
  document.documentElement.classList.add('photo-gallery-open');
});
