// Real reader UI with synthetic shows; optional local operator files stay local.
import {createServer} from 'node:http';
import {readFile,readdir,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {yamahaDm7Fixture,yamahaClfFixture} from './helpers/yamaha-fixture.mjs';
const files=[{format:'dm7',bytes:yamahaDm7Fixture({sceneNumber:'13.50'})},{format:'clf',bytes:yamahaClfFixture()}];
if(process.env.YAMAHA_FILE_DIR)for(const name of await readdir(process.env.YAMAHA_FILE_DIR)){if(/\.(dm7f|clf)$/i.test(name))files.push({format:/\.clf$/i.test(name)?'clf':'dm7',bytes:await readFile(join(process.env.YAMAHA_FILE_DIR,name)),local:true});}
for(const path of JSON.parse(process.env.YAMAHA_EXTRA_FILES||'[]'))files.push({format:/\.clf$/i.test(path)?'clf':'dm7',bytes:await readFile(path),local:true});
const accountScenes=new Map();
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/scene-preference'){const account=url.searchParams.get('account')||'one';if(req.method==='POST'){let body='';for await(const chunk of req)body+=chunk;const data=new URLSearchParams(body);assert.equal(data.get('csrf'),'test-token');accountScenes.set(account,data.get('scene_id'));}res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,scene_id:accountScenes.get(account)??null}));return;}
 if(url.pathname.startsWith('/assets/')&&!url.pathname.includes('..')){res.setHeader('Content-Type',/\.(mjs|js)$/.test(url.pathname)?'text/javascript':url.pathname.endsWith('.css')?'text/css':'image/svg+xml');res.end(await readFile(new URL('../public'+url.pathname,import.meta.url)));return;}
 if(url.pathname==='/broken-scene'){res.end(yamahaDm7Fixture({badSceneMixing:true,sceneNumber:'13.50'}));return;}
 if(url.pathname==='/slow'){const bytes=files[0].bytes,half=Math.floor(bytes.length/2);res.setHeader('Content-Length',String(bytes.length));res.write(bytes.subarray(0,half));await delay(900);res.end(bytes.subarray(half));return;}
 if(url.pathname.startsWith('/file/')){res.end(files[Number(url.pathname.slice(6))]?.bytes||'invalid');return;}
 res.setHeader('Content-Security-Policy',"default-src 'self';script-src 'self';style-src 'self';connect-src 'self';img-src 'self' data:;object-src 'none';base-uri 'none'");
 const links=files.map((file,i)=>`<div class="col-6"><a id="file-${i}" class="document-preview-thumbnail ratio ratio-16x9" data-document-thumb data-document-size="${file.bytes.length}" data-read-preview="${file.format}" href="/file/${i}"><div data-document-thumb-content></div><span data-document-thumb-fallback>Yamaha</span></a></div>`).join('');
 res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/vendor/bootstrap/bootstrap.min.css"><link rel="stylesheet" href="/assets/app.css"><script defer src="/assets/vendor/bootstrap/bootstrap.bundle.min.js"></script><script type="module" src="/assets/document-reader.mjs"></script><script type="module" src="/assets/document-thumbnails.mjs"></script><main class="container"><div class="row">'+links+'</div><a id="broken-scene" data-read-preview="dm7" href="/broken-scene">Broken saved scene</a><a id="slow" data-read-preview="dm7" href="/slow">Slow preview</a><a id="bad" data-read-preview="dm7" href="/file/999">Invalid Yamaha</a></main>');
 }catch(error){res.statusCode=500;res.end(error.message);}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const profile=await mkdtemp(join(tmpdir(),'pc-yamaha-browser-')),chrome=process.env.CHROME_BIN||(process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
const child=spawn(chrome,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-sync','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});let ws;const timer=setTimeout(()=>child.kill('SIGKILL'),90000);
try{
 let port;for(let i=0;i<100;i++){try{port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0];if(/^\d+$/.test(port))break;}catch{}await delay(100);}assert.ok(port);
 const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();ws=new WebSocket(targets.find(target=>target.type==='page').webSocketDebuggerUrl);await new Promise(resolve=>ws.addEventListener('open',resolve,{once:true}));
 let id=0;const pending=new Map(),errors=[],network=[];
 ws.addEventListener('message',event=>{const message=JSON.parse(event.data);if(message.id){const waiter=pending.get(message.id);pending.delete(message.id);message.error?waiter.reject(message.error):waiter.resolve(message.result);}if(message.method==='Runtime.exceptionThrown')errors.push(message.params.exceptionDetails.text);if(message.method==='Network.requestWillBeSent')network.push(message.params.request.url);});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const index=++id;pending.set(index,{resolve,reject});ws.send(JSON.stringify({id:index,method,params}));});
 const evaluate=async expression=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
 const wait=async expression=>{for(let i=0;i<200;i++){if(await evaluate(expression))return;await delay(30);}assert.fail('Timed out: '+expression);};
 const origin='http://127.0.0.1:'+server.address().port;
 await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.yamahaRequests=[];const nativePost=Worker.prototype.postMessage;Worker.prototype.postMessage=function(message,...rest){window.yamahaRequests.push({type:message.type,index:message.index,preferredScene:message.preferredScene});return nativePost.call(this,message,...rest);};window.yamahaMaxGap=0;let previous=performance.now();setInterval(()=>{const now=performance.now();window.yamahaMaxGap=Math.max(window.yamahaMaxGap,now-previous);previous=now;},20);`});await send('Page.navigate',{url:origin});await wait(`document.querySelectorAll('[data-thumb-ready=true]').length>=2`);
 assert.ok(await evaluate(`document.querySelector('#file-0').textContent.includes('Lead <Voice>')`),'DM7 thumbnail escapes native channel names');
 if(files.some(file=>file.local)){await wait(`document.querySelectorAll('[data-thumb-ready=true]').length===${files.length}`);assert.ok(await evaluate(`window.yamahaMaxGap<1000`),'Automatic Yamaha thumbnails leave the main thread responsive');}
 for(const width of [1280,390,320]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});await evaluate(`document.documentElement.dataset.bsTheme='${width===320?'dark':'light'}'`);
  for(let i=0;i<files.length;i++){
   if(files[i].local&&width!==390)continue;
   await evaluate(`localStorage.removeItem('production-cloud-yamaha-scenes-v1');window.yamahaMaxGap=0;document.querySelector('#file-${i}').click()`);await wait(`Boolean(document.querySelector('.document-reader.show .channel-strip'))`);await delay(350);
   assert.ok(await evaluate(`document.querySelector('[data-reader-stage]').textContent.includes('Yamaha')`));
   assert.ok(await evaluate(`window.yamahaMaxGap<1500`),'Yamaha loading must not freeze the UI thread');
   assert.ok(await evaluate(`document.querySelectorAll('.channel-strip .channel-fader').length>0`),'Verified stored faders are visible');
   assert.ok(await evaluate(`document.querySelectorAll('.channel-strip [data-dynamics-preview]').length>0`),'Yamaha dynamics are available');
   if(files[i].format==='clf'){assert.ok(await evaluate(`document.querySelector('.channel-strip [data-channel-pan]')!==null&&document.querySelector('.channel-strip [data-yamaha-eq]')!==null`),'Verified CL/QL Pan and EQ are available');assert.equal(await evaluate(`document.querySelectorAll('.channel-strip [data-input-flag=polarity]').length`),0,'Unverified CL/QL polarity stays absent');}
   if(i===0){assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Lead <Voice>');assert.equal(await evaluate(`document.querySelector('.channel-strip [data-input-flag=polarity]').dataset.state`),'an');}
   if(i===1){assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Lead Mic');assert.ok(await evaluate(`document.querySelector('.channel-strip [data-channel-gain]').textContent.includes('+35 dB')`),'CLF local preamp is read from the patched port');}
   if(i===0){
    assert.ok(await evaluate(`document.querySelector('.channel-strip [data-channel-pan]').textContent.includes('Pan L31')`));
    assert.ok(await evaluate(`document.querySelector('.channel-strip [data-low-cut]').textContent.includes('125 Hz')`));
    assert.equal(await evaluate(`document.querySelector('.channel-strip [data-yamaha-eq] svg').dataset.lowCutActive`),'true');
    assert.ok(await evaluate(`document.querySelector('.channel-strip [data-high-cut]').textContent.includes('10.000 Hz')`));
    assert.equal(await evaluate(`document.querySelector('.channel-strip [data-yamaha-eq] svg').dataset.highCutActive`),'true');
    assert.equal(await evaluate(`document.querySelector('.channel-strip [data-yamaha-attenuator]').textContent`),'EQ ATT -3 dB');
    assert.equal(await evaluate(`document.querySelector('.channel-strip [data-yamaha-eq] svg').dataset.eqAttenuator`),'-3');
    assert.equal(await evaluate(`document.querySelector('.channel-strip [data-eq-preview]')`),null,'No duplicate generic EQ for Yamaha');
    assert.ok(await evaluate(`document.querySelector('.channel-strip [data-channel-gain]').textContent.includes('D. Gain')`));
    await evaluate(`document.querySelector('[data-yamaha-eq]').click()`);await wait(`Boolean(document.querySelector('.eq-detail[open] [data-yamaha-bank]'))`);await delay(350);
    assert.ok(await evaluate(`document.querySelector('.eq-detail').textContent.includes('-6,5')`),'EQ gain and frequency table uses native bank values');
    assert.ok(await evaluate(`document.querySelector('.eq-detail [data-low-cut-marker]')!==null`));
    assert.ok(await evaluate(`document.querySelector('.eq-detail [data-high-cut-marker]')!==null&&document.querySelector('.eq-detail [data-high-cut-curve]')!==null`));
    assert.equal(await evaluate(`document.querySelector('.eq-detail svg').dataset.eqAttenuator`),'-3');
    assert.ok(await evaluate(`document.querySelector('.eq-detail [data-eq-attenuator-line]')!==null`));
    assert.ok(await evaluate(`document.querySelector('.eq-detail').textContent.includes('High-Cut-Flanke: 12 dB/Okt')`));
    assert.equal(await evaluate(`document.querySelector('.eq-detail svg').dataset.lowCutActive`),'true');
    await evaluate(`(()=>{const s=document.querySelector('[data-yamaha-bank]');s.value='0';s.dispatchEvent(new Event('change'));})()`);
    assert.ok(await evaluate(`document.querySelector('.eq-detail svg')!==null`),'Confirmed complete EQ has a larger approximation');
    assert.equal(await evaluate(`document.querySelector('.eq-detail svg').dataset.lowCutActive`),'false');
    assert.equal(await evaluate(`document.querySelector('.eq-detail svg').dataset.highCutActive`),'false');
    assert.equal(await evaluate(`document.querySelector('.eq-detail svg').dataset.eqAttenuator`),'0');
    await evaluate(`(()=>{const s=document.querySelector('[data-yamaha-bank]');s.value='2';s.dispatchEvent(new Event('change'));})()`);
    assert.equal(await evaluate(`document.querySelector('.eq-detail svg').dataset.eqAttenuator`),'-6.5');
    assert.ok(await evaluate(`!Array.from(document.querySelectorAll('.eq-detail svg path')).some(p=>/NaN|Infinity/.test(p.getAttribute('d')))`));
    await evaluate(`document.querySelector('.eq-detail .btn-close').click()`);await delay(350);
   }
   if(i===0){for(const kind of ['gate','dyn']){
    await evaluate(`document.querySelector('[data-dynamics-preview=${kind}]').click()`);await wait(`Boolean(document.querySelector('.dynamics-detail[open] [data-dynamics-bank]'))`);
    assert.equal(await evaluate(`document.querySelector('[data-dynamics-bank]').options.length`),4);
    await evaluate(`(()=>{const s=document.querySelector('[data-dynamics-bank]');s.value='2';s.dispatchEvent(new Event('change'));})()`);
    assert.ok(await evaluate(`document.querySelector('.dynamics-detail [data-dynamics-curve]')!==null`));
    assert.ok(await evaluate(`(()=>{const r=document.querySelector('.dynamics-detail').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;})()`));
    await evaluate(`document.querySelector('.dynamics-detail .btn-close').click()`);
   }}
   if(i===1){
    assert.ok(await evaluate(`document.querySelector('.channel-strip [data-channel-pan]').textContent.includes('Pan L21')`));
    await evaluate(`document.querySelector('[data-yamaha-eq]').click()`);await wait(`Boolean(document.querySelector('.eq-detail[open]'))`);
    assert.ok(await evaluate(`document.querySelector('.eq-detail').textContent.includes('-4,5')&&document.querySelector('.eq-detail').textContent.includes('400')`),'QL EQ detail shows native gain and frequency');
    assert.equal(await evaluate(`document.querySelector('.eq-detail [data-yamaha-bank]')`),null,'A single QL EQ needs no bank selector');
    assert.ok(await evaluate(`document.querySelector('.eq-detail svg')!==null`),'QL EQ opens the larger graphical response');
    assert.ok(await evaluate(`(()=>{const d=document.querySelector('.eq-detail').getBoundingClientRect();return d.left>=0&&d.right<=innerWidth;})()`),'QL EQ detail fits mobile');
    await evaluate(`document.querySelector('.eq-detail .btn-close').click()`);
   }
   if(i===1){
    assert.ok(await evaluate(`!Array.from(document.querySelectorAll('.channel-strip svg path')).some(p=>/NaN|Infinity/.test(p.getAttribute('d')))`),'Limiter and fully closed gate remain drawable');
    const storedPath=await evaluate(`document.querySelector('.channel-strip [data-dynamics-preview=gate] [data-dynamics-curve] path:last-of-type')?.getAttribute('d')`);assert.ok(storedPath);
    for(const kind of ['gate','dyn']){
     await evaluate(`document.querySelector('.channel-strip [data-dynamics-preview=${kind}]').click()`);await wait(`Boolean(document.querySelector('.dynamics-detail[open] [data-dynamics-curve]'))`);
     assert.ok(await evaluate(`document.querySelector('.dynamics-detail').textContent.includes('${kind==='gate'?'-41 dB':'4 : 1'}')`),'QL dynamics detail shows native values');
     assert.ok(await evaluate(`document.querySelector('.dynamics-detail').textContent.includes('48 kHz')&&document.querySelector('.dynamics-detail').textContent.includes('44,1 kHz')`),'Samplerate-dependent time references remain explicit');
     assert.ok(await evaluate(`!Array.from(document.querySelectorAll('.dynamics-detail svg path')).some(p=>/NaN|Infinity/.test(p.getAttribute('d')))`),'QL dynamics curves stay finite on screen');
     assert.ok(await evaluate(`(()=>{const d=document.querySelector('.dynamics-detail').getBoundingClientRect();return d.left>=0&&d.right<=innerWidth;})()`),'QL dynamics details fit mobile');
     await evaluate(`document.querySelector('.dynamics-detail .btn-close').click()`);
    }
   }
   if(files[i].local&&files[i].format==='clf'){
    for(const kind of ['gate','dyn']){
     await evaluate(`document.querySelector('.channel-strip [data-dynamics-preview=${kind}]').click()`);await wait(`Boolean(document.querySelector('.dynamics-detail[open] [data-dynamics-curve]'))`);
     assert.ok(await evaluate(`document.querySelector('.dynamics-detail').textContent.includes('Threshold')&&document.querySelector('.dynamics-detail').textContent.includes('Gespeicherte Rohwerte')`),'Local QL dynamics show a curve and complete native parameters');
     await evaluate(`document.querySelector('.dynamics-detail .btn-close').click()`);
    }
   }
   if(i===0&&width===1280){
    const before=await evaluate(`window.yamahaRequests.filter(item=>item.type==='snapshot').length`);
    await evaluate(`(()=>{const s=document.querySelector('[data-yamaha-snapshot-search]');s.value='013,50 evening';s.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    assert.deepEqual(await evaluate(`Array.from(document.querySelector('[data-yamaha-snapshot]').options).filter(option=>option.value!=='').map(option=>option.value)`),['1'],'Search combines original number and scene title');
    await evaluate(`(()=>{const s=document.querySelector('[data-yamaha-snapshot-search]');s.value='no matching scene';s.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    assert.equal(await evaluate(`document.querySelector('[data-yamaha-snapshot]').disabled`),true);assert.ok(await evaluate(`document.querySelector('[data-yamaha-snapshot-results]').textContent.includes('Keine passende Szene')`));
    assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Lead <Voice>','Filtering never changes the loaded view');
    assert.equal(await evaluate(`window.yamahaRequests.filter(item=>item.type==='snapshot').length`),before,'Typing does not trigger scene decoding');
    await evaluate(`document.querySelector('[data-yamaha-snapshot-search]').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))`);
    assert.equal(await evaluate(`document.querySelector('[data-yamaha-snapshot-search]').value`),'');assert.ok(await evaluate(`document.querySelector('.document-reader.show')!==null`),'Escape clears the query before closing the viewer');
   }
   const snapshotCount=await evaluate(`document.querySelector('[data-yamaha-snapshot]')?.options.length||1`);
   if(i===0)assert.ok(await evaluate(`document.querySelector('[data-yamaha-snapshot]').options[1].textContent.includes('Szene A 13.50 · Evening show')`),'DM7 menu shows scene names before the scene is loaded');
   if(i===1)assert.ok(await evaluate(`document.querySelector('[data-yamaha-snapshot]').options[1].textContent.includes('Synthetic 2')`),'QL menu shows scene names before the scene is loaded');
   if(snapshotCount>1){
    if(i===0&&width===1280){
     await evaluate(`(()=>{const picker=document.querySelector('[data-yamaha-snapshot]');picker.value='1';picker.dispatchEvent(new Event('change',{bubbles:true}));picker.value='0';picker.dispatchEvent(new Event('change',{bubbles:true}));})()`);await delay(400);
     assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Lead <Voice>','Late scene results cannot overwrite a newer selection');
    }
    const sceneLoads=await evaluate(`window.yamahaRequests.filter(item=>item.type==='snapshot').length`);
    let entered=false;
    for(const choice of [1,0,1]){
     if(i===0&&width===1280&&choice===1&&!entered){entered=true;await evaluate(`(()=>{const s=document.querySelector('[data-yamaha-snapshot-search]');s.value='13,50';s.dispatchEvent(new Event('input',{bubbles:true}));s.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));})()`);}else await evaluate(`(()=>{const picker=document.querySelector('[data-yamaha-snapshot]');picker.value='${choice}';picker.dispatchEvent(new Event('change',{bubbles:true}));})()`);
     await wait(`!document.querySelector('[data-snapshot-loading]')&&Boolean(document.querySelector('.channel-strip'))`);
     await evaluate(`(()=>{const s=document.querySelector('[data-yamaha-snapshot-search]');s.value='';s.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    }
    assert.equal(await evaluate(`window.yamahaRequests.filter(item=>item.type==='snapshot').length`),sceneLoads+1,'Only a newly selected scene is read; revisits use the cached model');
    if(files[i].local&&snapshotCount>2){
     const target=String(snapshotCount-1);await evaluate(`(()=>{const picker=document.querySelector('[data-yamaha-snapshot]'),search=document.querySelector('[data-yamaha-snapshot-search]');search.value=picker.options[picker.options.length-1].textContent;search.dispatchEvent(new Event('input',{bubbles:true}));search.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));})()`);
     await wait(`!document.querySelector('[data-snapshot-loading]')&&Boolean(document.querySelector('.channel-strip'))`);assert.equal(await evaluate(`document.querySelector('[data-yamaha-snapshot]').value`),target,'Filtered results preserve original indices beyond the first scene');
     await evaluate(`(()=>{const s=document.querySelector('[data-yamaha-snapshot-search]');s.value='';s.dispatchEvent(new Event('input',{bubbles:true}));})()`);
    }
    if(i===0)assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Evening Vocal');
    if(i===1)assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Evening');
    assert.equal(await evaluate(`document.querySelectorAll('[data-yamaha-snapshot]').length`),1,'Snapshot changes replace the content and retain a single selector');
    assert.ok(await evaluate(`(()=>{const r=document.querySelector('[data-yamaha-snapshot-search]').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth;})()`),'Scene search fits mobile and desktop');
   }
   await evaluate(`document.querySelector('[data-overview-mode=table]').click()`);assert.ok(await evaluate(`document.querySelectorAll('.show-overview tbody tr').length>0`));await evaluate(`document.querySelector('[data-overview-mode=strips]').click()`);
   assert.ok(await evaluate(`(()=>{const dock=document.querySelector('.reading-dock').getBoundingClientRect();return dock.left>=0&&dock.right<=innerWidth&&document.documentElement.scrollWidth<=innerWidth;})()`),'Floating controls fit mobile and desktop');
   if(process.env.YAMAHA_SCREENSHOT&&i===0&&width===390){const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(process.env.YAMAHA_SCREENSHOT,Buffer.from(shot.data,'base64'));}
   await evaluate(`document.querySelector('.reading-close').click()`);await delay(350);assert.equal(await evaluate(`document.querySelector('[data-reader-stage]').children.length`),0);
  }
 }
 // Preferences must survive a document reload and remain isolated per download URL.
 await evaluate(`localStorage.removeItem('production-cloud-yamaha-scenes-v1');document.querySelector('#file-0').click()`);await wait(`Boolean(document.querySelector('.channel-strip'))`);
 await evaluate(`(()=>{const picker=document.querySelector('[data-yamaha-snapshot]');picker.value='1';picker.dispatchEvent(new Event('change',{bubbles:true}));})()`);await wait(`!document.querySelector('[data-snapshot-loading]')&&document.querySelector('.channel-strip-name')?.textContent==='Evening Vocal'`);
 await evaluate(`document.querySelector('.reading-close').click()`);await delay(350);
 await send('Page.reload');await wait(`document.querySelectorAll('[data-thumb-ready=true]').length>=2`);
 await evaluate(`document.querySelector('#file-0').click()`);await wait(`Boolean(document.querySelector('.channel-strip'))`);
 assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Evening Vocal','The saved DM7 scene opens immediately after reload');assert.equal(await evaluate(`document.querySelector('[data-yamaha-snapshot]').value`),'1');
 assert.ok(await evaluate(`window.yamahaRequests.some(item=>item.type==='open'&&item.preferredScene?.startsWith('dm7:'))`),'The saved scene is passed to the first worker read');assert.equal(await evaluate(`window.yamahaRequests.filter(item=>item.type==='snapshot').length`),0,'Restoring does not decode the current scene first');
 await evaluate(`document.querySelector('.reading-close').click()`);await delay(350);
 await evaluate(`document.querySelector('#file-1').click()`);await wait(`Boolean(document.querySelector('.channel-strip'))`);assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Lead Mic','Another file starts independently');
 await evaluate(`(()=>{const picker=document.querySelector('[data-yamaha-snapshot]');picker.value='1';picker.dispatchEvent(new Event('change',{bubbles:true}));})()`);await wait(`!document.querySelector('[data-snapshot-loading]')&&document.querySelector('.channel-strip-name')?.textContent==='Evening'`);
 await evaluate(`document.querySelector('.reading-close').click()`);await delay(350);await evaluate(`document.querySelector('#file-1').click()`);await wait(`Boolean(document.querySelector('.channel-strip'))`);assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Evening','QL scenes are remembered too');
 await evaluate(`document.querySelector('.reading-close').click()`);await delay(350);
 // The connected account must restore without browser storage and isolate another login.
 await evaluate(`(()=>{const link=document.querySelector('#file-0');link.dataset.scenePreferenceUrl='/scene-preference';link.dataset.scenePreferenceCsrf='test-token';localStorage.clear();link.click();})()`);await wait(`Boolean(document.querySelector('.channel-strip'))`);
 assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Lead <Voice>','Account starts independently of old local preferences');
 await evaluate(`(()=>{const picker=document.querySelector('[data-yamaha-snapshot]');picker.value='1';picker.dispatchEvent(new Event('change',{bubbles:true}));})()`);await wait(`document.querySelector('.channel-strip-name')?.textContent==='Evening Vocal'`);
 await evaluate(`document.querySelector('.reading-close').click();localStorage.clear()`);await delay(350);
 await evaluate(`document.querySelector('#file-0').click()`);await wait(`Boolean(document.querySelector('.channel-strip'))`);
 assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Evening Vocal','Account restores the scene without device storage');
 await evaluate(`document.querySelector('.reading-close').click()`);await delay(350);
 await evaluate(`document.querySelector('#file-0').dataset.scenePreferenceUrl='/scene-preference?account=two';document.querySelector('#file-0').click()`);await wait(`Boolean(document.querySelector('.channel-strip'))`);
 assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Lead <Voice>','Another account has its own scene selection');
 await evaluate(`document.querySelector('.reading-close').click();delete document.querySelector('#file-0').dataset.scenePreferenceUrl`);await delay(350);
 await evaluate(`(async()=>{const {sceneFileKey,saveScenePreference}=await import('/assets/scene-preference.mjs');saveScenePreference(await sceneFileKey(document.querySelector('#file-0').href,'dm7'),'missing-scene');})()`);
 await evaluate(`document.querySelector('#file-0').click()`);await wait(`Boolean(document.querySelector('.channel-strip'))`);assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Lead <Voice>','Missing saved scenes fall back safely');
 await evaluate(`document.querySelector('.reading-close').click()`);await delay(350);
 await evaluate(`(async()=>{const {sceneFileKey,saveScenePreference}=await import('/assets/scene-preference.mjs');saveScenePreference(await sceneFileKey(document.querySelector('#broken-scene').href,'dm7'),'dm7:Scn/UserA/synthetic.dm7s');})()`);
 await evaluate(`document.querySelector('#broken-scene').click()`);await wait(`Boolean(document.querySelector('.channel-strip'))`);assert.equal(await evaluate(`document.querySelector('.channel-strip-name').textContent`),'Lead <Voice>','Unreadable saved scenes fall back to the current stand');assert.equal(await evaluate(`document.querySelector('[data-yamaha-snapshot]').value`),'0');
 await evaluate(`document.querySelector('.reading-close').click()`);await delay(350);
 await evaluate(`window.loadingPhases=[];window.renderProgress=[];window.loadingObserver=new MutationObserver(()=>{const label=document.querySelector('[data-loading-label]');if(label){window.loadingPhases.push(label.textContent);if(label.textContent.includes('Ansicht wird aufgebaut'))window.renderProgress.push(document.querySelector('[data-reader-loading] [role=progressbar]').getAttribute('aria-valuenow'));}});window.loadingObserver.observe(document.body,{subtree:true,childList:true,characterData:true});document.querySelector('#slow').click()`);await wait(`Boolean(document.querySelector('[data-reader-loading] [role=progressbar][aria-valuenow="50"]'))`);
 assert.ok(await evaluate(`document.querySelector('[data-reader-loading]').textContent.includes('Datei laden (Download)')`),'Loading is visible instead of a blank viewer');
 await wait(`Boolean(document.querySelector('.document-reader.show .channel-strip'))`);assert.equal(await evaluate(`document.querySelector('[data-reader-loading]')`),null,'Loading bar is removed after rendering');
 assert.ok(await evaluate(`window.loadingPhases.some(text=>text.includes('Kanäle werden ausgewertet'))`),'Initial loading reports only the current stand instead of every scene');assert.ok(await evaluate(`window.renderProgress.length>0&&window.renderProgress.every(value=>value===null)`),'Rendering does not falsely claim 100 percent completion');await evaluate(`window.loadingObserver.disconnect()`);
 await evaluate(`document.querySelector('.reading-close').click()`);await delay(350);
 assert.equal(await evaluate(`(async()=>{const {readYamahaAsync}=await import('/assets/yamaha-loader.mjs');const controller=new AbortController();const data=new Uint8Array(await(await fetch('/file/0')).arrayBuffer());const pending=readYamahaAsync(data,'dm7',controller.signal);controller.abort();try{await pending;return 'unexpected';}catch(error){return error.name;}})()`),'AbortError','Pending Yamaha workers can be cancelled without blocking the page');
 await evaluate(`document.querySelector('#bad').click()`);await wait(`document.querySelector('[data-reader-status]').classList.contains('alert-danger')`);assert.equal(await evaluate(`document.querySelector('[data-reader-loading]')`),null,'Errors remove the loading state');
 assert.ok(await evaluate(`window.yamahaRequests.some(item=>item.type==='open')`),'Full Yamaha previews open a lazy worker session');
 assert.ok(network.some(url=>url.includes('/yamaha-worker.mjs')),'Yamaha parsing uses a local worker');
 assert.deepEqual(errors,[]);assert.ok(network.filter(url=>/^https?:/.test(url)).every(url=>new URL(url).origin===origin),'No files leave the local instance');
 console.log('PASS Yamaha: protected reader, thumbnails, channel strips, snapshots, known-only values, table mode, mobile, dark mode and bounded errors ('+files.length+' files).');
}finally{clearTimeout(timer);ws?.close();child.kill();await new Promise(resolve=>server.close(resolve));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
