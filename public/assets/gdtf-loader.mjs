import * as THREE from './vendor/three/three.module.js';

const geometryTypes=new Set(['Geometry','Axis','FilterBeam','FilterColor','FilterGobo','FilterShaper','Beam','MediaServerLayer','MediaServerCamera','MediaServerMaster','Display','Laser','GeometryReference','WiringObject','Inventory','Structure','Support','Magnet']);
const direct=(node,name)=>[...node.children].find(child=>child.localName===name);
export function gdtfMatrix(text) {
  if(!text?.trim())return new THREE.Matrix4();
  const rows=[...text.matchAll(/\{([^{}]+)\}/g)].map(row=>row[1].split(',').map(value=>value.trim()===''?NaN:Number(value.trim())));
  if(rows.length!==4||rows.some(row=>row.length!==4||!row.every(Number.isFinite)))throw new Error('Ungültige GDTF-Positionsmatrix.');
  const values=rows.flat();
  if(values[12]!==0||values[13]!==0||values[14]!==0||values[15]!==1)throw new Error('Ungültige affine GDTF-Positionsmatrix.');
  // GDTF stores rows, unlike the MVR 4x3 representation. Translation is in column 4.
  return new THREE.Matrix4().set(...values);
}
export function gdtfModelPaths(file) {
  if(!file || /[\\/:\x00]/.test(file)||file.includes('..'))return [];
  const base=file.replace(/\.(glb|gltf|3ds)$/i,'');
  return ['gltf','gltf_low','gltf_high'].flatMap(dir=>[`models/${dir}/${base}.glb`,`models/${dir}/${base}.gltf`]).concat(['3ds','3ds_low','3ds_high'].map(dir=>`models/${dir}/${base}.3ds`));
}
export function parseGdtf(files) {
  const bytes=files['description.xml'];
  if(!bytes||bytes.length>8*1024*1024)throw new Error('Die GDTF-Beschreibung fehlt oder ist zu groß.');
  const text=new TextDecoder().decode(bytes);
  if(/<!DOCTYPE|<!ENTITY/i.test(text))throw new Error('Ungültige GDTF-Beschreibung.');
  const xml=new DOMParser().parseFromString(text,'application/xml');
  const fixture=direct(xml.documentElement,'FixtureType');
  if(xml.querySelector('parsererror')||xml.documentElement.localName!=='GDTF'||!fixture)throw new Error('Die GDTF-Beschreibung ist ungültig.');
  return {files,fixture,models:new Map([...(direct(fixture,'Models')?.children||[])].filter(node=>node.localName==='Model').map(node=>[node.getAttribute('Name'),node])),geometries:direct(fixture,'Geometries'),cache:new Map()};
}
// Returns a Z-up, metre-based static fixture. MVR placement is applied by the caller.
export async function buildGdtf(description, modeName, loadGeometry, warnings) {
  const {files,fixture,models,geometries,cache}=description;
  const result=new THREE.Group();result.name='GDTF: '+(fixture.getAttribute('Name')||'Scheinwerfer');
  const roots=[...(geometries?.children||[])].filter(node=>geometryTypes.has(node.localName));
  const modes=[...(direct(fixture,'DMXModes')?.children||[])];
  let mode=modes.find(node=>node.getAttribute('Name')===modeName);
  if(!mode){mode=modes[0];if(modeName)warnings.add('Ein GDTF-DMX-Modus fehlt; die Standardgeometrie wird angezeigt.');}
  const geometryName=mode?.getAttribute('Geometry');
  const root=roots.find(node=>node.getAttribute('Name')===geometryName)||(geometryName?null:roots[0]);
  if(!root)throw new Error('Die Geometrie des GDTF-DMX-Modus fehlt.');
  const dimensions=model=>['Length','Width','Height'].map(name=>{const value=Number(model.getAttribute(name)||0);if(!Number.isFinite(value)||value<0||value>10000)throw new Error('Ungültige GDTF-Modellabmessungen.');return value;});
  async function modelObject(name){
    if(cache.has(name))return cache.get(name).clone(true);
    const model=models.get(name);if(!model)throw new Error('Ein referenziertes GDTF-Modell fehlt.');
    const size=dimensions(model),file=gdtfModelPaths(model.getAttribute('File')).find(path=>Object.hasOwn(files,path));
    let object;
    if(file){
      object=new THREE.Group();const mesh=await loadGeometry(files[file],file,files);
      // GLB is Y-up; the GDTF geometry tree and dimensions are Z-up.
      if(/\.gl(?:b|tf)$/i.test(file)){const basis=new THREE.Group();basis.rotation.x=Math.PI/2;basis.add(mesh);object.add(basis);}else object.add(mesh);
      const extent=new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
      for(const [index,axis] of ['x','y','z'].entries())if(size[index]>0&&extent[axis]>1e-9)object.scale[axis]=size[index]/extent[axis];
    }else{
      const type=model.getAttribute('PrimitiveType')||'Undefined';let shape;
      if(type==='Cube')shape=new THREE.BoxGeometry(1,1,1);
      else if(type==='Cylinder'){shape=new THREE.CylinderGeometry(.5,.5,1,24);shape.rotateX(Math.PI/2);}
      else if(type==='Sphere')shape=new THREE.SphereGeometry(.5,24,16);
      else if(size.every(value=>value>0)){shape=new THREE.BoxGeometry(1,1,1);warnings.add('Einzelne GDTF-Bauteile ohne lesbares Modell werden als maßstäbliche Ersatzkörper angezeigt.');}
      else throw new Error('Ein GDTF-Bauteil enthält kein darstellbares Modell.');
      object=new THREE.Mesh(shape,new THREE.MeshStandardMaterial({color:type==='Undefined'?0xffb347:0x555b65,roughness:.65}));
      object.scale.set(...size.map(value=>value||.001));
    }
    object.name=name;cache.set(name,object);return object.clone(true);
  }
  let count=0;
  async function walk(node,parent,stack=new Set(),depth=0,override=null,skipPosition=false){
    if(depth>64||++count>10000)throw new Error('Die GDTF-Geometrie ist zu komplex.');
    if(stack.has(node))throw new Error('Zyklische GDTF-Geometriereferenz.');
    const next=new Set(stack);next.add(node);
    const group=new THREE.Group();group.name=node.getAttribute('Name')||node.localName;
    if(!skipPosition){group.matrix.copy(gdtfMatrix(node.getAttribute('Position')));group.matrixAutoUpdate=false;}parent.add(group);
    if(node.localName==='GeometryReference'){
      const reference=roots.find(root=>root.getAttribute('Name')===node.getAttribute('Geometry'));
      if(!reference)throw new Error('Eine GDTF-Geometriereferenz fehlt.');
      await walk(reference,group,next,depth+1,node.getAttribute('Model')||null,true);return;
    }
    const model=override||node.getAttribute('Model');
    if(model){try{group.add(await modelObject(model));}catch(error){warnings.add(error.message);}}
    for(const child of node.children)if(geometryTypes.has(child.localName))await walk(child,group,next,depth+1);
  }
  try{await walk(root,result);let meshes=0;result.traverse(node=>{if(node.isMesh)meshes++;});if(!meshes)throw new Error('Die GDTF-Datei enthält keine lesbare 3D-Geometrie.');return result;}
  catch(error){result.traverse(node=>{node.geometry?.dispose();for(const mat of (Array.isArray(node.material)?node.material:[node.material]).filter(Boolean))mat.dispose();});throw error;}
}
