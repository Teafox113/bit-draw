import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {Engine,composite} from '../dist/core.js';
import {unpackProject} from '../dist/project-codec.js';
import {png} from './png.mjs';
const load=async name=>new Engine(await unpackProject(JSON.parse(await readFile('qa/island-review/'+name,'utf8'))));
const base=await load('anime-E.bitdraw.json');
for(const file of ['live-ui.bitdraw.json','live-recipe.bitdraw.json']){
 const e=await load(file),p=e.project,summary=p.metadata.extensions.lastIslandCleanup;
 assert.equal(summary.removedPixels,4);assert.equal(summary.removedComponents,1);assert.deepEqual(p.source,base.project.source);
 assert.deepEqual(png(p.width,p.height,composite(p)),await readFile('qa/island-review/anime-180x180-T.png'));
 e.dispatch({op:'layer.update',id:p.metadata.extensions.lastSticker.layerId,patch:{visible:false}});
 assert.deepEqual(png(p.width,p.height,composite(p)),await readFile('qa/island-review/anime-180x180-I.png'));
 console.log(JSON.stringify({file,removedPixels:summary.removedPixels,originalUnchanged:true,savedPixelsMatch:true,hiddenOutlineMatches:true}));
}
