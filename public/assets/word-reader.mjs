import {officeArchive,officeXml} from './office-files.mjs?v=6008f81b6639';
const children=node=>[...node.children];
const direct=(node,name)=>children(node).find(child=>child.localName===name);
const attr=(node,name)=>node?.getAttributeNS('http://schemas.openxmlformats.org/wordprocessingml/2006/main',name)||node?.getAttribute('w:'+name)||node?.getAttribute(name)||'';
export function renderWord(bytes,container,{thumbnail=false}={}){
  const files=officeArchive(bytes,true,!thumbnail,thumbnail?24*1024*1024:128*1024*1024),xml=officeXml(files['word/document.xml'],'document'),urls=[];let nodes=0;
  const relationships=new Map();
  if(files['word/_rels/document.xml.rels'])for(const node of officeXml(files['word/_rels/document.xml.rels'],'Relationships').documentElement.children)relationships.set(node.getAttribute('Id'),{target:node.getAttribute('Target'),external:node.getAttribute('TargetMode')==='External'});
  const article=document.createElement('article');article.className='word-reading-page';
  const warnings=new Set(['Leseansicht: Seitenumbrüche und komplexe Word-Layouts können vom Original abweichen.']);
  function image(node){
    if(thumbnail)return;
    const id=node.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','embed');const relation=relationships.get(id);
    if(!relation||relation.external)return;
    const target=relation.target?.replace(/^\.\//,'');if(!target||target.includes('..')||/^[a-z]+:|^\/|\\/i.test(target))return;
    const data=files['word/'+target];if(!data)return;
    const mime=data[0]===137&&data[1]===80&&data[2]===78?'image/png':data[0]===255&&data[1]===216?'image/jpeg':new TextDecoder().decode(data.subarray(0,6)).startsWith('GIF8')?'image/gif':new TextDecoder().decode(data.subarray(0,4))==='RIFF'&&new TextDecoder().decode(data.subarray(8,12))==='WEBP'?'image/webp':null;
    if(!mime){warnings.add('Einzelne Bilder in nicht unterstützten Formaten wurden ausgelassen.');return;}
    const url=URL.createObjectURL(new Blob([data],{type:mime}));urls.push(url);const img=document.createElement('img');img.src=url;img.alt='Eingebettetes Dokumentbild';img.loading='lazy';article.dataset.images='true';return img;
  }
  function append(node,parent,depth=0){
    if(thumbnail&&nodes>=1500)return;
    if(++nodes>50000||depth>64)throw new Error('Das Word-Dokument ist für die Vorschau zu komplex.');
    const name=node.localName;
    if(name==='t'){parent.append(document.createTextNode(node.textContent));return;}
    if(name==='tab'){parent.append(document.createTextNode('\t'));return;}
    if(name==='br'||name==='cr'){parent.append(document.createElement('br'));return;}
    if(name==='blip'){const img=image(node);if(img)parent.append(img);return;}
    if(['pPr','rPr','tblPr','trPr','tcPr','sectPr','del','instrText','object','altChunk'].includes(name))return;
    if(name==='p'){
      const props=direct(node,'pPr'),style=attr(props&&direct(props,'pStyle'),'val');const level=/^(heading|überschrift)([1-6])$/i.exec(style);const element=document.createElement(level?'h'+level[2]:'p');
      if(props&&direct(props,'numPr'))element.append(document.createTextNode('• '));
      if(props&&attr(direct(props,'jc'),'val')==='center')element.classList.add('text-center');
      parent.append(element);for(const child of children(node))append(child,element,depth+1);return;
    }
    if(name==='r'){
      let element=parent;const props=direct(node,'rPr');
      for(const [property,tag] of [['b','strong'],['i','em'],['u','u']]){const value=props&&direct(props,property);if(value&&!['0','false','none'].includes(attr(value,'val'))){const next=document.createElement(tag);element.append(next);element=next;}}
      for(const child of children(node))append(child,element,depth+1);return;
    }
    if(['tbl','tr','tc'].includes(name)){
      const element=document.createElement({tbl:'table',tr:'tr',tc:'td'}[name]);if(name==='tbl')element.className='table table-bordered';
      if(name==='tc'){const span=Number(attr(direct(node,'tcPr')&&direct(direct(node,'tcPr'),'gridSpan'),'val'));if(span>1&&span<=100)element.colSpan=span;}
      parent.append(element);for(const child of children(node))append(child,element,depth+1);return;
    }
    for(const child of children(node))append(child,parent,depth+1);
  }
  try{append(xml.documentElement,article);container.replaceChildren(article);return {warnings:[...warnings],dispose(){urls.forEach(url=>URL.revokeObjectURL(url));container.replaceChildren();}};}
  catch(error){urls.forEach(url=>URL.revokeObjectURL(url));throw error;}
}
