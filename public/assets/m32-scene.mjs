// Read-only M32/X32 SCN exports. See docs/show-previews.md for format references.
const scalar=value=>typeof value==='string'?value.slice(0,1000):'';
const enabled=value=>value==='ON'?true:value==='OFF'?false:undefined;
const numeric=value=>typeof value==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)&&Number.isFinite(Number(value))?Number(value):null;
const level=value=>value==='-oo'?-Infinity:numeric(value);
const db=value=>value===-Infinity?'−∞':value===null?'–':value.toLocaleString('de-DE',{maximumFractionDigits:2});
function tokens(line){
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
function sourceSlot(slot,records){
 if(slot===null||!Number.isInteger(slot)||slot<0||slot>64)return '–';
 if(slot===0)return 'OFF';
 if(slot>=39&&slot<=40)return 'USB '+(slot===39?'L':'R');
 if(slot>=41&&slot<=48)return 'FX '+Math.ceil((slot-40)/2)+' '+(slot%2?'L':'R');
 if(slot>=49)return 'Bus '+(slot-48);
 const switchMode=records.get('/config/routing')?.[0];
 const blocks=records.get('/config/routing/'+(switchMode==='PLAY'?'PLAY':'IN'));
 if(!['REC','PLAY'].includes(switchMode)||!blocks)return 'Input-Slot '+slot+' (Routing fehlt)';
 const aux=slot>=33,bank=aux?4:Math.floor((slot-1)/8),offset=aux?slot-33:(slot-1)%8,token=blocks[bank];
 const match=/^(AN|A|B|CARD|UIN|AUX)(\d+)-(\d+)$/.exec(token??'');
 if(!match)return 'Input-Slot '+slot+' (Routing unbekannt)';
 const index=Number(match[2])+offset,end=Number(match[3]);
 if(aux&&match[1]==='AUX'&&token==='AUX1-4')return 'Aux '+(offset+1);
 if(index>end)return aux?'Aux '+(offset+1):'Input-Slot '+slot+' (Routing unbekannt)';
 if(match[1]==='UIN')return 'User In '+index+' (Input-Slot '+slot+')';
 return ({AN:'Local',A:'AES50-A',B:'AES50-B',CARD:'Card',AUX:'Aux'})[match[1]]+' '+index;
}
export function parseM32(bytes){
 if(bytes.byteLength>8*1024*1024)throw new Error('Die SCN-Vorschau unterstützt Dateien bis 8 MB.');
 let source;try{source=new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/^\uFEFF/,'');}catch{throw new Error('Die SCN-Datei ist kein lesbarer UTF-8-Text.');}
 if(source.includes('\x00'))throw new Error('Die SCN-Datei enthält ungültige Steuerzeichen.');
 const lines=source.split(/\r?\n/);if(lines.length>10000||lines.some(line=>line.length>16384))throw new Error('Die SCN-Datei ist für die Vorschau zu umfangreich.');
 const header=lines.find(line=>line.trim());if(!/^#\d+\.\d+#\s/.test(header??''))throw new Error('Kein unterstützter M32-/X32-Szenenexport. Erwartet wird eine SCN-Datei mit Versionskopf.');
 const records=new Map();for(const line of lines){if(!line.startsWith('/'))continue;const values=tokens(line);records.set(values.shift(),values);}
 const parts=tokens(header),sections=[];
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
   const label=kind==='main'?(id==='st'?'LR':'Mono'):String(Number(id));
   rows.push([label,scalar(config?.[0])||`${title} ${label}`,['ch','auxin'].includes(kind)?sourceSlot(slot,records):'–','–','–',on===undefined?'–':on?'Nein':'Ja',db(fader),routes.join(' · ')||'–']);
   stripData[label]={fader,pan:numeric(mix?.[kind==='main'&&id==='st'?2:3]),color:scalar(config?.[2]),trim:numeric(records.get(path+'/preamp')?.[0]),eq:enabled(records.get(path+'/eq')?.[0]),dyn:enabled(records.get(path+'/dyn')?.[0]),gate:enabled(records.get(path+'/gate')?.[0])};
  }
  if(rows.length)sections.push({title,columns:['Nr.','Name','Eingangsquelle','Quellenname','Modus','Mute','Fader (dB)','Aktive Sends / Main'],rows,stripData});
 }
 if(!sections.length)throw new Error('Die SCN-Datei enthält keine unterstützten Kanal- oder Busdaten.');
 return {kind:'mixer',title:'M32 / X32',metadata:[['Szene',scalar(parts[1])],['Dateiversion',scalar(parts[0]).replaceAll('#','')]].filter(([,v])=>v),sections,warnings:[]};
}
