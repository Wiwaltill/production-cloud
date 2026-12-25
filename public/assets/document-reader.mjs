import {openScenePreference} from './scene-account.mjs?v=acfabfcd41bb';
import {previewPhase} from './preview-phase.mjs?v=91f91d6f84a3';
import {openYamahaAsync} from './yamaha-loader.mjs?v=6b798b8ff764';
import {observePreviewDock} from './floating-preview.mjs?v=e2845302d13b';
import {openPdf} from './pdf-source.mjs?v=bae7d5972957';
import {fetchPreview} from './office-files.mjs?v=4eea045ed06a';
let modal,active;
function makeModal(){
 if(modal)return modal;
 modal=document.createElement('div');modal.className='modal fade document-reader';modal.tabIndex=-1;modal.setAttribute('aria-labelledby','document-reader-title');
 const symbol=name=>`<span class="pc-symbol bi bi-${name}" aria-hidden="true"></span>`;
 modal.innerHTML=`<div class="modal-dialog modal-fullscreen"><div class="modal-content"><button type="button" class="reading-close btn border bg-body shadow rounded-circle" data-bs-dismiss="modal" aria-label="Schließen"><span class="btn-close" aria-hidden="true"></span></button><div class="modal-body reading-stage p-3" data-reader-stage tabindex="0" aria-label="Dokumentinhalt"></div><div class="reading-dock border bg-body rounded-4 shadow p-2" role="region" aria-label="Dokumentsteuerung"><h2 class="modal-title small text-body-secondary text-truncate text-center mb-1" id="document-reader-title">Lesevorschau</h2><div class="reading-toolbar d-flex flex-wrap gap-2 align-items-center justify-content-center"><div data-reader-pdf hidden class="d-flex flex-wrap gap-1 align-items-center justify-content-center"><button class="btn btn-outline-secondary btn-sm reading-control" type="button" data-pdf-prev aria-label="Vorherige Seite">${symbol('chevron-left')}</button><label class="small d-flex align-items-center gap-1 mb-0"><span class="visually-hidden">Seite</span><input class="form-control form-control-sm" type="number" min="1" value="1" data-pdf-page></label><span class="small" data-pdf-count></span><button class="btn btn-outline-secondary btn-sm reading-control" type="button" data-pdf-next aria-label="Nächste Seite">${symbol('chevron-right')}</button><button class="btn btn-outline-secondary btn-sm reading-control" type="button" data-pdf-minus aria-label="Verkleinern">${symbol('dash-lg')}</button><button class="btn btn-outline-secondary btn-sm reading-control" type="button" data-pdf-plus aria-label="Vergrößern">${symbol('plus-lg')}</button><button class="btn btn-outline-secondary btn-sm reading-control" type="button" data-pdf-fit aria-label="Einpassen" title="Einpassen">${symbol('arrows-fullscreen')}</button><button class="btn btn-outline-secondary btn-sm reading-control" type="button" data-reader-search-toggle aria-label="Im PDF suchen" title="Suchen" aria-expanded="false">${symbol('search')}</button><form hidden class="reading-search gap-1" data-pdf-search><input class="form-control form-control-sm" type="search" placeholder="Im PDF suchen" aria-label="Im PDF suchen" maxlength="200"><button class="btn btn-outline-secondary btn-sm">Suchen</button></form></div><div data-reader-sheet hidden class="d-flex flex-wrap gap-1 align-items-center justify-content-center"><label class="small d-flex gap-2 align-items-center mb-0"><span class="visually-hidden">Tabellenblatt</span><select class="form-select form-select-sm" data-sheet-select></select></label><button class="btn btn-outline-secondary btn-sm reading-control" type="button" data-sheet-prev aria-label="Vorherige Zeilen">${symbol('chevron-left')}</button><span class="small" data-sheet-page></span><button class="btn btn-outline-secondary btn-sm reading-control" type="button" data-sheet-next aria-label="Nächste Zeilen">${symbol('chevron-right')}</button></div><span class="small" data-reader-info></span><a class="btn btn-outline-secondary btn-sm reading-control" data-reader-download download aria-label="Herunterladen" title="Herunterladen">${symbol('download')}</a></div><p class="reading-notice alert alert-info" role="status" aria-live="polite" data-reader-status tabindex="0" aria-label="Dateihinweise" hidden></p></div></div></div>`;
 modal.querySelector('[data-reader-search-toggle]').addEventListener('click',()=>{const form=el('[data-pdf-search]');form.hidden=!form.hidden;el('[data-reader-search-toggle]').setAttribute('aria-expanded',String(!form.hidden));if(!form.hidden)form.querySelector('input').focus();});
 observePreviewDock(modal,el('[data-reader-stage]'));

 document.body.append(modal);
 modal.addEventListener('hidden.bs.modal',()=>{active?.suiteDone?.();active?.abort.abort();active?.cleanup.forEach(fn=>fn());active=null;modal.querySelector('[data-reader-stage]').replaceChildren();});return modal;
}
const el=selector=>modal.querySelector(selector);
const status=(text,show=false,error=false)=>{el('[data-reader-status]').textContent=text;el('[data-reader-status]').classList.toggle('alert-danger',error);el('[data-reader-status]').classList.toggle('alert-info',!error);el('[data-reader-status]').hidden=!show;};
function loading(label,completed=null,total=null){
 const stage=el('[data-reader-stage]');let box=stage.querySelector('[data-reader-loading]');
 if(!box){box=document.createElement('div');box.className='card border-0 shadow-sm mx-auto my-5 p-4';box.style.maxWidth='28rem';box.dataset.readerLoading='';box.innerHTML='<p class="small mb-2" role="status" aria-live="polite" data-loading-label></p><div class="progress" role="progressbar" aria-label="Dateivorschau laden" aria-valuemin="0" aria-valuemax="100"><div class="progress-bar progress-bar-striped progress-bar-animated"></div></div>';stage.replaceChildren(box);}
 box.querySelector('[data-loading-label]').textContent=label;const progress=box.querySelector('[role=progressbar]'),bar=progress.firstElementChild,known=Number.isFinite(completed)&&Number.isFinite(total)&&total>0;
 if(known){const percent=Math.round(Math.max(0,Math.min(1,completed/total))*100);progress.setAttribute('aria-valuenow',String(percent));bar.style.width=percent+'%';bar.textContent=percent+' %';}else{progress.removeAttribute('aria-valuenow');bar.style.width='100%';bar.textContent='';}
}
async function readPdf(bytes,session){
 const loading=await openPdf(bytes);if(session.abort.signal.aborted){await loading.destroy();return;}
 session.cleanup.push(()=>{loading.destroy().catch(()=>{});});
 const pdf=await loading.promise;if(session.abort.signal.aborted)return;
 if(pdf.numPages>2000)throw new Error('Das PDF ist für die Vorschau zu umfangreich (maximal 2000 Seiten).');
 el('[data-reader-pdf]').hidden=false;el('[data-pdf-count]').textContent='von '+pdf.numPages;el('[data-pdf-page]').max=String(pdf.numPages);
 const stage=el('[data-reader-stage]'),canvas=document.createElement('canvas');canvas.className='reading-pdf-canvas';canvas.setAttribute('aria-label','PDF-Seite');stage.replaceChildren(canvas);
 let page=1,zoom=1,task,revision=0,searching=false,notice='',noticeError=false;
 async function render(){
  const token=++revision;const prior=task;prior?.cancel();if(prior)await prior.promise.catch(()=>{});if(token!==revision||session.abort.signal.aborted)return;const current=await pdf.getPage(page);if(token!==revision||session.abort.signal.aborted)return;
  const original=current.getViewport({scale:1}),fit=Math.min(1.7,Math.max(200,stage.clientWidth-32)/original.width),scale=fit*zoom;
  const viewport=current.getViewport({scale});const ratio=Math.min(devicePixelRatio||1,2);
  const resolution=Math.min(ratio,Math.sqrt(12000000/(viewport.width*viewport.height)));
  canvas.width=Math.max(1,Math.floor(viewport.width*resolution));canvas.height=Math.max(1,Math.floor(viewport.height*resolution));canvas.style.width=viewport.width+'px';canvas.style.height=viewport.height+'px';
  task=current.render({canvas,canvasContext:canvas.getContext('2d'),viewport,transform:resolution!==1?[resolution,0,0,resolution,0,0]:null});
  try{await task.promise;}catch(error){if(error.name==='RenderingCancelledException')return;throw error;}
  if(token!==revision||session.abort.signal.aborted)return;
  el('[data-pdf-page]').value=String(page);el('[data-pdf-prev]').disabled=page===1;el('[data-pdf-next]').disabled=page===pdf.numPages;stage.scrollTo({top:0,left:0});el('[data-reader-info]').textContent=Math.round(zoom*100)+' %';status(notice||'Seite '+page+' von '+pdf.numPages+' · '+Math.round(zoom*100)+' %',Boolean(notice),noticeError);
 }
 const run=(resetNotice=true)=>{if(resetNotice){notice='';noticeError=false;}return render().catch(error=>{if(!session.abort.signal.aborted)status('PDF-Seite konnte nicht angezeigt werden.',true,true);});};
 const listen=(selector,event,fn)=>el(selector).addEventListener(event,fn,{signal:session.abort.signal});
 listen('[data-pdf-prev]','click',()=>{page=Math.max(1,page-1);run();});listen('[data-pdf-next]','click',()=>{page=Math.min(pdf.numPages,page+1);run();});
 listen('[data-pdf-page]','change',()=>{page=Math.min(pdf.numPages,Math.max(1,Number(el('[data-pdf-page]').value)||1));run();});
 listen('[data-pdf-minus]','click',()=>{zoom=Math.max(.5,zoom-.25);run();});listen('[data-pdf-plus]','click',()=>{zoom=Math.min(4,zoom+.25);run();});listen('[data-pdf-fit]','click',()=>{zoom=1;run();});
 listen('[data-pdf-search]','submit',async event=>{
  event.preventDefault();const query=event.target.querySelector('input').value.trim().toLocaleLowerCase('de');if(!query||searching)return;notice='';noticeError=false;searching=true;const button=event.target.querySelector('button');button.disabled=true;
  try{for(let offset=0;offset<pdf.numPages;offset++){if(session.abort.signal.aborted)return;const index=(page+offset)%pdf.numPages+1;status('Suche auf Seite '+index+' …');const text=await (await pdf.getPage(index)).getTextContent();if(text.items.map(item=>item.str||'').join(' ').toLocaleLowerCase('de').includes(query)){page=index;notice='Suchtext gefunden auf Seite '+page+'.';await render();status(notice,true);return;}}notice='Kein Treffer im durchsuchbaren PDF-Text.';status(notice,true);}
  catch{if(!session.abort.signal.aborted){notice='Der PDF-Text konnte nicht durchsucht werden.';noticeError=true;status(notice,true,true);}}finally{searching=false;button.disabled=false;}
 });
 let resizeTimer,lastWidth=stage.clientWidth;const observer=new ResizeObserver(()=>{if(Math.abs(stage.clientWidth-lastWidth)<1)return;lastWidth=stage.clientWidth;clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>run(false),120);});observer.observe(stage);session.cleanup.push(()=>{clearTimeout(resizeTimer);observer.disconnect();task?.cancel();});await render();
}
async function readSpreadsheet(bytes,session){
 const worker=new Worker(new URL('./spreadsheet-worker.mjs?v=ebadb9abf643',import.meta.url),{type:'module'});let next=0,pending=new Map(),sheet=0,page=0,revision=0;
 session.cleanup.push(()=>{worker.terminate();for(const request of pending.values())request.reject(new Error('Vorschau geschlossen.'));pending.clear();});
 worker.onmessage=event=>{const entry=pending.get(event.data.id);if(!entry)return;pending.delete(event.data.id);event.data.ok?entry.resolve(event.data):entry.reject(new Error(event.data.message));};
 worker.onerror=()=>{for(const entry of pending.values())entry.reject(new Error('Die Tabellenansicht konnte nicht geladen werden.'));pending.clear();};
 const ask=(type,extra={})=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});worker.postMessage({id,type,...extra},extra.data?[extra.data]:[]);});
 const opened=await ask('open',{data:bytes.buffer});if(session.abort.signal.aborted)return;
 el('[data-reader-sheet]').hidden=false;const select=el('[data-sheet-select]');select.replaceChildren();opened.sheets.forEach((name,index)=>{const option=document.createElement('option');option.value=String(index);option.textContent=name;select.append(option);});
 async function render(){
  const token=++revision;status('Tabellenblatt wird geladen …');const result=await ask('page',{sheet,page});if(token!==revision||session.abort.signal.aborted)return;
  const table=document.createElement('table');table.className='table table-bordered table-sm reading-sheet';const head=table.createTHead().insertRow();head.append(document.createElement('th'));
  for(let col=0;col<result.columns;col++){const cell=document.createElement('th');let name='',index=col;do{name=String.fromCharCode(65+index%26)+name;index=Math.floor(index/26)-1;}while(index>=0);cell.textContent=name;head.append(cell);}
  const body=table.createTBody();result.values.forEach((values,index)=>{const row=body.insertRow(),label=document.createElement('th');label.scope='row';label.textContent=String(result.start+index+1);row.append(label);for(const value of values){const cell=row.insertCell();cell.textContent=value;}});
  const stage=el('[data-reader-stage]');stage.replaceChildren(table);stage.scrollTo(0,0);el('[data-sheet-prev]').disabled=page===0;el('[data-sheet-next]').disabled=(page+1)*100>=result.rows;
  el('[data-sheet-page]').textContent='Zeilen '+(result.rows?result.start+1:0)+'–'+Math.min(result.rows,result.start+100)+' von '+result.rows;
  status(result.limited?'Vorschau auf 10.000 Zeilen und 200 Spalten begrenzt.':'Tabelle geladen.',result.limited);
 }
 const run=()=>render().catch(error=>{if(!session.abort.signal.aborted)status(error.message,true,true);});
 select.addEventListener('change',()=>{sheet=Number(select.value);page=0;run();},{signal:session.abort.signal});
 el('[data-sheet-prev]').addEventListener('click',()=>{page=Math.max(0,page-1);run();},{signal:session.abort.signal});el('[data-sheet-next]').addEventListener('click',()=>{page++;run();},{signal:session.abort.signal});await render();
}
async function openReader(link){
 makeModal();active?.suiteDone?.();active?.abort.abort();active?.cleanup.forEach(fn=>fn());
 const session={abort:new AbortController(),cleanup:[]};active=session;
 modal.classList.toggle('show-reading-overview',['wing','wwb','m32','m32snippet','dm7','clf'].includes(link.dataset.readPreview));
 el('[data-sheet-prev]').hidden=false;el('[data-sheet-next]').hidden=false;
 el('[data-pdf-search]').hidden=true;el('[data-reader-search-toggle]').setAttribute('aria-expanded','false');
 el('[data-sheet-select]').setAttribute('aria-label','Tabellenblatt');
 el('[data-reader-pdf]').hidden=true;el('[data-reader-sheet]').hidden=true;el('[data-reader-info]').textContent='';el('[data-reader-stage]').replaceChildren();el('.modal-title').textContent=link.dataset.readTitle||'Lesevorschau';el('[data-reader-download]').href=link.href;
 bootstrap.Modal.getOrCreateInstance(modal).show();status('Dokument wird geladen …');loading('Datei wird geladen …');
 session.suiteDone=window.PortalUI?.busy(el('[data-reader-stage]'),{initial:true,shape:'preview'});
 try{
  const bytes=await fetchPreview(link.href,session.abort.signal,['wing','wwb','m32','m32snippet','dm7','clf'].includes(link.dataset.readPreview)?8*1024*1024:undefined,({loaded,total})=>{if(active===session&&!session.abort.signal.aborted)loading('Datei laden (Download)',loaded,total);});if(active!==session)return;loading('Vorschau wird vorbereitet …');
  if(link.dataset.readPreview==='pdf')await readPdf(bytes,session);
  else if(link.dataset.readPreview==='docx'){const {renderWord}=await import('./word-reader.mjs?v=b4c5001883c5');if(active!==session)return;const rendered=renderWord(bytes,el('[data-reader-stage]'));session.cleanup.push(rendered.dispose);const warnings=rendered.warnings.filter(text=>!text.startsWith('Leseansicht:'));status(warnings.join(' ')||'Word-Vorschau geladen.',warnings.length>0);}
  else if(['wing','wwb','m32','m32snippet','dm7','clf'].includes(link.dataset.readPreview)){
   const {parseShow,showOverview}=await import('./show-overview.mjs?v=5bde6b0fa10b');if(active!==session)return;
   const yamaha=['dm7','clf'].includes(link.dataset.readPreview),preference=await openScenePreference(link,session.abort.signal,{onError:message=>{if(active===session)status(message,true);}}),opened=yamaha?await openYamahaAsync(bytes,link.dataset.readPreview,session.abort.signal,{preferredScene:preference.scene,onProgress:progress=>{if(active===session&&!session.abort.signal.aborted){const phase=previewPhase(progress);loading(phase.label,phase.completed,phase.total);}}}):null;
   let model=yamaha?opened.model:await parseShow(bytes,link.dataset.readPreview,{filename:link.dataset.readName});
   const m32=model.m32Show?await(await import('./m32-show.mjs?v=faacd1cbafb3')).openM32Show(model,{signal:session.abort.signal,preferredScene:preference.scene,companionUrl:link.dataset.showCompanionsUrl,onProgress:progress=>{if(active===session&&!session.abort.signal.aborted){const phase=previewPhase(progress);loading(phase.label,phase.completed,phase.total);}}}):null;if(m32)model=m32.model;if(active!==session)return;loading('Channel-Strips werden aufgebaut …');el('[data-reader-sheet]').hidden=false;
   showOverview(model,el('[data-reader-stage]'),{select:el('[data-sheet-select]'),prev:el('[data-sheet-prev]'),next:el('[data-sheet-next]'),page:el('[data-sheet-page]')},session.abort.signal,{loadSnapshot:opened?.loadSnapshot??m32?.loadSnapshot,onSnapshotChange:(id,meta)=>preference.save(id,meta)});
   status([...model.warnings,preference.warning].filter(Boolean).join(' '),model.warnings.length>0||Boolean(preference.warning));
  }
  else if(link.dataset.readPreview==='xlsx'||link.dataset.readPreview==='xls')await readSpreadsheet(bytes,session);
  else throw new Error('Dieses Dateiformat unterstützt keine Lesevorschau.');
 }catch(error){if(active===session&&!session.abort.signal.aborted){el('[data-reader-loading]')?.remove();status(error.name==='PasswordException'?'Passwortgeschützte PDFs werden in der Vorschau nicht unterstützt.':error.message||'Die Vorschau konnte nicht geladen werden. Bitte die Originaldatei herunterladen.',true,true);}}finally{session.suiteDone?.();}
}
document.addEventListener('click',event=>{const link=event.target.closest('a[data-read-preview]');if(link){event.preventDefault();openReader(link);}});
