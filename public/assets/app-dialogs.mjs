// Central Bootstrap confirmations. Capture events before any async action listener runs.
export function bindAppDialogs(doc,{notes}={}){
 const win=doc.defaultView,approved=new WeakSet(),approvedForms=new WeakSet();let modal,dialog,busy=false;
 function message(text){
  let alert=doc.querySelector('[data-app-dialog-error]');if(!alert){alert=doc.createElement('div');alert.className='alert alert-danger m-3';alert.dataset.appDialogError='';alert.setAttribute('role','alert');doc.querySelector('main')?.prepend(alert);}
  alert.textContent=text;
 }
 function ask(text,{label='Bestätigen',danger=false,source}={}){
  if(!win.bootstrap?.Modal){message('Die Bestätigung konnte nicht geöffnet werden. Bitte die Seite neu laden.');return Promise.resolve(false);}
  if(!modal){
   modal=doc.createElement('div');modal.className='modal';modal.tabIndex=-1;modal.setAttribute('aria-labelledby','app-confirm-title');modal.setAttribute('aria-describedby','app-confirm-message');modal.dataset.appConfirm='';
   modal.innerHTML='<div class="modal-dialog modal-dialog-centered"><div class="modal-content"><div class="modal-header"><h2 class="modal-title fs-5" id="app-confirm-title">Aktion bestätigen</h2><button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Abbrechen"></button></div><div class="modal-body"><div class="alert alert-warning mb-0 text-break" id="app-confirm-message"></div></div><div class="modal-footer"><button type="button" class="btn btn-outline-secondary" data-app-confirm-cancel data-bs-dismiss="modal">Abbrechen</button><button type="button" class="btn" data-app-confirm-accept></button></div></div></div>';
   doc.body.append(modal);dialog=win.bootstrap.Modal.getOrCreateInstance(modal);
  }
  modal.querySelector('#app-confirm-message').textContent=text;
  const accept=modal.querySelector('[data-app-confirm-accept]');accept.textContent=label;accept.className='btn '+(danger?'btn-danger':'btn-primary');
  return new Promise(resolve=>{
   let confirmed=false;
   const yes=()=>{confirmed=true;dialog.hide();};
   accept.addEventListener('click',yes);
   modal.addEventListener('shown.bs.modal',()=>modal.querySelector('[data-app-confirm-cancel]').focus(),{once:true});
   modal.addEventListener('hidden.bs.modal',()=>{accept.removeEventListener('click',yes);if(source?.isConnected)source.focus({preventScroll:true});resolve(confirmed);},{once:true});dialog.show();
  });
 }
 const pending=async()=>{
  if(!notes?.hasUnsavedChanges())return false;
  await Promise.race([notes.flush(),new Promise(resolve=>win.setTimeout(resolve,500))]);return notes.hasUnsavedChanges();
 };
 async function leave(source){
  if(!await pending())return true;
  return ask('Es gibt noch nicht gespeicherte Notizänderungen. Möchtest du die Seite trotzdem verlassen?',{source,label:'Seite verlassen',danger:true});
 }
 const asyncForm=form=>form.querySelector('[name="action"]')?.value==='model_preview'||form.matches('[data-inline-save],[data-job-create],[data-document-upload],[data-document-delete],[data-job-note-form],[data-note-color-form],[data-note-save-form],[data-preview-link]');
 async function confirmAction(button,run){
  if(busy)return;busy=true;notes?.setConfirming(button,true);
  try{
   const label=button.textContent.trim()||button.title||'Bestätigen';
   if(await ask(button.dataset.confirm,{source:button,label,danger:button.matches('.text-danger,.btn-danger,.btn-outline-danger')})){
    // Existing pending saves may update revision fields while the dialog is open.
    await Promise.race([notes?.waitForSaves()??Promise.resolve(),new Promise(resolve=>win.setTimeout(resolve,500))]);
    const form=button.form,native=form&&!asyncForm(form);if(native&&!await leave(button))return;
    if(button.isConnected&&!button.disabled){if(native){if(notes?.hasUnsavedChanges())notes.allowNavigation();approvedForms.add(form);}approved.add(button);try{run();}finally{approved.delete(button);if(form)approvedForms.delete(form);}}
    else if(button.isConnected)message('Die vorherige Aktion läuft noch. Bitte danach erneut versuchen.');
   }
  }finally{notes?.setConfirming(button,false);busy=false;}
 }
 doc.addEventListener('click',event=>{
  const button=event.target.closest('[data-confirm]');
  if(button&&!approved.has(button)){
   if(button.disabled)return;event.preventDefault();event.stopImmediatePropagation();void confirmAction(button,()=>button.click());return;
  }
  const link=event.target.closest('a[href]');
  if(!link||link.matches('[data-read-preview],[data-photo-preview],[data-model-preview]')||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||link.hasAttribute('download')||link.target&&link.target!=='_self'||!notes?.hasUnsavedChanges())return;
  const url=new URL(link.href,doc.baseURI),current=new URL(win.location.href);
  if(!['http:','https:'].includes(url.protocol)||url.origin===current.origin&&url.pathname===current.pathname&&url.search===current.search)return;
  event.preventDefault();event.stopImmediatePropagation();if(busy)return;busy=true;
  void leave(link).then(yes=>{if(yes){notes.allowNavigation();win.location.assign(url.href);}}).finally(()=>{busy=false;});
 },true);
 doc.addEventListener('submit',event=>{
  const form=event.target,button=event.submitter||form.querySelector('button[data-confirm]:not([type="button"]),input[type="submit"][data-confirm]');if(event.defaultPrevented)return;if(approvedForms.has(form)){queueMicrotask(()=>{if(event.defaultPrevented)notes?.cancelNavigation();});return;}
  if(button?.matches('[data-confirm]')&&!approved.has(button)){event.preventDefault();event.stopImmediatePropagation();void confirmAction(button,()=>form.requestSubmit(button));return;}
  if(form.method.toLowerCase()!=='post'||asyncForm(form)||!notes?.hasUnsavedChanges())return;
  event.preventDefault();event.stopImmediatePropagation();if(busy)return;busy=true;
  void leave(button).then(yes=>{if(yes){notes.allowNavigation();approvedForms.add(form);if(button)approved.add(button);try{if(button)form.requestSubmit(button);else form.requestSubmit();}finally{approvedForms.delete(form);if(button)approved.delete(button);}}}).finally(()=>{busy=false;});
 },true);
}
