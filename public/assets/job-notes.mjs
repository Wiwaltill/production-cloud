import Sortable from './vendor/sortablejs/Sortable.mjs';
import {formEndpoint} from './form-tools.mjs';
import {postEdit} from './inline-edit.mjs';
export function applyNoteResult(board,result){
 if(!Number.isInteger(result.id)||result.id<1||!Number.isInteger(result.count)||result.count<0||(result.html!==null&&typeof result.html!=='string'))throw new Error('Ungültige Notizzettel-Aktualisierung.');
 let card;
 if(result.html!==null){const template=board.ownerDocument.createElement('template');template.innerHTML=result.html.trim();card=template.content.firstElementChild;if(template.content.children.length!==1||!card.matches('article[data-note-id]')||Number(card.dataset.noteId)!==result.id)throw new Error('Ungültiger Notizzettel.');}
 const list=board.querySelector('[data-notes-list]'),current=list.querySelector(`[data-note-id="${result.id}"]`);
 if(card){if(current)current.replaceWith(card);else list.insertBefore(card,list.querySelector('[data-note-new]'));}else current?.remove();
 board.querySelector('[data-notes-count]').textContent=String(result.count);board.querySelector('[data-notes-empty]').hidden=result.count>0;
}
export function bindJobNotes(doc,{send=postEdit,apply=applyNoteResult,Body=globalThis.FormData}={}){
 const states=new WeakMap();
 const stateFor=board=>{if(!states.has(board))states.set(board,{pending:0,queue:Promise.resolve(),dragging:false});return states.get(board);};
 const feedback=(board,message,error=false)=>{const node=board.querySelector('[data-notes-feedback]');node.hidden=!error;node.textContent=message;const status=board.querySelector('[data-notes-status]');if(status)status.textContent=error?'':message;};
 const refresh=board=>{const state=stateFor(board);state.sortable?.option('disabled',state.pending>0);board.querySelectorAll('[data-note-drag], [data-note-color]').forEach(handle=>{handle.disabled=state.pending>0;});};
 const enqueue=(board,work)=>{const state=stateFor(board);state.pending++;refresh(board);state.queue=state.queue.then(work,work).finally(()=>{state.pending--;refresh(board);});};
 const ids=list=>[...list.children].filter(card=>card.matches('article[data-note-id]')).map(card=>Number(card.dataset.noteId));
 function saveOrder(board,order,previous){
  if(order.join(',')===previous.join(','))return;
  const form=board.querySelector('[data-note-order-form]'),body=new Body(form),list=board.querySelector('[data-notes-list]');
  order.forEach(id=>body.append('note_order[]',String(id)));previous.forEach(id=>body.append('previous_order[]',String(id)));
  enqueue(board,async()=>{
   feedback(board,'Reihenfolge wird gespeichert …');
   try{const result=await send(formEndpoint(form),body);if(!Array.isArray(result.order)||result.order.join(',')!==order.join(','))throw new Error('Die Reihenfolge konnte nicht bestätigt werden.');feedback(board,result.message||'Reihenfolge gespeichert.');}
   catch(error){for(const id of previous){const card=list.querySelector(`[data-note-id="${id}"]`);if(card)list.append(card);}feedback(board,error.message,true);}
  });
 }
 doc.querySelectorAll('[data-job-notes]').forEach(board=>{
  if(!board.querySelector('[data-note-order-form]'))return;
  const list=board.querySelector('[data-notes-list]'),state=stateFor(board);
  state.sortable=new Sortable(list,{draggable:'article[data-note-id]',handle:'[data-note-drag]',dataIdAttr:'data-note-id',animation:150,forceFallback:true,fallbackOnBody:true,fallbackTolerance:4,ghostClass:'note-sort-ghost',fallbackClass:'note-sort-fallback',scroll:true,scrollSensitivity:60,scrollSpeed:12,
   onChoose(){state.previous=ids(list);},onStart(){state.dragging=true;},onEnd(){state.dragging=false;saveOrder(board,ids(list),state.previous||ids(list));}
  });
 });
 doc.addEventListener('submit',event=>{
  const form=event.target;if(event.defaultPrevented||!form.matches('form[data-note-color-form]'))return;event.preventDefault();
  const button=event.submitter,board=form.closest('[data-job-notes]'),state=stateFor(board);
  if(!button||state.pending||state.dragging||button.getAttribute('aria-pressed')==='true')return;
  const body=new Body(form),id=Number(body.get('note_id')),color=button.value;body.set('note_color',color);
  enqueue(board,async()=>{
   feedback(board,'Farbe wird gespeichert …');
   try{
    const result=await send(formEndpoint(form),body);
    if(result.id!==id||result.color!==color||!['yellow','blue','green','red','purple','gray'].includes(result.color))throw new Error('Die Farbe konnte nicht bestätigt werden.');
    const card=board.querySelector(`article[data-note-id="${id}"]`);if(!card)throw new Error('Notizzettel nicht mehr vorhanden.');
    const section=card.querySelector('.job-note');for(const name of [...section.classList])if(name.startsWith('note-color-'))section.classList.remove(name);section.classList.add('note-color-'+color);
    const chip=card.querySelector('[data-note-color-chip]');if(chip)chip.className='note-color-dot note-dot-'+color;
    const palette=card.querySelector('[data-note-palette]');if(palette)globalThis.bootstrap?.Dropdown.getInstance(palette)?.hide();
    card.querySelectorAll('[data-note-color]').forEach(dot=>dot.setAttribute('aria-pressed',String(dot.value===color)));
    feedback(board,result.message||'Farbe gespeichert.');
   }catch(error){feedback(board,error.message,true);}
  });
 });
 function fitText(field){
  if(!field)return;field.style.height='auto';field.style.height=(field.scrollHeight+field.offsetHeight-field.clientHeight)+'px';
 }
 doc.addEventListener('input',event=>{if(event.target.matches('[data-note-autogrow]'))fitText(event.target);});
 function editCard(card,editing){
  const editor=card.querySelector('[data-note-editor]');if(editor.querySelector('form').dataset.busy)return;
  editor.hidden=!editing;card.querySelector('[data-note-display]').hidden=editing;const title=card.querySelector('[data-note-title]');if(title)title.hidden=editing;
  const button=card.querySelector('[data-note-edit]');button.setAttribute('aria-expanded',String(editing));
  if(editing){fitText(editor.querySelector('[data-note-autogrow]'));editor.querySelector('[name="note_body"]').focus();}else button.focus({preventScroll:true});
 }
 function newCard(board,visible){
  const draft=board.querySelector('[data-note-new]');if(draft.querySelector('form').dataset.busy)return;
  draft.hidden=!visible;board.querySelector('[data-note-open="new"]').setAttribute('aria-expanded',String(visible));
  board.querySelector('[data-notes-empty]').hidden=visible||Number(board.querySelector('[data-notes-count]').textContent)>0;
  if(visible){fitText(draft.querySelector('[data-note-autogrow]'));draft.scrollIntoView({block:'nearest',behavior:'instant'});draft.querySelector('[name="note_body"]').focus();}
  else board.querySelector('[data-note-open="new"]').focus({preventScroll:true});
 }
 doc.addEventListener('click',event=>{
  const edit=event.target.closest('[data-note-edit]'),cancel=event.target.closest('[data-note-cancel]');
  if(edit||cancel){const card=(edit||cancel).closest('article');editCard(card,Boolean(edit)&&card.querySelector('[data-note-editor]').hidden);return;}
  const open=event.target.closest('[data-note-open="new"]'),close=event.target.closest('[data-note-new-cancel]');
  if(open||close)newCard((open||close).closest('[data-job-notes]'),Boolean(open));
 });
 doc.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&event.target.closest('[data-note-new]')){event.preventDefault();newCard(event.target.closest('[data-job-notes]'),false);return;}
  if(event.key==='Escape'&&event.target.closest('[data-note-editor]')){event.preventDefault();editCard(event.target.closest('article'),false);}
 });
 doc.addEventListener('keydown',event=>{
  const handle=event.target.closest('[data-note-drag]');if(!handle||handle.disabled||!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(event.key))return;
  const board=handle.closest('[data-job-notes]'),state=stateFor(board);if(!state.sortable||state.pending||state.dragging)return;
  event.preventDefault();const list=board.querySelector('[data-notes-list]'),previous=ids(list),card=handle.closest('article[data-note-id]'),cards=[...list.children].filter(card=>card.matches('article[data-note-id]')),index=cards.indexOf(card),delta=['ArrowUp','ArrowLeft'].includes(event.key)?-1:1,sibling=cards[index+delta];if(!sibling)return;
  list.insertBefore(card,delta>0?sibling.nextSibling:sibling);handle.focus({preventScroll:true});card.scrollIntoView({block:'nearest',behavior:'instant'});saveOrder(board,ids(list),previous);
 });
 doc.addEventListener('submit',event=>{
  const form=event.target;if(event.defaultPrevented||!form.matches('form[data-job-note-form]'))return;event.preventDefault();if(form.dataset.busy)return;
  const board=form.closest('[data-job-notes]');if(stateFor(board).dragging){feedback(board,'Bitte das Verschieben zuerst abschließen.');return;}const body=new Body(form),creating=!body.get('note_id'),endpoint=formEndpoint(form),error=form.querySelector('[data-note-error]');
  const controls=[...form.querySelectorAll('input,textarea,select,button')].map(control=>[control,control.disabled]);
  form.dataset.busy='1';form.setAttribute('aria-busy','true');controls.forEach(([control])=>{control.disabled=true;});error.hidden=true;
  const work=async()=>{
   feedback(board,'Wird gespeichert …');
   try{const result=await send(endpoint,body);apply(board,result);if(form.closest('[data-note-editor]'))board.querySelector(`article[data-note-id="${Number(body.get('note_id'))}"] [data-note-edit]`)?.focus({preventScroll:true});feedback(board,result.message||'Notizzettel gespeichert.');if(creating){form.reset();form.closest('[data-note-new]').hidden=true;board.querySelector('[data-note-open="new"]').setAttribute('aria-expanded','false');board.querySelector('[data-note-open="new"]').focus({preventScroll:true});}}
   catch(failure){error.textContent=failure.message;error.hidden=false;feedback(board,failure.message,true);}
   finally{delete form.dataset.busy;form.removeAttribute('aria-busy');controls.forEach(([control,disabled])=>{control.disabled=disabled;});}
  };
  enqueue(board,work);
 });
}
