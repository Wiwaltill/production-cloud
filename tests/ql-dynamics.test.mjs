import {test} from 'node:test';
import assert from 'node:assert/strict';
import {qlDsp} from '../public/assets/ql-dsp.mjs';
import {qlTimeValues} from '../public/assets/ql-dynamics-time.mjs';
import {transferParameters,transferOutput} from '../public/assets/dynamics-curve.mjs';
import {yamahaClfFixture} from './helpers/yamaha-fixture.mjs';
const memory=()=>yamahaClfFixture().subarray(60,60+39452);
const field=(model,key)=>model.rows.find(row=>row.group==='Einstellungen'&&row.key===key)?.raw;
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ≈ ${b}`);
test('QL Gate and Compressor decode independent native blocks, units, time indices and sidechain',()=>{
 const {gateSettings:gate,dynamics:comp}=qlDsp(memory(),0);assert.equal(gate.slotLabel,'DYN 1');assert.equal(comp.slotLabel,'DYN 2');assert.equal(field(gate,'mode'),'GATE');assert.equal(field(comp,'mode'),'COMP');
 assert.equal(field(gate,'thr'),-41);assert.equal(field(gate,'range'),-36);assert.equal(field(gate,'att'),8);assert.equal(field(comp,'thr'),-21);assert.equal(field(comp,'ratio'),4);assert.equal(field(comp,'mgain'),1.2);assert.equal(field(comp,'knee'),2);assert.equal(field(comp,'att'),15);
 assert.equal(field(gate,'hld').index,60);assert.equal(field(gate,'hld').at48,2.33);assert.equal(field(comp,'rel').at48,229);assert.equal(gate.rows.find(r=>r.key==='keysrc').value,'SELF POST EQ');assert.equal(gate.rows.find(r=>r.key==='filter.freq').raw,80);assert.equal(gate.rows.find(r=>r.key==='filter.q').raw,.7);
});
test('QL timing uses explicit native display stages for both rates, not a guessed source sample rate',()=>{
 assert.deepEqual(qlTimeValues(60,true),{index:60,at48:2.33,at44:2.56});assert.equal(qlTimeValues(215,true).at48,1960);assert.equal(qlTimeValues(159).at48,42300);assert.equal(qlTimeValues(44).at48,304);
 for(const i of [-1,216,255,1.5,NaN])assert.equal(qlTimeValues(i,true),null);assert.equal(qlTimeValues(160),null);
});
test('QL curves include native threshold, finite gate range, ratio, output gain and saved knee',()=>{
 const dsp=qlDsp(memory(),0),gate=transferParameters(dsp.gateSettings),comp=transferParameters(dsp.dynamics);assert.equal(gate.range,36);assert.equal(gate.mix,1);close(transferOutput(gate,-50),-86);close(transferOutput(gate,-40),-40);
 assert.equal(comp.kneeIndex,2);assert.equal(comp.ratio,4);close(transferOutput(comp,0),-21+21/4+1.2);
 for(const input of [-80,-40,-20,0])assert.ok(Number.isFinite(transferOutput(comp,input)));
});
test('QL hard limiting and fully closed gates retain infinity as a native setting',()=>{
 const body=memory();body[6116]=15;body[6308]=0;body.writeInt8(-70,4328);const dsp=qlDsp(body,0);assert.equal(field(dsp.dynamics,'ratio'),Infinity);assert.equal(field(dsp.gateSettings,'range'),-Infinity);
 const comp=transferParameters(dsp.dynamics),gate=transferParameters(dsp.gateSettings);assert.equal(comp.ratio,Infinity);close(transferOutput(comp,0),-19.8);assert.equal(transferOutput(gate,-60),-Infinity);close(transferOutput(gate,-40),-40);
});
test('QL DYN1 compressor uses its own model, masks and output gain rather than gate defaults',()=>{
 const body=memory();body[3716+87]=2;body[4712+87]=35;body[4616+87]=5;body[4808+87]=0;body[3704+10]&=127;
 const dsp=qlDsp(body,87),comp=dsp.gateSettings;assert.match(comp.title,/Kompressor/);assert.equal(comp.on,false);assert.equal(field(comp,'mgain'),3.5);assert.equal(transferParameters(comp).ratio,2);assert.equal(transferParameters(comp).gain,3.5);assert.equal(qlDsp(body,86).gateSettings.on,true);
});
test('Unsupported QL models, invalid parameters and AutoOn keep raw values without a substitute curve',()=>{
 for(const [at,value] of [[3716,1],[3716,255],[4904,-721],[4808,8],[4616,16],[4712,181]]){
  const body=memory();if(at===4904)body.writeInt16BE(value,at);else body[at]=value;if([4808,4616,4712].includes(at))body[3716]=2;const gate=qlDsp(body,0).gateSettings;assert.ok(transferParameters(gate).reason);assert.ok(gate.rows.some(row=>row.group==='Gespeicherte Rohwerte'));
 }
 const body=memory();body[5312]=1;assert.match(transferParameters(qlDsp(body,0).dynamics).reason,/AutoOn/);
});
