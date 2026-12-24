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
function dm7Model(bytes,label){
 const fields=records(bytes).filter(record=>record.tag==='#MMS FIELD'),mix=fields.find(field=>field.name==='Mixing');if(!mix)fail();
 const data=readYamahaMms(mix.data),sections=[];
 for(const [key,title] of [['InputChannel','Eingänge'],['Mix','Mix-Busse'],['Matrix','Matrizen'],['Stereo','Stereo'],['DCA','DCAs']]){
  const count=data.count([key]);if(!count)continue;if(count>256)fail();const section={title,columns:[...columns],rows:[],stripData:{}};
  for(let i=0;i<count;i++){
   const get=path=>data.value([key,...path],[i]),text=path=>data.text([key,...path],[i]),id=String(i+1),name=text(['Label','Name'])?.trim()||title+' '+id;
   const on=bool(get(['Fader','On'])),polarity=bool(get(['Input','Phase'])),bank=get(['InPatch','Select']);
   // Bank selection is a packed boolean in the supported schema. Source stays
   // an explicit raw patch code: no unverified port-number conversion.
   const source=typeof bank==='boolean'?data.value([key,'InPatch','Bank','Source'],[i,bank?1:0]):null;
   const sourceLabel=Number.isInteger(source)?'Patch-Code 0x'+source.toString(16).padStart(8,'0'):'';
   section.rows.push([id,name,sourceLabel,on===null?'':on?'Nein':'Ja']);
   section.stripData[id]={knownOnly:true,color:colors[text(['Label','Color'])],polarity};
  }
  sections.push(section);
 }
 if(!sections.length)fail();
 let sceneTitle='';const scene=fields.find(field=>field.name==='Scene');
 if(scene){try{const info=readYamahaMms(scene.data);sceneTitle=info.text(['Title'])||info.text(['Info','Title'])||'';}catch{/* Mixing remains independently valid. */}}
 return {title:'Yamaha DM7',kind:'mixer',metadata:[['Speicherstand',sceneTitle||label]],sections,warnings:[dmWarning]};
}
const dmWarning='Bestätigte Beschriftungen, Farben, Kanal-On und Polarität. Patch-Codes sind unveränderte Rohwerte. Pegel, Pan, EQ-, Dynamik- und Headampwerte werden mangels bestätigter Skalierung nicht dargestellt.';
export async function parseDm7(input){
 const bytes=bytesOf(input),items=records(bytes),budget={total:0},snapshots=[];
 for(const item of items){
  if(item.tag!=='#FILE'||item.filename.endsWith('.old')||!(item.name==='Current'||(item.name.startsWith('Scn/')&&item.filename.endsWith('.dm7s'))))continue;
  if(snapshots.length>=128)throw new Error('Die Yamaha-Datei enthält zu viele Speicherstände für diese Vorschau.');
  const label=item.name==='Current'?'Aktueller Stand':'Szene '+(snapshots.filter(item=>item.scene).length+1);
  const model=dm7Model(await inflate(item.data,budget),label);snapshots.push({label:model.metadata[0][1]===label?label:label+' · '+model.metadata[0][1],model,scene:item.name!=='Current'});
 }
 if(!snapshots.length)throw new Error('Die DM7-Datei enthält keinen unterstützten aktuellen Stand oder gespeicherte Szenen.');
 return {...snapshots[0].model,snapshots};
}
const clfWarning='CL/QL: bestätigte Kanalnamen und ausgewählte Eingangsquellcodes. Physisches Pultmodell, Pegel, Mute, Pan, EQ, Dynamik und Headamps sind nicht sicher bestimmt und werden nicht dargestellt. Die Kanalslots entsprechen dem gespeicherten CL/QL-Speicher, nicht zwingend der Kanalzahl des Pults.';
function clfModel(body,index){
 if(body.length!==0x9a1c)fail();
 const names=[];for(let i=0;i<88;i++){const at=0x7238+i*4,raw=new Uint8Array(8);raw.set(body.subarray(at,at+4));raw.set(body.subarray(at+384,at+388),4);names.push(string(raw,0,8).trim());}
 if(names.filter(Boolean).length<8)fail();
 const sections=[];
 for(const [title,start,count] of [['Eingänge · Speicherslots',0,72],['Stereo-Eingänge · Speicherslots',72,16]]){
  const section={title,columns:columns.slice(0,3),rows:[],stripData:{}};
  for(let j=0;j<count;j++){const i=start+j,id=String(j+1),code=body[0x712b+i];
   const source=code===0?'Nicht gepatcht':code<=0x40?'Dante '+code:code<=0x48?'Local '+(code-0x40):code>=0xc1&&code<=0xd8?'Local '+(code-0xc0+8):'Quellcode 0x'+code.toString(16).padStart(2,'0');
   section.rows.push([id,names[i]||'Slot '+(i+1),source]);section.stripData[id]={knownOnly:true};
  }sections.push(section);
 }
 const title=string(body,0,16).trim();return {title:'Yamaha CL/QL',kind:'mixer',metadata:[['Speicherblock',String(index+1)],...(title?[['Titel',title]]:[])],sections,warnings:[clfWarning]};
}
export function parseClf(input){
 const bytes=bytesOf(input),r=reader(bytes);if(bytes.length<40||r.u32(0)!==1||r.u32(4,false)!==40)fail();
 const snapshots=[];
 for(let at=40;at+20<=bytes.length;at+=4){
  if(r.u32(at)!==0x6cff)continue;const header=r.u32(at+4),size=r.u32(at+16);if(header!==20||at+header+size>bytes.length)fail();
  if(string(bytes,at+8,8)==='MEMAPI'){
   if(size!==0x9a1c)throw new Error('Diese CL/QL-MEMAPI-Version wird noch nicht zuverlässig unterstützt.');
   if(snapshots.length>=128)fail();const model=clfModel(bytes.subarray(at+header,at+header+size),snapshots.length);
   snapshots.push({label:'Speicherblock '+(snapshots.length+1)+(model.metadata[1]?' · '+model.metadata[1][1]:''),model});
  }
  at=align(at+header+size)-4;
 }
 if(!snapshots.length)throw new Error('In dieser CL/QL-Datei wurde kein unterstützter Kanalspeicher gefunden.');
 return {...snapshots[0].model,snapshots};
}
