import {dm7InputSource} from './dm7-source.mjs?v=391cb452bdfd';
import {qlDsp} from './ql-dsp.mjs?v=d2c06c2d7ebe';
import {dm7Dsp} from './yamaha-dsp.mjs?v=10eff6a05d3c';
// Read-only Yamaha MBDF/MMSXLIT and bounded CL/QL MEMAPI profiles.
// Format observations, limits and intentionally omitted values: docs/show-previews.md.
const MAX_FILE=8*1024*1024,MAX_BLOCK=4*1024*1024,MAX_TOTAL=32*1024*1024;
const utf8=new TextDecoder('utf-8',{fatal:true});
function fail(){throw new Error('Die Yamaha-Datei ist beschädigt oder verwendet eine noch nicht unterstützte Struktur.');}
function bytesOf(value){const bytes=value instanceof Uint8Array?value:new Uint8Array(value);if(!bytes.length||bytes.length>MAX_FILE)throw new Error('Yamaha-Vorschauen unterstützen Dateien bis 8 MB.');return bytes;}
function reader(bytes){const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);return {u16:(at,le=true)=>view.getUint16(at,le),u32:(at,le=true)=>view.getUint32(at,le)};}
function string(bytes,at,size){if(at<0||size<0||at+size>bytes.length)fail();const part=bytes.subarray(at,at+size),zero=part.indexOf(0);const value=utf8.decode(zero<0?part:part.subarray(0,zero));if(/[\x00-\x1f\x7f]/u.test(value))fail();return value;}
const align=value=>Math.ceil(value/4)*4;
function records(bytes){
 if(bytes.length<72||string(bytes,0,24).slice(0,12)!=='#YAMAHA MBDF'||string(bytes,36,16)!=='DM7')fail();
 const r=reader(bytes),items=[];let at=72;
 while(at+36<=bytes.length){
  const tag=string(bytes,at,12);if(tag==='#END')return items;
  if(!['#MMS FIELD','#FILE'].includes(tag)||items.length>=2048)fail();
  const name=string(bytes,at+12,12),extra=r.u32(at+24,false),size=r.u32(at+28,false);
  let start=at+36+extra;if(tag==='#FILE')start=align(start);
  const end=start+size;if(end>bytes.length||end<start)fail();
  let filename='';if(tag==='#FILE'){if(extra<8||extra>512||r.u16(at+36,false)!==extra-8)fail();filename=string(bytes,at+44,extra-8);}
  items.push({tag,name,filename,data:bytes.subarray(start,end)});at=align(end);
 }
 fail();
}
export function readYamahaMms(bytes){
 if(bytes.length<136||string(bytes,0,8)!=='MMSXLIT')fail();
 const r=reader(bytes),schemaSize=r.u32(80),dataSize=r.u32(84),dataAt=88+schemaSize;
 if(schemaSize>1024*1024||dataSize>MAX_BLOCK||dataAt+dataSize>bytes.length)fail();
 let nodes=0;
 function collection(at,depth=0){
  if(++nodes>10000||depth>32||at+48>dataAt||string(bytes,at,4)!=='COL0')fail();
  const direct=r.u32(at+28),nested=r.u32(at+32),offset=r.u32(at+36),size=r.u32(at+40),count=r.u32(at+44),end=at+48+direct+nested;
  if(direct%32||end>dataAt||!size||!count||count>4096)fail();
  const node={name:string(bytes,at+4,24),offset,size,count,children:[]};let cursor=at+48,bits=0;
  for(const stop=cursor+direct;cursor<stop;cursor+=32){
   if(++nodes>10000||string(bytes,cursor,3)!=='PR ')fail();
   const type=bytes[cursor+3],width=r.u16(cursor+4),length=r.u16(cursor+6);
   if(type>2||!length||length>4096||(type===0?!width:![0,1,2,4,8].includes(width)))fail();
   if(width)bits=Math.ceil(bits/8)*8;
   const child={name:string(bytes,cursor+8,24),offset:Math.floor(bits/8),bit:bits%8,size:width,count:length,type};
   bits+=(width?width*8:1)*length;if(Math.ceil(bits/8)>size)fail();node.children.push(child);
  }
  while(cursor<end){const child=collection(cursor,depth+1);if(child.node.offset+child.node.size*child.node.count>size)fail();node.children.push(child.node);cursor=child.end;}
  if(cursor!==end||new Set(node.children.map(child=>child.name)).size!==node.children.length)fail();
  return {node,end};
 }
 const {node:root,end}=collection(88);if(end!==dataAt||root.size*root.count!==dataSize||root.count!==1)fail();
 function locate(path,indices=[]){
  let node=root,at=dataAt,index=0;
  for(const name of path){node=node.children?.find(child=>child.name===name);if(!node)return null;at+=node.offset;
   if(node.count>1){const item=indices[index++]??0;if(!Number.isInteger(item)||item<0||item>=node.count)return null;if(node.size)at+=item*node.size;else return {node,at:at+Math.floor((node.bit+item)/8),bit:(node.bit+item)%8};}
  }
  return {node,at,bit:node.bit??0};
 }
 return {
  count:path=>locate(path)?.node.count??0,
  spec(path){const node=locate(path)?.node;return node?{type:node.type,size:node.size,count:node.count}:null;},
  number(path,indices){const entry=locate(path,indices);if(!entry||entry.node.children||entry.node.type===0||!entry.node.size||entry.node.size>4)return null;const {node,at}=entry;let value=0;for(let i=0;i<node.size;i++)value+=bytes[at+i]*2**(8*i);return node.type===1&&value>=2**(node.size*8-1)?value-2**(node.size*8):value;},
  text(path,indices){const entry=locate(path,indices);if(!entry||entry.node.type!==0)return null;return string(bytes,entry.at,entry.node.size);},
  value(path,indices){const entry=locate(path,indices);if(!entry||entry.node.children||entry.node.type===0)return null;const {node,at,bit}=entry;
   if(!node.size)return Boolean(bytes[at]&(1<<bit));
   if(node.size>4)return null;let value=0;for(let i=0;i<node.size;i++)value+=bytes[at+i]*2**(8*i);return value;
  }
 };
}
async function inflate(data,budget){
 if(typeof DecompressionStream!=='function')throw new Error('Dieser Browser unterstützt die Yamaha-Dekomprimierung nicht. Bitte einen aktuellen Browser verwenden.');
 const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate')).getReader(),chunks=[];let length=0;
 try{while(true){const {done,value}=await stream.read();if(done)break;length+=value.length;budget.total+=value.length;if(length>MAX_BLOCK||budget.total>MAX_TOTAL)throw new Error('Die entpackte Yamaha-Datei ist für die Vorschau zu umfangreich.');chunks.push(value);}}
 catch(error){await stream.cancel().catch(()=>{});throw error;}
 const result=new Uint8Array(length);let at=0;for(const chunk of chunks){result.set(chunk,at);at+=chunk.length;}return result;
}
const columns=['Nr.','Name','Eingangsquelle','Mute'];
const colors={Red:'RD',Green:'GN',Yellow:'YE',Blue:'BL',Magenta:'MG',Purple:'MG',Cyan:'CY',White:'WH'};
const bool=value=>typeof value==='boolean'?value:null;
function dm7Model(bytes,label,setup,thumbnail=false,onProgress=()=>{}){
 const fields=records(bytes).filter(record=>record.tag==='#MMS FIELD'),mix=fields.find(field=>field.name==='Mixing');if(!mix)fail();
 const data=readYamahaMms(mix.data),sections=[],total=['InputChannel','Mix','Matrix','Stereo','DCA'].reduce((sum,key)=>sum+data.count([key]),0);let completed=0;
 if(!thumbnail)onProgress({phase:'channels',completed,total});
 const processing=fields.find(field=>field.name==='Process');let process=null;try{if(processing&&!thumbnail)process=readYamahaMms(processing.data);}catch{/* Optional head amps remain unknown. */}
 for(const [key,title] of [['InputChannel','Eingänge'],['Mix','Mix-Busse'],['Matrix','Matrizen'],['Stereo','Stereo'],['DCA','DCAs']]){
  const count=data.count([key]);if(!count)continue;if(count>256)fail();const section={title,columns:[...columns,'Fader (dB)','D. Gain (dB)','Pan / Balance'],rows:[],stripData:{}};
  for(let i=0;i<(thumbnail?Math.min(count,6):count);i++){
   const get=path=>data.value([key,...path],[i]),text=path=>data.text([key,...path],[i]),id=String(i+1),name=text(['Label','Name'])?.trim()||title+' '+id;
   const on=bool(get(['Fader','On'])),polarity=bool(get(['Input','Phase'])),bank=get(['InPatch','Select']);
   // Only confirmed input-port kinds are named; other codes stay explicit.
   const source=typeof bank==='boolean'?data.value([key,'InPatch','Bank','Source'],[i,bank?1:0]):null;
   const sourceLabel=dm7InputSource(source);
   if(thumbnail){section.rows.push([id,name,sourceLabel,on===null?'':on?'Nein':'Ja']);continue;}
   const dsp=dm7Dsp(data,key,i,bool(setup?.value(['InputChannel','ActorMode','On'],[i])));
   if(key==='InputChannel'&&process&&source>=0x01401000&&source<=0x0140101f){
    const port=source-0x01401000,path=['Omni','InputPort','HeadAmp'];
    const spec=process.spec([...path,'Gain']),gain=process.number([...path,'Gain'],[port]),phantom=bool(process.value([...path,'48V'],[port]));
    if(port<process.count(['Omni','InputPort'])&&spec?.type===1&&spec.size===2&&Number.isInteger(gain)&&gain>=-600&&gain<=6600)dsp.headamp={gain:gain/100,phantom,source:'OMNI '+(port+1)};
   }
   section.rows.push([id,name,sourceLabel,on===null?'':on?'Nein':'Ja',level(dsp.fader),level(dsp.trim),dsp.panLabel||'']);
   section.stripData[id]={knownOnly:true,color:colors[text(['Label','Color'])],polarity,...dsp};if(++completed%4===0||completed===total)onProgress({phase:'channels',completed,total});
  }
  sections.push(section);if(thumbnail){section.columns=columns;break;}
 }
 if(!sections.length)fail();
 let sceneTitle='';const scene=fields.find(field=>field.name==='Scene');
 if(scene){try{const info=readYamahaMms(scene.data);sceneTitle=info.text(['Title'])||info.text(['Info','Title'])||'';}catch{/* Mixing remains independently valid. */}}
 return {title:'Yamaha DM7',kind:'mixer',metadata:[['Speicherstand',sceneTitle||label]],sections,warnings:[dmWarning]};
}
const level=value=>value===-Infinity?'−∞':Number.isFinite(value)?String(Math.round(value*100)/100):'';
const dmWarning='Gespeicherte DM7-Werte. EQ- und Dynamikkurven sind statische Näherungen. Nicht unterstützte Modelle und Quellen bleiben mit ihren gespeicherten Werten bzw. Codes sichtbar.';
export async function parseDm7(input,{thumbnail=false,onProgress=()=>{}}={}){
 const bytes=bytesOf(input),items=records(bytes),budget={total:0},snapshots=[];
 const total=thumbnail?1:items.filter(item=>item.tag==='#FILE'&&!item.filename.endsWith('.old')&&(item.name==='Current'||item.name.startsWith('Scn/')&&item.filename.endsWith('.dm7s'))).length;onProgress({completed:0,total});
 let setup=null;const setupItem=items.find(item=>item.tag==='#FILE'&&item.name==='Setup'&&!item.filename.endsWith('.old'));
 if(setupItem&&!thumbnail){const fields=records(await inflate(setupItem.data,budget)),field=fields.find(item=>item.name==='Setup');if(field)setup=readYamahaMms(field.data);}
 for(const item of items){
  if(item.tag!=='#FILE'||item.filename.endsWith('.old')||!(item.name==='Current'||(item.name.startsWith('Scn/')&&item.filename.endsWith('.dm7s'))))continue;
  if(thumbnail&&items.some(entry=>entry.name==='Current'&&!entry.filename.endsWith('.old'))&&item.name!=='Current')continue;
  if(snapshots.length>=128)throw new Error('Die Yamaha-Datei enthält zu viele Speicherstände für diese Vorschau.');
  const label=item.name==='Current'?'Aktueller Stand':'Szene '+(snapshots.filter(item=>item.scene).length+1);
  const model=dm7Model(await inflate(item.data,budget),label,setup,thumbnail);snapshots.push({label:model.metadata[0][1]===label?label:label+' · '+model.metadata[0][1],model,scene:item.name!=='Current'});onProgress({completed:snapshots.length,total});if(thumbnail)break;
 }
 if(!snapshots.length)throw new Error('Die DM7-Datei enthält keinen unterstützten aktuellen Stand oder gespeicherte Szenen.');
 return {...snapshots[0].model,snapshots};
}
const clfWarning='CL/QL: gespeicherte Kanalnamen, Quellen, Fader und Kanal-On/Mute. Gain und 48V nur für bestätigte lokale Eingangsports. Pan und die vier EQ-Bänder werden aus dem bestätigten Profil gelesen; Kurven bleiben PEQ-Näherungen ohne ATT/HPF/LPF. Gate und Kompressor erscheinen mit statischer Kennlinie und getrennten Zeitreferenzen für 44,1/48 kHz. Physisches Pultmodell und digitaler Gain bleiben unbestimmt. Die Speicherslots entsprechen nicht zwingend der Kanalzahl des Pults.';
// Independent read-only implementation of the editor-verified MEMAPI value map:
// https://github.com/michaelkeithlewis/show-file-skills/blob/main/yamaha/references/FORMAT.md
export function clfFader(value){
 if(!Number.isInteger(value)||value<0||value>1023)return undefined;
 if(value===0)return -Infinity;
 return Math.round((value<=15?-141+3*value:value<=33?-111+value:value<=223?-78+.2*(value-33):value<=423?-40+.1*(value-223):.05*(value-823))*100)/100;
}
function clfModel(body,index,thumbnail=false,onProgress=()=>{}){
 if(body.length!==0x9a1c||reader(body).u16(16,false)!==7)fail();
 const view=new DataView(body.buffer,body.byteOffset,body.byteLength);
 if(!thumbnail)onProgress({phase:'channels',completed:0,total:88});
 const names=[];for(let i=0;i<88;i++){const at=0x7238+i*4,raw=new Uint8Array(8);raw.set(body.subarray(at,at+4));raw.set(body.subarray(at+384,at+388),4);names.push(string(raw,0,8).trim());}
 if(names.filter(Boolean).length<8)fail();
 const sections=[];
 for(const [title,start,count] of [['Eingänge · Speicherslots',0,72],['Stereo-Eingänge · Speicherslots',72,16]]){
  const section={title,columns:[...columns,'Fader (dB)','Gain (dB)','Pan / Balance'],rows:[],stripData:{}};
  for(let j=0;j<(thumbnail?Math.min(count,6):count);j++){const i=start+j,id=String(j+1),code=body[0x712b+i];
   const source=code===0?'Nicht gepatcht':code<=0x40?'Dante '+code:code<=0x48?'Local '+(code-0x40):code>=0xc1&&code<=0xd8?'Local '+(code-0xc0+8):'Quellcode 0x'+code.toString(16).padStart(2,'0');
   if(thumbnail){const on=Boolean(body[2382+Math.floor(i/8)]&(1<<(i%8)));section.rows.push([id,names[i]||'Slot '+(i+1),source,on?'Nein':'Ja']);continue;}
   const fader=clfFader(view.getUint16(2586+2*i,false)),on=Boolean(body[2382+Math.floor(i/8)]&(1<<(i%8))),port=code>=65&&code<=72?code-65:code>=193&&code<=216?code-193+8:null;
   const headamp=port===null||body[1377+port]>72?undefined:{gain:body[1377+port]-6,phantom:Boolean(body[1373+Math.floor(port/8)]&(1<<(port%8))),source:'Local '+(port+1)};
   const dsp=qlDsp(body,i);
   section.rows.push([id,names[i]||'Slot '+(i+1),source,on?'Nein':'Ja',level(fader),level(headamp?.gain),dsp.panLabel||'']);section.stripData[id]={knownOnly:true,...(fader===undefined?{}:{fader}),headamp,...dsp};if((i+1)%4===0)onProgress({phase:'channels',completed:i+1,total:88});
  }sections.push(section);if(thumbnail){section.columns=columns;break;}
 }
 const title=string(body,0,16).trim();return {title:'Yamaha CL/QL',kind:'mixer',metadata:[['Speicherblock',String(index+1)],...(title?[['Titel',title]]:[])],sections,warnings:[clfWarning]};
}
// Read scene identities only from a validated container index, never file order.
function clfSceneRanges(bytes){
 const r=reader(bytes);
 const indexAt=head=>{
  if(head<0||head+16>bytes.length||r.u16(head,false)!==0x100)return [];
  const size=r.u32(head+4,false),count=r.u16(head+12,false),at=head+8+size;
  if(![8,40].includes(size)||count>1024||at+8+count*8>bytes.length||r.u16(at,false)!==0x200||r.u32(at+4,false)!==count*8)return [];
  return Array.from({length:count},(_,i)=>({id:r.u16(at+8+i*8,false),at:r.u32(at+12+i*8,false)}));
 };
 const scene=indexAt(0).find(item=>item.id===0x10);if(!scene)return [];
 const ranges=[];for(const item of indexAt(scene.at)){
  if(item.at+8>bytes.length||r.u16(item.at,false)!==0x300)continue;
  const size=r.u32(item.at+4,false);if(size&&item.at+8+size<=bytes.length&&(item.id===0xfffe||item.id>=1&&item.id<=300))ranges.push({id:item.id,start:item.at+8,end:item.at+8+size});
 }
 return ranges;
}
export function parseClf(input,{thumbnail=false,onProgress=()=>{}}={}){
 const bytes=bytesOf(input),r=reader(bytes);if(bytes.length<40||r.u32(0)!==1||r.u32(4,false)!==40)fail();
 const snapshots=[],ranges=clfSceneRanges(bytes),currentRange=ranges.find(range=>range.id===0xfffe),blocks=[];
 for(let at=40;at+20<=bytes.length;at+=4){
  if(r.u32(at)!==0x6cff)continue;const header=r.u32(at+4),size=r.u32(at+16);if(header!==20||at+header+size>bytes.length)fail();
  if(string(bytes,at+8,8)==='MEMAPI'){
   if(size!==0x9a1c)throw new Error('Diese CL/QL-MEMAPI-Version wird noch nicht zuverlässig unterstützt.');
   if(!thumbnail||!currentRange||at>=currentRange.start&&at+header+size<=currentRange.end)blocks.push({at,header,size});
   if(blocks.length>128)fail();
   if(thumbnail&&blocks.length)break;
  }
  at=align(at+header+size)-4;
 }
 onProgress({completed:0,total:blocks.length});
 for(const {at,header,size} of blocks){
  const model=clfModel(bytes.subarray(at+header,at+header+size),snapshots.length,thumbnail);
  const range=ranges.find(range=>at>=range.start&&at+header+size<=range.end),label=range?.id===0xfffe?'Aktueller Stand':range?'Szene '+range.id:'Speicherblock '+(snapshots.length+1)+' (Nummer unbekannt)';
  if(range)model.metadata[0]=['Speicherstand',label];
  snapshots.push({label:label+(model.metadata[1]?' · '+model.metadata[1][1]:''),model,current:range?.id===0xfffe});onProgress({completed:snapshots.length,total:blocks.length});
 }
 if(!snapshots.length)throw new Error('In dieser CL/QL-Datei wurde kein unterstützter Kanalspeicher gefunden.');
 snapshots.sort((a,b)=>Number(b.current)-Number(a.current));
 return {...snapshots[0].model,snapshots};
}

