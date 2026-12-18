import {test} from 'node:test';
import assert from 'node:assert/strict';
import {zipSync,strToU8} from '../public/assets/vendor/fflate/fflate.mjs';
import {matrixValues,unpackMvr} from '../public/assets/model-loader.mjs';
test('MVR matrices retain axes, scale and millimetre translations',()=>{
 assert.deepEqual(matrixValues('{0,1,0}{-1,0,0}{0,0,2}{1000,2000,3000}'),[0,1,0,0,-1,0,0,0,0,0,2,0,1000,2000,3000,1]);
 assert.equal(matrixValues(''),null);
 for(const value of ['{1,2,3}','{1,0,0}{0,1,0}{0,0,1}{NaN,0,0}']) assert.throws(()=>matrixValues(value));
});
test('MVR archive rejects traversal and oversized expansion before unpacking',()=>{
 assert.throws(()=>unpackMvr(zipSync({'../evil.glb':strToU8('x')})),/Dateipfad/);
 const archive=zipSync({'model.glb':strToU8('x')});
 const signature=Buffer.from([0x50,0x4b,0x01,0x02]);const offset=Buffer.from(archive).indexOf(signature);
 new DataView(archive.buffer).setUint32(offset+24,300*1024*1024,true);
 assert.throws(()=>unpackMvr(archive),/zu groß/);
 const files=unpackMvr(zipSync({'GeneralSceneDescription.xml':strToU8('<scene/>'),'model.glb':strToU8('x'),'unneeded.txt':strToU8('skip')}));
 assert.deepEqual(Object.keys(files),['GeneralSceneDescription.xml','model.glb']);
});
