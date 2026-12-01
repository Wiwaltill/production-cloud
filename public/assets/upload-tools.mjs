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
