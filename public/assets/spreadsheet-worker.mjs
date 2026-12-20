import * as XLSX from './vendor/sheetjs/xlsx.mjs';
import {officeArchive,MAX_PREVIEW_BYTES} from './office-files.mjs?v=6008f81b6639';
let source,book,index=-1;
self.onmessage=event=>{
 const {id,type,data,sheet=0,page=0,thumbnail=false}=event.data;
 try{
  if(type==='open'){
    source=new Uint8Array(data);if(source.length>MAX_PREVIEW_BYTES)throw new Error('Die Tabelle ist für die Vorschau zu groß.');
    if(source[0]===80&&source[1]===75)officeArchive(source,false,true,thumbnail?24*1024*1024:128*1024*1024);
    const info=XLSX.read(source,{type:'array',bookSheets:true,cellFormula:false,cellHTML:false});
    if(!info.SheetNames.length||info.SheetNames.length>1000)throw new Error('Die Arbeitsmappe enthält keine oder zu viele Tabellenblätter.');
    self.postMessage({id,ok:true,sheets:info.SheetNames});return;
  }
  if(!source)throw new Error('Keine Arbeitsmappe geladen.');
  if(!Number.isInteger(sheet)||sheet<0||!Number.isInteger(page)||page<0)throw new Error('Ungültiger Tabellenbereich.');
  if(index!==sheet){book=XLSX.read(source,{type:'array',sheets:[sheet],sheetRows:thumbnail?9:10001,cellFormula:false,cellHTML:false,cellStyles:false,cellText:true});index=sheet;}
  const name=book.SheetNames[sheet],ws=book.Sheets[name];if(!ws)throw new Error('Tabellenblatt nicht gefunden.');
  const range=XLSX.utils.decode_range(ws['!ref']||'A1'),full=XLSX.utils.decode_range(ws['!fullref']||ws['!ref']||'A1');
  const rows=Math.min(range.e.r+1,thumbnail?8:10000),columns=Math.min(range.e.c+1,thumbnail?5:200),start=page*100;
  if(start>=rows&&page!==0)throw new Error('Tabellenbereich nicht gefunden.');
  const values=[];for(let row=start;row<Math.min(rows,start+100);row++){const line=[];for(let col=0;col<columns;col++){const cell=ws[XLSX.utils.encode_cell({r:row,c:col})];line.push(cell?String(cell.w??XLSX.utils.format_cell(cell)??'').slice(0,10000):'');}values.push(line);}
  self.postMessage({id,ok:true,values,rows,columns,start,limited:full.e.r>=10000||full.e.c>=200});
 }catch(error){self.postMessage({id,ok:false,message:'Die Excel-Datei konnte nicht gelesen werden. Beschädigte oder passwortgeschützte Dateien werden nicht unterstützt.'});}
};
