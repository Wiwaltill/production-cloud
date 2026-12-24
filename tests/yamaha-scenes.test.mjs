import {dm7Dsp} from '../public/assets/yamaha-dsp.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseDm7,parseClf,readYamahaMms,clfFader} from '../public/assets/yamaha-scenes.mjs';
import {yamahaDm7Fixture,yamahaClfFixture,yamahaMixingFixture,yamahaOversizedFixture,yamahaClfIndexedFixture,yamahaHeadampFixture} from './helpers/yamaha-fixture.mjs';
test('DM7 reads stored scenes, packed flags and explicitly raw patch codes with schema-checked DSP units',async()=>{
 const model=await parseDm7(yamahaDm7Fixture());assert.equal(model.snapshots.length,2);assert.match(model.snapshots[1].label,/Evening show/);
 const section=model.sections[0];assert.deepEqual(section.rows[0],['1','Lead <Voice>','Patch-Code 0x01a00000','Nein','-3','1.25','Pan L31']);assert.equal(section.rows[1][2],'Patch-Code 0x02b00001');assert.equal(section.rows[1][3],'Ja');
 assert.equal(section.stripData['1'].polarity,true);assert.equal(section.stripData['1'].color,'BL');assert.equal(section.stripData['1'].fader,-3);assert.equal(section.stripData['2'].fader,-Infinity);assert.equal(section.stripData['1'].pan,-31/63*100);assert.equal(section.stripData['1'].trim,1.25);assert.equal(section.stripData['2'].trim,-42);assert.equal(section.stripData['1'].eqCurve,undefined);assert.equal(section.stripData['1'].headamp,undefined);
 assert.equal(model.snapshots[1].model.sections[0].rows[0][1],'Evening Vocal');
});
test('CL/QL locates tables relative to validated records and keeps unknown source codes explicit',()=>{
 const model=parseClf(yamahaClfFixture());assert.equal(model.snapshots.length,2);assert.equal(model.sections[0].rows.length,72);assert.equal(model.sections[1].rows.length,16);
 assert.deepEqual(model.sections[0].rows[0],['1','Lead Mic','Local 1','Nein','-2.85','35','Pan L21']);assert.equal(model.sections[0].rows[4][2],'Quellcode 0x49');assert.equal(model.snapshots[1].model.sections[0].rows[0][1],'Evening');assert.equal(model.sections[0].stripData['1'].headamp.gain,35);assert.equal(model.sections[0].stripData['1'].headamp.phantom,true);assert.equal(model.sections[0].stripData['17'].fader,-34.7);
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

test('CL/QL fader ladder retains boundary values and rejects invalid raw values',()=>{for(const [raw,expected] of [[0,-Infinity],[1,-138],[15,-96],[33,-78],[223,-40],[423,-20],[766,-2.85],[823,0],[870,2.35],[1023,10]])assert.equal(clfFader(raw),expected);for(const raw of [-1,1024,NaN,null])assert.equal(clfFader(raw),undefined);});
test('DM7 separates stored EQ banks, selected A/B and Actor banks and preserves bypass and units',async()=>{const {sections}=await parseDm7(yamahaDm7Fixture());const a=sections[0].stripData['1'].yamahaEq,b=sections[0].stripData['2'].yamahaEq;assert.equal(a.active,1);assert.equal(a.mode,'A/B');assert.equal(b.active,2);assert.equal(b.mode,'Actor');assert.equal(a.banks.length,4);assert.equal(a.banks[1].complete,true);assert.equal(a.banks[1].attenuator,-3);assert.deepEqual(a.banks[1].bands[1],{label:'2',type:'bell',f:355,g:-6.5,q:1.4,bypass:false});assert.equal(a.banks[1].bands[2].bypass,true);});

test('CL/QL container index identifies current memory independently of record order',()=>{const model=parseClf(yamahaClfIndexedFixture());assert.match(model.snapshots[0].label,/^Aktueller Stand/);assert.equal(model.sections[0].rows[0][1],'Evening');assert.match(model.snapshots[1].label,/^Szene 1/);const partial=yamahaClfFixture();assert.match(parseClf(partial).snapshots[0].label,/^Speicherblock/);});

test('DM7 headamp follows selected OMNI port while unverified sources and active EQ mode stay unknown',async()=>{const {sections}=await parseDm7(yamahaHeadampFixture());const first=sections[0].stripData['1'],second=sections[0].stripData['2'];assert.deepEqual(first.headamp,{gain:35,phantom:true,source:'OMNI 2'});assert.equal(second.headamp,undefined);assert.equal(first.yamahaEq.active,null);assert.equal(first.yamahaEq.banks[1].bands[1].g,-6.5);});
test('DM7 rejects DSP type/range mismatches without replacing them with defaults',()=>{const data=readYamahaMms(yamahaMixingFixture());const wrong={...data,spec:path=>path.join('/').endsWith('Input/Gain')?{type:2,size:2,count:1}:data.spec(path),number:(path,indices)=>path.at(-1)==='Pan'?127:data.number(path,indices)};const dsp=dm7Dsp(wrong,'InputChannel',0,false);assert.equal(dsp.trim,undefined);assert.equal(dsp.pan,undefined);assert.equal(dsp.fader,-3);});
