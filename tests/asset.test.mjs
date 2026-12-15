import test from 'node:test';
import assert from 'node:assert/strict';
import {makeProject,composite,Engine} from '../dist/core.js';
import {detectGrid} from '../dist/grid-detect.js';
import {audit} from '../dist/asset.js';
import {Workspace} from '../dist/workspace.js';
import {packProject,unpackProject} from '../dist/project-codec.js';

function pattern(dx=1,dy=1,left=0,top=0) {
  const width=64*dx+left,height=56*dy+top,pixels=new Uint8Array(width*height*4);
  for(let y=top;y<height;y++)for(let x=left;x<width;x++){
    const value=(Math.floor((x-left)/dx)+Math.floor((y-top)/dy)*3)%16;
    pixels.set([value*16,value%2*190,63,255],(y*width+x)*4);
  }
  return {width,height,pixels};
}
const run={op:'asset.repair'};
const target={...run,width:48,height:48,margin:2,maxColors:8,sticker:true};

test('native and rectangular grids with transparent offsets keep every pixel',()=>{
  for(const [dx,dy,x,y] of [[1,1,0,0],[2,2,0,0],[3,5,2,3],[7,7,1,1]]){
    const source=pattern(dx,dy,x,y),g=detectGrid(source);
    assert.deepEqual(g.cell,[dx,dy]);assert.deepEqual(g.offset,[x,y]);
    const engine=new Engine(makeProject(source));
    engine.dispatch(run);
    assert.deepEqual(composite(engine.project),Array.from(pattern().pixels));
  }
});
test('partial leading cell with visible content needs review, no blind crop',()=>{
  const s=pattern(3,4,1,2);s.pixels[3]=255;
  assert.equal(detectGrid(s).reason,'partial-cell');
  const e=new Engine(makeProject(s));
  assert.throws(()=>e.dispatch(run),/格線/);
  assert.equal(e.history.length,0);
});
test('empty output and impossible padding are never accepted',()=>{
  const source=pattern();source.pixels.fill(0);
  const e=new Engine(makeProject(source));
  assert.throws(()=>e.dispatch(run),/empty/);
  assert.throws(()=>e.dispatch({...target,sticker:false}),/empty/);
  assert.throws(()=>e.dispatch({...target,width:8}),/留白/);
  assert.equal(e.history.length,0);
});
test('audit catches size, visible colors, transparency, border and blank output',()=>{
  const p={width:2,height:1},px=[1,2,3,128,4,5,6,255];
  assert.deepEqual(audit(p,px,{width:3,height:1,binary:true,maxColors:1,margin:1}).issues,['size','colors','alpha','margin']);
  assert.ok(audit(p,px,{binary:false}).pass);
  assert.deepEqual(audit(p,px.fill(0)).issues,['empty']);
  assert.throws(()=>audit(p,px,{colours:1}));
});
test('sticker retry uses original pixels and one revision, dry run and undo are atomic',async()=>{
  const w=new Workspace(),d=w.add(makeProject(pattern())),e=d.engine;
  const old=structuredClone(e.project);
  const dry=w.apply(d.id,[target],{expectedRevision:0,dryRun:true});
  assert.deepEqual(e.project,old);
  assert.equal(d.revision,0);assert.equal(e.history.length,0);
  assert.ok(dry.asset.fixes.some(f=>f.bodyBudget===6));
  assert.ok(dry.asset.pass && dry.asset.colors<=8 && dry.asset.margin>=2);
  assert.ok(JSON.stringify(dry.asset).length<300);
  const commit=w.apply(d.id,[target],{expectedRevision:0});
  assert.deepEqual(commit.asset,dry.asset);
  assert.deepEqual(e.project.source,old.source);
  assert.equal(e.history.length,1);assert.equal(e.project.layers.length,2);
  assert.throws(()=>w.apply(d.id,[target],{expectedRevision:0}),/版本衝突/);
  assert.throws(()=>w.apply(d.id,[run]),/單一/);
  assert.deepEqual(composite(await unpackProject(await packProject(e.project))),composite(e.project));
  w.apply(d.id,[{op:'undo'}]);assert.deepEqual(e.project,old);
});
test('invalid options, locked layers and stale batch audits rejected',()=>{
  const w=new Workspace(),d=w.add(makeProject(pattern()));
  for(const c of [{width:40},{sticker:'yes'},{maxColors:65},{count:24},{margin:1},{version:2},{...target,maxColors:3}]){
    assert.throws(()=>w.apply(d.id,[{...run,...c}]));
  }
  assert.throws(()=>w.apply(d.id,[run,{op:'adjust'}]),/最後/);
  d.engine.project.layers[0].locked=true;
  assert.throws(()=>w.apply(d.id,[target]),/鎖定/);
  assert.equal(d.revision,0);
});
