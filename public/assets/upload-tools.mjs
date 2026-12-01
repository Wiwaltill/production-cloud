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
