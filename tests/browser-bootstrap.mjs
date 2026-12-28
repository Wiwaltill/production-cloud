// Real rendered PHP fixtures, local Bootstrap assets, no instance or external network.
import {createServer} from 'node:http';
import {readFile, writeFile, mkdtemp, rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {deflateSync} from 'node:zlib';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';

const fixtures = resolve(process.argv[2] || '/private/tmp/pc-bootstrap-ui');
const assets = new URL('../public/assets/', import.meta.url);
const pages = ['login','dashboard','archive','production','job','settings','users','account','new','forgot','install','portal-brand','portal-team','portal-profile'];
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
function logoPng(width, height) {
  const crc32 = data => { let crc = 0xffffffff; for (const byte of data) { crc ^= byte; for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); } return (crc ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const name = Buffer.from(type), size = Buffer.alloc(4), crc = Buffer.alloc(4); size.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([name, data]))); return Buffer.concat([size, name, data, crc]); };
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height,4); header[8]=8; header[9]=6;
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',header),chunk('IDAT',deflateSync(Buffer.alloc((width*4+1)*height))),chunk('IEND',Buffer.alloc(0))]);
}
const logos = {wide: logoPng(6000,200), tall: logoPng(200,6000), square: logoPng(2000,2000)};
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/assets/')) {
      const name = url.pathname.slice('/assets/'.length);
      if (name.includes('..')) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, {'Content-Type': name.endsWith('.css') ? 'text/css' : name.endsWith('.svg') ? 'image/svg+xml' : 'text/javascript'});
      if (name==='app.css' && (req.headers.referer || '').includes('css=off')) { res.end('/* Simulated stale/missing application stylesheet */'); return; }
      res.end(await readFile(new URL(name, assets))); return;
    }
    if (url.searchParams.get('page') === 'theme') { res.writeHead(200, {'Content-Type': 'text/css'}); res.end(await readFile(join(fixtures,'theme.css'))); return; }
    if (url.searchParams.get('page')==='logo') { res.writeHead(200, {'Content-Type':'image/png'}); res.end(logos[url.searchParams.get('shape')] || logos.wide); return; }
    if (['download','avatar'].includes(url.searchParams.get('page'))) { res.writeHead(200, {'Content-Type': 'image/png'}); res.end(png); return; }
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
    const point=await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'center',behavior:'instant'});const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height};})()`);
    assert.ok(point.width>0&&point.height>0,'Clicked control is visible: '+selector);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x:point.x,y:point.y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:point.x,y:point.y,button:'left',clickCount:1});
  };
  await send('Page.enable');await send('Runtime.enable');await send('Network.enable');await send('Network.setCacheDisabled',{cacheDisabled:true});
  for(const page of pages){
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/index.php?ui=${page}`});
    for(let i=0;i<100;i++){if(await evaluate(`document.readyState==='complete' && Boolean(document.querySelector('link[href*="bootstrap.min.css"]')?.sheet)`))break;await delay(50);}
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.card')).display`),'flex',page+' uses actual Bootstrap cards');
    assert.equal(await evaluate(`document.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=range]):not(.form-control)').length`),0,page+' inputs use Bootstrap');
    for(const width of [1280,390,320]){
      await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});await delay(30);
      assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'),false,page+' fits '+width+'px');
    }
    if(['dashboard','archive'].includes(page)){
      const rows=await evaluate(`[...document.querySelectorAll('[data-production-list] .production-row')].map(row=>({top:row.getBoundingClientRect().top,height:row.getBoundingClientRect().height,href:row.querySelector('.production-row-title a').getAttribute('href')}))`);
      assert.ok(rows.length>0,'Overview renders linked production rows');
      assert.ok(rows[0].top<600,'First production is reachable without a wall of statistics');
      assert.ok(rows.every(row=>row.height<230&&row.href.includes('page=production')),'Mobile list stays compact and preserves production links');
      assert.equal(await evaluate(`document.querySelectorAll('[data-production-stats] .card').length`),0,'Statistics do not occupy separate cards');
    }
    if(['dashboard','login'].includes(page)){
      for(const width of [1280,320]){
        await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
        if(page==='dashboard'&&width===320){await click('.navbar-toggler');await delay(400);}
        await click('[data-theme-toggle]');
        assert.equal(await evaluate(`document.querySelector('[data-theme-toggle]').getAttribute('aria-expanded')`),'true','Click opens appearance menu at '+width+'px on '+page);
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('.theme-picker .dropdown-menu')).display`),'block','Appearance menu is actually visible');
        await click('.theme-picker [data-theme="dark"]');
        assert.equal(await evaluate('document.documentElement.dataset.bsTheme'),'dark','Visible menu choice switches appearance');
        assert.equal(await evaluate(`document.querySelector('[data-theme-toggle]').getAttribute('aria-expanded')`),'false','Choosing appearance closes the menu');
        await click('[data-theme-toggle]');
        await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
        assert.equal(await evaluate(`document.querySelector('[data-theme-toggle]').getAttribute('aria-expanded')`),'false','Escape closes appearance menu');
      }
    }
    if(page!=='install'){
      const buttonSpacing=await evaluate(`[...document.querySelectorAll('.btn')].flatMap(button=>{const svg=button.querySelector(':scope > svg.icon');const text=[...button.childNodes].find(node=>node.nodeType===3&&node.textContent.trim());if(!svg||!text||!svg.getClientRects().length)return [];const range=document.createRange();range.selectNodeContents(text);const rect=range.getBoundingClientRect();return rect.width?[rect.left-svg.getBoundingClientRect().right]:[];})`);
      assert.ok(buttonSpacing.every(gap=>gap>=7),page+' buttons separate icons and labels');

      assert.equal(await evaluate(`Array.from(document.querySelectorAll('svg')).every(svg=>svg.classList.contains('bi')&&svg.getAttribute('viewBox')==='0 0 16 16'&&svg.getAttribute('fill')==='currentColor'&&!svg.hasAttribute('stroke'))`),true,page+' uses original Bootstrap SVGs throughout');

      const headerColor=await evaluate(`document.querySelector('.pc-header') ? getComputedStyle(document.querySelector('.pc-header')).backgroundColor : null`);
      for(const mode of ['dark','light']){
        await evaluate(`document.querySelector('[data-theme="${mode}"]').click()`);
        assert.equal(await evaluate('document.documentElement.dataset.bsTheme'),mode,page+' selects '+mode);
        assert.equal(await evaluate(`document.querySelector('[data-theme="${mode}"]').getAttribute('aria-pressed')`),'true','Current mode is announced');
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('.card:not(.job-note)')).backgroundColor`),mode==='dark'?'rgb(33, 37, 41)':'rgb(255, 255, 255)',page+' Bootstrap card follows '+mode);
        if(page==='job')assert.equal(await evaluate(`getComputedStyle(document.querySelector('.job-note')).backgroundColor`),mode==='dark'?'rgb(51, 39, 1)':'rgb(255, 243, 205)','Pinned note follows '+mode+' theme');
        if(headerColor)assert.equal(await evaluate(`getComputedStyle(document.querySelector('.pc-header')).backgroundColor`),headerColor,'Header branding survives mode switch');
        for(const width of [1280,390,320]){await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'),false,page+' fits '+mode+' at '+width+'px');}
      }
      await evaluate(`document.querySelector('[data-theme="system"]').click()`);
    }
    if (!['login','forgot','install'].includes(page)) {
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('.pc-header')).position`),'sticky','Crewdispo header stays at the top');
      assert.ok(await evaluate(`document.querySelector('.pc-header .nav-link svg') !== null`),'Header navigation includes icons');
      assert.equal(await evaluate(`document.querySelector('.pc-header a[href*="page=settings"] span').textContent`),'System','Header labels instance settings as System');
      for(const symbol of ['collection','archive','person-gear','gear','box-arrow-right','circle-half','sun','moon-stars'])assert.ok(await evaluate(`Boolean(document.querySelector('.pc-header svg.bi-${symbol}'))`),'Original Bootstrap header icon: '+symbol);

      assert.equal(await evaluate(`document.querySelector('.pc-header button[aria-label="Abmelden"]').form.querySelector('[name=action]').value`),'logout','Header keeps the protected logout form');
      assert.equal(await evaluate(`document.querySelector('.pc-header a[href*="page=account"] span:last-child').textContent`),'Profil','Profile remains directly accessible');
    }

    if(page==='portal-brand'){
      await evaluate(`const source=document.querySelector('[name=portal_logo_source]');source.value='app';source.dispatchEvent(new Event('change',{bubbles:true}));`);
      assert.ok(await evaluate(`document.querySelector('[data-portal-logo-preview]').src.includes('production-cloud.svg')`),'App logo source updates preview');
      await evaluate(`var mode=document.querySelector('[name=portal_colors]');mode.value='local';mode.dispatchEvent(new Event('change',{bubbles:true}));`);
      assert.equal(await evaluate(`document.querySelector('[data-portal-color-fields]').disabled`),false,'Own colors become editable');
      await evaluate(`const input=document.querySelector('[name=header_color]');input.value='#123456';input.dispatchEvent(new Event('input',{bubbles:true}));`);
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-portal-preview]')).backgroundColor`),'rgb(18, 52, 86)','Own header color is previewed');
      await evaluate(`var mode=document.querySelector('[name=portal_colors]');mode.value='off';mode.dispatchEvent(new Event('change',{bubbles:true}));`);
      assert.equal(await evaluate(`document.querySelector('[data-portal-color-fields]').disabled`),true,'Inactive local colors are not submitted');
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-portal-preview]')).backgroundColor`),'rgb(13, 110, 253)','Off uses Bootstrap default colors');
      for(const width of [1280,390,320]){await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});assert.equal(await evaluate('document.documentElement.scrollWidth>innerWidth'),false,'Coupled design fits '+width+'px');}
    }
    if(page==='portal-team'){
      assert.ok(await evaluate(`Boolean(document.querySelector('[name=action][value=portal_role]'))`),'Coupled team offers role controls');
      assert.equal(await evaluate(`document.querySelectorAll('[name=action][value=user_create],[name=action][value=user_update],[name=action][value=user_reset]').length`),0,'Coupled team does not expose local account editing');
      if(await evaluate(`Boolean(document.querySelector('.pc-header button[aria-label="Produktionsportal und Dienste"]'))`)){
        await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
        await click('.pc-header button[aria-label="Produktionsportal und Dienste"]');
        for(const glyph of ['lightning-charge-fill','people-fill','plug-fill','music-note-beamed'])assert.ok(await evaluate(`Boolean(document.querySelector('.pc-header .dropdown-menu.show .bi-${glyph}'))`),'Services popup preserves portal glyph: '+glyph);
        assert.equal(await evaluate(`document.querySelector('.pc-header button[aria-label="Produktionsportal und Dienste"]').closest('.dropdown').querySelectorAll('form,button.dropdown-item,[role=status]').length`),0,'Services menu contains navigation links without refresh controls or diagnostics');
        assert.equal(await evaluate(`[...document.querySelectorAll('.pc-header .dropdown-menu.show a')].every(a=>a.target==='_blank'&&a.rel.includes('noopener')&&a.rel.includes('noreferrer'))`),true,'Portal services open safely in new tabs');
        await evaluate(`(()=>{const link=document.querySelector('.pc-services-menu li:last-child a').cloneNode(true);link.querySelector('span[dir]').textContent='KB Cheatsheets und Anleitungen';const li=document.createElement('li');li.append(link);document.querySelector('.pc-services-menu').append(li);})()`);
        assert.equal(await evaluate(`(()=>{const label=document.querySelector('.pc-services-menu li:last-child span[dir]');const range=document.createRange();range.selectNodeContents(label);return range.getClientRects().length;})()`),1,'Long service name stays on one line on desktop');
        await evaluate(`document.querySelector('.pc-services-menu li:last-child span[dir]').textContent+=' · '+'Additional service information '.repeat(6)+' · '+'LongNavigationWord'.repeat(12)`);
        for(const width of [1280,1200,1024,393,390,320]){
          await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
          await evaluate(`document.querySelector('.navbar-collapse').classList.add('show')`);
          const bounds=await evaluate(`(()=>{const menu=document.querySelector('.pc-services-menu'),r=menu.getBoundingClientRect(),style=getComputedStyle(menu);return {width:r.width,left:r.left,right:r.right,viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,maxWidth:style.maxWidth,translate:style.translate};})()`);
          assert.ok(bounds.width<=width-31&&bounds.left>=0&&bounds.right<=width&&bounds.scrollWidth<=width,'Services menu stays inside '+width+'px viewport: '+JSON.stringify(bounds));
        }
        await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
      }
    }
    if(page==='job'){
      assert.deepEqual(await evaluate(`(()=>{const zone=document.querySelector('[data-compact-upload]'),input=zone.querySelector('input[type=file]'),form=input.form;let submitted=0;const intercept=event=>{if(event.target===form){event.preventDefault();submitted++;}};document.addEventListener('submit',intercept,true);const files=new DataTransfer();files.items.add(new File(['photo'],'photo.jpg',{type:'image/jpeg'}));input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}));zone.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:files}));document.removeEventListener('submit',intercept,true);input.value='';return {submitted,category:form.querySelector('[name=category]').value,visible:input.getBoundingClientRect().height>0,collapsed:zone.tagName==='DETAILS'};})()`),{submitted:2,category:'auto',visible:true,collapsed:false},'Compact picker and file drop each trigger exactly one automatic upload');
    }
    if(['production','job'].includes(page)){
      assert.deepEqual(await evaluate(`(()=>{const section=document.querySelector('[data-document-drop]'),zone=section.querySelector('[data-compact-upload]'),input=zone.querySelector('input[type=file]');let submitted=0;const intercept=event=>{if(event.target===input.form){event.preventDefault();submitted++;}};document.addEventListener('submit',intercept,true);const files=new DataTransfer();files.items.add(new File(['photo'],'whole-card.jpg',{type:'image/jpeg'}));const heading=section.querySelector('h2');heading.dispatchEvent(new DragEvent('dragenter',{bubbles:true,cancelable:true,dataTransfer:files}));const highlighted=section.classList.contains('drag-over');heading.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:files}));section.querySelector('[data-document-list]').dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:files}));zone.dataset.uploading='true';heading.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:files}));delete zone.dataset.uploading;document.removeEventListener('submit',intercept,true);input.value='';return {submitted,highlighted,cleared:!section.classList.contains('drag-over'),bottom:section.querySelector('[data-document-list]').compareDocumentPosition(zone)===Node.DOCUMENT_POSITION_FOLLOWING};})()`),{submitted:2,highlighted:true,cleared:true,bottom:true},'Whole file card accepts exactly one upload per drop and ignores drops while uploading');
    }
    if(page==='job') for(const width of [1280,390,320]){
      await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
      const upload=await evaluate(`(async()=>{const zone=document.querySelector('[data-compact-upload]'),target=zone.querySelector('.upload-drop-target'),input=zone.querySelector('input[type=file]'),feedback=zone.querySelector('[data-upload-feedback]'),native=window.XMLHttpRequest;feedback.hidden=true;const before=target.getBoundingClientRect();let request;window.XMLHttpRequest=class{upload={};open(){}setRequestHeader(){}send(){request=this;}};try{const files=new DataTransfer();files.items.add(new File(['photo'],'photo.jpg',{type:'image/jpeg'}));input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}));request.upload.onprogress({lengthComputable:true,loaded:50,total:100});await new Promise(r=>setTimeout(r,20));const during=target.getBoundingClientRect(),progress=feedback.querySelector('[role=progressbar]'),top=zone.closest('[data-documents]').querySelector('[data-upload-top]');const result={top:!top.hidden&&top.querySelector('[role=progressbar]').getAttribute('aria-valuenow')==='50'&&top.querySelector('[data-upload-top-message]').textContent===feedback.querySelector('[data-upload-message]').textContent&&top.getBoundingClientRect().bottom<=zone.closest('[data-documents]').querySelector('[data-document-list]').getBoundingClientRect().top,inside:target.contains(feedback),visible:!feedback.hidden,percent:progress.getAttribute('aria-valuenow'),stable:before.width===during.width&&before.height===during.height};request.status=400;request.response={message:'Test upload rejected'};request.onload();await new Promise(r=>setTimeout(r,20));result.error=feedback.classList.contains('alert-danger')&&feedback.textContent.includes('Test upload rejected');result.restored=!input.disabled&&!zone.hasAttribute('aria-busy')&&!top.hidden&&top.classList.contains('alert-danger')&&top.textContent.includes('Test upload rejected')&&getComputedStyle(top.querySelector('[data-upload-top-progress]').parentElement).display==='none';return result;}finally{window.XMLHttpRequest=native;}})()`);
      assert.deepEqual(upload,{top:true,inside:true,visible:true,percent:'50',stable:true,error:true,restored:true},'Upload progress and errors stay inside unchanged drop target at '+width+'px');
    }
    if(page==='job'){
      const reset=await evaluate(`(async()=>{const zone=document.querySelector('[data-compact-upload]'),input=zone.querySelector('input[type=file]'),feedback=zone.querySelector('[data-upload-feedback]'),native=window.XMLHttpRequest;let request;const wait=ms=>new Promise(r=>setTimeout(r,ms));window.XMLHttpRequest=class{upload={};open(){}setRequestHeader(){}send(){request=this;}};const start=()=>{const files=new DataTransfer();files.items.add(new File(['photo'],'photo.jpg',{type:'image/jpeg'}));input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}));};const finish=async()=>{request.status=200;request.response={ok:true,documents:[],count:Number(zone.closest('[data-documents]').querySelector('[data-document-count]').textContent),message:'Upload saved'};request.onload();await wait(20);};try{start();await finish();const top=zone.closest('[data-documents]').querySelector('[data-upload-top]');const shown=!feedback.hidden&&feedback.textContent.includes('Upload saved')&&!top.hidden&&top.classList.contains('alert-success')&&top.textContent.includes('Upload saved');await wait(3150);const hidden=feedback.hidden&&top.hidden;start();await finish();start();await wait(3150);const pending=!feedback.hidden&&zone.getAttribute('aria-busy')==='true'&&!top.hidden&&top.classList.contains('alert-info')&&getComputedStyle(top.querySelector('[data-upload-top-progress]').parentElement).display==='flex';request.status=400;request.response={message:'Upload failed'};request.onload();await wait(3150);return {shown,hidden,pending,error:!feedback.hidden&&feedback.classList.contains('alert-danger')&&!top.hidden&&top.classList.contains('alert-danger')&&top.textContent.includes('Upload failed')};}finally{window.XMLHttpRequest=native;}})()`);
      assert.deepEqual(reset,{shown:true,hidden:true,pending:true,error:true},'Success clears after three seconds; new uploads and errors remain visible');
    }
    if(page==='job'){
      await evaluate(`(async()=>{const zone=document.querySelector('[data-compact-upload]'),input=zone.querySelector('input[type=file]'),section=zone.closest('[data-documents]');window.uploadCancelTest={native:window.XMLHttpRequest,requests:[]};window.XMLHttpRequest=class{upload={};constructor(){uploadCancelTest.requests.push(this);}open(){}setRequestHeader(){}send(){}abort(){this.aborted=true;this.onabort();}};const files=new DataTransfer();for(let i=0;i<3;i++)files.items.add(new File(['photo'],'cancel-'+i+'.jpg',{type:'image/jpeg'}));input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}));const first=uploadCancelTest.requests[0];first.status=200;first.response={ok:true,count:Number(section.querySelector('[data-document-count]').textContent)+1,documents:[{id:999,html:'<article class="document col-12" data-document-id="999">Confirmed upload</article>'}],message:'Saved'};first.onload();await new Promise(r=>setTimeout(r,20));})()`);
      await click('[data-upload-top-cancel]');await delay(50);
      assert.deepEqual(await evaluate(`(()=>{const section=document.querySelector('[data-documents]'),cancel=section.querySelector('[data-upload-cancel]');window.XMLHttpRequest=uploadCancelTest.native;return {requests:uploadCancelTest.requests.length,aborted:uploadCancelTest.requests[1].aborted,saved:Boolean(section.querySelector('[data-document-id="999"]')),stopped:!section.hasAttribute('data-uploading')&&!section.querySelector('input[type=file]').disabled,hidden:cancel.hidden,message:section.querySelector('[data-upload-message]').textContent.includes('1 von 3 Dateien bestätigt.')};})()`),{requests:2,aborted:true,saved:true,stopped:true,hidden:true,message:true},'Clicking cancel aborts the current upload and preserves the already confirmed card');
    }
    if(['new','production'].includes(page)){
      assert.deepEqual(await evaluate(`(()=>{const customer=document.querySelector('input[name=customer]'),contact=document.querySelector('input[name=contact]');return {customers:customer.getAttribute('role')==='combobox'&&document.querySelector('#production-customers').options.length>0,contacts:contact.getAttribute('role')==='combobox'&&document.querySelector('#production-contacts').options.length>0};})()`),{customers:true,contacts:true},'Saved customer and contact suggestions are linked to editable production fields');
    }
    if(page==='new'){
      await click('[name=customer]');
      const history=await evaluate(`(()=>{const customer=document.querySelector('[name=customer]'),contact=document.querySelector('[name=contact]'),source=document.querySelector('#production-contacts');for(const [name,client] of [['Alex Contact','Example Client'],['Other Contact','Other Client']]){const option=new Option(name,name);option.dataset.customer=client;source.append(option);}customer.value='  EXAMPLE CLIENT ';contact.value='';contact.focus();const menu=document.querySelector('[data-history-field=contact] [data-history-menu]');const filtered=menu.textContent==='Alex Contact'&&!menu.hidden;contact.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));contact.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));const chosen=contact.value==='Alex Contact'&&menu.hidden;customer.focus();customer.value='Other Client';customer.dispatchEvent(new Event('input',{bubbles:true}));const kept=contact.value==='Alex Contact';contact.value='';contact.focus();const changed=menu.textContent==='Other Contact';customer.focus();customer.value='';contact.focus();const empty=menu.hidden;customer.focus();customer.value='Unlisted Client';contact.focus();const unknown=menu.hidden;contact.value='Free contact';customer.value='';contact.blur();return {filtered,chosen,kept,changed,empty,unknown};})()`);
      assert.deepEqual(history,{filtered:true,chosen:true,kept:true,changed:true,empty:true,unknown:true},'Contacts follow the exact customer; free text and drafts remain intact');
      for(const width of [1280,390,320]){await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});await evaluate(`(()=>{const field=document.querySelector('[name=customer]');field.value='';field.focus();field.click();})()`);assert.ok(await evaluate(`(()=>{const menu=document.querySelector('[data-history-field=customer] [data-history-menu]'),r=menu.getBoundingClientRect();return !menu.hidden&&r.left>=0&&r.right<=innerWidth&&getComputedStyle(menu).position==='absolute'&&document.documentElement.scrollWidth<=innerWidth;})()`),'Bootstrap suggestion menu fits '+width+'px');for(const mode of ['light','dark']){await evaluate(`document.querySelector('[data-theme="${mode}"]').click();document.querySelector('[name=customer]').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));`);assert.ok(await evaluate(`(()=>{const active=document.querySelector('[data-history-field=customer] .dropdown-item.active'),button=document.querySelector('.btn-primary'),a=getComputedStyle(active),b=getComputedStyle(button);return a.backgroundColor===b.backgroundColor&&a.color===b.color;})()`),'Active suggestions use brand colors with readable text in '+mode+' mode at '+width+'px');
        assert.ok(await evaluate(`(()=>{const button=getComputedStyle(document.querySelector('.btn-primary')),ring=button.backgroundColor.replace('rgb(', 'rgba(').replace(')', ', 0.25)');return (async()=>{for(const name of ['customer','start_date','status']){const input=document.querySelector('[name='+name+']');input.focus();await new Promise(resolve=>setTimeout(resolve,200));const style=getComputedStyle(input);if(style.borderColor!==button.backgroundColor||!style.boxShadow.includes(ring))return false;}return true;})();})()`),'Text, date and select focus use brand border and halo in '+mode+' at '+width+'px');
        const hoverPoint=await evaluate(`(()=>{const input=document.querySelector('[name=customer]');input.focus();input.dispatchEvent(new Event('input',{bubbles:true}));const option=document.querySelector('[data-history-field=customer] .dropdown-item');option.scrollIntoView({block:'center',behavior:'instant'});const r=option.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);await send('Input.dispatchMouseEvent',{type:'mouseMoved',...hoverPoint});
        assert.ok(await evaluate(`(()=>{const option=document.querySelector('[data-history-field=customer] .dropdown-item:hover'),button=getComputedStyle(document.querySelector('.btn-primary')),reference=document.createElement('span');reference.style.backgroundColor=button.getPropertyValue('--bs-btn-hover-bg');reference.style.color=button.getPropertyValue('--bs-btn-hover-color');document.body.append(reference);const expected=getComputedStyle(reference),actual=option&&getComputedStyle(option),ok=actual&&actual.backgroundColor===expected.backgroundColor&&actual.color===expected.color;reference.remove();return Boolean(ok);})()`),'Suggestion hover uses branded background and readable text in '+mode+' at '+width+'px');
      }if(process.env.UI_SCREENSHOTS&&width===390){const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(join(fixtures,'history-suggestions.png'),Buffer.from(shot.data,'base64'));}await evaluate(`document.activeElement.blur()`);}
    }
    if(page==='portal-profile')assert.equal(await evaluate(`document.querySelectorAll('#content form').length`),0,'Coupled profile is entirely read-only');
    if(page==='settings'){
      await send('Emulation.setDeviceMetricsOverride',{width:1600,height:1000,deviceScaleFactor:1,mobile:false});
      assert.equal(await evaluate(`Math.round(document.querySelector('.pc-header > div').getBoundingClientRect().width)`),1440,'Header matches Crewdispo 1440px width');
      assert.equal(await evaluate(`Math.round(document.querySelector('#content').getBoundingClientRect().width)`),960,'Settings match Crewdispo 960px centered content');
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('.navbar-brand')).fontWeight`),'750','Header title matches Crewdispo font weight');
      for(const width of [1600,1280,390,320]){
        await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
        const panels=await evaluate(`[...document.querySelectorAll('.pc-settings > .card')].map(card=>{const r=card.getBoundingClientRect(),p=card.parentElement.getBoundingClientRect(),css=getComputedStyle(card);return {aligned:Math.abs(r.left-p.left)<1&&Math.abs(r.width-p.width)<1,border:css.borderTopWidth,radius:css.borderTopLeftRadius,shadow:css.boxShadow};})`);
        assert.equal(panels.length,6,'All six settings panels are covered');
        for(const panel of panels){assert.ok(panel.aligned,'Settings panels have identical full widths at '+width+'px');assert.equal(panel.border,'0px');assert.equal(panel.radius,'16px');assert.notEqual(panel.shadow,'none');}
      }
      await send('Emulation.setDeviceMetricsOverride',{width:1600,height:1000,deviceScaleFactor:1,mobile:false});

      assert.ok(await evaluate(`(()=>{const r=document.querySelector('#content').getBoundingClientRect();return Math.abs(r.left-(document.documentElement.clientWidth-r.width)/2)<1;})()`),'Settings stay centered within usable viewport, including scrollbar');
      await evaluate(`const form=document.querySelector('[data-brand-form]');for(const [key,value] of Object.entries({accent:'#F3941E',header_color:'#213D4C',company_name:'Musterfirma',app_name:'Tour Cloud'})){form.elements[key].value=value;form.elements[key].dispatchEvent(new Event('input',{bubbles:true}));}`);
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-brand-preview]')).backgroundColor`),'rgb(33, 61, 76)','Header preview uses independent color');
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-brand-preview]')).color`),'rgb(255, 255, 255)','Preview selects readable header text');
      assert.equal(await evaluate(`document.querySelector('[data-brand-preview-title]').textContent`),'Musterfirma · Tour Cloud','Preview keeps company and app names separate');
      await evaluate(`document.querySelector('[data-brand-color]:last-child [data-color-swatch="#FFFFFF"]').click()`);
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-brand-preview]')).color`),'rgb(17, 17, 17)','Bright swatch switches to dark text');
      await evaluate(`document.querySelector('[data-brand-color]:last-child [data-color-reset]').click()`);
      assert.equal(await evaluate(`document.querySelector('[name=header_color]').value`),'#0D6EFD','Reset restores Bootstrap blue');
      assert.equal(await evaluate(`document.querySelector('[name=accent]').value`),'#F3941E','Header reset leaves primary untouched');
      await evaluate(`const picker=document.querySelector('[data-brand-color]:last-child');picker.querySelector('details').open=true;const hue=picker.querySelector('[data-color-channel=h]');hue.value=120;hue.dispatchEvent(new Event('input',{bubbles:true}));`);
      assert.notEqual(await evaluate(`document.querySelector('[name=header_color]').value`),'#0D6EFD','HSL slider updates submitted hex color');
      assert.ok(await evaluate(`document.querySelector('[data-color-contrast]').textContent.includes('Links auf Weiß')`),'Contrast hints accompany primary color');
      assert.ok(await evaluate(`Boolean(document.querySelector('[data-color-contrast] .bi-exclamation-triangle-fill'))`),'Contrast warning uses Bootstrap icon');
      assert.ok(await evaluate(`Boolean(document.querySelector('[data-color-reset] .bi-arrow-counterclockwise'))`),'Reset uses Bootstrap icon');
      await evaluate(`(async()=>{for(const name of ['chevron-left','chevron-right','check-lg','exclamation-triangle-fill']){const img=new Image();img.src='/assets/vendor/bootstrap-icons/'+name+'.svg';await img.decode();}})()`);

      for(const width of [390,320]){await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'),false,'Open color picker fits '+width+'px');}
    }
    if(['production','job'].includes(page)){
      await click('[data-note-open="new"]');
      assert.equal(await evaluate(`document.querySelector('[data-note-new]').hidden`),false,'New note opens inline in the grid');
      assert.equal(await evaluate(`document.querySelector('[data-note-new]').querySelectorAll('details').length`),0,'New note has no nested disclosure');
      await evaluate(`window.confirm=window.alert=()=>{throw Error('Unexpected native popup')}`);await click('[data-note-new] [data-note-discard]');
      await click('[data-app-confirm-accept]');await delay(60);
      assert.equal(await evaluate(`document.querySelector('[data-note-new]').hidden`),true,'Discard hides the unsaved note');
      if(await evaluate(`Boolean(document.querySelector('[data-note-id] [data-note-field="body"]'))`)){
        assert.ok(await evaluate(`(()=>{const title=document.querySelector('[data-note-title]'),actions=document.querySelector('.note-actions');return parseFloat(getComputedStyle(title).fontSize)>=20 && title.getBoundingClientRect().top<=actions.getBoundingClientRect().top;})()`),'Large note title sits at the top');
        await click('[data-note-title]');assert.equal(await evaluate(`document.activeElement===document.querySelector('[data-note-title]')`),true,'Title is directly editable');
        await click('article[data-note-id] [data-note-field="body"]');assert.equal(await evaluate(`document.activeElement===document.querySelector('article [data-note-field="body"]')`),true,'Note text is directly editable');
        assert.equal(await evaluate(`document.querySelectorAll('[data-note-card] textarea,[data-note-card] input:not([type="hidden"])').length`),0,'Notes contain no separate text fields');
        assert.equal(await evaluate(`document.querySelectorAll('[data-note-edit]').length===0 && Boolean(document.querySelector('.note-actions [data-confirm] .bi-trash-fill'))`),true,'Only the color picker and delete icon remain on the right');
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-note-color-form]').parentElement).display`),'none','Palette starts hidden');
        await click('[data-note-palette]');assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-note-color-form]').parentElement).display`),'block','Palette opens from a compact button');
        await click('[data-note-palette]');
      }
    }
    if(page==='production'){
      assert.equal(await evaluate(`document.querySelector('.production-workspace > div > details').open`),false,'Production details start collapsed');
      assert.equal(await evaluate(`document.querySelector('.production-management').open`),false,'Production management starts collapsed');
      assert.equal(await evaluate(`document.querySelector('.production-job-create').open`),false,'Job creation does not fill the overview when jobs exist');
      assert.ok(await evaluate(`document.querySelector('[data-documents]').getBoundingClientRect().bottom <= document.querySelector('[data-production-details]').getBoundingClientRect().top`),'Production files appear before production details');
      assert.ok(await evaluate(`document.querySelector('[data-production-content]').getBoundingClientRect().bottom <= document.querySelector('.production-workspace > aside').getBoundingClientRect().top`),'Mobile files and details precede the expanded job management');
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('[data-job-tabs]').parentElement).display`),'block','Mobile job navigation remains available above the files');
      await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
      assert.ok(await evaluate(`(()=>{const side=document.querySelector('.production-workspace > aside').getBoundingClientRect(),main=document.querySelector('[data-production-content]').getBoundingClientRect();return side.right<=main.left && Math.abs(side.top-main.top)<2 && side.width<main.width/2;})()`),'Desktop jobs form a narrow left sidebar beside the main content');
      for(const width of [320,393,768,1024,1200,1280,1440]){
        await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<768});
        for(const theme of ['light','dark']){
          await evaluate(`document.documentElement.dataset.bsTheme='${theme}'`);
          assert.ok(await evaluate(`(()=>{const tabs=document.querySelector('[data-job-tabs]'),rect=tabs.getBoundingClientRect(),workspace=document.querySelector('.production-workspace').getBoundingClientRect();return rect.height>0 && rect.width>0 && rect.bottom<=workspace.top && rect.left>=0 && rect.right<=document.documentElement.clientWidth+1;})()`),'Production tabs remain visible above content at '+width+'px in '+theme);
          assert.ok(await evaluate(`document.documentElement.scrollWidth<=document.documentElement.clientWidth+1`),'Production tabs do not widen the page at '+width+'px');
        }
      }
      assert.equal(await evaluate(`document.querySelector('[data-job-tabs] [aria-current="page"]').textContent`),'Übersicht','Production overview retains the selected overview tab');
      assert.ok(await evaluate(`document.querySelector('[data-job-tabs] a[href*="job="]')?.href.includes('page=production')`),'Top tabs link directly to the production subjobs');
      await send('Emulation.setDeviceMetricsOverride',{width:390,height:1000,deviceScaleFactor:1,mobile:false});
      await evaluate(`window.dispatchEvent(new Event('beforeprint'))`);
      assert.equal(await evaluate(`document.querySelector('.production-workspace > div > details').open`),true,'Print includes collapsed production notes');
      await evaluate(`window.dispatchEvent(new Event('afterprint'))`);
      assert.equal(await evaluate(`document.querySelector('.production-workspace > div > details').open`),false,'Print restores compact production view');
    }
    if(page==='production')assert.ok(await evaluate(`Boolean(document.querySelector('[data-production-archive] .bi-archive-fill'))`),'Content keeps the filled archive icon');
    if(['production','job','dashboard','archive'].includes(page)){
      const links=await evaluate(`[...document.querySelectorAll('.production-location-link')].map(link=>{link.scrollIntoView({block:'center',behavior:'instant'});const url=new URL(link.href),r=link.getBoundingClientRect();return {origin:url.origin,path:url.pathname,api:url.searchParams.get('api'),destination:url.searchParams.get('destination'),navigate:url.searchParams.get('dir_action'),label:link.textContent.trim(),target:link.target,rel:link.rel,clickable:document.elementFromPoint(r.left+Math.min(r.width/2,20),r.top+Math.min(r.height/2,8))?.closest('a')===link};})`);
      assert.ok(links.length>0,'Saved venues expose a Maps route');
      for(const link of links){assert.equal(link.origin,'https://www.google.com');assert.equal(link.path,'/maps/dir/');assert.equal(link.api,'1');assert.equal(link.navigate,'navigate');assert.equal(link.destination,link.label);assert.equal(link.target,'_blank');assert.ok(link.rel.includes('noopener'));assert.ok(link.clickable,'Map link remains clickable above production row link: '+JSON.stringify(link));}
      assert.equal(await evaluate(`document.querySelectorAll('a a').length`),0,'Production and navigation links are separate anchors');
    }
    if(['production','job','dashboard'].includes(page)){
      const spacing=await evaluate(`[...document.querySelectorAll('.production-meta-item')].map(item=>{const icon=item.querySelector('svg').getBoundingClientRect(),text=item.querySelector('span').getBoundingClientRect();return text.left-icon.right;})`);
      assert.ok(spacing.length>=2,'Production metadata includes date and location');
      assert.ok(spacing.every(gap=>gap>=7),'Metadata text has a clear gap after each icon');
    }
    if(page==='job'){
      assert.equal(await evaluate(`document.querySelectorAll('.job-workspace aside > details[open]').length`),0,'Editing and materials start compact');
      assert.ok(await evaluate(`document.querySelector('[data-job-summary] .job-note')?.getBoundingClientRect().top < document.querySelector('.job-workspace').getBoundingClientRect().top`),'Saved notes stay pinned above files and details');
      await evaluate(`document.querySelector('[href="#job-materials"]').click()`);
      assert.equal(await evaluate(`document.querySelector('#job-materials').open`),true,'Mobile material shortcut opens the requested panel without reloading');
      await evaluate(`document.querySelector('#job-materials').open=false;window.scrollTo(0,0)`);
      assert.ok(await evaluate(`document.querySelector('[data-documents]').getBoundingClientRect().top-document.querySelector('.job-workspace').getBoundingClientRect().top < 80`),'Files are reachable without scrolling through notes or materials on mobile');
      await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});
      assert.ok(await evaluate(`Math.abs(document.querySelector('[data-documents]').getBoundingClientRect().top-document.querySelector('.job-workspace aside').getBoundingClientRect().top)<2`),'Desktop files and details align side by side');
      await evaluate(`window.dispatchEvent(new Event('beforeprint'))`);
      assert.equal(await evaluate(`document.querySelectorAll('.job-workspace aside > details:not([open])').length`),0,'Printing includes collapsed notes and materials');
      await evaluate(`window.dispatchEvent(new Event('afterprint'))`);
      assert.equal(await evaluate(`document.querySelectorAll('.job-workspace aside > details[open]').length`),0,'Printing restores collapsed view');
      await send('Emulation.setDeviceMetricsOverride',{width:320,height:1000,deviceScaleFactor:1,mobile:false});
    }
    if(page==='job'){
      await evaluate(`document.querySelector('.navbar-toggler').click()`);await delay(400);
      assert.equal(await evaluate(`document.querySelector('#mainNavbar').classList.contains('show')`),true,'Mobile Bootstrap navigation opens');
      await evaluate(`document.querySelector('.navbar-toggler').click()`);await delay(400);
      await evaluate(`document.querySelector('[data-photo-preview]').click()`);await delay(100);
      assert.equal(await evaluate(`document.querySelector('.photo-gallery').classList.contains('show')`),true,'Bootstrap photo modal opens');
      assert.ok(await evaluate(`document.querySelector('.photo-gallery-image').getBoundingClientRect().height > 100`),'Photo modal has a usable image surface');
      assert.equal(await evaluate(`document.querySelector('.photo-gallery .modal-header')===null && Boolean(document.querySelector('.photo-gallery .reading-dock [data-gallery-next]'))`),true,'Photo navigation uses the common floating dock');

      assert.ok(await evaluate(`document.querySelector('[data-gallery-next] .bi-chevron-right')!==null && getComputedStyle(document.querySelector('[data-gallery-next] .pc-symbol')).maskImage.includes('bootstrap-icons/chevron-right.svg')`),'Gallery arrows use Bootstrap icon assets');
      const first=await evaluate(`document.querySelector('[data-gallery-caption]').textContent`);
      await evaluate(`document.querySelector('[data-gallery-next]').click()`);
      assert.notEqual(await evaluate(`document.querySelector('[data-gallery-caption]').textContent`),first,'Photo navigation remains functional');
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await delay(100);
      assert.equal(await evaluate(`document.querySelector('.photo-gallery').classList.contains('show')`),false,'Escape closes Bootstrap modal');
      // A late-added thumbnail uses the same delegated gallery listener.
      await evaluate(`const card=document.querySelector('[data-document-id] .document-thumbnail[data-photo-preview]')?.closest('article'); if(card){const clone=card.cloneNode(true);clone.dataset.documentId='9999';document.querySelector('[data-document-list]').append(clone);clone.querySelector('[data-photo-preview]').click();}`);
      assert.equal(await evaluate(`document.querySelector('.photo-gallery').classList.contains('show')`),true,'Dynamically inserted photos open the Bootstrap modal');
      await evaluate(`document.querySelector('[data-gallery-close]').click()`);await delay(100);
    }
    if(process.env.UI_SCREENSHOTS){await send('Emulation.setDeviceMetricsOverride',{width:1280,height:1000,deviceScaleFactor:1,mobile:false});const shot=await send('Page.captureScreenshot',{format:'png'});await writeFile(join(fixtures,page+'.png'),Buffer.from(shot.data,'base64'));}
    console.log('PASS Bootstrap browser: '+page+' at desktop / 390px / 320px');
  }
  const reloadReady=async()=>{
    const origin=await evaluate('performance.timeOrigin');await send('Page.reload');
    for(let i=0;i<100;i++){if(await evaluate(`performance.timeOrigin!==${origin} && document.readyState==='complete' && Boolean(document.querySelector('[data-theme-toggle]'))`))return;await delay(50);}
    throw Error('Reloaded theme page did not become ready');
  };
  await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/index.php?ui=dashboard`});
  for(let i=0;i<100;i++){if(await evaluate(`document.readyState==='complete' && Boolean(document.querySelector('[data-theme-toggle]'))`))break;await delay(50);}
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});await delay(80);
  assert.equal(await evaluate('document.documentElement.dataset.bsTheme'),'dark','System mode tracks dark preference');
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]});await delay(80);
  assert.equal(await evaluate('document.documentElement.dataset.bsTheme'),'light','System mode tracks live light preference');
  await evaluate(`document.querySelector('[data-theme="dark"]').click()`);
  await reloadReady();
  assert.equal(await evaluate('document.documentElement.dataset.bsTheme'),'dark','Explicit mode persists across reload despite light system setting');
  await evaluate(`localStorage.setItem('production-cloud-theme','invalid')`);await reloadReady();
  assert.equal(await evaluate('document.documentElement.dataset.bsTheme'),'light','Invalid stored preference falls back to system');
  const blockedStorage=await send('Page.addScriptToEvaluateOnNewDocument',{source:`Storage.prototype.getItem=()=>{throw new Error('Storage disabled')};Storage.prototype.setItem=()=>{throw new Error('Storage disabled')};`});
  await reloadReady();
  await evaluate(`document.querySelector('[data-theme="dark"]').click()`);
  assert.equal(await evaluate('document.documentElement.dataset.bsTheme'),'dark','Blocked storage still allows switching mode');
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:blockedStorage.identifier});
  console.log('PASS themes: live system changes, saved choice, invalid preference and blocked storage');
  for (const css of ['on','off']) {
    await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/index.php?ui=settings&css=${css}`});
    for(let i=0;i<100;i++){if(await evaluate(`document.readyState==='complete' && Boolean(document.querySelector('.logo-preview'))`))break;await delay(50);}
    if (css==='off') assert.equal(await evaluate(`document.querySelector('link[href*="/app.css"]').sheet.cssRules.length`),0,'Missing app stylesheet is actually simulated');
    for (const width of [1280,390,320]) for (const shape of ['wide','tall','square']) {
      await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
      const dimensions=await evaluate(`(async()=>{const imgs=[...document.querySelectorAll('.suite-company-logo,.logo-preview')];for(const img of imgs){img.src='/index.php?page=logo&shape=${shape}';await img.decode();}return imgs.map(img=>{const r=img.getBoundingClientRect(),p=img.parentElement.getBoundingClientRect();return {logo:img.classList.contains('suite-company-logo'),width:r.width,height:r.height,naturalWidth:img.naturalWidth,naturalHeight:img.naturalHeight,contained:r.left>=p.left-1&&r.right<=p.right+1};});})()`);
      assert.equal(dimensions.length,2,'Navbar and settings both show a real logo');
      assert.equal(await evaluate(`document.querySelectorAll('.navbar-brand .suite-company-logo,.navbar-brand .suite-app-logo').length`),2,'Header keeps separate company and application logos');
      assert.equal(await evaluate(`getComputedStyle(document.querySelector('.suite-company-name')).display==='none'`),width<768,'Only the company text is hidden on mobile');

      for(const img of dimensions){assert.ok(img.naturalWidth>1000||img.naturalHeight>1000,'Giant source logo is decoded');assert.ok(img.width<=(img.logo?120:256)+1,'Logo width bounded: '+JSON.stringify(img));assert.ok(img.height<=(img.logo?36:112)+1,'Logo height bounded');assert.equal(img.contained,true,'Logo stays inside its container');}
      const overflow=await evaluate(`(()=>{if(document.documentElement.scrollWidth<=innerWidth)return [];return [...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();return r.width&&r.right>innerWidth+1;}).slice(0,8).map(el=>({tag:el.tagName,classes:el.className,text:el.textContent.slice(0,70),right:el.getBoundingClientRect().right}));})()`);
      assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'),false,`Large ${shape} logo fits ${width}px with app CSS ${css}: ${JSON.stringify(overflow)}`);
      if(width<1200){
        assert.equal(await evaluate(`(()=>{const brand=document.querySelector('.navbar-brand').getBoundingClientRect(),toggle=document.querySelector('.navbar-toggler').getBoundingClientRect();return brand.right<=toggle.left+1&&Math.abs((brand.top+brand.height/2)-(toggle.top+toggle.height/2))<2&&toggle.right<=innerWidth;})()`),true,'Mobile title and navigation button share a row without overlap with app CSS '+css);
      }
    }
    console.log('PASS oversized logo shapes at desktop / 390px / 320px with application CSS '+css);
  }
  assert.deepEqual(errors,[],'No browser runtime exceptions');
} finally {clearTimeout(timer);ws?.close();child.kill();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
