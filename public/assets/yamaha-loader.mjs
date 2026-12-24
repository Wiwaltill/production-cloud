// Parsing stays off the UI thread so automatic thumbnails cannot block file clicks.
export function readYamahaAsync(bytes,format,signal,{thumbnail=false,onProgress=()=>{}}={}){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new DOMException('Abgebrochen','AbortError'));return;}
  let worker,timer,settled=false;
  const finish=(error,model)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);worker?.terminate();error?reject(error):resolve(model);};
  const abort=()=>finish(new DOMException('Abgebrochen','AbortError'));
  try{
   worker=new Worker(new URL('./yamaha-worker.mjs?v=ec88a4929880',import.meta.url),{type:'module'});
   signal?.addEventListener('abort',abort,{once:true});
   timer=setTimeout(()=>finish(new Error('Die Yamaha-Vorschau benötigt zu lange. Bitte die Originaldatei herunterladen.')),thumbnail?15000:60000);
   worker.onerror=()=>finish(new Error('Die Yamaha-Vorschau konnte nicht geladen werden.'));
   worker.onmessage=event=>{if(settled)return;if(event.data.type==='progress'){onProgress(event.data);return;}event.data.ok?finish(null,event.data.model):finish(new Error(event.data.message||'Die Yamaha-Datei konnte nicht gelesen werden.'));};
   const data=bytes.byteOffset===0&&bytes.byteLength===bytes.buffer.byteLength?bytes.buffer:bytes.slice().buffer;
   worker.postMessage({format,data,thumbnail},[data]);
  }catch(error){finish(error);}
 });
}

// One worker owns the bytes until the viewer closes; scene models are cached by the view.
export async function openYamahaAsync(bytes,format,signal,{onProgress=()=>{},preferredScene=null}={}){
 if(signal?.aborted)throw new DOMException('Abgebrochen','AbortError');
 const worker=new Worker(new URL('./yamaha-worker.mjs?v=ec88a4929880',import.meta.url),{type:'module'}),pending=new Map();let sequence=0,closed=false;
 const aborted=()=>new DOMException('Abgebrochen','AbortError');
 const finish=(id,error,result)=>{const job=pending.get(id);if(!job)return;pending.delete(id);clearTimeout(job.timer);job.signal?.removeEventListener('abort',job.abort);error?job.reject(error):job.resolve(result);};
 const dispose=(error=aborted())=>{if(closed)return;closed=true;signal?.removeEventListener('abort',close);worker.terminate();for(const id of [...pending.keys()])finish(id,error);};
 const close=()=>dispose();signal?.addEventListener('abort',close,{once:true});
 worker.onerror=()=>dispose(new Error('Die Yamaha-Vorschau konnte nicht geladen werden.'));
 worker.onmessage=event=>{const message=event.data,job=pending.get(message.id);if(!job)return;if(message.type==='progress'){job.onProgress(message);return;}finish(message.id,message.ok?null:new Error(message.message),message);};
 const ask=(type,payload,requestSignal=signal,progress=onProgress,transfer=[])=>new Promise((resolve,reject)=>{
  if(closed||requestSignal?.aborted){reject(aborted());return;}
  const id=++sequence,abort=()=>finish(id,aborted()),timer=setTimeout(()=>dispose(new Error('Die Yamaha-Vorschau benötigt zu lange. Bitte erneut öffnen.')),60000);
  pending.set(id,{resolve,reject,signal:requestSignal,abort,timer,onProgress:progress});requestSignal?.addEventListener('abort',abort,{once:true});
  try{worker.postMessage({id,type,...payload},transfer);}catch(error){finish(id,error);}
 });
 try{
  const data=bytes.byteOffset===0&&bytes.byteLength===bytes.buffer.byteLength?bytes.buffer:bytes.slice().buffer;
  const {model}=await ask('open',{format,data,preferredScene},signal,onProgress,[data]);
  return {model,loadSnapshot:(index,requestSignal,progress)=>ask('snapshot',{index},requestSignal,progress)};
 }catch(error){dispose(error);throw error;}
}
