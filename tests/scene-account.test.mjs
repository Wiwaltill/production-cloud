import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openScenePreference} from '../public/assets/scene-account.mjs';
const link={dataset:{scenePreferenceUrl:'/index.php?page=scene-selection&version=7',scenePreferenceCsrf:'token'}};
const response=scene=>({ok:true,json:async()=>({ok:true,scene_id:scene})});
test('Account selection survives independent preview sessions and serializes rapid changes',async()=>{
 const old=globalThis.location;globalThis.location={href:'https://example.test/',origin:'https://example.test'};
 try{
  let saved='ql:scene:7';const posts=[];
  const request=async(url,options)=>{if(options.method==='POST'){await new Promise(r=>setTimeout(r,5));saved=options.body.get('scene_id');posts.push(saved);assert.equal(options.body.get('csrf'),'token');}return response(saved);};
  const abort=new AbortController(),first=await openScenePreference(link,abort.signal,{request});assert.equal(first.scene,'ql:scene:7');
  await first.save('current',{initial:true});assert.deepEqual(posts,[]);
  const one=first.save('ql:scene:8'),two=first.save('ql:scene:9');abort.abort();await Promise.all([one,two]);assert.deepEqual(posts,['ql:scene:8','ql:scene:9']);
  const second=await openScenePreference(link,new AbortController().signal,{request});assert.equal(second.scene,'ql:scene:9');
  saved=null;assert.equal((await openScenePreference(link,new AbortController().signal,{request})).scene,null);
 }finally{globalThis.location=old;}
});
test('Unavailable account preferences do not fall back to another user or overwrite on open',async()=>{
 const old=globalThis.location;globalThis.location={href:'https://example.test/',origin:'https://example.test'};
 try{let calls=0;const preference=await openScenePreference(link,new AbortController().signal,{request:async()=>{calls++;throw Error('offline');}});assert.equal(preference.scene,null);assert.ok(preference.warning);await preference.save('current',{initial:true});assert.equal(calls,1);}finally{globalThis.location=old;}
});
