import {createServer} from 'node:http';
import {readFile,mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {zipSync,strToU8} from '../public/assets/vendor/fflate/fflate.mjs';
import * as XLSX from '../public/assets/vendor/sheetjs/xlsx.mjs';
const workbook=XLSX.utils.book_new();XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet([['Material','Menge'],['Traverse',12],['<script>alert(1)</script>',3]]),'Material');XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet([['Personal'],['Alex']]),'Team');const xlsx=XLSX.write(workbook,{type:'buffer',bookType:'xlsx'});
const docx=zipSync({'[Content_Types].xml':strToU8('<Types/>'),'word/document.xml':strToU8('<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Aufbauplan</w:t></w:r></w:p><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Traversen bereitstellen</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Rigging</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p><w:r><w:t>&lt;script&gt;evil&lt;/script&gt;</w:t></w:r><a:blip r:link="external"/><a:blip r:embed="photo"/></w:p></w:body></w:document>'),'word/media/photo.png':Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64'),'word/_rels/document.xml.rels':strToU8('<Relationships><Relationship Id="external" Target="https://evil.example/image.png" TargetMode="External"/><Relationship Id="photo" Target="media/photo.png"/></Relationships>')});
function pdfFixture(){const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 5 0 R] /Count 2 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 7 0 R >> >> /Contents 4 0 R >>','','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 300] /Resources << /Font << /F1 7 0 R >> >> /Contents 6 0 R >> >>','','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];objects[4]=objects[2].replace('/Contents 4 0 R','/Contents 6 0 R');for(const [index,text]of [[3,'Production Cloud PDF'],[5,'Technical Rider']]){const stream='BT /F1 18 Tf 30 180 Td ('+text+') Tj ET';objects[index]='<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream';}let pdf='%PDF-1.4\n',offsets=[0];for(let i=0;i<objects.length;i++){offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+objects[i]+'\nendobj\n';}const xref=Buffer.byteLength(pdf);pdf+='xref\n0 8\n0000000000 65535 f \n';for(const offset of offsets.slice(1))pdf+=String(offset).padStart(10,'0')+' 00000 n \n';pdf+='trailer\n<< /Size 8 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';return Buffer.from(pdf);}
const xls=XLSX.write(workbook,{type:'buffer',bookType:'biff8'});const documents={pdf:pdfFixture(),docx,xlsx,xls};const requests=[],network=[];
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');requests.push(url.pathname+url.search);
 if(url.pathname.startsWith('/assets/')&&!url.pathname.includes('..')){res.setHeader('Content-Type',url.pathname.endsWith('.mjs')||url.pathname.endsWith('.js')?'text/javascript':url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.svg')?'image/svg+xml':'application/octet-stream');res.end(await readFile(new URL('../public'+url.pathname,import.meta.url)));return;}
 if(url.pathname.startsWith('/photo-')){res.setHeader('Content-Type','image/png');res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64'));return;}
 if(url.pathname.startsWith('/document.')){res.setHeader('Content-Type','application/octet-stream');res.setHeader('Content-Disposition','attachment');res.end(documents[url.pathname.split('.').pop()]||Buffer.from('bad file'));return;}
 res.setHeader('Content-Security-Policy',"default-src 'self';script-src 'self';style-src 'self';img-src 'self' data: blob:;connect-src 'self' blob:;object-src 'none';base-uri 'none'");
 const thumb=(kind,id=kind,extra='')=>'<div class="col-12 col-sm-6 col-lg-3"><a class="document-preview-thumbnail ratio ratio-16x9" id="'+id+'" data-document-thumb data-document-size="'+documents[kind].length+'" data-read-preview="'+kind+'" data-read-title="Test '+kind+'" href="/document.'+kind+extra+'"><div data-document-thumb-content aria-hidden="true"></div><span class="document-thumb-fallback" data-document-thumb-fallback>'+kind+'</span></a></div>';
 res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/vendor/bootstrap/bootstrap.min.css"><link rel="stylesheet" href="/assets/app.css"><link rel="stylesheet" href="/assets/suite-ui.css"><script defer src="/assets/suite-ui.js"></script><script defer src="/assets/vendor/bootstrap/bootstrap.bundle.min.js"></script><script type="module" src="/assets/document-reader.mjs"></script><script type="module" src="/assets/document-thumbnails.mjs"></script><script type="module" src="/assets/photo-gallery.mjs"></script><main class="container"><div class="row g-2" data-document-list>'+['pdf','docx','xlsx','xls'].map(kind=>thumb(kind)).join('')+'<div class="col"><a class="document-preview-thumbnail ratio ratio-16x9" id="large" data-document-thumb data-document-size="20000000" data-read-preview="pdf" href="/document.pdf?oversize=1"><div data-document-thumb-content></div><span data-document-thumb-fallback>PDF</span></a></div><div class="col"><a class="document-preview-thumbnail ratio ratio-16x9" id="bad" data-document-thumb data-document-size="8" data-read-preview="pdf" href="/document.bad"><div data-document-thumb-content></div><span data-document-thumb-fallback>PDF</span></a></div></div><section data-documents class="row"><article class="col-6" data-document-id="photo-a"><a id="photo-a" class="document-thumbnail ratio ratio-16x9" data-photo-preview href="/photo-a.png?preview=1"><img src="/photo-a.png" alt="Aufbau A"></a></article><article class="col-6" data-document-id="photo-b"><a id="photo-b" class="document-thumbnail ratio ratio-16x9" data-photo-preview href="/photo-b.png?preview=1"><img src="/photo-b.png" alt="Aufbau B"></a></article></section></main>');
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
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(m.error):p.resolve(m.result);}if(m.method==='Network.requestWillBeSent')network.push(m.params.request.url);if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.text);});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params}));});
  const evaluate=async(expression)=>{const result=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(JSON.stringify(result.exceptionDetails));return result.result.value;};
  const click=async selector=>{
    const point=await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'nearest',behavior:'instant'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height};})()`);
    assert.ok(point.width>0&&point.height>0,'Clicked control is visible: '+selector);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});
  };
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});
  await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});
  for(let i=0;i<100;i++){if(await evaluate(`Boolean(window.bootstrap)&&document.readyState==='complete'`))break;await delay(30);}
  for(let i=0;i<200;i++){if(await evaluate(`document.querySelectorAll('[data-thumb-ready="true"]').length===4`))break;await delay(50);}
  assert.equal(await evaluate(`document.querySelectorAll('[data-thumb-ready="true"]').length`),4,'PDF DOCX XLSX and XLS thumbnails render locally');
  assert.ok(await evaluate(`document.querySelector('#pdf canvas').width>100`),'PDF thumbnail is rendered');
  assert.equal(await evaluate(`document.querySelector('#docx .document-mini-page h1').textContent`),'Aufbauplan','Word thumbnail contains real document content');
  for(const kind of ['xlsx','xls'])assert.ok(await evaluate(`document.querySelector('#${kind} table').textContent.includes('Traverse')`),'Excel thumbnail contains saved cells');
  assert.equal(requests.some(url=>url.includes('oversize=1')),false,'Large files are not automatically fetched for thumbnails');
  await evaluate(`(()=>{const original=document.querySelector('#pdf').parentElement,clone=original.cloneNode(true),link=clone.querySelector('a');link.id='dynamic';delete link.dataset.thumbReady;link.href='/document.pdf?version=2';link.querySelector('[data-document-thumb-content]').replaceChildren();document.querySelector('[data-document-list]').append(clone);})()`);
  for(let i=0;i<100;i++){if(await evaluate(`document.querySelector('#dynamic').dataset.thumbReady==='true'`))break;await delay(50);}
  assert.equal(await evaluate(`document.querySelector('#dynamic').dataset.thumbReady`),'true','New upload/version cards receive thumbnails asynchronously');
  for(let i=0;i<100;i++){if(await evaluate(`document.querySelector('#bad [data-document-thumb-fallback]').textContent==='Vorschau öffnen'`))break;await delay(30);}
  assert.equal(await evaluate(`document.querySelector('#bad [data-document-thumb-fallback]').textContent`),'Vorschau öffnen','Broken thumbnails retain a usable preview link');
  if(process.env.PREVIEW_SCREENSHOT_DIR){await mkdir(process.env.PREVIEW_SCREENSHOT_DIR,{recursive:true});await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});await evaluate(`window.scrollTo({top:0,behavior:'instant'})`);await delay(100);const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(join(process.env.PREVIEW_SCREENSHOT_DIR,'thumbnails.png'),Buffer.from(shot.data,'base64'));}
  for(const width of [1280,390,320]){
   await evaluate(`document.documentElement.dataset.bsTheme='${width===320?'dark':'light'}'`);
   await send('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:width<500});
   for(const kind of ['pdf','docx','xlsx','xls']){
    await click('#'+kind);await delay(600);
    for(let i=0;i<200;i++){const text=await evaluate(`document.querySelector('[data-reader-status]').textContent`);if(kind==='pdf'?text.startsWith('Seite '):kind==='docx'?text.startsWith('Word-Vorschau geladen.'):text.startsWith('Tabelle geladen.'))break;await delay(50);}
    const text=await evaluate(`document.querySelector('[data-reader-status]').textContent`);
    assert.match(text,kind==='pdf'?/^Seite /:kind==='docx'?/^Word-Vorschau geladen\./:/^Tabelle geladen\./,kind+' reader loads: '+text);
    assert.equal(await evaluate(`document.querySelector('.document-reader').getBoundingClientRect().width>=innerWidth-1`),true,'Preview fills mobile / desktop viewport');
    await delay(60);
    assert.equal(await evaluate(`document.querySelector('.document-reader .modal-header')===null`),true,'Preview has no top toolbar');
    assert.equal(await evaluate(`document.querySelector('.document-reader .reading-information')===null && document.querySelector('[data-reader-status]').hidden`),true,'No generic document information is shown');
    if(width===320)assert.equal(await evaluate(`getComputedStyle(document.querySelector('.reading-dock')).backgroundColor`),'rgb(33, 37, 41)','Floating controls follow dark mode');
    const dock=await evaluate(`(()=>{const r=document.querySelector('.reading-dock').getBoundingClientRect();return {center:(r.left+r.right)/2,bottom:r.bottom,width:r.width};})()`);
    assert.ok(Math.abs(dock.center-width/2)<2&&dock.bottom<=800-8&&dock.width<=width-12,'Controls float at the bottom center on '+width+'px');
    assert.ok(await evaluate(`parseFloat(getComputedStyle(document.querySelector('[data-reader-stage]')).paddingBottom)>=document.querySelector('.reading-dock').offsetHeight+16`),'Last document lines can scroll clear of the floating dock');
    if(kind==='pdf'&&process.env.PREVIEW_SCREENSHOT_DIR){await evaluate(`(async()=>{await Promise.all(['chevron-left','chevron-right','dash-lg','plus-lg','arrows-fullscreen','search','download','info-circle-fill'].map(async name=>{const img=new Image();img.src='/assets/vendor/bootstrap-icons/'+name+'.svg';await img.decode();}));})()`);const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(join(process.env.PREVIEW_SCREENSHOT_DIR,'reader-'+width+'.png'),Buffer.from(shot.data,'base64'));}
    if(kind==='pdf'){
      assert.equal(await evaluate(`document.querySelector('[data-pdf-count]').textContent`),'von 2');
      await click('[data-pdf-next]');for(let i=0;i<60;i++){if(await evaluate(`document.querySelector('[data-pdf-page]').value==='2'`))break;await delay(50);}assert.equal(await evaluate(`document.querySelector('[data-pdf-page]').value`),'2');
      await click('[data-pdf-plus]');await delay(200);assert.match(await evaluate(`document.querySelector('[data-reader-status]').textContent`),/125 %/);
      await click('[data-reader-search-toggle]');assert.equal(await evaluate(`document.querySelector('[data-pdf-search]').hidden`),false,'Search expands inside the dock');
      await evaluate(`document.querySelector('[data-pdf-search] input').value='Production';document.querySelector('[data-pdf-search]').requestSubmit()`);for(let i=0;i<60;i++){if(await evaluate(`document.querySelector('[data-reader-status]').textContent.includes('gefunden auf Seite 1')`))break;await delay(50);}await delay(200);assert.match(await evaluate(`document.querySelector('[data-reader-status]').textContent`),/gefunden auf Seite 1/);
      assert.ok(await evaluate(`document.querySelector('[data-reader-stage] canvas').width>100`),'PDF is really rendered');
    }else if(kind==='docx'){
      assert.equal(await evaluate(`document.querySelector('.word-reading-page h1').textContent`),'Aufbauplan');assert.equal(await evaluate(`document.querySelector('.word-reading-page strong').textContent`),'Traversen bereitstellen');assert.equal(await evaluate(`document.querySelector('.word-reading-page td').textContent`),'Rigging');assert.equal(await evaluate(`document.querySelectorAll('.word-reading-page script,.word-reading-page iframe').length`),0);assert.equal(await evaluate(`document.querySelectorAll('.word-reading-page img').length`),1,'Embedded Word images stay local');
    }else{
      assert.ok(await evaluate(`document.querySelector('.reading-sheet').textContent.includes('Traverse')`),'Excel saved values are visible');
      assert.equal(await evaluate(`document.querySelectorAll('.reading-sheet script').length`),0,'Excel text is not interpreted as HTML');
      await evaluate(`(()=>{const select=document.querySelector('[data-sheet-select]');select.value='1';select.dispatchEvent(new Event('change'));})()`);await delay(200);assert.ok(await evaluate(`document.querySelector('.reading-sheet').textContent.includes('Alex')`),'Worksheet switch loads other sheet');
    }
    assert.equal(await evaluate('location.pathname'),'/','Opening preview stays inside app');
    await click('.document-reader .btn-close');await delay(350);assert.equal(await evaluate(`document.querySelector('[data-reader-stage]').children.length`),0,'Closing releases preview contents '+kind+' '+width+' '+JSON.stringify(await evaluate(`({modal:document.querySelector('.document-reader').className,status:document.querySelector('[data-reader-status]').textContent})`))+' '+JSON.stringify(errors));
   }
  }
  await click('#bad');
  for(let i=0;i<60;i++){if(await evaluate(`document.querySelector('.document-reader').classList.contains('show') && getComputedStyle(document.querySelector('.document-reader .modal-dialog')).transform==='none'`))break;await delay(25);}
  for(let i=0;i<100;i++){if(await evaluate(`document.querySelector('[data-reader-status]').classList.contains('alert-danger')`))break;await delay(30);}
  assert.equal(await evaluate(`document.querySelector('[data-reader-status]').hidden`),false,'Broken document shows a compact in-app error in the dock');
  assert.equal(await evaluate(`document.querySelector('[data-reader-status]').classList.contains('alert-danger')`),true);await click('.reading-close');await delay(400);assert.equal(await evaluate(`document.querySelector('.document-reader').classList.contains('show')`),false,'Document preview closes before switching to photos');
  for(const width of [1280,390,320]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:width<500});await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});await evaluate(`document.documentElement.dataset.bsTheme='${width===320?'dark':'light'}'`);
   await click('#photo-a');for(let i=0;i<60;i++){if(await evaluate(`Boolean(document.querySelector('.photo-gallery img')?.naturalWidth)&&!document.querySelector('.photo-gallery img').hidden`))break;await delay(30);}await delay(100);
   assert.equal(await evaluate(`Boolean(document.querySelector('.photo-gallery.show'))`),true,'Photo modal opens: '+JSON.stringify(errors));
   assert.ok(await evaluate(`document.querySelector('.photo-gallery img').naturalWidth>0&&!document.querySelector('.photo-gallery img').hidden`),'Photo contents load');
   assert.equal(await evaluate(`document.querySelector('.photo-gallery .modal-header')===null`),true,'Photos have no top toolbar');
   assert.equal(await evaluate(`document.querySelector('.photo-gallery .reading-information')===null`),true,'Photos have no unnecessary instruction panel');
   const layout=await evaluate(`(()=>{const dock=document.querySelector('.photo-gallery .reading-dock').getBoundingClientRect(),surface=document.querySelector('.photo-gallery-image').getBoundingClientRect();return {center:(dock.left+dock.right)/2,bottom:dock.bottom,width:dock.width,clear:surface.bottom<=dock.top-4,height:surface.height};})()`);
   assert.ok(Math.abs(layout.center-width/2)<2&&layout.bottom<=792&&layout.width<=width-12&&layout.clear&&layout.height>150,'Photo controls float below a usable image at '+width+' '+JSON.stringify(layout));
   if(width===320)assert.equal(await evaluate(`getComputedStyle(document.querySelector('.photo-gallery .reading-dock')).backgroundColor`),'rgb(33, 37, 41)','Photo dock follows dark mode');
   if(width===320){await evaluate(`(()=>{const dock=document.querySelector('.photo-gallery .reading-dock');dock.style.bottom='34px';dock.style.setProperty('padding-bottom','9px','important');})()`);await delay(100);assert.ok(await evaluate(`document.querySelector('.photo-gallery-image').getBoundingClientRect().bottom<=document.querySelector('.photo-gallery .reading-dock').getBoundingClientRect().top-7`),'Photo remains clear of a larger mobile safe-area inset '+await evaluate(`JSON.stringify({surface:document.querySelector('.photo-gallery-image').getBoundingClientRect().bottom,top:document.querySelector('.photo-gallery .reading-dock').getBoundingClientRect().top,bottom:getComputedStyle(document.querySelector('.photo-gallery .reading-dock')).bottom,padding:document.querySelector('.photo-gallery-stage').style.paddingBottom,height:document.querySelector('.photo-gallery .reading-dock').getBoundingClientRect().height})`));}

   await click('[data-gallery-plus]');assert.equal(await evaluate(`document.querySelector('[data-gallery-zoom]').textContent`),'125 %');await click('[data-gallery-minus]');assert.equal(await evaluate(`document.querySelector('[data-gallery-zoom]').textContent`),'100 %');
   const points=await evaluate(`(()=>{const r=document.querySelector('.photo-gallery-image').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,left:r.x+r.width*.2,right:r.x+r.width*.8};})()`);
   await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:points.right,y:points.y,id:1}]});await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:points.left,y:points.y,id:1}]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(50);
   assert.match(await evaluate(`document.querySelector('[data-gallery-caption]').textContent`),/^2 \/ 2/,'Swiping still advances photos');await click('[data-gallery-previous]');assert.match(await evaluate(`document.querySelector('[data-gallery-caption]').textContent`),/^1 \/ 2/);
   const caption=await evaluate(`document.querySelector('[data-gallery-caption]').textContent`);
   await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:points.x-30,y:points.y,id:1},{x:points.x+30,y:points.y,id:2}]});await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:points.x-70,y:points.y,id:1},{x:points.x+70,y:points.y,id:2}]});await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   assert.notEqual(await evaluate(`document.querySelector('[data-gallery-zoom]').textContent`),'100 %','Pinch still zooms photos');assert.equal(await evaluate(`document.querySelector('[data-gallery-caption]').textContent`),caption,'Pinch does not change photos');await click('[data-gallery-reset]');assert.equal(await evaluate(`document.querySelector('[data-gallery-zoom]').textContent`),'100 %');
   assert.equal(await evaluate(`new URL(document.querySelector('[data-gallery-download]').href).searchParams.has('preview')`),false,'Photo download uses the original protected file');await click('[data-gallery-close]');await delay(100);assert.equal(await evaluate(`document.querySelector('.photo-gallery img').hasAttribute('src')`),false,'Closing releases the photo');
  }
  assert.equal(network.some(url=>!url.startsWith(`http://127.0.0.1:${server.address().port}/`)&&!url.startsWith('blob:')&&!url.startsWith('data:')),false,'Reader makes no external network requests');assert.deepEqual(errors,[],'No uncaught reader exceptions');console.log('PASS unified document/photo docks: thumbnails, search, zoom, sheets, photo swipe/pinch, mobile, dark mode and cleanup.');
} finally {clearTimeout(timer);ws?.close();child.kill();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
