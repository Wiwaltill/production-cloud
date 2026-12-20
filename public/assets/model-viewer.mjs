import {previewIcon,previewClose,observePreviewDock} from './floating-preview.mjs?v=e2845302d13b';
import {formEndpoint} from './form-tools.mjs';
import {applyUploadedDocuments} from './upload-tools.mjs';
let modal, current, generation=0, abort, dismissedMessage='';
function panel() {
  if(modal) return modal;
  modal=document.createElement('div');modal.className='modal fade model-viewer';modal.tabIndex=-1;modal.setAttribute('aria-labelledby','model-viewer-title');
  modal.innerHTML=`<div class="modal-dialog modal-fullscreen"><div class="modal-content">${previewClose()}<div class="modal-body p-0 d-flex flex-column overflow-hidden" data-model-body><div class="model-stage flex-grow-1 position-relative" aria-label="Interaktives 3D-Modell"></div></div><div class="reading-dock border bg-body rounded-4 shadow p-2" role="region" aria-label="3D-Steuerung"><h2 class="modal-title small text-body-secondary text-truncate text-center mb-1" id="model-viewer-title">3D-Vorschau</h2><div class="reading-toolbar d-flex flex-wrap gap-2 align-items-center justify-content-center"><button class="btn btn-outline-secondary btn-sm reading-control" type="button" data-model-minus aria-label="Verkleinern" title="Verkleinern">${previewIcon('dash-lg')}</button><button class="btn btn-outline-secondary btn-sm reading-control" type="button" data-model-plus aria-label="Vergrößern" title="Vergrößern">${previewIcon('plus-lg')}</button><button class="btn btn-outline-secondary btn-sm reading-control" type="button" data-model-reset aria-label="Ansicht zurücksetzen" title="Ansicht zurücksetzen">${previewIcon('arrow-counterclockwise')}</button><button class="btn btn-outline-secondary btn-sm reading-control" type="button" data-model-fullscreen aria-label="Vollbild" title="Vollbild" aria-pressed="false">${previewIcon('arrows-fullscreen')}</button><button class="btn btn-outline-secondary btn-sm reading-control" type="button" data-model-notices-toggle aria-label="Dateihinweise ausblenden" title="Dateihinweise ausblenden" aria-controls="model-file-notices" aria-expanded="true" hidden>${previewIcon('exclamation-triangle-fill')}</button></div><p id="model-file-notices" class="reading-notice model-warning-panel alert alert-warning shadow" data-model-status tabindex="0" aria-label="Dateihinweise" role="status" aria-live="polite" hidden></p></div></div></div>`;

  document.body.append(modal);observePreviewDock(modal,modal.querySelector('[data-model-body]'));
  modal.addEventListener('hidden.bs.modal',()=>{
    generation++;abort?.abort();current?.dispose();current=null;
    modal.querySelector('.model-stage').replaceChildren();
    if(document.fullscreenElement===modal) document.exitFullscreen().catch(()=>{});
  });
  modal.querySelector('[data-model-notices-toggle]').addEventListener('click',()=>showNotices(modal.querySelector('[data-model-status]').hidden,true));
  modal.addEventListener('keydown',event=>{
    const button=modal.querySelector('[data-model-notices-toggle]');
    if(event.key==='Escape'&&!button.hidden&&!modal.querySelector('[data-model-status]').hidden){
      event.preventDefault();event.stopImmediatePropagation();showNotices(false,true);button.focus({preventScroll:true});
    }
  },true);
  modal.querySelector('[data-model-plus]').addEventListener('click',()=>current?.zoomBy(.8));
  modal.querySelector('[data-model-minus]').addEventListener('click',()=>current?.zoomBy(1.25));
  document.addEventListener('fullscreenchange',()=>{const button=modal.querySelector('[data-model-fullscreen]'),full=document.fullscreenElement===modal;button.setAttribute('aria-pressed',String(full));button.setAttribute('aria-label',full?'Vollbild verlassen':'Vollbild');button.title=full?'Vollbild verlassen':'Vollbild';});
  modal.querySelector('[data-model-reset]').addEventListener('click',()=>current?.reset());
  modal.querySelector('[data-model-fullscreen]').addEventListener('click',async()=>{
    try {if(document.fullscreenElement===modal) await document.exitFullscreen();else if(modal.requestFullscreen) await modal.requestFullscreen();else {status([...(current?.warnings??[]),'Diese Vorschau nutzt bereits die gesamte verfügbare Bildschirmfläche.'].join(' '),false,true);}}
    catch {status([...(current?.warnings??[]),'Diese Vorschau nutzt bereits die gesamte verfügbare Bildschirmfläche.'].join(' '),false,true);}
  });return modal;
}
function showNotices(visible,user=false){
  const node=modal.querySelector('[data-model-status]');
  if(user)dismissedMessage=visible?'':node.textContent;
  node.hidden=!visible;
  const button=modal.querySelector('[data-model-notices-toggle]');
  button.setAttribute('aria-expanded',String(visible));
  button.setAttribute('aria-label',visible?'Dateihinweise ausblenden':'Dateihinweise anzeigen');
  button.title=visible?'Dateihinweise ausblenden':'Dateihinweise anzeigen';
}
function status(message,error=false,visible=false,toggleable=true){
  const node=modal.querySelector('[data-model-status]');
  node.textContent=message;
  node.classList.toggle('alert-danger',error);
  node.classList.toggle('alert-warning',!error);
  modal.querySelector('[data-model-notices-toggle]').hidden=!(visible||error)||!toggleable;
  showNotices((visible||error)&&dismissedMessage!==message);
}
async function open(button) {
  const element=panel(),token=++generation;dismissedMessage='';
  abort?.abort();current?.dispose();current=null;abort=new AbortController();const signal=abort.signal;
  element.querySelector('.model-stage').replaceChildren();
  element.querySelector('.modal-title').textContent=button.dataset.modelTitle||'3D-Vorschau';
  bootstrap.Modal.getOrCreateInstance(element).show();status('3D-Modell wird geladen …',false,true,false);
  let loaded,renderer,controls,observer;
  try {
    const url=new URL(button.dataset.modelUrl,location.href);
    if(url.origin!==location.origin) throw new Error('Ungültige Modelladresse.');
    const [{loadModel},THREE,{OrbitControls},response]=await Promise.all([
      import('./model-loader.mjs?v=4884ea16a213'),import('./vendor/three/three.module.js'),import('./vendor/three/controls/OrbitControls.js'),fetch(url,{credentials:'same-origin',signal})
    ]);
    if(!response.ok) throw new Error('Das Modell konnte nicht geladen werden. Bitte Anmeldung und Zugriff prüfen.');
    if(Number(response.headers.get('content-length'))>104857600) throw new Error('Das Modell ist für die Vorschau zu groß (maximal 100 MB).');
    const bytes=new Uint8Array(await response.arrayBuffer());
    if(bytes.length>104857600) throw new Error('Das Modell ist für die Vorschau zu groß (maximal 100 MB).');
    if(token!==generation) return;
    loaded=await loadModel(bytes,button.dataset.modelFormat);
    if(token!==generation) {loaded.dispose();return;}
    status(loaded.warnings.size?[...loaded.warnings].join(' '):'3D-Vorschau geladen.',false,loaded.warnings.size>0);
    const stage=element.querySelector('.model-stage');
    while(token===generation&&(!stage.clientWidth||!stage.clientHeight))await new Promise(resolve=>requestAnimationFrame(resolve));
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(token!==generation){loaded.dispose();return;}
    renderer=new THREE.WebGLRenderer({antialias:true,alpha:false});renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    renderer.setClearColor(0x202830);renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.domElement.tabIndex=0;renderer.domElement.setAttribute('aria-label','3D-Modell: mit Ziehen drehen, mit zwei Fingern zoomen');stage.append(renderer.domElement);
    const scene=new THREE.Scene();scene.add(loaded.root);scene.add(new THREE.HemisphereLight(0xffffff,0x75849a,2.4));
    const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(5,8,6);scene.add(light);
    const box=new THREE.Box3().setFromObject(loaded.root);
    if(box.isEmpty() || ![...box.min,...box.max].every(Number.isFinite)) throw new Error('Der Export enthält keine darstellbare 3D-Geometrie.');
    const center=box.getCenter(new THREE.Vector3()),radius=Math.max(box.getSize(new THREE.Vector3()).length()/2,.01);
    const camera=new THREE.PerspectiveCamera(45,1,Math.max(radius/10000,.00001),radius*1000);
    controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.screenSpacePanning=true;controls.minDistance=radius*.005;controls.maxDistance=radius*50;
    const reset=()=>{controls.target.copy(center);camera.position.copy(center).add(new THREE.Vector3(1,.7,1).normalize().multiplyScalar(radius/Math.sin(THREE.MathUtils.degToRad(camera.fov/2))*1.2/Math.min(camera.aspect,1)));camera.lookAt(center);controls.update();};
    const resize=()=>{const {width,height}=stage.getBoundingClientRect();if(!width||!height)return;renderer.setSize(width,height);camera.aspect=width/height;camera.updateProjectionMatrix();};
    observer=new ResizeObserver(resize);observer.observe(stage);resize();reset();
    renderer.setAnimationLoop(()=>{controls.update();renderer.render(scene,camera);});
    current={warnings:[...loaded.warnings],reset,zoomBy(factor){const offset=camera.position.clone().sub(controls.target);offset.setLength(THREE.MathUtils.clamp(offset.length()*factor,controls.minDistance,controls.maxDistance));camera.position.copy(controls.target).add(offset);controls.update();},dispose(){observer.disconnect();renderer.setAnimationLoop(null);controls.dispose();loaded.dispose();renderer.dispose();renderer.forceContextLoss();}};
    status(loaded.warnings.size?[...loaded.warnings].join(' '):'3D-Vorschau geladen.',false,loaded.warnings.size>0);
  } catch(error) {
    observer?.disconnect();controls?.dispose();loaded?.dispose();renderer?.dispose();
    if(token===generation && error.name!=='AbortError') status(error.message||'Die 3D-Vorschau konnte nicht geöffnet werden.',true);
  }
}
document.addEventListener('click',event=>{const button=event.target.closest('[data-model-preview]');if(button){event.preventDefault();open(button);}});

document.addEventListener('submit',async event=>{
  const form=event.target;
  if(form.querySelector('[name="action"]')?.value!=='model_preview')return;
  event.preventDefault();if(form.dataset.busy)return;form.dataset.busy='1';
  const button=form.querySelector('button'),old=button.textContent;const body=new FormData(form);button.disabled=true;button.textContent='Wird gespeichert …';
  try {
    const response=await fetch(formEndpoint(form),{method:'POST',body,headers:{'X-Requested-With':'XMLHttpRequest','Accept':'application/json'}});
    const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.message||'Zuordnung konnte nicht gespeichert werden.');
    applyUploadedDocuments(form.closest('[data-documents]'),result);
  }catch(error){let message=form.querySelector('[role="alert"]');if(!message){message=document.createElement('p');message.className='text-danger';message.setAttribute('role','alert');form.append(message);}message.textContent=error.message;}
  finally{delete form.dataset.busy;button.disabled=false;button.textContent=old;}
});
