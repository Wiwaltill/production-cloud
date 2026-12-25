import {readYamahaAsync} from './yamaha-loader.mjs?v=6b798b8ff764';
import {fetchPreview} from './office-files.mjs?v=4eea045ed06a';
import {openPdf} from './pdf-source.mjs?v=bae7d5972957';
const MAX_THUMB_BYTES=10*1024*1024,states=new Map(),queue=[];let running=0;
function sheetPreview(bytes,signal){
 return new Promise((resolve,reject)=>{
  const worker=new Worker(new URL('./spreadsheet-worker.mjs?v=ebadb9abf643',import.meta.url),{type:'module'});
  const abort=()=>{worker.terminate();reject(new DOMException('Abgebrochen','AbortError'));};signal.addEventListener('abort',abort,{once:true});
  const finish=(error,result)=>{signal.removeEventListener('abort',abort);worker.terminate();error?reject(error):resolve(result);};
  worker.onerror=()=>finish(new Error('Tabellenvorschau nicht verfügbar.'));
  worker.onmessage=event=>{const data=event.data;if(!data.ok){finish(new Error(data.message));return;}if(data.id===1)worker.postMessage({id:2,type:'page',sheet:0,page:0,thumbnail:true});else finish(null,data);};
  worker.postMessage({id:1,type:'open',thumbnail:true,data:bytes.buffer},[bytes.buffer]);
 });
}
async function render(link,state){
 const signal=state.abort.signal,bytes=await fetchPreview(link.href,signal,MAX_THUMB_BYTES),container=link.querySelector('[data-document-thumb-content]');if(!link.isConnected||signal.aborted)return;
 if(link.dataset.readPreview==='pdf'){
  const loading=await openPdf(bytes);state.cleanup.push(()=>{loading.destroy().catch(()=>{});});if(signal.aborted){await loading.destroy();return;}
  const pdf=await loading.promise;if(signal.aborted)return;if(pdf.numPages>2000)throw new Error('PDF zu umfangreich.');
  const page=await pdf.getPage(1),original=page.getViewport({scale:1}),scale=Math.min(480/original.width,Math.sqrt(1000000/(original.width*original.height))),viewport=page.getViewport({scale}),canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
  const task=page.render({canvas,canvasContext:canvas.getContext('2d'),viewport});state.cleanup.push(()=>task.cancel());await task.promise;if(signal.aborted)return;container.replaceChildren(canvas);
  await loading.destroy();state.cleanup=[];
 }else if(link.dataset.readPreview==='docx'){
  const {renderWord}=await import('./word-reader.mjs?v=b4c5001883c5');if(signal.aborted)return;
  const page=document.createElement('div');page.className='document-mini-page';renderWord(bytes,page,{thumbnail:true});if(!page.textContent.trim())throw new Error('Keine Textvorschau verfügbar.');container.replaceChildren(page);
 }else if(['wing','wwb','m32','m32snippet','dm7','clf'].includes(link.dataset.readPreview)){
  const {parseShow,overviewTable}=await import('./show-overview.mjs?v=5bde6b0fa10b');if(signal.aborted)return;
  const model=await (['dm7','clf'].includes(link.dataset.readPreview)?readYamahaAsync(bytes,link.dataset.readPreview,signal,{thumbnail:true}):parseShow(bytes,link.dataset.readPreview,{filename:link.dataset.readName}));if(signal.aborted)return;const section=model.sections[0],page=document.createElement('div');page.className='document-mini-page document-mini-sheet';
  const heading=document.createElement('p');heading.textContent=model.title+' · '+section.title;const indexes=link.dataset.readPreview==='wwb'&&!model.m32Show?['Kanal','Name','Modell','Serie','Frequenz (MHz)','Zone'].map(name=>section.columns.indexOf(name)).filter(index=>index>=0).slice(0,5):[0,1,2,3,4].filter(index=>index<section.columns.length);page.append(heading,overviewTable({...section,columns:indexes.map(index=>section.columns[index])},section.rows.slice(0,6).map(row=>indexes.map(index=>row[index]))));container.replaceChildren(page);
 }else{
  const data=await sheetPreview(bytes,signal);if(signal.aborted)return;const page=document.createElement('div');page.className='document-mini-page document-mini-sheet';const table=document.createElement('table'),head=table.createTHead().insertRow();head.append(document.createElement('th'));
  for(let col=0;col<data.columns;col++){const cell=document.createElement('th');cell.textContent=String.fromCharCode(65+col);head.append(cell);}
  const body=table.createTBody();data.values.forEach((values,index)=>{const row=body.insertRow(),number=document.createElement('th');number.textContent=String(index+1);row.append(number);for(const value of values){const cell=row.insertCell();cell.textContent=value.slice(0,160);}});page.append(table);container.replaceChildren(page);
 }
 link.dataset.thumbReady='true';link.querySelector('[data-document-thumb-fallback]').hidden=true;fit(link);
}
function fit(link){link.style.setProperty('--document-thumb-scale',String(link.clientWidth/720));}
const resize=new ResizeObserver(entries=>entries.forEach(entry=>fit(entry.target)));
async function pump(){
 while(running<2&&queue.length){
  const link=queue.shift(),state=states.get(link);if(!state||!link.isConnected)continue;running++;
  const done=window.PortalUI?.busy(link,{initial:link.dataset.thumbReady!=='true',shape:'preview'});
  const timer=setTimeout(()=>state.abort.abort(),15000);
  void render(link,state).catch(()=>{state.cleanup.splice(0).forEach(cleanup=>cleanup());if(link.isConnected)link.querySelector('[data-document-thumb-fallback]').textContent='Vorschau öffnen';}).finally(()=>{done?.();clearTimeout(timer);running--;pump();});
 }
}
const observer=new IntersectionObserver(entries=>{
 for(const entry of entries)if(entry.isIntersecting){observer.unobserve(entry.target);queue.push(entry.target);}pump();
},{rootMargin:'120px'});
function scan(){
 for(const [link,state] of states)if(!link.isConnected){state.abort.abort();state.cleanup.forEach(cleanup=>cleanup());resize.unobserve(link);observer.unobserve(link);states.delete(link);}
 for(const link of document.querySelectorAll('a[data-document-thumb]'))if(!states.has(link)){
  const state={abort:new AbortController(),cleanup:[]};state.abort.signal.addEventListener('abort',()=>state.cleanup.splice(0).forEach(cleanup=>cleanup()),{once:true});states.set(link,state);resize.observe(link);fit(link);
  if(Number(link.dataset.documentSize)>MAX_THUMB_BYTES){link.querySelector('[data-document-thumb-fallback]').textContent='Vorschau öffnen';continue;}observer.observe(link);
 }
}
scan();new MutationObserver(records=>{
 if(records.some(record=>[...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1&&(node.matches('[data-document-thumb]')||node.querySelector('[data-document-thumb]')))))scan();
}).observe(document.body,{childList:true,subtree:true});
