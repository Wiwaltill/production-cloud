import {test} from 'node:test';
import assert from 'node:assert/strict';
import {zipSync,strToU8} from '../public/assets/vendor/fflate/fflate.mjs';
import {officeArchive} from '../public/assets/office-files.mjs';
test('Office ZIP limits apply before extraction, including spreadsheet preflight',()=>{
 const archive=zipSync({'word/document.xml':strToU8('<document/>'),'word/media/image.png':new Uint8Array([137,80,78]),'unused.bin':new Uint8Array([1])});
 assert.ok(officeArchive(archive)['word/document.xml']);assert.deepEqual(Object.keys(officeArchive(archive,false)),[]);
 assert.throws(()=>officeArchive(zipSync({'../evil.xml':strToU8('bad')})),/Dateipfad/);
 const malicious=zipSync({'large.xml':strToU8('x')});const offset=Buffer.from(malicious).indexOf(Buffer.from([0x50,0x4b,0x01,0x02]));new DataView(malicious.buffer).setUint32(offset+24,200*1024*1024,true);
 assert.throws(()=>officeArchive(malicious),/zu groß/);assert.throws(()=>officeArchive(malicious,false),/zu groß/);
});

test('Automatic office thumbnails can omit media and apply a smaller expansion budget',()=>{
 const archive=zipSync({'word/document.xml':strToU8('<document/>'),'word/media/image.png':new Uint8Array([137,80,78])});
 const files=officeArchive(archive,true,false,1000);assert.ok(files['word/document.xml']);assert.equal(files['word/media/image.png'],undefined);
 assert.throws(()=>officeArchive(archive,true,false,2),/zu groß/);assert.throws(()=>officeArchive(archive,false,false,2),/zu groß/);
});
