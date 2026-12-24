import {dm7Dynamics} from './dm7-dynamics.mjs?v=7849c565ce1f';
// DM7 numeric fields are read only when schema type, width and range agree.
// Unit references and the distinction between stored EQ banks and active DSP:
// docs/show-previews.md (DSP-Werte bei Yamaha DM7).
const inRange=(value,min,max)=>Number.isInteger(value)&&value>=min&&value<=max;
function numeric(data,path,indices,type,size,min,max){const spec=data.spec(path);if(spec?.type!==type||spec.size!==size)return null;const value=data.number(path,indices);return inRange(value,min,max)?value:null;}
const state=value=>typeof value==='boolean'?value:null;
export function dm7Dsp(data,key,index,actorMode=null){
 const base=[key],indices=[index],dsp={};
 const read=(path,type,size,min,max,extra=[])=>numeric(data,[...base,...path],[...indices,...extra],type,size,min,max);
 const rawFader=read(['Fader','Level'],1,2,-32768,1000);
 if(rawFader===-32768)dsp.fader=-Infinity;else if(rawFader!==null&&rawFader>=-13800)dsp.fader=rawFader/100;
 const rawGain=read(['Input','Gain'],1,2,-9600,2400);if(rawGain!==null){dsp.trim=rawGain/100;dsp.trimLabel='D. Gain';}
 const panPath=['InputChannel','Mix'].includes(key)?['ToStereo','Pan']:['Out','Balance'];
 const rawPan=read(panPath,1,1,-63,63);if(rawPan!==null){const label=panPath[0]==='Out'?'Balance':'Pan';dsp.pan=rawPan/63*100;dsp.panLabel=label+' '+(rawPan===0?'C':(rawPan<0?'L':'R')+Math.abs(rawPan));}
 const dynamics=dm7Dynamics(data,key,index,actorMode);if(dynamics[0])dsp.gateSettings=dynamics[0];if(dynamics[1])dsp.dynamics=dynamics[1];
 const count=data.count([...base,'PEQ','Bank']);if(count<1||count>4)return dsp;
 const mode=key==='InputChannel'?actorMode===true?'Actor':actorMode===false?'A/B':null:'A/B';
 const selected=mode==='Actor'?read(['PEQ','ActorSelect'],2,1,0,count-1):mode==='A/B'?state(data.value([...base,'PEQ','Select'],indices)):null;
 const active=typeof selected==='boolean'?Number(selected):Number.isInteger(selected)?selected:null;
 const banks=[];
 for(let bankIndex=0;bankIndex<count;bankIndex++){
  const bankPath=[...base,'PEQ','Bank'],bankIndices=[index,bankIndex];
  const value=path=>data.value([...bankPath,...path],bankIndices),text=path=>data.text([...bankPath,...path],bankIndices);
  const number=(path,type,size,min,max,extra=[])=>numeric(data,[...bankPath,...path],[...bankIndices,...extra],type,size,min,max);
  const bank={source:'dm7',label:String.fromCharCode(65+bankIndex),on:state(value(['On'])),model:text(['Type']),bands:[],attenuator:null,complete:true};
  const attenuation=number(['Attenuator','Gain'],1,2,-9600,2400);if(attenuation!==null)bank.attenuator=attenuation/100;
  const bandCount=data.count([...bankPath,'Band']);if(![4,8].includes(bandCount))bank.complete=false;
  for(let i=0;i<Math.min(bandCount,8);i++){
   const shelving=i===0?'LowShelving':i===bandCount-1?'HighShelving':null,shelf=shelving?state(value([shelving,'On'])):false;
   const f=number(['Band','Frequency'],2,4,200,200000,[i]),g=number(['Band','Gain'],1,2,-1800,1800,[i]);
   const q=shelf===true?number([shelving,'Q'],2,2,100,16000):number(['Band','Q'],2,2,100,16000,[i]);
   const bypass=state(data.value([...bankPath,'Band','Bypass'],[...bankIndices,i]));
   const type=shelf===null?null:shelf?(i===0?'lowShelf':'highShelf'):'bell';
   if(f===null||g===null||q===null||bypass===null||type===null)bank.complete=false;
   bank.bands.push({label:String(i+1),type,f:f===null?null:f/10,g:g===null?null:g/100,q:q===null?null:q/1000,bypass});
  }
  for(const [field,property,maxFrequency,slopes] of [['HPF','lowCut',20000,[6,12,18,24]],['LPF','highCut',200000,[6,12]]]){
   const filterPath=[...base,field];
   if(data.count(filterPath)!==count)continue;
   const filterIndices=data.count(base)>1?[index,bankIndex]:[bankIndex];
   const onSpec=data.spec([...filterPath,'On']),on=onSpec?.type===2&&onSpec.size===0?state(data.value([...filterPath,'On'],filterIndices)):null;
   const frequency=numeric(data,[...filterPath,'Frequency'],filterIndices,2,4,200,maxFrequency),slope=numeric(data,[...filterPath,'Slope'],filterIndices,2,1,6,24);
   bank[property]={on,frequency:frequency===null?null:frequency/10,slope:slopes.includes(slope)?slope:null};
  }
  banks.push(bank);
 }
 dsp.yamahaEq={banks,active:active!==null&&active<count?active:null,mode};
 if(dsp.yamahaEq.active!==null)for(const property of ['lowCut','highCut'])if(banks[dsp.yamahaEq.active][property])dsp[property]=banks[dsp.yamahaEq.active][property];
 return dsp;
}
