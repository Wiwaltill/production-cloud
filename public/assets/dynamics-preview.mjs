import {dynamicsGraphic} from './dynamics-curve.mjs?v=a4dc1f31591b';
import {openShowDetail} from './show-detail.mjs?v=81ab6c61fbe6';
const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const scalar=value=>['string','number','boolean'].includes(typeof value)?String(value).slice(0,1000):'';
const numeric=value=>typeof value==='number'&&Number.isFinite(value)?value:typeof value==='string'&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)?Number(value):null;
const names={on:'Status',mdl:'Modell',mode:'Modus',thr:'Threshold',ratio:'Ratio',range:'Range',att:'Attack',attack:'Attack',hld:'Hold',hold:'Hold',rel:'Release',release:'Release',gain:'Gain',mgain:'Make-up Gain',knee:'Knee',mix:'Mix',det:'Detektor',env:'Hüllkurve',auto:'Auto',pos:'Position',keysrc:'Sidechain-Quelle',src:'Quelle',tap:'Abgriff',type:'Filtertyp',f:'Frequenz',freq:'Frequenz',q:'Q',acc:'Accent',depth:'Tiefe'};
const units={thr:'dB',range:'dB',att:'ms',attack:'ms',hld:'ms',hold:'ms',rel:'ms',release:'ms',gain:'dB',mgain:'dB',mix:'%',f:'Hz',freq:'Hz'};
const format=value=>value.toLocaleString('de-DE',{maximumFractionDigits:3});
function display(key,value){
 if(typeof value==='boolean'||value==='ON'||value==='OFF'||key==='on'&&[0,1].includes(value))return value===true||value==='ON'||value===1?'An':'Aus';
 if(key==='keysrc'&&(value===0||value==='0'))return 'Self (0)';
 const hz=(key==='f'||key==='freq')&&/^(\d+)k(\d*)$/.exec(scalar(value)),num=hz?Number(hz[1])*1000+Number('0.'+(hz[2]||'0'))*1000:numeric(value);
 if(num===null)return scalar(value)||'–';
 if(key==='ratio')return format(num)+' : 1';
 return format(num)+(units[key]?' '+units[key]:'');
}
function row(group,key,value,path=key){return {group,key:path,label:names[key]??key,value:display(key,value),raw:typeof value==='string'?value.slice(0,1000):value};}
function model(kind,rows){if(!rows.length)return null;const status=rows.find(r=>r.group==='Einstellungen'&&r.key==='on')?.value,mode=rows.find(r=>r.group==='Einstellungen'&&['mdl','mode'].includes(r.key))?.value;return {kind,title:kind==='gate'||mode==='GATE'?'Gate':mode==='COMP'?'Kompressor':mode==='EXP'?'Expander':'Dynamik',rows,summary:rows.filter(r=>r.group==='Einstellungen'&&['thr','ratio','range','att','attack','rel','release'].includes(r.key)),on:status==='An'?true:status==='Aus'?false:null};}
export function wingDynamics(strip,kind){
 const rows=[];let truncated=false;
 const flatten=(value,group,path='',depth=0)=>{if(value===undefined||value===null)return;if(depth>8||rows.length>=256){truncated=true;return;}if(object(value)||Array.isArray(value)){for(const [key,item] of Object.entries(value))flatten(item,group,path?path+'.'+key:key,depth+1);}else if(value!==undefined&&value!==null){const key=path.split('.').at(-1);rows.push(row(group,key,value,path));}};
 flatten(strip?.[kind],'Einstellungen');flatten(strip?.[kind==='dyn'?'dynsc':'gatesc'],'Sidechain');if(kind==='dyn')flatten(strip?.dynxo,'Crossover');
 const result=model(kind,rows);if(result)result.source='wing';if(result&&truncated)result.truncated=true;return result;
}
export function m32Dynamics(records,path,kind){
 const rows=[],base=path+'/'+kind;
 const core=kind==='gate'?['on','mode','thr','range','att','hld','rel','keysrc']:['on','mode','det','env','thr','ratio','knee','mgain','att','hld','rel','pos',...(/^\/(?:main|mtx)\//.test(path)?[]:['keysrc']),'mix','auto'];
 for(const [index,value] of (records.get(base)??[]).entries()){const key=core[index]??'Wert '+(index+1);rows.push(row('Einstellungen',key,value));}
 for(const [key,values] of records){if(!key.startsWith(base+'/'))continue;const sub=key.slice(base.length+1),filter=sub==='filter';for(const [index,value] of values.entries()){
  const field=filter?['on','type','f'][index]??'Wert '+(index+1):values.length===1?sub:'Wert '+(index+1),group=filter?'Sidechain-Filter':'Weitere Werte';rows.push(row(group,field,value,sub+(values.length>1?'.'+index:'')));
 }}
 const result=model(kind,rows);if(result)result.source='m32';return result;
}
const el=(tag,cls,text)=>{const item=document.createElement(tag);item.className=cls;if(text!==undefined)item.textContent=text;return item;};
export function dynamicsDetail(data,name,trigger,signal){
 const content=el('div',''),body=el('div','');
 const render=current=>{body.replaceChildren();const groups=new Map();for(const r of current.rows){if(!groups.has(r.group))groups.set(r.group,[]);groups.get(r.group).push(r);}body.append(dynamicsGraphic(current,true));
 const grid=el('div','row g-3');for(const [group,rows] of groups){const col=el('section','col-12 col-md-6'),card=el('div','border rounded-3 p-3 h-100');card.append(el('h3','h6 mb-3',group));const list=el('dl','row small mb-0');for(const r of rows){const term=el('dt','col-6 text-break fw-normal text-body-secondary',r.label);term.title=r.key;list.append(term,el('dd','col-6 text-break fw-semibold',r.value));}card.append(list);col.append(card);grid.append(col);}body.append(grid);
 if(current.timeReference)body.append(el('p','small text-body-secondary mt-3 mb-0','Zeitstufen: Referenzanzeigen für 48 und 44,1 kHz. Die gespeicherte Samplerate ist nicht zuverlässig bestimmt; die Rohindizes bleiben sichtbar.'));if(current.truncated)body.append(el('p','alert alert-warning small mt-3 mb-0','Die Parameter sind für diese Vorschau zu umfangreich; die Anzeige ist gekürzt.'));};
 if(data.banks?.length){const label=el('label','d-block small mb-3','Gespeicherte Dynamikbank'),select=el('select','form-select mt-1');select.dataset.dynamicsBank='';for(const [i,bank] of data.banks.entries()){const option=el('option','',bank.label+(i===data.active?' · aktiv':''));option.value=String(i);select.append(option);}select.value=String(data.active??0);select.addEventListener('change',()=>render(data.banks[Number(select.value)]),{signal});label.append(select);content.append(label);if(data.active===null)content.append(el('p','alert alert-warning small','Die aktive Bank ist nicht bestimmt. Angezeigt werden die gespeicherten Werte der ausgewählten Bank.'));render(data.banks[data.active??0]);}else render(data);
 content.append(body);openShowDetail((data.banks?'Dynamik · '+data.slotLabel:data.title)+' · '+name,content,trigger,signal,'dynamics');
}
export function dynamicsButton(data,name,signal){
 if(!data)return null;
 const button=el('button','btn btn-sm border text-start w-100 p-1');button.type='button';button.dataset.dynamicsPreview=data.kind;button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-label',data.title+' vergrößern: '+name);
 const mode=data.rows.find(r=>r.group==='Einstellungen'&&['mdl','mode'].includes(r.key))?.value;
 button.append(el('span','d-block small fw-semibold '+(data.on?'text-primary':'text-body-secondary'),(data.slotLabel||(data.kind==='gate'?'Gate':'DYN'))+(mode?' · '+mode:'')+' · '+(data.on===null?'Status –':data.on?'An':'Aus')));
 button.append(dynamicsGraphic(data));
 const headline=data.summary.filter(r=>['thr','ratio','range'].includes(r.key));
 if(headline.length)button.append(el('span','d-block text-body small',headline.map(r=>(r.key==='thr'?'Thr ':r.key==='range'?'Range ':'')+r.value).join(' · ')));

 button.addEventListener('click',()=>dynamicsDetail(data,name,button,signal));return button;
}
