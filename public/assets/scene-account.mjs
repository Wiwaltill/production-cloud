import {sceneFileKey,readScenePreference,saveScenePreference} from './scene-preference.mjs?v=16e7119ff3c7';
const writes=new Map();
const valid=value=>typeof value==='string'&&value.length>0&&value.length<=768;
export async function openScenePreference(link,signal,{onError=()=>{},request=globalThis.fetch}={}){
 if(!link.dataset.scenePreferenceUrl){const key=await sceneFileKey(link.href,link.dataset.readPreview);return {scene:readScenePreference(key),save:id=>saveScenePreference(key,id)};}
 const endpoint=new URL(link.dataset.scenePreferenceUrl,location.href);
 if(endpoint.origin!==location.origin)throw new Error('Ungültige Adresse für die Szenenauswahl.');
 const url=endpoint.href;
 const call=async options=>{
  const response=await request(url,{credentials:'same-origin',headers:{Accept:'application/json'},...options});
  const data=await response.json();if(!response.ok||data.ok!==true)throw new Error('Die Szenenauswahl konnte nicht synchronisiert werden.');
  if(data.scene_id!==null&&!valid(data.scene_id))throw new Error('Ungültige gespeicherte Szenenauswahl.');return data.scene_id;
 };
 let scene=null,warning='';
 try{await writes.get(url);scene=await call({signal:AbortSignal.any([signal,AbortSignal.timeout(8000)])});}
 catch(error){if(signal.aborted)throw error;warning='Die gespeicherte Szenenauswahl ist gerade nicht erreichbar. Die Vorschau bleibt verfügbar.';}
 return {scene,warning,save(id,{initial=false}={}){
  // Opening a preview must not overwrite a newer choice from another device.
  if(initial||!valid(id))return Promise.resolve(false);
  const previous=writes.get(url)??Promise.resolve();
  const pending=previous.then(async()=>{
   try{await call({method:'POST',body:new URLSearchParams({csrf:link.dataset.scenePreferenceCsrf??'',scene_id:id}),keepalive:true,signal:AbortSignal.timeout(8000)});return true;}
   catch{if(!signal.aborted)onError('Die Szenenauswahl konnte nicht für dein Benutzerkonto gespeichert werden.');return false;}
  });
  writes.set(url,pending);pending.finally(()=>{if(writes.get(url)===pending)writes.delete(url);});return pending;
 }};
}
