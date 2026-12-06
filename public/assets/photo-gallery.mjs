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
let modal;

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
  dialog = document.createElement('div');
  dialog.className = 'modal photo-gallery';
  dialog.tabIndex = -1;
  dialog.setAttribute('aria-label', 'Fotovorschau');
  dialog.setAttribute('aria-hidden', 'true');
  dialog.innerHTML = `<div class="modal-dialog modal-fullscreen"><div class="modal-content"><div class="modal-header flex-wrap gap-2"><h1 class="modal-title fs-6 text-break flex-grow-1" data-gallery-caption aria-live="polite"></h1><button type="button" class="btn btn-outline-secondary btn-sm" data-gallery-reset hidden>Zoom zurücksetzen</button><button type="button" class="btn-close" data-gallery-close data-bs-dismiss="modal" aria-label="Fotovorschau schließen"></button></div><div class="modal-body photo-gallery-stage d-flex align-items-center gap-2"><button type="button" class="btn btn-outline-secondary fs-2 flex-shrink-0" data-gallery-previous aria-label="Vorheriges Bild"><span class="pc-symbol bi bi-chevron-left" aria-hidden="true"></span></button><div class="photo-gallery-image"><p class="text-body-secondary" data-gallery-status role="status"></p><img alt=""></div><button type="button" class="btn btn-outline-secondary fs-2 flex-shrink-0" data-gallery-next aria-label="Nächstes Bild"><span class="pc-symbol bi bi-chevron-right" aria-hidden="true"></span></button></div></div></div>`;
  document.body.append(dialog);
  modal = new bootstrap.Modal(dialog);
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
  window.addEventListener('resize', () => { if (dialog.classList.contains('show')) zoom.reset(); });
  const resetSwipe = bindPhotoSwipe(surface, direction => {
    if (dialog.classList.contains('show') && images.length > 1) showPhoto(current + direction);
  }, () => ({scale: Math.max(zoom.scale, window.visualViewport?.scale ?? 1)}));
  previous.addEventListener('click', () => showPhoto(current - 1));
  next.addEventListener('click', () => showPhoto(current + 1));
  dialog.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      showPhoto(current + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  dialog.addEventListener('hidden.bs.modal', () => {
    resetSwipe();
    zoom.reset();
    image.removeAttribute('src');
    images = [];
    if (opener?.isConnected) opener.focus();
  });
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[data-photo-preview]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !globalThis.bootstrap?.Modal) return;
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
  modal.show();
});
