import assert from 'node:assert/strict';
import test from 'node:test';
import {gunzipSync} from 'node:zlib';
import {readFile} from 'node:fs/promises';
import {aiSource} from '../qa/ai-source.mjs';
import {estimateGrid} from '../dist/adaptive-grid.js';
import {scoreProject,quality} from '../dist/quality.js';
import {Workspace} from '../dist/workspace.js';
import {Engine,makeProject,composite,reconstruct} from '../dist/core.js';
import {packProject,unpackProject} from '../dist/project-codec.js';

const best={op:'asset.repair',strategy:'best'};
const make=s=>makeProject(s,'Test',{compactSource:true});
const engine=s=>new Engine(make(s));

test('locally displaced vertical cuts restore a known pattern',()=>{
  const width=128,height=128,pixels=new Uint8Array(width*height*4);
  const original=[];
  for(let y=0;y<16;y++)for(let x=0;x<16;x++){
    original.push((x+y)%2?252:9,x%2?222:60,55,255);
  }
  // Phase changes by row, and neighbouring boundaries move in opposite directions.
  for(let y=0;y<height;y++){
    const row=y>>3,cut=n=>n===0?0:n===16?128:n*8+((n+row)%2?3:-3);
    for(let x=0;x<16;x++){
      const i=(row*16+x)*4;
      for(let u=cut(x);u<cut(x+1);u++)pixels.set(original.slice(i,i+4),(y*width+u)*4);
    }
  }
  const run=strategy=>{
    const e=engine({width,height,pixels});e.dispatch({...best,width:16,height:16,strategy});
    return composite(e.project);
  };
  assert.notDeepEqual(run('fixed'),original);
  assert.deepEqual(run('adaptive'),original);
  assert.deepEqual(run('best'),original);
});
test('native protection and ties default to fixed, including a single visible colour',()=>{
  const src={width:12,height:10,pixels:new Uint8Array(480).fill(255)},e=engine(src);
  e.dispatch(best);assert.deepEqual(composite(e.project),Array.from(src.pixels));
  assert.deepEqual(e.assetResult.ranks,{fixed:100});
  e.dispatch({...best,width:9,height:9});
  assert.equal(e.assetResult.selected,'fixed');assert.ok(e.assetResult.review);
});
test('wrong sizes, invalid strategy, cropped adaptive maps and empty candidates roll back',()=>{
  const e=engine({width:40,height:36,pixels:new Uint8Array(40*36*4)});
  for(const c of [{...best,width:10},{...best,strategy:'invalid'},
    {...best,width:900,height:900},{...best,width:12,height:13},
    {op:'rebuild',grid:{output:{width:10,height:10,fit:'cover',adaptive:'clean'}}}]){
    assert.throws(()=>e.dispatch(c));assert.equal(e.history.length,0);assert.equal(e.project.width,1);
  }
});
test('quality penalises unsupported singleton, missing shape and empty output',()=>{
  const s={width:5,height:5},a=new Array(100).fill(255),b=a.slice();
  assert.equal(quality(s,a,a).score,100);
  b.fill(0,48,51);
  assert.equal(quality(s,b,a).isolated,1);
  assert.ok(quality(s,b,a).score<100);
  b[51]=0;assert.ok(quality(s,b,a).shape<100);
  assert.equal(quality(s,b.fill(0),a).score,0);
});
test('both AI originals rank deterministically with no proxy pixels in the report',async()=>{
  for(const [name,size] of [['panda',72],['kettle',113]]){
    const s=await aiSource(name),w=new Workspace(),d=w.add(make(s));
    const dry=w.apply(d.id,[best],{expectedRevision:0,dryRun:true});
    assert.equal(d.revision,0);assert.equal(d.engine.history.length,0);
    const result=w.apply(d.id,[best],{expectedRevision:0}).asset;
    assert.deepEqual(result,dry.asset);
    assert.equal(result.mode,'estimated');assert.equal(result.review,true);
    assert.deepEqual(result.size,[size,size]);
    assert.equal(Object.keys(result.ranks).length,4);
    assert.equal(result.ranks[result.selected],Math.max(...Object.values(result.ranks)));
    assert.equal(d.engine.history.length,1);
    assert.ok(JSON.stringify(result).length<500);
    assert.deepEqual(d.engine.project.source.pixels,s.pixels);
    const restored=await unpackProject(await packProject(d.engine.project));
    assert.deepEqual(composite(restored),composite(d.engine.project));
    assert.deepEqual(scoreProject(restored,reconstruct),result.quality);
    assert.throws(()=>w.apply(d.id,[best],{expectedRevision:0}),/版本衝突/);
    w.apply(d.id,[{op:'undo'}]);assert.equal(d.engine.project.width,1);
  }
});
test('sticker goal and retry are applied to all ranked samples, with no leftover layers',async()=>{
  const e=engine(await aiSource('kettle'));
  e.dispatch({...best,width:96,height:74,maxColors:12,sticker:true,margin:2});
  assert.ok(e.assetResult.pass&&e.assetResult.margin>=2&&e.assetResult.colors<=12);
  assert.equal(e.project.layers.length,2);assert.equal(e.history.length,1);
  assert.equal(e.project.metadata.extensions.lastSticker.sourceLayerId,e.project.activeLayerId);
  assert.deepEqual(scoreProject(e.project,reconstruct),e.assetResult.quality);
});
test('six photos and illustrations do not trigger the irregular pitch estimate',async()=>{
  const get=path=>readFile(new URL('../qa/'+path,import.meta.url));
  for(const dir of ['fixtures-mask2/','fixtures-v11/']){
    for(const a of JSON.parse(await get(dir+'sources.json'))){
      assert.equal(estimateGrid({...a,pixels:gunzipSync(await get(dir+a.file))}),null,a.name);
    }
  }
});
