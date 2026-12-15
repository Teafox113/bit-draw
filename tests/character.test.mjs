import test from 'node:test';
import assert from 'node:assert/strict';
import {Engine,makeProject,composite} from '../dist/core.js';
import {Workspace} from '../dist/workspace.js';
import {aiSource} from '../qa/ai-source.mjs';
import {tidy} from '../dist/character.js';
import {packProject,unpackProject} from '../dist/project-codec.js';

const job={op:'asset.repair',strategy:'character',width:64,height:64,maxColors:24};
const patch={op:job.op,strategy:'patch'};
const make=s=>makeProject(s,'Style',{compactSource:true});
const ink={hair:['#37325d','#91508c','#ffbdab'],clothes:['#153549','#147f83','#9ae8b9']};
const inBox=(x,y,b)=>x>=b.x&&x<b.x+b.width&&y>=b.y&&y<b.y+b.height;
function verifyPatch(e,before){
  const p=e.project,after=composite(p),{regions,changed}=e.assetResult.patch;
  let count=0;
  for(let i=0;i<after.length;i+=4){
    assert.equal(before[i+3],after[i+3]);
    if([0,1,2].every(k=>before[i+k]===after[i+k]))continue;
    count++;
    assert.ok(regions.some(b=>inBox((i/4)%p.width,Math.floor(i/4/p.width),b)));
  }
  assert.equal(count,changed);
}

test('line cleanup removes unsupported specks but keeps a diagonal, a mask and true detail',()=>{
  const ref=new Uint8Array(5*5*4).fill(255),allowed=new Uint8Array(25).fill(1);
  for(const mode of ['noise','mask','bridge','supported']){
    const px=ref.slice();
    px.fill(0,48,51);
    allowed[12]=mode==='mask'?0:1;
    if(mode==='bridge')for(const j of [6,18])px.fill(0,4*j,4*j+3);
    const changes=tidy(5,5,px,mode==='supported'?px.slice():ref,allowed);
    assert.equal(changes.includes(12),mode==='noise');
  }
});

test('character mode retains the local baseline, estimates three ramps and has independent switches',async()=>{
  const s=await aiSource('courier'),e=new Engine(make(s));
  e.dispatch({...job,strategy:'local'});
  const base=composite(e.project),old=e.assetResult;
  e.wantFeedback=true;e.dispatch(job);
  const r=e.assetResult;
  assert.equal(r.character.prior,old.quality.score);
  assert.ok(r.character.details>0&&r.character.smoothed>0);
  assert.ok(r.quality.teeth<old.quality.teeth);
  assert.ok(r.pass&&r.colors<=24);
  assert.ok(composite(e.project).every((v,i)=>i%4!==3||v===base[i]));
  assert.equal(e.feedback.width,432);assert.ok(e.feedback.height<=336);
  assert.deepEqual(Object.keys(r.character.ramps).sort(),['clothes','hair','skin']);
  e.dispatch({...job,smooth:false,features:false});
  assert.equal(e.assetResult.character.details,0);
  assert.equal(e.assetResult.character.smoothed,0);
  const other=new Engine(make(s));other.dispatch({...job,strategy:'local',features:false});
  assert.deepEqual(composite(e.project),composite(other.project));
});

test('custom ramps obey colour budget, retain the alpha mask and restore on undo',async()=>{
  const e=new Engine(make(await aiSource('herbalist')));
  e.dispatch(job);const before=composite(e.project);
  e.dispatch({...job,ramps:ink});
  assert.ok(e.assetResult.pass&&e.assetResult.colors<=24);
  for(const list of Object.values(ink))assert.ok(e.project.palette.some(c=>list.includes(c.hex)));
  assert.ok(composite(e.project).every((v,i)=>i%4!==3||v===before[i]));
  e.dispatch({op:'undo'});assert.deepEqual(composite(e.project),before);
});

test('patches preserve other cells, colours and sticker after reopening',async()=>{
  const e=new Engine(make(await aiSource('herbalist')));
  e.dispatch({...job,width:96,height:74,sticker:true,margin:1});
  const d=new Engine(await unpackProject(await packProject(e.project)));
  const sticker=d.project.metadata.extensions.lastSticker.layerId;
  const layer=d.project.frames[0].cels[sticker].slice();
  d.wantFeedback=true;
  for(const options of [{target:'eyes',method:'contrast'},{target:'mouth',method:'resample'},
    {target:'face'},{region:{x:26,y:8,width:30,height:32},method:'smooth'},
    {region:{x:40,y:7,width:20,height:15}}]){
    const before=composite(d.project),colors=new Set(d.project.palette.map(c=>c.hex));
    d.dispatch({...patch,...options});verifyPatch(d,before);
    assert.ok(d.project.palette.every(c=>colors.has(c.hex)));
    assert.deepEqual(d.project.frames[0].cels[sticker],layer);
    assert.equal(d.feedback.height,d.assetResult.patch.regions.length*112);
    if(options.target==='eyes')assert.ok(d.assetResult.patch.changed>0);
  }
});

test('revision-checked patch preview matches commit and can be undone independently',async()=>{
  const w=new Workspace(),d=w.add(make(await aiSource('courier')));
  w.apply(d.id,[job],{expectedRevision:0});
  const c=[{...patch,target:'right',method:'contrast'}],base=composite(d.engine.project);
  const dry=w.apply(d.id,c,{expectedRevision:1,dryRun:true});
  assert.equal(d.revision,1);assert.deepEqual(composite(d.engine.project),base);
  const done=w.apply(d.id,c,{expectedRevision:1});
  assert.deepEqual(dry.asset,done.asset);
  assert.ok(done.changes.pixels>0);
  assert.throws(()=>w.apply(d.id,c,{expectedRevision:1}),/版本衝突/);
  w.apply(d.id,[{op:'undo'}]);assert.deepEqual(composite(d.engine.project),base);
});

test('reject ambiguous targets, invalid ramps and out-of-bounds patches without edits',()=>{
  const e=new Engine(make({width:15,height:15,pixels:new Uint8Array(900).fill(255)}));
  e.dispatch({op:job.op,strategy:'character'});
  assert.equal(e.assetResult.character,undefined);
  assert.throws(()=>e.dispatch({...patch,target:'face'}));
  e.dispatch({...job,width:12,height:12});
  const region={x:1,y:1,width:3,height:3},before=composite(e.project);
  for(const c of [patch,{...patch,target:'face'},{...patch,target:'left',region},
    {...patch,region:{...region,x:10}},{...patch,region,sticker:false},
    {...job,ramps:ink},{...job,ramps:{skin:['#ccc']}},{...job,region},
    {...job,strategy:'best',smooth:true},{...job,features:false,ramps:ink}]){
    assert.throws(()=>e.dispatch(c));assert.deepEqual(composite(e.project),before);
  }
});
