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
  const item=band(type,eq[prefix+'f'],eq[prefix+'g'],eq[prefix+'q']);if(item)bands.push(item);else unsupported=true;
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
  const item=band(type,f,Number(row[2]),Number(row[3]));if(item)bands.push(item);else unsupported=true;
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
export function eqGraphic(eq,on){
 if(!eq)return null;
 const box=document.createElement('figure');box.className='my-2';
 const caption=document.createElement('figcaption');caption.className='text-center text-body-secondary';caption.style.fontSize='.65rem';
 if(eq.unsupported){caption.textContent='EQ-Modell nicht darstellbar';box.append(caption);return box;}
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 160 85');svg.setAttribute('role','img');svg.setAttribute('aria-label','Gespeicherte EQ-Kurve, '+(on?'aktiv':'ausgeschaltet')+', näherungsweise');svg.classList.add('w-100');svg.style.display='block';
 const node=(name,attrs)=>{const item=document.createElementNS(ns,name);for(const [key,value] of Object.entries(attrs))item.setAttribute(key,String(value));svg.append(item);return item;};
 const x=f=>8+144*Math.log10(f/20)/3,y=db=>36-Math.max(-18,Math.min(18,db))*1.65;
 const title=node('title',{});title.textContent=eq.bands.map(b=>`${Math.round(b.f)} Hz · ${b.g} dB · Q ${b.q}`).join('; ');
 for(const db of [-12,0,12])node('line',{x1:8,x2:152,y1:y(db),y2:y(db),stroke:'currentColor',opacity:db===0?.35:.12});
 for(const f of [100,1000,10000])node('line',{x1:x(f),x2:x(f),y1:6,y2:66,stroke:'currentColor',opacity:.12});
 let path='';for(let i=0;i<=144;i++){const f=20*1000**(i/144);path+=(i?'L':'M')+(8+i)+','+y(eqResponse(eq.bands,f)).toFixed(2);}
 node('path',{d:path,fill:'none',stroke:on?'var(--bs-primary)':'currentColor','stroke-width':1.8,...(!on?{'stroke-dasharray':'4 3',opacity:.6}:{})});
 for(const [f,label] of [[20,'20'],[1000,'1k'],[20000,'20k']]){const text=node('text',{x:x(f),y:80,'font-size':9,'text-anchor':f===20?'start':f===20000?'end':'middle',fill:'currentColor',opacity:.65});text.textContent=label;}
 caption.textContent=on?'EQ · ±18 dB':'EQ aus · gespeicherte Kurve';box.append(svg,caption);return box;
}
