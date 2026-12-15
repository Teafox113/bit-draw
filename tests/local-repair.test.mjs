import test from 'node:test';
import assert from 'node:assert/strict';
import {Engine,makeProject,composite,reconstruct} from '../dist/core.js';
import {Workspace} from '../dist/workspace.js';
import {scoreProject} from '../dist/quality.js';
import {mendInk} from '../dist/local-repair.js';
import {aiSource} from '../qa/ai-source.mjs';
import {packProject,unpackProject} from '../dist/project-codec.js';

const job={op:'asset.repair',strategy:'local',width:64,height:64,maxColors:24};
const make=s=>makeProject(s,'Character',{compactSource:true});
function run(s,c,visual=false){
  const e=new Engine(make(s));
  e.wantFeedback=visual;
  e.dispatch(c);
  return e;
}

test('ink bridges straight and diagonal gaps only with source evidence',()=>{
  const dark=[32,24,38],light=[176,178,181];
  for(const step of [1,4,5,6]){
    for(const mode of ['gap','bright','protected','transparent','glint']){
      const px=Uint8Array.from(Array(25).fill([...light,255]).flat());
      for(const n of [12-step,12+step])px.set(dark,n*4);
      const mask=new Uint8Array(25);
      if(mode==='protected')mask[12]=1;
      if(mode==='transparent')px[51]=0;
      const before=px.slice(),samples=Array(25).fill(mode==='bright'?light:dark);
      if(mode==='glint')samples.fill([255,255,255],0,3);
      const ink=mendInk(5,5,px,mask,()=>samples,[]);
      assert.deepEqual(ink,mode==='gap'?[12]:[]);
      if(ink.length)before.set(dark,48);
      assert.deepEqual(px,before);
    }
  }
});

test('local keeps native pixels, rejects flags on best and skips uniform faces',()=>{
  const s={width:12,height:10,pixels:new Uint8Array(480).fill(255)};
  const e=run(s,{op:job.op,strategy:'local'},true);
  assert.deepEqual(composite(e.project),Array.from(s.pixels));
  assert.equal(e.assetResult.local,undefined);
  assert.equal(e.feedback,undefined);
  for(const flag of [{ink:false},{features:true}])
    assert.throws(()=>e.dispatch({...job,strategy:'best',...flag}),/local/);
  const flat=run(s,{...job,width:9,height:9},true);
  assert.equal(flat.assetResult.local.features,0);
  assert.equal(flat.assetResult.local.changed,0);
  assert.equal(flat.feedback.height,112);
});

test('real AI portrait restores turquoise, ranks patches and supplies opt-in crops',async()=>{
  const src=await aiSource('courier'),e=run(src,{op:job.op,strategy:'local',width:64,height:64},true);
  const r=e.assetResult,base=run(src,{...job,strategy:'best'});
  assert.equal(base.feedback,undefined);
  assert.deepEqual(r.ranks,base.assetResult.ranks);
  assert.ok(r.pass&&r.colors<=24&&r.quality.score>=r.ranks[r.selected]);
  assert.ok(r.local.facePixels>0&&r.local.ink>0&&Object.keys(r.local.used).length);
  assert.equal(r.local.features,3);
  assert.equal(r.local.regions[0].name,'face');
  assert.equal(e.feedback.width,432);
  assert.equal(e.feedback.height,r.local.regions.length*112);
  assert.ok(e.feedback.height<=336&&JSON.stringify(r).length<1100);
  const a=composite(base.project),b=composite(e.project);
  const teal=p=>p.filter((v,i)=>i%4===0&&v<100&&p[i+1]>v+70&&p[i+2]>v+60).length;
  assert.ok(teal(b)>teal(a));
  assert.ok(a.every((v,i)=>i%4!==3||v===b[i]));
  const disabled=run(src,{...job,ink:false,features:false});
  assert.equal(disabled.assetResult.local.features,0);
  assert.equal(disabled.assetResult.local.ink,0);
  assert.equal(disabled.feedback,undefined);
  const restored=await unpackProject(await packProject(e.project));
  assert.ok(!('feedback' in restored));
  assert.deepEqual(scoreProject(restored,reconstruct),r.quality);
});

test('transparent chibi respects the global alpha mask and rolls back excessive rim ink',async()=>{
  const src=await aiSource('herbalist'),c={...job,width:48,height:48};
  const e=run(src,c),a=composite(run(src,{...c,strategy:'best'}).project),b=composite(e.project);
  assert.equal(e.assetResult.local.fallback,'rim');
  assert.ok(a.some((v,i)=>i%4===3&&!v)&&a.every((v,i)=>i%4!==3||v===b[i]));
  assert.ok(e.assetResult.quality.score>=e.assetResult.ranks[e.assetResult.selected]);
});

test('local sticker dry run is repeatable, revision checked, and one undo restores both layers',async()=>{
  const w=new Workspace(),d=w.add(make(await aiSource('herbalist')));
  const commands=[{...job,sticker:true,margin:1,height:74,width:96}];
  const dry=w.apply(d.id,commands,{expectedRevision:0,dryRun:true});
  assert.equal(d.revision,0);
  const result=w.apply(d.id,commands,{expectedRevision:0}).asset;
  assert.deepEqual(result,dry.asset);
  assert.ok(result.pass&&result.margin>=1&&result.colors<=24);
  assert.equal(d.engine.project.layers.length,2);
  assert.equal(d.engine.history.length,1);
  assert.throws(()=>w.apply(d.id,commands,{expectedRevision:0}),/版本衝突/);
  w.apply(d.id,[{op:'undo'}]);
  assert.equal(d.engine.project.layers.length,1);
  assert.equal(d.engine.project.width,1);
});
