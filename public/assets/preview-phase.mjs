// Percentages refer to the named phase, never to an invented overall loading time.
export function previewPhase(progress){
 const label=({metadata:'Szenenliste und Namen werden gelesen …',prepare:'Speicherstand wird vorbereitet …',channels:'Kanäle werden ausgewertet',render:'Ansicht wird aufgebaut …'})[progress.phase]||'Speicherstand wird geladen …';
 const known=progress.phase==='channels'&&Number.isInteger(progress.completed)&&Number.isInteger(progress.total)&&progress.total>0&&progress.completed>=0&&progress.completed<=progress.total;
 return {label:known?label+': '+progress.completed+' von '+progress.total:label,completed:known?progress.completed:null,total:known?progress.total:null};
}