async function dm7Numbers(items){
 const result=new Map(),list=items.find(item=>item.tag==='#FILE'&&item.name==='SceneList'&&!item.filename.endsWith('.old'));
 if(!list)return result;
 try{
  const fields=records(await inflate(list.data,{total:0})),field=fields.find(item=>item.tag==='#MMS FIELD'&&item.name==='SceneList');if(!field)return result;
  const data=readYamahaMms(field.data),banks=data.count(['Bank']),count=data.count(['Bank','Info']);
  if(banks!==2||count<1||count>500)return result;
  for(const name of ['FileName','SceneNumber']){const spec=data.spec(['Bank','Info',name]);if(spec?.type!==0||spec.count!==1||spec.size>(name==='FileName'?128:8))return result;}
  for(let bank=0;bank<banks;bank++)for(let row=0;row<count;row++){
   const indices=count>1?[bank,row]:[bank],file=data.text(['Bank','Info','FileName'],indices),number=data.text(['Bank','Info','SceneNumber'],indices)?.trim();
   if(!file||!/^\d{1,3}(?:\.\d{1,2})?$/.test(number??''))continue;
   const key='Scn/User'+String.fromCharCode(65+bank)+'/'+file,previous=result.get(key);
   result.set(key,result.has(key)&&(!previous||previous.number!==number)?null:{number,bank:String.fromCharCode(65+bank)});
  }
 }catch{/* Unknown or damaged numbering stays explicitly unknown. */}
 return result;
}
// Lazy sessions read scene titles only; channel and DSP models remain deferred.
export async function openDm7(input,{onProgress=()=>{}}={}){
 onProgress({phase:'metadata',completed:null,total:null});
 const items=records(bytesOf(input)),entries=items.filter(item=>item.tag==='#FILE'&&!item.filename.endsWith('.old')&&(item.name==='Current'||item.name.startsWith('Scn/')&&item.filename.endsWith('.dm7s')));
 if(!entries.length||entries.length>128)throw new Error('Die DM7-Datei enthält keine oder zu viele Speicherstände.');
 entries.sort((a,b)=>Number(b.name==='Current')-Number(a.name==='Current'));
 const numbers=await dm7Numbers(items);let scene=0,setupPromise;
 entries.sort((a,b)=>{if(a.name==='Current'||b.name==='Current')return Number(b.name==='Current')-Number(a.name==='Current');const first=numbers.get(a.name+'/'+a.filename),second=numbers.get(b.name+'/'+b.filename);return first&&second?first.bank.localeCompare(second.bank)||Number(first.number)-Number(second.number):Number(Boolean(second))-Number(Boolean(first));});
 const snapshots=entries.map(item=>{const identity=numbers.get(item.name+'/'+item.filename),current=item.name==='Current',base=current?'Aktueller Stand':identity?'Szene '+identity.bank+' '+identity.number:'Speicherstand '+(++scene)+' (Nummer unbekannt)';return {id:current?'current':'dm7:'+item.name+'/'+item.filename,base,label:base,current,number:identity?.number??null,bank:identity?.bank??null};});
 // Scene titles live in their own small MMS field. Do not parse Mixing or DSP schemas.
 const nameBudget={total:0};
 for(let index=0;index<entries.length;index++){
  if(nameBudget.total>=MAX_TOTAL)break;
  if(snapshots[index].current)continue;
  try{
   const fields=records(await inflate(entries[index].data,nameBudget)),field=fields.find(item=>item.tag==='#MMS FIELD'&&item.name==='Scene');
   if(!field)continue;const info=readYamahaMms(field.data),title=info.text(['Title'])||info.text(['Info','Title']);
   if(title&&title!==snapshots[index].label)snapshots[index].label+=' · '+title;
  }catch{/* Optional scene names must not prevent the current view from opening. */}
 }
 const setupItem=items.find(item=>item.tag==='#FILE'&&item.name==='Setup'&&!item.filename.endsWith('.old'));
 const setup=()=>setupPromise??=Promise.resolve().then(async()=>{if(!setupItem)return null;const fields=records(await inflate(setupItem.data,{total:0})),field=fields.find(item=>item.name==='Setup');return field?readYamahaMms(field.data):null;});
 return {snapshots,async read(index,onProgress=()=>{}){
  if(!Number.isInteger(index)||index<0||index>=entries.length)throw new Error('Ungültiger Speicherstand.');
  onProgress({phase:'prepare',completed:null,total:null});const entry=entries[index],base=snapshots[index].base;
  const model=dm7Model(await inflate(entry.data,{total:0}),base,await setup(),false,onProgress),title=model.metadata[0][1];
  const label=title===base?base:base+' · '+title;snapshots[index].label=label;onProgress({phase:'render',completed:null,total:null});return {model,label};
 }};
}
export function openClf(input,{onProgress=()=>{}}={}){
 onProgress({phase:'metadata',completed:null,total:null});
 const bytes=bytesOf(input),r=reader(bytes);if(bytes.length<40||r.u32(0)!==1||r.u32(4,false)!==40)fail();
 const ranges=clfSceneRanges(bytes),blocks=[];
 for(let at=40;at+20<=bytes.length;at+=4){
  if(r.u32(at)!==0x6cff)continue;const header=r.u32(at+4),size=r.u32(at+16);if(header!==20||at+header+size>bytes.length)fail();
  if(string(bytes,at+8,8)==='MEMAPI'){
   if(blocks.length>=128)fail();const range=ranges.find(range=>at>=range.start&&at+header+size<=range.end);
   const label=range?.id===0xfffe?'Aktueller Stand':range?'Szene '+range.id:'Speicherblock '+(blocks.length+1)+' (Nummer unbekannt)';
   blocks.push({at,header,size,label,current:range?.id===0xfffe,indexed:Boolean(range),sceneId:range?.id??null,original:blocks.length});
  }
  at=align(at+header+size)-4;
 }
 if(!blocks.length)throw new Error('Kein unterstützter Kanalspeicher gefunden.');
 blocks.sort((a,b)=>Number(b.current)-Number(a.current));const snapshots=blocks.map(({at,header,size,label,current,sceneId})=>{
  try{if(size===0x9a1c&&r.u16(at+header+16,false)===7){const title=string(bytes,at+header,16).trim();if(title)label+=' · '+title;}}catch{/* Unknown title encoding keeps the neutral scene label. */}
  return {label,current,id:current?'current':sceneId!==null?'ql:scene:'+sceneId:'ql:block:'+at};
 });
 return {snapshots,read(index,onProgress=()=>{}){
  if(!Number.isInteger(index)||index<0||index>=blocks.length)throw new Error('Ungültiger Speicherstand.');
  const {at,header,size,label:base,original,indexed}=blocks[index];onProgress({phase:'prepare',completed:null,total:null});
  const model=clfModel(bytes.subarray(at+header,at+header+size),original,false,onProgress);if(indexed)model.metadata[0]=['Speicherstand',base];
  const label=base+(model.metadata[1]?' · '+model.metadata[1][1]:'');snapshots[index].label=label;onProgress({phase:'render',completed:null,total:null});return {model,label};
 }};
}
