import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {unpackProject} from '../dist/project-codec.js';
import {Engine,activePixels,composite} from '../dist/core.js';
const read=async f=>new Engine(await unpackProject(JSON.parse(await readFile('qa/e-review/'+f,'utf8'))));
const g=await read('anime-G.bitdraw.json'),expected=await read('anime-S2.bitdraw.json');
for(const f of ['live-sticker.bitdraw.json','live-recipe.bitdraw.json']){
 const e=await read(f),p=e.project,s=p.metadata.extensions.lastSticker;
 assert.deepEqual(composite(p),composite(expected.project));
 assert.deepEqual(activePixels(p),activePixels(g.project));
 assert.deepEqual(p.source,g.project.source);
 assert.equal(s.clipped,false);assert.equal(s.innerWidth,1);assert.equal(s.outerWidth,2);
 e.dispatch({op:'layer.update',id:s.layerId,patch:{visible:false}});
 assert.deepEqual(composite(p),composite(g.project));
 console.log(JSON.stringify({file:f,originalUnchanged:true,stickerPixels:s.outlined,hideRestoresArtwork:true}));
}
const report=JSON.parse(await readFile('qa/e-review/report.json','utf8'));
console.log(JSON.stringify({comparisons:report.length,averageRelativeRmseReduction:report.reduce((n,r)=>n+1-r.refinedError/r.medianError,0)/report.length}));
