import {test} from 'node:test';
import assert from 'node:assert/strict';
import {qlDsp,qlFrequency,qlQuality} from '../public/assets/ql-dsp.mjs';
import {yamahaClfFixture} from './helpers/yamaha-fixture.mjs';
const memory=()=>yamahaClfFixture().subarray(60,60+39452);
test('QL input processing preserves native signed Pan, frequency ladder, signed tenths and Q index',()=>{
 const dsp=qlDsp(memory(),0),eq=dsp.yamahaEq.banks[0];assert.equal(dsp.pan,-21/63*100);assert.equal(dsp.panLabel,'Pan L21');assert.equal(eq.model,'PRECISE');assert.equal(eq.on,true);assert.equal(eq.complete,true);
 assert.deepEqual(eq.bands[1],{label:'LOW MID',type:'bell',f:400,g:-4.5,q:3.2,bypass:false});
 for(const [index,hz] of [[4,20],[28,80],[36,125],[48,250],[56,400],[72,1000],[96,4000],[112,10000],[124,20000]])assert.equal(qlFrequency(index),hz);
 for(const [index,q] of [[0,10],[3,7],[14,2],[18,1.25],[23,.7],[40,.1]])assert.equal(qlQuality(index),q);
});
test('QL processing is independent per slot, Pan direction and EQ band, with explicit modern bypass',()=>{
 const body=memory(),view=new DataView(body.buffer,body.byteOffset,body.byteLength);body[2491]=42;view.setInt16(7748+2,35,false);body[38584]=2;
 const second=qlDsp(body,1);assert.equal(second.pan,42/63*100);assert.equal(second.panLabel,'Pan R42');assert.equal(second.yamahaEq.banks[0].model,'PRECISE');assert.equal(second.yamahaEq.banks[0].bands[0].type,'lowShelf');assert.equal(second.yamahaEq.banks[0].bands[0].q,3.2);assert.equal(second.yamahaEq.banks[0].bands[1].bypass,true);assert.equal(second.yamahaEq.banks[0].bands[1].g,3.5);assert.equal(qlDsp(body,0).yamahaEq.banks[0].bands[1].bypass,false);
});
test('QL absent or out-of-range processing never produces a plausible substitute curve',()=>{
 const body=memory();body[2490]=127;body[7256]=255;body[7556]=255;body[38284]=99;
 const dsp=qlDsp(body,0);assert.equal(dsp.pan,undefined);assert.equal(dsp.yamahaEq.banks[0].complete,false);assert.equal(dsp.yamahaEq.banks[0].model,null);assert.equal(dsp.yamahaEq.banks[0].bands[0].f,null);assert.equal(dsp.yamahaEq.banks[0].bands[1].q,null);
 for(const v of [-1,0,3,125,255,NaN])assert.equal(qlFrequency(v),null);for(const v of [-1,41,255,NaN])assert.equal(qlQuality(v),null);
 assert.deepEqual(qlDsp(body.subarray(0,100),0),{});assert.deepEqual(qlDsp(body,96),{});body[17]=6;assert.deepEqual(qlDsp(body,0),{});
});
test('QL legacy shelving has no invented editable Q, and filters without a confirmed slope suppress the curve',()=>{
 const body=memory();body[38284]=3;body[6908]=1;body[6932]=1;let bank=qlDsp(body,0).yamahaEq.banks[0];assert.equal(bank.model,'LEGACY');assert.equal(bank.variant,'Typ II');assert.equal(bank.bands[0].type,'lowShelf');assert.equal(bank.bands[0].q,null);assert.equal(bank.bands[0].curveQ,Math.SQRT1_2);
 body[6932]=2;body[7124]=1;bank=qlDsp(body,0).yamahaEq.banks[0];assert.equal(bank.bands[0].type,'lowCut');assert.equal(bank.bands[0].filterOn,true);assert.equal(bank.complete,false);
});
test('QL band and slot boundaries retain extreme native values and independent masks',()=>{
 const body=memory(),view=new DataView(body.buffer,body.byteOffset,body.byteLength),slot=87;body[2490+slot]=193;body[6920+Math.floor(slot/8)]&=~(1<<(slot%8));body[38572+36+Math.floor(slot/8)]|=1<<(slot%8);
 const at=7160+3*396;body[at+slot]=40;body[at+96+slot]=124;view.setInt16(at+192+2*slot,180,false);
 const dsp=qlDsp(body,slot),bank=dsp.yamahaEq.banks[0];assert.equal(dsp.panLabel,'Pan/Balance L63');assert.equal(dsp.pan,-100);assert.equal(bank.on,false);assert.equal(bank.bands[3].f,20000);assert.equal(bank.bands[3].q,.1);assert.equal(bank.bands[3].g,18);assert.equal(bank.bands[3].bypass,true);assert.equal(bank.bands[2].bypass,false);assert.equal(qlDsp(body,86).yamahaEq.banks[0].on,true);
});
