import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseDm7,readYamahaMms} from '../public/assets/yamaha-scenes.mjs';
import {dm7Dsp} from '../public/assets/yamaha-dsp.mjs';
import {channelEqResponse,eqResponse} from '../public/assets/eq-curve.mjs';
import {yamahaDm7Fixture,yamahaMixingFixture} from './helpers/yamaha-fixture.mjs';
test('DM7 reads signed centidB attenuator values for A/B and Actor banks',async()=>{
 const m=await parseDm7(yamahaDm7Fixture()),a=m.sections[0].stripData['1'].yamahaEq,b=m.sections[0].stripData['2'].yamahaEq;
 assert.equal(a.banks[a.active].attenuator,-3);assert.equal(b.banks[b.active].attenuator,-6.5);assert.deepEqual(a.banks.map(b=>b.attenuator),[0,-3,-6.5,-12]);
 const reader=readYamahaMms(yamahaMixingFixture()),unknown=dm7Dsp(reader,'InputChannel',0,null).yamahaEq;assert.equal(unknown.active,null);assert.equal(unknown.banks[3].attenuator,-12);
 const invalid={...reader,spec:path=>path.includes('Attenuator')?{type:2,size:2}:reader.spec(path)};assert.equal(dm7Dsp(invalid,'InputChannel',0,false).yamahaEq.banks[1].attenuator,null);
});
test('EQ ATT shifts the combined response, including filters, independently of band on/off',()=>{
 const eq={bands:[{type:'bell',f:1000,g:6,q:1.4}],unsupported:false},low={on:true,frequency:100,slope:12},high={on:true,frequency:10000,slope:12};
 for(const hz of [40,100,1000,10000,18000])for(const on of [true,false])assert.ok(Math.abs(channelEqResponse({...eq,attenuator:-6.5},on,low,hz,high)-(channelEqResponse(eq,on,low,hz,high)-6.5))<1e-10);
 assert.equal(channelEqResponse({bands:[],attenuator:-12},false,null,1000),-12);assert.equal(channelEqResponse({...eq,attenuator:0},true,null,1000),eqResponse(eq.bands,1000));
 assert.equal(channelEqResponse({...eq,attenuator:2},true,null,1000),eqResponse(eq.bands,1000)+2);
 for(const attenuator of [null,undefined,NaN,Infinity,-97,25,'-3'])assert.equal(channelEqResponse({...eq,attenuator},true,null,1000),null);
});
