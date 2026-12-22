import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wingDynamics,m32Dynamics} from '../public/assets/dynamics-preview.mjs';
import {parseWing} from '../public/assets/show-overview.mjs';
import {parseM32} from '../public/assets/m32-scene.mjs';
const value=(model,key,group='Einstellungen')=>model.rows.find(r=>r.key===key&&r.group===group)?.value;
test('WING preserves dynamics, gate, sidechain, crossover and model-specific saved parameters',()=>{
 const strip={dyn:{on:false,mdl:'COMP',thr:-10,ratio:3,att:50,hld:20,rel:150,gain:0,mix:80,auto:true,custom:{foo:7}},dynsc:{type:'OFF',f:1000,q:2,src:'SELF'},dynxo:{depth:6,type:'OFF'},gate:{on:true,mdl:'GATE',thr:-40,range:40,att:10,hld:10,rel:200,ratio:'1:3'}};
 const dyn=wingDynamics(strip,'dyn'),gate=wingDynamics(strip,'gate');assert.equal(dyn.on,false);assert.equal(gate.on,true);
 assert.equal(value(dyn,'thr'),'-10 dB');assert.equal(value(dyn,'ratio'),'3 : 1');assert.equal(value(dyn,'mix'),'80 %');assert.equal(value(dyn,'auto'),'An');assert.equal(value(dyn,'custom.foo'),'7');
 assert.equal(value(dyn,'f','Sidechain'),'1.000 Hz');assert.equal(value(dyn,'depth','Crossover'),'6');assert.equal(value(gate,'range'),'40 dB');assert.equal(value(gate,'ratio'),'1:3');
 const m=parseWing(new TextEncoder().encode(JSON.stringify({type:'snapshot.11',ae_data:{ch:{1:strip}}})));
 assert.equal(value(m.sections[0].stripData[1].dynamics,'hld'),'20 ms');assert.equal(value(m.sections[0].stripData[1].gateSettings,'rel'),'200 ms');
});
test('M32 channel and bus dynamics decode 15 fields including key source and all timing values',()=>{
 const records=new Map([['/ch/01/dyn',['ON','COMP','RMS','LOG','-18.0','4.0','3','2.00','15','20.0','150','POST','7','80','OFF']],['/ch/01/dyn/filter',['ON','LC12','1k97']],['/ch/01/dyn/new',['hello','12']]]);
 const m=m32Dynamics(records,'/ch/01','dyn');assert.equal(m.on,true);assert.equal(value(m,'thr'),'-18 dB');assert.equal(value(m,'att'),'15 ms');assert.equal(value(m,'hld'),'20 ms');assert.equal(value(m,'rel'),'150 ms');assert.equal(value(m,'keysrc'),'7');assert.equal(value(m,'mix'),'80 %');assert.equal(value(m,'auto'),'Aus');assert.equal(value(m,'knee'),'3');assert.equal(value(m,'filter.2','Sidechain-Filter'),'1.970 Hz');assert.equal(value(m,'new.1','Weitere Werte'),'12');
 records.set('/bus/01/dyn',records.get('/ch/01/dyn'));assert.equal(value(m32Dynamics(records,'/bus/01','dyn'),'mix'),'80 %');
});
test('M32 matrix and main dynamics have no keysrc slot: mix and auto do not shift',()=>{
 for(const path of ['/mtx/01','/main/st','/main/m']){
  const records=new Map([[path+'/dyn',['OFF','COMP','PEAK','LIN','-6','2.0','1','0','10','30','200','PRE','60','ON']]]),m=m32Dynamics(records,path,'dyn');
  assert.equal(value(m,'keysrc'),undefined);assert.equal(value(m,'mix'),'60 %');assert.equal(value(m,'auto'),'An');
 }
});
test('M32 gate values and raw filter identifiers are preserved without inventing missing values',()=>{
 const path='/ch/01',records=new Map([[path+'/gate',['OFF','EXP3','-40','60','10','50.2','258','0']],[path+'/gate/filter',['OFF','3.0','990.9']]]),gate=m32Dynamics(records,path,'gate');
 assert.equal(value(gate,'mode'),'EXP3');assert.equal(value(gate,'range'),'60 dB');assert.equal(value(gate,'hld'),'50,2 ms');assert.equal(value(gate,'keysrc'),'Self (0)');assert.equal(value(gate,'filter.1','Sidechain-Filter'),'3');assert.equal(value(gate,'filter.2','Sidechain-Filter'),'990,9 Hz');
 assert.equal(m32Dynamics(new Map(),path,'dyn'),null);assert.equal(wingDynamics({},'gate'),null);assert.equal(wingDynamics({dyn:{thr:-12}},'dyn').on,null);
 const parsed=parseM32(new TextEncoder().encode('#4.0# "Test"\n/ch/01/config "Vocal" 1 RD 1\n/ch/01/gate OFF GATE -40 60 10 50.2 258 0\n'));
 assert.equal(value(parsed.sections[0].stripData[1].gateSettings,'thr'),'-40 dB');
});
test('oversized WING processor data is explicitly marked and unknown status stays unknown',()=>{
 const dyn={on:'unknown',...Object.fromEntries(Array.from({length:300},(_,i)=>['parameter'+i,i]))},m=wingDynamics({dyn},'dyn');
 assert.equal(m.rows.length,256);assert.equal(m.truncated,true);assert.equal(m.on,null);
 assert.equal(wingDynamics({dyn:{on:1}},'dyn').on,true);assert.equal(wingDynamics({dyn:{on:0}},'dyn').on,false);
});
