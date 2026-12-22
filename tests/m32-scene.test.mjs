import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseM32} from '../public/assets/m32-scene.mjs';
const bytes=readFileSync(new URL('./fixtures/shows/sample.scn',import.meta.url));
const encode=value=>new TextEncoder().encode(value);
test('SCN scene fields preserve dB, routing, quoted names and inverted mute semantics',()=>{
 const view=parseM32(bytes),channel=view.sections[0];
 assert.equal(view.kind,'mixer');assert.equal(view.metadata[0][1],'Festival Test');
 assert.deepEqual(channel.rows[0],['1','Lead Vocal','AES50-A 1','–','–','Nein','-3','Main LR · Monitor (-6 dB, PRE)']);
 assert.equal(channel.rows[1][1],'Guitar "One"');assert.equal(channel.rows[1][2],'Local 9');assert.equal(channel.rows[1][5],'Ja');assert.equal(channel.rows[1][6],'−∞');
 const {dynamics,gateSettings,headamp,polarity,lowCut,...meta}=channel.stripData['1'];assert.deepEqual(lowCut,{on:false,frequency:100,slope:24});assert.equal(polarity,false);assert.equal(headamp?.source,'AES50-A 1');assert.equal(headamp?.gain,null);assert.equal(dynamics.on,false);assert.equal(gateSettings.on,true);assert.deepEqual(meta,{eqCurve:null,fader:-3,pan:0,color:'RDi',trim:3,eq:true,dyn:false,gate:true,inactiveReason:''});
 assert.equal(view.sections.find(section=>section.title==='DCAs').rows[0][6],'-2');
});
test('SCN PLAY bank, explicit unresolved user routing and missing banks are distinguished',()=>{
 const scene=new TextDecoder().decode(bytes);
 assert.equal(parseM32(encode(scene.replace('/config/routing REC','/config/routing PLAY'))).sections[0].rows[0][2],'Card 1');
 assert.match(parseM32(encode(scene.replace('RDi 1','RDi 25'))).sections[0].rows[0][2],/User In 1/);
 assert.match(parseM32(encode(scene.replace('/config/routing REC',''))).sections[0].rows[0][2],/Routing fehlt/);
});
test('SCN cannot mistake headamp gain for channel trim or infer absent channel data',()=>{
 const view=parseM32(encode('#4.0# "Test" "" %000000000 1\n/ch/01/config "Mic" 1 RD 1\n/headamp/000 +48.0 ON\n'));
 assert.equal(view.sections[0].stripData['1'].trim,null);assert.equal(view.sections[0].stripData['1'].fader,null);assert.equal(view.sections[0].rows[0][5],'–');
});
test('SCN parser handles CRLF and rejects malformed, binary, oversized and unrelated files',()=>{
 const value=new TextDecoder().decode(bytes);assert.equal(parseM32(encode(value.replaceAll('\n','\r\n'))).sections[0].rows.length,2);
 for(const source of ['not scene','#4.0# "X"\n/ch/01/config "unterminated','#4.0# "X"\n\x00','#4.0# "X"\n/no/channel 1'])assert.throws(()=>parseM32(encode(source)),/SCN|Szenenexport|Kanal/);
 assert.throws(()=>parseM32(new Uint8Array(8*1024*1024+1)),/8 MB/);
});

test('M32 default inputs, empty groups and DCA membership support the inactive filter',()=>{
 const text='#4.0# "Fixture" "" %000000000 1\n/ch/01/config "" 1 OFFi 1\n/ch/01/preamp +0 OFF OFF 24 20\n/ch/01/eq OFF\n/ch/01/dyn OFF\n/ch/01/gate OFF\n/ch/01/mix ON -oo ON +0 OFF -oo\n/ch/01/mix/01 ON -oo +0 PRE 0\n/ch/01/grp %00000000 %000000\n/bus/01/config "" 1 OFF 0\n/bus/01/mix ON 0 OFF 0 OFF -oo\n/main/st/config "PA" 1 WH\n/main/st/mix ON -oo 0\n/main/m/config "" 1 WH\n/main/m/mix ON -oo\n/dca/1/config "" 1 OFF\n/dca/1 ON 0\n';
 const view=parseM32(encode(text)),section=name=>view.sections.find(section=>section.title===name).stripData;
 assert.equal(view.inactiveFilter,true);assert.equal(section('Kanäle')['1'].inactiveReason,'Standard');assert.equal(section('Busse')['1'].inactiveReason,'Unbelegt');assert.equal(section('Main')['LR'].inactiveReason,'');assert.equal(section('Main')['Mono'].inactiveReason,'Unbelegt');assert.equal(section('DCAs')['1'].inactiveReason,'Unbelegt');
 const assigned=parseM32(encode(text.replace('%00000000 %000000','%00000001 %000000')));assert.equal(assigned.sections.find(section=>section.title==='DCAs').stripData['1'].inactiveReason,'');assert.equal(assigned.sections[0].stripData['1'].inactiveReason,'');
 const named=parseM32(encode(text.replace('/ch/01/config ""','/ch/01/config "Vocal"')));assert.equal(named.sections[0].stripData['1'].inactiveReason,'');
});

