// Idealised static input/output curves, not a simulation of console DSP or live audio.
const numeric=value=>typeof value==='number'&&Number.isFinite(value)?value:typeof value==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)?Number(value):null;
const inRange=(value,min,max)=>value!==null&&Number.isFinite(value)&&value>=min&&value<=max;
export function transferParameters(data){
 if(data.curveUnsupported)return {reason:data.curveUnsupported};
 const ql=data.source==='ql',yamaha=ql||data.source==='dm7';
 const raw=key=>data.rows.find(row=>row.group==='Einstellungen'&&row.key===key)?.raw;
 const mode=raw(data.source==='wing'?'mdl':'mode'),threshold=numeric(raw('thr'));
 if(!(data.source==='wing'&&['COMP','GATE'].includes(mode)||yamaha&&['COMP','GATE'].includes(mode)||data.source==='m32'&&(data.kind==='dyn'&&mode==='COMP'||data.kind==='gate'&&['GATE','EXP2','EXP3','EXP4'].includes(mode))))return {reason:'Modell ohne Kennlinienvorschau'};
 if(!inRange(threshold,-120,0))return {reason:'Threshold fehlt oder ist ungültig'};
 let ratio,range=0,kneeIndex=0;
 if(mode==='COMP'){
  ratio=ql&&raw('ratio')===Infinity?Infinity:numeric(raw('ratio'));kneeIndex=numeric(raw('knee'));
  if(!Number.isInteger(kneeIndex)||!inRange(kneeIndex,0,5))return {reason:'Knee fehlt oder ist ungültig'};
 }
 else{
  range=yamaha?(raw('range')===-Infinity?Infinity:numeric(raw('range'))===null?null:-numeric(raw('range'))):numeric(raw('range'));
  if(!(yamaha&&range===Infinity)&&!inRange(range,0,120))return {reason:'Range fehlt oder ist ungültig'};
  if(data.source==='wing'){
   const saved=raw('ratio'),match=/^1:(\d+(?:\.\d+)?)$/.exec(saved??'');ratio=saved==='gate'?Infinity:match?Number(match[1]):null;
  }else ratio=mode==='GATE'?Infinity:Number(mode.slice(3));
 }
 if(ratio!==Infinity&&!inRange(ratio,1,1000)||mode==='COMP'&&ratio===Infinity&&!ql)return {reason:'Ratio fehlt oder ist ungültig'};
 if(data.source==='m32'&&mode==='COMP'&&raw('auto')==='ON')return {reason:'Auto-Gain ist nicht statisch darstellbar'};
 const gain=(data.source==='m32'&&data.kind==='gate'||yamaha&&mode==='GATE')?0:numeric(raw(data.source==='wing'?'gain':'mgain'));
 const mix=(data.source==='m32'&&data.kind==='gate'||ql)?100:numeric(raw('mix'));
 if(!inRange(gain,-60,60)||!inRange(mix,0,100))return {reason:'Gain oder Mix fehlt oder ist ungültig'};
 // The consoles publish a 0–5 index, not its dB width. This is a declared
 // visualisation convention (4 dB per step), NOT a manufacturer calibration.
 return {mode:mode==='COMP'?'compressor':'gate',threshold,ratio,range,gain,mix:mix/100,kneeIndex,kneeWidth:kneeIndex*4};
}
export function transferOutput(curve,input){
 let wet=input;
 if(curve.mode==='compressor'){
  const delta=input-curve.threshold,width=curve.kneeWidth;
  if(width>0&&delta>-width/2&&delta<width/2)wet=input+(1/curve.ratio-1)*(delta+width/2)**2/(2*width);
  else if(delta>=width/2)wet=curve.threshold+delta/curve.ratio;
 }
 else if(curve.mode==='gate'&&input<curve.threshold)wet=input-(curve.ratio===Infinity?curve.range:Math.min(curve.range,(curve.threshold-input)*(curve.ratio-1)));
 // Parallel paths are summed as amplitudes, never by interpolating dB values.
 const factor=1-curve.mix+curve.mix*10**((wet-input+curve.gain)/20);
 return input+20*Math.log10(factor);
}
let chartId=0;
export function dynamicsGraphic(data,large=false){
 const curve=transferParameters(data),figure=document.createElement(large?'figure':'span');figure.className=large?'my-3 mx-auto':'d-block';
 if(large)figure.style.maxWidth='38rem';
 if(curve.reason){const text=document.createElement(large?'figcaption':'span');text.className='d-block small text-body-secondary';text.textContent=curve.reason;figure.append(text);return figure;}
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox',large?'0 0 480 280':'0 0 160 105');svg.setAttribute('role','img');svg.setAttribute('aria-label',data.title+' – statische Ein-/Ausgangskennlinie, '+(data.on?'aktiv':'gespeichert, ausgeschaltet oder Status unbekannt'));svg.classList.add('w-100');svg.style.display='block';svg.dataset.dynamicsCurve='';if(curve.mode==='compressor')svg.dataset.knee=String(curve.kneeIndex);
 const node=(name,attrs,parent=svg)=>{const item=document.createElementNS(ns,name);for(const [key,value] of Object.entries(attrs))item.setAttribute(key,String(value));parent.append(item);return item;};
 const left=large?48:20,right=large?462:152,top=large?12:5,bottom=large?239:84;
 const minInput=Math.min(-80,Math.floor((curve.threshold-10)/20)*20),minOutput=curve.mode==='compressor'?minInput:minInput-40,maxOutput=Math.max(12,Math.ceil(curve.gain/6)*6);
 const x=value=>left+(value-minInput)/-minInput*(right-left),y=value=>value===-Infinity?bottom+10:bottom-(value-minOutput)/(maxOutput-minOutput)*(bottom-top);
 const label=(value,xx,yy,anchor='middle',size=large?12:7)=>{const text=node('text',{x:xx,y:yy,'font-size':size,'text-anchor':anchor,fill:'currentColor',opacity:.7});text.textContent=value;return text;};
 for(const value of [minInput,minInput/2,0]){node('line',{x1:x(value),x2:x(value),y1:top,y2:bottom,stroke:'currentColor',opacity:.12});label(value,x(value),bottom+(large?17:10));}
 for(const value of [minOutput,minOutput/2,0]){node('line',{x1:left,x2:right,y1:y(value),y2:y(value),stroke:'currentColor',opacity:.12});label(value,left-(large?6:3),y(value)+3,'end');}
 const id='dynamics-plot-'+(++chartId),defs=node('defs',{}),clip=node('clipPath',{id},defs);node('rect',{x:left,y:top,width:right-left,height:bottom-top},clip);
 const plot=node('g',{'clip-path':'url(#'+id+')'});
 if(curve.kneeWidth>0)node('rect',{x:x(curve.threshold-curve.kneeWidth/2),y:top,width:x(curve.threshold+curve.kneeWidth/2)-x(curve.threshold-curve.kneeWidth/2),height:bottom-top,fill:'var(--bs-primary)',opacity:.08,'data-knee-region':''},plot);
 node('path',{d:`M${x(minInput)},${y(minInput)}L${x(0)},${y(0)}`,stroke:'currentColor',opacity:.35,'stroke-dasharray':'3 3',fill:'none'},plot);
 node('line',{x1:x(curve.threshold),x2:x(curve.threshold),y1:top,y2:bottom,stroke:'var(--bs-warning)',opacity:.7,'stroke-dasharray':'2 3'},plot);
 const inputs=Array.from({length:201},(_,i)=>minInput-minInput*i/200);if(curve.threshold>minInput&&curve.threshold<0)inputs.push(curve.threshold-1e-8,curve.threshold);if(curve.kneeWidth>0)for(let i=0;i<=24;i++){const value=curve.threshold-curve.kneeWidth/2+curve.kneeWidth*i/24;if(value>=minInput&&value<=0)inputs.push(value);}inputs.sort((a,b)=>a-b);
 const path=inputs.map((input,i)=>(i?'L':'M')+x(input).toFixed(3)+','+y(transferOutput(curve,input)).toFixed(3)).join('');
 node('path',{d:path,fill:'none',stroke:data.on?'var(--bs-primary)':'currentColor','stroke-width':large?2.5:1.8,...(!data.on?{'stroke-dasharray':'4 3',opacity:.65}:{})},plot);
 node('circle',{cx:x(curve.threshold),cy:y(transferOutput(curve,curve.threshold)),r:large?3.5:2,fill:'var(--bs-warning)'},plot);
 label(large?'Eingang (dB)':'Ein (dB)',(left+right)/2,large?276:104);
 if(large){const axis=label('Ausgang (dB)',13,(top+bottom)/2);axis.setAttribute('transform',`rotate(-90 13 ${(top+bottom)/2})`);}else label('Aus (dB)',left,top+6,'start',6);
 figure.append(svg);
 if(large){const caption=document.createElement('figcaption');caption.className='small text-body-secondary text-center mt-1';caption.textContent=(curve.mode==='compressor'?(curve.kneeIndex>0?'Soft-Knee-Näherung · Knee '+curve.kneeIndex+' (0–5); Übergangsbreite nicht pultkalibriert.':'Knee 0 · hartes Knie.'):'Statische Gate-Näherung.')+' Gelb: Threshold · grau: 1:1. Zeitverhalten und Sidechain werden nicht simuliert.';if(data.on===false)caption.textContent+=' Gespeicherte Kennlinie, Prozessor ausgeschaltet.';else if(data.on===null)caption.textContent+=' Aktivierungsstatus unbekannt.';figure.append(caption);}
 return figure;
}
