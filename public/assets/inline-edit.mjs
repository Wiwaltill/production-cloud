import {formEndpoint} from './form-tools.mjs';

const targets = new Set(['production-heading', 'production-summary', 'production-suggestions', 'production-archive', 'job-heading', 'job-summary', 'job-tabs', 'scope-delete']);

export async function postEdit(url, body, request = globalThis.fetch) {
  let response, result;
  try { response = await request(url, {method: 'POST', body, credentials: 'same-origin', headers: {'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest'}}); }
  catch { throw new Error('Verbindung unterbrochen. Speicherstatus unklar. Bitte vor einem erneuten Versuch die gespeicherten Daten prüfen.'); }
  try { result = await response.json(); }
  catch { throw new Error('Speicherstatus unklar. Bitte die Seite neu laden und die gespeicherten Daten prüfen.'); }
  if (!response.ok || result?.ok !== true) throw new Error(result?.message || 'Änderungen konnten nicht gespeichert werden.');
  return result;
}
function parseNode(doc, html, tag, selector) {
  const container = doc.createElement(tag);
  container.innerHTML = html.trim();
  const content = tag === 'template' ? container.content : container;
  if (content.children.length !== 1 || !content.firstElementChild.matches(selector)) throw new Error('Ungültige Aktualisierung der Anzeige.');
  return content.firstElementChild;
}
export function applyEditResult(doc, form, result, materialSection = form.closest('[data-materials]')) {
  if (!Array.isArray(result.patches)) throw new Error('Ungültige Aktualisierung der Anzeige.');
  const seen = new Set();
  const patches = result.patches.map(patch => {
    if (!targets.has(patch.target) || seen.has(patch.target) || typeof patch.html !== 'string') throw new Error('Ungültiger Anzeigebereich.');
    seen.add(patch.target);
    const selector = `[data-${patch.target}]`;
    const current = doc.querySelector(selector);
    if (!current) throw new Error('Anzeigebereich nicht gefunden.');
    return {current, node: parseNode(doc, patch.html, 'template', selector)};
  });
  let material;
  if (result.material !== null && result.material !== undefined) {
    const m = result.material;
    if (!Number.isInteger(m.id) || m.id < 1 || !Number.isInteger(m.count) || m.count < 0 || (m.row !== null && typeof m.row !== 'string')) throw new Error('Ungültige Materialposition.');
    const section = materialSection;
    if (!section) throw new Error('Materialliste nicht gefunden.');
    material = {section, id: m.id, count: m.count, node: m.row === null ? null : parseNode(doc, m.row, 'tbody', `tr[data-material-id="${m.id}"]`)};
  }
  // Validate all fragments before touching a draft or an existing row.
  for (const {current, node} of patches) {if(globalThis.PortalUI)globalThis.PortalUI.morph(current,node);else current.replaceWith(node);}
  if (material) {
    const {section, id, count, node} = material;
    const existing = section.querySelector(`[data-material-id="${id}"]`);
    if (node) { if (existing) {if(globalThis.PortalUI)globalThis.PortalUI.morph(existing,node);else existing.replaceWith(node);} else section.querySelector('[data-material-list]').append(node); }
    else existing?.remove();
    section.querySelector('[data-material-count]').textContent = String(count);
    section.querySelector('[data-material-table]').hidden = count === 0;
    section.querySelector('[data-material-empty]').hidden = count > 0;
  }
  for (const name of ['title', 'status']) if (typeof result.fields?.[name] === 'string') {
    const field = form.querySelector(`[name="${name}"]`);
    if (field) field.value = result.fields[name];
  }
}
export function bindInlineEditing(doc, {send = postEdit, apply = applyEditResult, Body = globalThis.FormData} = {}) {
  let queue = Promise.resolve();
  doc.addEventListener('submit', event => {
    const form = event.target;
    if (event.defaultPrevented || !form.matches('form[data-inline-save]') || !Body || !globalThis.fetch) return;
    event.preventDefault();
    if (form.dataset.saving === 'true') return;
    const body = new Body(form);
    const materialSection = form.closest('[data-materials]');
    const feedback = materialSection?.querySelector('[data-material-feedback]') || form.querySelector('[data-save-feedback]');
    const adding = Boolean(materialSection && !form.querySelector('[name="material_id"]'));
    const controls = [...form.querySelectorAll('input, select, textarea, button')].map(control => [control, control.disabled]);
    form.dataset.saving = 'true'; form.setAttribute('aria-busy', 'true');
    controls.forEach(([control]) => { control.disabled = true; });
    feedback.hidden = false; feedback.textContent = 'Änderungen vorgemerkt …';
    queue = queue.then(async () => {
      feedback.classList.remove('alert-danger'); feedback.classList.add('alert-info'); feedback.textContent = 'Wird gespeichert …';
      let confirmed = false;
      try {
        const result = await send(formEndpoint(form), body);
        confirmed = true;
        apply(doc, form, result, materialSection);
        if (adding) form.reset();
        feedback.textContent = result.message;
      } catch (error) {
        feedback.classList.remove('alert-info'); feedback.classList.add('alert-danger');
        feedback.textContent = confirmed ? 'Gespeichert. Die Anzeige konnte nicht aktualisiert werden. Bitte die Seite neu laden.' : error.message;
      } finally {
        controls.forEach(([control, disabled]) => { control.disabled = disabled; });
        delete form.dataset.saving; form.removeAttribute('aria-busy');
      }
    });
  });
}
