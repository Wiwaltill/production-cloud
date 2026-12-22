// Read-only views of WING JSON snapshots and Wireless Workbench XML exports.
// Format references and supported variants are documented in docs/show-previews.md.
const LIMIT=8*1024*1024,MAX_ROWS=5000;
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const text=value=>['string','number','boolean'].includes(typeof value)?String(value).slice(0,1000):'';
const yes=value=>value===true||value===1;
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
export function parseWing(bytes){
 let root;try{root=JSON.parse(decode(bytes));}catch(error){if(error instanceof SyntaxError)throw new Error('Kein lesbarer WING-Snapshot. Unterstützt werden JSON-Dateien im SNAP-/SNIP-Format.');throw error;}
 validateTree(root);
 if(!object(root)||!object(root.ae_data)||!/^snapshot\.|^snippet\./i.test(text(root.type)))throw new Error('Dieses WING-Dateiformat wird noch nicht unterstützt. Bitte einen SNAP-/SNIP-Export verwenden.');
 const data=root.ae_data,sections=[],warnings=[];
 const routeName=(kind,id)=>text(data[kind]?.[id]?.name)||`${kind==='bus'?'Bus':kind==='main'?'Main':'Matrix'} ${id}`;
 for(const [kind,label] of [['ch','Kanäle'],['aux','Aux-Kanäle'],['bus','Busse'],['main','Main'],['mtx','Matrizen'],['dca','DCAs']]){
  const rows=entries(data[kind]).map(([id,ch])=>{
   const settings=ch.in?.set??{},conn=ch.in?.conn??{},alt=yes(settings.altsrc),group=alt?conn.altgrp:conn.grp,index=alt?conn.altin:conn.in,source=data.io?.in?.[group]?.[index];
   const sourceName=text(source?.name),name=yes(settings.srcauto)?sourceName:text(ch.name);
   const routes=[];
   for(const [target,send] of Object.entries(ch.main??{}))if(yes(send?.on))routes.push(`${routeName('main',target)} (${db(send.lvl)} dB)`);
   for(const [target,send] of Object.entries(ch.send??{}))if(yes(send?.on))routes.push(`${/^MX/.test(target)?routeName('mtx',target.slice(2)):routeName('bus',target)} (${db(send.lvl)} dB${text(send.mode)?', '+text(send.mode):''})`);
   return [id,name||`${label==='Kanäle'?'Kanal':label} ${id}`,group?`${text(group)} ${text(index)}`:'–',sourceName||'–',text(source?.mode)||'–',flag(ch.mute),db(ch.fdr),routes.join(' · ')||'–'];
  });
  if(rows.length)sections.push({title:label,columns:['Nr.','Name','Eingangsquelle','Quellenname','Modus','Mute','Fader (dB)','Aktive Sends / Main'],rows});
 }
 if(!sections.length)throw new Error('Der WING-Export enthält keine unterstützten Kanal- oder Busdaten.');
 if(/^snippet\./i.test(root.type))warnings.push('Dieser Snippet enthält nur einen Ausschnitt der Pulteinstellungen. Fehlende Werte werden als „–“ angezeigt.');
 return {title:'WING',metadata:[['Pult',text(root.creator_name)],['Modell',text(root.creator_model)],['Firmware',text(root.creator_fw??root.creator_vers)],['Dateityp',text(root.type)],['Erstellt',text(root.created)]].filter(([,v])=>v),sections,warnings};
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
  if(candidates.length>=MAX_ROWS)throw new Error('Die WWB-Datei enthält mehr als 5000 Frequenzkandidaten.');
  const key=children(entry,'compat_key')[0];
  candidates.push([field(entry,'source_name'),field(entry,'manufacturer'),key?field(key,'series'):'',key?field(key,'mode'):'',key?field(key,'zone'):'',frequency(field(entry,'value'),pool.getAttribute('units')||'khz'),field(entry,'gr_ch')]);
 }
 if(candidates.length)sections.push({title:'Frequenzkandidaten',columns:['Name','Hersteller','Serie','Modus','Zone','Frequenz (MHz)','Gruppe / Kanal'],rows:candidates,note:'Berechnete Frequenzkandidaten einschließlich möglicher Reservefrequenzen. Diese Liste bestätigt keine Belegung und ersetzt keine Frequenzkoordination.'});
 if(!sections.length)throw new Error('Die WWB-Datei enthält kein lesbares Geräteinventar und keine unterstützte Frequenzliste.');
 return {title:'Shure Wireless Workbench',metadata:[['Softwareversion',text(root.getAttribute('appl_version'))],['Dateiversion',text(root.getAttribute('version'))]].filter(([,v])=>v),sections,warnings};
}
export function parseShow(bytes,format){if(format==='wing')return parseWing(bytes);if(format==='wwb')return parseWorkbench(bytes);throw new Error('Unbekanntes Showformat.');}
export function overviewTable(section,rows=section.rows){
 const table=document.createElement('table');table.className='table table-sm table-striped align-middle mb-0 show-overview-table';
 const head=table.createTHead().insertRow();for(const name of section.columns){const cell=document.createElement('th');cell.scope='col';cell.textContent=name;head.append(cell);}
 const body=table.createTBody();for(const values of rows){const row=body.insertRow();for(const value of values){const cell=row.insertCell();cell.textContent=text(value)||'–';}}
 return table;
}
export function showOverview(model,stage,controls,signal){
 const shell=document.createElement('div');shell.className='show-overview mx-auto';
 const title=document.createElement('h1');title.className='h4';title.textContent=model.title;
 const meta=document.createElement('p');meta.className='small text-body-secondary';meta.textContent=['Gespeicherter Dateistand',...model.metadata.map(([label,value])=>`${label}: ${value}`)].join(' · ');
 const search=document.createElement('input');search.type='search';search.className='form-control mb-3';search.placeholder='In dieser Übersicht suchen …';search.setAttribute('aria-label','Übersicht durchsuchen');search.maxLength=200;
 const content=document.createElement('div');shell.append(title,meta,search,content);stage.replaceChildren(shell);
 controls.select.setAttribute('aria-label','Bereich der Showübersicht');controls.select.replaceChildren();model.sections.forEach((section,index)=>{const option=document.createElement('option');option.value=String(index);option.textContent=`${section.title} (${section.rows.length})`;controls.select.append(option);});
 let sectionIndex=0,page=0;
 function render(){
  const section=model.sections[sectionIndex],query=search.value.trim().toLocaleLowerCase('de');
  const rows=section.rows.filter(row=>!query||row.some(value=>text(value).toLocaleLowerCase('de').includes(query))),start=page*100;
  const heading=document.createElement('h2');heading.className='h5';heading.textContent=section.title;content.replaceChildren(heading);
  if(section.note){const note=document.createElement('p');note.className='small text-body-secondary';note.textContent=section.note;content.append(note);}
  const wrap=document.createElement('div');wrap.className='table-responsive';wrap.append(overviewTable(section,rows.slice(start,start+100)));content.append(wrap);
  if(!rows.length){const empty=document.createElement('p');empty.className='text-body-secondary mt-3';empty.textContent='Keine passenden Einträge.';content.append(empty);}
  controls.prev.disabled=page===0;controls.next.disabled=start+100>=rows.length;controls.page.textContent=`${rows.length?start+1:0}–${Math.min(start+100,rows.length)} von ${rows.length}`;
 }
 controls.select.addEventListener('change',()=>{sectionIndex=Number(controls.select.value);page=0;render();stage.scrollTo(0,0);},{signal});
 controls.prev.addEventListener('click',()=>{page--;render();stage.scrollTo(0,0);},{signal});controls.next.addEventListener('click',()=>{page++;render();stage.scrollTo(0,0);},{signal});search.addEventListener('input',()=>{page=0;render();},{signal});render();
}
