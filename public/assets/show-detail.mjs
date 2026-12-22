// A focus-contained, Bootstrap-styled detail layer inside the existing file reader.
export function openShowDetail(title,content,trigger,signal,kind){
 if(signal?.aborted)return;
 const dialog=document.createElement('dialog');dialog.className=kind+'-detail border rounded-4 shadow bg-body text-body p-3';dialog.setAttribute('aria-labelledby',kind+'-detail-title');
 Object.assign(dialog.style,{width:'calc(100% - 1.5rem)',maxWidth:'960px',maxHeight:'calc(100dvh - 1.5rem)',margin:'auto'});
 const header=document.createElement('div');header.className='d-flex align-items-start gap-3 mb-2';
 const heading=document.createElement('h2');heading.className='h5 mb-0 text-break flex-grow-1';heading.id=kind+'-detail-title';heading.style.minWidth='0';heading.textContent=title;
 const close=document.createElement('button');close.className='btn-close ms-auto flex-shrink-0';close.type='button';close.setAttribute('aria-label','Detailansicht schließen');header.append(heading,close);dialog.append(header,content);
 const finish=()=>{signal?.removeEventListener('abort',finish);if(dialog.open)dialog.close();dialog.remove();if(trigger?.isConnected&&!signal?.aborted)trigger.focus({preventScroll:true});};
 close.addEventListener('click',finish);dialog.addEventListener('cancel',event=>{event.preventDefault();finish();});dialog.addEventListener('keydown',event=>{if(event.key==='Escape')event.stopPropagation();});dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)finish();}});
 signal?.addEventListener('abort',finish,{once:true});(trigger?.closest('.modal-content')??document.body).append(dialog);dialog.showModal();close.focus();
}
