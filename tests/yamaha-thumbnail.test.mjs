import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseDm7,parseClf} from '../public/assets/yamaha-scenes.mjs';
import {yamahaDm7Fixture,yamahaClfFixture,yamahaClfIndexedFixture} from './helpers/yamaha-fixture.mjs';
test('Yamaha thumbnails read only the first section without DSP or scene expansion',async()=>{
 for(const [parse,bytes] of [[parseDm7,yamahaDm7Fixture()],[parseClf,yamahaClfFixture()],[parseClf,yamahaClfIndexedFixture()]]){
  const thumb=await parse(bytes,{thumbnail:true}),full=await parse(bytes);assert.equal(thumb.snapshots.length,1);assert.equal(thumb.sections.length,1);assert.ok(thumb.sections[0].rows.length<=6);assert.deepEqual(thumb.sections[0].rows,full.sections[0].rows.slice(0,6).map(row=>row.slice(0,4)));assert.deepEqual(thumb.sections[0].stripData,{});
 }
});
test('Yamaha parsing reports completed snapshots and totals without dropping models',async()=>{
 for(const [parse,bytes] of [[parseDm7,yamahaDm7Fixture()],[parseClf,yamahaClfFixture()]]){
  const progress=[],model=await parse(bytes,{onProgress:value=>progress.push(value)});
  assert.deepEqual(progress,[{completed:0,total:2},{completed:1,total:2},{completed:2,total:2}]);assert.equal(model.snapshots.length,2);
 }
});
