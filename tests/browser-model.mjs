import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {triangleGlb,triangle3ds} from './model-fixture.mjs';
import {zipSync,strToU8} from '../public/assets/vendor/fflate/fflate.mjs';
const glb=triangleGlb();
const xml='<GeneralSceneDescription><Scene><AUXData><Symdef uuid="shape"><ChildList><SceneObject><Geometries><Geometry3D fileName="triangle.glb"/></Geometries></SceneObject></ChildList></Symdef></AUXData><Layers><Layer><Matrix>{1,0,0}{0,1,0}{0,0,1}{0,0,1000}</Matrix><ChildList><SceneObject><Matrix>{1,0,0}{0,1,0}{0,0,1}{1000,0,0}</Matrix><Geometries><Symbol symdef="shape"/></Geometries></SceneObject><SceneObject><Matrix>{1,0,0}{0,1,0}{0,0,1}{3000,0,0}</Matrix><Geometries><Symbol symdef="shape"/></Geometries></SceneObject></ChildList></Layer></Layers></Scene></GeneralSceneDescription>';
const mvr=zipSync({'GeneralSceneDescription.xml':strToU8(xml),'triangle.glb':glb});
const position=(x=0,y=0,z=0)=>`{1,0,0,${x}}{0,1,0,${y}}{0,0,1,${z}}{0,0,0,1}`;
const gdtfXml=`<GDTF><FixtureType Name="Test Moving Head"><Models><Model Name="Body" File="body" Length=".4" Width=".3" Height=".2"/><Model Name="Yoke" PrimitiveType="Cube" Length=".2" Width=".3" Height=".4"/><Model Name="Pixel" PrimitiveType="Sphere" Length=".1" Width=".1" Height=".1"/><Model Name="Override" PrimitiveType="Cube" Length=".2" Width=".2" Height=".2"/></Models><Geometries><Geometry Name="Base" Model="Body" Position="${position(.1,.2,.3)}"><Axis Name="Head" Model="Yoke" Position="${position(0,0,-.2)}"/><GeometryReference Name="PixelInstance" Geometry="PixelTemplate" Model="Override" Position="${position(1,0,0)}"/></Geometry><Geometry Name="PixelTemplate" Model="Pixel" Position="${position(999,0,0)}"/></Geometries><DMXModes><DMXMode Name="Standard" Geometry="PixelTemplate"/><DMXMode Name="Extended" Geometry="Base"/></DMXModes></FixtureType></GDTF>`;
const bodyGlb=triangleGlb({},[0,0,0,1,1,0,0,1,1]);
const gdtf=zipSync({'description.xml':strToU8(gdtfXml),'models/gltf/body.glb':bodyGlb});
const fixture=(x,spec='Test.gdtf',mode='Extended')=>`<Fixture name="Fixture ${x}"><Matrix>{1,0,0}{0,1,0}{0,0,1}{${x},0,3000}</Matrix><GDTFSpec>${spec}</GDTFSpec><GDTFMode>${mode}</GDTFMode></Fixture>`;
const scene=children=>`<GeneralSceneDescription><Scene><Layers><Layer><ChildList>${children}</ChildList></Layer></Layers></Scene></GeneralSceneDescription>`;
const fixtureMvr=zipSync({'GeneralSceneDescription.xml':strToU8(scene(fixture(2000)+fixture(4000))),'Test.gdtf':gdtf});
const legacyGdtf=zipSync({'description.xml':strToU8(gdtfXml),'models/3ds/body.3ds':triangle3ds()});
const legacyMvr=zipSync({'GeneralSceneDescription.xml':strToU8(scene(fixture(2000))),'Test.gdtf':legacyGdtf});
const gltfJson=JSON.parse(new TextDecoder().decode(bodyGlb.subarray(20,20+new DataView(bodyGlb.buffer).getUint32(12,true))));gltfJson.buffers[0].uri='body.bin';
const resourceGdtf=zipSync({'description.xml':strToU8(gdtfXml),'models/gltf/body.gltf':strToU8(JSON.stringify(gltfJson)),'models/gltf/body.bin':bodyGlb.slice(-36)});
const resourceMvr=zipSync({'GeneralSceneDescription.xml':strToU8(scene(fixture(2000))),'Test.gdtf':resourceGdtf});
const brokenMvr=zipSync({'GeneralSceneDescription.xml':strToU8(scene(fixture(2000,'Missing.gdtf')+fixture(4000,'Bad.gdtf'))),'Bad.gdtf':strToU8('not a zip')});
const cycleGdtf=zipSync({'description.xml':strToU8(gdtfXml.replace('Geometry="PixelTemplate" Model="Override"','Geometry="Base" Model="Override"')),'models/gltf/body.glb':bodyGlb});
const cyclicMvr=zipSync({'GeneralSceneDescription.xml':strToU8(scene(fixture(2000))),'Test.gdtf':cycleGdtf});
const requested=[];
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');requested.push(url.pathname);
 if(url.pathname.startsWith('/assets/')&&!url.pathname.includes('..')){res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':url.pathname.endsWith('.svg')?'image/svg+xml':'text/javascript');res.end(await readFile(new URL('../public'+url.pathname,import.meta.url)));return;}
 if(url.pathname==='/legacy.mvr'){res.end(legacyMvr);return;}
 if(url.pathname==='/resources.mvr'){res.end(resourceMvr);return;}
 if(url.pathname==='/fixtures.mvr'){res.end(fixtureMvr);return;}
 if(url.pathname==='/broken.mvr'){res.end(brokenMvr);return;}
 if(url.pathname==='/cyclic.mvr'){res.end(cyclicMvr);return;}
 if(url.pathname==='/external.glb'){res.end(triangleGlb({buffers:[{byteLength:36,uri:'https://evil.example/geometry.bin'}]}));return;}
 if(url.pathname==='/model.glb'||url.pathname==='/model.mvr'){res.end(url.pathname.endsWith('glb')?glb:mvr);return;}
 res.setHeader('Content-Security-Policy',"default-src 'self';script-src 'self';style-src 'self';img-src 'self' data: blob:;connect-src 'self' blob:;object-src 'none';base-uri 'none'");
 res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/vendor/bootstrap/bootstrap.min.css"><link rel="stylesheet" href="/assets/app.css"><script defer src="/assets/vendor/bootstrap/bootstrap.bundle.min.js"></script><script type="module" src="/assets/model-viewer.mjs"></script><button data-model-preview data-model-url="/model.glb" data-model-format="glb" data-model-title="Testmodell">GLB</button><button id="gdtf" data-model-preview data-model-url="/fixtures.mvr" data-model-format="mvr">GDTF</button><button id="mvr" data-model-preview data-model-url="/model.mvr" data-model-format="mvr">MVR</button>');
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
  await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});
  for(let i=0;i<100;i++){if(await evaluate(`Boolean(window.bootstrap)&&document.readyState==='complete'`))break;await delay(50);}
  const bounds=await evaluate(`(async()=>{const {loadModel}=await import('/assets/model-loader.mjs');const T=await import('/assets/vendor/three/three.module.js');const b=new Uint8Array(await(await fetch('/model.mvr')).arrayBuffer());const model=await loadModel(b,'mvr');const box=new T.Box3().setFromObject(model.root);const result={min:box.min.toArray(),max:box.max.toArray()};model.dispose();return result;})()`);
  assert.ok(Math.abs(bounds.min[0]-1)<.0001&&Math.abs(bounds.max[0]-4)<.0001,'Symbol instances keep independent nested placements');
  assert.ok(Math.abs(bounds.min[1]-1)<.0001&&Math.abs(bounds.max[1]-2)<.0001,'Millimetres and Z-up convert consistently with GLB metres');
  const fixtures=await evaluate(`(async()=>{const {loadModel}=await import('/assets/model-loader.mjs');const T=await import('/assets/vendor/three/three.module.js');const model=await loadModel(new Uint8Array(await(await fetch('/fixtures.mvr')).arrayBuffer()),'mvr');model.root.updateMatrixWorld(true);const fixtures=[];model.root.traverse(node=>{if(node.name.startsWith('Fixture ')){const head=node.getObjectByName('Head'),pixel=node.getObjectByName('PixelInstance'),body=node.getObjectByName('Body');fixtures.push({head:head.getWorldPosition(new T.Vector3()).toArray(),pixel:pixel.getWorldPosition(new T.Vector3()).toArray(),bodySize:new T.Box3().setFromObject(body).getSize(new T.Vector3()).toArray(),pixelSize:new T.Box3().setFromObject(pixel).getSize(new T.Vector3()).toArray()});}});const result={fixtures,warnings:[...model.warnings]};model.dispose();return result;})()`);
  assert.equal(fixtures.fixtures.length,2,'Repeated GDTF fixtures are instantiated independently');assert.deepEqual(fixtures.warnings,[],'Valid embedded GDTF has no placeholders or warnings');
  for(const [index,fixture] of fixtures.fixtures.entries()){
    const near=(a,b)=>Math.abs(a-b)<.00001;
    assert.ok(near(fixture.head[0],2.1+index*2)&&near(fixture.head[1],3.1),'GDTF part offsets combine with MVR placement and metre units');
    assert.ok(near(fixture.pixel[0],3.1+index*2),'GeometryReference replaces the referenced root position');
    assert.ok(fixture.bodySize.every((value,i)=>near(value,[.4,.2,.3][i])),'GLB models use declared GDTF dimensions in converted axes');
    assert.ok(fixture.pixelSize.every(value=>near(value,.2)),'GeometryReference overrides only the root model');
  }
  for(const file of ['legacy','resources']){
    const result=await evaluate(`(async()=>{const {loadModel}=await import('/assets/model-loader.mjs');const T=await import('/assets/vendor/three/three.module.js');const model=await loadModel(new Uint8Array(await(await fetch('/${file}.mvr')).arrayBuffer()),'mvr');model.root.updateMatrixWorld(true);const body=model.root.getObjectByName('Body');const result={size:body?new T.Box3().setFromObject(body).getSize(new T.Vector3()).toArray():null,warnings:[...model.warnings]};model.dispose();return result;})()`);
    assert.deepEqual(result.warnings,[],'GDTF legacy 3DS / archive-local resources load: '+file);
    assert.ok(result.size?.every((value,i)=>Math.abs(value-[.4,.2,.3][i])<.00001),'GDTF dimensions survive resource loading: '+file);
  }
  for(const file of ['broken','cyclic']){
    const result=await evaluate(`(async()=>{const {loadModel}=await import('/assets/model-loader.mjs');const model=await loadModel(new Uint8Array(await(await fetch('/${file}.mvr')).arrayBuffer()),'mvr');let placeholders=0;model.root.traverse(node=>{if(node.material?.wireframe)placeholders++;});const result={placeholders,warnings:[...model.warnings]};model.dispose();return result;})()`);
    assert.ok(result.placeholders>0&&result.warnings.length>0,'Missing, malformed or cyclic GDTF falls back safely: '+file);
  }
  for(const width of [1280,390,320]){
    await evaluate(`document.documentElement.dataset.bsTheme='${width===320?'dark':'light'}'`);
    await send('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:width<500});
    await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
    for(const selector of ['[data-model-format="glb"]','#mvr','#gdtf']){
      await click(selector);
      for(let i=0;i<150;i++){if(await evaluate(`Boolean(document.querySelector('.model-stage canvas'))`))break;await delay(50);}
      assert.equal(await evaluate(`Boolean(document.querySelector('.model-stage canvas'))`),true,'Real WebGL canvas loads '+selector+' at '+width);
      for(let i=0;i<60;i++){if(await evaluate(`getComputedStyle(document.querySelector('.model-viewer .modal-dialog')).transform==='none'`))break;await delay(25);}
      assert.match(await evaluate(`document.querySelector('[data-model-status]').textContent`),/geladen/);
      assert.equal(await evaluate(`document.querySelector('[data-model-status]').hidden && document.querySelector('.model-viewer .reading-information')===null`),true,'Successful 3D loads show no generic instruction panel');
      const screenshot=async()=>{const clip=await evaluate(`(()=>{const r=document.querySelector('.model-stage canvas').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,scale:1};})()`);return (await send('Page.captureScreenshot',{format:'png',clip})).data;};
      const layout=await evaluate(`(()=>{const dock=document.querySelector('.model-viewer .reading-dock').getBoundingClientRect(),canvas=document.querySelector('.model-stage canvas').getBoundingClientRect();return {center:(dock.left+dock.right)/2,bottom:dock.bottom,width:dock.width,clear:canvas.bottom<=dock.top-4};})()`);
      assert.ok(Math.abs(layout.center-width/2)<2&&layout.bottom<=792&&layout.width<=width-12&&layout.clear,'3D controls float centrally below an unobscured canvas at '+width+' '+JSON.stringify(layout));
      assert.equal(await evaluate(`document.querySelector('.model-viewer .modal-header')===null`),true,'3D preview has no top toolbar');
      if(width===320)assert.equal(await evaluate(`getComputedStyle(document.querySelector('.model-viewer .reading-dock')).backgroundColor`),'rgb(33, 37, 41)','3D dock follows dark mode');
      const initial=await screenshot();await click('[data-model-plus]');await delay(150);assert.notEqual(await screenshot(),initial,'Floating zoom-in control changes the model');await click('[data-model-minus]');await click('[data-model-reset]');await delay(150);
      const before=await screenshot();
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:width/2,y:450,id:1}]});
      await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:width/2+60,y:500,id:1}]});
      await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(150);
      const afterRotate=await screenshot();
      assert.notEqual(afterRotate,before,'One-finger drag changes rendered model');
      await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:width/2-30,y:450,id:1},{x:width/2+30,y:450,id:2}]});
      await send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:width/2-70,y:450,id:1},{x:width/2+70,y:450,id:2}]});
      await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await delay(150);
      assert.notEqual(await screenshot(),afterRotate,'Pinch changes rendered zoom');
      await click('[data-model-reset]');await click('[data-model-fullscreen]');await delay(100);
      assert.equal(await evaluate(`document.querySelector('.modal.show').getBoundingClientRect().width>=innerWidth-1`),true,'Viewer fills screen');
      await click('.model-viewer .btn-close');await delay(350);
      assert.equal(await evaluate(`document.querySelectorAll('.model-stage canvas').length`),0,'Closing releases canvas');
    }
  }
  await evaluate(`document.querySelector('#mvr').dataset.modelUrl='/broken.mvr'`);await click('#mvr');
  for(let i=0;i<100;i++){if(await evaluate(`Boolean(document.querySelector('.model-stage canvas')) && document.querySelector('[data-model-status]').textContent.includes('GDTF')`))break;await delay(50);}
  for(let i=0;i<60;i++){if(await evaluate(`getComputedStyle(document.querySelector('.model-viewer .modal-dialog')).transform==='none'`))break;await delay(25);}
  assert.equal(await evaluate(`document.querySelector('[data-model-status]').hidden`),false,'Actual MVR/GDTF warnings remain visible');
  const warnings=await evaluate(`(()=>{const notice=document.querySelector('[data-model-status]'),dock=document.querySelector('.model-viewer .reading-dock').getBoundingClientRect(),button=document.querySelector('[data-model-plus]').getBoundingClientRect();return {height:notice.getBoundingClientRect().height,scroll:notice.scrollHeight>notice.clientHeight,width:dock.width,buttonY:button.y};})()`);
  assert.ok(warnings.height<=74&&warnings.scroll&&warnings.width<=418,'Long MVR warnings are bounded and scrollable');
  const dockBounds=()=>evaluate(`(()=>{const r=document.querySelector('.model-viewer .reading-dock').getBoundingClientRect(),c=document.querySelector('.model-stage canvas').getBoundingClientRect();return [r.width,r.height,r.y,c.height];})()`);
  const initialBounds=await dockBounds();
  for(const visible of [false,true]){
    await click('[data-model-notices-toggle]');await delay(100);
    assert.equal(await evaluate(`document.querySelector('[data-model-status]').hidden`),!visible);
    assert.equal(await evaluate(`document.querySelector('[data-model-notices-toggle]').getAttribute('aria-expanded')`),String(visible));
    assert.deepEqual(await dockBounds(),initialBounds,'Toggling warnings preserves dock and canvas geometry');
  }
  await evaluate(`document.querySelector('[data-model-notices-toggle]').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
  assert.equal(await evaluate(`document.querySelector('[data-model-status]').hidden && document.querySelector('.model-viewer').classList.contains('show')`),true,'Escape hides warnings without closing the viewer');
  await click('[data-model-notices-toggle]');
  await evaluate(`document.querySelector('[data-model-status]').textContent+=' Weitere Dateihinweise.'.repeat(100)`);await delay(100);
  assert.equal(await evaluate(`document.querySelector('.model-viewer .reading-dock').getBoundingClientRect().width`),warnings.width,'Warnings do not stretch the control bar');
  assert.ok(Math.abs(await evaluate(`document.querySelector('[data-model-plus]').getBoundingClientRect().y`)-warnings.buttonY)<1,'Longer warnings do not move the controls');
  await click('.model-viewer .reading-close');await delay(350);
  assert.equal(await evaluate(`(async()=>{const {loadModel}=await import('/assets/model-loader.mjs');try{await loadModel(new Uint8Array(await(await fetch('/external.glb')).arrayBuffer()),'glb');return false;}catch(error){return error.message.includes('externe');}})()`),true,'External GLB resources are rejected before loading');
  const rejection=await evaluate(`(async()=>{const {loadModel}=await import('/assets/model-loader.mjs');try{await loadModel(new Uint8Array([0,1,2]),'glb');return false;}catch{return true;}})()`);assert.equal(rejection,true,'Malformed models fail safely');
  assert.deepEqual(errors,[],'No uncaught browser errors');
  assert.equal(requested.some(url=>url.includes('evil')),false);
  console.log('PASS GLB / MVR / GDTF: geometry trees, dimensions, references, mode selection, placements, fallbacks and mobile touch / fullscreen.');
} finally {clearTimeout(timer);ws?.close();child.kill();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
