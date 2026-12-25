import {m32FxFixture} from './helpers/m32-fx-fixture.mjs';
import {createServer} from 'node:http';
import {readFile,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
const requests=[],network=[];
const files={scn:await readFile(new URL('./fixtures/shows/sample.scn',import.meta.url)),snap:await readFile(new URL('./fixtures/shows/sample.snap',import.meta.url)),shw:await readFile(new URL('./fixtures/shows/sample.shw',import.meta.url)),cws:await readFile(new URL('./fixtures/shows/sample.cws',import.meta.url))};
files.scn=Buffer.concat([files.scn,Buffer.from('\n/ch/01/eq/1 PEQ 1k97 -3.00 2.0\n/ch/01/eq/4 HShv 10k02 2.00 0.7\n/ch/01/dyn OFF COMP RMS LOG -18.0 4.0 3 2.00 15 20.0 150 POST 7 80 OFF\n/ch/01/dyn/filter ON LC12 1k97\n/ch/01/gate ON GATE -40 60 10 50.2 258 0\n')]);
let auxFixture='';for(let i=1;i<=8;i++){const id=String(i).padStart(2,'0'),usb=i>=7,name=usb?'USB '+(i===7?'L':'R'):'';auxFixture+=`/auxin/${id}/config "${name}" 55 GN ${usb?0:32+i}\n/auxin/${id}/preamp +0.0 OFF\n/auxin/${id}/eq OFF\n/auxin/${id}/mix ON -oo ON ${usb?(i===7?-100:100):0} OFF -oo\n/auxin/${id}/mix/01 ON -oo 0 POST 0\n/auxin/${id}/grp %00000000 %000000\n`;}
for(let i=3;i<=12;i++){const id=String(i).padStart(2,'0');auxFixture+=`/bus/${id}/config "MixBus ${i}" 71 CY\n/bus/${id}/mix ON -oo OFF 0 OFF -oo\n/bus/${id}/eq OFF\n/bus/${id}/dyn OFF\n`;}
files.scn=Buffer.concat([files.scn,Buffer.from(auxFixture)]);
const eqSnapshot=JSON.parse(files.snap);eqSnapshot.ae_data.ch['1'].flt={lc:true,lcf:100,lcs:'24'};eqSnapshot.ae_data.ch['2'].flt={lc:true,lcf:120,lcs:'12'};eqSnapshot.ae_data.ch['1'].pan=-75;eqSnapshot.ae_data.ch['1'].in.set.trim=2;eqSnapshot.ae_data.io.in.LCL['1'].g=24;eqSnapshot.ae_data.io.in.LCL['1'].vph=true;eqSnapshot.ae_data.io.in.LCL['1'].pol=true;eqSnapshot.ae_data.ch['1'].in.set.inv=true;eqSnapshot.ae_data.io.in.A['2'].vph=false;eqSnapshot.ae_data.io.in.A['2'].pol=false;eqSnapshot.ae_data.ch['2'].in.set.inv=false;eqSnapshot.ae_data.ch['2'].pan=100;eqSnapshot.ae_data.ch['1'].eq={on:true,mdl:'STD','1f':1000,'1g':6,'1q':2};eqSnapshot.ae_data.ch['2'].eq={on:false,mdl:'STD','1f':800,'1g':-3,'1q':1};eqSnapshot.ae_data.ch['1'].dyn={on:true,mdl:'COMP',thr:-10,ratio:3,knee:3,att:50,hld:20,rel:150,gain:2,mix:80,auto:false};eqSnapshot.ae_data.ch['1'].dynsc={type:'OFF',f:1000,q:2,src:'SELF'};eqSnapshot.ae_data.ch['1'].gate={on:false,mdl:'GATE',thr:-40,range:40,ratio:'1:3',gain:0,mix:100,att:10,hld:10,rel:200};files.snap=Buffer.from(JSON.stringify(eqSnapshot));
files.fx=Buffer.from(m32FxFixture().replace('/ch/01/mix/15 ON -oo 0 POST 0','/ch/01/mix/15 ON -12 0 POST 0').replace('/fxrtn/07/config \"\"','/fxrtn/07/config \"Custom return\"'));
files.scn=Buffer.concat([files.scn,Buffer.from('\n/headamp/032 +30.0 ON\n')]);files.scn=Buffer.from(files.scn.toString().replace('/ch/01/preamp +3.0 OFF OFF 24 100','/ch/01/preamp +3.0 OFF ON 24 80'));
files.m32show=Buffer.from('#4.0#\nshow "Tour" 0 0 0 0 0 0 0 0 0 0 "Editor"\ncue/000 123 "Band" 0 7 3 0 1 0 0\nscene/007 "Band" "" 0 1\nscene/008 "Missing" "" 0 1\nsnippet/003 "Mute" 0 0 0 0 1\n');
files.m32snippet=Buffer.from('#4.0# "Mute" 0 0 0 0 1\n/ch/01/mix/on OFF\n');
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');requests.push(url.pathname);
 if(url.pathname.startsWith('/assets/')&&!url.pathname.includes('..')){res.setHeader('Content-Type',url.pathname.endsWith('.mjs')||url.pathname.endsWith('.js')?'text/javascript':url.pathname.endsWith('.css')?'text/css':'image/svg+xml');res.end(await readFile(new URL('../public'+url.pathname,import.meta.url)));return;}
 if(url.pathname==='/companion-list'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,files:[{name:'Tour.007.scn',href:'/show.scn'},{name:'Tour.003.snp',href:'/show.m32snippet'}]}));return;}
 if(url.pathname.startsWith('/show.')){res.setHeader('Content-Type','application/octet-stream');res.end(files[url.pathname.slice(6)]||'invalid');return;}
 res.setHeader('Content-Security-Policy',"default-src 'self';script-src 'self';style-src 'self';img-src 'self' data:;connect-src 'self';object-src 'none';base-uri 'none'");
 const thumb=(kind,format)=>`<a id="${kind}" class="document-preview-thumbnail ratio ratio-16x9" data-document-thumb data-document-size="${files[kind].length}" data-read-preview="${format}" href="/show.${kind}"><div data-document-thumb-content></div><span data-document-thumb-fallback>${format}</span></a>`;
 res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/vendor/bootstrap/bootstrap.min.css"><link rel="stylesheet" href="/assets/app.css"><script defer src="/assets/vendor/bootstrap/bootstrap.bundle.min.js"></script><script type="module" src="/assets/document-reader.mjs"></script><script type="module" src="/assets/document-thumbnails.mjs"></script><main class="container"><div class="row"><div class="col-4">'+thumb('scn','m32')+'</div><div class="col-4">'+thumb('snap','wing')+'</div><div class="col-4">'+thumb('shw','wwb')+'</div><div class="col-4">'+thumb('cws','wwb')+'</div></div><a id="m32-show" data-read-preview="wwb" data-read-name="Tour.shw" data-show-companions-url="/companion-list" href="/show.m32show">M32 Show</a><a id="fx-return-test" data-read-preview="m32" href="/show.fx">FX Returns</a><a id="bad" data-read-preview="wwb" href="/show.bad">Invalid file</a></main>');
 }catch(error){res.statusCode=500;res.end(error.message);}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const profile=await mkdtemp(join(tmpdir(),'pc-bootstrap-browser-'));
