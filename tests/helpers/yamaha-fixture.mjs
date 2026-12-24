// Fully synthetic values. No operator files or copied desk presets.
import {deflateSync} from 'node:zlib';
const text=(target,at,value,max)=>Buffer.from(value).copy(target,at,0,max);
function parameter(name,width,count=1,type=2){const b=Buffer.alloc(32);text(b,0,'PR ',3);b[3]=type;b.writeUInt16LE(width,4);b.writeUInt16LE(count,6);text(b,8,name,24);return b;}
function collection(name,offset,size,count=1,params=[],children=[]){const b=Buffer.alloc(48),direct=Buffer.concat(params),nested=Buffer.concat(children);text(b,0,'COL0',4);text(b,4,name,24);b.writeUInt32LE(direct.length,28);b.writeUInt32LE(nested.length,32);b.writeUInt32LE(offset,36);b.writeUInt32LE(size,40);b.writeUInt32LE(count,44);return Buffer.concat([b,direct,nested]);}
function mms(schema,values,name='Mixing'){const h=Buffer.alloc(88);text(h,0,'MMSXLIT',8);text(h,8,name,32);h.writeUInt32LE(schema.length,80);h.writeUInt32LE(values.length,84);return Buffer.concat([h,schema,values]);}
export function yamahaMixingFixture(name='Lead <Voice>'){
 const label=collection('Label',0,24,1,[parameter('Name',16,1,0),parameter('Color',8,1,0)]);
 const input=collection('Input',24,3,1,[parameter('Phase',0),parameter('Gain',2)]);
 const patch=collection('InPatch',27,9,1,[parameter('Select',0)],[collection('Bank',1,4,2,[parameter('Source',4)])]);
 const fader=collection('Fader',36,3,1,[parameter('Level',2,1,1),parameter('On',0)]);
 const schema=collection('Mixing',0,78,1,[],[collection('InputChannel',0,39,2,[],[label,input,patch,fader])]);
 const values=Buffer.alloc(78);
 for(let i=0;i<2;i++){const at=i*39;text(values,at,i?'Other Input':name,16);text(values,at+16,i?'Red':'Blue',8);values[at+24]=i?0:1;values[at+27]=i?1:0;values.writeUInt32LE(0x01a00000+i,at+28);values.writeUInt32LE(0x02b00000+i,at+32);values.writeInt16LE(i?-32768:-300,at+36);values[at+38]=i?0:1;}
 return mms(schema,values);
}
function field(name,payload){const h=Buffer.alloc(36);text(h,0,'#MMS FIELD',12);text(h,12,name,12);h.writeUInt32BE(payload.length,28);return padded(Buffer.concat([h,payload]));}
function padded(b){return Buffer.concat([b,Buffer.alloc((4-b.length%4)%4)]);}
function container(kind,parts){const h=Buffer.alloc(72),end=Buffer.alloc(36);text(h,0,'#YAMAHA MBDF'+kind,24);h.writeUInt32BE(36,24);text(h,36,'DM7',16);text(end,0,'#END',12);return Buffer.concat([h,...parts,end]);}
function sceneTitle(title){const values=Buffer.alloc(32);text(values,0,title,32);return mms(collection('SceneInfo',0,32,1,[],[collection('Info',0,32,1,[parameter('Title',32,1,0)])]),values,'SceneInfo');}
function embedded(slot,filename,payload){const name=Buffer.from(filename),h=Buffer.alloc(36),extra=Buffer.alloc(8+name.length),compressed=deflateSync(payload);text(h,0,'#FILE',12);text(h,12,slot,12);h.writeUInt32BE(extra.length,24);h.writeUInt32BE(compressed.length,28);extra.writeUInt16BE(name.length,0);name.copy(extra,8);return padded(Buffer.concat([padded(Buffer.concat([h,extra])),compressed]));}
export function yamahaDm7Fixture(){
 const current=container('Backup',[field('Mixing',yamahaMixingFixture()),field('Scene',sceneTitle('Current rehearsal'))]);
 const scene=container('Scene',[field('Scene',sceneTitle('Evening show')),field('Mixing',yamahaMixingFixture('Evening Vocal'))]);
 return container('ProjectFile',[embedded('Current','CurrentBackupFile.bup',current),embedded('Current','CurrentBackupFile.bup.old',Buffer.from('ignored old copy')),embedded('Scn/UserA','synthetic.dm7s',scene)]);
}
export function yamahaClfFixture(){
 const header=Buffer.alloc(40);header.writeUInt32LE(1);header.writeUInt32BE(40,4);
 const blocks=[];
 for(let block=0;block<2;block++){
  const body=Buffer.alloc(0x9a1c),h=Buffer.alloc(20);text(body,0,'Synthetic '+(block+1),16);
  for(let i=0;i<88;i++){const name=Buffer.alloc(8);text(name,0,i===0?(block?'Evening':'Lead Mic'):'Input '+(i+1),8);const at=0x7238+i*4;name.copy(body,at,0,4);name.copy(body,at+384,4,8);body[0x712b+i]=i<4?0x41+i:i===4?0x49:0;}
  h.writeUInt32LE(0x6cff);h.writeUInt32LE(20,4);text(h,8,'MEMAPI',8);h.writeUInt32LE(body.length,16);blocks.push(Buffer.concat([h,body]));
 }
 return Buffer.concat([header,...blocks]);
}

export function yamahaOversizedFixture(){return container('ProjectFile',[embedded('Current','CurrentBackupFile.bup',Buffer.alloc(4*1024*1024+1))]);}
