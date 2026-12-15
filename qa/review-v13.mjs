import {aiSource} from './ai-source.mjs';
import {png} from './png.mjs';
import {writeFile} from 'node:fs/promises';
import {Engine,makeProject,composite} from '../dist/core.js';
import assert from 'node:assert/strict';
import {estimateGrid} from '../dist/adaptive-grid.js';

const cols=['fixed','adaptive','detail','clean','best'];
const side=400,height=side*2;
const board=Buffer.alloc(side*3*height*4),all=Buffer.alloc(side*4*height*4);
function show({width:w,height:h,pixels:p},col,row,board,columns){
  const width=columns*side;
  const scale=Math.min((side-12)/w,(side-12)/h);
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const xx=Math.floor((x-side/2)/scale+w/2),yy=Math.floor((y-side/2)/scale+h/2);
    const k=4*(yy*w+xx),dest=4*((row*side+y)*width+col*side+x);
    const a=xx>=0&&xx<w&&yy>=0&&yy<h?p[k+3]/255:0;
    for(let c=0;c<3;c++)board[dest+c]=Math.round((a?p[k+c]*a:0)+(1-a)*(x<2||y<2?80:[36,42,54][c]));
    board[dest+3]=255;
  }
}
for(const [row,name] of ['panda','kettle'].entries()){
  const src=await aiSource(name),[w,h]=estimateGrid(src).size;
  const shots={},scores={};
  for(const [col,strategy] of cols.entries()){
    const e=new Engine(makeProject(src,name,{compactSource:true}));
    e.dispatch({op:'asset.repair',strategy,maxColors:24,...(strategy==='best'?{}:{width:w,height:h})});
    const q=e.assetResult,shot={width:w,height:h,pixels:composite(e.project)};
    assert.deepEqual(q.size,[w,h]);assert.ok(q.pass&&q.colors<=24);
    shots[strategy]=shot;scores[strategy]=q.quality;
    if(strategy==='best'){
      assert.deepEqual(shot,shots[q.selected]);
      assert.equal(q.quality.score,Math.max(...Object.values(q.ranks)));
      console.log(name,q.size,q.selected,q.ranks,q.review);
    }
    console.log(strategy,Object.values(q.quality).join(' '));
    if(strategy!=='best')show(shot,col,row,all,4);
  }
  const previous=new Engine(makeProject(src,name,{compactSource:true}));
  previous.dispatch({op:'asset.repair',width:w,height:h,maxColors:24});
  assert.deepEqual(composite(previous.project),shots.fixed.pixels);
  [src,shots.fixed,shots.best].forEach((shot,col)=>show(shot,col,row,board,3));
}
await writeFile(new URL('../docs/readme/methods-v13.png',import.meta.url),png(side*4,height,all));
await writeFile(new URL('../docs/readme/grid-v13.png',import.meta.url),png(side*3,height,board));
