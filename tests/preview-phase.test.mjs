import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewPhase} from '../public/assets/preview-phase.mjs';
test('Preview progress uses measured channel counts and never claims a completed overall view',()=>{
 assert.deepEqual(previewPhase({phase:'channels',completed:48,total:120}),{label:'Kanäle werden ausgewertet: 48 von 120',completed:48,total:120});
 for(const phase of ['metadata','prepare','render']){const state=previewPhase({phase,completed:1,total:1});assert.equal(state.completed,null);assert.equal(state.total,null);}
 for(const event of [{completed:121,total:120},{completed:NaN,total:120},{completed:0,total:0}])assert.equal(previewPhase({phase:'channels',...event}).total,null);
});
