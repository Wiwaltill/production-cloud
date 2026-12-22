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
 assert.deepEqual(channel.stripData['1'],{fader:-3,pan:0,color:'RDi',trim:3,eq:true,dyn:false,gate:true});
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
