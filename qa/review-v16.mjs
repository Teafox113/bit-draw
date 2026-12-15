import {aiSource,canvasSource} from './ai-source.mjs';
import {png} from './png.mjs';
import {writeFile,mkdir} from 'node:fs/promises';
import {Engine,makeProject,composite} from '../dist/core.js';
import {poseCell} from '../dist/pose-sheet.js';
import {indices,labelState} from '../dist/semantic-regions.js';
import {parts} from '../dist/series.js';
import assert from 'node:assert/strict';

// Simulate an 8-bit premultiplied canvas round trip without replacing the
// reference images from the raw PNG run. Both algorithms get the same RGBA.
const canvas=process.argv.includes('--canvas');
const raw=await aiSource('poses'),sheet=canvas?canvasSource(raw):raw;
const side=320,w=side*4,h=side*3,board=Buffer.alloc(w*h*4);
const folder=new URL('./real-v16/',import.meta.url);
await mkdir(folder,{recursive:true});
function draw({width,height,pixels},row,col){
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const sx=Math.floor((x+.5)*width/side),sy=Math.floor((y+.5)*height/side);
    const i=(sy*width+sx)*4,j=((y+row*side)*w+col*side+x)*4,a=pixels[i+3]/255;
    for(let k=0;k<3;k++)board[j+k]=x<2||y<2?89:Math.round(pixels[i+k]*a+(1-a)*[43,54,68][k]);
    board[j+3]=255;
  }
}
const palette=p=>new Set(p.palette.map(c=>c.hex));
const union=sets=>new Set(sets.flatMap(s=>[...s])).size;
for(const size of [64,80,96]){
  const originals=[],shared=[];
  let style;
  for(const [row,name] of ['stand','run','wave'].entries()){
    const s=poseCell(sheet,row);
    const render=strategy=>{
      const e=new Engine(makeProject(s,name,{compactSource:true}));
      e.dispatch({op:'asset.repair',strategy,width:size,height:size,maxColors:24,
        ...(strategy==='series'?{style}:{})});return e;
    };
    const before=render('character'),e=render('series'),r=e.assetResult,p=e.project;
    const a=composite(before.project),b=composite(p);
    assert.ok(r.pass&&r.colors<=24);
    assert.ok(a.every((v,i)=>i%4!==3||v===b[i]));
    style??=r.series.style;
    assert.deepEqual(style,r.series.style);
    const allowed=new Set(Object.values(style.ramps).flat());
    assert.ok([...palette(p)].every(c=>allowed.has(c)));
    originals.push(palette(before.project));shared.push(palette(p));
    const map=new Uint8Array(b.length);
    let coverage=0;
    for(const label of labelState(p).labels){
      const color=parts[label.category][1].slice(1).match(/../g).map(v=>parseInt(v,16));
      for(const i of indices(label)){
        assert.ok(!map[4*i+3]&&b[4*i+3]===255);coverage++;
        map.set([...color,255],4*i);
      }
    }
    assert.equal(coverage,r.visible);
    if(!canvas&&size===80){
      draw(s,row,0);draw({width:size,height:size,pixels:a},row,1);
      draw({width:size,height:size,pixels:map},row,2);draw({width:size,height:size,pixels:b},row,3);
      await writeFile(new URL(name+'.png',folder),png(s.width,s.height,s.pixels));
      await writeFile(new URL(name+'-80.png',folder),png(size,size,b));
      if(!row)await writeFile(new URL('pose-style.json',import.meta.url),
        JSON.stringify({width:size,height:size,maxColors:24,style},null,2)+'\n');
    }
    const patch={op:'asset.repair',strategy:'patch',method:'auto',
      ...(r.series.eyes?{target:'eyes'}:{region:{x:0,y:0,width:size,height:size>>1}})};
    e.wantFeedback=true;e.dispatch(patch);
    const decision=e.assetResult.patch;
    assert.ok(e.assetResult.quality.score>=decision.prior);
    assert.ok([...palette(p)].every(c=>allowed.has(c)));
    console.log([name,size,r.series.eyes,r.series.counts.outline,r.colors,
      r.series.changed,decision.method,decision.changed].join(' '));
    if(canvas&&size===80&&row===2){
      const f=e.feedback;
      await writeFile(new URL('../docs/readme/wave-patch-v16.png',import.meta.url),png(f.width,f.height,f.pixels));
    }
    if(!canvas&&size===80){
      const f=e.feedback;
      await writeFile(new URL(name+'-auto.png',folder),png(f.width,f.height,f.pixels));
    }
  }
  assert.ok(union(shared)<=24);
  console.log('union',size,union(originals),union(shared));
}
if(!canvas)await writeFile(new URL('../docs/readme/poses-v16.png',import.meta.url),png(w,h,board));
