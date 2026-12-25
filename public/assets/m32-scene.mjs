import {m32LowCut} from './low-cut.mjs?v=7f6eb1e5f93d';
import {m32Dynamics} from './dynamics-preview.mjs?v=e254e198a2ab';
import {m32Eq} from './eq-curve.mjs?v=2d69e0b0c2cb';
// Read-only M32/X32 SCN exports. See docs/show-previews.md for format references.
const scalar=value=>typeof value==='string'?value.slice(0,1000):'';
const enabled=value=>value==='ON'?true:value==='OFF'?false:undefined;
const numeric=value=>typeof value==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)&&Number.isFinite(Number(value))?Number(value):null;
const level=value=>value==='-oo'?-Infinity:numeric(value);
const db=value=>value===-Infinity?'−∞':value===null?'–':value.toLocaleString('de-DE',{maximumFractionDigits:2});
export function m32Tokens(line){
 const result=[];let i=0;
 while(i<line.length){
  while(/\s/.test(line[i]??'')&&i<line.length)i++;if(i===line.length)break;
  let value='';
  if(line[i]==='"'){
   i++;let closed=false;
   while(i<line.length){const char=line[i++];if(char==='"'){closed=true;break;}if(char==='\\'&&['"','\\'].includes(line[i]))value+=line[i++];else value+=char;}
   if(!closed)throw new Error('Die SCN-Datei enthält eine unvollständige Zeichenkette.');
  }else{while(i<line.length&&!/\s/.test(line[i]))value+=line[i++];}
  result.push(value);if(result.length>256)throw new Error('Zu viele Werte in einer SCN-Zeile.');
 }
 return result;
}
function sourceInfo(slot,records){
 const result=(label,headamp=null)=>({label,headamp});
 if(slot===null||!Number.isInteger(slot)||slot<0||slot>64)return result('–');
 if(slot===0)return result('OFF');
 if(slot>=39&&slot<=40)return result('USB '+(slot===39?'L':'R'));
 if(slot>=41&&slot<=48)return result('FX '+Math.ceil((slot-40)/2)+' '+(slot%2?'L':'R'));
 if(slot>=49)return result('Bus '+(slot-48));
 const switchMode=records.get('/config/routing')?.[0];
 const blocks=records.get('/config/routing/'+(switchMode==='PLAY'?'PLAY':'IN'));
 if(!['REC','PLAY'].includes(switchMode)||!blocks)return result('Input-Slot '+slot+' (Routing fehlt)');
 const aux=slot>=33,bank=aux?4:Math.floor((slot-1)/8),offset=aux?slot-33:(slot-1)%8,token=blocks[bank];
 const match=/^(AN|A|B|CARD|UIN|AUX)(\d+)-(\d+)$/.exec(token??'');
 if(!match)return result('Input-Slot '+slot+' (Routing unbekannt)');
 const index=Number(match[2])+offset,end=Number(match[3]);
 if(aux&&match[1]==='AUX'&&token==='AUX1-4')return result('Aux '+(offset+1));
 if(index>end)return result(aux?'Aux '+(offset+1):'Input-Slot '+slot+' (Routing unbekannt)');
 if(match[1]==='UIN')return result('User In '+index+' (Input-Slot '+slot+')');
 const group=match[1],headamp=group==='AN'&&index>=1&&index<=32?index-1:group==='A'&&index>=1&&index<=48?32+index-1:group==='B'&&index>=1&&index<=48?80+index-1:null;
 return result(({AN:'Local',A:'AES50-A',B:'AES50-B',CARD:'Card',AUX:'Aux'})[group]+' '+index,headamp);
}
const named=(name,id)=>Boolean(scalar(name).trim())&&!new RegExp('^(?:ch|channel|kanal|kanäle|input|aux|mix\\s*bus(?:se)?|bus|busse|main|matrix|matrizen|mtx|dca|dcas)\\s*0*'+Number(id)+'$','i').test(name.trim());
function mask(value){if(/^%[01]{1,8}$/.test(value??''))return parseInt(value.slice(1),2);const number=numeric(value);return Number.isInteger(number)&&number>=0&&number<=255?number:null;}
function sceneSend(records,path,target){
 const send=records.get(path+'/mix/'+String(target).padStart(2,'0'));
 // Even sends inherit the tap mode from the odd partner in native SCN files.
 if(send&&target%2===0&&send[3]===undefined)return [send[0],send[1],send[2],records.get(path+'/mix/'+String(target-1).padStart(2,'0'))?.[3]];
 return send;
}
// Rack effects whose returns depend on their configured input signal.
const returnEffectTypes=new Set('HALL AMBI RPLT ROOM CHAM PLAT VREV VRM GATE RVRS DLY 3TAP 4TAP CRS FLNG PHAS DIMC FILT ROTA PAN SUB D/RV CR/R FL/R D/CR D/FL MODD GEQ2 GEQ TEQ2 TEQ DES2 DES P1A P1A2 PQ5 PQS PQ5S WAVD LIM CMB CMB2 FAC FAC1M FAC2 LEC LEC2 ULC ULC2 ENH2 ENH EXC2 EXC IMG EDI SON AMP2 AMP DRV2 DRV PIT2 PIT'.split(' '));
function classifyFxReturns(strips,records,fed){
 const coverage=new Map(),idleSlots=new Map();
 const busKnown=bus=>{
  if(coverage.has(bus))return coverage.get(bus);
  const target=String(bus).padStart(2,'0');let complete=records.has('/bus/'+target+'/config')&&records.has('/bus/'+target+'/mix');
  // Missing strips/sends may be omitted snippet data, not proof of an empty bus.
  for(const [kind,count] of [['ch',32],['auxin',8],['fxrtn',8]])for(let i=1;i<=count&&complete;i++){
   const path='/'+kind+'/'+String(i).padStart(2,'0'),mix=records.get(path+'/mix'),send=sceneSend(records,path,bus);
   complete=records.has(path+'/config')&&mix?.length>=6&&['ON','OFF'].includes(mix[0])&&send?.length>=2&&['ON','OFF'].includes(send[0])&&level(send[1])!==null&&['IN/LC','<-EQ','EQ->','PRE','POST','GRP'].includes(send[3]);
  }
  coverage.set(bus,Boolean(complete));return Boolean(complete);
 };
 const slotIdle=slot=>{
  if(idleSlots.has(slot))return idleSlots.get(slot);
  const base='/fx/'+slot,type=records.get(base+'/type')?.[0]??records.get(base)?.[0],source=records.get(base+'/source');
  const idle=returnEffectTypes.has(type)&&source?.length===2&&source.every(value=>{const match=/^MIX(\d+)$/.exec(value),bus=match?Number(match[1]):0;return bus>=1&&bus<=16&&busKnown(bus)&&!fed.has('bus:'+String(bus).padStart(2,'0'));});
  idleSlots.set(slot,Boolean(idle));return Boolean(idle);
 };
 for(const strip of strips){
  if(strip.kind!=='fxrtn')continue;
  const {id,path,config,mix,meta,groups,edited,usable}=strip,n=Number(id),name=scalar(config[0]).trim();
  const generic=!name||new RegExp('^FX\\s*'+Math.ceil(n/2)+'\\s*'+(n%2?'L':'R')+'$','i').test(name)||new RegExp('^FX[- ]?(?:Returns?|Rtn)\\s*0*'+n+'$','i').test(name);
  const flatEq=records.get(path+'/eq')?.[0]==='OFF'&&Array.from({length:4},(_,i)=>records.get(path+'/eq/'+(i+1))).every(band=>band&&['PEQ','LShv','HShv'].includes(band[0])&&numeric(band[2])===0);
  const defaultReturn=generic&&[0,-Infinity].includes(meta.fader)&&meta.pan===(n%2?-100:100)&&mix[0]==='ON'&&mix[2]==='ON'&&mix[4]==='OFF'&&level(mix[5])===-Infinity&&flatEq&&!edited&&groups===0&&!Array.from({length:16},(_,i)=>sceneSend(records,path,i+1)).some(send=>send&&usable(send));
  strip.fxUnused=Boolean(defaultReturn&&slotIdle(Math.ceil(n/2)));
 }
}
function classifyScene(sections,records){
 const strips=[],assigned=new Map(),fed=new Set();let membershipKnown=false;
 for(const section of sections)for(const row of section.rows){
  const kind=({'Kanäle':'ch','Aux-Kanäle':'auxin','FX-Returns':'fxrtn','Busse':'bus','Matrizen':'mtx','Main':'main','DCAs':'dca'})[section.title];
  const id=kind==='main'?(row[0]==='LR'?'st':'m'):kind==='dca'?row[0]:row[0].padStart(2,'0'),path='/'+kind+'/'+id,config=records.get(path+'/config')??[],mix=records.get(kind==='dca'?path:path+'/mix')??[],meta=section.stripData[row[0]],groups=mask(records.get(path+'/grp/dca')?.[0]??records.get(path+'/grp')?.[0]);
  const edited=['eq','dyn','gate','insert'].some(key=>records.get(path+'/'+key)?.[0]==='ON');
  const sends=Array.from({length:16},(_,i)=>sceneSend(records,path,i+1)).filter(Boolean);
  const usable=send=>send[0]==='ON'&&(send[3]==='GRP'||level(send[1])!==-Infinity);
  const preamp=records.get(path+'/preamp');
  // AUX returns have only trim/polarity and EQ: no HPF, gate or dynamics block.
  const auxDefault=kind==='auxin'&&Number(id)<=6&&numeric(config[3])===32+Number(id)&&row[2]==='Aux '+Number(id)&&preamp?.length===2&&numeric(preamp[0])===0&&preamp[1]==='OFF'&&records.get(path+'/eq')?.[0]==='OFF'&&!Array.from({length:4},(_,i)=>records.get(path+'/eq/'+(i+1))).some(band=>band&&(numeric(band[2])!==0||['LCut','HCut'].includes(band[0])));
  const defaultProcessing=kind==='auxin'?auxDefault:preamp&&numeric(preamp[0])===0&&preamp[1]==='OFF'&&preamp[2]==='OFF'&&['eq','dyn'].every(key=>records.has(path+'/'+key));
  const standard=['ch','auxin','fxrtn'].includes(kind)&&!named(config[0],row[0])&&meta.fader===-Infinity&&meta.pan===0&&mix[0]==='ON'&&defaultProcessing&&!edited&&!sends.some(usable)&&mix[4]!=='ON'&&!(groups>0);
  strips.push({kind,id,path,config,mix,meta,row,standard,edited,usable,groups});
  if(groups!==null){membershipKnown=true;for(let bit=0;bit<8;bit++)if(groups&(1<<bit)){const dca=String(bit+1);if(!assigned.has(dca))assigned.set(dca,[]);assigned.get(dca).push(row[1]);}}
 }
 const collectFeeds=()=>{fed.clear();
 for(const strip of strips){
  const {kind,path,mix,standard,usable,meta}=strip;if(standard||strip.fxUnused||['ch','auxin'].includes(kind)&&strip.row[2]==='OFF')continue;
  if(['ch','auxin','fxrtn','bus'].includes(kind)){if(mix[2]==='ON')fed.add('main:st');if(mix[4]==='ON')fed.add('main:m');}
  if(kind!=='dca'&&kind!=='mtx')for(let target=1;target<=(['bus','main'].includes(kind)?6:16);target++)if(usable(sceneSend(records,path,target)??[]))fed.add((['bus','main'].includes(kind)?'mtx:':'bus:')+String(target).padStart(2,'0'));
 }
 };
 collectFeeds();classifyFxReturns(strips,records,fed);collectFeeds();
 for(const {kind,id,config,meta,row,standard,edited,fxUnused} of strips){
  meta.inactiveReason=fxUnused?'Unbelegt':['ch','auxin'].includes(kind)&&row[2]==='OFF'?'OFF':standard?'Standard':'';
  if(kind==='dca'){meta.members=assigned.get(id)??[];if(membershipKnown&&!meta.members.length)meta.inactiveReason='Unbelegt';}
  else if(['bus','mtx','main'].includes(kind)&&!named(config[0],row[0])&&!edited&&!fed.has(kind+':'+id))meta.inactiveReason='Unbelegt';
 }
}
export function parseM32(bytes,{snippet=false}={}){
 if(bytes.byteLength>8*1024*1024)throw new Error('Die SCN-Vorschau unterstützt Dateien bis 8 MB.');
 let source;try{source=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/^\uFEFF/,'');}catch{throw new Error('Die SCN-Datei ist kein lesbarer UTF-8-Text.');}
 if(source.includes('\x00'))throw new Error('Die SCN-Datei enthält ungültige Steuerzeichen.');
 const lines=source.split(/\r?\n/);if(lines.length>10000||lines.some(line=>line.length>16384))throw new Error('Die SCN-Datei ist für die Vorschau zu umfangreich.');
 const header=lines.find(line=>line.trim());if(!/^#\d+\.\d+#\s/.test(header??''))throw new Error('Kein unterstützter M32-/X32-Szenenexport. Erwartet wird eine SCN-Datei mit Versionskopf.');
 const records=new Map();for(const line of lines){if(!line.startsWith('/'))continue;const values=m32Tokens(line);records.set(values.shift(),values);}
 if(snippet){
  // Snippets may address individual OSC leaves instead of whole SCN records.
  const fields={config:['name','icon','color','source'],mix:['on','fader','st','pan','mono','mlevel'],preamp:['trim','invert','hpon','hpslope','hpf']};
  for(const [path,values] of [...records]){
   const leaf=/^(\/(?:ch|auxin|fxrtn|bus|mtx)\/\d{2}|\/main\/(?:st|m)|\/dca\/\d{1,2})\/(config|mix|preamp)\/([a-z]+)$/.exec(path);
   if(leaf){const layout=leaf[2]==='mix'&&leaf[1]==='/main/st'?['on','fader','pan']:fields[leaf[2]],index=layout.indexOf(leaf[3]);if(index>=0){const parent=leaf[1]+'/'+leaf[2],data=records.get(parent)??[];data[index]=values[0];records.set(parent,data);}}
  }
  for(const path of records.keys()){const base=/^(\/(?:ch|auxin|fxrtn|bus|mtx)\/\d{2}|\/main\/(?:st|m)|\/dca\/\d{1,2})\//.exec(path)?.[1];if(base&&!records.has(base+'/config'))records.set(base+'/config',[]);}
 }
 const parts=m32Tokens(header),sections=[];
 for(const [kind,title,maximum] of [['ch','Kanäle',32],['auxin','Aux-Kanäle',8],['fxrtn','FX-Returns',8],['bus','Busse',16],['mtx','Matrizen',6],['main','Main',2],['dca','DCAs',8]]){
  const ids=kind==='main'?['st','m']:Array.from({length:maximum},(_,i)=>kind==='dca'?String(i+1):String(i+1).padStart(2,'0'));
  const rows=[],stripData={};
  for(const id of ids){
   const path='/'+kind+'/'+id,config=records.get(path+'/config'),mix=records.get(kind==='dca'?path:path+'/mix');if(!config&&!mix)continue;
   const fader=level(mix?.[1]),on=enabled(mix?.[0]),slot=numeric(config?.[3]),routes=[];
   if(['ch','auxin','fxrtn','bus'].includes(kind)){
    if(mix?.[2]==='ON')routes.push('Main LR');if(mix?.[4]==='ON')routes.push('Mono ('+db(level(mix[5]))+' dB)');
   }
   const targetKind=['bus','main'].includes(kind)?'mtx':'bus',sendCount=targetKind==='mtx'?6:16;
   if(kind!=='dca'&&kind!=='mtx')for(let target=1;target<=sendCount;target++){
    const send=records.get(path+'/mix/'+String(target).padStart(2,'0'));if(send?.[0]!=='ON')continue;
    const targetConfig=records.get('/'+targetKind+'/'+String(target).padStart(2,'0')+'/config');
    const name=scalar(targetConfig?.[0])||`${targetKind==='mtx'?'Matrix':'Bus'} ${target}`;
    routes.push(`${name} (${db(level(send[1]))} dB${send[3]?', '+scalar(send[3]):''})`);
   }
   const input=['ch','auxin'].includes(kind)?sourceInfo(slot,records):null;
   const headamp=input?.headamp!==null&&input?.headamp!==undefined?{gain:numeric(records.get('/headamp/'+String(input.headamp).padStart(3,'0'))?.[0]),source:input.label,phantom:enabled(records.get('/headamp/'+String(input.headamp).padStart(3,'0'))?.[1])??null}:null;
   const label=kind==='main'?(id==='st'?'LR':'Mono'):String(Number(id));
   rows.push([label,scalar(config?.[0])||`${title} ${label}`,kind==='auxin'&&Number(id)>=7&&slot===0?'USB '+(id==='07'?'L':'R'):input?.label??'–','–','–',on===undefined?'–':on?'Nein':'Ja',db(fader),routes.join(' · ')||'–']);
   stripData[label]={headamp,lowCut:m32LowCut(records.get(path+'/preamp')),polarity:enabled(records.get(path+'/preamp')?.[1])??null,dynamics:m32Dynamics(records,path,'dyn'),gateSettings:m32Dynamics(records,path,'gate'),eqCurve:m32Eq(records,path),fader,pan:numeric(mix?.[kind==='main'&&id==='st'?2:3]),color:scalar(config?.[2]),trim:numeric(records.get(path+'/preamp')?.[0]),eq:enabled(records.get(path+'/eq')?.[0]),dyn:enabled(records.get(path+'/dyn')?.[0]),gate:enabled(records.get(path+'/gate')?.[0])};
  }
  if(rows.length)sections.push({title,columns:['Nr.','Name','Eingangsquelle','Quellenname','Modus','Mute','Fader (dB)','Aktive Sends / Main'],rows,stripData});
 }
 if(!snippet)classifyScene(sections,records);
 if(!sections.length)throw new Error('Die SCN-Datei enthält keine unterstützten Kanal- oder Busdaten.');
 if(snippet)for(const section of sections)section.note='Snippet: nur gespeicherte Einzelwerte. Fehlende Werte bleiben unbekannt; kein berechneter Zustand nach vorherigen Cues.';
 return {kind:'mixer',inactiveFilter:!snippet,title:'M32 / X32'+(snippet?' · Snippet':''),storedStand:scalar(parts[1])||'Einzelne Szene',metadata:[['Szene',scalar(parts[1])],['Dateiversion',scalar(parts[0]).replaceAll('#','')]].filter(([,v])=>v),sections,warnings:snippet?['Dieses Snippet enthält nur einen Ausschnitt der Pulteinstellungen.']:[]};
}
