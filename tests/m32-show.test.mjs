import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isM32Show,parseM32Show,openM32Show} from '../public/assets/m32-show.mjs';
import {parseM32} from '../public/assets/m32-scene.mjs';
const bytes=text=>new TextEncoder().encode(text);
const show='#4.0#\nshow "Tour" 0 0 0 0 0 0 0 0 0 0 "Editor"\ncue/000 123 "Start" 0 7 3 0 1 0 0\ncue/001 250 "Pause" 1 -1 3 0 1 0 0\nscene/007 "Band <A>" "" 0 1\nsnippet/003 "Mute" 0 0 0 0 1\n';
test('Native SHW indexes preserve original slots, cue numbers and separate scene/snippet references',()=>{
 const model=parseM32Show(bytes(show),'Export.shw');assert.equal(model.m32Show.entries.length,2);assert.equal(model.m32Show.cues[0].number,'1.2.3');assert.equal(model.m32Show.cues[1].skip,true);assert.equal(model.m32Show.entries[0].filename,'Export.007.scn');assert.equal(model.snapshots[1].id,'m32:scene:007');assert.equal(model.snapshots[2].id,'m32:snippet:003');assert.equal(model.snapshots[1].model,null);assert.equal(model.sections[1].rows[1][2],'–');
 assert.equal(isM32Show(bytes('<?xml version="1.0"?><show/>')),false);assert.throws(()=>parseM32Show(bytes(show+'scene/007 "Duplicate"\n')),/Doppelte/);assert.throws(()=>parseM32Show(bytes(show.replace(' 7 3 ',' x 3 '))),/Cue/);
});
test('Sparse snippets show only stored leaf values without inventing fader, gain or source',()=>{
 const model=parseM32(bytes('#2.1# "Mute" 0 0 0 0 0\n/ch/01/mix/on OFF\n/dca/1/config/name "Group"\n/ch/02/eq ON\n/ch/02/eq/1 PEQ 1000 +3 2\n'),{snippet:true});
 const ch=model.sections[0];assert.equal(ch.rows.length,2);assert.equal(ch.rows[0][5],'Ja');assert.equal(ch.stripData['1'].fader,null);assert.equal(ch.rows[0][2],'–');assert.equal(ch.stripData['1'].headamp,null);assert.equal(model.inactiveFilter,false);assert.ok(ch.note.includes('unbekannt'));assert.equal(ch.stripData['2'].eq,true);assert.equal(model.sections.find(s=>s.title==='DCAs').rows[0][1],'Group');
});
test('Show opening is lazy and missing, ambiguous or external companions fail safely',async()=>{
 const old=globalThis.location;globalThis.location={href:'https://example.test/',origin:'https://example.test'};
 try{
  let count=0;const controller=new AbortController();let session=await openM32Show(parseM32Show(bytes(show),'Export.shw'),{signal:controller.signal,companionUrl:'/files',request:async()=>{count++;return {ok:true,json:async()=>({ok:true,files:[]})};}});assert.equal(count,0);await assert.rejects(session.loadSnapshot(1),/fehlt/);assert.equal(count,1);
  session=await openM32Show(parseM32Show(bytes(show),'Export.shw'),{signal:controller.signal,preferredScene:'m32:scene:007',companionUrl:'/files',request:async()=>({ok:true,json:async()=>({ok:true,files:[]})})});assert.equal(session.model.initialSnapshot,0);assert.ok(session.model.warnings.some(w=>w.includes('fehlt')));
  session=await openM32Show(parseM32Show(bytes(show),'Export.shw'),{signal:controller.signal,companionUrl:'/files',request:async()=>({ok:true,json:async()=>({ok:true,files:[{name:'Export.007.scn'},{name:'export.007.SCN'}]})})});await assert.rejects(session.loadSnapshot(1),/mehrfach/);
  session=await openM32Show(parseM32Show(bytes(show)),{signal:controller.signal,companionUrl:'https://example.org/files'});await assert.rejects(session.loadSnapshot(1),/Ungültige/);
 }finally{globalThis.location=old;}
});
