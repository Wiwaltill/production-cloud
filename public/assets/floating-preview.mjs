export const previewIcon=name=>`<span class="pc-symbol bi bi-${name}" aria-hidden="true"></span>`;
export const previewClose=(label='Schließen',attributes='')=>`<button type="button" class="reading-close btn border bg-body shadow rounded-circle" data-bs-dismiss="modal" aria-label="${label}" ${attributes}><span class="btn-close" aria-hidden="true"></span></button>`;
export function observePreviewDock(modal,stage,onLayout=()=>{}){
 const dock=modal.querySelector('.reading-dock');
 const update=()=>{
  const bottom=parseFloat(getComputedStyle(dock).bottom)||16;
  const padding=Math.ceil(dock.getBoundingClientRect().height+bottom+8)+'px';
  if(stage.style.getPropertyValue('padding-bottom')!==padding){stage.style.setProperty('padding-bottom',padding,'important');requestAnimationFrame(onLayout);}
 };
 const observer=new ResizeObserver(update);observer.observe(dock);observer.observe(modal.querySelector('.modal-content'));
 const styles=new MutationObserver(update);styles.observe(dock,{attributes:true,attributeFilter:['style']});
 return ()=>{observer.disconnect();styles.disconnect();};
}
