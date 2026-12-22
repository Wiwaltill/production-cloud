import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseWing} from '../public/assets/show-overview.mjs';
const bytes=readFileSync(new URL('./fixtures/shows/sample.snap',import.meta.url));
const encode=value=>new TextEncoder().encode(JSON.stringify(value));
test('WING overview resolves sources, alternate input, mute, fader and active sends',()=>{
 const view=parseWing(bytes),rows=view.sections[0].rows;
 assert.equal(view.title,'WING');assert.equal(rows.length,2);
 assert.deepEqual(rows[0],['1','Gesang','LCL 1','Lead Vocal','M','Nein','-3','PA (0 dB) · Monitor (-6 dB, PRE)']);
 assert.deepEqual(rows[1].slice(0,7),['2','Gitarre','A 2','Gitarre','ST','Ja','−∞']);
 assert.deepEqual(view.sections.map(section=>section.title),['Kanäle','Busse','Main']);
});
test('WING snippets mark incomplete data and do not invent missing values',()=>{
 const view=parseWing(encode({type:'snippet.10',ae_data:{ch:{'5':{name:'Nur Name'}}}}));
 assert.equal(view.warnings.length,1);assert.deepEqual(view.sections[0].rows[0].slice(2,7),['–','–','–','–','–']);
});
test('Unsupported, malformed, oversized and excessively nested show files fail clearly',()=>{
 for(const value of ['not json',JSON.stringify({channels:[1]}),JSON.stringify({type:'snapshot.11',ae_data:{}})])assert.throws(()=>parseWing(new TextEncoder().encode(value)),/WING|Kanal/);
 assert.throws(()=>parseWing(new Uint8Array(8*1024*1024+1)),/8 MB/);
 let root={};for(let i=0;i<70;i++)root={nested:root};assert.throws(()=>parseWing(encode(root)),/komplex/);
});
function completeWing(){return {type:'snapshot.11',ae_data:{io:{altsw:false,in:{USR:{'1':{user:{grp:'BUS',in:4}}}},out:{LCL:{'1':{grp:'BUS',in:3}}}},ch:{'1':{name:'Off',in:{set:{altsrc:false},conn:{grp:'OFF',in:1,altgrp:'OFF',altin:1}},mute:false,fdr:0},'2':{name:'Muted but assigned',in:{set:{altsrc:false},conn:{grp:'LCL',in:1}},mute:true,fdr:-144,send:{'1':{on:true,lvl:-144}}},'3':{in:{set:{altsrc:false},conn:{grp:'LCL',in:2,altgrp:'MTX',altin:3}}}},aux:{},bus:{'1':{},'2':{name:'Named but unassigned'},'3':{},'4':{}},main:{'1':{send:{MX1:{on:true,lvl:-10}}}},mtx:{'1':{},'2':{},'3':{}}}};}
test('WING OFF inputs and unassigned buses/matrices are identified independently of mute or fader',()=>{
 const view=parseWing(encode(completeWing())),section=name=>view.sections.find(section=>section.title===name).stripData;
 assert.equal(section('Kanäle')['1'].inactiveReason,'OFF');assert.equal(section('Kanäle')['2'].inactiveReason,'');
 assert.equal(section('Busse')['1'].inactiveReason,'');assert.equal(section('Busse')['2'].inactiveReason,'Unbelegt');
 assert.equal(section('Busse')['3'].inactiveReason,'Unbelegt');assert.equal(section('Busse')['4'].inactiveReason,'Unbelegt');
 assert.equal(section('Matrizen')['1'].inactiveReason,'');assert.equal(section('Matrizen')['2'].inactiveReason,'Unbelegt');assert.equal(section('Matrizen')['3'].inactiveReason,'Unbelegt');
});
test('WING source OFF respects the saved global Main/Alt switch',()=>{
 const root=completeWing();root.ae_data.ch={'1':{in:{set:{altsrc:true},conn:{grp:'LCL',in:1,altgrp:'OFF',altin:1}}}};
 const main=parseWing(encode(root)).sections[0];assert.equal(main.stripData['1'].inactiveReason,'');assert.equal(main.rows[0][2],'LCL 1');
 root.ae_data.io.altsw=true;const alt=parseWing(encode(root)).sections[0];assert.equal(alt.stripData['1'].inactiveReason,'OFF');
});
test('Partial WING snapshots and snippets never infer unused buses from absent assignments',()=>{
 const root=completeWing();root.type='snippet.10';assert.equal(parseWing(encode(root)).sections.find(section=>section.title==='Busse').stripData['2'].inactiveReason,'');
 root.type='snapshot.11';delete root.ae_data.io.out;assert.equal(parseWing(encode(root)).sections.find(section=>section.title==='Matrizen').stripData['2'].inactiveReason,'');
});

test('WING matrix direct inputs count as feeds while output patches alone do not',()=>{
 const root=completeWing();root.ae_data.mtx['2'].dir={on:true};root.ae_data.mtx['3'].dir={on:true,in:'OFF'};
 const strips=parseWing(encode(root)).sections.find(section=>section.title==='Matrizen').stripData;assert.equal(strips['2'].inactiveReason,'');assert.equal(strips['3'].inactiveReason,'Unbelegt');
});
