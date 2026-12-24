import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dm7Dsp} from '../public/assets/yamaha-dsp.mjs';
import {readYamahaMms,parseDm7} from '../public/assets/yamaha-scenes.mjs';
import {channelEqResponse} from '../public/assets/eq-curve.mjs';
import {yamahaMixingFixture,yamahaDm7Fixture} from './helpers/yamaha-fixture.mjs';
test('DM7 low-cut follows A/B and Actor banks with native frequency and slope',async()=>{
 const model=await parseDm7(yamahaDm7Fixture()),strips=model.sections[0].stripData;
 assert.deepEqual(strips['1'].lowCut,{on:true,frequency:125,slope:18});assert.deepEqual(strips['2'].lowCut,{on:true,frequency:250,slope:24});
 const banks=strips['1'].yamahaEq.banks;assert.equal(banks[0].lowCut.on,false);assert.equal(banks[3].lowCut.slope,6);
 const eq={bands:[],unsupported:false},cut=strips['1'].lowCut;
 assert.ok(channelEqResponse(eq,false,cut,40)<-20);assert.ok(Math.abs(channelEqResponse(eq,false,cut,125)+3.0103)<.001);assert.equal(channelEqResponse(eq,false,{...cut,on:false},40),0);
 const reader=readYamahaMms(yamahaMixingFixture());assert.equal(dm7Dsp(reader,'InputChannel',0,null).lowCut,undefined);assert.equal(dm7Dsp(reader,'InputChannel',0,null).yamahaEq.banks[1].lowCut.frequency,125);
});
test('DM7 low-cut rejects mismatched schema, invalid frequency, slope and status',()=>{
 const reader=readYamahaMms(yamahaMixingFixture());
 for(const field of ['Frequency','Slope']){const broken={...reader,spec:path=>path.includes('HPF')&&path.at(-1)===field?{type:1,size:4}:reader.spec(path)};const cut=dm7Dsp(broken,'InputChannel',0,false).lowCut;assert.equal(cut[field==='Frequency'?'frequency':'slope'],null);assert.equal(channelEqResponse({bands:[]},false,cut,40),null);}
 const broken={...reader,value:(path,indices)=>path.includes('HPF')&&path.at(-1)==='On'?1:reader.value(path,indices)};assert.equal(dm7Dsp(broken,'InputChannel',0,false).lowCut.on,null);
 const absent={...reader,count:path=>path.includes('HPF')?0:reader.count(path)};assert.equal(dm7Dsp(absent,'InputChannel',0,false).lowCut,undefined);
});
