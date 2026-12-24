import {parseDm7,parseClf} from './yamaha-scenes.mjs?v=804227901ddf';
self.onmessage=async event=>{
 try{
  const {format,data,thumbnail=false}=event.data;
  if(!['dm7','clf'].includes(format))throw new Error('Unbekanntes Yamaha-Format.');
  const onProgress=progress=>self.postMessage({type:'progress',...progress});
  const model=await (format==='dm7'?parseDm7(data,{thumbnail,onProgress}):parseClf(data,{thumbnail,onProgress}));
  // Thumbnails do not need duplicate snapshots or any DSP state on the UI thread.
  self.postMessage({ok:true,model:thumbnail?{title:model.title,sections:model.sections.map(({title,columns,rows})=>({title,columns,rows}))}:model});
 }catch(error){self.postMessage({ok:false,message:error.message||'Die Yamaha-Vorschau konnte nicht gelesen werden.'});}
};
