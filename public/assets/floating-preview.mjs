export const previewIcon=name=>`<span class="pc-symbol bi bi-${name}" aria-hidden="true"></span>`;
export const previewClose=(label='Schließen',attributes='')=>`<button type="button" class="reading-close btn border bg-body shadow rounded-circle" data-bs-dismiss="modal" aria-label="${label}" ${attributes}><span class="btn-close" aria-hidden="true"></span></button>`;
export function observePreviewDock(modal,stage,onLayout=()=>{}){
 const dock=modal.querySelector('.reading-dock');
 const observer=new ResizeObserver(()=>{
  const padding=(dock.offsetHeight+24)+'px';
  if(stage.style.getPropertyValue('padding-bottom')!==padding){stage.style.setProperty('padding-bottom',padding,'important');requestAnimationFrame(onLayout);}
 });
 observer.observe(dock);return ()=>observer.disconnect();
}
