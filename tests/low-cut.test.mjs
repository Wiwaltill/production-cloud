import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wingLowCut,m32LowCut,lowCutResponse} from '../public/assets/low-cut.mjs';
import {channelEqResponse,eqResponse} from '../public/assets/eq-curve.mjs';
import {parseWing} from '../public/assets/show-overview.mjs';
import {parseM32} from '../public/assets/m32-scene.mjs';
const encode=value=>new TextEncoder().encode(value);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ≈ ${b}`);
test('native WING low-cut exports keep switch, frequency and string slope without assuming defaults',()=>{
 const flt={lc:true,lcf:100.237,lcs:'24'},cut=wingLowCut(flt);assert.deepEqual(cut,{on:true,frequency:100.237,slope:24});
 const view=parseWing(encode(JSON.stringify({type:'snapshot.11',ae_data:{ch:{1:{flt}}}})));assert.deepEqual(view.sections[0].stripData[1].lowCut,cut);
 assert.equal(wingLowCut(undefined),null);assert.equal(wingLowCut({hc:true}),null);assert.deepEqual(wingLowCut({lc:0,lcf:80,lcs:'6'}),{on:false,frequency:80,slope:6});
 assert.deepEqual(wingLowCut({lcf:80}),{on:null,frequency:80,slope:null});assert.equal(wingLowCut({lc:true,lcf:0,lcs:'BAD'}).frequency,null);
});
test('M32 low-cut fields do not confuse polarity, phantom, slope or AUX preamps',()=>{
 assert.deepEqual(m32LowCut(['+3','ON','OFF','24','80']),{on:false,frequency:80,slope:24});
 assert.deepEqual(m32LowCut(['+3','OFF','ON','18','100']),{on:true,frequency:100,slope:18});
 assert.equal(m32LowCut(['0','OFF']),null);assert.equal(m32LowCut(undefined),null);
 const source='#4.0# "LC test"\n/ch/01/config "Vocal" 1 RD 1\n/ch/01/preamp +3.0 OFF ON 24 80\n';
 const view=parseM32(encode(source));assert.deepEqual(view.sections[0].stripData[1].lowCut,{on:true,frequency:80,slope:24});assert.equal(view.sections[0].stripData[1].polarity,false);
});
test('high-pass approximation has the correct cutoff, direction and saved asymptotic slopes',()=>{
 for(const slope of [6,12,18,24]){const cut={on:true,frequency:100,slope};close(lowCutResponse(cut,100),-10*Math.log10(2));assert.ok(lowCutResponse(cut,50)<lowCutResponse(cut,100));assert.ok(lowCutResponse(cut,1000)>-.05);assert.ok(Math.abs(lowCutResponse(cut,2.5)-lowCutResponse(cut,5)+slope/6*20*Math.log10(2))<.03);}
 assert.equal(lowCutResponse({on:true,frequency:null,slope:24},80),null);assert.equal(lowCutResponse({on:true,frequency:80,slope:7},80),null);
 for(const frequency of [20,80,400,2000])for(const slope of [6,12,18,24])for(const hz of [20,100,1000,20000])assert.ok(Number.isFinite(lowCutResponse({on:true,frequency,slope},hz)));
});
test('channel response applies low-cut independently of EQ bypass and excludes disabled filters',()=>{
 const eq={bands:[{type:'bell',f:1000,g:6,q:2}],unsupported:false},cut={on:true,frequency:100,slope:24};
 close(channelEqResponse(eq,true,cut,80),eqResponse(eq.bands,80)+lowCutResponse(cut,80));
 close(channelEqResponse(eq,false,cut,80),lowCutResponse(cut,80));
 close(channelEqResponse(eq,true,{...cut,on:false},80),eqResponse(eq.bands,80));
 close(channelEqResponse(eq,false,{...cut,on:false},80),0);
 close(channelEqResponse(null,false,cut,80),lowCutResponse(cut,80));
 assert.equal(channelEqResponse(null,true,cut,80),null);assert.equal(channelEqResponse(eq,true,{...cut,slope:null},80),null);assert.equal(channelEqResponse({unsupported:true,bands:[]},true,cut,80),null);
});
