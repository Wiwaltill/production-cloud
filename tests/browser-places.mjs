import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
const searches=[],saved=[];
const label='Burg Baesweiler, Burgstraße 16, 52499 Baesweiler, Deutschland';
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname.startsWith('/assets/')&&!url.pathname.includes('..')){res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':'text/javascript');res.end(await readFile(new URL('../public'+url.pathname,import.meta.url)));return;}
 if(url.pathname==='/init.mjs'){res.setHeader('Content-Type','text/javascript');res.end(`import {bindPlaceSearch} from '/assets/place-search.mjs';import {bindInlineEditing} from '/assets/inline-edit.mjs';bindPlaceSearch(document);bindPlaceSearch(document);bindInlineEditing(document);window.ready=true;`);return;}
 if(url.searchParams.get('page')==='place-search'){
   const q=url.searchParams.get('q');searches.push(q);res.setHeader('Content-Type','application/json');
   if(q==='Fehler'){res.statusCode=502;res.end(JSON.stringify({ok:false,message:'Suche nicht erreichbar'}));return;}
   if(q==='Leer'){res.end(JSON.stringify({ok:true,results:[]}));return;}
   const respond=()=>{if(!res.destroyed)res.end(JSON.stringify({ok:true,results:[{label:q==='Burg'?label:q+' Ort'},{label:'<img src=x onerror=alert(1)> Testhalle'}]}));};
   if(q==='Alt')setTimeout(respond,800);else respond();return;
 }
 if(req.method==='POST'){
   let body='';for await(const chunk of req)body+=chunk;saved.push(body);res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,patches:[],message:'Gespeichert'}));return;
 }
 res.setHeader('Content-Security-Policy',"default-src 'self';script-src 'self';style-src 'self';img-src 'self' data:;object-src 'none';base-uri 'none'");
 res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/vendor/bootstrap/bootstrap.min.css"><link rel="stylesheet" href="/assets/app.css"><script type="module" src="/init.mjs"></script><main class="container"><form method="post" data-inline-save><input type="hidden" name="action" value="production_update"><input type="hidden" name="csrf" value="test-csrf"><p data-save-feedback hidden></p><div class="mb-3 position-relative" data-place-search data-place-endpoint="/cloud/index.php?page=place-search"><label class="form-label d-block">Veranstaltungsort<input class="form-control" name="location" maxlength="200" value="Vorhandener Veranstaltungsort" data-place-input></label><div class="place-results list-group position-absolute w-100 shadow bg-body" data-place-results hidden></div><small data-place-status role="status" aria-live="polite"></small></div><button class="btn btn-primary">Speichern</button><button type="reset">Zurücksetzen</button></form></main>');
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
    const point=await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'nearest'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height};})()`);
    assert.ok(point.width>0&&point.height>0,'Clicked control is visible: '+selector);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});
  };
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});
  await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/cloud/index.php?page=production&id=7`});
  for(let i=0;i<100;i++){if(await evaluate('Boolean(window.ready)'))break;await delay(30);}
  const type=async text=>{await evaluate(`(()=>{const input=document.querySelector('[name="location"]');input.focus();input.value=${JSON.stringify(text)};input.dispatchEvent(new Event('input',{bubbles:true}));})()`);};
  const waitOptions=async()=>{for(let i=0;i<100;i++){if(await evaluate(`document.querySelector('[data-place-input]').getAttribute('aria-expanded')==='true'`))return;await delay(30);}throw Error('Suggestions did not appear');};
  assert.equal(await evaluate(`document.querySelector('[name="location"]').value`),'Vorhandener Veranstaltungsort','Existing locations survive enhancement');
  await type('Bu');await delay(450);assert.equal(searches.length,0,'No requests for fewer than three characters');
  await type('Bur');await delay(80);await type('Burg');await waitOptions();assert.deepEqual(searches,['Burg'],'Debounce and duplicate initialization yield one request');
  assert.equal(await evaluate(`document.querySelectorAll('[data-place-results] img').length`),0,'Suggestion labels are text, never HTML');
  assert.equal(await evaluate(`document.querySelector('[data-place-results] a').href`),'https://www.openstreetmap.org/copyright','OSM attribution is visible');
  for(const width of [1280,390,320]){await send('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:width<500});assert.equal(await evaluate('document.documentElement.scrollWidth>innerWidth'),false,'Suggestion list fits '+width+'px');}
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  assert.equal(await evaluate(`document.querySelector('[name="location"]').value`),label,'Keyboard selects full venue address');assert.equal(saved.length,0,'Enter chooses without submitting production');
  await click('button[type="submit"],button.btn-primary');for(let i=0;i<100&&!saved.length;i++)await delay(30);
  assert.match(saved[0],/name="location"/);assert.ok(saved[0].includes(label),'Async save contains selected location');assert.match(saved[0],/test-csrf/);
  assert.equal(await evaluate('location.search'),'?page=production&id=7','Save does not navigate away');
  await type('Burg');await waitOptions();await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});const point=await evaluate(`(()=>{const r=document.querySelector('[role="option"]').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,id:1};})()`);await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(100);assert.equal(await evaluate(`document.querySelector('[name="location"]').value`),label,'Touch/click selection uses existing input');
  await type('Alt');await delay(400);await type('Neu');await waitOptions();await delay(900);assert.equal(await evaluate(`document.querySelector('[role="option"]').textContent`),'Neu Ort','Late older responses cannot overwrite current suggestions');
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});assert.equal(await evaluate(`document.querySelector('[data-place-results]').hidden`),true,'Escape closes suggestions while preserving text');
  for(const query of ['Fehler','Leer']){await type(query);await delay(500);assert.equal(await evaluate(`document.querySelector('[data-place-results]').hidden`),true,'Failure / empty response preserves editable field');assert.equal(await evaluate(`document.querySelector('[name="location"]').value`),query);}
  await type('Manueller Ort');await evaluate(`document.querySelector('form').reset()`);await delay(450);assert.equal(await evaluate(`document.querySelector('[name="location"]').value`),'Vorhandener Veranstaltungsort','Form reset restores existing value');assert.equal(await evaluate(`document.querySelector('[data-place-results]').hidden`),true);
  assert.deepEqual(errors,[],'No uncaught browser exceptions');console.log('PASS place search: debounce, current responses, keyboard / click, mobile layout, attribution, free text and async production save.');
} finally {clearTimeout(timer);ws?.close();child.kill();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
