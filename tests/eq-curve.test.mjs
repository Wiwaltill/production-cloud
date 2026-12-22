import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wingEq,m32Eq,eqResponse} from '../public/assets/eq-curve.mjs';
import {parseWing} from '../public/assets/show-overview.mjs';
import {parseM32} from '../public/assets/m32-scene.mjs';
test('bell response has saved gain at centre, Q changes width and cascades add in dB',()=>{
 const bell={type:'bell',f:1000,g:6,q:2};
 assert.ok(Math.abs(eqResponse([bell],1000)-6)<1e-8);
 assert.ok(eqResponse([{...bell,q:4}],500)<eqResponse([bell],500));
 assert.ok(Math.abs(eqResponse([bell,bell],1000)-12)<1e-8);
 assert.ok(Math.abs(eqResponse([{...bell,g:0}],500))<1e-8);
 assert.ok(Math.abs(eqResponse([{...bell,g:-6}],1000)+6)<1e-8);
});
test('shelves and cuts affect the correct frequency side and remain finite',()=>{
 const shelf={type:'lowShelf',f:1000,g:6,q:.7};
 assert.ok(eqResponse([shelf],20)>5.9);assert.ok(Math.abs(eqResponse([shelf],20000))<.1);
 assert.ok(eqResponse([{...shelf,type:'highShelf'}],20000)>5.9);
 assert.ok(eqResponse([{...shelf,type:'lowCut'}],20)<-40);
 assert.ok(eqResponse([{...shelf,type:'highCut'}],20000)<-40);
 for(const type of ['bell','lowShelf','highShelf','lowCut','highCut'])for(const f of [20,1000,20000])assert.ok(Number.isFinite(eqResponse([{...shelf,type}],f)));
});
test('WING preserves saved bypassed EQ and refuses unsupported model/mix/invalid bands',()=>{
 const eq={on:false,mdl:'STD',mix:100,lf:80,lg:3,lq:.7,leq:'SHV','1f':1000,'1g':-4,'1q':2};
 const model=parseWing(new TextEncoder().encode(JSON.stringify({type:'snapshot.11',ae_data:{ch:{1:{name:'Test',eq}}}})));
 const curve=model.sections[0].stripData[1].eqCurve;assert.equal(curve.bands.length,2);assert.deepEqual(curve.bands.map(b=>b.label),['LF','1']);assert.equal(curve.unsupported,false);assert.equal(model.sections[0].stripData[1].eq,false);
 assert.equal(wingEq({...eq,mdl:'OTHER'}).unsupported,true);assert.equal(wingEq({...eq,mix:50}).unsupported,true);assert.equal(wingEq({...eq,'1q':0}).unsupported,true);assert.equal(wingEq(undefined),null);
});
test('M32 parses kHz notation and band modes without inventing absent EQ data',()=>{
 const records=new Map([['/ch/01/eq/1',['PEQ','1k97','-3.00','2.0']],['/ch/01/eq/2',['HShv','10k02','2.00','0.7']]]);
 const curve=m32Eq(records,'/ch/01');assert.equal(curve.bands[0].f,1970);assert.deepEqual(curve.bands.map(b=>b.label),['1','2']);assert.equal(curve.bands[1].f,10020);assert.equal(curve.bands[1].type,'highShelf');assert.equal(m32Eq(records,'/ch/02'),null);
 const bytes=new TextEncoder().encode('#4.0# "EQ test"\n/ch/01/config "Vocal" 1 RD 1\n/ch/01/eq OFF\n/ch/01/eq/1 PEQ 1k97 -3.00 2.0\n');
 assert.equal(parseM32(bytes).sections[0].stripData[1].eqCurve.bands[0].f,1970);
 records.set('/ch/01/eq/3',['VEQ','100','3','1']);assert.equal(m32Eq(records,'/ch/01').unsupported,true);
});
