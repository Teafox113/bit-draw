import {aiSource} from './ai-source.mjs';
import {png} from './png.mjs';
import {writeFile} from 'node:fs/promises';
import {Engine,makeProject,composite} from '../dist/core.js';
import assert from 'node:assert/strict';

// Simulate an 8-bit premultiplied canvas round trip without replacing the
// reference images from the raw PNG run. Both algorithms get the same RGBA.
const canvas=process.argv.includes('--canvas');
function canvasSource(source){
  const pixels=source.pixels.slice();
  for(let i=0;i<pixels.length;i+=4){
    const a=pixels[i+3];
    if(a===255)continue;
    for(let j=i;j<i+3;j++)pixels[j]=a?Math.round(Math.round(pixels[j]*a/255)*255/a):0;
  }
  return {...source,pixels};
}
const side=396,width=side*3,height=side*2,board=Buffer.alloc(width*height*4);
const sheets=Buffer.alloc(432*2*336*4);
function show({width:w,height:h,pixels:p},col,row){
  const scale=Math.min((side-12)/w,(side-12)/h);
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const xx=Math.floor((x-side/2)/scale+w/2),yy=Math.floor((y-side/2)/scale+h/2);
    const k=4*(yy*w+xx),dest=4*((row*side+y)*width+col*side+x);
    const a=xx>=0&&xx<w&&yy>=0&&yy<h?p[k+3]/255:0;
    for(let c=0;c<3;c++)board[dest+c]=Math.round((a?p[k+c]*a:0)+(1-a)*(x<2||y<2?80:[47,57,73][c]));
    board[dest+3]=255;
  }
}
for(const [row,name] of ['courier','herbalist'].entries()){
  const raw=await aiSource(name),src=canvas?canvasSource(raw):raw;
  for(const size of [48,64,96,0]){
    const job={op:'asset.repair',strategy:'character',maxColors:24,...(size?{width:size,height:size}:{})};
    const run=c=>{
      const e=new Engine(makeProject(src,name,{compactSource:true}));
      e.wantFeedback=true;e.dispatch(c);return e;
    };
    const after=run(job),r=after.assetResult,[w,h]=r.size;
    const before=run({...job,strategy:'local',width:w,height:h});
    assert.equal(before.assetResult.selected,r.selected);
    assert.deepEqual(r.ranks,before.assetResult.ranks);
    assert.equal(r.character.prior,before.assetResult.quality.score);
    assert.ok(r.pass&&r.colors<=24&&r.quality.score>=r.character.prior);
    assert.equal(r.local.features,3);
    const a=composite(before.project),b=composite(after.project);
    assert.ok(a.every((v,i)=>i%4!==3||v===b[i]));
    assert.deepEqual(src.pixels,after.project.source.pixels);
    const sheet=after.feedback;
    assert.ok(sheet.width===432&&sheet.height<=336);
    console.log([name,size||'auto',w,r.character.prior,r.quality.score,r.colors,r.character.details,r.character.smoothed,
      before.assetResult.quality.teeth,r.quality.teeth].join(' '));
    if(!canvas&&size===64){
      const alt=run({...job,ramps:{hair:['#37325d','#91508c','#ffbdab'],clothes:['#153549','#147f83','#9ae8b9']}});
      assert.ok(alt.assetResult.pass&&alt.assetResult.colors<=24);
      show({width:w,height:h,pixels:a},0,row);show({width:w,height:h,pixels:b},1,row);
      show({width:w,height:h,pixels:composite(alt.project)},2,row);
      for(let y=0;y<sheet.height;y++){
        const srcY=y*432*4;
        sheets.set(sheet.pixels.subarray(srcY,srcY+432*4),(y*864+row*432)*4);
      }
    }
  }
}
if(!canvas)await writeFile(new URL('../docs/readme/characters-v15.png',import.meta.url),png(width,height,board));
if(!canvas)await writeFile(new URL('../docs/readme/feedback-v15.png',import.meta.url),png(864,336,sheets));
