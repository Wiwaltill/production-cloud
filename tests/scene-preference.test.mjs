import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readScenePreference,saveScenePreference,restoreSceneIndex} from '../public/assets/scene-preference.mjs';
const key='a'.repeat(64),other='b'.repeat(64);
function storage(){let value=null;return {getItem:()=>value,setItem:(_,text)=>{value=text;},raw:()=>value};}
test('Scene preferences are isolated per file and survive fresh reads',()=>{
 const store=storage();assert.equal(readScenePreference(key,store),null);saveScenePreference(key,'dm7:Scn/UserA/example.dm7s',store);saveScenePreference(other,'ql:scene:42',store);
 assert.equal(readScenePreference(key,store),'dm7:Scn/UserA/example.dm7s');assert.equal(readScenePreference(other,store),'ql:scene:42');saveScenePreference(key,'current',store);assert.equal(readScenePreference(other,store),'ql:scene:42');
});
test('Blocked or invalid storage never prevents opening a preview',()=>{
 const blocked={getItem(){throw Error('denied');},setItem(){throw Error('denied');}};saveScenePreference(key,'current',blocked);assert.equal(readScenePreference(key,blocked),'current');assert.equal(readScenePreference(key,{getItem:()=>'{invalid'}),'current');assert.equal(readScenePreference(null,blocked),null);
 const store=storage();saveScenePreference(key,'x'.repeat(769),store);assert.equal(store.raw(),null);
});
test('Restoring uses a stable scene identity rather than its list position',()=>{
 const scenes=[{id:'current'},{id:'ql:scene:42'},{id:'ql:scene:7'}];assert.equal(restoreSceneIndex(scenes,'ql:scene:42'),1);assert.equal(restoreSceneIndex([scenes[0],scenes[2],scenes[1]],'ql:scene:42'),2);assert.equal(restoreSceneIndex(scenes,'missing'),0);assert.equal(restoreSceneIndex([{id:'current'},{id:'duplicate'},{id:'duplicate'}],'duplicate'),0);
});

test('Full storage keeps the newest selection in memory and bounds stored files',()=>{
 const store=storage();for(let n=0;n<130;n++)saveScenePreference(n.toString(16).padStart(64,'0'),'current',store);assert.equal(Object.keys(JSON.parse(store.raw())).length,128);
 const full={getItem:()=>JSON.stringify({[other]:{scene:'current',updated:1}}),setItem(){throw Error('full');}};saveScenePreference(other,'ql:scene:7',full);assert.equal(readScenePreference(other,full),'ql:scene:7');
});
test('File keys separate versions and formats without storing download URLs',async()=>{
 const {sceneFileKey}=await import('../public/assets/scene-preference.mjs'),prior=globalThis.location;globalThis.location={href:'https://example.test/cloud/index.php'};
 try{const first=await sceneFileKey('/cloud/index.php?page=download&version=7','dm7');assert.match(first,/^[a-f0-9]{64}$/);assert.equal(first,await sceneFileKey('/cloud/index.php?version=7&page=download#preview','dm7'));assert.notEqual(first,await sceneFileKey('/cloud/index.php?page=download&version=8','dm7'));assert.notEqual(first,await sceneFileKey('/cloud/index.php?page=download&version=7','clf'));}finally{if(prior===undefined)delete globalThis.location;else globalThis.location=prior;}
});
