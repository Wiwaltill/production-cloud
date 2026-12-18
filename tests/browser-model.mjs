import {createServer} from 'node:http';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {triangleGlb} from './model-fixture.mjs';
import {zipSync,strToU8} from '../public/assets/vendor/fflate/fflate.mjs';
const glb=triangleGlb();
const xml='<GeneralSceneDescription><Scene><AUXData><Symdef uuid="shape"><ChildList><SceneObject><Geometries><Geometry3D fileName="triangle.glb"/></Geometries></SceneObject></ChildList></Symdef></AUXData><Layers><Layer><Matrix>{1,0,0}{0,1,0}{0,0,1}{0,0,1000}</Matrix><ChildList><SceneObject><Matrix>{1,0,0}{0,1,0}{0,0,1}{1000,0,0}</Matrix><Geometries><Symbol symdef="shape"/></Geometries></SceneObject><SceneObject><Matrix>{1,0,0}{0,1,0}{0,0,1}{3000,0,0}</Matrix><Geometries><Symbol symdef="shape"/></Geometries></SceneObject></ChildList></Layer></Layers></Scene></GeneralSceneDescription>';
const mvr=zipSync({'GeneralSceneDescription.xml':strToU8(xml),'triangle.glb':glb});
const requested=[];
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost');requested.push(url.pathname);
 if(url.pathname.startsWith('/assets/')&&!url.pathname.includes('..')){res.setHeader('Content-Type',url.pathname.endsWith('.css')?'text/css':'text/javascript');res.end(await readFile(new URL('../public'+url.pathname,import.meta.url)));return;}
 if(url.pathname==='/external.glb'){res.end(triangleGlb({buffers:[{byteLength:36,uri:'https://evil.example/geometry.bin'}]}));return;}
 if(url.pathname==='/model.glb'||url.pathname==='/model.mvr'){res.end(url.pathname.endsWith('glb')?glb:mvr);return;}
 res.setHeader('Content-Security-Policy',"default-src 'self';script-src 'self';style-src 'self';img-src 'self' data: blob:;connect-src 'self' blob:;object-src 'none';base-uri 'none'");
 res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/assets/vendor/bootstrap/bootstrap.min.css"><link rel="stylesheet" href="/assets/app.css"><script defer src="/assets/vendor/bootstrap/bootstrap.bundle.min.js"></script><script type="module" src="/assets/model-viewer.mjs"></script><button data-model-preview data-model-url="/model.glb" data-model-format="glb" data-model-title="Testmodell">GLB</button><button id="mvr" data-model-preview data-model-url="/model.mvr" data-model-format="mvr">MVR</button>');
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
  await send('Page.navigate',{url:`http://127.0.0.1:${server.address().port}/`});
  for(let i=0;i<100;i++){if(await evaluate(`Boolean(window.bootstrap)&&document.readyState==='complete'`))break;await delay(50);}
  const bounds=await evaluate(`(async()=>{const {loadModel}=await import('/assets/model-loader.mjs');const T=await import('/assets/vendor/three/three.module.js');const b=new Uint8Array(await(await fetch('/model.mvr')).arrayBuffer());const model=await loadModel(b,'mvr');const box=new T.Box3().setFromObject(model.root);const result={min:box.min.toArray(),max:box.max.toArray()};model.dispose();return result;})()`);
  assert.ok(Math.abs(bounds.min[0]-1)<.0001&&Math.abs(bounds.max[0]-4)<.0001,'Symbol instances keep independent nested placements');
  assert.ok(Math.abs(bounds.min[1]-1)<.0001&&Math.abs(bounds.max[1]-2)<.0001,'Millimetres and Z-up convert consistently with GLB metres');
  for(const width of [1280,390]){
    await send('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:width<500});
    await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
    for(const selector of ['[data-model-format="glb"]','#mvr']){
      await click(selector);
      for(let i=0;i<150;i++){if(await evaluate(`Boolean(document.querySelector('.model-stage canvas'))`))break;await delay(50);}
      assert.equal(await evaluate(`Boolean(document.querySelector('.model-stage canvas'))`),true,'Real WebGL canvas loads '+selector+' at '+width);
      await delay(350);
      assert.match(await evaluate(`document.querySelector('[data-model-status]').textContent`),/geladen/);
      const screenshot=async()=>{const clip=await evaluate(`(()=>{const r=document.querySelector('.model-stage canvas').getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,scale:1};})()`);return (await send('Page.captureScreenshot',{format:'png',clip})).data;};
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
  assert.equal(await evaluate(`(async()=>{const {loadModel}=await import('/assets/model-loader.mjs');try{await loadModel(new Uint8Array(await(await fetch('/external.glb')).arrayBuffer()),'glb');return false;}catch(error){return error.message.includes('externe');}})()`),true,'External GLB resources are rejected before loading');
  const rejection=await evaluate(`(async()=>{const {loadModel}=await import('/assets/model-loader.mjs');try{await loadModel(new Uint8Array([0,1,2]),'glb');return false;}catch{return true;}})()`);assert.equal(rejection,true,'Malformed models fail safely');
  assert.deepEqual(errors,[],'No uncaught browser errors');
  assert.equal(requested.some(url=>url.includes('evil')),false);
  console.log('PASS MVR nested symbols / units, GLB rendering, touch rotate / pinch, fullscreen and disposal on desktop / mobile.');
} finally {clearTimeout(timer);ws?.close();child.kill();await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});}
