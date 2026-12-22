import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseM32} from '../public/assets/m32-scene.mjs';
import {m32FxFixture} from './helpers/m32-fx-fixture.mjs';
const parse=source=>parseM32(new TextEncoder().encode(source));
const returns=source=>parse(source).sections.find(section=>section.title==='FX-Returns').stripData;
const base=m32FxFixture();
test('idle FX returns at native 0 dB and alternating stereo pan are grey without phantom Main feed',()=>{
 const scene=parse(base),fx=scene.sections.find(s=>s.title==='FX-Returns');assert.equal(fx.rows.length,8);
 for(let i=1;i<=8;i++){assert.equal(fx.stripData[i].inactiveReason,'Unbelegt');assert.equal(fx.stripData[i].fader,0);}
 assert.equal(scene.sections.find(s=>s.title==='Main').stripData.LR.inactiveReason,'Unbelegt');
 for(const [id,name] of [['01','FX 1 L'],['02','FX1R'],['03','FX-Returns 3'],['04','FX Return 4']])assert.equal(returns(base.replace('/fxrtn/'+id+'/config ""','/fxrtn/'+id+'/config "'+name+'"'))[Number(id)].inactiveReason,'Unbelegt');
});
test('either FX rack input with a usable bus feed preserves both stereo returns',()=>{
 for(const kind of ['ch','auxin','fxrtn']){
  const source=base.replace('/'+kind+'/01/mix/13 ON -oo 0 POST 0','/'+kind+'/01/mix/13 ON -12 0 POST 0');
  assert.equal(returns(source)[1].inactiveReason,'');assert.equal(returns(source)[2].inactiveReason,'');assert.equal(returns(source)[3].inactiveReason,'Unbelegt');
 }
 const right=base.replace('/fx/1/source MIX13 MIX13','/fx/1/source MIX13 MIX14').replace('/ch/01/mix/14 ON -oo','/ch/01/mix/14 ON -6');assert.equal(returns(right)[1].inactiveReason,'');assert.equal(returns(right)[2].inactiveReason,'');
 const evenGroup=base.replace('/fx/1/source MIX13 MIX13','/fx/1/source MIX14 MIX14').replace('/ch/01/mix/13 ON -oo 0 POST 0','/ch/01/mix/13 ON -oo 0 GRP 0');assert.equal(returns(evenGroup)[1].inactiveReason,'');
 const group=base.replace('/ch/01/mix/13 ON -oo 0 POST 0','/ch/01/mix/13 ON -oo 0 GRP 0');assert.equal(returns(group)[1].inactiveReason,'');
});
test('named, edited or assigned FX returns are never hidden merely because their rack is unfed',()=>{
 for(const [from,to] of [['/fxrtn/01/config ""','/fxrtn/01/config "Vocal Reverb"'],['/fxrtn/01/eq OFF','/fxrtn/01/eq ON'],['/fxrtn/01/eq/1 PEQ 1000 +0.00','/fxrtn/01/eq/1 PEQ 1000 +3.00'],['/fxrtn/01/mix ON 0 ON -100','/fxrtn/01/mix ON -6 ON -100'],['/fxrtn/01/mix ON 0 ON -100','/fxrtn/01/mix ON 0 ON 0'],['/fxrtn/01/grp %00000000','/fxrtn/01/grp %00000001'],['/fxrtn/01/mix/01 ON -oo 0 POST 0','/fxrtn/01/mix/01 ON -12 0 POST 0']])assert.equal(returns(base.replace(from,to))[1].inactiveReason,'');
 assert.equal(returns(base.replace('/fxrtn/01/mix ON 0 ON -100','/fxrtn/01/mix ON -oo ON -100'))[1].inactiveReason,'Unbelegt');
});
test('partial scenes, unknown FX types, insert and main sources remain visible conservatively',()=>{
 for(const source of [base.replace('/ch/32/config "" 1 OFF 32\n',''),base.replace('/ch/32/mix/13 ON -oo 0 POST 0\n',''),base.replace('/bus/13/config "MixBus 13" 1 OFF\n',''),base.replace('/fx/1/source MIX13 MIX13\n',''),base.replace('/fx/1/source MIX13 MIX13','/fx/1/source INS INS'),base.replace('/fx/1/source MIX13 MIX13','/fx/1/source M/C M/C'),base.replace('/fx/1 HALL','/fx/1 UNKNOWN'),base.replace('/ch/32/mix/13 ON -oo 0 POST 0','/ch/32/mix/13 ON -oo')]){assert.equal(returns(source)[1].inactiveReason,'');assert.equal(returns(source)[2].inactiveReason,'');}
 assert.equal(returns(base.replace('/fxrtn/01/eq/4 HShv 1000 +0.00 2.0\n',''))[1].inactiveReason,'');
});
