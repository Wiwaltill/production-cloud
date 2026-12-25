import {formEndpoint} from './form-tools.mjs';

export async function postJob(url, body, request = globalThis.fetch) {
  let response;
  try {
    response = await request(url, {method: 'POST', body, credentials: 'same-origin', headers: {'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest'}});
  } catch {
    throw new Error('Verbindung unterbrochen. Bitte die Unterjob-Liste prüfen, bevor du es erneut versuchst.');
  }
  let result;
  try { result = await response.json(); }
  catch { throw new Error('Status der Aktion unklar. Bitte die Unterjob-Liste nach einem Neuladen prüfen.'); }
  if (!response.ok || result?.ok !== true) throw new Error(result?.message || 'Unterjob konnte nicht angelegt werden.');
  return result;
}

export function applyJobResult(doc, section, result) {
  if (!Number.isInteger(result.count) || result.count < 1 || typeof result.rows !== 'string' || typeof result.tabs !== 'string' || !Array.isArray(result.used_templates) || result.used_templates.some(id => typeof id !== 'string' || !/^[a-z0-9_-]{1,32}$/.test(id))) throw new Error('Ungültige Unterjob-Anzeige.');
  const template = doc.createElement('template');
  template.innerHTML = result.tabs.trim();
  const tabs = template.content.firstElementChild;
  if (template.content.children.length !== 1 || !tabs.matches('nav[data-job-tabs]')) throw new Error('Ungültige Unterjob-Navigation.');
  const currentTabs = doc.querySelector('[data-job-tabs]');
  const list = section.querySelector('[data-job-list]');
  const count = section.querySelector('[data-job-count]');
  if (!currentTabs || !list || !count) throw new Error('Unterjob-Bereich nicht gefunden.');
  // Replace only navigation and rows, leaving unrelated forms and drafts intact.
  if(globalThis.PortalUI)globalThis.PortalUI.morph(currentTabs,tabs);else currentTabs.replaceWith(tabs);
  if(globalThis.PortalUI){const next=list.cloneNode(false);next.innerHTML=result.rows;globalThis.PortalUI.morph(list,next);}
  else list.innerHTML=result.rows;
  count.textContent = String(result.count);
  const used = new Set(result.used_templates);
  const buttons = [...section.querySelectorAll('[data-job-template-id]')];
  for (const button of buttons) button.closest('form').hidden = used.has(button.dataset.jobTemplateId);
  const quick = section.querySelector('[data-job-quick]');
  if (quick) quick.hidden = buttons.every(button => button.closest('form').hidden);
  for (const select of section.querySelectorAll('[data-job-template]')) {
    for (const option of select.options) if (option.value) option.hidden = option.disabled = used.has(option.value);
    if (used.has(select.value)) {
      select.value = '';
      select.form.querySelector('[name="discipline"]').disabled = false;
    }
  }
}

export function bindJobCreation(doc, {send = postJob, apply = applyJobResult, Body = globalThis.FormData} = {}) {
  let queue = Promise.resolve();
  doc.addEventListener('submit', event => {
    const form = event.target;
    if (event.defaultPrevented || !form.matches('form[data-job-create]') || !Body || !globalThis.fetch) return;
    const section = form.closest('[data-jobs]');
    if (!section) return;
    event.preventDefault();
    if (form.dataset.saving === 'true') return;
    const body = new Body(form);
    const quick = Boolean(form.querySelector('[data-job-template-id]'));
    const controls = [...form.querySelectorAll('input, select, textarea, button')].map(control => [control, control.disabled]);
    form.dataset.saving = 'true'; form.setAttribute('aria-busy', 'true');
    controls.forEach(([control]) => { control.disabled = true; });
    const feedback = section.querySelector('[data-job-feedback]');
    feedback.hidden = false; feedback.textContent = 'Unterjob vorgemerkt …';
    // Queue snapshots in click order so late responses cannot restore stale UI.
    queue = queue.then(async () => {
      feedback.classList.remove('alert-danger'); feedback.classList.add('alert-info'); feedback.textContent = 'Unterjob wird angelegt …';
      let confirmed = false;
      try {
        const result = await send(formEndpoint(form), body);
        confirmed = true;
        apply(doc, section, result);
        if (!quick) form.reset();
        feedback.textContent = result.message;
      } catch (error) {
        feedback.classList.remove('alert-info'); feedback.classList.add('alert-danger');
        feedback.textContent = confirmed ? 'Unterjob gespeichert. Die Anzeige konnte nicht aktualisiert werden. Bitte die Seite neu laden.' : error.message;
      } finally {
        controls.forEach(([control, disabled]) => { control.disabled = disabled; });
        const select = form.querySelector('[data-job-template]');
        if (select) form.querySelector('[name="discipline"]').disabled = Boolean(select.value);
        delete form.dataset.saving; form.removeAttribute('aria-busy');
      }
    });
  });
}
