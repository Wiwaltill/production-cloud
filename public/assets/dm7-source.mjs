// Confirmed DM7 input patch ranges. Unknown kinds/subcodes retain the original code.
export function dm7InputSource(code){
 if(!Number.isInteger(code)||code<0||code>0xffffffff)return '';
 if(code===0)return 'Nicht gepatcht';
 for(const [base,count,label] of [[0x01a00000,144,'Dante'],[0x01401000,32,'OMNI IN'],[0x01601000,4,'AES/EBU IN'],[0x01c00000,32,'USB IN']])if(code>=base&&code<base+count)return label+' '+(code-base+1);
 return 'Patch-Code 0x'+code.toString(16).padStart(8,'0');
}
