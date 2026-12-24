import {highCutValid,highCutResponse} from './high-cut.mjs?v=26e233b665d0';
import {lowCutValid,lowCutResponse} from './low-cut.mjs?v=7f6eb1e5f93d';
import {openShowDetail} from './show-detail.mjs?v=81ab6c61fbe6';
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
// A separately stored pre-EQ level shifts the whole response, independently of band bypass.
function attenuation(eq){
 if(!eq||!Object.hasOwn(eq,'attenuator'))return 0;
 return Number.isFinite(eq.attenuator)&&eq.attenuator>=-96&&eq.attenuator<=24?eq.attenuator:null;
}
export function channelEqResponse(eq,on,cut,hz,highCut=null){
 if(attenuation(eq)===null||on&&(!eq||eq.unsupported)||cut?.on===true&&!lowCutValid(cut)||highCut?.on===true&&!highCutValid(highCut))return null;
 return attenuation(eq)+(on&&eq?eqResponse(eq.bands,hz):0)+(cut?.on===true?lowCutResponse(cut,hz):0)+(highCut?.on===true?highCutResponse(highCut,hz):0);
}
let eqChartId=0;
export function eqGraphic(eq,on,large=false,cut=null,highCut=null){
 if(!eq&&!cut&&!highCut)return null;
 const eqMissing=!eq;eq??={bands:[],unsupported:false};
 const bands=eq.unsupported?[]:eq.bands,att=attenuation(eq),attActive=att!==null&&att!==0;
 const cutValid=lowCutValid(cut),cutActive=cutValid&&cut.on===true,highValid=highCutValid(highCut),highActive=highValid&&highCut.on===true,active=on||cutActive||highActive||attActive;
 const box=document.createElement('figure');box.className='my-2';
 const caption=document.createElement('figcaption');caption.className='text-center text-body-secondary';caption.style.fontSize=large?'.8rem':'.65rem';
 if(att===null){caption.textContent='EQ-Attenuator nicht lesbar';box.append(caption);return box;}
 if(on&&eqMissing){caption.textContent='EQ-Banddaten fehlen';box.append(caption);return box;}
 if(eq.unsupported&&(on||!(cutActive||highActive))){caption.textContent='EQ-Modell nicht darstellbar';box.append(caption);return box;}
 if(cut?.on===true&&!cutValid){caption.textContent='Low-Cut an · Frequenz oder Flanke nicht lesbar';box.append(caption);return box;}
 if(highCut?.on===true&&!highValid){caption.textContent='High-Cut an · Frequenz oder Flanke nicht lesbar';box.append(caption);return box;}
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox',large?'0 0 480 240':'0 0 160 85');svg.setAttribute('role','img');svg.setAttribute('aria-label','EQ und Filter, '+(active?'aktiver Verlauf':'gespeicherte Einstellungen')+', näherungsweise');svg.classList.add('w-100');svg.style.display='block';svg.dataset.eqActive=String(on);svg.dataset.lowCutActive=String(cutActive);svg.dataset.highCutActive=String(highActive);if(Object.hasOwn(eq,'attenuator'))svg.dataset.eqAttenuator=String(att);
 let plot;
 const node=(name,attrs,parent)=>{const item=document.createElementNS(ns,name);for(const [key,value] of Object.entries(attrs))item.setAttribute(key,String(value));(parent??(plot&&['path','circle'].includes(name)?plot:svg)).append(item);return item;};
 const left=large?34:8,right=large?464:152,top=large?12:6,bottom=large?210:66;
 const x=f=>left+(right-left)*Math.log10(f/20)/3,y=db=>(top+bottom)/2-db*(bottom-top)/36;
 const title=node('title',{});title.textContent=[...bands.map(b=>`${Math.round(b.f)} Hz · ${b.g} dB · Q ${b.q}`),...(cut?['Low-Cut '+(cut.on===true?'an':cut.on===false?'aus':'unbekannt')+' · '+(cut.frequency??'–')+' Hz · '+(cut.slope??'–')+' dB/Okt']:[]),...(highCut?['High-Cut '+(highCut.on===true?'an':highCut.on===false?'aus':'unbekannt')+' · '+(highCut.frequency??'–')+' Hz · '+(highCut.slope??'–')+' dB/Okt']:[]),...(Object.hasOwn(eq,'attenuator')?['EQ ATT '+att+' dB']:[])].join('; ');
 for(const db of [-12,0,12])node('line',{x1:left,x2:right,y1:y(db),y2:y(db),stroke:'currentColor',opacity:db===0?.35:.12});
 for(const f of [100,1000,10000])node('line',{x1:x(f),x2:x(f),y1:top,y2:bottom,stroke:'currentColor',opacity:.12});
 const clipId='eq-plot-'+(++eqChartId),defs=node('defs',{}),clip=node('clipPath',{id:clipId},defs);node('rect',{x:left,y:top,width:right-left,height:bottom-top},clip);plot=node('g',{'clip-path':'url(#'+clipId+')'});
 const response=hz=>active?channelEqResponse(eq,on,cut,hz,highCut):bands.length?eqResponse(bands,hz):cutValid?lowCutResponse(cut,hz):highValid?highCutResponse(highCut,hz):0;
 const pathForResponse=fn=>{let path='';for(let i=0;i<=240;i++){const f=20*1000**(i/240);path+=(i?'L':'M')+x(f).toFixed(2)+','+y(fn(f)).toFixed(2);}return path;};
 const pathFor=bands=>pathForResponse(hz=>eqResponse(bands,hz));
 if(large){for(const [index,b] of bands.entries())node('path',{d:pathFor([b]),fill:'none',stroke:bandColor(index),'stroke-width':1,opacity:.55,'stroke-dasharray':'3 3'});for(const db of [-12,0,12]){const label=node('text',{x:left-5,y:y(db)+4,'font-size':11,'text-anchor':'end',fill:'currentColor'});label.textContent=(db>0?'+':'')+db;}}
 if(!on&&(cutActive||highActive)&&bands.length)node('path',{d:pathFor(bands),fill:'none',stroke:'currentColor',opacity:.35,'stroke-width':1,'stroke-dasharray':'4 3','data-eq-reference':''});
 if(large&&cutValid){node('path',{d:pathForResponse(hz=>lowCutResponse(cut,hz)),fill:'none',stroke:'var(--bs-info)',opacity:cut.on===true?.8:.35,'stroke-width':1.2,'stroke-dasharray':'3 3','data-low-cut-curve':''});if(cut.frequency>=20&&cut.frequency<=20000)node('circle',{cx:x(cut.frequency),cy:y(cutActive?response(cut.frequency):lowCutResponse(cut,cut.frequency)),r:3,fill:'var(--bs-info)','data-low-cut-marker':''});}
 if(large&&highValid){node('path',{d:pathForResponse(hz=>highCutResponse(highCut,hz)),fill:'none',stroke:'var(--bs-success)',opacity:highActive?.8:.35,'stroke-width':1.2,'stroke-dasharray':'3 3','data-high-cut-curve':''});node('circle',{cx:x(highCut.frequency),cy:y(highActive?response(highCut.frequency):highCutResponse(highCut,highCut.frequency)),r:3,fill:'var(--bs-success)','data-high-cut-marker':''});}
 if(large&&Object.hasOwn(eq,'attenuator'))node('path',{d:pathForResponse(()=>att),fill:'none',stroke:'var(--bs-warning)',opacity:.6,'stroke-width':1,'stroke-dasharray':'3 3','data-eq-attenuator-line':''});
 const path=pathForResponse(response);
 node('path',{d:path,fill:'none',stroke:active?'var(--bs-primary)':'currentColor','data-eq-total':'','stroke-width':1.8,...(!active?{'stroke-dasharray':'4 3',opacity:.6}:{})});
 if(large)for(const [index,b] of bands.entries()){if(b.f<20||b.f>20000)continue;const dot=node('circle',{cx:x(b.f),cy:y(on?response(b.f):eqResponse(bands,b.f)),r:3,fill:bandColor(index),'data-eq-band':''});const title=document.createElementNS(ns,'title');title.textContent='Band '+b.label+' · '+b.f+' Hz · '+b.g+' dB · Q '+b.q;dot.append(title);}
 for(const [f,label] of (large?[[20,'20 Hz'],[100,'100'],[1000,'1 kHz'],[10000,'10k'],[20000,'20k']]:[[20,'20'],[1000,'1k'],[20000,'20k']])){const text=node('text',{x:x(f),y:large?232:80,'font-size':large?12:9,'text-anchor':f===20?'start':f===20000?'end':'middle',fill:'currentColor',opacity:.65});text.textContent=label;}
 caption.textContent=cutActive?(on?'EQ + Low-Cut · ±18 dB':'EQ aus · Low-Cut an'):on?'EQ · ±18 dB':'EQ aus · gespeicherte Kurve';if(!bands.length&&!on&&cut)caption.textContent=cut.on===true?'Low-Cut an':'Low-Cut '+(cut.on===false?'aus':'Status –')+' · gespeichert';if(cut?.on===null)caption.textContent+=' · LC-Status unbekannt';if(highCut)caption.textContent+=' · High-Cut '+(highCut.on===true?'an':highCut.on===false?'aus':'Status unbekannt');if(Object.hasOwn(eq,'attenuator'))caption.textContent+=' · ATT '+att.toLocaleString('de-DE',{maximumFractionDigits:2})+' dB';if(eq.unsupported)caption.textContent+=' · EQ-Modell nicht darstellbar';box.append(svg,caption);return box;
}

