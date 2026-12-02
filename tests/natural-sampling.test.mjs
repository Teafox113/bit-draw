import test from 'node:test';import assert from 'node:assert/strict';
import {sampleExact} from '../dist/sampling.js';import {Engine,makeProject,activePixels} from '../dist/core.js';import {Workspace} from '../dist/workspace.js';import {pixelPlan} from '../dist/pixel-plan.js';import {packProject,unpackProject} from '../dist/project-codec.js';
const source={width:30,height:1,pixels:Array.from({length:30},(_,i)=>{const v=i<10?(i<2?0:240):i<20?(i<12?255:15):150;return [v,v,v,255];}).flat()},grid={method:'average',alphaThreshold:128,output:{width:3,height:1}},protect=[{x:0,y:0,width:3,height:1}];
test('natural starts at area mean and bounds enhancement without minority inversion',()=>{
 const average=sampleExact(source,grid).pixels,zero=sampleExact(source,grid,{protect,detailMode:'natural',detailStrength:0}).pixels,old=sampleExact(source,grid,{protect,detailMode:'crisp'}).pixels;assert.deepEqual(zero,average);
 for(const strength of [35,70,100]){const p=sampleExact(source,grid,{protect,detailMode:'natural',detailStrength:strength}).pixels;for(let i=0;i<p.length;i++)if(i%4!==3)assert.ok(Math.abs(p[i]-average[i])<=Math.ceil(12*strength/100));assert.ok(p[0]>p[4]);assert.equal(p[8],150);}
 assert.ok(old[0]<old[4],'legacy mode can invert the relative brightness of two minority clusters');
});
test('natural does not alter unprotected cells or transparency; isolated flat cells do not halo',()=>{
 const s={width:3,height:1,pixels:[255,0,0,0,100,100,100,255,255,255,255,0]},g={method:'average',alphaThreshold:128,output:{width:3,height:1}},box=[{x:1,y:0,width:1,height:1}];assert.deepEqual(sampleExact(s,g,{protect:box,detailMode:'natural',detailStrength:100}).pixels,sampleExact(s,g).pixels);
 for(const method of ['average','dominant','center']){const a=sampleExact(source,{...grid,method}).pixels,b=sampleExact(source,{...grid,method},{protect:[{x:1,y:0,width:1,height:1}],detailMode:'natural'}).pixels;assert.deepEqual(b.slice(0,4),a.slice(0,4));assert.deepEqual(b.slice(8),a.slice(8));const c=sampleExact(source,{...grid,method},{protect:[{x:1,y:0,width:1,height:1}],onlyProtected:true,detailMode:'natural'}).pixels;assert.deepEqual(c.slice(4,8),b.slice(4,8));assert.ok(c.slice(0,4).every(v=>v===0));}
});
test('natural controls propagate through plans, dry-run, metadata, undo and project reload',async()=>{
 const w=new Workspace(),d=w.add(makeProject(source)),original=structuredClone(d.engine.project),c={op:'image.pixelize',width:12,height:4,kind:'photo',preserveFeatures:true,featureMode:'natural',featureStrength:70};assert.equal(pixelPlan(source,c).command.featureStrength,70);const preview=w.apply(d.id,[c],{dryRun:true});assert.equal(preview.features.strength,70);assert.equal(preview.features.paletteWeight,1);assert.deepEqual(d.engine.project,original);w.apply(d.id,[c]);const reopened=new Engine(await unpackProject(await packProject(d.engine.project)));assert.deepEqual(activePixels(reopened.project),activePixels(d.engine.project));assert.equal(reopened.project.metadata.extensions.featureSampling.strength,70);w.apply(d.id,[{op:'undo'}]);assert.deepEqual(d.engine.project,original);
});
test('invalid strengths reject atomically even when optional enhancement is off',()=>{
 const e=new Engine(makeProject(source)),before=structuredClone(e.project);for(const v of [-1,101,NaN,Infinity,'35',null]){assert.throws(()=>e.dispatch({op:'image.pixelize',width:3,height:1,featureStrength:v}));assert.deepEqual(e.project,before);assert.throws(()=>e.dispatch({op:'image.finish',detailStrength:v}));assert.deepEqual(e.project,before);}
});
