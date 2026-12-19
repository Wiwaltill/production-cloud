import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
const notes=new Map([[1,{body:'First note',revision:1}],[2,{body:'Second note',revision:1}]]);let next=2;let order=[1,2],failOrder=false,failColor=false,failSave=false;const requests=[];
const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
function form(id,action,body=''){return '<form method="post" data-job-note-form><input type="hidden" name="action" value="'+action+'"><input type="hidden" name="csrf" value="csrf-test">'+(id?'<input type="hidden" name="note_id" value="'+id+'"><input type="hidden" name="revision" value="'+notes.get(id).revision+'">':'')+'<p data-note-error hidden></p>'+(action==='job_note_save'?'<input class="form-control" name="note_title"><textarea class="form-control form-control-sm note-text-input" rows="2" data-note-autogrow name="note_body">'+escape(body)+'</textarea><button class="btn btn-primary">Save</button>':'<button class="btn btn-outline-danger" data-confirm="Delete note?">Delete</button>')+'</form>';}
function palette(id){return '<form method="post" data-note-color-form><input name="action" type="hidden" value="job_note_color"><input name="note_id" type="hidden" value="'+id+'"><input name="csrf" type="hidden" value="csrf-test">'+['yellow','blue','green','red','purple','gray'].map(color=>'<button class="note-color-button" name="note_color" value="'+color+'" data-note-color="'+color+'" aria-pressed="'+((notes.get(id).color||'yellow')===color)+'">'+color+'</button>').join('')+'</form>';}
function card(id){return '<article class="col job-note-col" data-note-id="'+id+'"><section class="card card-body job-note note-color-'+(notes.get(id).color||'yellow')+'"><button type="button" class="note-drag-handle btn" data-note-drag>Move</button>'+palette(id)+'<button type="button" data-note-edit aria-expanded="false">Edit</button><div data-note-display><div class="job-note-body">'+escape(notes.get(id).body)+'</div></div><div data-note-editor hidden><button type="button" data-note-cancel>Cancel</button>'+form(id,'job_note_save',notes.get(id).body)+'</div>'+form(id,'job_note_delete')+'</section></article>';}
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname.startsWith('/assets/')&&!url.pathname.includes('..')){res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':'text/javascript');res.end(await readFile(new URL('../public'+url.pathname,import.meta.url)));return;}
 if(url.pathname==='/init.mjs'){res.setHeader('Content-Type','text/javascript');res.end(`import {bindJobNotes} from '/assets/job-notes.mjs';window.allowDelete=false;window.confirm=()=>window.allowDelete;document.addEventListener('click',event=>{const button=event.target.closest('[data-confirm]');if(button&&!window.confirm(button.dataset.confirm))event.preventDefault();});bindJobNotes(document);window.ready=true;`);return;}
 if(req.method==='POST'){
   let body='';for await(const chunk of req)body+=chunk;requests.push(body);const fields=Object.fromEntries([...body.matchAll(/name="([^"\r\n]+)"\r\n\r\n([\s\S]*?)\r\n--/g)].map(match=>[match[1],match[2]]));if(fields.action==='job_note_color'){res.setHeader('Content-Type','application/json');if(failColor){res.statusCode=409;res.end(JSON.stringify({ok:false,message:'Color failed'}));return;}const id=Number(fields.note_id);notes.get(id).color=fields.note_color;res.end(JSON.stringify({ok:true,id,color:fields.note_color,message:'Color saved'}));return;}if(fields.action==='job_note_reorder'){res.setHeader('Content-Type','application/json');if(failOrder){res.statusCode=409;res.end(JSON.stringify({ok:false,message:'Sort conflict'}));return;}order=[...body.matchAll(/name="note_order\[\]"\r\n\r\n([0-9]+)\r\n--/g)].map(match=>Number(match[1]));res.end(JSON.stringify({ok:true,order,message:'Order saved'}));return;}if(failSave&&fields.action==='job_note_save'){res.setHeader('Content-Type','application/json');res.statusCode=422;res.end(JSON.stringify({ok:false,message:'Save failed'}));return;}let id=Number(fields.note_id)||++next;const deleting=fields.action==='job_note_delete';if(deleting){notes.delete(id);order=order.filter(value=>value!==id);}else{if(!order.includes(id))order.push(id);notes.set(id,{body:fields.note_body,revision:(notes.get(id)?.revision||0)+1});}res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,id,html:deleting?null:card(id),count:notes.size,message:'Saved'}));return;
 }
 res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/vendor/bootstrap/bootstrap.min.css"><link rel="stylesheet" href="/assets/app.css"><script type="module" src="/init.mjs"></script><main class="container"><div data-job-notes><span data-notes-count>2</span><p data-notes-empty hidden>Empty</p><p data-notes-feedback hidden></p><button type="button" data-note-open="new" aria-expanded="false">New note</button><div class="row row-cols-1 row-cols-lg-2 g-3" data-notes-list>'+order.map(card).join('')+'<article id="create" class="col" data-note-new hidden><section class="card card-body job-note"><button type="button" data-note-new-cancel>Cancel</button>'+form(0,'job_note_save')+'</section></article></div><form data-note-order-form hidden><input name="action" value="job_note_reorder"><input name="csrf" value="csrf-test"></form></div></main>');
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
  await evaluate(`(()=>{const card=document.querySelector('[data-note-id="2"]');card.querySelector('textarea').value='Unsubmitted draft';document.querySelector('#create textarea').value='Third note';})()`);
  await evaluate(`document.querySelector('[data-note-id="1"] textarea').value='Same-card unsaved draft'`);
  await click('[data-note-id="1"] [data-note-color="blue"]');await delay(200);
  assert.equal(notes.get(1).color,'blue','Color click persists immediately');
  assert.equal(await evaluate(`document.querySelector('[data-note-id="1"] .job-note').classList.contains('note-color-blue')`),true,'Color class updates without rebuilding the card');
  assert.equal(await evaluate(`document.querySelector('[data-note-id="1"] textarea').value`),'Same-card unsaved draft','Color preserves same-card draft');
  assert.equal(await evaluate(`document.querySelector('[data-note-id="2"] textarea').value`),'Unsubmitted draft','Color preserves other drafts');
  assert.equal(await evaluate(`document.querySelector('[data-note-id="1"] [data-note-color="blue"]').getAttribute('aria-pressed')`),'true');
  failColor=true;await click('[data-note-id="1"] [data-note-color="red"]');await delay(200);failColor=false;
  assert.equal(await evaluate(`document.querySelector('[data-note-id="1"] .job-note').classList.contains('note-color-blue')`),true,'Failed color save keeps confirmed color');
  assert.equal(notes.get(1).body,'First note','Color sends no text changes');
  await click('[data-note-open="new"]');assert.equal(await evaluate(`document.querySelector('#create').hidden`),false,'Create opens inline in the grid');
  assert.equal(await evaluate(`document.querySelectorAll('dialog[open]').length`),0,'No creation dialog opens');
  const createRequests=requests.length;await click('[data-note-open="new"]');await click('#create [data-note-new-cancel]');
  assert.equal(await evaluate(`document.querySelector('#create').hidden`),true,'Cancel hides the unsaved card');
  assert.equal(requests.length,createRequests,'Cancel creates no stored note');
  await click('[data-note-open="new"]');assert.equal(await evaluate(`document.querySelector('#create textarea').value`),'Third note','Reopening preserves an unsaved draft');
  failSave=true;await click('#create .btn-primary');await delay(200);failSave=false;
  assert.equal(await evaluate(`document.querySelector('#create').hidden`),false,'Creation failure keeps inline draft visible');
  assert.equal(await evaluate(`document.querySelector('#create textarea').value`),'Third note','Creation failure preserves text');
  assert.equal(notes.size,2,'Failed creation does not add a note');
  await click('#create .btn-primary');for(let i=0;i<100;i++){if(await evaluate(`document.querySelectorAll('[data-note-id]').length===3`))break;await delay(30);}
  assert.equal(await evaluate(`document.querySelector('#create').hidden`),true,'Successful create hides the draft card');
  assert.equal(await evaluate(`document.querySelector('[data-note-id="2"] textarea').value`),'Unsubmitted draft','Creating preserves another open draft');
  await evaluate(`(()=>{const card=document.querySelector('[data-note-id="1"]');card.querySelector('textarea').value='Edited first';})()`);await click('[data-note-id="1"] [data-note-edit]');
  assert.equal(await evaluate(`document.querySelector('[data-note-id="1"] [data-note-editor]').hidden`),false,'Pencil opens inline editing');
  assert.equal(await evaluate(`document.querySelector('[data-note-id="1"] [data-note-display]').hidden`),true,'Inline editor replaces display text');
  const smallHeight=await evaluate(`document.querySelector('[data-note-id="1"] textarea').getBoundingClientRect().height`);
  assert.ok(smallHeight<=64,'Short notes use compact text fields');
  await evaluate(`(()=>{const field=document.querySelector('[data-note-id="1"] textarea');field.value='Long note line\\n'.repeat(60);field.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  const longHeight=await evaluate(`document.querySelector('[data-note-id="1"] textarea').getBoundingClientRect().height`);
  assert.ok(longHeight>smallHeight&&longHeight<=258,'Long notes grow up to a bounded editor height');
  await evaluate(`(()=>{const field=document.querySelector('[data-note-id="1"] textarea');field.value='Edited first';field.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  assert.ok(await evaluate(`document.querySelector('[data-note-id="1"] textarea').getBoundingClientRect().height`)<=64,'Editor shrinks again for short text');
  failSave=true;await click('[data-note-id="1"] [data-note-editor] .btn-primary');await delay(200);
  assert.equal(await evaluate(`document.querySelector('[data-note-id="1"] [data-note-editor]').hidden`),false,'Failed save keeps editor open');
  assert.equal(await evaluate(`document.querySelector('[data-note-id="1"] textarea').value`),'Edited first','Failed save preserves draft');
  assert.equal(await evaluate(`document.querySelector('[data-notes-feedback]').hidden`),false,'Failed save remains visible');
  failSave=false;await click('[data-note-id="1"] [data-note-editor] .btn-primary');await delay(200);
  assert.equal(await evaluate(`document.querySelector('[data-note-id="1"] [data-note-editor]').hidden`),true,'Save restores inline display');
  assert.equal(await evaluate(`document.querySelector('[data-notes-feedback]').hidden`),true,'Successful save shows no large notice');
  assert.equal(await evaluate(`document.querySelector('[data-note-id="1"] .job-note-body').textContent`),'Edited first','Only edited card gets updated');
  assert.equal(await evaluate(`document.querySelector('[data-note-id="2"] textarea').value`),'Unsubmitted draft');
  await click('[data-note-id="2"] [data-note-edit]');await click('[data-note-id="2"] [data-note-cancel]');
  assert.equal(await evaluate(`document.querySelector('[data-note-id="2"] [data-note-editor]').hidden`),true,'Cancel exits inline mode');
  assert.equal(await evaluate(`document.querySelector('[data-note-id="2"] textarea').value`),'Unsubmitted draft','Cancel retains local draft');
  const before=requests.length;await click('[data-note-id="1"] form [data-confirm]');await delay(100);assert.equal(requests.length,before,'Cancelling confirmation sends no delete');
  await evaluate('window.allowDelete=true');await click('[data-note-id="1"] [data-confirm]');await delay(200);assert.equal(await evaluate(`document.querySelector('[data-note-id="1"]')===null`),true,'Confirmed deletion removes only selected note');
  assert.equal(await evaluate(`document.querySelector('[data-note-id="2"] textarea').value`),'Unsubmitted draft');assert.equal(await evaluate(`document.querySelector('[data-notes-count]').textContent`),'2');assert.equal(await evaluate('document.documentElement.scrollWidth>innerWidth'),false,'Note editors fit mobile width');
  for(const id of [...notes.keys()])await click(`[data-note-id="${id}"] [data-confirm]`),await delay(100);
  assert.equal(await evaluate(`document.querySelector('[data-notes-count]').textContent`),'0','Unsaved card is excluded from saved note count');
  await click('[data-note-open="new"]');assert.equal(await evaluate(`document.querySelector('[data-notes-empty]').hidden`),true,'Empty hint hides while creating a first note');
  await click('#create [data-note-new-cancel]');assert.equal(await evaluate(`document.querySelector('[data-notes-empty]').hidden`),false,'Empty hint returns after cancelling first note');
  assert.equal(await evaluate('location.search'),'?page=production&id=7&job=3','Note actions do not reload or navigate');assert.deepEqual(errors,[]);console.log('PASS mouse / touch / keyboard sorting, persisted order, failure recovery and independent notes: inline create / inline edit / confirmed delete preserve other drafts without page reload.');
} finally {clearTimeout(timer);ws?.close();child.kill();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
