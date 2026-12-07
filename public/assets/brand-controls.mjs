
export function bindBrandControls() {
  function toHsl(hex){
    const [r,g,b]=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255),max=Math.max(r,g,b),min=Math.min(r,g,b),delta=max-min,l=(max+min)/2;
    let h=0;if(delta)h=(max===r?(g-b)/delta+(g<b?6:0):max===g?(b-r)/delta+2:(r-g)/delta+4)*60;
    return {h,s:delta?delta/(1-Math.abs(2*l-1))*100:0,l:l*100};
  }
  function toHex(h,s,l){
    s/=100;l/=100;const a=s*Math.min(l,1-l);
    return '#'+[0,8,4].map(n=>{const k=(n+h/30)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))).toString(16).padStart(2,'0')}).join('').toUpperCase();
  }
  function luminance(hex){const rgb=hex.slice(1).match(/../g).map(x=>{const v=parseInt(x,16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];}
  function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
  function showContrast(picker,hex){
    const ink=contrast(hex,'#ffffff')>=4.5?'#ffffff':'#111111',ratio=contrast(hex,ink),primary=picker.querySelector('[data-color-hex]').name==='accent';
    const results=[[primary?'Buttontext':'Headertext',ratio]];
    if(primary)results.push(['Links auf Weiß',contrast(hex,'#ffffff')],['Links auf Dunkelgrau',contrast(hex,'#212529')]);
    const box=picker.querySelector('[data-color-contrast]');box.replaceChildren();
    results.forEach(([name,value])=>{const row=document.createElement('div');row.className=value>=4.5?'text-body-secondary':'text-warning-emphasis';const symbol=document.createElement('span');symbol.className='pc-symbol bi '+(value>=4.5?'bi-check-lg':'bi-exclamation-triangle-fill');symbol.setAttribute('aria-hidden','true');row.append(symbol,document.createTextNode(' '+name+': '+value.toFixed(2).replace('.',',')+':1 – '+(value>=4.5?'gut lesbar':'geringer Kontrast')));box.append(row);});
    if(results.some(([,value])=>value<4.5)){const hint=document.createElement('div');hint.className='text-body-secondary';hint.textContent='Richtwert: 4,5:1 für normalen Text. Wähle bei Bedarf eine andere Farbe; Speichern bleibt möglich.';box.append(hint);}
  }
  function syncPicker(picker,sliders=true){
    const hex=picker.querySelector('[data-color-hex]').value;if(!/^#[a-f0-9]{6}$/i.test(hex))return;
    showContrast(picker,hex);
    picker.querySelector('[data-color-chip]').style.background=hex;picker.querySelector('[data-color-label]').textContent=hex.toUpperCase();
    if(sliders){const hsl=toHsl(hex);picker.querySelectorAll('[data-color-channel]').forEach(input=>input.value=Math.round(hsl[input.dataset.colorChannel]));}
  }
  document.querySelectorAll('[data-brand-color]').forEach(picker=>{
    picker.querySelectorAll('[data-color-swatch]').forEach(button=>button.style.background=button.dataset.colorSwatch);
    syncPicker(picker);
    picker.querySelector('[data-color-hex]').addEventListener('invalid',()=>{picker.querySelector('details').open=true;});
    picker.addEventListener('input',event=>{
      if(event.target.matches('[data-color-channel]')){
        const value=key=>Number(picker.querySelector('[data-color-channel="'+key+'"]').value);
        picker.querySelector('[data-color-hex]').value=toHex(value('h'),value('s'),value('l'));syncPicker(picker,false);
      }else syncPicker(picker);
    });
    picker.addEventListener('click',event=>{
      const button=event.target.closest('[data-color-reset],[data-color-swatch]');if(!button)return;
      const input=picker.querySelector('[data-color-hex]');input.value=button.dataset.colorSwatch||'#0D6EFD';input.dispatchEvent(new Event('input',{bubbles:true}));
    });
  });
  let previewFile=null, previewUrl=null;
  const release=()=>{previewUrl=null;previewFile=null;};
  document.addEventListener('input',event=>{
    const form=event.target.closest('[data-brand-form]');if(!form)return;
    const color=form.elements.header_color.value;
    if(!/^#[a-f0-9]{6}$/i.test(color))return;
    const rgb=color.slice(1).match(/../g).map(x=>{const v=parseInt(x,16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});
    const preview=form.querySelector('[data-brand-preview]');
    preview.style.background=color;
    preview.style.color=1.05/(.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]+.05)>=4.5?'#fff':'#111';
    form.querySelector('[data-brand-preview-title]').textContent=(form.elements.company_name.value.trim()?form.elements.company_name.value.trim()+' · ':'')+form.elements.app_name.value.trim();
    const file=form.elements.logo.files[0];
    if(file!==previewFile){release();if(file&&['image/png','image/jpeg','image/webp'].includes(file.type)){previewFile=file;const reader=new FileReader();reader.addEventListener('load',()=>{if(previewFile!==file)return;previewUrl=reader.result;form.dispatchEvent(new Event('input',{bubbles:true}));});reader.readAsDataURL(file);}}
    // A new upload replaces the saved logo, even when removal was also selected.
    const src=previewUrl||(!form.elements.remove_logo?.checked?form.querySelector('.logo-preview')?.getAttribute('src'):null);
    const logo=form.querySelector('[data-brand-preview-logo]');logo.hidden=!src;
    if(src)logo.setAttribute('src',src);else logo.removeAttribute('src');
  });
  document.querySelectorAll('[data-brand-form]').forEach(form=>form.dispatchEvent(new Event('input',{bubbles:true})));
  document.querySelectorAll('[data-portal-design]').forEach(panel=>{
    const form=panel.closest('form');
    const update=()=>{
      const mode=form.elements.portal_colors.value, source=form.elements.portal_logo_source.value;
      const fields=panel.querySelector('[data-portal-color-fields]');fields.hidden=mode!=='local';fields.disabled=mode!=='local';
      const src=source==='app'?panel.dataset.appLogo:panel.dataset.portalLogo;
      panel.querySelectorAll('[data-portal-logo-preview],[data-portal-header-logo]').forEach(img=>{img.hidden=!src;if(src)img.src=src;else img.removeAttribute('src');});
      panel.querySelector('[data-portal-logo-empty]').hidden=Boolean(src);
      const color=mode==='local'?form.elements.header_color.value:mode==='off'?'#0d6efd':panel.dataset.portalHeader;
      if(/^#[a-f0-9]{6}$/i.test(color)){const preview=panel.querySelector('[data-portal-preview]');preview.style.background=color;preview.style.color=contrast(color,'#ffffff')>=4.5?'#ffffff':'#111111';}
    };
    form.addEventListener('input',update);form.addEventListener('change',update);update();
  });
  window.addEventListener('pagehide',release);
}
