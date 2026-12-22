import {test} from 'node:test';
import assert from 'node:assert/strict';
import {transferParameters,transferOutput} from '../public/assets/dynamics-curve.mjs';
import {wingDynamics,m32Dynamics} from '../public/assets/dynamics-preview.mjs';
const compressor=(extra={})=>wingDynamics({dyn:{on:true,mdl:'COMP',thr:-20,ratio:4,knee:0,gain:0,mix:100,...extra}},'dyn');
const gate=(extra={})=>wingDynamics({gate:{on:true,mdl:'GATE',thr:-40,range:40,ratio:'1:3',gain:0,mix:100,...extra}},'gate');
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,`${actual} ≈ ${expected}`);
test('compressor transfer follows 1:1 below threshold and saved ratio above it',()=>{
 const curve=transferParameters(compressor());close(transferOutput(curve,-40),-40);close(transferOutput(curve,-20),-20);close(transferOutput(curve,0),-15);
 close(transferOutput(transferParameters(compressor({ratio:1})),0),0);
 close(transferOutput(transferParameters(compressor({gain:6})),0),-9);
 assert.equal(transferParameters(compressor({on:false})).ratio,4,'bypass does not discard the stored curve');
});
test('parallel dry/wet mix is summed as amplitudes, not averaged in dB',()=>{
 close(transferOutput(transferParameters(compressor({mix:0})),0),0);
 const value=transferOutput(transferParameters(compressor({mix:50})),0);
 close(value,20*Math.log10(.5+.5*10**(-15/20)));assert.notEqual(value,-7.5);
});
test('WING gate expansion uses 1:N ratio and limits attenuation to Range',()=>{
 const aux=wingDynamics({dyn:{on:true,mdl:'GATE',thr:-40,range:40,ratio:'1:3',gain:0,mix:100}},'dyn');assert.equal(transferParameters(aux).mode,'gate');assert.equal(aux.title,'Gate');
 const curve=transferParameters(gate());close(transferOutput(curve,-30),-30);close(transferOutput(curve,-45),-55);close(transferOutput(curve,-80),-120);
 close(transferOutput(transferParameters(gate({ratio:'1:1.5'})),-50),-55);
 close(transferOutput(transferParameters(gate({range:0})),-60),-60);
 const hard=transferParameters(gate({ratio:'gate'}));assert.equal(hard.ratio,Infinity);close(transferOutput(hard,-40.001),-80.001);close(transferOutput(hard,-40),-40);
});
test('native M32 gate and expansion modes do not invent mix or gain fields',()=>{
 for(const mode of ['GATE','EXP2','EXP3','EXP4']){
  const data=m32Dynamics(new Map([['/ch/01/gate',['ON',mode,'-40','60','10','50','200','0']]]),'/ch/01','gate'),curve=transferParameters(data);
  assert.equal(curve.ratio,mode==='GATE'?Infinity:Number(mode.slice(3)));close(transferOutput(curve,-35),-35);
  close(transferOutput(curve,-50),mode==='GATE'?-110:-40-10*Number(mode.slice(3)));
 }
});
test('unsupported models, auto gain, partial and invalid parameters never produce fictional curves',()=>{
 for(const extra of [{mdl:'VINTAGE'},{mdl:'EXP'},{ratio:0},{ratio:'junk'},{thr:NaN},{thr:20},{knee:undefined},{knee:-1},{knee:6},{knee:2.5},{knee:'unknown'},{gain:undefined},{mix:101}])assert.ok(transferParameters(compressor(extra)).reason);
 for(const extra of [{ratio:'unknown'},{range:-1},{gain:undefined},{mix:undefined}])assert.ok(transferParameters(gate(extra)).reason);
 const m32=m32Dynamics(new Map([['/main/st/dyn',['OFF','COMP','PEAK','LOG','-20','4.0','3','2','10','20','150','POST','100','ON']]]),'/main/st','dyn');assert.match(transferParameters(m32).reason,/Auto-Gain/);
 assert.ok(transferParameters(wingDynamics({dyn:{on:true,mdl:'COMP'}},'dyn')).reason);
});
test('raw numeric data remains independent of localized labels and timing does not change static response',()=>{
 const data=compressor({att:10,hld:20,rel:150,knee:3}),curve=transferParameters(data);for(const row of data.rows)row.value='Anzeige geändert';close(transferOutput(transferParameters(data),0),transferOutput(curve,0));
 close(transferOutput(transferParameters(compressor({att:100,hld:999,rel:1000,knee:3})),0),-15);
 for(const model of [compressor(),compressor({gain:-60,mix:1}),gate({gain:60,range:120}),gate({ratio:'gate'})])for(let x=-120;x<=0;x++)assert.ok(Number.isFinite(transferOutput(transferParameters(model),x)));
});

test('saved knee 0 stays hard while higher stages widen the declared soft transition',()=>{
 let previous=-20;
 for(let knee=0;knee<=5;knee++){
  const curve=transferParameters(compressor({knee}));assert.equal(curve.kneeIndex,knee);assert.equal(curve.kneeWidth,knee*4);
  const atThreshold=transferOutput(curve,-20);if(knee)assert.ok(atThreshold<previous);previous=atThreshold;
  close(transferOutput(curve,-40),-40);close(transferOutput(curve,0),-15);
 }
 close(transferOutput(transferParameters(compressor({knee:3})),-20),-21.125);
});
test('soft knee joins both asymptotes continuously with matching slopes',()=>{
 for(const knee of [1,2,3,4,5]){
  const curve=transferParameters(compressor({knee})),lo=curve.threshold-curve.kneeWidth/2,hi=curve.threshold+curve.kneeWidth/2,h=1e-4;
  close(transferOutput(curve,lo),lo);close(transferOutput(curve,hi),curve.threshold+(hi-curve.threshold)/curve.ratio);
  for(const join of [lo,hi])assert.ok(Math.abs((transferOutput(curve,join)-transferOutput(curve,join-h))/h-(transferOutput(curve,join+h)-transferOutput(curve,join))/h)<.0001);
 }
});
test('soft knee preserves unity ratio and applies gain and parallel mix after the curved transfer',()=>{
 const curve=transferParameters(compressor({knee:5,ratio:1}));for(let input=-80;input<=0;input++)close(transferOutput(curve,input),input);
 const full=transferParameters(compressor({knee:3})),gain=transferParameters(compressor({knee:3,gain:6}));close(transferOutput(gain,-20),transferOutput(full,-20)+6);
 const mixed=transferParameters(compressor({knee:3,gain:6,mix:50})),delta=transferOutput(gain,-20)+20;close(transferOutput(mixed,-20),-20+20*Math.log10(.5+.5*10**(delta/20)));
});
test('WING and M32 knee indices use raw values, retain bypass and never modify gate curves',()=>{
 const native=m32Dynamics(new Map([['/ch/01/dyn',['OFF','COMP','RMS','LOG','-20','4.0','3','0','10','20','150','POST','0','100','OFF']]]),'/ch/01','dyn'),curve=transferParameters(native);
 assert.equal(curve.kneeIndex,3);close(transferOutput(curve,-20),-21.125);
 const bypass=compressor({on:false,knee:3});for(const row of bypass.rows)row.value='Anzeige geändert';close(transferOutput(transferParameters(bypass),-20),-21.125);
 const gateCurve=transferParameters(gate({knee:5}));assert.equal(gateCurve.kneeWidth,0);close(transferOutput(gateCurve,-45),-55);
});
