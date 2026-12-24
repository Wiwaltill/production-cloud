import {parseDm7,parseClf} from './yamaha-scenes.mjs?v=53c20e492742';
self.onmessage=async event=>{
 try{
  const {format,data,thumbnail=false}=event.data;
  if(!['dm7','clf'].includes(format))throw new Error('Unbekanntes Yamaha-Format.');
  const model=await (format==='dm7'?parseDm7(data,{thumbnail}):parseClf(data,{thumbnail}));
  // Thumbnails do not need duplicate snapshots or any DSP state on the UI thread.
  self.postMessage({ok:true,model:thumbnail?{title:model.title,sections:model.sections.map(({title,columns,rows})=>({title,columns,rows}))}:model});
 }catch(error){self.postMessage({ok:false,message:error.message||'Die Yamaha-Vorschau konnte nicht gelesen werden.'});}
};
