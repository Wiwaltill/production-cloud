import {formEndpoint} from './form-tools.mjs';

export function inferCategory(name, mime, rules) {
  if (mime.startsWith('image/')) return 'photo';
  const lower = name.toLowerCase();
  for (const [category, extensions] of Object.entries(rules.extensions)) {
    if (extensions.some(extension => lower.endsWith(extension))) return category;
  }
  for (const [category, words] of Object.entries(rules.keywords)) {
    if (words.some(word => lower.includes(word))) return category;
  }
  for (const [category, extensions] of Object.entries(rules.fallback_extensions)) {
    if (extensions.some(extension => lower.endsWith(extension))) return category;
  }
  return 'other';
}

export function setDroppedFiles(input, files, Transfer = globalThis.DataTransfer) {
  const selected = Array.from(files);
  if (!selected.length) throw new Error('Bitte eine Datei auswählen.');
  if (!input.multiple && selected.length > 1) throw new Error('Für dieses Feld bitte genau eine Datei ablegen.');
  if (!Transfer) throw new Error('Bitte die Dateien über „Datei auswählen“ hinzufügen.');
  const transfer = new Transfer();
  selected.forEach(file => transfer.items.add(file));
  input.files = transfer.files;
  return selected;
}


// A drop on the common document area is an explicit direct-upload action.
// The native form keeps CSRF, project/job scope, server validation and redirects.
export function submitDroppedDocuments(zone, files, Transfer = globalThis.DataTransfer) {
  if (zone.dataset.uploading === 'true') return false;
  const form = zone.querySelector('form[data-document-upload]');
  const input = form.querySelector('input[type="file"]');
  setDroppedFiles(input, files, Transfer);
  input.setCustomValidity('');
  const category = form.querySelector('select[name="category"]');
  if (category) category.value = 'auto';
  input.dispatchEvent(new Event('change', {bubbles: true}));
  if (!form.reportValidity()) { zone.open = true; return false; }
  zone.dataset.uploading = 'true';
  zone.setAttribute('aria-busy', 'true');
  zone.querySelector('[data-drop-status]').textContent = 'Wird hochgeladen …';
  try { form.requestSubmit(form.querySelector('button[type="submit"], button:not([type])')); }
  catch (error) {
    delete zone.dataset.uploading;
    zone.removeAttribute('aria-busy');
    zone.open = true;
    throw new Error('Der Upload konnte nicht gestartet werden. Bitte „Dateien speichern“ wählen.');
  }
  return true;
}

export function uploadInBackground(form, onProgress = () => {}, {Request = globalThis.XMLHttpRequest, Body = globalThis.FormData, body: preparedBody, signal} = {}) {
  let detach=()=>{};
  return new Promise((resolve, reject) => {
    const cancelled=()=>Object.assign(new Error('Upload abgebrochen. Die zuletzt übertragene Datei könnte bereits gespeichert sein. Bitte die Dateiliste prüfen, bevor du sie erneut hochlädst.'),{name:'AbortError'});
    if(signal?.aborted){reject(Object.assign(new Error('Upload abgebrochen.'),{name:'AbortError'}));return;}
    const request = new Request();
    const abort=()=>{request.abort();reject(cancelled());};
    signal?.addEventListener('abort',abort,{once:true});
    detach=()=>signal?.removeEventListener('abort',abort);
    const body = preparedBody ?? new Body(form);
    request.open('POST', formEndpoint(form));
    request.responseType = 'json';
    request.timeout = 600000;
    request.setRequestHeader('Accept', 'application/json');
    request.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    request.upload.onprogress = event => {
      if (event.lengthComputable && event.total > 0) onProgress(Math.min(100, Math.round(event.loaded / event.total * 100)));
    };
    request.onload = () => {
      const result = request.response;
      if (request.status >= 200 && request.status < 300 && result?.ok === true && Array.isArray(result.documents) && Number.isInteger(result.count)) {
        resolve(result);
      } else {
        const status = request.status;
        const reason = status === 413 ? 'Die Datei überschreitet das Uploadlimit des Webservers.'
          : status === 401 ? 'Die Anmeldung ist abgelaufen. Bitte erneut anmelden.'
          : status === 403 ? 'Der Server hat die Anfrage abgewiesen. Möglicherweise blockiert eine Hosting-Sicherheitsregel den Upload.'
          : [408, 502, 503, 504].includes(status) ? 'Der Server hat die Anfrage wegen Zeitüberschreitung oder vorübergehender Nichtverfügbarkeit nicht bestätigt.'
          : status >= 500 ? 'Beim Verarbeiten ist ein Serverfehler aufgetreten. Bitte das PHP-/Serverprotokoll prüfen.'
          : 'Der Server hat keine gültige Upload-Bestätigung geliefert.';
        const fallback = `${reason} (HTTP ${status}) Status der Aktion unklar. Bitte die Dateiliste prüfen, bevor du erneut hochlädst.`;
        reject(new Error(typeof result?.message === 'string' ? result.message : fallback));
      }
    };
    const unknown = () => reject(new Error('Verbindung unterbrochen. Status der Aktion unklar. Bitte die Dateiliste prüfen, bevor du erneut hochlädst.'));
    request.onerror = unknown; request.ontimeout = unknown; request.onabort = () => signal?.aborted ? reject(cancelled()) : unknown();
    request.send(body);
  }).finally(()=>detach());
}

