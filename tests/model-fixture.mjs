// A tiny original triangle, no third-party model or instance data.
export function triangleGlb(extra={}, positions=[0,0,0,1,0,0,0,1,0]) {
 const json={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0},material:0}]}],materials:[{doubleSided:true,pbrMetallicRoughness:{baseColorFactor:[1,.3,.1,1],metallicFactor:0,roughnessFactor:1}}],buffers:[{byteLength:36}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[0,1,2].map(axis=>Math.max(...positions.filter((_,index)=>index%3===axis)))}],...extra};
 let text=JSON.stringify(json);while(text.length%4)text+=' ';const data=new Uint8Array(12+8+text.length+8+36),view=new DataView(data.buffer);
 view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,data.length,true);view.setUint32(12,text.length,true);view.setUint32(16,0x4e4f534a,true);data.set(new TextEncoder().encode(text),20);const offset=20+text.length;view.setUint32(offset,36,true);view.setUint32(offset+4,0x004e4942,true);data.set(new Uint8Array(new Float32Array(positions).buffer),offset+8);return data;
}
export function triangle3ds() {
 const chunk=(id,...parts)=>{const body=Buffer.concat(parts),header=Buffer.alloc(6);header.writeUInt16LE(id);header.writeUInt32LE(6+body.length,2);return Buffer.concat([header,body]);};
 const vertices=Buffer.alloc(2+36);vertices.writeUInt16LE(3);[0,0,0,1,1,0,0,1,1].forEach((value,i)=>vertices.writeFloatLE(value,2+i*4));
 const faces=Buffer.alloc(10);faces.writeUInt16LE(1);faces.writeUInt16LE(0,2);faces.writeUInt16LE(1,4);faces.writeUInt16LE(2,6);
 return chunk(0x4d4d,chunk(0x3d3d,chunk(0x4000,Buffer.from('body\0'),chunk(0x4100,chunk(0x4110,vertices),chunk(0x4120,faces)))));
}