function auxFixture(id=1,slot=32+id){const n=String(id).padStart(2,'0');return `#4.0# "Aux test"\n/config/routing REC\n/config/routing/IN AN1-8 AN9-16 AN17-24 AN25-32 AUX1-4\n/auxin/${n}/config "" 55 GN ${slot}\n/auxin/${n}/preamp +0.0 OFF\n/auxin/${n}/eq OFF\n/auxin/${n}/eq/1 PEQ 124.7 +0.00 2.0\n/auxin/${n}/mix ON -oo ON 0 OFF -oo\n/auxin/${n}/mix/01 ON -oo 0 POST 0\n/auxin/${n}/mix/02 ON -oo\n/auxin/${n}/grp %00000000 %000000\n`;}
test('native AUX 1–6 defaults need neither HPF nor nonexistent dynamics to be unused',()=>{
 for(let id=1;id<=6;id++){
  const view=parseM32(encode(auxFixture(id))),section=view.sections[0];assert.equal(section.rows[0][2],'Aux '+id);assert.equal(section.stripData[id].inactiveReason,'Standard');
 }
 for(const source of [auxFixture().replace('/eq OFF','/eq ON'),auxFixture().replace('"" 55','"Playback" 55'),auxFixture().replace('ON -oo ON','ON -10 ON'),auxFixture().replace('ON -oo 0 POST','ON -6 0 POST'),auxFixture().replace('PEQ 124.7 +0.00','PEQ 124.7 +3.00'),auxFixture().replace('/preamp +0.0 OFF','/preamp +0.0 ON'),auxFixture().replace('%00000000','%00000001'),auxFixture(1,1)])assert.equal(parseM32(encode(source)).sections[0].stripData[1].inactiveReason,'');
 const partial=auxFixture().replace('/auxin/01/preamp +0.0 OFF\n','');assert.equal(parseM32(encode(partial)).sections[0].stripData[1].inactiveReason,'');
});
test('AUX 7/8 USB returns with source zero stay available and keep real mute and remaps',()=>{
 for(const [id,channel] of [[7,'L'],[8,'R']]){
  const view=parseM32(encode(auxFixture(id,0))),section=view.sections[0];assert.equal(section.rows[0][2],'USB '+channel);assert.equal(section.stripData[id].inactiveReason,'');
  const muted=parseM32(encode(auxFixture(id,0).replace('/mix ON -oo ON','/mix OFF -oo ON')));assert.equal(muted.sections[0].rows[0][5],'Ja');assert.equal(muted.sections[0].stripData[id].inactiveReason,'');
  assert.equal(parseM32(encode(auxFixture(id,49))).sections[0].rows[0][2],'Bus 1');
 }
 assert.equal(parseM32(encode(auxFixture(1,0))).sections[0].stripData[1].inactiveReason,'OFF');
 assert.equal(parseM32(encode(auxFixture(1,39))).sections[0].rows[0][2],'USB L');
});
test('MixBus 3–12 names are generic; real input feeds, processing and custom names preserve buses',()=>{
 const bus=(name,extra='')=>`#4.0# "Bus test"\n/bus/03/config "${name}" 71 CY\n/bus/03/mix ON -oo OFF 0 OFF -oo\n/bus/03/eq OFF\n/bus/03/dyn OFF\n${extra}`;
 for(const name of ['MixBus 3','Mix Bus 3','Bus 3','Busse 3'])assert.equal(parseM32(encode(bus(name))).sections[0].stripData[3].inactiveReason,'Unbelegt');
 for(const source of [bus('Monitor'),bus('MixBus 3').replace('/eq OFF','/eq ON'),bus('MixBus 3','/ch/01/config "Vocal" 1 RD 1\n/ch/01/mix ON -6 ON 0 OFF -oo\n/ch/01/mix/03 ON -12 0 POST 0\n'),bus('MixBus 3','/ch/01/config "Vocal" 1 RD 1\n/ch/01/mix ON -6 ON 0 OFF -oo\n/ch/01/mix/03 ON -oo 0 GRP 0\n')])assert.equal(parseM32(encode(source)).sections.find(s=>s.title==='Busse').stripData[3].inactiveReason,'');
 assert.equal(parseM32(encode(bus('MixBus 3','/ch/01/config "Vocal" 1 RD 1\n/ch/01/mix/03 ON -oo 0 POST 0\n'))).sections.find(s=>s.title==='Busse').stripData[3].inactiveReason,'Unbelegt');
});
