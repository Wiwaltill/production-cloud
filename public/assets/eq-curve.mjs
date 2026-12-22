// Read-only, approximate parametric EQ response. No audio or show data is changed.
const valid=(value,min,max)=>typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max;
function band(type,f,g,q){return ['bell','lowShelf','highShelf','lowCut','highCut'].includes(type)&&valid(f,10,24000)&&valid(g,-30,30)&&valid(q,.05,30)?{type,f,g,q}:null;}
export function wingEq(eq){
 if(!eq||typeof eq!=='object')return null;
 if(eq.mdl!==undefined&&eq.mdl!=='STD')return {bands:[],unsupported:true};
 const bands=[];let unsupported=false;
 for(const prefix of ['l',...Array.from({length:6},(_,i)=>String(i+1)),'h']){
  if(eq[prefix+'f']===undefined)continue;
  const mode=eq[prefix+'eq'],type=prefix==='l'?(mode==='SHV'?'lowShelf':mode==='PEQ'?'bell':null):prefix==='h'?(mode==='SHV'?'highShelf':mode==='PEQ'?'bell':null):'bell';
  const item=band(type,eq[prefix+'f'],eq[prefix+'g'],eq[prefix+'q']);if(item)bands.push({...item,label:prefix==='l'?'LF':prefix==='h'?'HF':prefix});else unsupported=true;
 }
 // Model-specific tilt and parallel EQ mixes are not approximated silently.
 if(eq.tilt&&eq.tilt!==0||eq.mix!==undefined&&eq.mix!==100)unsupported=true;
 return bands.length||unsupported?{bands,unsupported}:null;
}
export function m32Eq(records,path){
 const bands=[];let unsupported=false;
 for(let i=1;i<=6;i++){
  const row=records.get(path+'/eq/'+i);if(!row)continue;
  const frequency=/^(\d+)k(\d*)$/.exec(row[1]??''),f=frequency?Number(frequency[1])*1000+Number('0.'+(frequency[2]||'0'))*1000:Number(row[1]);
  const type=({PEQ:'bell',LShv:'lowShelf',HShv:'highShelf',LCut:'lowCut',HCut:'highCut'})[row[0]];
  const item=band(type,f,Number(row[2]),Number(row[3]));if(item)bands.push({...item,label:String(i)});else unsupported=true;
 }
 return bands.length||unsupported?{bands,unsupported}:null;
}
// RBJ biquad magnitude at 48 kHz, evaluated on a logarithmic frequency grid.
export function eqResponse(bands,frequency){
 let db=0;const rate=48000,w=2*Math.PI*frequency/rate;
 for(const {type,f,g,q} of bands){
  const omega=2*Math.PI*f/rate,c=Math.cos(omega),s=Math.sin(omega),a=10**(g/40),alpha=s/(2*q),root=2*Math.sqrt(a)*alpha;
  let b0,b1,b2,a0,a1,a2;
  if(type==='bell'){b0=1+alpha*a;b1=-2*c;b2=1-alpha*a;a0=1+alpha/a;a1=-2*c;a2=1-alpha/a;}
  else if(type==='lowShelf'){b0=a*((a+1)-(a-1)*c+root);b1=2*a*((a-1)-(a+1)*c);b2=a*((a+1)-(a-1)*c-root);a0=(a+1)+(a-1)*c+root;a1=-2*((a-1)+(a+1)*c);a2=(a+1)+(a-1)*c-root;}
  else if(type==='highShelf'){b0=a*((a+1)+(a-1)*c+root);b1=-2*a*((a-1)+(a+1)*c);b2=a*((a+1)+(a-1)*c-root);a0=(a+1)-(a-1)*c+root;a1=2*((a-1)-(a+1)*c);a2=(a+1)-(a-1)*c-root;}
  else if(type==='lowCut'||type==='highCut'){const high=type==='lowCut';b0=(1+(high?c:-c))/2;b1=high?-(1+c):1-c;b2=b0;a0=1+alpha;a1=-2*c;a2=1-alpha;}
  else continue;
  const magnitude=(x,y,z)=>(x+y*Math.cos(w)+z*Math.cos(2*w))**2+(y*Math.sin(w)+z*Math.sin(2*w))**2;
  const ratio=magnitude(b0,b1,b2)/magnitude(a0,a1,a2);db+=10*Math.log10(Math.max(ratio,1e-12));
 }
 return db;
}
export function eqGraphic(eq,on,large=false){
 if(!eq)return null;
 const box=document.createElement('figure');box.className='my-2';
 const caption=document.createElement('figcaption');caption.className='text-center text-body-secondary';caption.style.fontSize=large?'.8rem':'.65rem';
 if(eq.unsupported){caption.textContent='EQ-Modell nicht darstellbar';box.append(caption);return box;}
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox',large?'0 0 480 240':'0 0 160 85');svg.setAttribute('role','img');svg.setAttribute('aria-label','Gespeicherte EQ-Kurve, '+(on?'aktiv':'ausgeschaltet')+', näherungsweise');svg.classList.add('w-100');svg.style.display='block';
 const node=(name,attrs)=>{const item=document.createElementNS(ns,name);for(const [key,value] of Object.entries(attrs))item.setAttribute(key,String(value));svg.append(item);return item;};
 const left=large?34:8,right=large?464:152,top=large?12:6,bottom=large?210:66;
 const x=f=>left+(right-left)*Math.log10(f/20)/3,y=db=>(top+bottom)/2-Math.max(-18,Math.min(18,db))*(bottom-top)/36;
 const title=node('title',{});title.textContent=eq.bands.map(b=>`${Math.round(b.f)} Hz · ${b.g} dB · Q ${b.q}`).join('; ');
 for(const db of [-12,0,12])node('line',{x1:left,x2:right,y1:y(db),y2:y(db),stroke:'currentColor',opacity:db===0?.35:.12});
 for(const f of [100,1000,10000])node('line',{x1:x(f),x2:x(f),y1:top,y2:bottom,stroke:'currentColor',opacity:.12});
 const pathFor=bands=>{let path='';for(let i=0;i<=240;i++){const f=20*1000**(i/240);path+=(i?'L':'M')+x(f).toFixed(2)+','+y(eqResponse(bands,f)).toFixed(2);}return path;};
 if(large){for(const [index,b] of eq.bands.entries())node('path',{d:pathFor([b]),fill:'none',stroke:bandColor(index),'stroke-width':1,opacity:.55,'stroke-dasharray':'3 3'});for(const db of [-12,0,12]){const label=node('text',{x:left-5,y:y(db)+4,'font-size':11,'text-anchor':'end',fill:'currentColor'});label.textContent=(db>0?'+':'')+db;}}
 const path=pathFor(eq.bands);
 node('path',{d:path,fill:'none',stroke:on?'var(--bs-primary)':'currentColor','stroke-width':1.8,...(!on?{'stroke-dasharray':'4 3',opacity:.6}:{})});
 if(large)for(const [index,b] of eq.bands.entries()){if(b.f<20||b.f>20000)continue;const dot=node('circle',{cx:x(b.f),cy:y(eqResponse(eq.bands,b.f)),r:3,fill:bandColor(index)});const title=document.createElementNS(ns,'title');title.textContent='Band '+b.label+' · '+b.f+' Hz · '+b.g+' dB · Q '+b.q;dot.append(title);}
 for(const [f,label] of (large?[[20,'20 Hz'],[100,'100'],[1000,'1 kHz'],[10000,'10k'],[20000,'20k']]:[[20,'20'],[1000,'1k'],[20000,'20k']])){const text=node('text',{x:x(f),y:large?232:80,'font-size':large?12:9,'text-anchor':f===20?'start':f===20000?'end':'middle',fill:'currentColor',opacity:.65});text.textContent=label;}
 caption.textContent=on?'EQ · ±18 dB':'EQ aus · gespeicherte Kurve';box.append(svg,caption);return box;
}

