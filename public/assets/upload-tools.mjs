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
  if (selected.length > 20) throw new Error('Bitte höchstens 20 Dateien gleichzeitig ablegen.');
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

export function uploadInBackground(form, onProgress = () => {}, {Request = globalThis.XMLHttpRequest, Body = globalThis.FormData} = {}) {
  return new Promise((resolve, reject) => {
    const request = new Request();
    const body = new Body(form);
    request.open('POST', form.action);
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
        const fallback = request.status === 413 ? 'Die Dateien überschreiten das Uploadlimit des Servers.' : 'Status der Aktion unklar. Bitte die Dateiliste prüfen, bevor du erneut hochlädst.';
        reject(new Error(typeof result?.message === 'string' ? result.message : fallback));
      }
    };
    const unknown = () => reject(new Error('Verbindung unterbrochen. Status der Aktion unklar. Bitte die Dateiliste prüfen, bevor du erneut hochlädst.'));
    request.onerror = unknown; request.ontimeout = unknown; request.onabort = unknown;
    request.send(body);
  });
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
    empty.className = 'file-empty'; empty.textContent = 'Noch keine Dateien in diesem Bereich.'; list.append(empty);
  }
  section.querySelector('[data-document-count]').textContent = String(result.count);
  return cards.map(({card}) => card);
}
