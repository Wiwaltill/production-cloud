import {parseDm7,parseClf,openDm7,openClf} from './yamaha-scenes.mjs?v=9328e194f39e';
let session;
self.onmessage=async event=>{
 const {id,format,data,thumbnail=false,type,index=0}=event.data;
 const onProgress=progress=>self.postMessage({id,type:'progress',...progress});
 try{
  if(type==='open'){
   if(!['dm7','clf'].includes(format))throw new Error('Unbekanntes Yamaha-Format.');
   session=await (format==='dm7'?openDm7(data,{onProgress}):openClf(data,{onProgress}));const {model,label}=await session.read(0,onProgress);
   self.postMessage({id,ok:true,model:{...model,snapshots:session.snapshots.map((snapshot,i)=>({...snapshot,model:i===0?model:null})),initialSnapshot:0},label});return;
  }
  if(type==='snapshot'){
   if(!session)throw new Error('Keine Yamaha-Datei geladen.');const result=await session.read(index,onProgress);self.postMessage({id,ok:true,...result});return;
  }
  if(!['dm7','clf'].includes(format))throw new Error('Unbekanntes Yamaha-Format.');
  const model=await (format==='dm7'?parseDm7(data,{thumbnail,onProgress}):parseClf(data,{thumbnail,onProgress}));
  self.postMessage({ok:true,model:thumbnail?{title:model.title,sections:model.sections.map(({title,columns,rows})=>({title,columns,rows}))}:model});
 }catch(error){self.postMessage({id,ok:false,message:error.message||'Die Yamaha-Vorschau konnte nicht gelesen werden.'});}
};
