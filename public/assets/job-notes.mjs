import Sortable from './vendor/sortablejs/Sortable.mjs';
import {formEndpoint} from './form-tools.mjs';
import {postEdit} from './inline-edit.mjs';
export function applyNoteResult(board,result){
 if(!Number.isInteger(result.id)||result.id<1||!Number.isInteger(result.count)||result.count<0||(result.html!==null&&typeof result.html!=='string'))throw new Error('Ungültige Notizzettel-Aktualisierung.');
 let card;
 if(result.html!==null){const template=board.ownerDocument.createElement('template');template.innerHTML=result.html.trim();card=template.content.firstElementChild;if(template.content.children.length!==1||!card.matches('article[data-note-id]')||Number(card.dataset.noteId)!==result.id)throw new Error('Ungültiger Notizzettel.');}
 const list=board.querySelector('[data-notes-list]'),current=list.querySelector(`[data-note-id="${result.id}"]`);
 if(card){if(current)current.replaceWith(card);else list.insertBefore(card,list.querySelector('[data-note-new]'));}else current?.remove();
 board.querySelector('[data-notes-count]').textContent=String(result.count);board.querySelector('[data-notes-empty]').hidden=result.count>0||board.querySelector('[data-note-new]')?.hidden===false;
}
export function bindJobNotes(doc,{send=postEdit,apply=applyNoteResult,Body=globalThis.FormData}={}){
 const states=new WeakMap(),cards=new WeakMap();let allowLeave=false;
 const text=field=>(field.innerText??field.textContent).replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ');
 const snapshot=card=>({title:text(card.querySelector('[data-note-field="title"]')).replace(/\n/g,' ').trim(),body:text(card.querySelector('[data-note-field="body"]')).trim()});
 const same=(a,b)=>a.title===b.title&&a.body===b.body;
 const cardState=card=>{if(!cards.has(card)){card.querySelectorAll('[data-note-field]').forEach(field=>{if(field.contentEditable==='inherit')field.contentEditable='true';});cards.set(card,{baseline:snapshot(card),saving:false,failed:false,color:'yellow'});}return cards.get(card);};
 const dirty=card=>!same(snapshot(card),cardState(card).baseline);
 const stateFor=board=>{if(!states.has(board))states.set(board,{pending:0,queue:Promise.resolve(),dragging:false});return states.get(board);};
 const feedback=(board,message,error=false)=>{const node=board.querySelector('[data-notes-feedback]');node.hidden=!error;node.textContent=message;const status=board.querySelector('[data-notes-status]');if(status)status.textContent=error?'':message;};
 const refresh=board=>{const state=stateFor(board);state.sortable?.option('disabled',state.pending>0);board.querySelectorAll('[data-note-drag], [data-note-color], [data-confirm]').forEach(control=>{control.disabled=state.pending>0;});};
 const enqueue=(board,work)=>{const state=stateFor(board);state.pending++;refresh(board);state.queue=state.queue.then(work,work).finally(()=>{state.pending--;refresh(board);});};
 const ids=list=>[...list.children].filter(card=>card.matches('article[data-note-id]')).map(card=>Number(card.dataset.noteId));
 const errorFor=(card,message)=>{const node=card.querySelector('[data-note-save-error]');node.hidden=!message;node.querySelector('[data-note-save-message]').textContent=message;};
 function colorCard(card,color){
  const section=card.querySelector('.job-note');for(const name of [...section.classList])if(name.startsWith('note-color-'))section.classList.remove(name);section.classList.add('note-color-'+color);
  card.querySelector('[data-note-color-chip]').className='note-color-dot note-dot-'+color;
  card.querySelectorAll('[data-note-color]').forEach(dot=>dot.setAttribute('aria-pressed',String(dot.value===color)));
 }
 function saveCard(card,retry=false){
  if(!card.isConnected)return;const state=cardState(card),board=card.closest('[data-job-notes]'),value=snapshot(card);
  if(state.confirming||card.querySelector('form[data-job-note-form][data-busy]')||state.saving||(!retry&&state.failed)||!dirty(card))return;
  if(card.hasAttribute('data-note-new')&&!value.title&&!value.body)return;
  if(!value.body){state.failed=true;errorFor(card,'Bitte einen Notiztext eingeben. Dein Entwurf bleibt erhalten.');return;}
  const form=card.querySelector('[data-note-save-form]');
  if(!form.elements.note_create_key.value)form.elements.note_create_key.value=[...globalThis.crypto.getRandomValues(new Uint8Array(16))].map(byte=>byte.toString(16).padStart(2,'0')).join('');
  state.saving=true;card.setAttribute('aria-busy','true');errorFor(card,'');
  enqueue(board,async()=>{
   let success=false;
   try{
    const sent=snapshot(card),body=new Body(form),creating=!Number(body.get('note_id'));
    body.set('note_title',sent.title);body.set('note_body',sent.body);if(creating)body.set('note_color',state.color);
    const result=await send(formEndpoint(form),body),note=result.note;
    if(!note||!Number.isInteger(note.id)||note.id<1||result.id!==note.id||(!creating&&note.id!==Number(card.dataset.noteId))||!Number.isInteger(note.revision)||note.revision<1||typeof note.title!=='string'||typeof note.body!=='string'||!Number.isInteger(result.count)||result.count<1)throw new Error('Speicherbestätigung ungültig. Dein Entwurf bleibt erhalten.');
    // Never replace editable DOM: users may have returned and typed while this request was running.
    if(creating){
     card.removeAttribute('data-note-new');card.classList.remove('d-print-none');card.dataset.noteId=String(note.id);
     card.querySelectorAll('[data-note-saved-only]').forEach(control=>{control.hidden=false;});card.querySelector('[data-note-discard]').hidden=true;
     const blank=stateFor(board).template.cloneNode(true);board.querySelector('[data-notes-list]').append(blank);cardState(blank);
     board.querySelector('[data-note-open="new"]').setAttribute('aria-expanded','false');
    }
    card.querySelectorAll('input[name="note_id"]').forEach(input=>{input.value=String(note.id);});
    card.querySelectorAll('input[name="revision"]').forEach(input=>{input.value=String(note.revision);});
    state.baseline={title:note.title,body:note.body};state.failed=false;success=true;
    board.querySelector('[data-notes-count]').textContent=String(result.count);board.querySelector('[data-notes-empty]').hidden=true;feedback(board,'Notizzettel gespeichert.');
   }catch(error){state.failed=true;errorFor(card,error.message);}
   finally{state.saving=false;card.removeAttribute('aria-busy');}
   if(success&&dirty(card)&&!card.contains(doc.activeElement))saveCard(card);
  });
 }
 function saveOrder(board,order,previous){
  if(order.join(',')===previous.join(','))return;
  const form=board.querySelector('[data-note-order-form]'),body=new Body(form),list=board.querySelector('[data-notes-list]');
  order.forEach(id=>body.append('note_order[]',String(id)));previous.forEach(id=>body.append('previous_order[]',String(id)));
  enqueue(board,async()=>{
   try{const result=await send(formEndpoint(form),body);if(!Array.isArray(result.order)||result.order.join(',')!==order.join(','))throw new Error('Die Reihenfolge konnte nicht bestätigt werden.');feedback(board,result.message||'Reihenfolge gespeichert.');}
   catch(error){for(const id of previous){const card=list.querySelector(`[data-note-id="${id}"]`);if(card)list.insertBefore(card,list.querySelector('[data-note-new]'));}feedback(board,error.message,true);}
  });
 }
 doc.querySelectorAll('[data-job-notes]').forEach(board=>{
  if(!board.querySelector('[data-note-order-form]'))return;
  board.querySelectorAll('[data-note-card]').forEach(card=>cardState(card));
  const list=board.querySelector('[data-notes-list]'),state=stateFor(board);state.template=board.querySelector('[data-note-new]').cloneNode(true);
  state.sortable=new Sortable(list,{draggable:'article[data-note-id]',handle:'[data-note-drag]',dataIdAttr:'data-note-id',animation:150,forceFallback:true,fallbackOnBody:true,fallbackTolerance:4,ghostClass:'note-sort-ghost',fallbackClass:'note-sort-fallback',scroll:true,scrollSensitivity:60,scrollSpeed:12,
   onChoose(){state.previous=ids(list);},onStart(){state.dragging=true;},onEnd(){state.dragging=false;saveOrder(board,ids(list),state.previous||ids(list));}
  });
 });
 doc.addEventListener('input',event=>{const field=event.target.closest('[data-note-field]');if(field)cardState(field.closest('[data-note-card]')).failed=false;});
 // Safari may leave the editor focused when tapping a non-focusable area outside it.
 doc.addEventListener('pointerdown',event=>{
  const card=doc.activeElement?.closest('[data-note-card]');
  if(card?.querySelector('[data-note-save-form]')&&!card.contains(event.target))setTimeout(()=>saveCard(card),0);
 });
 doc.addEventListener('focusout',event=>{
  const card=event.target.closest('[data-note-card]');if(!card?.querySelector('[data-note-save-form]'))return;
  setTimeout(()=>{if(!card.contains(doc.activeElement))saveCard(card);},0);
 });
 // Plain text only, including browsers that do not implement contenteditable=plaintext-only.
 doc.addEventListener('paste',event=>{
  const field=event.target.closest('[data-note-field]');if(!field||!event.clipboardData)return;event.preventDefault();
  let value=event.clipboardData.getData('text/plain');if(field.dataset.noteField==='title')value=value.replace(/[\r\n]+/g,' ');
  const selection=doc.getSelection();if(!selection?.rangeCount)return;const range=selection.getRangeAt(0);if(!field.contains(range.commonAncestorContainer))return;
  range.deleteContents();const node=doc.createTextNode(value);range.insertNode(node);range.setStartAfter(node);range.collapse(true);selection.removeAllRanges();selection.addRange(range);field.dispatchEvent(new Event('input',{bubbles:true}));
 });
 doc.addEventListener('drop',event=>{if(event.target.closest('[data-note-field]')){event.preventDefault();event.stopPropagation();}});
 function newCard(board){
  const draft=board.querySelector('[data-note-new]');draft.hidden=false;board.querySelector('[data-note-open="new"]').setAttribute('aria-expanded','true');board.querySelector('[data-notes-empty]').hidden=true;
  draft.scrollIntoView({block:'nearest',behavior:'instant'});draft.querySelector('[data-note-field="title"]').focus();
 }
 doc.addEventListener('click',event=>{
  if(event.defaultPrevented)return;
  const open=event.target.closest('[data-note-open="new"]');if(open){newCard(open.closest('[data-job-notes]'));return;}
  const retry=event.target.closest('[data-note-retry]');if(retry){saveCard(retry.closest('[data-note-card]'),true);return;}
  const discard=event.target.closest('[data-note-discard]');if(discard){
   const card=discard.closest('[data-note-card]'),state=cardState(card);if(state.saving)return;
   card.querySelectorAll('[data-note-field]').forEach(field=>{field.textContent='';});card.querySelector('[data-note-save-form]').reset();state.baseline=snapshot(card);state.failed=false;state.color='yellow';colorCard(card,'yellow');errorFor(card,'');card.hidden=true;
   const board=card.closest('[data-job-notes]');board.querySelector('[data-note-open="new"]').setAttribute('aria-expanded','false');board.querySelector('[data-note-open="new"]').focus({preventScroll:true});board.querySelector('[data-notes-empty]').hidden=Number(board.querySelector('[data-notes-count]').textContent)>0;
  }
 });
 doc.addEventListener('keydown',event=>{
  const field=event.target.closest('[data-note-field]');if(field&&event.key==='Enter'&&!event.isComposing&&(field.dataset.noteField==='title'||event.ctrlKey||event.metaKey)){
   event.preventDefault();if(field.dataset.noteField==='title'&&!event.ctrlKey&&!event.metaKey)field.closest('[data-note-card]').querySelector('[data-note-field="body"]').focus();else{field.blur();saveCard(field.closest('[data-note-card]'),true);}return;
  }
  const handle=event.target.closest('[data-note-drag]');if(!handle||handle.disabled||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
  const board=handle.closest('[data-job-notes]'),state=stateFor(board);if(!state.sortable||state.pending||state.dragging)return;
  event.preventDefault();const list=board.querySelector('[data-notes-list]'),previous=ids(list),card=handle.closest('article[data-note-id]'),items=[...list.children].filter(card=>card.matches('article[data-note-id]')),index=items.indexOf(card),delta=['ArrowUp','ArrowLeft'].includes(event.key)?-1:1,sibling=items[index+delta];if(!sibling)return;
  list.insertBefore(card,delta>0?sibling.nextSibling:sibling);handle.focus({preventScroll:true});card.scrollIntoView({block:'nearest',behavior:'instant'});saveOrder(board,ids(list),previous);
 });
 doc.addEventListener('submit',event=>{
  const form=event.target;if(event.defaultPrevented)return;
  if(form.matches('[data-note-color-form]')){
   event.preventDefault();const button=event.submitter,card=form.closest('[data-note-card]'),board=form.closest('[data-job-notes]'),state=stateFor(board);
   if(!button||state.pending||state.dragging||button.getAttribute('aria-pressed')==='true')return;const color=button.value;
   if(card.hasAttribute('data-note-new')){cardState(card).color=color;colorCard(card,color);globalThis.bootstrap?.Dropdown.getInstance(card.querySelector('[data-note-palette]'))?.hide();return;}
   const body=new Body(form),id=Number(body.get('note_id'));body.set('note_color',color);
   enqueue(board,async()=>{try{const result=await send(formEndpoint(form),body);if(result.id!==id||result.color!==color||!['yellow','blue','green','red','purple','gray'].includes(color))throw new Error('Die Farbe konnte nicht bestätigt werden.');colorCard(card,color);globalThis.bootstrap?.Dropdown.getInstance(card.querySelector('[data-note-palette]'))?.hide();feedback(board,'Farbe gespeichert.');}catch(error){feedback(board,error.message,true);}});return;
  }
  if(!form.matches('form[data-job-note-form]'))return;event.preventDefault();if(form.dataset.busy)return;
  const board=form.closest('[data-job-notes]'),body=new Body(form),controls=[...form.querySelectorAll('button')],error=form.querySelector('[data-note-error]');form.dataset.busy='1';controls.forEach(control=>{control.disabled=true;});error.hidden=true;
  enqueue(board,async()=>{try{apply(board,await send(formEndpoint(form),body));feedback(board,'Notizzettel gelöscht.');}catch(failure){error.textContent=failure.message;error.hidden=false;}finally{delete form.dataset.busy;controls.forEach(control=>{control.disabled=false;});}});
 });
 const editableCards=()=>[...doc.querySelectorAll('[data-note-card]')].filter(card=>card.querySelector('[data-note-save-form]'));
 const hasUnsavedChanges=()=>editableCards().some(card=>cardState(card).saving||dirty(card));
 const waitForSaves=async()=>{while([...doc.querySelectorAll('[data-job-notes]')].some(board=>stateFor(board).pending))await Promise.all([...doc.querySelectorAll('[data-job-notes]')].map(board=>stateFor(board).queue));};
 doc.defaultView.addEventListener('beforeunload',event=>{
  if(!allowLeave&&hasUnsavedChanges()){event.preventDefault();event.returnValue='';}
 });
 return {hasUnsavedChanges,waitForSaves,cancelNavigation:()=>{allowLeave=false;},flush:async()=>{editableCards().forEach(card=>saveCard(card));await waitForSaves();},allowNavigation:()=>{allowLeave=true;doc.defaultView.setTimeout(()=>{allowLeave=false;},1000);},setConfirming:(button,active)=>{const card=button?.closest('[data-note-card]');if(card)cardState(card).confirming=active;}};
}
