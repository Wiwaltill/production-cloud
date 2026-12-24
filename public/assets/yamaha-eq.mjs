import {eqGraphic} from './eq-curve.mjs?v=de200813f4b0';
import {openShowDetail} from './show-detail.mjs?v=81ab6c61fbe6';
const create=(tag,cls,text)=>{const node=document.createElement(tag);node.className=cls;if(text!==undefined)node.textContent=text;return node;};
const format=value=>value===null||value===undefined?'–':value.toLocaleString('de-DE',{maximumFractionDigits:3});
const types={bell:'Bell',lowShelf:'Low Shelf',highShelf:'High Shelf'};
function chart(bank,large=false){
 if(!bank||bank.on===null||!bank.complete||!['PRECISE','LEGACY'].includes(bank.model))return null;
 const figure=eqGraphic({bands:bank.bands.filter(band=>!band.bypass),unsupported:false},bank.on,large);
 figure.querySelector('figcaption').textContent='PEQ-Näherung · '+(bank.on?'an':'aus')+' · ohne ATT/HPF/LPF';return figure;
}
export function yamahaEqButton(eq,name,signal){
 if(!eq?.banks.length)return null;
 const button=create('button','btn p-0 border-0 w-100 text-body mt-2');button.type='button';button.dataset.yamahaEq='';button.setAttribute('aria-label','Yamaha EQ vergrößern: '+name);button.setAttribute('aria-haspopup','dialog');
 const bank=eq.active===null?null:eq.banks[eq.active];button.append(create('span','d-block small text-body-secondary',bank?'EQ '+bank.label+' · '+(bank.model||'Modell –'):'EQ · '+eq.banks.length+' gespeicherte Bänke'));
 const figure=chart(bank);if(figure)button.append(figure);else button.append(create('span','d-block small text-primary','Werte ansehen'));
 button.addEventListener('click',()=>{
  const content=create('div',''),label=create('label','d-block small mb-3','EQ-Bank ansehen'),select=create('select','form-select form-select-sm mt-1'),result=create('div','');select.dataset.yamahaBank='';
  eq.banks.forEach((bank,index)=>{const option=create('option','',bank.label+(index===eq.active?' · gemäß gespeichertem Setup ausgewählt':''));option.value=String(index);select.append(option);});select.value=String(eq.active??0);label.append(select);content.append(label,result);
  const render=()=>{
   const bank=eq.banks[Number(select.value)];result.replaceChildren(create('p','small mb-2',`Modell: ${bank.model||'–'} · EQ ${bank.on===true?'an':bank.on===false?'aus':'Status unbekannt'}${bank.attenuator===null?'':' · ATT '+format(bank.attenuator)+' dB'}`));
   if(eq.active===null)result.append(create('p','small text-body-secondary','Die wirksame Bank ist ohne bestätigten Actor-/A/B-Modus nicht bestimmt. Die Bankauswahl hier ist nur eine Leseansicht.'));
   const figure=chart(bank,true);if(figure)result.append(figure);
   const wrap=create('div','table-responsive'),table=create('table','table table-sm align-middle small mb-0');table.style.fontSize='clamp(.75rem,3.4vw,.875rem)';
   const head=table.createTHead().insertRow();for(const title of ['Band','Typ','Hz','dB','Q','Bypass']){const th=create('th','text-nowrap',title);th.scope='col';head.append(th);}
   const body=table.createTBody();for(const band of bank.bands){const tr=body.insertRow();for(const value of [band.label,types[band.type]||'–',format(band.f),format(band.g),format(band.q),band.bypass===true?'Ja':band.bypass===false?'Nein':'–'])tr.append(create('td','text-nowrap',value));}
   wrap.append(table);result.append(wrap,create('p','small text-body-secondary mt-3 mb-0','Gespeicherte Parameterwerte. Eine vorhandene Kurve ist eine allgemeine PEQ-Näherung bei 48 kHz, kein Nachbau des Yamaha-DSP. ATT, HPF und LPF sind darin nicht enthalten.'));
  };
  select.addEventListener('change',render,{signal});render();openShowDetail('Yamaha EQ · '+name,content,button,signal,'eq');
 },{signal});return button;
}
