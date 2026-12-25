// Native logout keeps its icon and successful controls; no save state or cross-origin fetch.
export function nativeSubmit(event, uploadDocumentForm) {
  const form = event.target;
  if (event.defaultPrevented || form.method.toLowerCase() !== 'post') return;
  if (form.matches('[data-document-upload], [data-document-delete]') && window.XMLHttpRequest && window.FormData) {
    event.preventDefault();
    void uploadDocumentForm(form);
    return;
  }
  const action = event.submitter?.name === 'action' ? event.submitter.value : form.elements.namedItem('action')?.value;
  if (action === 'logout') return;
  const submitter = event.submitter;
  if (!submitter) return;
  // Do not disable form controls: hidden actions and form values must be sent.
  submitter.disabled = true;
  submitter.textContent = form.enctype === 'multipart/form-data' ? 'Wird hochgeladen …' : 'Wird gespeichert …';
}
