// Real rendered PHP fixtures, local Bootstrap assets, no instance or external network.
import {createServer} from 'node:http';
import {readFile, writeFile, mkdtemp, rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';

const fixtures = resolve(process.argv[2] || '/private/tmp/pc-bootstrap-ui');
const assets = new URL('../public/assets/', import.meta.url);
const pages = ['login','dashboard','archive','production','job','settings','users','account','new','forgot','install'];
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/assets/')) {
      const name = url.pathname.slice('/assets/'.length);
      if (name.includes('..')) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, {'Content-Type': name.endsWith('.css') ? 'text/css' : 'text/javascript'});
      res.end(await readFile(new URL(name, assets))); return;
    }
    if (url.searchParams.get('page') === 'theme') { res.writeHead(200, {'Content-Type': 'text/css'}); res.end(await readFile(join(fixtures,'theme.css'))); return; }
    if (['download','logo','avatar'].includes(url.searchParams.get('page'))) { res.writeHead(200, {'Content-Type': 'image/png'}); res.end(png); return; }
    const page = url.searchParams.get('ui') || 'job';
    if (!pages.includes(page)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, {'Content-Type':'text/html','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'"});
    res.end(await readFile(join(fixtures,page+'.html')));
  } catch (e) { res.writeHead(500); res.end('Fixture failed: '+e.message); }
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const profile=await mkdtemp(join(tmpdir(),'pc-bootstrap-browser-'));
const chrome=process.env.CHROME_BIN || (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
const child=spawn(chrome,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-sync','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let ws;const timer=setTimeout(()=>child.kill('SIGKILL'),60000);
try {
  let port;
  for(let i=0;i<100;i++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];break;}catch{await delay(100);}}
  assert.ok(port,'Chrome remote debugging started');
  const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise(r=>ws.addEventListener('open',r,{once:true}));
  let id=0;const pending=new Map(),errors=[];
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));});
  const evaluate=async(expression)=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
  await send('Page.enable');await send('Runtime.enable');
  for(const page of pages){
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/index.php?ui=${page}`});
    for(let i=0;i<100;i++){if(await evaluate(`document.readyState==='complete' && Boolean(document.querySelector('link[href*="bootstrap.min.css"]')?.sheet)`))break;await delay(50);}
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.card')).display`),'flex',page+' uses actual Bootstrap cards');
    assert.equal(await evaluate(`document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not(.form-control)').length`),0,page+' inputs use Bootstrap');
    for(const width of [1280,390,320]){
      await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});await delay(30);
      assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'),false,page+' fits '+width+'px');
    }
    if(page==='job'){
      await evaluate(`document.querySelector('.navbar-toggler').click()`);await delay(400);
      assert.equal(await evaluate(`document.querySelector('#mainNavbar').classList.contains('show')`),true,'Mobile Bootstrap navigation opens');
      await evaluate(`document.querySelector('.navbar-toggler').click()`);await delay(400);
      await evaluate(`document.querySelector('[data-photo-preview]').click()`);await delay(100);
      assert.equal(await evaluate(`document.querySelector('.photo-gallery').classList.contains('show')`),true,'Bootstrap photo modal opens');
      assert.ok(await evaluate(`document.querySelector('.photo-gallery-image').getBoundingClientRect().height > 100`),'Photo modal has a usable image surface');
      const first=await evaluate(`document.querySelector('[data-gallery-caption]').textContent`);
      await evaluate(`document.querySelector('[data-gallery-next]').click()`);
      assert.notEqual(await evaluate(`document.querySelector('[data-gallery-caption]').textContent`),first,'Photo navigation remains functional');
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await delay(100);
      assert.equal(await evaluate(`document.querySelector('.photo-gallery').classList.contains('show')`),false,'Escape closes Bootstrap modal');
      // A late-added thumbnail uses the same delegated gallery listener.
      await evaluate(`const card=document.querySelector('[data-document-id] .document-thumbnail')?.closest('article'); if(card){const clone=card.cloneNode(true);clone.dataset.documentId='9999';document.querySelector('[data-document-list]').append(clone);clone.querySelector('[data-photo-preview]').click();}`);
      assert.equal(await evaluate(`document.querySelector('.photo-gallery').classList.contains('show')`),true,'Dynamically inserted photos open the Bootstrap modal');
      await evaluate(`document.querySelector('[data-gallery-close]').click()`);await delay(100);
    }
    if(process.env.UI_SCREENSHOTS){await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(join(fixtures,page+'.png'),Buffer.from(shot.data,'base64'));}
    console.log('PASS Bootstrap browser: '+page+' at desktop / 390px / 320px');
  }
  assert.deepEqual(errors,[],'No browser runtime exceptions');
} finally {clearTimeout(timer);ws?.close();child.kill();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
