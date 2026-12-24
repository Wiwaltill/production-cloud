const storageKey='production-cloud-yamaha-scenes-v1',limit=128,memory=new Map(),failedWrites=new Set();
const validKey=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const validScene=value=>typeof value==='string'&&value.length>0&&value.length<=768;
export async function sceneFileKey(href,format){
 try{
  const url=new URL(href,location.href);url.hash='';url.searchParams.sort();
  const bytes=new TextEncoder().encode(format+'\n'+url.pathname+url.search),digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
 }catch{return null;}
}
function records(storage){
 const text=(storage??globalThis.localStorage).getItem(storageKey);if(!text)return new Map();if(text.length>262144)return new Map();
 const data=JSON.parse(text);if(!data||typeof data!=='object'||Array.isArray(data))return new Map();
 return new Map(Object.entries(data).filter(([key,value])=>validKey(key)&&value&&validScene(value.scene)&&Number.isFinite(value.updated)).sort((a,b)=>a[1].updated-b[1].updated).slice(-limit));
}
export function readScenePreference(key,storage){
 if(!validKey(key))return null;if(failedWrites.has(key))return memory.get(key)?.scene??null;
 try{return records(storage).get(key)?.scene??null;}catch{return memory.get(key)?.scene??null;}
}
export function saveScenePreference(key,scene,storage){
 if(!validKey(key)||!validScene(scene))return;
 const value={scene,updated:Date.now()};memory.delete(key);memory.set(key,value);while(memory.size>limit){const oldest=memory.keys().next().value;memory.delete(oldest);failedWrites.delete(oldest);}
 try{const saved=records(storage);saved.delete(key);saved.set(key,value);while(saved.size>limit)saved.delete(saved.keys().next().value);(storage??globalThis.localStorage).setItem(storageKey,JSON.stringify(Object.fromEntries(saved)));failedWrites.delete(key);}catch{failedWrites.add(key);/* Denied/full storage keeps this tab usable. */}
}
export function restoreSceneIndex(snapshots,scene){
 if(!validScene(scene))return 0;
 const matches=snapshots.map((snapshot,index)=>snapshot.id===scene?index:-1).filter(index=>index>=0);return matches.length===1?matches[0]:0;
}
