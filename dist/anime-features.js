import {analysisRaster} from './auto-focus.js';
import {samplingLayout} from './sampling.js';

// Look for pairs of small bright components enclosed by dark iris/eyelid pixels.
// Positions are estimates for a single anime character, not face identities.
const luma=(p,i)=>.21*p[i]+.72*p[i+1]+.07*p[i+2];
function highlights({pixels:p,width:w,height:h}){
  const mask=new Uint8Array(w*h),spots=[];
  for(let n=0;n<mask.length;n++){
    const i=n*4,low=Math.min(p[i],p[i+1],p[i+2]);
    if(p[i+3]>160&&low>205&&Math.max(p[i],p[i+1],p[i+2])-low<40)mask[n]=1;
  }
  for(let n=0;n<mask.length;n++)if(mask[n]){
    const queue=[n];mask[n]=0;
    let l=w,r=0,t=h,b=0;
    for(const j of queue){
      const x=j%w,y=Math.floor(j/w);
      l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
      for(const k of [j-w,j+w,x?j-1:-1,x<w-1?j+1:-1])if(mask[k]){
        mask[k]=0;queue.push(k);
      }
    }
    const size=Math.max(r-l+1,b-t+1);
    if(t>h*.74||size<2||size>Math.min(w,h)*.06||queue.length<.5*size*size)continue;
    const x=(l+r+1)/2,y=(t+b+1)/2;
    let dark=0;
    for(let a=0;a<16;a++){
      const u=Math.floor(x+Math.cos(a*Math.PI/8)*size*.92);
      const v=Math.floor(y+Math.sin(a*Math.PI/8)*size*.92),i=(v*w+u)*4;
      if(u>=0&&u<w&&p[i+3]>160&&luma(p,i)<118)dark++;
    }
    if(dark>=9)spots.push({x,y,size,dark});
  }
  return spots.sort((a,b)=>b.dark-a.dark||b.size-a.size).slice(0,48);
}
export function locateFeatures(source){
  const raster=analysisRaster(source,400),{pixels:p,width:w,height:h}=raster;
  const spots=highlights(raster);
  let best=null;
  for(const a of spots)for(const b of spots){
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
    if(dx<w*.065||dx>w*.52||Math.abs(dy)>dx*.44||
       Math.min(a.size,b.size)<Math.max(a.size,b.size)*.5||
       Math.max(a.size,b.size)>d*.21||Math.min(a.size,b.size)<d*.032)continue;
    const point=(u,v)=>({x:(a.x+b.x)/2+u*dx-v*dy,y:(a.y+b.y)/2+u*dy+v*dx});
    let skin=0,count=0,weight=0,mx=0,my=0;
    for(let u=-.38;u<=.39;u+=.04)for(let v=.08;v<1.04;v+=.04){
      const q=point(u,v);
      if(q.x<0||q.y<0||q.x>=w||q.y>=h)continue;
      const i=(Math.floor(q.y)*w+Math.floor(q.x))*4;
      if(p[i+3]<160)continue;
      const [red,g,blue]=[p[i],p[i+1],p[i+2]];
      if(red>80&&red-g>9&&g-blue>6&&red-g<118)skin++;
      count++;
      if(v>.44&&Math.abs(u)<.31&&(luma(p,i)<98||red-g>48&&blue>g-14)){
        const k=1-Math.abs(v-.73);
        weight+=k;mx+=q.x*k;my+=q.y*k;
      }
    }
    if(count<240||skin/count<.32||weight<4)continue;
    const score=a.dark+b.dark+12*skin/count-6*Math.abs(dy/dx)+Math.min(4,weight/10);
    if(!best||score>best.score)best={a,b,mouth:{x:mx/weight,y:my/weight},d,score,w,h};
  }
  return best;
}
export function featureRegions(p){
  const found=locateFeatures(p.source);
  if(!found)return [];
  const {a,b,mouth,d,w,h}=found,{content:c}=samplingLayout(p.source,p.grid.output);
  const scale=Math.min(c.width/w,c.height/h);
  if(scale*d<4)return [];
  return [a,b,mouth].map(({x,y},k)=>{
    const cx=c.x+x*c.width/w,cy=c.y+y*c.height/h;
    const rw=d*scale*(k===2?.32:.34),rh=d*scale*(k===2?.23:.32);
    const l=Math.max(0,Math.floor(cx-rw)),t=Math.max(0,Math.floor(cy-rh));
    return {name:['left','right','mouth'][k],x:l,y:t,width:Math.min(p.width,Math.ceil(cx+rw))-l,
      height:Math.min(p.height,Math.ceil(cy+rh))-t,cx:Math.floor(cx),cy:Math.floor(cy)};
  });
}
