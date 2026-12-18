const initialized=new WeakSet();let nextId=0;
export function bindPlaceSearch(root=document,{request=globalThis.fetch,delay=350}={}) {
  root.querySelectorAll('[data-place-search]').forEach(host=>{
    if(initialized.has(host)||!request)return;
    const input=host.querySelector('[data-place-input]'),results=host.querySelector('[data-place-results]'),status=host.querySelector('[data-place-status]');
    if(!input||!results||!status)return;initialized.add(host);
    const id='place-results-'+(++nextId);results.id=id;results.setAttribute('role','listbox');results.setAttribute('aria-label','Ortsvorschläge');
    input.setAttribute('role','combobox');input.setAttribute('aria-autocomplete','list');input.setAttribute('aria-controls',id);input.setAttribute('aria-expanded','false');
    let timer,controller,sequence=0,active=-1,selecting=false,items=[];
    function close(){clearTimeout(timer);controller?.abort();sequence++;results.hidden=true;results.replaceChildren();items=[];active=-1;input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');input.removeAttribute('aria-busy');}
    function choose(index){const item=items[index];if(!item)return;input.value=item.label;close();status.textContent='Veranstaltungsort übernommen.';selecting=true;input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));selecting=false;input.focus();}
    function highlight(index){const buttons=[...results.querySelectorAll('[role="option"]')];active=index;buttons.forEach((button,i)=>button.setAttribute('aria-selected',String(i===index)));input.setAttribute('aria-activedescendant',buttons[index].id);buttons[index].scrollIntoView({block:'nearest'});}
    input.addEventListener('input',()=>{
      if(selecting)return;close();const query=input.value.trim();
      if([...query].length<3){status.textContent='Ab 3 Zeichen suchen oder einen Ort frei eingeben.';return;}
      if([...query].length>200)return;
      const token=sequence;
      timer=setTimeout(async()=>{
        const pendingController=new AbortController();controller=pendingController;const timeout=setTimeout(()=>pendingController.abort(),9000);input.setAttribute('aria-busy','true');status.textContent='Orte werden gesucht …';
        try{
          const url=new URL(host.dataset.placeEndpoint,host.ownerDocument.baseURI);if(url.origin!==location.origin)throw new Error('Ungültige Adresse der Ortssuche.');url.searchParams.set('q',query);
          const response=await request(url,{signal:pendingController.signal,credentials:'same-origin',headers:{Accept:'application/json'},cache:'no-store'});
          const payload=await response.json();
          if(token!==sequence||input.value.trim()!==query)return;
          if(!response.ok||payload.ok!==true)throw new Error(payload.message||'Ortssuche gerade nicht erreichbar.');
          if(!Array.isArray(payload.results))throw new Error('Ungültige Antwort der Ortssuche.');
          items=payload.results.slice(0,6).filter(item=>typeof item?.label==='string'&&item.label.trim()&&new TextEncoder().encode(item.label).length<=200);
          results.replaceChildren();active=-1;
          if(!items.length){status.textContent='Keine passenden Orte gefunden. Du kannst den Ort frei eingeben.';return;}
          items.forEach((item,index)=>{const button=document.createElement('button');button.type='button';button.className='list-group-item list-group-item-action';button.textContent=item.label;button.id=id+'-'+index;button.tabIndex=-1;button.setAttribute('role','option');button.setAttribute('aria-selected','false');button.addEventListener('pointerdown',event=>event.preventDefault());button.addEventListener('click',()=>choose(index));results.append(button);});
          const credit=document.createElement('div');credit.className='list-group-item text-end small py-1 text-body-secondary';const link=document.createElement('a');link.href='https://www.openstreetmap.org/copyright';link.target='_blank';link.rel='noopener noreferrer';link.textContent='© OpenStreetMap';credit.append(link);results.append(credit);
          results.hidden=false;input.setAttribute('aria-expanded','true');status.textContent=items.length+' Ortsvorschläge. Mit den Pfeiltasten auswählen und mit Enter übernehmen.';
        }catch(error){if(token===sequence){results.hidden=true;input.setAttribute('aria-expanded','false');status.textContent=error.name==='AbortError'?'Die Ortssuche hat zu lange gedauert. Du kannst den Ort frei eingeben.':(error.message||'Ortssuche gerade nicht erreichbar. Du kannst den Ort frei eingeben.');}}
        finally{clearTimeout(timeout);if(token===sequence)input.removeAttribute('aria-busy');}
      },delay);
    });
    input.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();close();status.textContent='Du kannst den Ort frei eingeben.';}
      else if(event.key==='Tab')close();
      else if(!results.hidden&&items.length){
        if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();highlight(active<0?(event.key==='ArrowDown'?0:items.length-1):(active+(event.key==='ArrowDown'?1:-1)+items.length)%items.length);}
        else if(event.key==='Enter'&&active>=0){event.preventDefault();choose(active);}
      }
    });
    host.addEventListener('focusout',event=>{if(!host.contains(event.relatedTarget))close();});
    host.ownerDocument.addEventListener('pointerdown',event=>{if(!host.contains(event.target))close();});
    input.form?.addEventListener('reset',()=>{close();status.textContent='Ab 3 Zeichen suchen oder einen Ort frei eingeben.';});
  });
}
