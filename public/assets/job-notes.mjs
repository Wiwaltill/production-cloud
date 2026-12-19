import {formEndpoint} from './form-tools.mjs';
import {postEdit} from './inline-edit.mjs';
export function applyNoteResult(board,result){
 if(!Number.isInteger(result.id)||result.id<1||!Number.isInteger(result.count)||result.count<0||(result.html!==null&&typeof result.html!=='string'))throw new Error('Ungültige Notizzettel-Aktualisierung.');
 let card;
 if(result.html!==null){const template=board.ownerDocument.createElement('template');template.innerHTML=result.html.trim();card=template.content.firstElementChild;if(template.content.children.length!==1||!card.matches('article[data-note-id]')||Number(card.dataset.noteId)!==result.id)throw new Error('Ungültiger Notizzettel.');}
 const list=board.querySelector('[data-notes-list]'),current=list.querySelector(`[data-note-id="${result.id}"]`);
 if(card){if(current)current.replaceWith(card);else list.append(card);}else current?.remove();
 board.querySelector('[data-notes-count]').textContent=String(result.count);board.querySelector('[data-notes-empty]').hidden=result.count>0;
}
export function bindJobNotes(doc,{send=postEdit,apply=applyNoteResult,Body=globalThis.FormData}={}){
 const queues=new WeakMap();
 doc.addEventListener('submit',event=>{
  const form=event.target;if(event.defaultPrevented||!form.matches('form[data-job-note-form]'))return;event.preventDefault();if(form.dataset.busy)return;
  const board=form.closest('[data-job-notes]'),body=new Body(form),creating=!body.get('note_id'),endpoint=formEndpoint(form),error=form.querySelector('[data-note-error]');
  const controls=[...form.querySelectorAll('input,textarea,select,button')].map(control=>[control,control.disabled]);
  form.dataset.busy='1';form.setAttribute('aria-busy','true');controls.forEach(([control])=>{control.disabled=true;});error.hidden=true;
  const work=async()=>{
   const feedback=board.querySelector('[data-notes-feedback]');feedback.hidden=false;feedback.textContent='Wird gespeichert …';
   try{const result=await send(endpoint,body);apply(board,result);feedback.textContent=result.message||'Notizzettel gespeichert.';if(creating){form.reset();form.closest('details').open=false;}}
   catch(failure){error.textContent=failure.message;error.hidden=false;feedback.textContent=failure.message;}
   finally{delete form.dataset.busy;form.removeAttribute('aria-busy');controls.forEach(([control,disabled])=>{control.disabled=disabled;});}
  };
  const queued=(queues.get(board)||Promise.resolve()).then(work,work);queues.set(board,queued);
 });
}
