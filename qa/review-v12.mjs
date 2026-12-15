// Controlled grid recovery and original image conversions, using the shipping engine.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {Engine,makeProject,composite,defaultGrid,reconstruct} from '../dist/core.js';
import {detectGrid} from '../dist/grid-detect.js';
import {audit} from '../dist/asset.js';
import {png} from './png.mjs';

const rows=[],pictures=[],stats=[];
const read=path=>readFile(new URL(path,import.meta.url));
function scale(s,n,noise=0){
  const width=s.width*n,height=s.height*n,pixels=new Uint8ClampedArray(width*height*4);
  let seed=8;
  for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i+=4){
    const j=(Math.floor(y/n)*s.width+Math.floor(x/n))*4;
    if(!s.pixels[j+3])continue;
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const v=seed%(2*noise+1)-noise;
    for(let k=0;k<3;k++)pixels[i+k]=s.pixels[j+k]+v;
    pixels[i+3]=s.pixels[j+3];
  }
  return {width,height,pixels};
}
function shot(p){return {width:p.width,height:p.height,pixels:composite(p)};}
const intent={op:'asset.repair',width:96,height:74,margin:1,maxColors:24,sticker:true};
const baseline=[{op:'image.pixelize',width:96,height:74,padding:4,colors:24,preset:'illustration'},{op:'outline.sticker'}];
for(const dir of ['fixtures-mask2','fixtures-v11']){
  for(const a of JSON.parse(await read(dir+'/sources.json'))){
    const src={width:a.width,height:a.height,pixels:new Uint8Array(gunzipSync(await read(dir+'/'+a.file)))};
    const hash=px=>createHash('sha256').update(px).digest('hex');
    assert.equal(hash(src.pixels),a.sha256);
    const grid=detectGrid(src);
    assert.equal(grid.mode,'review',a.name);
    const e=new Engine(makeProject(src,a.name,{compactSource:true}));
    for(const c of baseline)e.dispatch(c);
    const native=shot(e.project),before=audit(native,native.pixels);
    e.dispatch({op:'undo'});e.dispatch({op:'undo'});
    e.dispatch(intent);
    const after=shot(e.project);
    assert.ok(e.assetResult.pass && e.assetResult.colors<=24 && e.assetResult.margin>=1);
    pictures.push([src,native,after]);
    const cells=[];
    for(const [n,noise] of [[1,0],[4,0],[4,7]]){
      const s=scale(native,n,noise),detected=detectGrid(s);
      assert.deepEqual(detected.cell,[n,n],a.name+' '+JSON.stringify(detected));
      const model=new Engine(makeProject(s,'grid',{compactSource:true}));
      model.dispatch({op:'asset.repair'});
      const out=shot(model.project);
      if(!noise)assert.deepEqual(out,native);
      else assert.ok(out.pixels.every((v,i)=>i%4!==3||v===native.pixels[i]));
      cells.push(detected.cell[0]);
      if(n===4&&!noise&&dir==='fixtures-mask2')rows.push([native,reconstruct(s,defaultGrid(s)),out]);
    }
    stats.push({name:a.name,before:before.colors,after:e.assetResult.colors,margin:e.assetResult.margin,cells});
    assert.equal(hash(e.project.source.pixels),a.sha256);
    console.log(stats.at(-1));
  }
}
assert.equal(stats.length,6);
// Equal display extents, nearest-neighbour only. Sample pale and dark backgrounds.
async function sheet(rows,file){
const w=400,h=312,width=w*3,height=h*rows.length,data=Buffer.alloc(width*height*4);
rows.forEach((row,y)=>row.forEach((img,x)=>{
  const scale=Math.min(384/img.width,296/img.height);
  const left=(w-img.width*scale)/2,top=(h-img.height*scale)/2;
  for(let v=0;v<h;v++)for(let u=0;u<w;u++){
    const i=((y*h+v)*width+x*w+u)*4, j=(Math.floor((v-top)/scale)*img.width+Math.floor((u-left)/scale))*4;
    const visible=u>=left&&v>=top&&u<w-left&&v<h-top&&img.pixels[j+3];
    const bg=(u<2||v<2)?[70,80,87]:y===1?[216,225,228]:[27,33,44];
    for(let k=0;k<3;k++)data[i+k]=visible?Math.round((img.pixels[j+k]*visible+bg[k]*(255-visible))/255):bg[k];
    data[i+3]=255;
  }
}));
await writeFile(new URL('../docs/readme/'+file,import.meta.url),png(width,height,data));
}
await sheet(rows,'grid-v12.png');
await sheet(pictures,'colors-v12.png');
console.log('UTF-8 command bytes',...[baseline,[intent]].map(c=>Buffer.byteLength(JSON.stringify(c))));
