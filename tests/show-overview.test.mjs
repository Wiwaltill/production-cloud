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
