import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseDm7,parseClf,readYamahaMms} from '../public/assets/yamaha-scenes.mjs';
import {yamahaDm7Fixture,yamahaClfFixture,yamahaMixingFixture,yamahaOversizedFixture} from './helpers/yamaha-fixture.mjs';
test('DM7 reads stored scenes, packed flags and explicitly raw patch codes without guessing DSP units',async()=>{
 const model=await parseDm7(yamahaDm7Fixture());assert.equal(model.snapshots.length,2);assert.match(model.snapshots[1].label,/Evening show/);
 const section=model.sections[0];assert.deepEqual(section.rows[0],['1','Lead <Voice>','Patch-Code 0x01a00000','Nein']);assert.equal(section.rows[1][2],'Patch-Code 0x02b00001');assert.equal(section.rows[1][3],'Ja');
 assert.equal(section.stripData['1'].polarity,true);assert.equal(section.stripData['1'].color,'BL');assert.equal(section.stripData['1'].fader,undefined);assert.equal(section.stripData['1'].pan,undefined);assert.equal(section.stripData['1'].eqCurve,undefined);assert.equal(section.stripData['1'].headamp,undefined);
 assert.equal(model.snapshots[1].model.sections[0].rows[0][1],'Evening Vocal');
});
test('CL/QL locates tables relative to validated records and keeps unknown source codes explicit',()=>{
 const model=parseClf(yamahaClfFixture());assert.equal(model.snapshots.length,2);assert.equal(model.sections[0].rows.length,72);assert.equal(model.sections[1].rows.length,16);
 assert.deepEqual(model.sections[0].rows[0],['1','Lead Mic','Local 1']);assert.equal(model.sections[0].rows[4][2],'Quellcode 0x49');assert.equal(model.snapshots[1].model.sections[0].rows[0][1],'Evening');assert.equal(model.sections[0].columns.includes('Mute'),false);
 assert.equal(model.sections[0].stripData['1'].polarity,undefined);assert.match(model.warnings[0],/Physisches Pultmodell/);
});
test('Yamaha parsers reject truncated containers, unknown memory profiles and overflowing schema declarations',async()=>{
 await assert.rejects(parseDm7(new Uint8Array(100)),/Yamaha/);const good=yamahaDm7Fixture();await assert.rejects(parseDm7(good.subarray(0,good.length-36)),/Yamaha/);
 const clf=yamahaClfFixture();clf.writeUInt32LE(0x9a18,56);assert.throws(()=>parseClf(clf),/Version/);
 for(const field of [80,84,88+28,88+32,88+40,88+44]){const data=Buffer.from(yamahaMixingFixture());data.writeUInt32LE(0x7fffffff,field);assert.throws(()=>readYamahaMms(data),/Yamaha/);}
 for(let cut=0;cut<500;cut+=17)assert.throws(()=>readYamahaMms(yamahaMixingFixture().subarray(0,cut)));
});

test('CL/QL rejects overlong files and truncated record payloads',()=>{
 assert.throws(()=>parseClf(new Uint8Array(8*1024*1024+1)),/8 MB/);
 const fixture=yamahaClfFixture();assert.throws(()=>parseClf(fixture.subarray(0,fixture.length-1)),/Yamaha/);
});

test('DM7 stops oversized decompressed blocks before reading a schema',async()=>{await assert.rejects(parseDm7(yamahaOversizedFixture()),/entpackte Yamaha-Datei.*umfangreich/);});