// Snapshot before controls are disabled. Each file gets its own request so a
// selection is not constrained by the aggregate multipart request size.
export function uploadSelectionInBackground(form, onProgress = () => {}, {Request = globalThis.XMLHttpRequest, Body = globalThis.FormData, onSaved = () => {}, signal} = {}) {
  const snapshot = new Body(form);
  const files = snapshot.get?.('action') === 'upload' ? (snapshot.getAll?.('file[]') ?? []) : [];
  const split = files.length > 1 && !snapshot.get?.('document_id');
  const total = split ? files.length : 1;
  return (async () => {
    let completed = 0, last;
    for (let index = 0; index < total; index++) {
      let body = snapshot;
      if (split) {
        body = new Body();
        for (const [key, value] of snapshot.entries()) if (key !== 'file[]' && key !== 'title') body.append(key, value);
        body.append('file[]', files[index]);
      }
      const detail = {index: index + 1, total, name: files[index]?.name ?? ''};
      let acknowledged = false;
      try {
        last = await uploadInBackground(form, percent => onProgress((index * 100 + percent) / total, detail), {Request, Body, body, signal});
        acknowledged = true;
        completed++;
        try { onSaved(last); }
        catch { throw new Error('Datei gespeichert, aber die Anzeige konnte nicht aktualisiert werden. Bitte die Seite neu laden.'); }
      } catch (error) {
        const prefix = split ? `${completed} von ${total} Dateien bestätigt. Bei „${detail.name}“: ` : '';
        const failure = new Error(prefix + error.message);
        if(error.name==='AbortError'){
          failure.cancelled=true;
          failure.message=`${completed} von ${total} Dateien bestätigt. `+error.message;
        }
        if (split) { failure.remainingFiles = files.slice(index + (acknowledged ? 1 : 0)); failure.wasBatch = true; }
        else if (acknowledged) failure.remainingFiles = [];
        throw failure; // Never retry an unacknowledged mutation automatically.
      }
    }
    return split ? {...last, message: `${completed} Dateien gespeichert.`} : last;
  })();
}

export function applyUploadedDocuments(section, result, createCard = html => {
  const template = section.ownerDocument.createElement('template');
  template.innerHTML = html.trim();
  if (template.content.children.length !== 1) throw new Error('Die Dateiliste konnte nicht aktualisiert werden.');
  return template.content.firstElementChild;
}) {
  const list = section.querySelector('[data-document-list]');
  const seen = new Set();
  const removed = result.removed ?? [];
  if (!Array.isArray(removed) || removed.some(id => !Number.isInteger(id) || id < 1) || new Set(removed).size !== removed.length) throw new Error('Die Dateiliste konnte nicht aktualisiert werden.');
  // Validate the entire response before touching any existing form or draft.
  const cards = result.documents.map(document => {
    if (!Number.isInteger(document.id) || document.id < 1 || typeof document.html !== 'string' || seen.has(document.id) || removed.includes(document.id)) throw new Error('Die Dateiliste konnte nicht aktualisiert werden.');
    seen.add(document.id);
    const card = createCard(document.html);
    if (!card.matches('article.document') || Number(card.dataset.documentId) !== document.id) throw new Error('Die Dateiliste konnte nicht aktualisiert werden.');
    return {id: document.id, card};
  });
  list.querySelector('.file-empty')?.remove();
  for (const id of removed) list.querySelector(`[data-document-id="${id}"]`)?.remove();
  for (const {id, card} of cards) {
    const existing = list.querySelector(`[data-document-id="${id}"]`);
    if (existing) existing.replaceWith(card); else list.prepend(card);
  }
  if (result.count === 0 && !list.querySelector('article.document')) {
    const empty = section.ownerDocument.createElement('div');
    empty.className = 'file-empty col-12 text-center text-body-secondary py-4'; empty.textContent = 'Noch keine Dateien in diesem Bereich.'; list.append(empty);
  }
  section.querySelector('[data-document-count]').textContent = String(result.count);
  return cards.map(({card}) => card);
}
