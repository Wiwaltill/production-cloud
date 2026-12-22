const numeric=value=>typeof value==='number'&&Number.isFinite(value)?value:typeof value==='string'&&/^\d+(?:\.\d+)?$/.test(value)?Number(value):null;
const frequency=value=>{const f=numeric(value);return f!==null&&f>=10&&f<=20000?f:null;};
const switchValue=value=>value===true||value===1||value==='ON'?true:value===false||value===0||value==='OFF'?false:null;
export function wingLowCut(filters){
 if(!filters||!['lc','lcf','lcs'].some(key=>Object.hasOwn(filters,key)))return null;
 const slope=numeric(filters.lcs);return {on:switchValue(filters.lc),frequency:frequency(filters.lcf),slope:[6,12,18,24].includes(slope)?slope:null};
}
export function m32LowCut(preamp){
 if(!Array.isArray(preamp)||preamp.length<=2)return null;
 const slope=numeric(preamp[3]);return {on:switchValue(preamp[2]),frequency:frequency(preamp[4]),slope:[12,18,24].includes(slope)?slope:null};
}
export function lowCutValid(cut){return Boolean(cut&&Number.isFinite(cut.frequency)&&cut.frequency>=10&&cut.frequency<=20000&&[6,12,18,24].includes(cut.slope));}
// Butterworth high-pass approximation at 48 kHz, with the saved dB/octave slope.
export function lowCutResponse(cut,hz){
 if(!lowCutValid(cut)||!Number.isFinite(hz)||hz<=0||hz>=24000)return null;
 const ratio=Math.tan(Math.PI*cut.frequency/48000)/Math.tan(Math.PI*hz/48000);
 return -10*Math.log10(1+ratio**(cut.slope/3));
}
export function lowCutView(cut){
 if(!cut)return null;
 const box=document.createElement('div');box.className='d-flex justify-content-between align-items-center gap-1 small mb-2';box.dataset.lowCut='';
 const state=cut.on===true?'an':cut.on===false?'aus':'–',f=cut.frequency===null?'–':cut.frequency.toLocaleString('de-DE',{maximumFractionDigits:1});
 const badge=document.createElement('span');badge.className='badge border px-1 '+(cut.on===true?'text-bg-primary':'bg-body-tertiary text-body-secondary');badge.textContent='LC '+state;
 const value=document.createElement('span');value.className='text-body-emphasis text-nowrap';value.textContent=f+' Hz';
 box.title='Gespeicherter Low-Cut: '+state+' · '+f+' Hz · '+(cut.slope===null?'Flanke unbekannt':cut.slope+' dB/Okt');box.setAttribute('aria-label',box.title);box.append(badge,value);return box;
}
