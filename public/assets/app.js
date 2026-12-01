'use strict';

// Core actions remain usable without JavaScript.
document.addEventListener('click', event => {
  const button = event.target.closest('[data-confirm]');
  if (button && !window.confirm(button.dataset.confirm)) event.preventDefault();
  if (event.target.closest('[data-print]')) window.print();
});
document.addEventListener('submit', event => {
  const form = event.target;
  if (form.method.toLowerCase() !== 'post') return;
  const submitter = event.submitter;
  if (!submitter) return;
  // Do not disable form controls: hidden actions and form values must be sent.
  submitter.disabled = true;
  submitter.textContent = form.enctype === 'multipart/form-data' ? 'Wird hochgeladen …' : 'Wird gespeichert …';
});
// Back/forward cache may restore disabled submit buttons.
window.addEventListener('pageshow', event => {
  if (event.persisted) window.location.reload();
});
