import {previewIcon,previewClose,observePreviewDock} from './floating-preview.mjs?v=e2845302d13b';
import {bindPhotoZoom} from './photo-zoom.mjs?v=b051dac05292';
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
  status.classList.remove('alert-danger');status.classList.add('alert-info');status.textContent = 'Bild wird geladen …';
  const download=new URL(item.url);download.searchParams.delete('preview');dialog.querySelector('[data-gallery-download]').href=download.href;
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
  dialog.innerHTML = `<div class="modal-dialog modal-fullscreen"><div class="modal-content">${previewClose('Fotovorschau schließen','data-gallery-close')}<div class="modal-body photo-gallery-stage d-flex align-items-center justify-content-center"><div class="photo-gallery-image"><p class="alert alert-info py-2" data-gallery-status role="status"></p><img alt=""></div></div><div class="reading-dock border bg-body rounded-4 shadow p-2" role="region" aria-label="Fotosteuerung"><h1 class="modal-title small text-body-secondary text-truncate text-center mb-1" data-gallery-caption aria-live="polite"></h1><div class="reading-toolbar d-flex flex-wrap gap-2 align-items-center justify-content-center"><button type="button" class="btn btn-outline-secondary btn-sm reading-control" data-gallery-previous aria-label="Vorheriges Bild" title="Vorheriges Bild">${previewIcon('chevron-left')}</button><button type="button" class="btn btn-outline-secondary btn-sm reading-control" data-gallery-next aria-label="Nächstes Bild" title="Nächstes Bild">${previewIcon('chevron-right')}</button><button type="button" class="btn btn-outline-secondary btn-sm reading-control" data-gallery-minus aria-label="Verkleinern" title="Verkleinern">${previewIcon('dash-lg')}</button><button type="button" class="btn btn-outline-secondary btn-sm reading-control" data-gallery-plus aria-label="Vergrößern" title="Vergrößern">${previewIcon('plus-lg')}</button><button type="button" class="btn btn-outline-secondary btn-sm reading-control" data-gallery-reset aria-label="Zoom zurücksetzen" title="Einpassen">${previewIcon('arrows-fullscreen')}</button><span class="small" data-gallery-zoom>100 %</span><a class="btn btn-outline-secondary btn-sm reading-control" data-gallery-download download aria-label="Herunterladen" title="Herunterladen">${previewIcon('download')}</a><details class="reading-information"><summary class="btn btn-outline-secondary btn-sm reading-control" aria-label="Hinweise zur Fotovorschau" title="Hinweise">${previewIcon('info-circle-fill')}</summary><p class="alert alert-info small p-2 mt-2 mb-0">Mit Pfeilen oder Wischen blättern. Mit zwei Fingern zoomen und das vergrößerte Bild verschieben.</p></details></div></div></div></div>`;

  document.body.append(dialog);
  modal = new bootstrap.Modal(dialog);
  image = dialog.querySelector('img');
  caption = dialog.querySelector('[data-gallery-caption]');
  status = dialog.querySelector('[data-gallery-status]');
  previous = dialog.querySelector('[data-gallery-previous]');
  next = dialog.querySelector('[data-gallery-next]');
  image.addEventListener('load', () => { image.hidden = false; status.textContent = ''; });
  image.addEventListener('error', () => { image.hidden = true; status.classList.remove('alert-info');status.classList.add('alert-danger');status.textContent = 'Bild konnte nicht geladen werden. Bitte erneut versuchen.'; });
  const surface = dialog.querySelector('.photo-gallery-image');
  const resetZoom = dialog.querySelector('[data-gallery-reset]');
  zoom = bindPhotoZoom(surface, image, scale => { resetZoom.disabled = scale <= 1;dialog.querySelector('[data-gallery-minus]').disabled=scale<=1;dialog.querySelector('[data-gallery-plus]').disabled=scale>=5;dialog.querySelector('[data-gallery-zoom]').textContent=Math.round(scale*100)+' %'; });
  dialog.querySelector('[data-gallery-plus]').addEventListener('click',()=>zoom.zoomBy(1.25));
  dialog.querySelector('[data-gallery-minus]').addEventListener('click',()=>zoom.zoomBy(.8));
  observePreviewDock(dialog,dialog.querySelector('.photo-gallery-stage'),()=>zoom?.refresh());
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
  opener = link;dialog.querySelector('.reading-information').open=false;
  showPhoto(index);
  modal.show();
});
