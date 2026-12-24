const normalise=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('de-DE').replace(/,/g,'.');
// Keep decimal suffixes: 013.50 can match 13.50, but 13.00 must not match 13.50.
const number=value=>value.replace(/^0+(?=\d)/,'');
export function sceneMatches(label,query){
 const text=normalise(label),tokens=normalise(String(query??'').slice(0,200)).trim().split(/\s+/).filter(Boolean);
 return tokens.every(token=>text.includes(token)||/^\d+(?:\.\d+)?$/.test(token)&&(text.match(/\d+(?:\.\d+)?/g)??[]).some(candidate=>number(candidate).includes(number(token))));
}
