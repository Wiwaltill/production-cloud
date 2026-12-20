import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
const notes=new Map([[1,{title:'First',body:'First note',revision:1,color:'yellow'}],[2,{title:'Second',body:'Second note',revision:1,color:'yellow'}]]);let next=2;let order=[1,2],failOrder=false,failColor=false,failSave=false,loseCreate=false,holdSave=null;const requests=[],keys=new Map();
const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function hidden(id,action,attrs=''){return '<form method="post" '+attrs+'><input type="hidden" name="action" value="'+action+'"><input type="hidden" name="csrf" value="csrf-test"><input type="hidden" name="note_id" value="'+id+'"><input type="hidden" name="revision" value="'+(notes.get(id)?.revision||0)+'"><input type="hidden" name="note_create_key" value="">';}
function palette(id){return hidden(id,'job_note_color','data-note-color-form')+'<span data-note-color-chip class="note-color-dot note-dot-yellow"></span>'+['yellow','blue','green','red','purple','gray'].map(color=>'<button class="note-color-button" name="note_color" value="'+color+'" data-note-color="'+color+'" aria-pressed="'+((notes.get(id)?.color||'yellow')===color)+'">'+color+'</button>').join('')+'</form>';}
function card(id){const note=notes.get(id)||{title:'',body:'',color:'yellow'};return '<article class="col job-note-col" data-note-card '+(id?'data-note-id="'+id+'"':'data-note-new hidden')+'><section class="card card-body job-note note-color-'+note.color+'"><h3 class="note-title" contenteditable="plaintext-only" data-note-title data-note-field="title">'+escape(note.title)+'</h3><button type="button" class="note-drag-handle btn" data-note-drag data-note-saved-only '+(!id?'hidden':'')+'>Move</button>'+palette(id)+'<div class="job-note-body pc-prewrap" contenteditable="plaintext-only" data-note-field="body">'+escape(note.body)+'</div>'+hidden(id,'job_note_save','data-note-save-form hidden')+'</form><div data-note-save-error hidden><span data-note-save-message></span><button type="button" data-note-retry>Retry</button></div>'+hidden(id,'job_note_delete','data-job-note-form')+'<p data-note-error hidden></p><button class="btn btn-outline-danger" data-note-saved-only '+(!id?'hidden':'')+' data-confirm="Delete note?">Delete</button></form><button type="button" data-note-discard '+(id?'hidden':'')+' data-confirm="Discard draft?">Discard</button></section></article>';}
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname.startsWith('/assets/')&&!url.pathname.includes('..')){res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':'text/javascript');res.end(await readFile(new URL('../public'+url.pathname,import.meta.url)));return;}
 if(url.pathname==='/init.mjs'){res.setHeader('Content-Type','text/javascript');res.end(`import {bindJobNotes} from '/assets/job-notes.mjs';import {bindAppDialogs} from '/assets/app-dialogs.mjs';window.confirm=window.alert=()=>{throw Error('Native popup must not be used')};const notes=bindJobNotes(document);bindAppDialogs(document,{notes});window.otherSaves=0;window.previewClicks=0;document.addEventListener('click',event=>{if(event.target.closest('[data-preview-test]')){event.preventDefault();window.previewClicks++;}});document.addEventListener('submit',event=>{if(event.target.matches('[data-other-form]')){event.preventDefault();window.otherSaves++;}});window.ready=true;`);return;}
 if(req.method==='POST'){
  let body='';for await(const chunk of req)body+=chunk;requests.push(body);const fields=Object.fromEntries([...body.matchAll(/name="([^"\r\n]+)"\r\n\r\n([\s\S]*?)\r\n--/g)].map(match=>[match[1],match[2]]));res.setHeader('Content-Type','application/json');
  const fail=(status,message)=>{res.statusCode=status;res.end(JSON.stringify({ok:false,message}));};
  if(fields.action==='job_note_color'){if(failColor){fail(409,'Color failed');return;}const id=Number(fields.note_id);notes.get(id).color=fields.note_color;res.end(JSON.stringify({ok:true,id,color:fields.note_color,message:'Color saved'}));return;}
  if(fields.action==='job_note_reorder'){if(failOrder){fail(409,'Sort conflict');return;}order=[...body.matchAll(/name="note_order\[\]"\r\n\r\n([0-9]+)\r\n--/g)].map(match=>Number(match[1]));res.end(JSON.stringify({ok:true,order,message:'Order saved'}));return;}
  if(failSave&&fields.action==='job_note_save'){fail(422,'Save failed');return;}
  const creating=!Number(fields.note_id),deleting=fields.action==='job_note_delete';let id=Number(fields.note_id);
  if(deleting){notes.delete(id);order=order.filter(value=>value!==id);}
  else if(creating&&keys.has(fields.note_create_key)){id=keys.get(fields.note_create_key);}
  else{if(!creating&&Number(fields.revision)!==notes.get(id).revision){fail(409,'Revision conflict');return;}if(creating){id=++next;keys.set(fields.note_create_key,id);order.push(id);}notes.set(id,{title:fields.note_title.trim(),body:fields.note_body.trim(),revision:(notes.get(id)?.revision||0)+1,color:creating?fields.note_color:notes.get(id).color});}
  const result={ok:true,id,html:deleting?null:card(id),note:deleting?null:{id,...notes.get(id)},count:notes.size,message:'Saved'};
  if(creating&&loseCreate){loseCreate=false;res.statusCode=502;res.end('Lost response');return;}
  if(holdSave&&fields.action==='job_note_save')await holdSave;
  res.end(JSON.stringify(result));return;
 }
 res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/vendor/bootstrap/bootstrap.min.css"><link rel="stylesheet" href="/assets/app.css"><script defer src="/assets/vendor/bootstrap/bootstrap.bundle.min.js"></script><script type="module" src="/init.mjs"></script><main class="container"><button type="button" data-outside>Outside notes</button><a href="/elsewhere" data-other-page>Other page</a><a href="/document.pdf" data-read-preview="pdf" data-preview-test>Read preview</a><form method="post" data-other-form><button type="submit" data-confirm="Archive this entry?" data-other-confirm>Archive</button></form><div data-job-notes><span data-notes-count>'+notes.size+'</span><p data-notes-empty hidden>Empty</p><p data-notes-feedback hidden></p><button type="button" data-note-open="new" aria-expanded="false">New note</button><div class="row row-cols-1 row-cols-lg-2 g-3" data-notes-list>'+order.map(card).join('')+card(0)+'</div><form data-note-order-form hidden><input name="action" value="job_note_reorder"><input name="csrf" value="csrf-test"></form></div></main>');
 }catch(error){res.statusCode=500;res.end(error.message);}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const profile=await mkdtemp(join(tmpdir(),'pc-bootstrap-browser-'));
const chrome=process.env.CHROME_BIN || (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
const child=spawn(chrome,['--headless','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-networking','--no-first-run','--disable-sync','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let ws;const timer=setTimeout(()=>child.kill('SIGKILL'),60000);
try {
  let port;
  for(let i=0;i<100;i++){try{const candidate=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0].trim();if(/^[0-9]+$/.test(candidate)){port=candidate;break;}}catch{}await delay(100);}
  assert.ok(port,'Chrome remote debugging started');
  const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise(r=>ws.addEventListener('open',r,{once:true}));
  let id=0;const pending=new Map(),errors=[];
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));});
  const evaluate=async(expression)=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
  const click=async selector=>{
    const point=await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'nearest',behavior:'instant'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height};})()`);
    assert.ok(point.width>0&&point.height>0,'Clicked control is visible: '+selector);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});
  };
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});
  await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/index.php?page=production&id=7&job=3`});
  for(let i=0;i<100;i++){if(await evaluate('Boolean(window.ready)'))break;await delay(30);}
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:900,deviceScaleFactor:1,mobile:true});
  const ids=()=>evaluate(`[...document.querySelector('[data-notes-list]').children].filter(card=>card.hasAttribute('data-note-id')).map(card=>Number(card.dataset.noteId))`);
  const waitSave=async()=>{for(let i=0;i<100;i++){if(await evaluate(`document.querySelector('[data-notes-feedback]').textContent==='Order saved' && !document.querySelector('[data-note-drag]').disabled`))return;await delay(30);}throw Error('Sort save failed: '+await evaluate(`document.querySelector('[data-notes-feedback]').textContent`));};
  async function drag(from,to,touch){
    const points=await evaluate(`(()=>{window.scrollTo({top:0,behavior:'instant'});const a=document.querySelector('[data-note-id="${from}"] [data-note-drag]').getBoundingClientRect(),b=document.querySelector('[data-note-id="${to}"]').getBoundingClientRect();return {x:a.x+a.width/2,y:a.y+a.height/2,tx:b.x+b.width/2,ty:b.bottom-8};})()`);
    await send('Emulation.setTouchEmulationEnabled',{enabled:touch,maxTouchPoints:1});
    if(touch)await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:points.x,y:points.y,id:1}]});else await send('Input.dispatchMouseEvent',{type:'mousePressed',x:points.x,y:points.y,button:'left',clickCount:1});
    for(let i=1;i<=12;i++){const x=points.x+(points.tx-points.x)*i/12,y=points.y+(points.ty-points.y)*i/12;if(touch)await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y,id:1}]});else await send('Input.dispatchMouseEvent',{type:'mouseMoved',x,y,button:'left',buttons:1});await delay(60);}
    if(touch)await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});else await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:points.tx,y:points.ty,button:'left',clickCount:1});await waitSave();
  }
  await drag(1,2,false);assert.deepEqual(await ids(),[2,1],'Mouse drag changes order');assert.deepEqual(order,[2,1],'Mouse order is saved');
  await send('Page.reload');await delay(300);assert.deepEqual(await ids(),[2,1],'Reload retains saved order');
  await drag(2,1,true);assert.deepEqual(await ids(),[1,2],'Mobile touch drag changes order');assert.deepEqual(order,[1,2],'Touch order is saved');
  await evaluate(`document.querySelector('[data-note-id="1"] [data-note-drag]').focus()`);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});await delay(200);assert.deepEqual(await ids(),[2,1],'Keyboard ordering works');
  failOrder=true;await evaluate(`document.querySelector('[data-note-id="1"] [data-note-drag]').focus()`);await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38});await delay(200);assert.deepEqual(await ids(),[2,1],'Rejected sorting restores visible order');failOrder=false;
  const field=(id,name)=>`[data-note-id="${id}"] [data-note-field="${name}"]`;
  const write=async(selector,value)=>{await click(selector);await evaluate(`(()=>{const field=document.querySelector(${JSON.stringify(selector)});field.textContent=${JSON.stringify(value)};field.dispatchEvent(new Event('input',{bubbles:true}));})()`);};
  const leave=()=>click('[data-outside]');
  const settled=async()=>{for(let i=0;i<100;i++){if(await evaluate(`!document.querySelector('[aria-busy="true"]')`)){await delay(60);if(await evaluate(`!document.querySelector('[aria-busy="true"]')`))return;}await delay(30);}throw Error('Saving did not settle');};
  const answer=async accept=>{for(let i=0;i<100;i++){if(await evaluate(`Boolean(document.querySelector('[data-app-confirm].show'))`))break;await delay(20);}assert.equal(await evaluate(`Boolean(document.querySelector('[data-app-confirm].show'))`),true,'Bootstrap confirmation is visible');await click(accept?'[data-app-confirm-accept]':'[data-app-confirm-cancel]');await delay(50);};
  await evaluate(`(()=>{const form=document.querySelector('[data-other-form]'),button=form.querySelector('button');form.requestSubmit();form.requestSubmit(button);})()`);
  assert.equal(await evaluate('window.otherSaves'),0,'Keyboard/programmatic submits wait for confirmation');await answer(false);assert.equal(await evaluate('window.otherSaves'),0,'Cancel submits nothing');
  await evaluate(`document.querySelector('[data-other-form]').requestSubmit(document.querySelector('[data-other-confirm]'))`);await answer(true);assert.equal(await evaluate('window.otherSaves'),1,'Approval submits exactly once without a second confirmation');
  let before=requests.length;await click(field(1,'title'));await leave();await settled();assert.equal(requests.length,before,'Unchanged notes do not send saves');
  await write(field(1,'title'),'Changed title');await write(field(1,'body'),'Direct note text');assert.equal(requests.length,before,'Moving between title and body does not save prematurely');
  await evaluate(`window.originalCard=document.querySelector('[data-note-id="1"]')`);await leave();await settled();
  assert.equal(notes.get(1).title,'Changed title');assert.equal(notes.get(1).body,'Direct note text');assert.equal(await evaluate(`window.originalCard===document.querySelector('[data-note-id="1"]')`),true,'Autosave preserves the editable DOM');
  assert.equal(await evaluate(`document.querySelectorAll('[data-note-card] textarea,[data-note-card] input:not([type="hidden"])').length`),0,'Notes contain no separate text fields');
  assert.equal(await evaluate(`document.querySelector('[data-notes-feedback]').hidden`),true,'No success banner');
  let release;holdSave=new Promise(r=>{release=r;});await write(field(1,'body'),'First pending snapshot');await leave();await delay(100);
  await write(field(1,'body'),'Continued typing while saving');holdSave=null;release();await settled();assert.equal(await evaluate(`document.querySelector(${JSON.stringify(field(1,'body'))}).textContent`),'Continued typing while saving','Slow response cannot overwrite newer typing');
  assert.equal(await evaluate(`document.activeElement===document.querySelector(${JSON.stringify(field(1,'body'))})`),true,'Save keeps current focus');await leave();await settled();assert.equal(notes.get(1).body,'Continued typing while saving','Latest draft saves on next leave with fresh revision');
  failSave=true;await write(field(2,'body'),'Failed draft retained');await leave();await settled();
  assert.equal(await evaluate(`document.querySelector('[data-note-id="2"] [data-note-save-error]').hidden`),false,'Failed save shows a local retry action');assert.equal(notes.get(2).body,'Second note');
  assert.equal(await evaluate(`(()=>{const e=new Event('beforeunload',{cancelable:true});window.dispatchEvent(e);return e.defaultPrevented;})()`),true,'Leaving the page warns about unsaved text');
  before=requests.length;await click(field(2,'body'));await leave();await settled();assert.equal(requests.length,before,'Failed requests are not retried automatically');
  await click('[data-preview-test]');assert.equal(await evaluate('window.previewClicks'),1,'In-app previews remain available while a note is unsaved');assert.equal(await evaluate(`Boolean(document.querySelector('[data-app-confirm].show'))`),false,'Preview clicks do not trigger page navigation guards');
  await click('[data-other-page]');await answer(false);assert.equal(await evaluate('location.pathname'),'/index.php','Unsaved navigation can be cancelled in Bootstrap');
  failSave=false;await click('[data-note-id="2"] [data-note-retry]');await settled();assert.equal(notes.get(2).body,'Failed draft retained');
  await write(field(1,'body'),'Paste: ');await evaluate(`(()=>{const field=document.querySelector('[data-note-id="1"] [data-note-field="body"]'),range=document.createRange(),selection=getSelection();range.selectNodeContents(field);range.collapse(false);selection.removeAllRanges();selection.addRange(range);const data=new DataTransfer();data.setData('text/plain','Plain pasted text');data.setData('text/html','<img src=x onerror=alert(1)>');field.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));})()`);await leave();await settled();assert.equal(notes.get(1).body,'Paste: Plain pasted text');assert.equal(await evaluate(`document.querySelectorAll('[data-note-field] img').length`),0,'Pastes never insert active HTML');
  await write(field(1,'title'),'Outside tap title');
  await evaluate(`document.querySelector('[data-outside]').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`);await settled();
  assert.equal(notes.get(1).title,'Outside tap title','Outside taps save even if the browser leaves focus in the editor');
  await click('[data-note-id="1"] [data-note-color="blue"]');await settled();assert.equal(notes.get(1).color,'blue');assert.equal(notes.get(1).body,'Paste: Plain pasted text','Color changes do not alter text');
  failColor=true;await click('[data-note-id="1"] [data-note-color="red"]');await settled();failColor=false;assert.equal(await evaluate(`document.querySelector('[data-note-id="1"] .job-note').classList.contains('note-color-blue')`),true,'Failed color retains confirmed color');
  await click('[data-note-open="new"]');assert.equal(await evaluate(`document.querySelector('[data-note-new]').hidden`),false,'New note appears as an editable note');
  await write('[data-note-new] [data-note-field="title"]','New direct note');await write('[data-note-new] [data-note-field="body"]','Created by leaving');await click('[data-note-new] [data-note-color="purple"]');
  const priorCount=notes.size;loseCreate=true;await leave();await settled();assert.equal(notes.size,priorCount+1,'Creation can commit despite a lost response');
  assert.equal(await evaluate(`document.querySelector('[data-note-new] [data-note-save-error]').hidden`),false,'Unconfirmed creation preserves its draft');
  await click('[data-note-new] [data-note-retry]');await settled();assert.equal(notes.size,priorCount+1,'Retry returns the same note instead of duplicating');assert.equal(notes.get(3).color,'purple');assert.equal(await evaluate(`document.querySelector('[data-note-id="3"] [data-note-field="body"]').textContent`),'Created by leaving');
  assert.equal(await evaluate(`document.querySelector('[data-note-new]').hidden`),true,'A fresh blank draft is kept hidden after promotion');
  before=requests.length;await click('[data-note-open="new"]');await leave();await settled();assert.equal(requests.length,before,'Empty new notes are never stored');
  await click('[data-note-new] [data-note-discard]');await answer(false);assert.equal(await evaluate(`document.querySelector('[data-note-new]').hidden`),false,'Discard confirmation can be cancelled');
  await click('[data-note-new] [data-note-discard]');await answer(true);assert.equal(await evaluate(`document.querySelector('[data-note-new]').hidden`),true,'Discard removes only the unsaved draft');
  await click('[data-note-open="new"]');await write('[data-note-new] [data-note-field="body"]','Discard without creating');const beforeDiscard=requests.length;
  await click('[data-note-new] [data-note-discard]');await answer(false);assert.equal(requests.length,beforeDiscard,'Opening a discard confirmation does not autosave the draft');
  assert.equal(await evaluate(`document.querySelector('[data-note-new] [data-note-field="body"]').textContent`),'Discard without creating','Cancel preserves draft text');
  await click('[data-note-new] [data-note-discard]');await answer(true);assert.equal(requests.length,beforeDiscard,'Confirmed discard does not insert a note');
  before=requests.length;await click('[data-note-id="1"] [data-confirm]');await answer(false);assert.equal(requests.length,before,'Cancelled deletion sends no request');
  await click('[data-note-id="1"] [data-confirm]');await answer(true);await settled();assert.equal(await evaluate(`document.querySelector('[data-note-id="1"]')===null`),true,'Confirmed deletion removes only its note');assert.equal(notes.get(2).body,'Failed draft retained');
  assert.equal(await evaluate('document.documentElement.scrollWidth>innerWidth'),false,'Direct note editing fits mobile width');
  assert.equal(await evaluate('location.search'),'?page=production&id=7&job=3','Autosaves do not navigate');assert.deepEqual(errors,[]);
  await evaluate(`document.querySelector('[data-other-confirm]').dataset.confirm='<img src=x onerror=alert(1)> Literal message'`);await click('[data-other-confirm]');
  assert.equal(await evaluate(`document.querySelector('#app-confirm-message').textContent`),'<img src=x onerror=alert(1)> Literal message');assert.equal(await evaluate(`document.querySelectorAll('#app-confirm-message img').length`),0);await answer(false);
  failSave=true;await write(field(2,'body'),'Leave this failed draft');await leave();await settled();await click('[data-other-page]');await answer(true);
  for(let i=0;i<100;i++){if(await evaluate(`location.pathname==='/elsewhere' && Boolean(window.ready)`))break;await delay(30);}assert.equal(await evaluate('location.pathname'),'/elsewhere','Approved in-app navigation bypasses the native unsaved prompt');
  console.log('PASS direct text/title editing, leave-to-save, slow responses, plain paste, safe creation retries, mobile sorting and confirmed deletion.');
} finally {clearTimeout(timer);ws?.close();child.kill();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