const chrome=process.env.CHROME_BIN || (process.platform==='darwin'?'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome':'google-chrome');
const child=spawn(chrome,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--disable-sync','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let ws;const timer=setTimeout(()=>child.kill('SIGKILL'),60000);
try {
  let port;
  for(let i=0;i<100;i++){try{const candidate=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0].trim();if(/^[0-9]+$/.test(candidate)){port=candidate;break;}}catch{}await delay(100);}
  assert.ok(port,'Chrome remote debugging started');
  const targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise(r=>ws.addEventListener('open',r,{once:true}));
  let id=0;const pending=new Map(),errors=[];
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}if(m.method==='Network.requestWillBeSent')network.push(m.params.request.url);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));});
  const evaluate=async(expression)=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
  const click=async selector=>{
    const point=await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:${(selector.includes('eq-preview')||selector.includes('dynamics-preview'))?"'center'":"'nearest'"},behavior:'instant'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height};})()`);
    assert.ok(point.width>0&&point.height>0,'Clicked control is visible: '+selector);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});
  };
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});
  await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});
  for(let i=0;i<100;i++){if(await evaluate(`document.querySelectorAll('[data-thumb-ready=true]').length===4`))break;await delay(50);}
  assert.equal(await evaluate(`document.querySelectorAll('[data-thumb-ready=true]').length`),4,'Show thumbnails render real table contents');
  assert.ok(await evaluate(`document.querySelector('#shw').textContent.includes('470,150')`),'WWB thumbnail renders kHz as MHz');
  for(const width of [1280,390,320]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:width<500});
   await evaluate(`document.documentElement.dataset.bsTheme='${width===320?'dark':'light'}'`);
   for(const kind of ['snap','scn','shw','cws']){
    await click('#'+kind);await delay(550);
    for(let i=0;i<100;i++){if(await evaluate(`Boolean(document.querySelector('.show-overview-entry'))`))break;await delay(30);}
    assert.ok(await evaluate(`Boolean(document.querySelector('.show-overview-entry'))`),kind+' table opens in the existing reader');
    const content=await evaluate(`document.querySelector('.show-overview').textContent`);
    if(kind==='snap'){
     if(width===390&&process.env.CHANNEL_SCREENSHOT){const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(process.env.CHANNEL_SCREENSHOT,Buffer.from(shot.data,'base64'));}
     assert.equal(await evaluate(`document.querySelectorAll('.channel-strip [data-eq-preview] svg[role=img]').length`),2,'Active and bypassed EQ curves render in strips');
     assert.ok(await evaluate(`Boolean(document.querySelector('.channel-strip [data-eq-preview] svg path[stroke-dasharray]'))`),'Bypassed EQ is dashed');
     assert.ok(await evaluate(`Array.from(document.querySelectorAll('.channel-strip svg path')).every(p=>!p.getAttribute('d').includes('NaN'))`),'EQ paths have finite coordinates');

     await click('[data-eq-preview]');
     assert.ok(await evaluate(`Boolean(document.querySelector('dialog.eq-detail[open]'))`),'EQ opens in a focus-contained detail view');
     assert.equal(await evaluate(`document.querySelector('.eq-detail tbody').textContent.includes('1.000 Hz')`),true,'EQ detail shows stored frequency');
     assert.match(await evaluate(`document.querySelector('.eq-detail tbody').textContent`),/\+6 dB/,'EQ detail shows saved gain');
     assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.eq-detail thead th')).map(el=>el.textContent)`),['Band','Typ','Frequenz','Gain','Q']);
     assert.equal(await evaluate(`document.querySelectorAll('.eq-detail svg circle[data-eq-band]').length`),1,'Band frequency marker is visible');
     assert.equal(await evaluate(`document.querySelector('.eq-detail svg').dataset.lowCutActive`),'true','Active WING Low-Cut is included in enlarged EQ curve');
     assert.match(await evaluate(`document.querySelector('.eq-detail tbody').textContent`),/Low-Cut an24 dB\/Okt100 Hz/,'Low-Cut has saved frequency and slope in detail values');
     assert.ok(await evaluate(`Boolean(document.querySelector('.eq-detail [data-low-cut-curve]'))`),'Low-Cut has its own reference curve');
     const eqTableBounds=await evaluate(`(()=>{const table=document.querySelector('.eq-detail .table-responsive');return {scroll:table.scrollWidth,client:table.clientWidth};})()`);
     assert.ok(eqTableBounds.scroll<=eqTableBounds.client+1,'Low-Cut details keep the EQ table compact on mobile: '+width+' '+JSON.stringify(eqTableBounds));
     assert.ok(await evaluate(`(()=>{const r=document.querySelector('.eq-detail').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})()`),'Detail fits mobile and desktop viewport');
     if(width===390&&process.env.EQ_SCREENSHOT){const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(process.env.EQ_SCREENSHOT,Buffer.from(shot.data,'base64'));}
     await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await delay(100);
     assert.equal(await evaluate(`document.querySelectorAll('.eq-detail').length`),0,'Escape removes EQ details');
     assert.ok(await evaluate(`Boolean(document.querySelector('.document-reader.show'))`),'Escape leaves the show reader open');
     assert.ok(await evaluate(`document.activeElement.matches('[data-eq-preview]')`),'Focus returns to the clicked curve');
     await click('.channel-strip:nth-child(2) [data-eq-preview]');
     assert.match(await evaluate(`document.querySelector('.eq-detail').textContent`),/EQ aus/,'Bypassed EQ can also be inspected');
     assert.equal(await evaluate(`document.querySelector('.eq-detail svg').dataset.eqActive`),'false');
     assert.equal(await evaluate(`document.querySelector('.eq-detail svg').dataset.lowCutActive`),'true');
     assert.equal(await evaluate(`document.querySelector('.eq-detail [data-eq-total]').hasAttribute('stroke-dasharray')`),false,'Low-Cut stays active with EQ bypassed');
     assert.ok(await evaluate(`Boolean(document.querySelector('.eq-detail [data-eq-reference]'))`),'Bypassed EQ remains a stored reference');
     await click('.eq-detail .btn-close');
     assert.equal(await evaluate(`document.querySelector('.channel-strip [data-pan-position]').getAttribute('data-pan-position')`),'12.5','WING pan marker visualises the saved left position');
     assert.match(await evaluate(`document.querySelector('.channel-strip [data-channel-gain]').textContent`),/Gain\+24 dBTrim\+2 dB/,'WING headamp gain and trim are separate');
     assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.channel-strip:first-child [data-input-flag]')).map(el=>[el.dataset.inputFlag,el.dataset.state])`),[['phantom','an'],['polarity','an'],['source-polarity','an']],'WING keeps phantom, channel inversion and source inversion distinct');
     assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.channel-strip:nth-child(2) [data-input-flag]')).map(el=>[el.dataset.inputFlag,el.dataset.state])`),[['phantom','aus'],['polarity','aus']],'Saved OFF remains explicit and additional source badge stays hidden');
     assert.match(content,/Lead Vocal/);assert.match(content,/Gitarre/);assert.match(content,/Monitor/);
     await click('.show-overview-sections button:nth-child(2)');
     assert.match(await evaluate(`document.querySelector('.show-overview [data-overview-results]').textContent`),/Monitor/);
    }else if(kind==='scn'){
     assert.match(content,/Lead Vocal/);assert.match(content,/AES50-A 1/);
     assert.equal(await evaluate(`document.querySelector('.channel-strip [data-pan-position]').getAttribute('data-pan-position')`),'50','M32 centre pan has a centred marker');
     assert.match(await evaluate(`document.querySelector('.channel-strip [data-channel-gain]').textContent`),/Gain\+30 dBTrim\+3 dB/,'M32 gain comes from AES50-A headamp, not local gain or trim');
     assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.channel-strip:first-child [data-input-flag]')).map(el=>[el.dataset.inputFlag,el.dataset.state])`),[['phantom','an'],['polarity','aus']],'M32 48V follows the routed headamp independently of channel phase');
     assert.equal(await evaluate(`document.querySelector('.channel-strip:nth-child(2) [data-input-flag=phantom]').dataset.state`),'unknown','Missing headamp phantom is unknown, not OFF');
     assert.ok(await evaluate(`Boolean(document.querySelector('.channel-strip[data-tone=red] .channel-fader-knob'))`),'M32 strip retains channel color and static fader');
     assert.equal(await evaluate(`document.querySelectorAll('.channel-fader input,.channel-fader button').length`),0,'Faders are read-only snapshot graphics');
     await click('[data-eq-preview]');
     assert.match(await evaluate(`document.querySelector('.eq-detail tbody').textContent`),/1.970 Hz/,'M32 detail decodes native frequency notation');
     assert.match(await evaluate(`document.querySelector('.eq-detail tbody').textContent`),/Low-Cut an24 dB\/Okt80 Hz/,'M32 Low-Cut is decoded from preamp fields');
     assert.equal(await evaluate(`document.querySelectorAll('.eq-detail tbody tr')[1].querySelector('th').textContent`),'4','Sparse band indices stay intact');
     await click('.eq-detail .btn-close');
    }else if(kind==='shw'){
     assert.match(content,/470,150/);assert.match(content,/Nicht gesetzt/);assert.match(content,/Gesang & Moderation/);
     assert.equal(await evaluate(`document.querySelectorAll('.show-overview img,.show-overview script').length`),0,'File text is rendered inertly');
     assert.equal(await evaluate(`document.querySelector('.show-overview [data-overview-results]').textContent.includes('471,475')`),false,'Inventory and coordination stay separate');
     await click('.show-overview-sections button:nth-child(2)');
     assert.match(await evaluate(`document.querySelector('.show-overview').textContent`),/471,475/);
    }else{assert.match(content,/475,025/);assert.match(content,/Frequenzkoordination/);assert.equal(content.includes('Frequenzkandidaten'),false);assert.match(content,/keine Belegung|Geräteinventar/);}
    if(['snap','scn'].includes(kind)){
     await click('.show-overview-sections button:first-child');
     assert.ok(await evaluate(`Boolean(document.querySelector('[data-dynamics-preview=dyn]'))`),'Dynamics have a compact clickable summary');
     for(const processor of ['dyn','gate']){
      assert.ok(await evaluate(`Boolean(document.querySelector('[data-dynamics-preview=${processor}] svg[data-dynamics-curve]'))`),'Each processor has a miniature transfer curve');
      if(processor==='dyn')assert.equal(await evaluate(`document.querySelector('[data-dynamics-preview=dyn] svg').dataset.knee`),'3','Miniature curve uses the same saved knee');
      await click('[data-dynamics-preview='+processor+']');
      assert.ok(await evaluate(`Boolean(document.querySelector('dialog.dynamics-detail[open]'))`),'Dynamics details open inside the reader');
      assert.ok(await evaluate(`Boolean(document.querySelector('.dynamics-detail svg[data-dynamics-curve]'))`),'Detail includes enlarged transfer curve');
      assert.ok(await evaluate(`Array.from(document.querySelectorAll('.dynamics-detail svg path')).every(p=>!/(NaN|Infinity)/.test(p.getAttribute('d')))`),'Transfer SVG paths contain finite points');
      assert.ok(await evaluate(`Boolean(document.querySelector('.dynamics-detail svg path[stroke-dasharray]'))`),'Reference diagonal is visible');
      if(processor==='dyn'){
       assert.equal(await evaluate(`document.querySelector('.dynamics-detail svg').dataset.knee`),'3','Saved knee stage reaches the enlarged chart');
       assert.ok(await evaluate(`Boolean(document.querySelector('.dynamics-detail [data-knee-region]'))`),'Soft transition region is visible');
       assert.match(await evaluate(`document.querySelector('.dynamics-detail figcaption').textContent`),/nicht pultkalibriert/,'Estimated width is labelled honestly');
      }
      const pairs=await evaluate(`Array.from(document.querySelectorAll('.dynamics-detail dt')).map(dt=>[dt.textContent,dt.nextElementSibling.textContent])`);
      if(kind==='snap'&&processor==='gate'||kind==='scn'&&processor==='dyn')assert.ok(await evaluate(`Boolean(document.querySelector('.dynamics-detail svg path[opacity=\"0.65\"]'))`),'Bypassed processor curve is dashed');
      assert.ok(pairs.some(([key,value])=>key==='Threshold'&&value===(processor==='gate'?'-40 dB':kind==='snap'?'-10 dB':'-18 dB')),'Threshold keeps its saved value and unit');
      assert.ok(pairs.some(([key,value])=>key==='Attack'&&value===(processor==='gate'?'10 ms':kind==='snap'?'50 ms':'15 ms')),'Timing values are in milliseconds');
      assert.ok(pairs.some(([key,value])=>key==='Status'&&value===(kind==='snap'&&processor==='dyn'||kind==='scn'&&processor==='gate'?'An':'Aus')),'Bypassed and active processors are both inspectable');
      assert.ok(await evaluate(`(()=>{const r=document.querySelector('.dynamics-detail').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})()`),'Dynamics detail fits the viewport');
      if(kind==='snap'&&processor==='dyn'&&width===390&&process.env.DYNAMICS_SCREENSHOT){const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(process.env.DYNAMICS_SCREENSHOT,Buffer.from(shot.data,'base64'));}
      if(processor==='gate'){await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await delay(100);}else await click('.dynamics-detail .btn-close');
      assert.ok(await evaluate(`Boolean(document.querySelector('.document-reader.show'))&&!document.querySelector('.dynamics-detail')&&document.activeElement.matches('[data-dynamics-preview]')`),'Closing dynamics preserves the reader and restores focus');
     }
    }
    if(kind==='scn'){
     await click('.show-overview-sections button:nth-child(2)');
     assert.equal(await evaluate(`document.querySelectorAll('.channel-strip[data-inactive-state=standard]').length`),6,'Untouched AUX returns are grey');
     assert.equal(await evaluate(`document.querySelectorAll('.channel-strip:not(.channel-strip-inactive)').length`),2,'USB returns remain available');
     await click('[data-hide-inactive]');
     assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.channel-strip-name')).map(el=>el.textContent)`),['USB L','USB R'],'Filter hides unused AUX but keeps USB L/R');
     assert.equal(await evaluate(`document.querySelectorAll('[data-inactive-state=off]').length`),0,'USB return is not labelled source OFF');
     assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('[data-pan-position]')).map(el=>el.getAttribute('data-pan-position'))`),['0','100'],'USB stereo returns show hard-left/right pan markers');
     assert.equal(await evaluate(`Array.from(document.querySelectorAll('[data-channel-gain] dt')).some(el=>el.textContent==='Gain')`),false,'USB does not get a fictional analogue gain');
     assert.equal(await evaluate(`document.querySelectorAll('[data-input-flag=phantom]').length`),0,'Digital USB returns never borrow a 48V state');
     assert.equal(await evaluate(`document.querySelectorAll('[data-low-cut]').length`),0,'AUX returns do not get a fictional Low-Cut');
     await click('.show-overview-sections button:nth-child(3)');
     assert.equal(await evaluate(`document.querySelectorAll('.channel-strip').length`),1,'Unused MixBus 3–12 hide while named Monitor stays');
     await click('[data-overview-mode=table]');
     assert.equal(await evaluate(`document.querySelectorAll('.show-overview tbody tr').length`),1,'Table agrees with filtered strips');
     await click('[data-hide-inactive]');
     assert.equal(await evaluate(`document.querySelectorAll('.show-overview tr.table-secondary').length`),10,'Unused bus rows are consistently grey in table');
     await click('[data-overview-mode=strips]');
     await click('.show-overview-sections button:first-child');
    }
    assert.equal(await evaluate(`document.querySelector('[data-overview-mode=${['snap','scn'].includes(kind)?'strips':'cards'}]').getAttribute('aria-pressed')`),'true','Cards are the default view');
    assert.ok(await evaluate(`document.querySelectorAll('.show-overview-metric').length>0`),'Compact summary metrics are visible');
    await click('[data-overview-mode=table]');
    assert.ok(await evaluate(`Boolean(document.querySelector('.show-overview table'))`),'Full table remains available');
    await click('[data-overview-mode='+(['snap','scn'].includes(kind)?'strips':'cards')+']');
    await evaluate(`(()=>{const search=document.querySelector('.show-overview input');search.value='unfindable';search.dispatchEvent(new Event('input'));})()`);
    assert.equal(await evaluate(`document.querySelectorAll('.show-overview-entry').length`),0,'Search filters the current section');
    assert.equal(await evaluate(`document.querySelector('[data-reader-stage]').scrollWidth<=document.querySelector('[data-reader-stage]').clientWidth`),true,'Tables fit the reading area at '+width+'px');
    const bounds=await evaluate(`(()=>{const r=document.querySelector('.reading-dock').getBoundingClientRect();return {left:r.left,right:r.right,bottom:r.bottom};})()`);
    assert.ok(bounds.left>=0&&bounds.right<=width&&bounds.bottom<=800,'Shared floating controls stay within viewport');
    assert.ok(await evaluate(`document.querySelector('.reading-dock').getBoundingClientRect().height<120`),'Show controls stay compact even with a long section name');
    assert.equal(await evaluate(`location.pathname`),'/','Preview opens without a new page');
    await click('.reading-close');await delay(350);
    assert.equal(await evaluate(`document.querySelector('[data-reader-stage]').children.length`),0,'Closing releases overview contents');
   }
   await click('#fx-return-test');await delay(550);
   await click('.show-overview-sections button:nth-child(3)');
   assert.equal(await evaluate(`document.querySelectorAll('.channel-strip[data-inactive-state=unused]').length`),5,'Unfed default FX returns are grey even at native 0 dB');
   await click('[data-hide-inactive]');
   assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.channel-strip-name')).map(el=>el.textContent)`),['FX-Returns 5','FX-Returns 6','Custom return'],'Filter preserves the fed stereo pair and custom return');
   await click('[data-overview-mode=table]');
   assert.equal(await evaluate(`document.querySelectorAll('.show-overview tbody tr').length`),3,'FX table matches filtered strips');
   await click('[data-hide-inactive]');
   assert.equal(await evaluate(`document.querySelectorAll('.show-overview tr.table-secondary').length`),5,'FX grey states remain consistent in table');
   await click('[data-overview-mode=strips]');
   assert.equal(await evaluate(`document.querySelectorAll('.channel-strip').length`),8,'All FX returns can be restored');
   await click('.reading-close');await delay(350);
  }
  const checks=await evaluate(`(async()=>{const {parseWorkbench,parseWing,showOverview}=await import('/assets/show-overview.mjs');const encode=text=>new TextEncoder().encode(text);const malformed=['<show>','<html/>','<!DOCTYPE show [<!ENTITY x SYSTEM "https://evil.invalid">]><show/>'];let rejected=0;for(const value of malformed){try{parseWorkbench(encode(value));}catch{rejected++;}}const source=await(await fetch('/show.cws')).text();const mhz=parseWorkbench(encode(source.replace('units="khz"','units="mhz"').replace('475025','475.025'))).sections[0].rows[0][5];const model=parseWorkbench(encode(source));const div=document.createElement('div'),select=document.createElement('select'),prev=document.createElement('button'),next=document.createElement('button'),page=document.createElement('span');model.sections[0].rows=Array.from({length:105},()=>model.sections[0].rows[0]);const control=new AbortController();showOverview(model,div,{select,prev,next,page},control.signal);const first=div.querySelectorAll('.show-overview-entry').length;next.click();const second=div.querySelectorAll('.show-overview-entry').length;control.abort();return {rejected,mhz,first,second};})()`);
  assert.deepEqual(checks,{rejected:3,mhz:'475,025',first:100,second:5},'XML validation, explicit units and pagination');
  const abortedEq=await evaluate(`(async()=>{const {eqDetail}=await import('/assets/eq-curve.mjs');const controller=new AbortController(),button=document.createElement('button');document.body.append(button);eqDetail({bands:[{type:'bell',f:1000,g:3,q:2,label:'1'}]},true,'<img src=x onerror=alert(1)>',button,controller.signal);const safe=!document.querySelector('.eq-detail img')&&document.querySelector('.eq-detail h2').textContent.includes('<img');controller.abort();button.remove();return safe&&!document.querySelector('.eq-detail');})()`);
  assert.ok(abortedEq,'Closing the parent session removes EQ details and file names stay inert');
  const abortedDynamics=await evaluate(`(async()=>{const {dynamicsDetail,wingDynamics}=await import('/assets/dynamics-preview.mjs');const controller=new AbortController(),button=document.createElement('button');document.body.append(button);dynamicsDetail(wingDynamics({dyn:{on:true,mdl:'<img src=x>',thr:-12}},'dyn'),'<script>alert(1)</script>',button,controller.signal);const safe=!document.querySelector('.dynamics-detail img,.dynamics-detail script')&&document.querySelector('.dynamics-detail').textContent.includes('<img');controller.abort();button.remove();return safe&&!document.querySelector('.dynamics-detail');})()`);
  assert.ok(abortedDynamics,'Closing the session removes dynamics details and saved text stays inert');
  const bank=await evaluate(`(async()=>{const {parseShow,showOverview}=await import('/assets/show-overview.mjs');const model=parseShow(new Uint8Array(await(await fetch('/show.scn')).arrayBuffer()),'m32');model.sections=model.sections.slice(0,1);const original=model.sections[0].rows[0];model.sections[0].rows=Array.from({length:17},(_,index)=>[String(index+1),...original.slice(1)]);const div=document.createElement('div');div.style.width='280px';document.body.append(div);const select=document.createElement('select'),prev=document.createElement('button'),next=document.createElement('button'),page=document.createElement('span'),controller=new AbortController();showOverview(model,div,{select,prev,next,page},controller.signal);const count=div.querySelectorAll('.channel-strip').length,bank=div.querySelector('.channel-bank');bank.scrollLeft=bank.scrollWidth;const scroll=bank.scrollWidth>bank.clientWidth&&bank.scrollLeft>0;const arrowsHidden=prev.hidden&&next.hidden;controller.abort();div.remove();return {count,scroll,arrowsHidden};})()`);
  assert.deepEqual(bank,{count:17,scroll:true,arrowsHidden:true},'All mixer strips share one horizontally scrollable bank without pagination arrows');
  const inactive=await evaluate(`(async()=>{const {parseShow,showOverview}=await import('/assets/show-overview.mjs');const data={type:'snapshot.11',ae_data:{io:{altsw:false,in:{},out:{}},ch:{'1':{in:{set:{altsrc:false},conn:{grp:'OFF'}},mute:false},'2':{in:{set:{altsrc:false},conn:{grp:'LCL',in:1}},mute:true},'3':{name:'',in:{set:{altsrc:false,trim:0},conn:{grp:'LCL',in:3}},mute:false,fdr:-144,pan:0,eq:{on:false},dyn:{on:false}}},aux:{},bus:{'1':{}},main:{},mtx:{'1':{}}}};const model=parseShow(new TextEncoder().encode(JSON.stringify(data)),'wing'),div=document.createElement('div'),select=document.createElement('select'),prev=document.createElement('button'),next=document.createElement('button'),page=document.createElement('span'),controller=new AbortController();showOverview(model,div,{select,prev,next,page},controller.signal);const standard=Boolean(div.querySelector('[data-inactive-state=standard]')),off=div.querySelectorAll('[data-inactive-state=off]').length,mutedActive=div.querySelectorAll('.channel-strip:not(.channel-strip-inactive)').length;select.value='1';select.dispatchEvent(new Event('change'));const unusedBus=div.querySelector('[data-inactive-state=unused]')?.textContent.includes('Unbelegt');select.value='2';select.dispatchEvent(new Event('change'));const unusedMatrix=Boolean(div.querySelector('[data-inactive-state=unused]'));controller.abort();return {off,mutedActive,unusedBus,unusedMatrix,standard};})()`);
  assert.deepEqual(inactive,{off:1,mutedActive:1,unusedBus:true,unusedMatrix:true,standard:true},'WING strips show distinct OFF and unassigned states without treating mute as an empty channel');
  const filtering=await evaluate(`(async()=>{const {parseShow,showOverview}=await import('/assets/show-overview.mjs');const data={type:'snapshot.11',ae_data:{io:{altsw:false,in:{},out:{}},ch:{'1':{in:{conn:{grp:'OFF'}}},'2':{in:{conn:{grp:'LCL',in:1}},mute:true}},aux:{},bus:{'1':{}},main:{},mtx:{}}};const div=document.createElement('div'),select=document.createElement('select'),prev=document.createElement('button'),next=document.createElement('button'),page=document.createElement('span'),controller=new AbortController();document.body.append(div);showOverview(parseShow(new TextEncoder().encode(JSON.stringify(data)),'wing'),div,{select,prev,next,page},controller.signal);const toggle=div.querySelector('[data-hide-inactive]');toggle.click();const hidden=div.querySelectorAll('.channel-strip').length===1&&!div.querySelector('.channel-strip-inactive'),count=div.querySelector('.show-overview-sections .badge').textContent;select.value='1';select.dispatchEvent(new Event('change'));const empty=div.querySelectorAll('.channel-strip').length===0&&toggle.checked;div.querySelector('[data-overview-mode=table]').click();toggle.click();const restored=div.querySelectorAll('tbody tr').length===1&&Boolean(div.querySelector('tr.table-secondary'));select.value='0';select.dispatchEvent(new Event('change'));div.querySelector('[data-overview-mode=strips]').click();const all=div.querySelectorAll('.channel-strip').length;controller.abort();div.remove();return {hidden,count,empty,restored,all};})()`);
  assert.deepEqual(filtering,{hidden:true,count:'1 / 2',empty:true,restored:true,all:2},'Unused switch is reversible and consistent across sections, counters and table mode');
  await evaluate(`localStorage.setItem('production-cloud-hide-inactive','0')`);
  await click('#snap');await delay(550);await click('[data-hide-inactive]');
  assert.equal(await evaluate(`localStorage.getItem('production-cloud-hide-inactive')`),'1','Filter choice is saved');
  await click('.reading-close');await delay(350);await click('#scn');await delay(550);
  assert.equal(await evaluate(`document.querySelector('.document-reader [data-hide-inactive]').checked`),true,'M32 inherits the saved mixer filter');
  await click('.reading-close');await delay(350);
  await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});
  for(let i=0;i<100;i++){if(await evaluate(`document.querySelectorAll('[data-thumb-ready=true]').length===4`))break;await delay(50);}
  await click('#snap');await delay(550);
  assert.equal(await evaluate(`document.querySelector('.document-reader [data-hide-inactive]').checked`),true,'Filter survives page reload');
  await click('.reading-close');await delay(350);
  const blocked=await evaluate(`(async()=>{const {parseShow,showOverview}=await import('/assets/show-overview.mjs');const root={type:'snapshot.11',ae_data:{ch:{'1':{name:'Test'}}}},model=parseShow(new TextEncoder().encode(JSON.stringify(root)),'wing'),controller=new AbortController();const make=()=>{const div=document.createElement('div');document.body.append(div);showOverview(model,div,{select:document.createElement('select'),prev:document.createElement('button'),next:document.createElement('button'),page:document.createElement('span')},controller.signal);return div;};localStorage.setItem('production-cloud-hide-inactive','0');const first=make(),get=Storage.prototype.getItem,set=Storage.prototype.setItem;let second;try{Storage.prototype.getItem=()=>{throw Error('blocked');};Storage.prototype.setItem=()=>{throw Error('blocked');};first.querySelector('[data-hide-inactive]').click();second=make();return second.querySelector('[data-hide-inactive]').checked;}finally{Storage.prototype.getItem=get;Storage.prototype.setItem=set;localStorage.setItem('production-cloud-hide-inactive','0');controller.abort();first.remove();second?.remove();}})()`);
  assert.equal(blocked,true,'Blocked storage falls back to in-page memory without errors');
  await click('#m32-show');await delay(550);
  assert.equal(await evaluate(`document.querySelector('[data-yamaha-snapshot]').options.length`),4,'M32 show lists real scene and snippet slots');
  assert.ok(await evaluate(`document.querySelector('[data-reader-stage]').textContent.includes('007')`),'Show overview exposes original slot numbers');
  const beforeCompanions=requests.filter(path=>path==='/companion-list').length;assert.equal(beforeCompanions,0,'Opening the show index does not fetch every scene');
  await evaluate(`(()=>{const search=document.querySelector('[data-yamaha-snapshot-search]');search.value='Band';search.dispatchEvent(new Event('input'));search.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()`);await delay(550);
  assert.ok(await evaluate(`document.querySelector('.channel-strip-name')?.textContent==='Lead Vocal'`),'Selecting a show scene opens its real channel strips');
  assert.equal(requests.filter(path=>path==='/companion-list').length,1,'Scene companions are resolved lazily');
  await evaluate(`(()=>{const search=document.querySelector('[data-yamaha-snapshot-search]');search.value='003';search.dispatchEvent(new Event('input'));search.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()`);await delay(550);
  assert.equal(await evaluate(`document.querySelectorAll('.channel-strip').length`),1,'Snippet renders only stored channels');
  assert.ok(await evaluate(`document.querySelector('[data-reader-stage]').textContent.includes('Fehlende Werte bleiben unbekannt')`),'Snippet cannot pretend to be a complete recalled state');
  await click('.reading-close');await delay(350);await click('#m32-show');await delay(550);
  assert.equal(await evaluate(`document.querySelector('[data-yamaha-snapshot]').value`),'3','M32 selection restores through the shared preference flow');
  await evaluate(`(()=>{const search=document.querySelector('[data-yamaha-snapshot-search]');search.value='008';search.dispatchEvent(new Event('input'));search.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));})()`);await delay(550);
  assert.ok(await evaluate(`document.querySelector('[data-reader-stage] .alert-danger')?.textContent.includes('Tour.008.scn')`),'Missing companion has a clear in-app error');
  await click('.reading-close');await delay(350);
  await click('#bad');await delay(550);
  for(let i=0;i<100;i++){if(await evaluate(`document.querySelector('[data-reader-status]').classList.contains('alert-danger')`))break;await delay(30);}
  assert.equal(await evaluate(`document.querySelector('[data-reader-status]').hidden`),false,'Unsupported files show an in-app error with download available');
  assert.deepEqual(errors,[],'No uncaught browser errors');assert.equal(network.some(url=>url.includes('evil.invalid')),false,'No external file references fetched');
  console.log('PASS WING / WWB: native JSON and XML, thumbnails, routing, units, coordination separation, search, pagination, mobile and safe errors.');
} finally {clearTimeout(timer);ws?.close();child.kill();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
