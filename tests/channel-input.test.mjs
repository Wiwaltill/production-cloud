import {test} from 'node:test';
import assert from 'node:assert/strict';
import {panPosition} from '../public/assets/channel-input.mjs';
import {parseWing} from '../public/assets/show-overview.mjs';
import {parseM32} from '../public/assets/m32-scene.mjs';
const encode=value=>new TextEncoder().encode(value);
const scene=(token='AN1-8',slot=1,extra='',mode='REC')=>`#4.0# "Gain test"\n/config/routing ${mode}\n/config/routing/IN ${token} AN9-16 AN17-24 AN25-32 AUX1-4\n/config/routing/PLAY CARD1-8 CARD9-16 CARD17-24 CARD25-32 AUX1-4\n/ch/01/config "Vocal" 1 RD ${slot}\n/ch/01/preamp +3.0 OFF OFF 24 20\n/ch/01/mix ON -6 ON -50 OFF -oo\n${extra}`;
const first=source=>parseM32(encode(source)).sections[0].stripData[1];
test('pan endpoints, centre and fractional positions are bounded without inventing unknown values',()=>{
 for(const [pan,position] of [[-100,0],[-50,25],[0,50],[50,75],[100,100],[33.5,66.75]])assert.equal(panPosition(pan),position);
 for(const value of [undefined,null,NaN,Infinity,-101,101,'50'])assert.equal(panPosition(value),null);
});
test('M32 headamp gain follows the physical routing rather than the strip number or digital trim',()=>{
 const inputs=[['AN9-16',2,9,'Local 10'],['A17-24',1,48,'AES50-A 17'],['B41-48',8,127,'AES50-B 48']];
 for(const [bank,slot,index,source] of inputs){const data=first(scene(bank,slot,`/headamp/${String(index).padStart(3,'0')} +32.5 ON\n/headamp/000 -6 OFF\n`));assert.deepEqual(data.headamp,{gain:32.5,source,phantom:true});assert.equal(data.trim,3);assert.equal(data.pan,-50);}
 assert.equal(first(scene('AN1-8',1,'/headamp/000 +0.0 OFF\n')).headamp.gain,0);
 assert.equal(first(scene('A1-8',1,'/headamp/032 -12.0 OFF\n')).headamp.gain,-12);
});
test('M32 unknown routes, digital inputs and absent headamp records never borrow a local gain',()=>{
 const headamp='/headamp/000 +48.0 ON\n';
 for(const text of [scene('AN1-8',1,headamp,'PLAY'),scene('CARD1-8',1,headamp),scene('UIN1-8',1,headamp),scene('AN1-8',39,headamp),scene('AN1-8',41,headamp),scene('AN1-8',49,headamp),scene('AN1-8',0,headamp),scene('AN1-8',1,headamp).replace('/config/routing REC\n','')])assert.equal(first(text).headamp,null);
 assert.deepEqual(first(scene()).headamp,{gain:null,source:'Local 1',phantom:null});
});
test('WING gain uses the selected physical source including global and per-strip alternate selection',()=>{
 const data={io:{in:{LCL:{1:{g:22.5}},A:{2:{g:36}},USB:{1:{}}}},ch:{1:{in:{set:{trim:-2,altsrc:true},conn:{grp:'LCL',in:1,altgrp:'A',altin:2}},pan:75}}};
 const parse=()=>parseWing(encode(JSON.stringify({type:'snapshot.11',ae_data:data}))).sections[0].stripData[1];
 assert.deepEqual(parse().headamp,{gain:36,source:'A 2',phantom:null});assert.equal(parse().trim,-2);assert.equal(parse().pan,75);
 data.io.altsw=false;assert.deepEqual(parse().headamp,{gain:22.5,source:'LCL 1',phantom:null});
 delete data.io.in.LCL[1].g;assert.equal(parse().headamp.gain,null);
 data.ch[1].in.conn.grp='USB';assert.equal(parse().headamp,null);
 data.ch[1].in.conn.grp='OFF';assert.equal(parse().headamp,null);
});
test('M32 phantom follows routed headamp while polarity remains channel-local and HPF is not phase',()=>{
 for(const [bank,index] of [['AN9-16',8],['A1-8',32],['B1-8',80]]){
  const data=first(scene(bank,1,`/headamp/${String(index).padStart(3,'0')} +20 ON\n/headamp/000 +5 OFF\n`));assert.equal(data.headamp.phantom,true);assert.equal(data.polarity,false);
 }
 const inverted=first(scene('AN1-8',1,'/headamp/000 +20 OFF\n').replace('/preamp +3.0 OFF OFF','/preamp +3.0 ON OFF'));assert.equal(inverted.polarity,true);assert.equal(inverted.headamp.phantom,false);
 const lowCut=first(scene('AN1-8',1,'/headamp/000 +20 OFF\n').replace('/preamp +3.0 OFF OFF','/preamp +3.0 OFF ON'));assert.equal(lowCut.polarity,false);assert.equal(lowCut.headamp.phantom,false);
 const incomplete=first(scene().replace('/ch/01/preamp +3.0 OFF OFF 24 20\n',''));assert.equal(incomplete.headamp.phantom,null);assert.equal(incomplete.polarity,null);
 const digital=first(scene('CARD1-8',1,'/headamp/000 +48 ON\n'));assert.equal(digital.headamp,null);assert.equal(digital.polarity,false);
});
test('WING phantom and source polarity follow Main/Alt separately from the channel invert switch',()=>{
 const data={io:{in:{LCL:{1:{g:20,vph:true,pol:true}},A:{2:{g:30,vph:false,pol:false}}}},ch:{1:{in:{set:{altsrc:true,inv:true},conn:{grp:'LCL',in:1,altgrp:'A',altin:2}}}}};
 const parse=()=>parseWing(encode(JSON.stringify({type:'snapshot.11',ae_data:data}))).sections[0].stripData[1];
 assert.equal(parse().headamp.phantom,false);assert.equal(parse().polarity,true);assert.equal(parse().sourcePolarity,false);
 data.io.altsw=false;assert.equal(parse().headamp.phantom,true);assert.equal(parse().polarity,true);assert.equal(parse().sourcePolarity,true,'Double inversion retains both saved switches');
 delete data.io.in.LCL[1].vph;delete data.io.in.LCL[1].pol;delete data.ch[1].in.set.inv;assert.equal(parse().headamp.phantom,null);assert.equal(parse().polarity,null);assert.equal(parse().sourcePolarity,null);
 data.ch[1].in.set.inv=0;data.io.in.LCL[1].vph=1;assert.equal(parse().headamp.phantom,true);assert.equal(parse().polarity,false);
});
