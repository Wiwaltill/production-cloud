// Parsing stays off the UI thread so automatic thumbnails cannot block file clicks.
export function readYamahaAsync(bytes,format,signal,{thumbnail=false,onProgress=()=>{}}={}){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new DOMException('Abgebrochen','AbortError'));return;}
  let worker,timer,settled=false;
  const finish=(error,model)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);worker?.terminate();error?reject(error):resolve(model);};
  const abort=()=>finish(new DOMException('Abgebrochen','AbortError'));
  try{
   worker=new Worker(new URL('./yamaha-worker.mjs?v=38973f4f9246',import.meta.url),{type:'module'});
   signal?.addEventListener('abort',abort,{once:true});
   timer=setTimeout(()=>finish(new Error('Die Yamaha-Vorschau benötigt zu lange. Bitte die Originaldatei herunterladen.')),thumbnail?15000:60000);
   worker.onerror=()=>finish(new Error('Die Yamaha-Vorschau konnte nicht geladen werden.'));
   worker.onmessage=event=>{if(settled)return;if(event.data.type==='progress'){onProgress(event.data);return;}event.data.ok?finish(null,event.data.model):finish(new Error(event.data.message||'Die Yamaha-Datei konnte nicht gelesen werden.'));};
   const data=bytes.byteOffset===0&&bytes.byteLength===bytes.buffer.byteLength?bytes.buffer:bytes.slice().buffer;
   worker.postMessage({format,data,thumbnail},[data]);
  }catch(error){finish(error);}
 });
}
