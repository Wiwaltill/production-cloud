import {unzipSync} from './vendor/fflate/fflate.mjs?v=0.8.3';
export const MAX_PREVIEW_BYTES=50*1024*1024;
export function officeArchive(bytes,extract=true,media=true,maxUnpacked=128*1024*1024){
  let total=0,count=0;
  const files=unzipSync(bytes,{filter:file=>{
    if(++count>5000||file.originalSize>maxUnpacked||(total+=file.originalSize)>maxUnpacked)throw new Error('Das Dokument ist für die Lesevorschau zu groß (maximal 5000 Dateien; entpacktes Dokument zu groß).');
    if(/(^|\/)\.\.(\/|$)|\\|^\/|\x00/.test(file.name))throw new Error('Ungültiger Dateipfad im Dokument.');
    return extract&&(/\.(xml|rels)$/i.test(file.name)||media&&/^word\/media\//.test(file.name));
  }});
  return files;
}
export function officeXml(bytes,rootName){
  if(!bytes||bytes.length>8*1024*1024)throw new Error('Die Dokumentbeschreibung fehlt oder ist zu groß.');
  const text=new TextDecoder().decode(bytes);if(/<!DOCTYPE|<!ENTITY/i.test(text))throw new Error('Ungültige Dokumentbeschreibung.');
  const xml=new DOMParser().parseFromString(text,'application/xml');
  if(xml.querySelector('parsererror')||xml.documentElement.localName!==rootName)throw new Error('Die Dokumentbeschreibung ist ungültig.');
  return xml;
}
export async function fetchPreview(url,signal,maxBytes=MAX_PREVIEW_BYTES,onProgress=()=>{}){
  const target=new URL(url,location.href);if(target.origin!==location.origin)throw new Error('Ungültige Dokumentadresse.');
  const response=await fetch(target,{credentials:'same-origin',signal,cache:'no-store'});
  if(!response.ok)throw new Error('Datei konnte nicht geladen werden. Bitte Anmeldung und Zugriff prüfen.');
  if(Number(response.headers.get('content-length'))>maxBytes){await response.body?.cancel();throw new Error('Die Datei ist für diese Vorschau zu groß.');}
  const total=Number(response.headers.get('content-length'));onProgress({loaded:0,total:Number.isFinite(total)&&total>0?total:null});
  const reader=response.body.getReader(),chunks=[];let size=0;
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>maxBytes){await reader.cancel();throw new Error('Die Datei ist für diese Vorschau zu groß.');}chunks.push(value);onProgress({loaded:size,total:Number.isFinite(total)&&total>0?total:null});}}
  finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