const bandColor=index=>['var(--bs-primary)','var(--bs-success)','var(--bs-danger)','var(--bs-purple)','var(--bs-info)','var(--bs-warning)','var(--bs-orange)','var(--bs-pink)'][index%8];
const format=value=>value.toLocaleString('de-DE',{maximumFractionDigits:3});
export function eqDetail(eq,on,name,trigger,signal){
 if(signal?.aborted)return;
 const dialog=document.createElement('dialog');dialog.className='eq-detail border rounded-4 shadow bg-body text-body p-3';dialog.setAttribute('aria-labelledby','eq-detail-title');
 Object.assign(dialog.style,{width:'calc(100% - 1.5rem)',maxWidth:'960px',maxHeight:'calc(100dvh - 1.5rem)',margin:'auto'});
 const create=(tag,cls,text)=>{const el=document.createElement(tag);el.className=cls;if(text!==undefined)el.textContent=text;return el;};
 const header=create('div','d-flex align-items-start gap-3 mb-2'),heading=create('h2','h5 mb-0 text-break flex-grow-1','EQ · '+name);heading.id='eq-detail-title';heading.style.minWidth='0';
 const close=create('button','btn-close ms-auto flex-shrink-0');close.type='button';close.setAttribute('aria-label','EQ-Ansicht schließen');header.append(heading,close);dialog.append(header,eqGraphic(eq,on,true));
 const wrapper=create('div','table-responsive'),table=create('table','table table-sm align-middle small mb-0'),caption=create('caption','visually-hidden','Gespeicherte EQ-Bänder für '+name);table.append(caption);
 const head=table.createTHead().insertRow();for(const label of ['Band','Typ','Frequenz','Gain','Q']){const th=create('th','text-nowrap',label);th.scope='col';head.append(th);}
 const body=table.createTBody();for(const [index,b] of eq.bands.entries()){
  const row=body.insertRow(),label=create('th','text-nowrap',b.label??String(index+1));label.scope='row';label.style.color=bandColor(index);row.append(label);
  for(const value of [({bell:'Bell',lowShelf:'Low Shelf',highShelf:'High Shelf',lowCut:'Low Cut',highCut:'High Cut'})[b.type],format(b.f)+' Hz',['lowCut','highCut'].includes(b.type)?'–':(b.g>0?'+':'')+format(b.g)+' dB',format(b.q)])row.append(create('td','text-nowrap',value));
 }
 wrapper.append(table);dialog.append(wrapper,create('p','small text-body-secondary mt-3 mb-0','Gespeicherte Einstellungen · Kurven näherungsweise · gestrichelt: einzelne Bänder.'));
 const finish=()=>{signal?.removeEventListener('abort',finish);if(dialog.open)dialog.close();dialog.remove();if(trigger?.isConnected&&!signal?.aborted)trigger.focus({preventScroll:true});};
 close.addEventListener('click',finish);dialog.addEventListener('cancel',event=>{event.preventDefault();finish();});dialog.addEventListener('keydown',event=>{if(event.key==='Escape')event.stopPropagation();});dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)finish();}});
 signal?.addEventListener('abort',finish,{once:true});(trigger?.closest('.modal-content')??document.body).append(dialog);dialog.showModal();close.focus();
}
