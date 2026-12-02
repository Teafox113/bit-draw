import{readFile,writeFile,mkdir}from'node:fs/promises';import{gunzipSync}from'node:zlib';import{createHash}from'node:crypto';import assert from'node:assert/strict';import{Engine,activePixels}from'../dist/core.js';import{unpackProject,packProject}from'../dist/project-codec.js';import{Workspace}from'../dist/workspace.js';import{sampleExact,samplingLayout}from'../dist/sampling.js';import{png}from'./png.mjs';
await mkdir('qa/mask-auto-review',{recursive:true});const load=async(dir,id,size)=>new Engine(await unpackProject(JSON.parse(await readFile(`qa/${dir}/${id}-${size}.bitdraw.json`))));
const truths={};for(const dir of ['fixtures-v11','fixtures-mask2'])for(const s of JSON.parse(await readFile(`qa/${dir}/sources.json`)))truths[s.name]={width:s.width,height:s.height,pixels:new Uint8Array(gunzipSync(await readFile(`qa/${dir}/${s.file}`)))};
const cases=[
 {id:'anime-photo',dir:'mask-review',name:'全身動漫＋人像背景 · 舊案例',truth:'anime',region:{x:42,y:78,width:35,height:46},hints:{keep:[{x:59,y:94},{x:67,y:107},{x:64,y:117},{x:48,y:95}],remove:[{x:47,y:103}]},limit:.6},
 {id:'photo',dir:'mask-review',name:'NASA 人像 · 保留背景起稿',region:{x:98,y:60,width:59,height:100},hints:{keep:[{x:110,y:100},{x:105,y:130},{x:100,y:75}],remove:[{x:133,y:110},{x:143,y:140},{x:136,y:75}]},limit:.8},
 {id:'cat',name:'Chelsea 貓照片 · 保留背景起稿',region:{x:115,y:40,width:60,height:95},hints:{keep:[{x:128,y:90}],remove:[{x:166,y:100}]},limit:.8},
 {id:'coffee',name:'咖啡杯盤 · 保留背景起稿',region:{x:110,y:75,width:65,height:68},hints:{keep:[{x:125,y:110},{x:115,y:130}],remove:[{x:165,y:105}]},limit:.8},
 {id:'pointing-raw',name:'指向動漫＋人像 · 保留背景起稿',truth:'pointing',region:{x:130,y:60,width:46,height:70},hints:{keep:[{x:148,y:97},{x:138,y:80}],remove:[{x:167,y:70},{x:161,y:112}]},limit:.8},
 {id:'face',name:'動漫臉部 · 原有透明底控制組',control:true},
 {id:'pointing',name:'指向動漫 · 原有透明底控制組',control:true},
 {id:'pointing-photo',name:'指向動漫＋人像 · 模型已去背控制組',control:true,truth:'pointing'},
 {id:'anime-cat',name:'全身動漫＋貓照片 · 模型已去背控制組',control:true,truth:'anime'}
];
const rows=[];for(const c of cases){const dir=c.dir??'mask-auto-review',origin=(await load(dir,c.id,180)).project,from=samplingLayout(origin.source,origin.grid.output).content;
 for(const size of [180,96]){const p=(await load(dir,c.id,size)).project,before=activePixels(p).slice(),to=samplingLayout(p.source,p.grid.output).content;
  const map=v=>({x:Math.floor(to.x+(v.x-from.x+.5)*to.width/from.width),y:Math.floor(to.y+(v.y-from.y+.5)*to.height/from.height)}),tl=c.control?{x:0,y:0}:map(c.region),br=c.control?{x:size-1,y:size-1}:map({x:c.region.x+c.region.width-1,y:c.region.y+c.region.height-1}),region={...tl,width:br.x-tl.x+1,height:br.y-tl.y+1};
  const base={op:'mask.refine',space:'output',layerId:p.activeLayerId,region,maxRemoveFraction:c.limit??.35},manual=c.control?null:{...base,version:1,hints:{keep:c.hints.keep.map(map),remove:c.hints.remove.map(map)}},automatic={...base,version:2,hints:c.control?{}:{remove:c.hints.remove.map(map)}};
  let target=null;if(c.truth){const grid=structuredClone(p.grid);delete grid.output.matte;target=sampleExact(truths[c.truth],grid).pixels;}
  const score=px=>{if(!target)return null;let background=0,missing=0,tp=0;for(let y=region.y;y<region.y+region.height;y++)for(let x=region.x;x<region.x+region.width;x++){const i=(y*size+x)*4,a=!!target[i+3],b=!!px[i+3];if(!a&&b)background++;if(a&&!b)missing++;if(a&&b)tp++;}return {background,missing,iou:tp/(tp+background+missing)};};
  const outputs=[{mode:'before',pixels:before,scores:score(before),summary:null,command:null}];
  for(const [mode,command]of [['v1',manual],['v2',automatic]]){if(!command){outputs.push({mode,pixels:before,scores:score(before),summary:null,command:null});continue;}
   const w=new Workspace(),d=w.add(p),sourceHash=createHash('sha256').update(Uint8Array.from(p.source.pixels)).digest('hex');let summary,error;
   try{const start=performance.now();summary=w.apply(d.id,[command],{expectedRevision:0,dryRun:true});const ms=Math.round(performance.now()-start);assert.deepEqual(activePixels(d.engine.project),before);w.apply(d.id,[command],{expectedRevision:0});summary={...summary.mask,elapsedMs:ms};}catch(e){error=e.message;assert.deepEqual(activePixels(d.engine.project),before);}
   const after=activePixels(d.engine.project);for(let i=0;i<after.length;i+=4)if(after[i+3])assert.deepEqual(after.slice(i,i+4),before.slice(i,i+4));assert.equal(createHash('sha256').update(Uint8Array.from(d.engine.project.source.pixels)).digest('hex'),sourceHash);
   const packed=await packProject(d.engine.project);assert.deepEqual(activePixels(new Engine(await unpackProject(packed)).project),after);await writeFile(`qa/mask-auto-review/${c.id}-${size}-${mode}.bitdraw.json`,JSON.stringify(packed));
   outputs.push({mode,pixels:after,scores:score(after),summary,error,command});
  }
  for(const o of outputs){const full=png(size,size,o.pixels),crop=new Uint8Array(region.width*region.height*4);for(let y=0;y<region.height;y++)for(let x=0;x<region.width;x++){const i=((region.y+y)*size+region.x+x)*4;crop.set(o.pixels.slice(i,i+4),(y*region.width+x)*4);}await writeFile(`qa/mask-auto-review/${c.id}-${size}-${o.mode}.png`,full);o.image='data:image/png;base64,'+full.toString('base64');o.crop='data:image/png;base64,'+png(region.width,region.height,crop).toString('base64');delete o.pixels;}
  rows.push({id:c.id,name:c.name,control:!!c.control,size,region,outputs});console.log(JSON.stringify({id:c.id,size,outputs:outputs.map(({mode,scores,summary,error})=>({mode,scores,removed:summary?.removedPixels,manual:summary?.manualHints,auto:summary?.generatedHints,abstained:summary?.abstained,error}))}));
 }
}await writeFile('qa/mask-auto-review/report.json',JSON.stringify(rows));await import('./render-mask-auto.mjs');
