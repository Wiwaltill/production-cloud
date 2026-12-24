const numeric=value=>typeof value==='number'&&Number.isFinite(value);
const format=value=>(value>0?'+':'')+value.toLocaleString('de-DE',{maximumFractionDigits:2});
export function panPosition(value){return numeric(value)&&value>=-100&&value<=100?(value+100)/2:null;}
export function panGraphic(value,nativeLabel){
 const position=panPosition(value),label=nativeLabel||(position===null?'Pan –':value===0?'Pan C':`Pan ${value<0?'L':'R'} ${Math.abs(value).toLocaleString('de-DE',{maximumFractionDigits:1})}`);
 const box=document.createElement('div');box.className='text-center mb-2';box.dataset.channelPan='';
 const text=document.createElement('span');text.className='small text-body-secondary';text.textContent=label;box.append(text);if(position===null)return box;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 120 28');svg.setAttribute('role','img');svg.setAttribute('aria-label',nativeLabel||'Gespeichertes Panorama: '+(position===null?'unbekannt':value===0?'Mitte':(value<0?'links':'rechts')+' '+Math.abs(value)));svg.classList.add('w-100');svg.style.display='block';
 const node=(name,attrs)=>{const item=document.createElementNS(ns,name);for(const [key,val] of Object.entries(attrs))item.setAttribute(key,String(val));svg.append(item);return item;};
 for(const [x,label] of [[8,'L'],[60,'C'],[112,'R']]){const tick=node('text',{x,y:9,fill:'currentColor',opacity:.65,'font-size':9,'text-anchor':'middle'});tick.textContent=label;}
 node('line',{x1:8,x2:112,y1:20,y2:20,stroke:'currentColor',opacity:.2,'stroke-width':3,'stroke-linecap':'round'});
 node('line',{x1:60,x2:60,y1:16,y2:24,stroke:'currentColor',opacity:.35});
 if(position!==null){const x=8+104*position/100;node('line',{x1:60,x2:x,y1:20,y2:20,stroke:'var(--bs-primary)','stroke-width':3});node('circle',{cx:x,cy:20,r:3.5,fill:'var(--bs-primary)','data-pan-position':position});}
 box.append(svg);return box;
}
export function inputGainView(headamp,trim,trimLabel='Trim'){
 const hasTrim=numeric(trim);if(!headamp&&!hasTrim)return null;
 const list=document.createElement('dl');list.className='small mb-2';list.dataset.channelGain='';
 const add=(label,value,source)=>{const row=document.createElement('div');row.className='d-flex justify-content-between gap-1';const term=document.createElement('dt');term.className='text-body-secondary fw-normal';term.textContent=label;const detail=document.createElement('dd');detail.className='text-body-emphasis fw-semibold text-break mb-0';detail.style.minWidth='0';detail.textContent=numeric(value)?format(value)+' dB':'–';if(source)row.title='Gespeicherter Vorverstärker: '+source;row.append(term,detail);list.append(row);};
 if(headamp)add('Gain',headamp.gain,headamp.source);if(hasTrim)add(trimLabel,trim);return list;
}
export function inputStatusView(headamp,polarity,sourcePolarity,knownOnly=false){
 const known=value=>value===true||value===false;
 if(!headamp&&!known(polarity)&&!known(sourcePolarity))return null;
 const box=document.createElement('div');box.className='d-flex flex-wrap justify-content-center gap-1 mb-2';box.dataset.inputStatus='';
 const state=value=>value===true?'an':value===false?'aus':'unbekannt';
 const badge=(label,value,key,title,tone)=>{const item=document.createElement('span');item.className='badge border px-1 '+(value===true?'text-bg-'+tone:'bg-body-tertiary text-body-secondary');item.textContent=label+' '+(known(value)?state(value):'–');item.dataset.inputFlag=key;item.dataset.state=known(value)?state(value):'unknown';item.title=title;item.setAttribute('aria-label',title);box.append(item);};
 if(headamp&&(!knownOnly||known(headamp.phantom)))badge('48V',headamp.phantom,'phantom','Gespeicherte 48V-Phantomspeisung: '+state(headamp.phantom)+(headamp.source?' · '+headamp.source:''),'danger');
 if(!knownOnly||known(polarity))badge('Ø',polarity,'polarity','Gespeicherte Kanalpolarität invertiert: '+state(polarity)+(known(sourcePolarity)?' · Quellenpolarität zusätzlich invertiert: '+state(sourcePolarity):''),'warning');
 // Keep the two switches distinct: a source inversion must not masquerade as the channel switch.
 if(sourcePolarity===true)badge('Ø SRC',true,'source-polarity','Gespeicherte Quellenpolarität invertiert: an (unabhängig vom Kanalschalter)','warning');
 return box;
}
