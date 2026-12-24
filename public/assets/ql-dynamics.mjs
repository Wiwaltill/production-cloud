import {qlTimeValues} from './ql-dynamics-time.mjs?v=b4de5e010a8b';
// MEMAPI profile 7, input DYN1/DYN2. All addresses are relative to the scene block.
const ratios=[1,1.1,1.3,1.5,1.7,2,2.5,3,3.5,4,5,6,8,10,20,Infinity];
const types=['GATE','DUCKING','COMP','EXPANDER','COMPANDER-H','COMPANDER-S','DE-ESSER'];
const bounded=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
const format=value=>value===Infinity?'∞':value===-Infinity?'−∞':value.toLocaleString('de-DE',{maximumFractionDigits:3});
export function qlDynamics(body,slot,processor,frequency,quality){
 if(body.byteLength!==39452||!bounded(slot,0,95)||![1,2].includes(processor))return null;
 const view=new DataView(body.buffer,body.byteOffset,body.byteLength);if(view.getUint16(16,false)!==7)return null;
 const delta=(processor-1)*1500,u8=at=>body[at+delta+slot],i8=at=>view.getInt8(at+delta+slot),mask=at=>Boolean(body[at+delta+Math.floor(slot/8)]&(1<<(slot%8)));
 const type=u8(3716),valid=(processor===1?[0,1,2,3]:[2,4,5,6]).includes(type),mode=valid?types[type]:'Code '+type,on=mask(3704),rows=[];
 const add=(group,key,label,raw,value)=>rows.push({group,key,label,raw,value:value??(raw===null?'–':typeof raw==='boolean'?raw?'An':'Aus':typeof raw==='number'?format(raw):String(raw))});
 add('Einstellungen','on','Status',on);add('Einstellungen','mode','Modell',mode);
 const threshold=view.getInt16(4904+delta+slot*2,false),attack=u8(4232),range=i8(4328),ratio=u8(4616),gain=u8(4712),knee=u8(4808);
 const native={DynaType:type,AutoOn:mask(3812),LeftSideChain:mask(3824),DynaKeyIn:u8(3836),DynaFilterOn:mask(3932),DynaFilterType:u8(3944),DynaFilterFreq:u8(4040),DynaFilterQ:u8(4136),DynaAttack:attack,DynaRange:range,DynaHold:u8(4424),DynaDecayRelease:u8(4520),DynaRatio:ratio,DynaGain:gain,DynaKnee:knee,DynaThreshold:threshold};
 const numeric=(key,label,value,unit,min,max)=>{const raw=bounded(value,min,max)?value:null;add('Einstellungen',key,label,raw,raw===null?'–':format(raw)+(unit?' '+unit:''));};
 const time=(key,label,index,hold)=>{const values=qlTimeValues(index,hold);add('Einstellungen',key,label,values,values?format(values.at48)+' ms (48 kHz) · '+format(values.at44)+' ms (44,1 kHz)':'–');};
 if(mode==='GATE'||mode==='COMP'){
  const thr=bounded(threshold,mode==='GATE'?-720:-540,0)?threshold/10:null;add('Einstellungen','thr','Threshold',thr,thr===null?'–':format(thr)+' dB');numeric('att','Attack',attack,'ms',0,120);
  if(mode==='GATE'){
   const value=range===-70?-Infinity:bounded(range,-69,0)?range:null;add('Einstellungen','range','Range',value,value===null?'–':format(value)+' dB');
   time('hld','Hold',u8(4424),true);time('rel','Decay',u8(4520),false);
  }else{
   const value=ratios[ratio]??null;add('Einstellungen','ratio','Ratio',value,value===null?'–':format(value)+' : 1');numeric('knee','Knee',knee,'',0,5);
   const out=bounded(gain,0,180)?gain/10:null;add('Einstellungen','mgain','Out Gain',out,out===null?'–':format(out)+' dB');time('rel','Release',u8(4520),false);
  }
 }
 const source=u8(3836),hz=frequency(u8(4040)),q=quality(u8(4136));add('Sidechain','keysrc','Key In',source,source===0?'SELF PRE EQ':source===1?'SELF POST EQ':'Quellcode '+source);
 add('Sidechain','filter.on','Filter',mask(3932));add('Sidechain','filter.type','Filtertyp (Code)',u8(3944));add('Sidechain','filter.freq','Filterfrequenz',hz,hz===null?'–':format(hz)+' Hz');add('Sidechain','filter.q','Filter-Q',q);
 for(const [key,value] of Object.entries(native))add('Gespeicherte Rohwerte',key,key,value);
 return {kind:processor===1?'gate':'dyn',slotLabel:'DYN '+processor,title:(mode==='GATE'?'Gate':mode==='COMP'?'Kompressor':'Dynamik')+' · DYN '+processor,source:'ql',on,rows,summary:rows.filter(r=>r.group==='Einstellungen'&&['thr','ratio','range','att','rel'].includes(r.key)),curveUnsupported:native.AutoOn?'AutoOn ist nicht statisch verifiziert':null,timeReference:true};
}
