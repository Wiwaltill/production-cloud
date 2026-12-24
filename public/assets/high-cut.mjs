// Stored low-pass filter: Butterworth approximation at 48 kHz, not console DSP.
export function highCutValid(cut){return Boolean(cut&&Number.isFinite(cut.frequency)&&cut.frequency>=20&&cut.frequency<=20000&&[6,12].includes(cut.slope));}
export function highCutResponse(cut,hz){
 if(!highCutValid(cut)||!Number.isFinite(hz)||hz<=0||hz>=24000)return null;
 const ratio=Math.tan(Math.PI*hz/48000)/Math.tan(Math.PI*cut.frequency/48000);
 return -10*Math.log10(1+ratio**(cut.slope/3));
}
export function highCutView(cut){
 if(!cut)return null;
 const box=document.createElement('div');box.className='d-flex justify-content-between align-items-center gap-1 small mb-2';box.dataset.highCut='';
 const state=cut.on===true?'an':cut.on===false?'aus':'–',f=Number.isFinite(cut.frequency)?cut.frequency.toLocaleString('de-DE',{maximumFractionDigits:1}):'–';
 const badge=document.createElement('span');badge.className='badge border px-1 '+(cut.on===true?'text-bg-primary':'bg-body-tertiary text-body-secondary');badge.textContent='HC '+state;
 const value=document.createElement('span');value.className='text-body-emphasis text-nowrap';value.textContent=f+' Hz';
 box.title='Gespeicherter High-Cut: '+state+' · '+f+' Hz · '+(cut.slope===null?'Flanke unbekannt':cut.slope+' dB/Okt');box.setAttribute('aria-label',box.title);box.append(badge,value);return box;
}
