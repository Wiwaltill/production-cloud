import {bindProductionHistory} from './production-history.mjs?v=80af3e0e4ef6';
bindProductionHistory();
import './document-thumbnails.mjs?v=a0d54fa360e8';
import {bindAppDialogs} from './app-dialogs.mjs?v=92dd7cf06d5c';
import {bindJobNotes} from './job-notes.mjs?v=41bcb22d9922';
import './document-reader.mjs?v=3dd63e28480b';
import {bindPlaceSearch} from './place-search.mjs?v=3d7596097c52';
import './model-viewer.mjs?v=4419c4bebba5';
import {bindBrandControls} from './brand-controls.mjs?v=48a319889ef6';
import {bindInlineEditing} from './inline-edit.mjs?v=fec6890b35e9';
import {bindJobCreation} from './job-tools.mjs?v=980ff71425e6';
import './photo-gallery.mjs?v=2771416de963';
import {inferCategory, setDroppedFiles, submitDroppedDocuments, uploadSelectionInBackground, applyUploadedDocuments} from './upload-tools.mjs?v=a5703489beea';

document.documentElement.classList.remove('no-js');
document.documentElement.classList.add('js');
bindJobCreation(document);
bindInlineEditing(document);
bindBrandControls();
bindPlaceSearch(document);
const notes=bindJobNotes(document);
bindAppDialogs(document,{notes});

