import {qlDynamics} from './ql-dynamics.mjs?v=5458be666545';
// Read-only CL/QL scene-format-7 input processing. Offsets are relative to MEMAPI.
// Verified with QL Editor metadata and controlled editor saves; see docs/show-previews.md.
const preferred=[20,21.2,22.4,23.6,25,26.5,28,30,31.5,33.5,35.5,37.5,40,42.5,45,47.5,50,53,56,60,63,67,71,75,80,85,90,95,100,106,112,118,125,132,140,150,160,170,180,190];
const qualities=[10,9,8,7,6.3,5.6,5,4.5,4,3.5,3.2,2.8,2.5,2.2,2,1.8,1.6,1.4,1.25,1.1,1,.9,.8,.7,.63,.56,.5,.45,.4,.35,.32,.28,.25,.22,.2,.18,.16,.14,.125,.11,.1];
const shelfQualities=[...Array.from({length:39},(_,i)=>Math.round((10-.2*i)*10)/10),2,1.5,1,.5,.3,.1];
const bounded=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
export function qlFrequency(index){if(!bounded(index,4,124))return null;const step=index-4;return Math.round(preferred[step%40]*10**Math.floor(step/40)*10)/10;}
export function qlQuality(index){return bounded(index,0,40)?qualities[index]:null;}
export function qlDsp(body,slot){
 if(body.byteLength!==39452||!bounded(slot,0,95))return {};
 const view=new DataView(body.buffer,body.byteOffset,body.byteLength);if(view.getUint16(16,false)!==7)return {};
 const mask=offset=>Boolean(body[offset+Math.floor(slot/8)]&(1<<(slot%8))),signed=offset=>view.getInt8(offset+slot);
 const dsp={},pan=signed(2490);if(bounded(pan,-63,63)){dsp.pan=pan/63*100;dsp.panLabel=(slot<72?'Pan':'Pan/Balance')+' '+(pan===0?'C':(pan<0?'L':'R')+Math.abs(pan));}
 const modelCode=body[38284+slot],model=['PRECISE','AGGRESSIVE','SMOOTH','LEGACY'][modelCode]??null;
 const attenuation=view.getInt16(3404+slot*2,false);
 const bank={label:'',model,on:mask(6920),attenuator:bounded(attenuation,-960,0)?attenuation/10:null,bands:[],complete:model!==null};
 if(model==='LEGACY')bank.variant=mask(6908)?'Typ II':'Typ I';
 for(let band=0;band<4;band++){
  const at=7160+band*396,rawGain=view.getInt16(at+192+slot*2,false),f=qlFrequency(body[at+96+slot]),g=bounded(rawGain,-180,180)?rawGain/10:null;
  const code=band===0?body[6932+slot]:band===3?body[7028+slot]:0;
  const type=code===0?'bell':code===1?(band===0?'lowShelf':'highShelf'):code===2?(band===0?'lowCut':'highCut'):null;
  const q=type==='bell'?qlQuality(signed(at)):type?.endsWith('Shelf')&&model==='PRECISE'?(shelfQualities[body[(band===0?38380:38476)+slot]]??null):null;
  const bypass=mask(38572+band*12),item={label:['LOW','LOW MID','HIGH MID','HIGH'][band],type,f,g,q,bypass};
  // Legacy shelves have no editable Q. A generic shelf approximation uses a
  // fixed mathematical shape without inventing a stored Q in the value table.
  if(type?.endsWith('Shelf')&&model==='LEGACY')item.curveQ=Math.SQRT1_2;
  if(type==='lowCut'||type==='highCut'){item.filterOn=mask(type==='lowCut'?7124:7136);item.g=null;}
  if(f===null||g===null||type===null||type==='bell'&&q===null||type?.endsWith('Shelf')&&q===null&&!item.curveQ||type==='lowCut'||type==='highCut')bank.complete=false;
  bank.bands.push(item);
 }
 dsp.yamahaEq={banks:[bank],active:0,mode:'single'};dsp.gateSettings=qlDynamics(body,slot,1,qlFrequency,qlQuality);dsp.dynamics=qlDynamics(body,slot,2,qlFrequency,qlQuality);return dsp;
}
