// Fully synthetic values. No operator files or copied desk presets.
import {deflateSync} from 'node:zlib';
const text=(target,at,value,max)=>Buffer.from(value).copy(target,at,0,max);
function parameter(name,width,count=1,type=2){const b=Buffer.alloc(32);text(b,0,'PR ',3);b[3]=type;b.writeUInt16LE(width,4);b.writeUInt16LE(count,6);text(b,8,name,24);return b;}
function collection(name,offset,size,count=1,params=[],children=[]){const b=Buffer.alloc(48),direct=Buffer.concat(params),nested=Buffer.concat(children);text(b,0,'COL0',4);text(b,4,name,24);b.writeUInt32LE(direct.length,28);b.writeUInt32LE(nested.length,32);b.writeUInt32LE(offset,36);b.writeUInt32LE(size,40);b.writeUInt32LE(count,44);return Buffer.concat([b,direct,nested]);}
function mms(schema,values,name='Mixing'){const h=Buffer.alloc(88);text(h,0,'MMSXLIT',8);text(h,8,name,32);h.writeUInt32LE(schema.length,80);h.writeUInt32LE(values.length,84);return Buffer.concat([h,schema,values]);}
export function yamahaMixingFixture(name='Lead <Voice>'){
 const label=collection('Label',0,24,1,[parameter('Name',16,1,0),parameter('Color',8,1,0)]);
 const input=collection('Input',24,3,1,[parameter('Phase',0),parameter('Gain',2,1,1)]);
 const patch=collection('InPatch',27,9,1,[parameter('Select',0)],[collection('Bank',1,4,2,[parameter('Source',4)])]);
 const fader=collection('Fader',36,3,1,[parameter('Level',2,1,1),parameter('On',0)]);
 const band=collection('Band',21,9,4,[parameter('Frequency',4),parameter('Gain',2,1,1),parameter('Q',2),parameter('Bypass',0)]);
 const eqBank=collection('Bank',2,57,4,[parameter('Type',12,1,0),parameter('On',0)],[collection('Attenuator',13,2,1,[parameter('Gain',2,1,1)]),collection('LowShelving',15,3,1,[parameter('On',0),parameter('Q',2)]),collection('HighShelving',18,3,1,[parameter('On',0),parameter('Q',2)]),band]);
 const eq=collection('PEQ',40,230,1,[parameter('Select',0),parameter('ActorSelect',1)], [eqBank]);
 const dynBank=collection('Bank',2,74,4,[parameter('On',0),parameter('Type',16,1,0),parameter('MixBalance',1)],[collection('Parameter',18,4,10,[parameter('Value',4,1,1)]),collection('Label',58,16,1,[parameter('Name',16,1,0)])]);
 const dyn=collection('Dynamics',270,298,2,[parameter('Select',0),parameter('ActorSelect',1)],[dynBank]);
 const hpf=collection('HPF',866,6,4,[parameter('On',0),parameter('Frequency',4),parameter('Slope',1)]);
 const lpf=collection('LPF',890,6,4,[parameter('On',0),parameter('Frequency',4),parameter('Slope',1)]);
 const schema=collection('Mixing',0,1828,1,[],[collection('InputChannel',0,914,2,[],[label,input,patch,fader,collection('ToStereo',39,1,1,[parameter('Pan',1,1,1)]),eq,dyn,hpf,lpf])]);
 const values=Buffer.alloc(1828);
 for(let i=0;i<2;i++){const at=i*914;text(values,at,i?'Other Input':name,16);text(values,at+16,i?'Red':'Blue',8);values[at+24]=i?0:1;values[at+27]=i?1:0;values.writeUInt32LE(0x01a00000+i,at+28);values.writeUInt32LE(0x02b00000+i,at+32);values.writeInt16LE(i?-32768:-300,at+36);values[at+38]=i?0:1;values.writeInt16LE(i?-4200:125,at+25);values.writeInt8(i?63:-31,at+39);values[at+40]=1;values[at+41]=2;
  for(let bank=0;bank<4;bank++){const f=at+866+bank*6;values[f]=bank===0?0:1;values.writeUInt32LE([800,1250,2500,1000][bank],f+1);values[f+5]=[12,18,24,6][bank];}
  for(let bank=0;bank<4;bank++){const f=at+890+bank*6;values[f]=bank===0?0:1;values.writeUInt32LE([160000,100000,80000,125000][bank],f+1);values[f+5]=bank===2?6:12;}
  for(let slot=0;slot<2;slot++){const d=at+270+slot*298;values[d]=slot?0:1;values[d+1]=2;for(let bank=0;bank<4;bank++){const b=d+2+bank*74;values[b]=1;text(values,b+1,slot?'Classic Comp':'GATE',16);values[b+17]=slot?75:100;const params=slot?[-1800,2500,1200,400,3,200,0,0,0,0]:[-3200,12,-4500,5000,180000,0,0,0,0,0];params.forEach((v,n)=>values.writeInt32LE(v,b+18+n*4));}}
  for(let bank=0;bank<4;bank++){const b=at+42+bank*57;text(values,b,'PRECISE',12);values[b+12]=1;values.writeInt16LE([0,-300,-650,-1200][bank],b+13);values.writeUInt16LE(4000,b+16);values.writeUInt16LE(4000,b+19);for(let n=0;n<4;n++){const q=b+21+n*9;values.writeUInt32LE([1250,3550,35500,63000][n],q);values.writeInt16LE(bank===1&&n===1?-650:0,q+4);values.writeUInt16LE(1400,q+6);values[q+8]=n===2?1:0;}}
 }
 return mms(schema,values);
}
function field(name,payload){const h=Buffer.alloc(36);text(h,0,'#MMS FIELD',12);text(h,12,name,12);h.writeUInt32BE(payload.length,28);return padded(Buffer.concat([h,payload]));}
function padded(b){return Buffer.concat([b,Buffer.alloc((4-b.length%4)%4)]);}
function container(kind,parts){const h=Buffer.alloc(72),end=Buffer.alloc(36);text(h,0,'#YAMAHA MBDF'+kind,24);h.writeUInt32BE(36,24);text(h,36,'DM7',16);text(end,0,'#END',12);return Buffer.concat([h,...parts,end]);}
function sceneTitle(title){const values=Buffer.alloc(32);text(values,0,title,32);return mms(collection('SceneInfo',0,32,1,[],[collection('Info',0,32,1,[parameter('Title',32,1,0)])]),values,'SceneInfo');}
function embedded(slot,filename,payload){const name=Buffer.from(filename),h=Buffer.alloc(36),extra=Buffer.alloc(8+name.length),compressed=deflateSync(payload);text(h,0,'#FILE',12);text(h,12,slot,12);h.writeUInt32BE(extra.length,24);h.writeUInt32BE(compressed.length,28);extra.writeUInt16BE(name.length,0);name.copy(extra,8);return padded(Buffer.concat([padded(Buffer.concat([h,extra])),compressed]));}
export function yamahaDm7Fixture({badSceneMixing=false,missingSceneTitle=false,sceneNumber=null,sceneBank='UserA'}={}){
 const current=container('Backup',[field('Mixing',yamahaMixingFixture()),field('Scene',sceneTitle('Current rehearsal'))]);
 const scene=container('Scene',[...(missingSceneTitle?[]:[field('Scene',sceneTitle('Evening show'))]),field('Mixing',badSceneMixing?Buffer.from('Invalid mixing schema'):yamahaMixingFixture('Evening Vocal'))]);
 const setupValues=Buffer.from([0,1]),setup=container('Backup',[field('Setup',mms(collection('Setup',0,2,1,[],[collection('InputChannel',0,1,2,[],[collection('ActorMode',0,1,1,[parameter('On',0)])])]),setupValues,'Setup'))]);
 const numberData=Buffer.alloc(192),numberSchema=collection('SceneList',0,192,1,[],[collection('Bank',0,96,2,[],[collection('Info',0,48,2,[parameter('FileName',40,1,0),parameter('SceneNumber',8,1,0)])])]);
 if(sceneNumber!==null){const at=sceneBank==='UserB'?96:0;text(numberData,at,'synthetic.dm7s',40);text(numberData,at+40,sceneNumber,8);}
 const sceneList=container('Backup',[field('SceneList',mms(numberSchema,numberData,'SceneList'))]);
 return container('ProjectFile',[embedded('Setup','SetupBackupFile.bup',setup),embedded('Current','CurrentBackupFile.bup',current),embedded('Current','CurrentBackupFile.bup.old',Buffer.from('ignored old copy')),...(sceneNumber===null?[]:[embedded('SceneList','SceneListBackupFile.bup',sceneList)]),embedded('Scn/'+sceneBank,'synthetic.dm7s',scene)]);
}
export function yamahaClfFixture(){
 const header=Buffer.alloc(40);header.writeUInt32LE(1);header.writeUInt32BE(40,4);
 const blocks=[];
 for(let block=0;block<2;block++){
  const body=Buffer.alloc(0x9a1c),h=Buffer.alloc(20);text(body,0,'Synthetic '+(block+1),16);body.writeUInt16BE(7,16);body.writeUInt16BE(766,2586);body.writeUInt16BE(276,2586+32);body[1377]=41;body[1373]=1;body[2382]=1;
  for(let i=0;i<88;i++){const name=Buffer.alloc(8);text(name,0,i===0?(block?'Evening':'Lead Mic'):'Input '+(i+1),8);const at=0x7238+i*4;name.copy(body,at,0,4);name.copy(body,at+384,4,8);body[0x712b+i]=i<4?0x41+i:i===4?0x49:0;}
  body.fill(255,3704,3716);body.fill(255,5204,5216);body.fill(2,5216,5312);
  for(let slot=0;slot<96;slot++){
   body[3836+slot]=1;body[4040+slot]=28;body[4136+slot]=23;body[4232+slot]=8;body.writeInt8(-36,4328+slot);body[4424+slot]=60;body[4520+slot]=44;body.writeInt16BE(-410,4904+2*slot);
   body[5336+slot]=1;body[5540+slot]=28;body[5636+slot]=23;body[5732+slot]=15;body[6020+slot]=37;body[6116+slot]=9;body[6212+slot]=12;body[6308+slot]=2;body.writeInt16BE(-210,6404+2*slot);
  }
  body.writeInt8(-70,4329);body[6117]=15;body[6309]=0;
  body.fill(255,6920,6932);
  for(let slot=0;slot<96;slot++)for(let band=0;band<4;band++){const at=7160+396*band;body[at+slot]=23;body[at+96+slot]=[36,72,96,112][band];}
  body.writeInt8(-21,2490);body[7556]=10;body[7652]=56;body.writeInt16BE(-45,7748);
  body[38285]=0;body[6933]=1;body[38381]=34;
  h.writeUInt32LE(0x6cff);h.writeUInt32LE(20,4);text(h,8,'MEMAPI',8);h.writeUInt32LE(body.length,16);blocks.push(Buffer.concat([h,body]));
 }
 return Buffer.concat([header,...blocks]);
}