// Core actions remain usable without JavaScript.
document.addEventListener('click', event => {
  if (event.target.closest('[data-print]')) window.print();
  const jump = event.target.closest('[data-job-jump]');
  if (jump) { const panel = document.getElementById(jump.hash.slice(1)); if (panel?.tagName === 'DETAILS') panel.open = true; }
});
document.addEventListener('submit', event => {
  const form = event.target;
  if (event.defaultPrevented || form.method.toLowerCase() !== 'post') return;
  if (form.matches('[data-document-upload], [data-document-delete]') && window.XMLHttpRequest && window.FormData) {
    event.preventDefault();
    void uploadDocumentForm(form);
    return;
  }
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


function showFileSelection(input) {
  const zone = input.closest('[data-drop-zone]');
  const files = Array.from(input.files || []);
  input.setCustomValidity('');
  if (zone) zone.querySelector('[data-drop-status]').textContent = files.slice(0,10).map(file => file.name).join(' · ') + (files.length > 10 ? ` · und ${files.length-10} weitere Dateien` : '');
  const form = input.closest('[data-document-upload]');
  const hint = form?.querySelector('[data-category-hint]');
  const category = form?.querySelector('select[name="category"]');
  if (!hint || !category) return;
  if (category.value !== 'auto') {
    hint.textContent = `Kategorie: ${category.selectedOptions[0].textContent}. Du kannst sie nach dem Upload ändern.`;
    return;
  }
  if (!files.length) {
    hint.textContent = 'Die Kategorie wird aus Dateityp und Dateinamen vorgeschlagen. Du kannst sie jederzeit ändern.';
    return;
  }
  const rules = JSON.parse(form.dataset.categoryRules);
  const labels = JSON.parse(form.dataset.categoryLabels);
  const suggested = [...new Set(files.map(file => labels[inferCategory(file.name, file.type, rules)]))];
  hint.textContent = `Vorschlag: ${suggested.join(' · ')}. Bei mehreren Dateien wird jede einzeln zugeordnet.`;
}

function bindDropZones(root = document) {
for (const zone of root.querySelectorAll('[data-document-drop], [data-auto-upload-zone], [data-drop-zone]')) {
  if (zone.dataset.dropBound) continue;
  // The enclosing document area handles file drops.
  if (zone.matches('[data-drop-zone]') && zone.closest('[data-auto-upload-zone]')) continue;
  if (zone.matches('[data-compact-upload]') && zone.closest('[data-document-drop]')) continue;
  zone.dataset.dropBound = 'true';
  const uploadZone = zone.matches('[data-document-drop]') ? zone.querySelector('[data-compact-upload]') : zone;
  const input = uploadZone?.querySelector('input[type="file"]');
  if (!input) continue;
  let depth = 0;
  zone.addEventListener('dragenter', event => {
    if (!Array.from(event.dataTransfer?.types || []).includes('Files')) return;
    event.preventDefault(); depth++; zone.classList.add('drag-over');
  });
  zone.addEventListener('dragover', event => {
    if (!Array.from(event.dataTransfer?.types || []).includes('Files')) return;
    event.preventDefault(); event.dataTransfer.dropEffect = 'copy';
  });
  zone.addEventListener('dragleave', () => {
    depth = Math.max(0, depth - 1); if (!depth) zone.classList.remove('drag-over');
  });
  zone.addEventListener('drop', event => {
    if (!event.dataTransfer?.files?.length) return;
    event.preventDefault(); event.stopPropagation(); depth = 0; zone.classList.remove('drag-over');
    try {
      if (uploadZone.matches('[data-auto-upload-zone]')) {
        if (uploadZone.hasAttribute('data-compact-upload')) {
          if (uploadZone.dataset.uploading === 'true') return;
          setDroppedFiles(input, event.dataTransfer.files);
          input.dispatchEvent(new Event('change', {bubbles: true}));
        } else submitDroppedDocuments(uploadZone, event.dataTransfer.files);
        return;
      }
      setDroppedFiles(input, event.dataTransfer.files);
      input.dispatchEvent(new Event('change', {bubbles: true}));
    } catch (error) { zone.querySelector('[data-drop-status]').textContent = error.message; }
  });
}
}
bindDropZones();
// Keep a misplaced file drop from navigating away from an unsaved form.
for (const type of ['dragover', 'drop']) document.addEventListener(type, event => {
  if (Array.from(event.dataTransfer?.types || []).includes('Files')) event.preventDefault();
});
document.addEventListener('dragend', () => document.querySelectorAll('[data-document-drop].drag-over, .drop-zone.drag-over, .upload-box.drag-over').forEach(zone => zone.classList.remove('drag-over')));
document.addEventListener('change', event => {
  if (event.target.matches('input[type="file"]')) {
    showFileSelection(event.target);
    const zone=event.target.closest('[data-compact-upload]');
    if(zone && event.target.files.length && zone.dataset.uploading!=='true') event.target.form.requestSubmit();
  }
  if (event.target.matches('select[name="category"]')) {
    const input = event.target.form.querySelector('input[type="file"]'); if (input) showFileSelection(input);
  }
  if (event.target.matches('[data-job-template]')) {
    const discipline = event.target.form.querySelector('[name="discipline"]');
    const option = event.target.selectedOptions[0];
    discipline.disabled = Boolean(event.target.value);
    if (option.dataset.discipline) discipline.value = option.dataset.discipline;
  }
});
document.addEventListener('click', event => {
  const add = event.target.closest('[data-add-template]');
  if (add) {
    const form = add.closest('form');
    const count = form.querySelectorAll('.template-row').length;
    if (count >= 100) return;
    const row = document.querySelector('#job-template-row').content.cloneNode(true);
    form.querySelector('[data-template-rows]').append(row);
  }
  const remove = event.target.closest('[data-remove-template]');
  if (remove) remove.closest('.template-row').remove();
});

document.addEventListener('click', event => {
  const add = event.target.closest('[data-add-discipline]');
  if (add) {
    const form = add.closest('form');
    if (form.querySelectorAll('.discipline-row').length >= 100) return;
    form.querySelector('[data-discipline-rows]').append(document.querySelector('#discipline-row').content.cloneNode(true));
  }
  const remove = event.target.closest('[data-remove-discipline]');
  if (remove) remove.closest('.discipline-row').remove();
});


const uploadFeedbackTimers = new WeakMap();
async function uploadDocumentForm(form) {
  const deleting = form.matches('[data-document-delete]');
  const section = form.closest('[data-documents]');
  if (section.dataset.uploading === 'true') return;
  section.dataset.uploading = 'true';
  const zone = section.querySelector('[data-auto-upload-zone]');
  const feedback = section.querySelector('[data-upload-feedback]');
  clearTimeout(uploadFeedbackTimers.get(feedback));
  uploadFeedbackTimers.delete(feedback);
  const message = feedback.querySelector('[data-upload-message]');
  const progress = feedback.querySelector('[data-upload-progress]');
  const cancel = feedback.querySelector('[data-upload-cancel]');
  const top = section.querySelector('[data-upload-top]');
  const topMessage = top?.querySelector('[data-upload-top-message]');
  const topProgress = top?.querySelector('[data-upload-top-progress]');
  const topCancel = top?.querySelector('[data-upload-top-cancel]');
  const controller = new AbortController();
  const abortUpload = () => { if(cancel)cancel.disabled=true;if(topCancel)topCancel.disabled=true;controller.abort(); };
  if(top){top.hidden=deleting;topCancel.hidden=false;topCancel.disabled=false;topCancel.onclick=abortUpload;topProgress.parentElement.classList.replace('d-none','d-flex');}
  const setMessage = text => { message.textContent=text;if(topMessage)topMessage.textContent=text; };
  const setFeedbackKind = kind => { for(const panel of [feedback,top].filter(Boolean)){panel.classList.remove('alert-info','alert-success','alert-danger');panel.classList.add('alert-'+kind);} };
  if(cancel){cancel.hidden=deleting;cancel.onclick=abortUpload;}

  const setProgress = percent => { for(const bar of [progress,topProgress].filter(Boolean)){bar.setAttribute('aria-valuenow', String(Math.round(percent)));bar.querySelector('.progress-bar').style.width = percent + '%';} };
  feedback.hidden = false; setFeedbackKind('info');
  setMessage(deleting ? 'Wird gelöscht …' : 'Wird hochgeladen …'); progress.hidden = deleting; setProgress(0);
  zone.dataset.uploading = 'true'; zone.setAttribute('aria-busy', 'true');
  const controls = new Map();
  const lockControls = () => {
    for (const control of section.querySelectorAll('[data-document-upload] input[type="file"], [data-document-upload] button, [data-document-delete] button')) { if (!controls.has(control)) controls.set(control, control.disabled); }
    for (const control of form.querySelectorAll('input, select, textarea, button')) { if (!controls.has(control)) controls.set(control, control.disabled); }
    controls.forEach((disabled, control) => { control.disabled = true; });
    if(cancel&&!deleting)cancel.disabled=false;
  };
  try {
    // FormData is captured synchronously before disabling inputs.
    const upload = uploadSelectionInBackground(form, (percent, detail) => {
      if (deleting) return;
      setProgress(percent);
      setMessage(detail.total > 1 ? `Datei ${detail.index} von ${detail.total}: ${detail.name} · ${Math.round(percent)} %` : (percent < 100 ? `Wird hochgeladen … ${Math.round(percent)} %` : 'Übertragen. Datei wird gespeichert …'));
    }, {signal: controller.signal, onSaved: result => {
      applyUploadedDocuments(section, result);
      bindDropZones(section);
      lockControls();
    }});
    lockControls();
    const result = await upload;
    form.reset();
    const input = form.querySelector('input[type="file"]');
    if (input) showFileSelection(input);
    form.querySelectorAll('[data-drop-status]').forEach(status => { status.textContent = ''; });
    if (zone.contains(form)) zone.open = false;
    setMessage(result.message); setFeedbackKind('success');
    uploadFeedbackTimers.set(feedback, setTimeout(() => {
      feedback.hidden = true;
      setMessage(''); if(top)top.hidden=true;
      uploadFeedbackTimers.delete(feedback);
    }, 3000));
  } catch (error) {
    setFeedbackKind(error.cancelled?'info':'danger');
    setMessage(error.message);
    if(error.cancelled) form.reset();
    else if (Array.isArray(error.remainingFiles)) {
      const input = form.querySelector('input[type="file"]');
      if (error.remainingFiles.length && input) {
        try { setDroppedFiles(input, error.remainingFiles); }
        catch { input.value = ''; setMessage(message.textContent + ' Bitte nur die noch fehlenden Dateien erneut auswählen.'); }
        if (error.wasBatch) { const title = form.querySelector('[name="title"]'); if (title) title.value = ''; }
        showFileSelection(input);
      } else form.reset();
    }
    if (zone.contains(form)) zone.open = true;
  } finally {
    if(top){topProgress.parentElement.classList.replace('d-flex','d-none');topCancel.onclick=null;}
    progress.hidden = true;
    if(cancel){cancel.hidden=true;cancel.onclick=null;}
    controls.forEach((disabled, control) => { control.disabled = disabled; });
    delete section.dataset.uploading; delete zone.dataset.uploading;
    zone.removeAttribute('aria-busy'); zone.querySelector('[data-drop-status]').textContent = '';
  }
}

// Include collapsed job notes and materials in printouts, then restore the view.
let printJobPanels = [];
window.addEventListener('beforeprint', () => {
  if (printJobPanels.length) return;
  printJobPanels = [...document.querySelectorAll('.job-workspace aside > details:not([open]), .production-workspace > div > details:not([open])')];
  printJobPanels.forEach(panel => { panel.open = true; });
});
window.addEventListener('afterprint', () => {
  printJobPanels.forEach(panel => { panel.open = false; });
  printJobPanels = [];
});
