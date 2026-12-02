import {readFile,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Engine,activePixels,composite} from '../dist/core.js';
import {packProject,unpackProject} from '../dist/project-codec.js';
import {loadFaceModel} from '../dist/auto-focus.js';
import {prepareSubject} from '../dist/subject-model.js';
import {png} from './png.mjs';
await mkdir('qa/island-review',{recursive:true});
loadFaceModel(await readFile('dist/vendor/facefinder'));
const previous=JSON.parse(await readFile('qa/e-review/data.json','utf8'));
const clean=maxArea=>({op:'image.cleanIslands',maxArea,keepDistance:maxArea===4?1:0});
const sticker={op:'outline.sticker',innerWidth:1,outerWidth:2,geometry:'diamond',exteriorOnly:true};
const variants=[
 {id:'E',name:'E · 自然 35',hint:'原有取樣，保留全部透明碎片',extra:[]},
 {id:'I',name:'I · 清理 ≤4 px',hint:'只清除遠離主體的微小碎片',extra:[clean(4)]},
 {id:'J',name:'J · 較強清理 ≤16 px',hint:'不保留隔空近鄰；飾品可能誤刪',extra:[clean(16)]},
 {id:'S',name:'S · E＋雙層輪廓',hint:'基準：深色 1 px＋白色 2 px',extra:[sticker]},
 {id:'T',name:'T · I＋雙層輪廓',hint:'先清理 ≤4 px，再畫雙圈',extra:[clean(4),sticker]},
 {id:'U',name:'U · J＋雙層輪廓',hint:'≤16 px、保留距離 0，再畫雙圈',extra:[clean(16),sticker]}
];
const data={version:3,variants:variants.map(({extra,...v})=>v),cases:[]},report=[];
const sha=p=>createHash('sha256').update(Uint8Array.from(p)).digest('hex');
for(const entry of previous.cases){
 const e=new Engine(await unpackProject(JSON.parse(await readFile(`qa/e-review/${entry.id}-G.bitdraw.json`,'utf8'))));
 const initial=e.snapshot(),sourceHash=sha(e.project.source.pixels),out={...entry,samples:[]};
 await prepareSubject(e.project.source,entry.id==='photo'?'quality':'anime');
 for(const [width,height]of [[32,32],[48,48],[96,74],[180,180]]){
  const command=entry.samples.find(s=>s.id==='E'&&s.width===width&&s.colors===24).command[0];
  let base;
  for(const v of variants){
   e.restore(initial);e.dispatch(command);if(v.id==='E')base=activePixels(e.project).slice();
   for(const c of v.extra)e.dispatch(c);
   const p=e.project,px=activePixels(p),summary=v.extra.some(c=>c.op==='image.cleanIslands')?p.metadata.extensions.lastIslandCleanup:null;
   assert.equal(sha(p.source.pixels),sourceHash);assert.equal(p.width,width);assert.equal(p.height,height);
   let removed=0;for(let i=0;i<px.length;i+=4){if(px[i+3])assert.deepEqual(px.slice(i,i+4),base.slice(i,i+4));else if(base[i+3])removed++;}
   if(summary){assert.equal(removed,summary.removedPixels);report.push({case:entry.id,width,height,variant:v.id,...summary});}
   else assert.equal(removed,0);
   if(v.extra.includes(sticker))assert.equal(p.metadata.extensions.lastSticker.clipped,false);
   const pixels=composite(p),file=`${entry.id}-${width}x${height}-${v.id}.png`,encoded=png(width,height,pixels);
   await writeFile('qa/island-review/'+file,encoded);
   out.samples.push({id:v.id,width,height,colors:24,file,png:'data:image/png;base64,'+encoded.toString('base64'),command:[command,...v.extra]});
   if(width===96&&['E','U'].includes(v.id)){const packed=await packProject(p),opened=new Engine(await unpackProject(packed));assert.deepEqual(composite(opened.project),pixels);await writeFile(`qa/island-review/${entry.id}-${v.id}.bitdraw.json`,JSON.stringify(packed));}
  }
 }
 data.cases.push(out);
}
await writeFile('qa/island-review/data.json',JSON.stringify(data));await writeFile('qa/island-review/report.json',JSON.stringify(report,null,2));
await import('./render-islands.mjs');
console.log(JSON.stringify({outputs:data.cases.reduce((n,c)=>n+c.samples.length,0),cleanupGroups:report.filter(r=>['I','J'].includes(r.variant)).map(({case:c,width,variant,removedPixels,removedComponents})=>({case:c,width,variant,removedPixels,removedComponents}))}));
