import {adaptiveSample} from './adaptive-grid.js';
import {decodeMatte} from './subject-mask.js';
export const MAX_NATIVE=1024;
export function samplingLayout(source,o){
  const {width,height,fit='contain',padding=0}=o??{};
  if(o?.adaptive!==undefined&&(!['adaptive','detail','clean'].includes(o.adaptive)||fit!=='contain'||o.crop||o.matte))throw Error('局部格線只接受完整原圖與等比例取樣');
  if(o?.matte)decodeMatte(o.matte);
  if(![width,height].every(v=>Number.isInteger(v)&&v>=1&&v<=MAX_NATIVE))throw Error('精確寬高需為 1–1024 px');
  if(!['contain','cover','stretch'].includes(fit)||!Number.isInteger(padding)||padding<0||padding*2>=Math.min(width,height))throw Error('縮放方式或留白範圍無效');
  const crop=o.crop??{x:0,y:0,width:source.width,height:source.height};
  if(![crop.x,crop.y,crop.width,crop.height].every(Number.isInteger)||crop.x<0||crop.y<0||crop.width<1||crop.height<1||crop.x+crop.width>source.width||crop.y+crop.height>source.height)throw Error('原圖裁切範圍無效');
  let sx=crop.x,sy=crop.y,sw=crop.width,sh=crop.height,dw=width-padding*2,dh=height-padding*2;
  if(fit==='contain'){const scale=Math.min(dw/sw,dh/sh);dw=Math.max(1,Math.round(sw*scale));dh=Math.max(1,Math.round(sh*scale));}
  if(fit==='cover'){const ratio=dw/dh;if(sw/sh>ratio){const next=sh*ratio;sx+=(sw-next)/2;sw=next;}else{const next=sw/ratio;sy+=(sh-next)/2;sh=next;}}
  return {width,height,source:{x:sx,y:sy,width:sw,height:sh},content:{x:Math.floor((width-dw)/2),y:Math.floor((height-dh)/2),width:dw,height:dh},fit,padding};
}
export function validateProtect(regions,width,height){
  if(!Array.isArray(regions)||regions.length>32||regions.some(r=>!r||![r.x,r.y,r.width,r.height].every(Number.isInteger)||r.x<0||r.y<0||r.width<1||r.height<1||r.x+r.width>width||r.y+r.height>height))throw Error('細節保護需為最多 32 個畫布內矩形');return regions;
}
export function protectionMask(regions,w,h){validateProtect(regions,w,h);const mask=new Uint8Array(w*h);for(const r of regions)for(let y=r.y;y<r.y+r.height;y++)mask.fill(1,y*w+r.x,y*w+r.x+r.width);return mask;}
// Area-weighted source samples: exact output pixels, independent of export zoom.
export function validateDetailStrength(value=35){if(!Number.isFinite(value)||value<0||value>100)throw Error('細節強度需為 0–100');return value;}
export function sampleExact(source,grid,{protect=[],onlyProtected=false,detailMode='strong',detailStrength=35}={}){
  if(!['balanced','strong','crisp','natural'].includes(detailMode))throw Error('細節模式需 balanced/strong/crisp/natural');
  validateDetailStrength(detailStrength);
  const layout=samplingLayout(source,grid.output),{width:w,height:h,content:d,source:s}=layout,px=new Array(w*h*4).fill(0),src=source.pixels,mask=protectionMask(protect,w,h);
  if(grid.output.adaptive&&!onlyProtected&&!protect.length)return adaptiveSample(source,layout,grid.output.adaptive,grid.alphaThreshold);
  const natural=detailMode==='natural',means=natural?new Float32Array(w*h*3):null,range=natural?new Float32Array(w*h*2):null,luma=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722;
  const matte=grid.output.matte,foreground=matte?decodeMatte(matte):null,inside=(x,y)=>!foreground||foreground[Math.min(matte.height-1,Math.floor(y/source.height*matte.height))*matte.width+Math.min(matte.width-1,Math.floor(x/source.width*matte.width))];
  for(let y=d.y;y<d.y+d.height;y++)for(let x=d.x;x<d.x+d.width;x++){
    if(onlyProtected&&!mask[y*w+x]&&!natural)continue;
    const x0=s.x+(x-d.x)*s.width/d.width,x1=s.x+(x+1-d.x)*s.width/d.width,y0=s.y+(y-d.y)*s.height/d.height,y1=s.y+(y+1-d.y)*s.height/d.height,pos=y*w+x,groups=new Map();let weight=0,sum=[0,0,0],center;
    if(grid.method==='center'&&!mask[pos]){const xx=Math.min(source.width-1,Math.floor((x0+x1)/2)),yy=Math.min(source.height-1,Math.floor((y0+y1)/2)),i=(yy*source.width+xx)*4;if(src[i+3]>=grid.alphaThreshold&&inside(xx,yy))center=src.slice(i,i+3);}
    else for(let yy=Math.max(0,Math.floor(y0));yy<Math.min(source.height,Math.ceil(y1));yy++)for(let xx=Math.max(0,Math.floor(x0));xx<Math.min(source.width,Math.ceil(x1));xx++){
      const i=(yy*source.width+xx)*4;if(src[i+3]<grid.alphaThreshold||!inside(xx,yy))continue;const a=(Math.min(x1,xx+1)-Math.max(x0,xx))*(Math.min(y1,yy+1)-Math.max(y0,yy));if(a<=0)continue;weight+=a;
      for(let k=0;k<3;k++)sum[k]+=src[i+k]*a;
      if(grid.method==='dominant'||mask[pos]){const key=(src[i]>>3)*1024+(src[i+1]>>3)*32+(src[i+2]>>3),g=groups.get(key)??[0,0,0,0];g[0]+=a;for(let k=0;k<3;k++)g[k+1]+=src[i+k]*a;groups.set(key,g);}
    }
    let color=center;if(natural&&center)means.set(center,pos*3);
    if(weight>0&&weight>=(x1-x0)*(y1-y0)*.5){color=sum.map(v=>v/weight);if(grid.method==='dominant'){let best=[0];for(const g of groups.values())if(g[0]>best[0])best=g;color=best.slice(1).map(v=>v/best[0]);}
      if(natural){const mean=sum.map(v=>v/weight);means.set(mean,pos*3);if(mask[pos]){color=mean;let lo=Infinity,hi=-Infinity;for(const g of groups.values()){const L=luma(g.slice(1).map(v=>v/g[0]));lo=Math.min(lo,L);hi=Math.max(hi,L);}range[pos*2]=lo;range[pos*2+1]=hi;}}
      if(mask[pos]&&!natural){const luminance=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722,mean=sum.map(v=>v/weight),average=luminance(mean);let candidate=null,low=average;for(const g of groups.values())if(g[0]/weight>=.08){const rgb=g.slice(1).map(v=>v/g[0]),lum=luminance(rgb);if(lum<low){low=lum;candidate=rgb;}}if(candidate&&average-low>35){const strength=detailMode==='strong'?1:Math.min(.6,48/(average-low));color=mean.map((v,k)=>v*(1-strength)+candidate[k]*strength);}}
      if(mask[pos]&&detailMode==='crisp'){
        // Preserve actual light/dark clusters in a cell; never invent eyes or draw a face template.
        const mean=sum.map(v=>v/weight),luma=c=>c[0]*.2126+c[1]*.7152+c[2]*.0722,L=luma(mean),dark=[0,0,0,0],light=[0,0,0,0];
        for(const g of groups.values()){const rgb=g.slice(1).map(v=>v/g[0]),v=luma(rgb),target=v<L-28?dark:v>L+40?light:null;if(target)for(let k=0;k<4;k++)target[k]+=g[k];}
        const chosen=L<155&&light[0]/weight>=.14?light:dark[0]/weight>=.14?dark:null;
        if(chosen){const rgb=chosen.slice(1).map(v=>v/chosen[0]),strength=Math.min(.9,.55+chosen[0]/weight);color=mean.map((v,k)=>v*(1-strength)+rgb[k]*strength);}
      }
    }
    if(color)for(let k=0;k<4;k++)px[pos*4+k]=k===3?255:Math.round(color[k]);
  }
  if(natural){
    // Start at area means. A bounded, continuous luminance correction avoids choosing
    // opposite minority clusters in adjacent cells. Never sharpen across transparency.
    const amount=detailStrength/100;
    for(let y=d.y;y<d.y+d.height;y++)for(let x=d.x;x<d.x+d.width;x++){
      const i=y*w+x;if(!mask[i]||!px[i*4+3])continue;const mean=means.subarray(i*3,i*3+3),L=luma(mean);let sum=0,n=0;
      for(const [xx,yy]of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]])if(xx>=d.x&&xx<d.x+d.width&&yy>=d.y&&yy<d.y+d.height){const j=yy*w+xx;if(px[j*4+3]){sum+=luma(means.subarray(j*3,j*3+3));n++;}}
      // Bound correction by both the source cell's lightness range and 12 levels.
      const delta=n?Math.max(Math.max(-12*amount,range[i*2]-L),Math.min(Math.min(12*amount,range[i*2+1]-L),(L-sum/n)*amount)):0;
      for(let k=0;k<3;k++)px[i*4+k]=Math.round(Math.max(0,Math.min(255,mean[k]+delta)));
    }
    if(onlyProtected)for(let i=0;i<w*h;i++)if(!mask[i])px.fill(0,i*4,i*4+4);
  }
  return {width:w,height:h,pixels:px};
}
