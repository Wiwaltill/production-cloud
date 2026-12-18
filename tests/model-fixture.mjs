// A tiny original triangle, no third-party model or instance data.
export function triangleGlb(extra={}) {
 const json={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0},material:0}]}],materials:[{doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[1,.3,.1,1],metallicFactor:0,roughnessFactor:1}}],buffers:[{byteLength:36}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]}],...extra};
 let text=JSON.stringify(json);while(text.length%4)text+=' ';const data=new Uint8Array(12+8+text.length+8+36),view=new DataView(data.buffer);
 view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,data.length,true);view.setUint32(12,text.length,true);view.setUint32(16,0x4e4f534a,true);data.set(new TextEncoder().encode(text),20);const offset=20+text.length;view.setUint32(offset,36,true);view.setUint32(offset+4,0x004e4942,true);data.set(new Uint8Array(new Float32Array([0,0,0,1,0,0,0,1,0]).buffer),offset+8);return data;
}
