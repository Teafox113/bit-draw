import test from 'node:test';
import assert from 'node:assert/strict';
import {Engine, makeProject, activePixels, composite} from '../dist/core.js';
import {Workspace} from '../dist/workspace.js';
import {packProject, unpackProject} from '../dist/project-codec.js';
const make=()=>{const e=new Engine(makeProject({width:32,height:32,pixels:new Array(32*32*4).fill(0)}));e.dispatch({op:'image.pixelize',width:32,height:32});return e;};
const rect=(e,x,y,width=1,height=1)=>e.dispatch({op:'paint.rect',x,y,width,height,color:'#8090a0'});
const alpha=(e,x,y)=>activePixels(e.project)[(y*32+x)*4+3];
test('alpha islands keep diagonal details and nearby accessories; remote specks are removed',()=>{
 const e=make();rect(e,10,10,8,8);rect(e,18,18);rect(e,19,19); // diagonal connection
 rect(e,8,10); // one empty column from body
 rect(e,5,10);rect(e,2,2,2,2);const source=structuredClone(e.project.source);
 e.dispatch({op:'image.cleanIslands',maxArea:4,keepDistance:1});
 assert.equal(alpha(e,19,19),255);assert.equal(alpha(e,8,10),255);assert.equal(alpha(e,5,10),0);assert.equal(alpha(e,2,2),0);
 assert.equal(e.project.metadata.extensions.lastIslandCleanup.removedPixels,5);assert.deepEqual(e.project.source,source);
});
test('protected components and every largest tie survive; nearby candidates cannot bridge gaps',()=>{
 const e=make();rect(e,10,10,5,5);rect(e,8,10);rect(e,6,10);rect(e,2,2,2,1);
 e.dispatch({op:'detail.protect',regions:[{x:2,y:2,width:1,height:1}]});e.dispatch({op:'image.cleanIslands'});
 assert.equal(alpha(e,2,2),255);assert.equal(alpha(e,3,2),255);assert.equal(alpha(e,8,10),255);assert.equal(alpha(e,6,10),0);
 const ties=make();rect(ties,3,3);rect(ties,25,25);ties.dispatch({op:'image.cleanIslands',maxArea:64,keepDistance:0});assert.equal(alpha(ties,3,3),255);assert.equal(alpha(ties,25,25),255);
});
test('transparent canvas and opaque canvas are no-ops; cleanup is idempotent and does not recolor survivors',()=>{
 for(const solid of [false,true]){const e=make();if(solid)rect(e,0,0,32,32);const before=activePixels(e.project).slice();e.dispatch({op:'image.cleanIslands'});assert.deepEqual(activePixels(e.project),before);assert.equal(e.project.metadata.extensions.lastIslandCleanup.removedPixels,0);}
 const e=make();rect(e,10,10,6,6);rect(e,1,1);e.dispatch({op:'image.cleanIslands'});const p=activePixels(e.project).slice();e.dispatch({op:'image.cleanIslands'});assert.deepEqual(activePixels(e.project),p);
});
test('cleanup plus sticker is one atomic preview/undo and survives packed save',async()=>{
 const e=make();rect(e,10,10,8,8);rect(e,1,1);const w=new Workspace(),d=w.add(e.project),before=structuredClone(d.engine.project);
 const commands=[{op:'image.cleanIslands'},{op:'outline.sticker'}];
 const preview=w.apply(d.id,commands,{dryRun:true,expectedRevision:0});assert.equal(preview.islands.removedPixels,1);assert.equal(preview.sticker.clipped,false);assert.deepEqual(d.engine.project,before);
 w.apply(d.id,commands,{expectedRevision:0});assert.equal(d.engine.history.length,1);
 const opened=new Engine(await unpackProject(await packProject(d.engine.project)));assert.deepEqual(composite(opened.project),composite(d.engine.project));
 assert.throws(()=>w.apply(d.id,[{op:'image.cleanIslands'}]),/輪廓/);
 w.apply(d.id,[{op:'undo'}]);assert.deepEqual(d.engine.project,before);
});
test('invalid parameters and inaccessible layers reject without mutation; batch failure rolls cleanup back',()=>{
 const e=make();rect(e,8,8,6,6);rect(e,1,1);const w=new Workspace(),d=w.add(e.project),before=structuredClone(d.engine.project);
 for(const args of [{maxArea:0},{maxArea:65},{maxArea:1.5},{keepDistance:-1},{keepDistance:17},{protect:null},{protect:[{x:32,y:0,width:1,height:1}]},{region:{x:1,y:1,width:1,height:1}}]){assert.throws(()=>w.apply(d.id,[{op:'image.cleanIslands',...args}]));assert.deepEqual(d.engine.project,before);}
 assert.throws(()=>w.apply(d.id,[{op:'image.cleanIslands'},{op:'outline.sticker',innerWidth:0}]));assert.deepEqual(d.engine.project,before);
 for(const patch of [{locked:true},{visible:false}]){const x=make();rect(x,8,8,6,6);x.dispatch({op:'layer.update',patch});const snap=structuredClone(x.project);assert.throws(()=>x.dispatch({op:'image.cleanIslands'}));assert.deepEqual(x.project,snap);}
});
test('large thin diagonal remains connected without recursive stack growth',()=>{
 const p={width:1024,height:1024},pixels=new Array(1024*1024*4).fill(0);
 for(let i=0;i<1024;i++)pixels[(i*1024+i)*4+3]=255;
 return import('../dist/island-cleanup.js').then(({cleanIslands})=>{const r=cleanIslands(p,pixels);assert.equal(r.components,1);assert.equal(r.removedPixels,0);});
});
