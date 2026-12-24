import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sceneMatches} from '../public/assets/scene-search.mjs';
test('Scene search matches original numbers, names and combined terms',()=>{
 const label='Szene A 13.50 · Große Bühne – Abend';
 for(const query of ['', '13.50','13,50','013.50','BÜHNE','buhne','13.50 abend','  große   abend '])assert.equal(sceneMatches(label,query),true,query);
 for(const query of ['13.00','13.05','99','morgen','13.50 morgen'])assert.equal(sceneMatches(label,query),false,query);
 assert.equal(sceneMatches('Szene 4 · Finale','004'),true);assert.equal(sceneMatches('Aktueller Stand · Probe','probe'),true);
 assert.equal(sceneMatches('Szene B 27.25 · <Scene>','<scene>'),true);
});
