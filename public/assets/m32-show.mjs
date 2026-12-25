import {m32Tokens,parseM32} from './m32-scene.mjs?v=c0cdc5242d3d';
import {restoreSceneIndex} from './scene-preference.mjs?v=16e7119ff3c7';
import {fetchPreview} from './office-files.mjs?v=4eea045ed06a';
const decoder=new TextDecoder('utf-8',{fatal:true});
export function isM32Show(bytes){try{return /^#\d+\.\d+#\s*\r?\nshow\s/.test(new TextDecoder().decode(bytes.subarray(0,512)).replace(/^\uFEFF/,''));}catch{return false;}}
const cueNumber=value=>{const n=Number(value);return Math.floor(n/100)+'.'+Math.floor(n/10)%10+'.'+n%10;};
export function parseM32Show(bytes,filename=''){
 if(bytes.byteLength>1024*1024)throw new Error('Die M32-Showliste ist zu groß (maximal 1 MB).');
 const source=decoder.decode(bytes).replace(/^\uFEFF/,'');if(!isM32Show(bytes)||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(source))throw new Error('Keine unterstützte M32-/X32-Showliste.');
 const lines=source.split(/\r?\n/);if(lines.length>2500||lines.some(line=>line.length>16384))throw new Error('Die M32-Showliste ist zu umfangreich.');
 const entries=[],cues=[],seen=new Set();let name='';
 for(const line of lines){if(!line.trim()||line.startsWith('#'))continue;const values=m32Tokens(line),path=values.shift();
  if(path==='show'){if(name)throw new Error('Mehrere Showköpfe sind nicht unterstützt.');name=values[0];continue;}
  const match=/^(scene|snippet|cue)\/(\d{3})$/.exec(path);if(!match)continue;
  if(seen.has(path))throw new Error('Doppelte Speicherplatznummer in der Showliste.');seen.add(path);
  const [,kind,slot]=match;if(kind==='cue'){
   if(values.length<5||!/^\d{1,5}$/.test(values[0])||!['0','1'].includes(values[2])||![values[3],values[4]].every(v=>/^(?:-1|\d{1,3})$/.test(v)))throw new Error('Ungültiger Cue-Verweis in der Showliste.');
   cues.push({slot,number:cueNumber(values[0]),name:values[1],skip:values[2]==='1',scene:Number(values[3]),snippet:Number(values[4])});
  }else entries.push({kind,slot,name:values[0]||'',id:'m32:'+kind+':'+slot});
 }
 if(!name||!entries.length)throw new Error('Die Showliste enthält keine gespeicherten Szenen oder Snippets.');
 const base=filename.replace(/^.*[\\/]/,'').replace(/\.shw$/i,'')||name;
 for(const entry of entries){entry.filename=base+'.'+entry.slot+(entry.kind==='scene'?'.scn':'.snp');entry.label=(entry.kind==='scene'?'Szene ':'Snippet ')+entry.slot+(entry.name?' · '+entry.name:'');}
 entries.sort((a,b)=>a.kind.localeCompare(b.kind)||Number(a.slot)-Number(b.slot));
 const overview={kind:'show',title:'M32 / X32 · '+name,metadata:[['Show',name]],warnings:[],sections:[
  {title:'Szenen & Snippets',note:'Showliste und Begleitdateien gemeinsam im selben Bereich hochladen. Angezeigt werden gespeicherte Stände, keine simulierte Cue-Abfolge.',columns:['Nr.','Name','Typ','Begleitdatei'],rows:entries.map(e=>[e.slot,e.name||'–',e.kind==='scene'?'Szene':'Snippet',e.filename])},
  ...(cues.length?[{title:'Cues',columns:['Nr.','Name','Szene','Snippet','Überspringen'],rows:cues.map(c=>[c.number,c.name,c.scene<0?'–':String(c.scene).padStart(3,'0'),c.snippet<0?'–':String(c.snippet).padStart(3,'0'),c.skip?'Ja':'Nein'])}]:[])
 ]};
 return {...overview,m32Show:{entries,cues},snapshots:[{id:'m32:overview',label:'Showübersicht',model:overview},...entries.map(e=>({...e,model:null}))]};
}
export async function openM32Show(model,{signal,preferredScene=null,companionUrl=null,onProgress=()=>{},request=fetch}={}){
 let companions=null;
 async function loadSnapshot(index,requestSignal=signal,onProgress=()=>{}){
  const snapshot=model.snapshots[index];if(!snapshot)throw new Error('Unbekannter Speicherstand.');if(snapshot.model)return {model:snapshot.model,label:snapshot.label};
  if(!companionUrl)throw new Error('Die Begleitdateien sind nicht zugeordnet. Showliste und Szenen/Snippets gemeinsam hochladen.');
  if(!companions){
   const url=new URL(companionUrl,location.href);if(url.origin!==location.origin)throw new Error('Ungültige Begleitdateiadresse.');
   const response=await request(url,{credentials:'same-origin',signal:requestSignal,headers:{Accept:'application/json'}});const data=await response.json();
   if(!response.ok||data.ok!==true||!Array.isArray(data.files)||data.files.length>512)throw new Error('Die Begleitdateien konnten nicht zugeordnet werden.');companions=data.files;
  }
  const found=companions.filter(file=>typeof file.name==='string'&&file.name.toLowerCase()===snapshot.filename.toLowerCase());
  if(found.length!==1)throw new Error(found.length?'Begleitdatei mehrfach vorhanden: '+snapshot.filename+'. Bitte eindeutig zuordnen.':'Begleitdatei fehlt: '+snapshot.filename+'. Bitte im selben Produktions- oder Unterjob-Bereich hochladen.');
  onProgress({phase:'download'});const bytes=await fetchPreview(found[0].href,requestSignal,8*1024*1024,({loaded,total})=>onProgress({phase:'download',completed:loaded,total}));
  if(requestSignal.aborted)throw new DOMException('Abgebrochen','AbortError');
  const parsed=parseM32(bytes,{snippet:snapshot.kind==='snippet'});parsed.storedStand=snapshot.label;return {model:parsed,label:snapshot.label};
 }
 const selected=restoreSceneIndex(model.snapshots,preferredScene);model.initialSnapshot=selected;
 if(selected){try{const loaded=await loadSnapshot(selected,signal,onProgress);model.snapshots[selected].model=loaded.model;}catch(error){if(signal.aborted)throw error;model.initialSnapshot=0;model.warnings=[...model.warnings,error.message];}}
 return {model,loadSnapshot};
}
