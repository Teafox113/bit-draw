import {samplingLayout} from './sampling.js';

function region(p,name,x,y,w,h){
  const width=Math.min(w,p.width),height=Math.min(h,p.height);
  return {name,x:Math.min(p.width-width,Math.max(0,Math.round(x-width/2))),
    y:Math.min(p.height-height,Math.max(0,Math.round(y-height/2))),width,height};
}

// Prioritise the face, then concentrations of stroke repairs and residual
// disagreements with the reference. Only three local rectangles leave the worker.
export function attention(p,result,reference){
  const {width:w,height:h}=p,px=p.frames[0].cels[p.activeLayerId],areas=[];
  const {boxes,ink}=result;
  if(boxes.length){
    const l=Math.min(...boxes.map(b=>b.x)),r=Math.max(...boxes.map(b=>b.x+b.width));
    const t=Math.min(...boxes.map(b=>b.y)),b=Math.max(...boxes.map(b=>b.y+b.height));
    areas.push(region(p,'face',(l+r)/2,(t+b)/2,r-l+4,b-t+4));
  }
  const size=Math.max(8,Math.ceil(Math.min(w,h)/6));
  const side=Math.ceil(w/size),length=side*Math.ceil(h/size);
  const block=i=>Math.floor(i%w/size)+side*Math.floor(i/w/size);
  const add=(name,weights)=>{
    let top=0,best;
    for(let i=0;i<length;i++)if(weights[i]>top){
      const x=i%side*size+size/2,y=Math.floor(i/side)*size+size/2;
      const box=region(p,name,x,y,size+4,size+4);
      if(areas.some(b=>box.x+box.width/2>=b.x&&box.x+box.width/2<b.x+b.width&&
        box.y+box.height/2>=b.y&&box.y+box.height/2<b.y+b.height))continue;
      top=weights[i];best=box;
    }
    if(best)areas.push(best);
  };
  const marks=new Uint32Array(length),loss=new Uint32Array(length);
  for(const i of ink)marks[block(i)]++;
  for(let i=0;i<w*h;i++){
    const k=i*4;
    if(!px[k+3]&&!reference[k+3])continue;
    const error=Math.max(...[0,1,2,3].map(c=>Math.abs(px[k+c]-reference[k+c])));
    loss[block(i)]+=Math.max(0,error-60);
  }
  add('ink',marks);add('check',loss);
  if(!areas.length)areas.push(region(p,'center',w/2,h/2,size,size));
  return areas;
}

// Triptych: original, whole-image winner, final body. A fixed cap keeps the
// optional visual response small even when the source is several megapixels.
export function feedbackSheet(p,before,areas){
  const body=p.frames[0].cels[p.activeLayerId],s=p.source;
  const c=samplingLayout(s,p.grid.output).content;
  const width=432,height=areas.length*112,pixels=new Uint8ClampedArray(width*height*4);
  for(let j=0;j<width*height;j++){
    const v=(Math.floor(j%width/8)+Math.floor(j/width/8))%2?49:40;
    pixels.set([v,v+5,v+12,255],j*4);
  }
  areas.forEach((b,index)=>{
    const scale=Math.min(136/b.width,104/b.height);
    for(let y=0;y<112;y++)for(let x=0;x<144;x++){
      const u=(x+.5-72)/scale+b.width/2,v=(y+.5-56)/scale+b.height/2;
      if(u<0||u>=b.width||v<0||v>=b.height)continue;
      const i=4*((b.y+Math.floor(v))*p.width+b.x+Math.floor(u));
      const sx=Math.floor((b.x+u-c.x)*s.width/c.width),sy=Math.floor((b.y+v-c.y)*s.height/c.height);
      for(let col=0;col<3;col++){
        const src=col===0?s.pixels:col===1?before:body;
        if(!col&&(sx<0||sy<0||sx>=s.width||sy>=s.height))continue;
        const k=col?i:(sy*s.width+sx)*4,d=((y+index*112)*width+x+144*col)*4;
        const alpha=src[k+3]/255;
        for(let a=0;a<3;a++)pixels[d+a]=src[k+a]*alpha+pixels[d+a]*(1-alpha);
      }
    }
  });
  return {width,height,pixels};
}