export function yamahaOversizedFixture(){return container('ProjectFile',[embedded('Current','CurrentBackupFile.bup',Buffer.alloc(4*1024*1024+1))]);}

export function yamahaClfIndexedFixture(sceneNumber=1){
 const flat=yamahaClfFixture(),size=20+0x9a1c,record=(type,body)=>{const head=Buffer.alloc(8);head.writeUInt16BE(type);head.writeUInt32BE(body.length,4);return Buffer.concat([head,body]);};
 const root=Buffer.alloc(40);root.writeUInt16BE(0x170);root.writeUInt16BE(0x5c0,2);root.writeUInt16BE(1,4);
 const rootIndex=Buffer.alloc(8);rootIndex.writeUInt16BE(0x10);rootIndex.writeUInt32BE(64,4);
 const scene=Buffer.alloc(8);scene.writeUInt16BE(0x170);scene.writeUInt16BE(2,4);
 const indices=Buffer.alloc(16);indices.writeUInt16BE(sceneNumber);indices.writeUInt32BE(104,4);indices.writeUInt16BE(0xfffe,8);indices.writeUInt32BE(104+8+size,12);
 return Buffer.concat([record(0x100,root),record(0x200,rootIndex),record(0x100,scene),record(0x200,indices),record(0x300,flat.subarray(40,40+size)),record(0x300,flat.subarray(40+size))]);
}

export function yamahaHeadampFixture(){
 const mixing=yamahaMixingFixture(),start=88+mixing.readUInt32LE(80);mixing.writeUInt32LE(0x01401001,start+28);
 const processSchema=collection('Process',0,6,1,[],[collection('Omni',0,6,1,[],[collection('InputPort',0,3,2,[],[collection('HeadAmp',0,3,1,[parameter('48V',0),parameter('Gain',2,1,1)])])])]);
 const ports=Buffer.alloc(6);ports.writeInt16LE(-600,1);ports[3]=1;ports.writeInt16LE(3500,4);
 const current=container('Backup',[field('Mixing',mixing),field('Process',mms(processSchema,ports,'Process'))]);return container('ProjectFile',[embedded('Current','CurrentBackupFile.bup',current)]);
}
