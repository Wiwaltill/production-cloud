import * as THREE from './vendor/three/three.module.js';
import {GLTFLoader} from './vendor/three/loaders/GLTFLoader.js';
import {TDSLoader} from './vendor/three/loaders/TDSLoader.js';
import {parseGdtf,buildGdtf} from './gdtf-loader.mjs?v=40c48a633c5f';
import {unzipSync} from './vendor/fflate/fflate.mjs?v=0.8.3';

const MAX_EXPANDED = 256 * 1024 * 1024;
export function unpackMvr(bytes, budget = {total:0,count:0}) {
  return unzipSync(bytes, {filter: file => {
    if (++budget.count > 5000 || file.originalSize > MAX_EXPANDED || (budget.total += file.originalSize) > MAX_EXPANDED) throw new Error('Das MVR-Archiv ist für die Vorschau zu groß (maximal 256 MB entpackt / 5000 Dateien).');
    if (file.name.includes('..') || /[\\:\x00]/.test(file.name) || file.name.startsWith('/')) throw new Error('Ungültiger Dateipfad im MVR-Archiv.');
    return /\.(xml|glb|gltf|bin|3ds|png|jpe?g|webp|gdtf)$/i.test(file.name);
  }});
}
export function matrixValues(text) {
  if (!text?.trim()) return null;
  const groups = [...text.matchAll(/\{([^{}]+)\}/g)];
  const values = groups.flatMap(group => group[1].split(',').map(value => Number(value.trim())));
  if (groups.length !== 4 || groups.some(group => group[1].split(',').length !== 3) || values.length !== 12 || !values.every(Number.isFinite)) throw new Error('Ungültige Transformationsmatrix im MVR.');
  return [...values.slice(0,3),0,...values.slice(3,6),0,...values.slice(6,9),0,...values.slice(9,12),1];
}
function direct(node, name) { return [...node.children].find(child => child.localName === name); }
function transform(node, group) {
  const values = matrixValues(direct(node,'Matrix')?.textContent);
  if (values) { group.matrix.fromArray(values); group.matrixAutoUpdate = false; }
}
function glbJson(bytes) {
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if (bytes.length < 20 || view.getUint32(0,true) !== 0x46546c67 || view.getUint32(4,true) !== 2 || view.getUint32(8,true) !== bytes.length || view.getUint32(16,true) !== 0x4e4f534a) throw new Error('Keine gültige GLB-2.0-Datei.');
  const size=view.getUint32(12,true);
  if(size>bytes.length-20) throw new Error('Unvollständige GLB-Datei.');
  return JSON.parse(new TextDecoder().decode(bytes.subarray(20,20+size)));
}
export async function loadModel(bytes, format) {
  const urls = new Set(), resources = new Map(), warnings = new Set();
  let root = new THREE.Group();
  const dispose = () => {
    root.traverse(object => {
      object.geometry?.dispose();
      for(const material of (Array.isArray(object.material)?object.material:[object.material]).filter(Boolean)) {
        for(const value of Object.values(material)) if(value?.isTexture) value.dispose();
        material.dispose();
      }
    });
    for(const url of urls) URL.revokeObjectURL(url);
  };
  try {
    const budget={total:0,count:0};
    const files = format==='mvr' ? unpackMvr(bytes,budget) : {};
    function resource(name,archive) {
      if(!Object.hasOwn(archive,name)) throw new Error('Referenzierte Datei fehlt im Modellarchiv: '+name);
      const data=archive[name];
      if(!resources.has(data)) {
        const type = /\.png$/i.test(name)?'image/png':/\.jpe?g$/i.test(name)?'image/jpeg':/\.webp$/i.test(name)?'image/webp':'application/octet-stream';
        const url=URL.createObjectURL(new Blob([data],{type})); resources.set(data,url);urls.add(url);
      }
      return resources.get(data);
    }
    async function geometry(data, name, archive=files) {
      const base=name.includes('/')?name.slice(0,name.lastIndexOf('/')+1):'';
      function resolve(uri) {
        if(/^[a-z][a-z0-9+.-]*:|^\/|\\/i.test(uri))throw new Error('Externe Ressourcen werden im 3D-Viewer nicht geladen.');
        const parts=base.split('/').filter(Boolean);
        for(const part of decodeURIComponent(uri).split('/')) {
          if(part==='..'){if(!parts.length)throw new Error('Ungültiger Ressourcenpfad.');parts.pop();}
          else if(part&&part!=='.')parts.push(part);
        }
        return parts.join('/');
      }
      const manager = new THREE.LoadingManager();
      manager.setURLModifier(url => {
        if(urls.has(url) || url.startsWith('blob:'+location.origin+'/')) return url;
        if(/^data:(image\/(png|jpeg|webp)|application\/(octet-stream|gltf-buffer));base64,/i.test(url)) return url;
        return resource(resolve(url),archive);
      });
      manager.onError=()=>warnings.add('Einzelne Texturen konnten nicht geladen werden.');
      const extension = name.split('.').pop().toLowerCase();
      if(extension==='3ds') return new TDSLoader(manager).parse(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
      const json=extension==='glb'?glbJson(data):JSON.parse(new TextDecoder().decode(data));
      // Reject remote URIs before any loader can issue requests.
      for(const entry of [...(json.buffers||[]),...(json.images||[])]) if(entry.uri && !entry.uri.startsWith('data:')) {
        if(format!=='mvr' || !Object.hasOwn(archive,resolve(entry.uri))) throw new Error('Der Export enthält externe oder fehlende Ressourcen. Bitte vollständig eingebettet exportieren.');
      }
      if(json.extensionsRequired?.some(name=>['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu'].includes(name))) throw new Error('Komprimierte Draco/Meshopt/KTX2-Modelle bitte ohne diese Kompression exportieren.');
      const loader = new GLTFLoader(manager);
      return (await loader.parseAsync(extension==='glb'?data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength):JSON.stringify(json),'')).scene;
    }
    if(format==='glb') { root.add(await geometry(bytes,'model.glb')); return {root,warnings,dispose}; }
    if(format!=='mvr') throw new Error('Bitte MVR oder GLB verwenden.');
    const xmlBytes=files['GeneralSceneDescription.xml'];
    if(!xmlBytes || xmlBytes.length>8*1024*1024) throw new Error('Die MVR-Szenenbeschreibung fehlt oder ist zu groß.');
    const text=new TextDecoder().decode(xmlBytes);
    if(/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('Ungültige XML-Szenenbeschreibung.');
    const xml=new DOMParser().parseFromString(text,'application/xml');
    if(xml.querySelector('parsererror') || xml.documentElement.localName!=='GeneralSceneDescription') throw new Error('Die MVR-Szenenbeschreibung ist ungültig.');
    const symbols=new Map([...xml.querySelectorAll('AUXData > Symdef')].map(node=>[node.getAttribute('uuid'),node]));
    const cache=new Map(),gdtfDescriptions=new Map(),gdtfModels=new Map();let instances=0;
    async function walk(node,parent,stack=new Set(),depth=0) {
      if(depth>64 || ++instances>20000) throw new Error('Die MVR-Szene ist zu komplex oder enthält zyklische Symbole.');
      const group=new THREE.Group();group.name=node.getAttribute('name')||node.localName;transform(node,group);parent.add(group);
      if(node.localName==='Geometry3D') {
        const name=node.getAttribute('fileName');
        if(!name || !/\.(glb|gltf|3ds)$/i.test(name)) {warnings.add('Nicht unterstützte Geometrie wurde ausgelassen.');return;}
        if(!files[name]) {warnings.add('Referenzierte Geometrie fehlt: '+name);return;}
        if(!cache.has(name)) cache.set(name,await geometry(files[name],name));
        const model=cache.get(name).clone(true);
        // MVR matrices use millimetres and Z-up; glTF models use metres and Y-up.
        if(/\.gl(?:b|tf)$/i.test(name)) {const basis=new THREE.Group();basis.rotation.x=Math.PI/2;basis.scale.setScalar(1000);basis.add(model);group.add(basis);} else group.add(model);
        return;
      }
      if(node.localName==='Symbol') {
        const id=node.getAttribute('symdef');
        if(stack.has(id)) throw new Error('Zyklische Symbolreferenz im MVR.');
        if(symbols.has(id)) {const next=new Set(stack);next.add(id);await walk(symbols.get(id),group,next,depth+1);} else warnings.add('Ein MVR-Symbol fehlt.');
        return;
      }
      if(node.localName==='Fixture' && !direct(node,'Geometries')?.querySelector('Geometry3D, Symbol')) {
        let loaded=false;
        const spec=direct(node,'GDTFSpec')?.textContent.trim(),mode=direct(node,'GDTFMode')?.textContent.trim()||'';
        if(spec){
          const name=Object.hasOwn(files,spec)?spec:spec+'.gdtf';
          try{
            if(!files[name])throw new Error('Die eingebettete GDTF-Datei fehlt.');
            if(!gdtfDescriptions.has(name)){
              try{gdtfDescriptions.set(name,parseGdtf(unpackMvr(files[name],budget)));}
              catch(error){gdtfDescriptions.set(name,error);throw error;}
            }
            const description=gdtfDescriptions.get(name);if(description instanceof Error)throw description;
            const key=JSON.stringify([name,mode]);
            if(!gdtfModels.has(key)){
              try{gdtfModels.set(key,await buildGdtf(description,mode,geometry,warnings));}
              catch(error){gdtfModels.set(key,error);throw error;}
            }
            const template=gdtfModels.get(key);if(template instanceof Error)throw template;
            const model=template.clone(true);
            model.traverse(()=>{if(++instances>20000)throw new Error('Die MVR-Szene ist zu komplex.');});
            model.scale.multiplyScalar(1000);group.add(model);loaded=true;
          }catch(error){
            if(budget.total>MAX_EXPANDED||budget.count>5000||instances>20000)throw error;
            warnings.add('GDTF „'+spec+'“: '+error.message);
          }
        }
        if(!loaded){
          const marker=new THREE.Mesh(new THREE.BoxGeometry(200,200,300),new THREE.MeshStandardMaterial({color:0xffb347,wireframe:true}));group.add(marker);
          warnings.add('Scheinwerfer ohne lesbare GDTF- oder Exportgeometrie erscheinen als orange Platzhalter.');
        }
      }
      for(const child of node.children) if(['Layer','ChildList','Geometries','GroupObject','SceneObject','Truss','Support','VideoScreen','Projector','FocusPoint','Fixture','Geometry3D','Symbol'].includes(child.localName)) await walk(child,group,stack,depth+1);
    }
    const layers=xml.querySelector('Scene > Layers');
    if(!layers) throw new Error('Das MVR enthält keine Szenenebenen.');
    await walk(layers,root);
    root.rotation.x=-Math.PI/2;root.scale.setScalar(.001);
    return {root,warnings,dispose};
  } catch(error) {dispose();throw error;}
}
