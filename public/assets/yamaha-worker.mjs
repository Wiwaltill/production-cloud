import {restoreSceneIndex} from './scene-preference.mjs?v=16e7119ff3c7';
import {parseDm7,parseClf,openDm7,openClf} from './yamaha-scenes.mjs?v=c8eb295f9926';
let session;
self.onmessage=async event=>{
 const {id,format,data,thumbnail=false,type,index=0,preferredScene=null}=event.data;
 const onProgress=progress=>self.postMessage({id,type:'progress',...progress});
 try{
  if(type==='open'){
   if(!['dm7','clf'].includes(format))throw new Error('Unbekanntes Yamaha-Format.');
   session=await (format==='dm7'?openDm7(data,{onProgress}):openClf(data,{onProgress}));let selected=restoreSceneIndex(session.snapshots,preferredScene),result;
   try{result=await session.read(selected,onProgress);}catch(error){if(selected===0)throw error;selected=0;result=await session.read(0,onProgress);result.model.warnings=[...result.model.warnings,'Die zuletzt gewählte Szene ist nicht lesbar. Der erste verfügbare Stand wird angezeigt.'];}
   const {model,label}=result;self.postMessage({id,ok:true,model:{...model,snapshots:session.snapshots.map((snapshot,i)=>({...snapshot,model:i===selected?model:null})),initialSnapshot:selected},label});return;
  }
  if(type==='snapshot'){
   if(!session)throw new Error('Keine Yamaha-Datei geladen.');const result=await session.read(index,onProgress);self.postMessage({id,ok:true,...result});return;
  }
  if(!['dm7','clf'].includes(format))throw new Error('Unbekanntes Yamaha-Format.');
  const model=await (format==='dm7'?parseDm7(data,{thumbnail,onProgress}):parseClf(data,{thumbnail,onProgress}));
  self.postMessage({ok:true,model:thumbnail?{title:model.title,sections:model.sections.map(({title,columns,rows})=>({title,columns,rows}))}:model});
 }catch(error){self.postMessage({id,ok:false,message:error.message||'Die Yamaha-Vorschau konnte nicht gelesen werden.'});}
};
