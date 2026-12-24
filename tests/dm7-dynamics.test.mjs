import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dm7InputSource} from '../public/assets/dm7-source.mjs';
import {dm7Dynamics} from '../public/assets/dm7-dynamics.mjs';
import {readYamahaMms,parseDm7} from '../public/assets/yamaha-scenes.mjs';
import {transferParameters,transferOutput} from '../public/assets/dynamics-curve.mjs';
import {yamahaMixingFixture,yamahaDm7Fixture} from './helpers/yamaha-fixture.mjs';
const raw=(data,key)=>data.rows.find(r=>r.group==='Einstellungen'&&r.key===key)?.raw;
test('DM7 patch labels preserve unknown subcodes and validate ranges',()=>{
 for(const [code,label] of [[0,'Nicht gepatcht'],[0x01a00039,'Dante 58'],[0x01401000,'OMNI IN 1'],[0x01601003,'AES/EBU IN 4'],[0x01c00000,'USB IN 1'],[0x01a00090,'Patch-Code 0x01a00090']])assert.equal(dm7InputSource(code),label);
 assert.equal(dm7InputSource(-1),'');assert.equal(dm7InputSource(NaN),'');
});
test('DM7 independently selects dynamics banks and decodes model-specific units',async()=>{
 const model=await parseDm7(yamahaDm7Fixture()),strip=model.sections[0].stripData['1'];
 assert.equal(strip.gateSettings.active,1);assert.equal(strip.dynamics.active,0);assert.equal(model.sections[0].stripData['2'].dynamics.active,2);
 const gate=strip.gateSettings,comp=strip.dynamics;assert.equal(raw(gate,'thr'),-32);assert.equal(raw(gate,'hld'),5);assert.equal(raw(gate,'rel'),180);assert.equal(raw(comp,'att'),2.5);assert.equal(raw(comp,'rel'),120);assert.equal(raw(comp,'ratio'),4);assert.equal(raw(comp,'mgain'),2);
 const curve=transferParameters(comp);assert.equal(curve.mix,.75);assert.equal(curve.kneeIndex,3);assert.ok(Number.isFinite(transferOutput(curve,-12)));assert.equal(transferParameters(gate).range,45);
 const reader=readYamahaMms(yamahaMixingFixture()),unknown=dm7Dynamics(reader,'InputChannel',0,null)[0];assert.equal(unknown.active,null);assert.ok(transferParameters(unknown).reason);assert.equal(unknown.banks.length,4);
 const altered={...reader,text:(path,indices)=>path.at(-1)==='Type'?'Unknown Processor':reader.text(path,indices)};
 assert.ok(transferParameters(dm7Dynamics(altered,'InputChannel',0,false)[0]).reason);
 const invalid={...reader,spec:path=>path.at(-1)==='Value'?{type:2,size:4}:reader.spec(path)};assert.equal(raw(dm7Dynamics(invalid,'InputChannel',0,false)[0],'thr'),null);
});
test('DM7 Legacy Comp uses its own timing/ratio units and single output slots consume no slot index',()=>{
 const reader=readYamahaMms(yamahaMixingFixture());
 const adapted={...reader,text:(path,indices)=>path.at(-1)==='Type'?'PM Comp':reader.text(path,indices),number:(path,indices)=>path.at(-1)==='Value'?[-2400,15,250000,35,2,100][indices.at(-1)]??0:reader.number(path,indices)};
 const comp=dm7Dynamics(adapted,'InputChannel',0,false)[1];assert.equal(raw(comp,'att'),15);assert.equal(raw(comp,'rel'),250);assert.equal(raw(comp,'ratio'),3.5);
 const single={...reader,count:path=>path.join('/')==='Mix'?2:path.join('/')==='Mix/Dynamics'?1:reader.count(['InputChannel',...path.slice(1)]),spec:path=>reader.spec(['InputChannel',...path.slice(1)]),value:(path,indices)=>reader.value(['InputChannel',...path.slice(1)],[indices[0],0,...indices.slice(1)]),text:(path,indices)=>reader.text(['InputChannel',...path.slice(1)],[indices[0],0,...indices.slice(1)]),number:(path,indices)=>reader.number(['InputChannel',...path.slice(1)],[indices[0],0,...indices.slice(1)])};
 const output=dm7Dynamics(single,'Mix',1);assert.equal(output.length,1);assert.equal(raw(output[0],'thr'),-32);
});
