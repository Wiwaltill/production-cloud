import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dm7Dsp} from '../public/assets/yamaha-dsp.mjs';
import {parseDm7,readYamahaMms} from '../public/assets/yamaha-scenes.mjs';
import {highCutResponse,highCutValid} from '../public/assets/high-cut.mjs';
import {channelEqResponse} from '../public/assets/eq-curve.mjs';
import {lowCutResponse} from '../public/assets/low-cut.mjs';
import {yamahaDm7Fixture,yamahaMixingFixture} from './helpers/yamaha-fixture.mjs';
test('DM7 high-cut follows A/B and Actor banks with native frequency and slope',async()=>{
 const m=await parseDm7(yamahaDm7Fixture()),a=m.sections[0].stripData['1'],b=m.sections[0].stripData['2'];
 assert.deepEqual(a.highCut,{on:true,frequency:10000,slope:12});assert.deepEqual(b.highCut,{on:true,frequency:8000,slope:6});assert.equal(a.yamahaEq.banks[0].highCut.on,false);
 const reader=readYamahaMms(yamahaMixingFixture()),unknown=dm7Dsp(reader,'InputChannel',0,null);assert.equal(unknown.highCut,undefined);assert.equal(unknown.yamahaEq.banks[3].highCut.frequency,12500);
});
test('High-cut attenuates highs, combines with low-cut and remains independent of EQ switch',()=>{
 const high={on:true,frequency:4000,slope:12},low={on:true,frequency:100,slope:18},eq={bands:[],unsupported:false};
 assert.ok(Math.abs(highCutResponse(high,4000)+3.0103)<.001);assert.ok(highCutResponse(high,16000)<-20);assert.ok(highCutResponse(high,100)>-.001);
 const combined=channelEqResponse(eq,false,low,16000,high);assert.equal(combined,lowCutResponse(low,16000)+highCutResponse(high,16000));assert.equal(channelEqResponse(eq,false,null,16000,{...high,on:false}),0);
 for(const slope of [6,12])assert.ok(highCutValid({...high,slope}));for(const slope of [0,18,24,null])assert.equal(highCutValid({...high,slope}),false);
 for(const frequency of [0,19,20001,NaN,null])assert.equal(highCutResponse({...high,frequency},1000),null);
 for(const hz of [0,24000,Infinity,NaN])assert.equal(highCutResponse(high,hz),null);
 assert.equal(channelEqResponse(eq,false,low,1000,{...high,slope:null}),null);
});
test('DM7 high-cut preserves invalid or missing values without guessing',()=>{
 const reader=readYamahaMms(yamahaMixingFixture());
 for(const field of ['Frequency','Slope','On']){const broken={...reader,spec:path=>path.includes('LPF')&&path.at(-1)===field?{type:1,size:4}:reader.spec(path)};const cut=dm7Dsp(broken,'InputChannel',0,false).highCut;assert.equal(cut[{Frequency:'frequency',Slope:'slope',On:'on'}[field]],null);}
 const absent={...reader,count:path=>path.includes('LPF')?0:reader.count(path)};assert.equal(dm7Dsp(absent,'InputChannel',0,false).highCut,undefined);
 const bad={...reader,number:(path,indices)=>path.includes('LPF')&&path.at(-1)==='Slope'?24:reader.number(path,indices)};assert.equal(dm7Dsp(bad,'InputChannel',0,false).highCut.slope,null);
});
