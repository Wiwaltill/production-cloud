import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openDm7,openClf,parseDm7,parseClf} from '../public/assets/yamaha-scenes.mjs';
import {yamahaDm7Fixture,yamahaClfFixture,yamahaClfIndexedFixture} from './helpers/yamaha-fixture.mjs';
test('Lazy Yamaha sessions index scenes and decode only the requested model',async()=>{
 for(const [open,parse,bytes] of [[openDm7,parseDm7,yamahaDm7Fixture()],[openClf,parseClf,yamahaClfFixture()],[openClf,parseClf,yamahaClfIndexedFixture()]]){
  const session=await open(bytes),full=await parse(bytes);assert.equal(session.snapshots.length,full.snapshots.length);assert.ok(session.snapshots.every(item=>!Object.hasOwn(item,'model')));
  for(const index of [0,1,0]){const progress=[],loaded=await session.read(index,event=>progress.push(event));assert.deepEqual(loaded.model.sections,full.snapshots[index].model.sections);if(open===openDm7)assert.ok(loaded.label.endsWith(full.snapshots[index].model.metadata[0][1]));else assert.equal(loaded.label,full.snapshots[index].label);const channels=progress.filter(event=>event.phase==='channels');assert.equal(progress[0].phase,'prepare');assert.equal(progress.at(-1).phase,'render');assert.equal(channels[0].completed,0);assert.equal(channels.at(-1).completed,channels.at(-1).total);if(open===openClf)assert.ok(channels.some(event=>event.completed>0&&event.completed<event.total));for(let n=1;n<channels.length;n++)assert.ok(channels[n].completed>channels[n-1].completed);}
  for(const index of [-1,2,NaN])await assert.rejects(async()=>session.read(index),/Speicherstand/);
 }
});
test('Damaged unselected scenes do not delay or prevent the current Yamaha view',async()=>{
 const dm7=Buffer.from(yamahaDm7Fixture()),needle=Buffer.from('synthetic.dm7s'),name=dm7.indexOf(needle),start=Math.ceil((name+needle.length)/4)*4;dm7[start]=0;
 const dmSession=await openDm7(dm7);assert.equal((await dmSession.read(0)).model.sections[0].rows[0][1],'Lead <Voice>');await assert.rejects(dmSession.read(1));
 const clf=Buffer.from(yamahaClfFixture()),secondBody=40+20+0x9a1c+20;clf.writeUInt16BE(99,secondBody+16);
 const qlSession=openClf(clf);assert.equal(qlSession.read(0).model.sections[0].rows[0][1],'Lead Mic');assert.throws(()=>qlSession.read(1));
});

test('Lazy scene menus expose stored titles without parsing unselected DSP data',async()=>{
 const dm=await openDm7(yamahaDm7Fixture({badSceneMixing:true}));assert.equal(dm.snapshots[1].label,'Speicherstand 1 (Nummer unbekannt) · Evening show');assert.equal((await dm.read(0)).model.sections[0].rows[0][1],'Lead <Voice>');await assert.rejects(dm.read(1));
 const missing=await openDm7(yamahaDm7Fixture({missingSceneTitle:true}));assert.equal(missing.snapshots[1].label,'Speicherstand 1 (Nummer unbekannt)');
 const clf=Buffer.from(yamahaClfFixture()),secondBody=40+20+0x9a1c+20;clf.fill(255,secondBody+7160,secondBody+7160+24);
 const ql=openClf(clf);assert.equal(ql.snapshots[1].label,'Speicherblock 2 (Nummer unbekannt) · Synthetic 2');assert.equal((await ql.read(0)).model.sections[0].rows[0][1],'Lead Mic');
 const unknown=Buffer.from(yamahaClfFixture());unknown.fill(255,secondBody,secondBody+16);assert.equal(openClf(unknown).snapshots[1].label,'Speicherblock 2 (Nummer unbekannt)');
});

test('DM7 scene list preserves bank and subscene numbers; QL preserves index gaps',async()=>{
 for(const [sceneBank,sceneNumber] of [['UserA','13.50'],['UserB','79.00']]){const session=await openDm7(yamahaDm7Fixture({sceneBank,sceneNumber}));assert.equal(session.snapshots[1].number,sceneNumber);assert.equal(session.snapshots[1].bank,sceneBank.at(-1));assert.equal(session.snapshots[1].label,'Szene '+sceneBank.at(-1)+' '+sceneNumber+' · Evening show');assert.equal((await session.read(1)).label,session.snapshots[1].label);}
 const invalid=await openDm7(yamahaDm7Fixture({sceneNumber:'unknown'}));assert.equal(invalid.snapshots[1].number,null);assert.match(invalid.snapshots[1].label,/Nummer unbekannt/);
 for(const id of [7,42,299]){const session=openClf(yamahaClfIndexedFixture(id));assert.equal(session.snapshots[0].current,true);assert.match(session.snapshots[1].label,new RegExp('^Szene '+id+' · '));assert.equal((await session.read(1)).label,session.snapshots[1].label);}
});
