import test from 'node:test';
import assert from 'node:assert/strict';
import {Engine,makeProject,composite} from '../dist/core.js';
import {packProject,unpackProject} from '../dist/project-codec.js';
import {Workspace} from '../dist/workspace.js';
import {poseCell} from '../dist/pose-sheet.js';
import {aiSource,canvasSource} from '../qa/ai-source.mjs';
import {labelState,indices,validateLabels} from '../dist/semantic-regions.js';
import {batchSeries} from '../agent-series.mjs';

const sheet=await aiSource('poses');
const command={op:'asset.repair',strategy:'series',width:80,height:80,maxColors:24};
const patch={op:command.op,strategy:'patch',target:'eyes',method:'auto'};
function engine(i,c=command){
  const e=new Engine(makeProject(poseCell(sheet,i),'Pose',{compactSource:true}));
  e.dispatch(c);
  return e;
}
const stand=engine(0),style=stand.assetResult.series.style;
const linked={...command,style};

test('shared style reproduces the anchor and labels all visible cells without overlaps',()=>{
  assert.ok(JSON.stringify(style).length<1200);
  assert.deepEqual(composite(engine(0,linked).project),composite(stand.project));
  const colors=new Set(Object.values(style.ramps).flat());
  assert.ok(colors.size<=24);
  for(const i of [0,1,2]){
    const e=engine(i,linked),p=e.project,b=composite(p);
    const labels=labelState(p).labels,r=e.assetResult;
    validateLabels(p);
    assert.equal(r.series.eyes,[2,1,2][i]);
    assert.ok(r.series.counts.hair>50&&r.series.counts.clothes>50&&r.series.counts.skin>20);
    assert.ok(r.series.counts.accessory>30&&r.series.counts.eyes>3);
    const all=labels.flatMap(indices);
    assert.equal(all.length,r.visible);
    assert.equal(new Set(all).size,all.length);
    assert.ok(all.every(j=>b[j*4+3]===255));
    assert.ok(p.palette.every(c=>colors.has(c.hex)));
    for(const j of indices(labels.find(l=>l.category==='outline'))){
      assert.deepEqual(b.slice(4*j,4*j+3),[39,22,47]);
    }
  }
});

test('line thickness uses inner cells only, retains alpha and permits no outline',()=>{
  const runs=[0,1,2].map(width=>engine(1,{...command,line:{width,color:'#221133'}}));
  const a=composite(runs[0].project);
  assert.equal(runs[0].assetResult.series.counts.outline,undefined);
  assert.ok(runs[2].assetResult.series.counts.outline>runs[1].assetResult.series.counts.outline);
  for(const e of runs)assert.ok(composite(e.project).every((v,i)=>i%4!==3||v===a[i]));
});

test('series survives save, patching a single eye and undo, with a protected outline',async()=>{
  const e=new Engine(await unpackProject(await packProject(engine(1,linked).project)));
  const before=composite(e.project),labels=structuredClone(labelState(e.project));
  e.wantFeedback=true;e.dispatch(patch);
  assert.equal(e.feedback.height,112);
  assert.equal(e.assetResult.patch.method,'keep');
  assert.equal(e.assetResult.patch.changed,0);
  assert.deepEqual(labelState(e.project),labels);
  e.dispatch({...patch,target:undefined,region:{x:15,y:3,width:40,height:36},method:'contrast'});
  const after=composite(e.project);
  const line=new Set(indices(labels.labels.find(l=>l.category==='outline')));
  for(let i=0;i<before.length/4;i++){
    if(line.has(i)||i%80<15||i%80>=55||Math.floor(i/80)<3||Math.floor(i/80)>=39)
      assert.deepEqual(after.slice(4*i,4*i+4),before.slice(4*i,4*i+4));
  }
  e.dispatch({op:'undo'});assert.deepEqual(composite(e.project),before);
});

test('auto compares independent crops and vetoes highlight loss without touching preview state',async()=>{
  const s=await aiSource('courier'),w=new Workspace(),d=w.add(makeProject(s,'Eyes',{compactSource:true}));
  w.apply(d.id,[{...command,strategy:'character',width:64,height:64}],{expectedRevision:0});
  const a=composite(d.engine.project),dry=w.apply(d.id,[patch],{dryRun:true,expectedRevision:1});
  assert.deepEqual(composite(d.engine.project),a);assert.equal(d.revision,1);
  const r=w.apply(d.id,[patch],{expectedRevision:1}).asset;
  assert.deepEqual(r,dry.asset);
  assert.equal(r.patch.ranks.contrast,null);
  assert.ok(r.quality.score>=r.patch.prior);
  assert.ok(r.patch.ranks[r.patch.method]<=r.patch.ranks.keep);
  assert.ok(JSON.stringify(r.patch).length<600);
  const b=composite(d.engine.project);
  for(let i=0;i<a.length;i+=4)if(a.slice(i,i+3).some((v,k)=>v!==b[i+k])){
    const x=i/4%64,y=Math.floor(i/256);
    assert.ok(r.patch.regions.some(q=>x>=q.x&&x<q.x+q.width&&y>=q.y&&y<q.y+q.height));
  }
});

test('eye ranking retains white cells even when skin is nearly as bright on canvas',()=>{
  const build=(i,style)=>{
    const e=new Engine(makeProject(canvasSource(poseCell(sheet,i)),'Canvas',{compactSource:true}));
    e.dispatch({...command,style});return e;
  };
  const e=build(2,build(0).assetResult.series.style),a=composite(e.project);
  e.dispatch(patch);
  const b=composite(e.project);
  assert.ok(e.assetResult.patch.changed>0);
  let whites=0;
  for(let i=0;i<a.length;i+=4)if(a[i+3]&&Math.min(...a.slice(i,i+3))>=225){
    whites++;assert.ok(Math.min(...b.slice(i,i+3))>=205);
  }
  assert.ok(whites>0);
});

test('invalid or incompatible profiles roll back the complete document',()=>{
  const e=engine(0,linked),a=composite(e.project);
  for(const c of [{...linked,maxColors:4},{...linked,strategy:'character'},
    {...linked,style:{...style,version:3}},{...linked,line:style.line},
    {...linked,style:{...style,ramps:{hair:['#203040']}}},
    {...command,line:{width:3,color:'#102030'}}]){
    assert.throws(()=>e.dispatch(c));
    assert.deepEqual(composite(e.project),a);
    assert.equal(e.history.length,1);
  }
});

test('batch preflights every document and identifies partial commits on a race',async()=>{
  let calls=[];
  const mock=async(_,m)=>{
    const {dryRun,documentId}=m.request;calls.push([documentId,dryRun]);
    if(documentId==='doc-2'&&!dryRun)throw Error('conflict');
    return {asset:stand.assetResult,revision:dryRun?0:1};
  };
  await assert.rejects(batchSeries(mock,'s',linked,['doc-1@0','doc-1@1'],true));
  assert.equal(calls.length,0);
  await assert.rejects(batchSeries(mock,'s',linked,['doc-1@0','doc-2@0'],true),/committed.*doc-1/);
  assert.deepEqual(calls.map(c=>c[1]),[true,true,false,false]);
  calls=[];
  await assert.rejects(batchSeries(async(_,m)=>{
    if(m.request.documentId==='doc-2')throw Error('conflict');
    return mock(_,m);
  },'s',linked,['doc-1@0','doc-2@0'],true));
  assert.deepEqual(calls,[['doc-1',true]]);
});
