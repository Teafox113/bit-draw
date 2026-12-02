import {readFile,writeFile} from 'node:fs/promises';import {gunzipSync} from 'node:zlib';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
import {Engine,activePixels} from '../dist/core.js';import {Workspace} from '../dist/workspace.js';import {packProject,unpackProject} from '../dist/project-codec.js';import {sampleExact,samplingLayout} from '../dist/sampling.js';import {png} from './png.mjs';
const load=async(id,size)=>new Engine(await unpackProject(JSON.parse(await readFile(`qa/mask-review/${id}-${size}.bitdraw.json`,'utf8'))));
const truth={width:1110,height:2100,pixels:new Uint8Array(gunzipSync(await readFile('qa/fixtures-v11/anime.rgba.gz')))};
const sha=p=>createHash('sha256').update(Uint8Array.from(p)).digest('hex');
function crop(px,w,r,scale=4){const p=new Uint8Array(r.width*r.height*scale*scale*4);for(let y=0;y<r.height*scale;y++)for(let x=0;x<r.width*scale;x++){const i=((r.y+Math.floor(y/scale))*w+r.x+Math.floor(x/scale))*4;p.set(px.slice(i,i+4),(y*r.width*scale+x)*4);}return png(r.width*scale,r.height*scale,p);}
const cases=[{id:'anime-photo',name:'動漫＋人像背景：左側手臂與裙邊',region:{x:42,y:78,width:35,height:46},hints:{keep:[{x:59,y:94},{x:67,y:107},{x:64,y:117},{x:48,y:95}],remove:[{x:47,y:103}]},limit:.6},
 {id:'photo',name:'NASA 人像：右側肩膀旁的模型與背景',region:{x:98,y:60,width:59,height:100},hints:{keep:[{x:110,y:100},{x:105,y:130},{x:100,y:75}],remove:[{x:133,y:110},{x:143,y:140},{x:136,y:75}]},limit:.8}];
const report=[];
for(const c of cases){const origin=(await load(c.id,180)).project,from=samplingLayout(origin.source,origin.grid.output).content;
 for(const size of [180,96]){const e=await load(c.id,size),p=e.project,before=activePixels(p).slice(),sourceHash=sha(p.source.pixels),to=samplingLayout(p.source,p.grid.output).content;
  const point=v=>({x:Math.floor(to.x+(v.x-from.x+.5)*to.width/from.width),y:Math.floor(to.y+(v.y-from.y+.5)*to.height/from.height)}),tl=point(c.region),br=point({x:c.region.x+c.region.width-1,y:c.region.y+c.region.height-1});
  const command={op:'mask.refine',version:1,space:'output',layerId:p.activeLayerId,region:{...tl,width:br.x-tl.x+1,height:br.y-tl.y+1},hints:{keep:c.hints.keep.map(point),remove:c.hints.remove.map(point)},maxRemoveFraction:c.limit};
  const w=new Workspace(),d=w.add(p),preview=w.apply(d.id,[command],{dryRun:true,expectedRevision:0});assert.deepEqual(activePixels(d.engine.project),before);
  w.apply(d.id,[command],{expectedRevision:0});const after=activePixels(d.engine.project);assert.equal(sha(d.engine.project.source.pixels),sourceHash);
  for(let i=0;i<after.length;i+=4)if(after[i+3])assert.deepEqual(after.slice(i,i+4),before.slice(i,i+4));
  const packed=await packProject(d.engine.project);assert.deepEqual(activePixels(new Engine(await unpackProject(packed)).project),after);
  let scores=null;if(c.id==='anime-photo'){const grid=structuredClone(p.grid);delete grid.output.matte;const target=sampleExact(truth,grid).pixels;
   const score=px=>{let fp=0,fn=0,tp=0;const r=command.region;for(let y=r.y;y<r.y+r.height;y++)for(let x=r.x;x<r.x+r.width;x++){const i=(y*p.width+x)*4,a=!!target[i+3],b=!!px[i+3];if(!a&&b)fp++;if(a&&!b)fn++;if(a&&b)tp++;}return {backgroundPixels:fp,missingSubjectPixels:fn,iou:tp/(tp+fp+fn)};};scores={before:score(before),after:score(after)};}
  const stem=`${c.id}-${size}`;await writeFile(`qa/mask-review/${stem}-command.json`,JSON.stringify(command,null,2));await writeFile(`qa/mask-review/${stem}-after.png`,png(p.width,p.height,after));await writeFile(`qa/mask-review/${stem}-after.bitdraw.json`,JSON.stringify(packed));
  report.push({id:c.id,name:c.name,size,command,summary:preview.mask,scores,before:'data:image/png;base64,'+crop(before,p.width,command.region).toString('base64'),after:'data:image/png;base64,'+crop(after,p.width,command.region).toString('base64'),fullBefore:'data:image/png;base64,'+png(p.width,p.height,before).toString('base64'),fullAfter:'data:image/png;base64,'+png(p.width,p.height,after).toString('base64')});
 }
}
await writeFile('qa/mask-review/report.json',JSON.stringify(report));await import('./render-masks.mjs');console.log(JSON.stringify(report.map(({id,size,summary,scores})=>({id,size,summary,scores}))));
