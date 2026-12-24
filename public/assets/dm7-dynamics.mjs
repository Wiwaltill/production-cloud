// DM7 model-specific parameter words. Schema shape and units are checked separately.
// See docs/show-previews.md; these are read-only static previews, not VCM emulations.
const bounded=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const state=value=>typeof value==='boolean'?value:null;
const format=n=>n===Infinity?'∞':n===-Infinity?'−∞':n.toLocaleString('de-DE',{maximumFractionDigits:3});
function number(data,path,indices,type,size,min,max){const spec=data.spec(path);if(spec?.type!==type||spec.size!==size)return null;const n=data.number(path,indices);return bounded(n,min,max)?n:null;}
export function dm7Dynamics(data,key,index,actorMode=null){
 const slots=data.count([key,'Dynamics']);if(![1,2].includes(slots))return [];
 const result=[],channel=data.count([key])>1?[index]:[];
 for(let slot=0;slot<slots;slot++){
  const path=[key,'Dynamics'],indices=slots>1?[...channel,slot]:channel,count=data.count([...path,'Bank']);if(count<1||count>4)continue;
  const mode=key==='InputChannel'?actorMode===true?'Actor':actorMode===false?'A/B':null:'A/B';
  const pick=mode==='Actor'?number(data,[...path,'ActorSelect'],indices,2,1,0,count-1):mode==='A/B'?state(data.value([...path,'Select'],indices)):null;
  const active=typeof pick==='boolean'?Number(pick):Number.isInteger(pick)?pick:null,banks=[];
  for(let bank=0;bank<count;bank++){
   const bankPath=[...path,'Bank'],bankIndices=count>1?[...indices,bank]:indices,get=p=>data.value([...bankPath,...p],bankIndices),text=p=>data.text([...bankPath,...p],bankIndices);
   const rawType=text(['Type']),type=({'PM Comp':'Legacy Comp','Classic Comp':'Comp 260',GATE:'Gate'})[rawType]||rawType||'Modell –';
   const algorithm=rawType==='GATE'?'GATE':['PM Comp','Classic Comp'].includes(rawType)?'COMP':rawType;
   const on=state(get(['On'])),mix=number(data,[...bankPath,'MixBalance'],bankIndices,2,1,0,100),paramCount=data.count([...bankPath,'Parameter']);
   const params=Array.from({length:Math.min(paramCount,16)},(_,n)=>number(data,[...bankPath,'Parameter','Value'],paramCount>1?[...bankIndices,n]:bankIndices,1,4,-2147483648,2147483647));
   const rows=[],add=(group,key,label,raw,value)=>rows.push({group,key,label,raw,value:value??(raw===null||raw===undefined?'–':typeof raw==='boolean'?raw?'An':'Aus':typeof raw==='number'?format(raw):String(raw))});
   add('Einstellungen','on','Status',on);add('Einstellungen','mode','Modell',algorithm,type);add('Einstellungen','mix','Mix',mix,mix===null?'–':format(mix)+' %');
   const value=(n,min,max,scale=1)=>bounded(params[n],min,max)?params[n]/scale:null;
   const setting=(key,label,n,min,max,scale,unit)=>{const v=value(n,min,max,scale);add('Einstellungen',key,label,v,v===null?'–':format(v)+(unit?' '+unit:''));};
   if(rawType==='GATE'){
    setting('thr','Threshold',0,-12000,0,100,'dB');setting('att','Attack',1,0,2000,1,'ms');
    const range=params[2]===-32768?-Infinity:value(2,-12000,0,100);add('Einstellungen','range','Range',range,range===null?'–':format(range)+' dB');
    setting('hld','Hold',3,0,1000000000,1000,'ms');setting('rel','Decay',4,0,1000000000,1000,'ms');
   }else if(['PM Comp','Classic Comp'].includes(rawType)){
    const classic=rawType==='Classic Comp';setting('thr','Threshold',0,-12000,0,100,'dB');
    setting('att','Attack',1,0,classic?10000000:2000,classic?1000:1,'ms');setting('rel','Release',2,0,1000000000,classic?10:1000,'ms');
    // Unverified limiter sentinels must not silently become finite ratios.
    const ratio=value(3,classic?100:10,classic?2000:200,classic?100:10);add('Einstellungen','ratio','Ratio',ratio,ratio===null?'–':format(ratio)+' : 1');
    setting('knee','Knee',4,0,5,1,'');setting('mgain','Out Gain',5,-9600,2400,100,'dB');
   }
   const keyCount=data.count([...path,'KeyIn']);if(keyCount===count){
    const keyIndices=keyCount>1?[...indices,bank]:indices,keyPath=[...path,'KeyIn'];
    add('Sidechain','keysrc','Key In',data.text([...keyPath,'SourceSelect'],keyIndices));
    const source=number(data,[...keyPath,'Source'],keyIndices,2,4,0,0xffffffff);add('Sidechain','source','Quellcode',source,source===null?'–':'0x'+source.toString(16).padStart(8,'0'));
    add('Sidechain','filter.type','Filtertyp',data.text([...keyPath,'FilterType'],keyIndices));
    const hz=number(data,[...keyPath,'FilterFrequency'],keyIndices,2,4,100,200000),q=number(data,[...keyPath,'FilterQ'],keyIndices,2,2,50,30000);
    add('Sidechain','filter.freq','Filterfrequenz',hz===null?null:hz/10,hz===null?'–':format(hz/10)+' Hz');add('Sidechain','filter.q','Filter-Q',q===null?null:q/1000);
   }
   add('Gespeicherte Rohwerte','type','Dateimodell',rawType);for(const [n,p] of params.entries())add('Gespeicherte Rohwerte','Parameter.'+n,'Parameter '+n,p);
   const label=data.text([...bankPath,'Label','Name'],bankIndices)?.trim(),slotLabel='DYN '+(slot+1);
   banks.push({kind:slot===0?'gate':'dyn',slotLabel,title:(algorithm==='GATE'?'Gate':algorithm==='COMP'?'Kompressor':'Dynamik')+' · '+slotLabel,source:'dm7',on,rows,summary:rows.filter(r=>r.group==='Einstellungen'&&['thr','ratio','range','att','rel'].includes(r.key)),label:String.fromCharCode(65+bank)+(label?' · '+label:''),truncated:paramCount>16,curveUnsupported:paramCount>16?'Parameterstruktur nicht vollständig unterstützt':null});
  }
  const selected=active!==null&&active<count?active:null;
  result.push({...banks[selected??0],...(selected===null?{on:null,rows:[],summary:[],curveUnsupported:'Aktive Bank ohne bestätigten Actor-/A/B-Modus nicht bestimmt'}:{}),banks,active:selected,bankMode:mode});
 }
 return result;
}
