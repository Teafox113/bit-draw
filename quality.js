import {samplingLayout} from './sampling.js';
import {adaptiveSample} from './adaptive-grid.js';

// Compare the body on the target canvas with a neutral area sample of the
// original. Scores are relative to this crop and size, not semantic judgements.
const pct=x=>Math.round(1000*Math.max(0,Math.min(1,x)))/10;
function delta(a,i,b,j){
  if(!a[i+3]||!b[j+3])return Math.abs(a[i+3]-b[j+3]);
  return Math.max(Math.abs(a[i]-b[j]),Math.abs(a[i+1]-b[j+1]),Math.abs(a[i+2]-b[j+2]));
}
export function quality({width,height},body,reference){
  if(body.length!==width*height*4||reference.length!==body.length)throw Error('評分尺寸不符');
  let overlap=0,area=0,error=0,weight=0,expected=0,actual=0,matched=0;
  let isolated=0,edgePixels=0,teeth=0;
  // Permit sub-cell registration error. A clean staircase may move its
  // contrast to the other side of one cell. Discount displaced matches.
  const strength=(p,i,j)=>Math.max(0,Math.min(120,delta(p,i,p,j)-24));
  const pair=(i,step,at,limit)=>{
    const a=strength(reference,i,i-step),b=strength(body,i,i-step);
    if(a+b===0)return 0;
    const support=(p,v)=>{
      if(at>1)v=Math.max(v,.78*strength(p,i-step,i-2*step));
      if(at+1<limit)v=Math.max(v,.78*strength(p,i,i+step));
      return v;
    };
    expected+=a;actual+=b;
    matched+=Math.min(a,support(body,b))+Math.min(b,support(reference,a));
    return a;
  };
  for(let y=0,i=0;y<height;y++)for(let x=0;x<width;x++,i+=4){
    let edge=0;
    if(x)edge=pair(i,4,x,width);
    if(y)edge=Math.max(edge,pair(i,width*4,y,height));
    if(!body[i+3]&&!reference[i+3])continue;
    area++;
    if(reference[i+3]&&body[i+3]){
      overlap++;
      const w=1+edge/40;
      error+=w*delta(body,i,reference,i);weight+=w;
    }
    if(edge>12)edgePixels++;
    // Only flag a singleton when the source does not support a local contrast.
    if(body[i+3]&&x&&x+1<width&&y&&y+1<height){
      const near=[i-4,i+4,i-width*4,i+width*4];
      // Contrast reversals along one axis indicate a one-cell interruption.
      // Ignore well-supported marks such as highlights and narrow strokes.
      for(const step of [4,width*4]){
        const a=i-step,b=i+step;
        if(delta(body,a,body,b)<36&&delta(body,i,body,a)>64&&
          delta(reference,i,reference,a)+delta(reference,i,reference,b)<delta(body,i,body,a)){
          teeth++;break;
        }
      }
      if(near.every(j=>delta(body,i,body,j)>56)&&near.some(j=>delta(reference,i,reference,j)<24))isolated++;
    }
  }
  const shape=pct(area?overlap/area:0),color=pct(weight?1-error/(weight*170):0);
  const edges=pct(expected+actual?matched/(expected+actual):1);
  const clean=pct(1-(isolated+teeth)/Math.max(1,edgePixels)*3);
  const score=overlap?Math.round((shape*.2+color*.25+edges*.45+clean*.1)*10)/10:0;
  return {score,edges,color,shape,clean,isolated,teeth};
}

export function referencePixels(p,reconstruct){
  const grid={...p.grid,method:'average'};
  if(grid.output){
    grid.output={...grid.output,adaptive:undefined};
    const layout=samplingLayout(p.source,grid.output);
    if(layout.width!==p.width||layout.height!==p.height)throw Error('格線與畫布不符，請先重建');
    if(!grid.output.crop&&!grid.output.matte&&layout.fit==='contain'&&
       p.source.width/layout.content.width>=3&&p.source.height/layout.content.height>=3){
      const aligned=adaptiveSample(p.source,layout,'reference',grid.alphaThreshold);
      if(aligned)return aligned;
    }
  }
  const raw=reconstruct(p.source,grid);
  if(raw.width!==p.width||raw.height!==p.height)throw Error('格線與畫布不符，請先重建');
  return raw.pixels;
}

export function scoreProject(p,reconstruct,layerId=p.activeLayerId,reference){
  const layer=p.layers.find(l=>l.id===layerId);
  if(!layer || !layer.visible || layer.opacity!==1)throw Error('請選擇可見且不透明度為 100% 的主體圖層');
  reference??=referencePixels(p,reconstruct);
  return quality(p,p.frames[0].cels[layerId],reference);
}
