import {test} from 'node:test';
import assert from 'node:assert/strict';
import {historyMatches} from '../public/assets/production-history.mjs';
const rows=[{customer:'Client A',value:'Alex'},{customer:'Client B',value:'Blair'},{customer:'Client A',value:'ALEX'},{customer:'Client AB',value:'Casey'},{customer:'Client A',value:'Dana'}];
test('Contact suggestions require the exact normalized customer and deduplicate names',()=>{
  assert.deepEqual(historyMatches(rows,'contact','  CLIENT A '),['Alex','Dana']);
  assert.deepEqual(historyMatches(rows,'contact','Client B'),['Blair']);
  assert.deepEqual(historyMatches(rows,'contact',''),[]);
  assert.deepEqual(historyMatches(rows,'contact','Client'),[]);
  assert.deepEqual(historyMatches(rows,'contact','Unknown'),[]);
  assert.deepEqual(historyMatches(rows,'contact','Client A','AN'),['Dana']);
});
test('Customer suggestions allow substring search and Unicode normalization',()=>{
  assert.deepEqual(historyMatches([{value:'Müller Events'},{value:'Ｍüller Events'},{value:'Other'}],'customer','','MÜLL'),['Müller Events']);
});
