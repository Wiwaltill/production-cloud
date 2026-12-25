import {isM32Show,parseM32Show} from './m32-show.mjs?v=faacd1cbafb3';
import {sceneMatches} from './scene-search.mjs?v=3d04699d4196';
import {previewPhase} from './preview-phase.mjs?v=91f91d6f84a3';
import {highCutView} from './high-cut.mjs?v=26e233b665d0';
import {yamahaEqButton} from './yamaha-eq.mjs?v=cec23cd183c8';
import {parseDm7,parseClf} from './yamaha-scenes.mjs?v=c8eb295f9926';
import {wingLowCut,lowCutView} from './low-cut.mjs?v=7f6eb1e5f93d';
import {panGraphic,inputGainView,inputStatusView} from './channel-input.mjs?v=7704d02b0bf6';
import {wingDynamics,dynamicsButton} from './dynamics-preview.mjs?v=e254e198a2ab';
import {wingEq,eqGraphic,eqDetail} from './eq-curve.mjs?v=2d69e0b0c2cb';
import {parseM32} from './m32-scene.mjs?v=c0cdc5242d3d';
// Read-only views of WING JSON snapshots and Wireless Workbench XML exports.
// Format references and supported variants are documented in docs/show-previews.md.
const LIMIT=8*1024*1024,MAX_ROWS=5000;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const text=value=>['string','number','boolean'].includes(typeof value)?String(value).slice(0,1000):'';
const yes=value=>value===true||value===1;
const knownSwitch=value=>value===true||value===1?true:value===false||value===0?false:null;
const flag=value=>value===undefined?'–':yes(value)?'Ja':'Nein';
const number=value=>typeof value==='number'&&Number.isFinite(value)?value:null;
const db=value=>number(value)===null?'–':value<=-144?'−∞':new Intl.NumberFormat('de-DE',{maximumFractionDigits:2}).format(value);
const entries=value=>object(value)?Object.entries(value).filter(([id,row])=>/^\d+$/.test(id)&&object(row)).sort((a,b)=>Number(a[0])-Number(b[0])):[];
function validateTree(root){
 const pending=[[root,0]];let count=0;
 while(pending.length){const [node,depth]=pending.pop();if(++count>250000||depth>64)throw new Error('Die Showdatei ist für die Vorschau zu komplex.');if(node&&typeof node==='object')for(const value of Object.values(node))pending.push([value,depth+1]);}
}
function decode(bytes){
 if(bytes.byteLength>LIMIT)throw new Error('Die Showübersicht unterstützt Dateien bis 8 MB.');
 try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes).replace(/^\uFEFF/,'');}catch{throw new Error('Die Datei ist kein lesbarer UTF-8-Export. Bitte einen WING-Snapshot oder eine WWB-XML-Datei verwenden.');}
}
function wingInput(data,ch){
 const settings=ch.in?.set??{},conn=ch.in?.conn??{};
 // A saved global Main selection suppresses individual Alt selections.
 const alt=yes(settings.altsrc)&&data.io?.altsw!==false&&data.io?.altsw!==0;
 const group=alt?conn.altgrp:conn.grp,index=alt?conn.altin:conn.in;
 const off=group==='OFF';
 return {settings,group,index,off};
}
function wingHeadamp(data,ch){
 const {group,index,off}=wingInput(data,ch);
 if(off||!['LCL','A','B','C'].includes(group)||!Number.isInteger(Number(index))||Number(index)<1||Number(index)>64)return null;
 return {gain:number(data.io?.in?.[group]?.[index]?.g),source:group+' '+index,phantom:knownSwitch(data.io?.in?.[group]?.[index]?.vph)};
}
function wingSourcePolarity(data,ch){const {group,index,off}=wingInput(data,ch);return off?null:knownSwitch(data.io?.in?.[group]?.[index]?.pol);}
const mixerPreferenceKey='production-cloud-hide-inactive';
let mixerPreference=false;
function hiddenPreference(){try{const saved=localStorage.getItem(mixerPreferenceKey);if(saved!==null)mixerPreference=saved==='1';}catch{}return mixerPreference;}
function saveHiddenPreference(value){mixerPreference=value;try{localStorage.setItem(mixerPreferenceKey,value?'1':'0');}catch{}}
function customMixerName(name,id){name=text(name).trim();return Boolean(name)&&!new RegExp('^(?:ch|channel|kanal|kanäle|input|aux|bus|busse|main|matrix|matrizen|mtx|dca|dcas)\\s*0*'+Number(id)+'$','i').test(name);}
function wingConfigured(strip,id){
 if(customMixerName(strip.name,id))return true;
 if([strip.eq,strip.dyn,strip.gate,strip.peq,strip.preins,strip.postins,strip.dly].some(node=>yes(node?.on)))return true;
 return Object.entries(strip.eq??{}).some(([key,value])=>/^(?:lg|hg|tilt|\d+g)$/.test(key)&&number(value)!==null&&value!==0)||number(strip.in?.set?.trim)!==null&&strip.in.set.trim!==0;
}
function wingDcas(data){
 const assigned=new Map();
 for(const kind of ['ch','aux','bus','main','mtx'])for(const [id,strip] of entries(data[kind]))for(const match of text(strip.tags).matchAll(/(?:^|[\s,;])#D(1[0-6]|[1-9])(?=$|[\s,;])/gi)){
  const target=String(Number(match[1]));if(!assigned.has(target))assigned.set(target,[]);assigned.get(target).push(text(strip.name)||kind.toUpperCase()+' '+id);
 }
 return assigned;
}
function wingStandard(data,id,ch){
 const {settings,group,index}=wingInput(data,ch),source=data.io?.in?.[group]?.[index];
 const generic=(value,number)=>{value=text(value).trim();return !value||new RegExp('^(?:ch|channel|kanal|input|aux)\\s*0*'+Number(number)+'$','i').test(value);};
 if(!generic(ch.name,id)||!generic(source?.name,index)&&text(source?.name).replace(/\s/g,'').toUpperCase()!==String(group)+String(index))return false;
 if(!group||['OFF','BUS','MAIN','MTX','USR'].includes(group))return false;
 if(number(ch.fdr)===null||ch.fdr>-144||number(ch.pan)!==0||number(settings.trim)!==0||![false,0].includes(ch.mute))return false;
 if(!object(ch.eq)||![false,0].includes(ch.eq.on)||!object(ch.dyn)||![false,0].includes(ch.dyn.on))return false;
 if([ch.gate,ch.peq,ch.preins,ch.postins].some(node=>yes(node?.on))||[ch.flt?.lc,ch.flt?.hc,ch.flt?.tf,settings.inv,settings.dlyon,source?.vph,source?.mute,source?.pol].some(yes))return false;
 if(Object.entries(ch.eq).some(([key,value])=>/^(?:lg|hg|tilt|\d+g)$/.test(key)&&number(value)!==null&&value!==0))return false;
 if([settings.bal,source?.g].some(value=>number(value)!==null&&value!==0)||text(ch.tags).trim()||text(source?.tags).trim())return false;
 if([ch.col,source?.col].some(value=>number(value)!==null&&value!==1)||[ch.icon,source?.icon].some(value=>number(value)!==null&&![0,1].includes(value)))return false;
 if(Object.values(ch.send??{}).some(send=>yes(send?.on)&&(send.mode==='GRP'||number(send.lvl)===null||send.lvl>-144)))return false;
 if(Object.entries(ch.main??{}).some(([target,send])=>yes(send?.on)&&(target!=='1'||number(send.lvl)!==0||yes(send.pre))))return false;
 return true;
}
function wingUsage(data,standard){
 // Propagate potential feeds from real/unknown inputs. Mute and fader positions
 // do not erase assignments; an explicitly closed send does not feed its target.
 const nodes=new Map(),edges=new Map(),live=new Set();
 const key=(group,id)=>/^\d+$/.test(String(id))?group+':'+Number(id):null;
 const link=(from,to)=>{if(!to)return;if(!edges.has(from))edges.set(from,new Set());edges.get(from).add(to);};
 for(const kind of ['ch','aux','bus','main','mtx'])for(const [id,strip] of entries(data[kind]))nodes.set(({'ch':'CH','aux':'AUX','bus':'BUS','main':'MAIN','mtx':'MTX'})[kind]+':'+Number(id),{kind,id,strip});
 for(const [id,{kind,strip,id:stripId}] of nodes){
  if(['bus','main','mtx'].includes(kind)&&wingConfigured(strip,stripId))live.add(id);
  if(['ch','aux'].includes(kind)){
   const {group,index,off}=wingInput(data,strip);
   if(!off&&!standard.has(id)){if(['BUS','MAIN','MTX'].includes(group)){const source=key(group,index);if(source&&nodes.has(source))link(source,id);else live.add(id);}else if(group==='USR'){
     const user=data.io?.in?.USR?.[index]?.user;
     if(!user||user.grp===undefined)live.add(id);else if(user.grp!=='OFF'){
      const source=key(user.grp,user.in);if(['BUS','MAIN','MTX'].includes(user.grp)&&source&&nodes.has(source))link(source,id);else live.add(id);
     }
    }else{
     const catalog=data.io?.in?.[group],position=Number(index);
     const invalidIndex=index!==undefined&&(!Number.isInteger(position)||position<1);
     const missingSource=object(catalog)&&index!==undefined&&!Object.hasOwn(catalog,String(index));
     if(!invalidIndex&&!missingSource)live.add(id);
    }}
  }
  if(yes(strip.dir?.on)&&strip.dir?.in!=='OFF')live.add(id);
  for(const [target,send] of Object.entries(strip.send??{}))if(yes(send?.on)&&(send.mode==='GRP'||number(send.lvl)===null||send.lvl>-144))link(id,key(/^MX/.test(target)?'MTX':'BUS',target.replace(/^MX/,'')));
  for(const [target,send] of Object.entries(strip.main??{}))if(yes(send?.on))link(id,key('MAIN',target));
 }
 const queue=[...live];for(let i=0;i<queue.length;i++)for(const target of edges.get(queue[i])??[])if(!live.has(target)){live.add(target);queue.push(target);}
 return {live,nodes};
}
export function parseWing(bytes){
 let root;try{root=JSON.parse(decode(bytes));}catch(error){if(error instanceof SyntaxError)throw new Error('Kein lesbarer WING-Snapshot. Unterstützt werden JSON-Dateien im SNAP-/SNIP-Format.');throw error;}
 validateTree(root);
 if(!object(root)||!object(root.ae_data)||!/^snapshot\.|^snippet\./i.test(text(root.type)))throw new Error('Dieses WING-Dateiformat wird noch nicht unterstützt. Bitte einen SNAP-/SNIP-Export verwenden.');
 const data=root.ae_data,sections=[],warnings=[];
 const dcas=wingDcas(data);
 const complete=/^snapshot\./i.test(root.type)&&['ch','aux','bus','main','mtx'].every(kind=>object(data[kind]))&&object(data.io?.in)&&object(data.io?.out);
 const standard=new Set();if(complete)for(const kind of ['ch','aux'])for(const [id,ch] of entries(data[kind]))if(wingStandard(data,id,ch))standard.add((kind==='ch'?'CH':'AUX')+':'+Number(id));
 const usage=wingUsage(data,standard);
 const routeName=(kind,id)=>text(data[kind]?.[id]?.name)||`${kind==='bus'?'Bus':kind==='main'?'Main':'Matrix'} ${id}`;
 for(const [kind,label] of [['ch','Kanäle'],['aux','Aux-Kanäle'],['bus','Busse'],['main','Main'],['mtx','Matrizen'],['dca','DCAs']]){
  if(entries(data[kind]).length>512)throw new Error('Die WING-Datei enthält zu viele Channel-Strips (maximal 512 pro Bereich).');
  const rows=entries(data[kind]).map(([id,ch])=>{
   const {settings,group,index}=wingInput(data,ch),source=data.io?.in?.[group]?.[index];
   const sourceName=text(source?.name),name=yes(settings.srcauto)?sourceName:text(ch.name);
   const routes=[];
   for(const [target,send] of Object.entries(ch.main??{}))if(yes(send?.on))routes.push(`${routeName('main',target)} (${db(send.lvl)} dB)`);
   for(const [target,send] of Object.entries(ch.send??{}))if(yes(send?.on))routes.push(`${/^MX/.test(target)?routeName('mtx',target.slice(2)):routeName('bus',target)} (${db(send.lvl)} dB${text(send.mode)?', '+text(send.mode):''})`);
   return [id,name||`${label==='Kanäle'?'Kanal':label} ${id}`,group?(group==='OFF'?'OFF':`${text(group)} ${text(index)}`):'–',sourceName||'–',text(source?.mode)||'–',flag(ch.mute),db(ch.fdr),routes.join(' · ')||'–'];
  });
  if(rows.length)sections.push({title:label,stripData:Object.fromEntries(entries(data[kind]).map(([id,ch])=>[id,{members:kind==='dca'?dcas.get(String(Number(id)))??[]:undefined,inactiveReason:['ch','aux'].includes(kind)&&wingInput(data,ch).off?'OFF':['ch','aux'].includes(kind)&&standard.has((kind==='ch'?'CH':'AUX')+':'+Number(id))?'Standard':complete&&kind==='dca'&&!(dcas.get(String(Number(id)))?.length)?'Unbelegt':complete&&['ch','aux','bus','main','mtx'].includes(kind)&&!(['bus','main','mtx'].includes(kind)&&wingConfigured(ch,id))&&!usage.live.has(({'ch':'CH','aux':'AUX','bus':'BUS','main':'MAIN','mtx':'MTX'})[kind]+':'+Number(id))?'Unbelegt':'',fader:number(ch.fdr)===null?null:ch.fdr<=-144?-Infinity:ch.fdr,pan:number(ch.pan),trim:number(ch.in?.set?.trim),headamp:wingHeadamp(data,ch),lowCut:wingLowCut(ch.flt),polarity:knownSwitch(ch.in?.set?.inv),sourcePolarity:wingSourcePolarity(data,ch),dynamics:wingDynamics(ch,'dyn'),gateSettings:wingDynamics(ch,'gate'),eqCurve:wingEq(ch.eq),eq:ch.eq?.on,dyn:ch.dyn?.on,gate:ch.gate?.on}])),columns:['Nr.','Name','Eingangsquelle','Quellenname','Modus','Mute','Fader (dB)','Aktive Sends / Main'],rows});
 }
 if(!sections.length)throw new Error('Der WING-Export enthält keine unterstützten Kanal- oder Busdaten.');
 if(/^snippet\./i.test(root.type))warnings.push('Dieser Snippet enthält nur einen Ausschnitt der Pulteinstellungen. Fehlende Werte werden als „–“ angezeigt.');
 return {kind:'mixer',inactiveFilter:true,title:'WING',storedStand:/^snippet\./i.test(root.type)?'Snippet (einzelner Ausschnitt)':'Snapshot (einzelner Stand)',metadata:[['Pult',text(root.creator_name)],['Modell',text(root.creator_model)],['Firmware',text(root.creator_fw??root.creator_vers)],['Dateityp',text(root.type)],['Erstellt',text(root.created)]].filter(([,v])=>v),sections,warnings};
}
const children=(node,name)=>[...node.children].filter(child=>child.localName===name);
const field=(node,name)=>text(children(node,name)[0]?.textContent?.trim());
export function parseWorkbench(bytes){
 const source=decode(bytes);
 if(/<!DOCTYPE|<!ENTITY/i.test(source))throw new Error('XML mit Dokumenttyp- oder Entity-Deklarationen wird nicht unterstützt.');
 const xml=new DOMParser().parseFromString(source,'application/xml'),root=xml.documentElement;
 if(xml.querySelector('parsererror')||!['show','coord_workspace_ex_root'].includes(root.localName))throw new Error('Keine unterstützte Wireless-Workbench-XML-Datei. Bitte eine SHW- oder CWS-Datei verwenden; Show-Packs müssen zuvor entpackt werden.');
 const stack=[[root,0]];let count=0;while(stack.length){const [node,depth]=stack.pop();if(++count>100000||depth>64)throw new Error('Die WWB-Datei ist für die Vorschau zu komplex.');for(const child of node.children)stack.push([child,depth+1]);}
 const sections=[],warnings=[];
 const frequency=(value,units='khz')=>{if(!/^\d+(?:\.\d+)?$/.test(value))return value?'Ungültig':'–';const amount=Number(value),factor=units.toLowerCase()==='mhz'?1:units.toLowerCase()==='hz'?1/1000000:units.toLowerCase()==='khz'?1/1000:null;return factor===null?'Unbekannte Einheit':amount===0?'Nicht gesetzt':(amount*factor).toLocaleString('de-DE',{minimumFractionDigits:3,maximumFractionDigits:6});};
 const inventory=[];
 for(const inv of root.getElementsByTagName('inventory'))for(const device of children(inv,'device'))for(const ch of children(device,'channel')){
  if(inventory.length>=MAX_ROWS)throw new Error('Die WWB-Datei enthält mehr als 5000 Inventarkanäle.');
  inventory.push([text(ch.getAttribute('number')),field(ch,'channel_name')||'Unbenannter Kanal',field(device,'manufacturer'),field(device,'model'),field(device,'band'),field(device,'zone'),frequency(field(ch,'frequency')),field(ch,'group_channel')]);
 }
 if(inventory.length)sections.push({title:'Geräteinventar',columns:['Kanal','Name','Hersteller','Modell','Band','Zone','Frequenz (MHz)','Gruppe / Kanal'],rows:inventory});
 const candidates=[];
 for(const pool of root.getElementsByTagName('mic_channels'))for(const entry of children(pool,'freq_entry')){
  if(candidates.length>=MAX_ROWS)throw new Error('Die WWB-Datei enthält mehr als 5000 Einträge in der Frequenzkoordination.');
  const key=children(entry,'compat_key')[0];
  candidates.push([field(entry,'source_name'),field(entry,'manufacturer'),key?field(key,'series'):'',key?field(key,'mode'):'',key?field(key,'zone'):'',frequency(field(entry,'value'),pool.getAttribute('units')||'khz'),field(entry,'gr_ch')]);
 }
 if(candidates.length)sections.push({title:'Frequenzkoordination',columns:['Name','Hersteller','Serie','Modus','Zone','Frequenz (MHz)','Gruppe / Kanal'],rows:candidates,note:'Gespeicherte Frequenzkoordination einschließlich möglicher Reservefrequenzen. Eine Zuordnung zu tatsächlich belegten Kanälen ist nur im Geräteinventar enthalten.'});
 if(!sections.length)throw new Error('Die WWB-Datei enthält kein lesbares Geräteinventar und keine unterstützte Frequenzliste.');
 return {title:'Shure Wireless Workbench',metadata:[['Softwareversion',text(root.getAttribute('appl_version'))],['Dateiversion',text(root.getAttribute('version'))]].filter(([,v])=>v),sections,warnings};
}
export function parseShow(bytes,format,{filename=''}={}){if(format==='m32snippet')return parseM32(bytes,{snippet:true});if(format==='wwb'&&isM32Show(bytes))return parseM32Show(bytes,filename);if(format==='dm7')return parseDm7(bytes);if(format==='clf')return parseClf(bytes);if(format==='m32')return parseM32(bytes);if(format==='wing')return parseWing(bytes);if(format==='wwb')return parseWorkbench(bytes);throw new Error('Unbekanntes Showformat.');}
export function overviewTable(section,rows=section.rows){
 const table=document.createElement('table');table.className='table table-sm table-striped align-middle mb-0 show-overview-table';
 const head=table.createTHead().insertRow();for(const name of section.columns){const cell=document.createElement('th');cell.scope='col';cell.textContent=name;head.append(cell);}
 const body=table.createTBody();for(const values of rows){const row=body.insertRow();const id=values[section.columns.indexOf('Nr.')],reason=section.stripData?.[id]?.inactiveReason;if(reason){row.className='table-secondary';row.title=reason;}for(const value of values){const cell=row.insertCell();cell.textContent=text(value)||'–';}}
 return table;
}
function element(tag,className,value){const node=document.createElement(tag);node.className=className;if(value!==undefined)node.textContent=text(value);return node;}
function cardValue(section,row,name){const index=section.columns.indexOf(name);return index<0?'':text(row[index]);}
export function overviewCards(section,rows){
 const result=document.createElement('div'),groups=new Map(),wireless=section.columns.includes('Frequenz (MHz)');
 for(const row of rows){
  const value=name=>cardValue(section,row,name);
  const group=wireless?[value('Zone')||'Ohne Zone',value('Hersteller'),value('Modell')||value('Serie'),value('Band'),value('Modus')].filter(Boolean).join(' · '):'';
  if(!groups.has(group))groups.set(group,[]);groups.get(group).push(row);
 }
 for(const [name,items] of groups){
  const group=element('section','mb-3');
  if(name){const heading=element('h3','h6 d-flex flex-wrap gap-2 align-items-center mb-2',name);heading.append(element('span','badge text-bg-secondary',items.length));group.append(heading);}
  const grid=element('div','row g-2');
  for(const row of items){
   const value=name=>cardValue(section,row,name),column=element('div','col-12 col-md-6 col-xl-4');
   const card=element('article','card h-100 show-overview-entry'),body=element('div','card-body p-3');
   const heading=element('div','d-flex justify-content-between align-items-start gap-2 mb-2');
   heading.append(element('h4','h6 mb-0 text-break text-body-emphasis',value('Name')||'Unbenannter Kanal'));
   const id=value('Nr.')||value('Kanal');if(id)heading.append(element('span','badge text-bg-secondary flex-shrink-0',(wireless?'CH ':'#')+id));
   body.append(heading);
   if(wireless){
    const frequency=value('Frequenz (MHz)'),numeric=/^\d/.test(frequency);
    const line=element('div','show-frequency fw-semibold mb-2 '+(numeric?'text-body-emphasis':'text-body-secondary'),frequency);
    if(numeric)line.append(element('span','small fw-normal text-body-secondary ms-1','MHz'));body.append(line);
    const details=element('div','d-flex flex-wrap gap-2 small text-body-secondary');
    if(value('Gruppe / Kanal'))details.append(element('span','badge text-bg-light border text-wrap','Gruppe / Kanal: '+value('Gruppe / Kanal')));
    if(!details.children.length)details.append(element('span','','Gruppe / Kanal nicht angegeben'));body.append(details);
   }else{
    const info=element('div','d-flex flex-wrap align-items-center gap-2 small');
    if(value('Eingangsquelle')&&value('Eingangsquelle')!=='–')info.append(element('span','badge text-bg-primary',value('Eingangsquelle')));
    if(value('Mute')==='Ja')info.append(element('span','badge text-bg-warning','Stumm'));else if(value('Mute')==='Nein')info.append(element('span','badge text-bg-success','Nicht stumm'));
    if(value('Fader (dB)')!=='–')info.append(element('span','ms-auto fw-semibold','Fader '+value('Fader (dB)')+' dB'));body.append(info);
    const source=[value('Quellenname'),value('Modus')].filter(v=>v&&v!=='–').join(' · ');if(source)body.append(element('p','small text-body-secondary mt-2 mb-0 text-break',source));
    const sends=value('Aktive Sends / Main');if(sends&&sends!=='–')body.append(element('p','small border-top pt-2 mt-2 mb-0 text-break',sends));
   }
   card.append(body);column.append(card);grid.append(column);
  }
  group.append(grid);result.append(group);
 }
 return result;
}
function faderPosition(value){
 if(value===null||value===undefined)return null;if(value===-Infinity)return 0;
 const scale=[[-90,0],[-60,15],[-30,35],[-10,60],[0,80],[10,100]];
 if(value<=-90)return 0;if(value>=10)return 100;
 for(let i=1;i<scale.length;i++)if(value<=scale[i][0])return scale[i-1][1]+(value-scale[i-1][0])/(scale[i][0]-scale[i-1][0])*(scale[i][1]-scale[i-1][1]);
 return null;
}
export function overviewStrips(section,rows,signal){
 const bank=element('div','channel-bank');bank.tabIndex=0;bank.setAttribute('role','region');bank.setAttribute('aria-label',section.title+' – Channel-Strips');
 for(const row of rows){
  const value=name=>cardValue(section,row,name),data=section.stripData?.[value('Nr.')]??{},name=value('Name');
  const strip=element('article','card channel-strip show-overview-entry'+(data.inactiveReason?' channel-strip-inactive':''));
  if(data.inactiveReason)strip.dataset.inactiveState=data.inactiveReason==='OFF'?'off':data.inactiveReason==='Standard'?'standard':'unused';
  const tone=({RD:'red',GN:'green',YE:'yellow',BL:'blue',MG:'purple',CY:'cyan',WH:'white'})[String(data.color??'').replace(/i$/,'')];if(tone)strip.dataset.tone=tone;
  const header=element('div','channel-strip-header bg-body-tertiary p-2');
  header.append(element('span','small text-body-secondary','#'+value('Nr.')),Object.assign(element('h3','channel-strip-name mb-1 text-body-emphasis',name),{title:name}));
  const source=element('div','channel-strip-source small text-body-secondary',[value('Eingangsquelle'),value('Quellenname')].filter(v=>v&&v!=='–').join(' · ')||'–');source.title=[value('Eingangsquelle'),value('Quellenname'),value('Modus')].filter(v=>v&&v!=='–').join(' · ');header.append(source);strip.append(header);
  const body=element('div','p-2');
  const mute=value('Mute'),state=element('span','d-block text-center badge mb-2 '+(data.inactiveReason?'text-bg-secondary':mute==='Ja'?'text-bg-danger':mute==='Nein'?'text-bg-success':'text-bg-secondary'),data.inactiveReason||(mute==='Ja'?'MUTE':mute==='Nein'?'ON':'Status –'));if(!data.knownOnly||mute==='Ja'||mute==='Nein')body.append(state);
  const inputGain=inputGainView(data.headamp,data.trim,data.trimLabel);if(inputGain)body.append(inputGain);const inputStatus=data.knownOnly&&!data.headamp&&typeof data.polarity!=='boolean'?null:inputStatusView(data.headamp,data.polarity,data.sourcePolarity,data.knownOnly);if(inputStatus)body.append(inputStatus);if(!data.knownOnly||Number.isFinite(data.pan))body.append(panGraphic(data.pan,data.panLabel));const lowCut=lowCutView(data.lowCut);if(lowCut)body.append(lowCut);const highCut=highCutView(data.highCut);if(highCut)body.append(highCut);
  if(!data.knownOnly||data.fader!==undefined){
  const fader=element('div','channel-fader');fader.setAttribute('role','img');fader.setAttribute('aria-label','Gespeicherter Fader: '+value('Fader (dB)')+' dB');
  const rail=element('div','channel-fader-rail');rail.setAttribute('aria-hidden','true');fader.append(rail);
  for(const [label,position] of [['+10',100],['0',80],['−10',60],['−30',35],['−60',15],['−∞',0]]){const tick=element('span','channel-fader-tick',label);tick.style.bottom=position+'%';tick.setAttribute('aria-hidden','true');fader.append(tick);}
  const position=faderPosition(data.fader);if(position!==null){const knob=element('span','channel-fader-knob');knob.style.bottom=position+'%';knob.setAttribute('aria-hidden','true');rail.append(knob);}else fader.append(element('span','channel-fader-unknown small text-body-secondary','–'));
  body.append(fader,element('strong','d-block text-center small channel-level',value('Fader (dB)')==='–'?'–':value('Fader (dB)')+' dB'));
  }
  const processors=element('div','d-flex flex-wrap justify-content-center gap-1 mt-2');
  for(const [label,key] of [['EQ','eq']])if(data[key]!==undefined)processors.append(element('span','badge '+(yes(data[key])?'text-bg-primary':'text-bg-secondary'),label));body.append(processors);
  const curve=data.yamahaEq?null:eqGraphic(data.eqCurve,yes(data.eq),false,data.lowCut);if(curve){if(curve.querySelector('svg')){const button=element('button','btn p-0 border-0 w-100 text-body');button.type='button';button.setAttribute('aria-label','EQ vergrößern: '+name);button.setAttribute('aria-haspopup','dialog');button.dataset.eqPreview='';button.append(curve.querySelector('svg'));curve.prepend(button);button.addEventListener('click',()=>eqDetail(data.eqCurve,yes(data.eq),name,button,signal,data.lowCut));}body.append(curve);}
  const yamahaEq=yamahaEqButton(data.yamahaEq,name,signal);if(yamahaEq)body.append(yamahaEq);
  const dynamics=element('div','d-grid gap-1 mt-2');for(const settings of (['ql','dm7'].includes(data.gateSettings?.source)?[data.gateSettings,data.dynamics]:[data.dynamics,data.gateSettings])){const button=dynamicsButton(settings,name,signal);if(button)dynamics.append(button);}if(dynamics.childElementCount)body.append(dynamics);
  const sends=value('Aktive Sends / Main');if(sends&&sends!=='–'){const details=element('details','small border-top mt-2 pt-2');const list=sends.split(' · ');details.append(element('summary','text-body-secondary','Routing ('+list.length+')'));for(const send of list)details.append(element('div','mt-1 text-break',send));body.append(details);}
  if(data.members){const details=element('details','small border-top mt-2 pt-2');details.append(element('summary','text-body-secondary','Zuweisungen ('+data.members.length+')'));for(const member of data.members)details.append(element('div','mt-1 text-break',member));body.append(details);}
  strip.append(body);bank.append(strip);
 }
 return bank;
}
export function showOverview(model,stage,controls,signal,{loadSnapshot,onSnapshotChange=()=>{}}={}){
 if(model.snapshots?.length>1){
  const label=element('div','mb-3 pe-5'),searchLabel=element('label','d-block small mb-2','Szenen suchen'),search=document.createElement('input'),pickerLabel=element('label','d-block small','Gespeicherter Stand'),picker=document.createElement('select'),result=element('p','small text-body-secondary mt-1 mb-0');
  search.type='search';search.className='form-control form-control-sm mt-1';search.placeholder='Szenennummer oder Szenenname …';search.maxLength=200;search.dataset.yamahaSnapshotSearch='';search.autocomplete='off';searchLabel.append(search);
  picker.className='form-select form-select-sm mt-1';picker.dataset.yamahaSnapshot='';pickerLabel.append(picker);result.dataset.yamahaSnapshotResults='';result.setAttribute('role','status');result.setAttribute('aria-live','polite');label.append(searchLabel,pickerLabel,result);
  let selected=model.initialSnapshot??0,matches=[],initial=true;
  const filter=()=>{
   matches=model.snapshots.map((snapshot,index)=>({snapshot,index})).filter(({snapshot})=>sceneMatches(snapshot.label,search.value));picker.replaceChildren();
   if(!matches.some(({index})=>index===selected)){const placeholder=element('option','',matches.length?'Treffer auswählen …':'Keine passende Szene');placeholder.value='';placeholder.disabled=true;placeholder.selected=true;picker.append(placeholder);}
   for(const {snapshot,index} of matches){const option=element('option','',snapshot.label);option.value=String(index);option.selected=index===selected;picker.append(option);}
   picker.disabled=matches.length===0;result.hidden=!search.value.trim();result.textContent=matches.length?matches.length+' von '+model.snapshots.length+' Speicherständen':'Keine passende Szene gefunden.';
  };
  filter();
  let child;const activate=async()=>{
   if(picker.value==='')return;const index=Number(picker.value);if(!Number.isInteger(index)||!model.snapshots[index])return;selected=index;
   child?.abort();child=new AbortController();const current=child,snapshot=model.snapshots[index];
   try{
    if(!snapshot.model){
     const box=element('div','card border-0 shadow-sm mx-auto my-4 p-3'),text=element('p','small mb-2','Speicherstand wird geladen …'),progress=element('div','progress'),bar=element('div','progress-bar progress-bar-striped progress-bar-animated');box.dataset.snapshotLoading='';progress.setAttribute('role','progressbar');progress.setAttribute('aria-label','Speicherstand laden');progress.setAttribute('aria-valuemin','0');progress.setAttribute('aria-valuemax','100');bar.style.width='100%';progress.append(bar);box.append(text,progress);stage.replaceChildren(label,box);
     if(!loadSnapshot)throw new Error('Dieser Speicherstand kann nicht nachgeladen werden.');
     const result=await loadSnapshot(index,current.signal,event=>{if(current.signal.aborted)return;const phase=previewPhase(event);text.textContent=phase.label;if(phase.total>0){const value=Math.round(phase.completed/phase.total*100);progress.setAttribute('aria-valuenow',String(value));bar.style.width=value+'%';bar.textContent=value+' %';}else{progress.removeAttribute('aria-valuenow');bar.style.width='100%';bar.textContent='';}});
     if(current.signal.aborted||signal.aborted)return;snapshot.model=result.model;snapshot.label=result.label;filter();
    }
    if(current.signal.aborted||signal.aborted)return;const focused=label.contains(document.activeElement)?document.activeElement:null;showOverview(snapshot.model,stage,controls,current.signal);stage.prepend(label);focused?.focus({preventScroll:true});stage.scrollTo(0,0);onSnapshotChange(snapshot.id,{initial});initial=false;
   }catch(error){if(!current.signal.aborted&&!signal.aborted){const alert=element('div','alert alert-danger',error.message||'Speicherstand konnte nicht geladen werden.');alert.setAttribute('role','alert');stage.replaceChildren(label,alert);}}
  };
  search.addEventListener('input',filter,{signal});search.addEventListener('keydown',event=>{
   if(event.key==='Enter'){event.preventDefault();if(matches.length){picker.value=String(matches[0].index);activate();}}
   else if(event.key==='ArrowDown'&&matches.length){event.preventDefault();picker.focus();}
   else if(event.key==='Escape'&&search.value){event.preventDefault();event.stopPropagation();search.value='';filter();}
  },{signal});
  signal.addEventListener('abort',()=>child?.abort(),{once:true});picker.addEventListener('change',activate,{signal});activate();return;
 }
 const shell=element('div','show-overview mx-auto');
 const title=element('h1','h4',model.title);
 const storedStand=model.storedStand?element('p','small fw-semibold mb-2','Gespeicherter Stand: '+model.storedStand):null;
 const meta=element('p','small text-body-secondary',['Gespeicherter Dateistand',...model.metadata.map(([label,value])=>`${label}: ${value}`)].join(' · '));
 const tabs=element('nav','nav nav-pills flex-nowrap overflow-x-auto gap-2 mb-3 show-overview-sections');tabs.setAttribute('aria-label','Bereiche der Showübersicht');
 const toolbar=element('div','d-flex flex-wrap align-items-center gap-2 mb-3');
 const search=document.createElement('input');search.type='search';search.className='form-control show-overview-search';search.placeholder='In dieser Übersicht suchen …';search.setAttribute('aria-label','Übersicht durchsuchen');search.maxLength=200;
 const modes=element('div','btn-group ms-auto');modes.setAttribute('role','group');modes.setAttribute('aria-label','Darstellung');
 const mixer=model.kind==='mixer';
 const buttons=[mixer?'Channel-Strips':'Karten','Tabelle'].map((name,index)=>{const button=element('button','btn btn-outline-secondary btn-sm',name);button.type='button';button.dataset.overviewMode=index?'table':mixer?'strips':'cards';modes.append(button);return button;});
 const content=document.createElement('div');content.dataset.overviewResults='';toolbar.append(search,modes);
 const filter=element('div','d-flex flex-wrap align-items-center gap-2 mb-3'),filterLabel=element('label','form-check form-switch m-0 small');
 const hideInactive=document.createElement('input');hideInactive.type='checkbox';hideInactive.className='form-check-input';hideInactive.setAttribute('role','switch');hideInactive.dataset.hideInactive='';hideInactive.checked=Boolean(model.inactiveFilter&&hiddenPreference());
 const hiddenCount=element('span','small text-body-secondary');hiddenCount.dataset.inactiveCount='';hiddenCount.setAttribute('aria-live','polite');
 filterLabel.append(hideInactive,element('span','form-check-label','Ausgegraute ausblenden'));filter.append(filterLabel,hiddenCount);filter.hidden=!model.inactiveFilter;
 shell.append(title,...(storedStand?[storedStand]:[]),meta,tabs,toolbar,filter,content);stage.replaceChildren(shell);
 controls.select.setAttribute('aria-label','Bereich der Showübersicht');controls.select.replaceChildren();
 let sectionIndex=0,page=0,mode=mixer?'strips':'cards';
 const selectSection=index=>{sectionIndex=index;page=0;controls.select.value=String(index);render();stage.scrollTo(0,0);};
 model.sections.forEach((section,index)=>{
  const option=document.createElement('option');option.value=String(index);option.textContent=`${section.title} (${section.rows.length})`;controls.select.append(option);
  const button=element('button','nav-link text-nowrap',section.title);button.type='button';button.append(element('span','badge text-bg-secondary ms-2',section.rows.length));button.addEventListener('click',()=>selectSection(index),{signal});tabs.append(button);
 });
 function render(){
  const section=model.sections[sectionIndex],query=search.value.trim().toLocaleLowerCase('de');
  const inactive=(section,row)=>Boolean(section.stripData?.[row[section.columns.indexOf('Nr.')]]?.inactiveReason);
  const unused=section.rows.filter(row=>inactive(section,row)).length;
  hiddenCount.textContent=unused?`${unused} ${hideInactive.checked?'ausgeblendet':'ausgegraut'}`:'Keine ausgegrauten Einträge';
  const rows=section.rows.filter(row=>(!hideInactive.checked||!inactive(section,row))&&(!query||[...row,section.stripData?.[row[section.columns.indexOf('Nr.')]]?.inactiveReason].some(value=>text(value).toLocaleLowerCase('de').includes(query)))),pageSize=mode==='strips'?Math.max(rows.length,1):100,start=page*pageSize;
  [...tabs.children].forEach((button,index)=>{button.classList.toggle('active',index===sectionIndex);button.setAttribute('aria-current',index===sectionIndex?'true':'false');const total=model.sections[index].rows.length,shown=hideInactive.checked?model.sections[index].rows.filter(row=>!inactive(model.sections[index],row)).length:total;button.querySelector('.badge').textContent=shown===total?String(total):`${shown} / ${total}`;});
  buttons.forEach(button=>{const active=button.dataset.overviewMode===mode;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));});
  const stats=element('div','d-flex flex-wrap gap-2 mb-3');
  const metrics=[['Einträge',rows.length]];
  for(const [label,column] of [['Zonen','Zone'],['Modelle',section.columns.includes('Modell')?'Modell':'Serie']]){
   const index=section.columns.indexOf(column);if(index>=0){const count=new Set(rows.map(row=>text(row[index])).filter(Boolean)).size;if(count)metrics.push([label,count]);}
  }
  const mute=section.columns.indexOf('Mute');if(mute>=0)metrics.push(['Stumm',rows.filter(row=>row[mute]==='Ja').length]);
  for(const [label,value] of metrics){const item=element('div','show-overview-metric bg-body-tertiary border rounded px-3 py-2');item.append(element('strong','d-block fs-5 lh-sm text-body-emphasis',value),element('span','small text-body-secondary',label));stats.append(item);}
  content.replaceChildren(stats);
  if(section.note)content.append(element('p','small text-body-secondary',section.note));
  if(mode==='strips')content.append(overviewStrips(section,rows.slice(start,start+pageSize),signal));
  else if(mode==='cards')content.append(overviewCards(section,rows.slice(start,start+pageSize)));
  else{const wrap=element('div','table-responsive');wrap.append(overviewTable(section,rows.slice(start,start+pageSize)));content.append(wrap);}
  if(!rows.length)content.append(element('p','text-body-secondary mt-3',hideInactive.checked&&!query?'Keine sichtbaren Einträge. Zum Einblenden den Schalter ausschalten.':'Keine passenden Einträge.'));
  controls.prev.hidden=controls.next.hidden=rows.length<=pageSize;
  controls.prev.disabled=page===0;controls.next.disabled=start+pageSize>=rows.length;controls.page.textContent=`${rows.length?start+1:0}–${Math.min(start+pageSize,rows.length)} von ${rows.length}`;
 }
 controls.select.addEventListener('change',()=>selectSection(Number(controls.select.value)),{signal});
 controls.prev.addEventListener('click',()=>{page--;render();stage.scrollTo(0,0);},{signal});controls.next.addEventListener('click',()=>{page++;render();stage.scrollTo(0,0);},{signal});search.addEventListener('input',()=>{page=0;render();},{signal});hideInactive.addEventListener('change',()=>{saveHiddenPreference(hideInactive.checked);page=0;render();},{signal});buttons.forEach(button=>button.addEventListener('click',()=>{mode=button.dataset.overviewMode;page=0;render();},{signal}));render();
}