const bandColor=index=>['var(--bs-primary)','var(--bs-success)','var(--bs-danger)','var(--bs-purple)','var(--bs-info)','var(--bs-warning)','var(--bs-orange)','var(--bs-pink)'][index%8];
const format=value=>value.toLocaleString('de-DE',{maximumFractionDigits:3});
export function eqDetail(eq,on,name,trigger,signal,cut=null){
 if(signal?.aborted)return;
 const create=(tag,cls,text)=>{const el=document.createElement(tag);el.className=cls;if(text!==undefined)el.textContent=text;return el;};
 const content=document.createElement('div');content.append(eqGraphic(eq,on,true,cut));eq??={bands:[]};
 const wrapper=create('div','table-responsive'),table=create('table','table table-sm align-middle small mb-0'),caption=create('caption','visually-hidden','Gespeicherte EQ-Bänder für '+name);table.style.fontSize='clamp(.75rem,3.4vw,.875rem)';table.append(caption);
 const head=table.createTHead().insertRow();for(const label of ['Band','Typ','Frequenz','Gain','Q']){const th=create('th','text-nowrap',label);th.scope='col';head.append(th);}
 const body=table.createTBody();for(const [index,b] of eq.bands.entries()){
  const row=body.insertRow(),label=create('th','text-nowrap',b.label??String(index+1));label.scope='row';label.style.color=bandColor(index);row.append(label);
  for(const value of [({bell:'Bell',lowShelf:'Low Shelf',highShelf:'High Shelf',lowCut:'Low Cut',highCut:'High Cut'})[b.type],format(b.f)+' Hz',['lowCut','highCut'].includes(b.type)?'–':(b.g>0?'+':'')+format(b.g)+' dB',format(b.q)])row.append(create('td','text-nowrap',value));
 }
 if(cut){const row=body.insertRow(),label=create('th','text-nowrap','LC');row.dataset.lowCutDetails='';label.scope='row';label.style.color='var(--bs-info)';row.append(label);const type=create('td','');type.append(create('span','d-block text-nowrap','Low-Cut '+(cut.on===true?'an':cut.on===false?'aus':'–')),create('span','d-block small text-body-secondary text-nowrap',cut.slope!==null?cut.slope+' dB/Okt':'Flanke –'));row.append(type);for(const value of [cut.frequency===null?'–':format(cut.frequency)+' Hz','–','–'])row.append(create('td','text-nowrap',value));}
 wrapper.append(table);content.append(wrapper,create('p','small text-body-secondary mt-3 mb-0','Näherungsweise · Einzel- und Referenzkurven gestrichelt.'));
 openShowDetail('EQ · '+name,content,trigger,signal,'eq');
}
