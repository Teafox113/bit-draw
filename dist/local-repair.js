import {quality} from './quality.js';
import {featureRegions} from './anime-features.js';
import {samplingLayout} from './sampling.js';

const rgb=(p,i)=>[p[4*i],p[4*i+1],p[4*i+2]];
const put=(p,i,c)=>{for(let k=0;k<3;k++)p[4*i+k]=c[k];};
const L=c=>.21*c[0]+.72*c[1]+.07*c[2];
const dist=(a,b)=>Math.abs(a[0]-b[0])*.3+Math.abs(a[1]-b[1])*.5+Math.abs(a[2]-b[2])*.2;
const visible=(p,i)=>p[i*4+3]===255;
function nearest(c,colors){
  let cost=Infinity,best;
  for(const q of colors){
    const d=dist(c,q);
    if(d<cost){cost=d;best=q;}
  }
  return best;
}
function paletteMap(base){
  const palette=new Map();
  for(let i=0;i<base.length/4;i++)if(visible(base,i)){
    const c=rgb(base,i);palette.set(c.join(),c);
  }
  const colors=Array.from(palette.values());
  return {colors,map(c){
    const key=c.join();
    if(!palette.has(key))palette.set(key,nearest(c,colors));
    return palette.get(key);
  }};
}
function each(rect,w,fn){
  for(let y=rect.y;y<rect.y+rect.height;y++)for(let x=rect.x;x<rect.x+rect.width;x++)fn(y*w+x);
}

// Read sub-cell evidence from the immutable original, never generate new marks
// in a blank cell. All passes preserve the alpha mask.
function probe(p){
  const {content:c}=samplingLayout(p.source,p.grid.output),s=p.source;
  return i=>{
    const x=i%p.width-c.x,y=Math.floor(i/p.width)-c.y;
    const taps=[];
    if(x<0||y<0||x>=c.width||y>=c.height)return taps;
    for(let v=0;v<5;v++)for(let u=0;u<5;u++){
      const xx=Math.floor((x+(u+.5)/5)*s.width/c.width);
      const yy=Math.floor((y+(v+.5)/5)*s.height/c.height),j=yy*s.width+xx;
      if(s.pixels[j*4+3]>=128)taps.push(rgb(s.pixels,j));
    }
    return taps;
  };
}

// Compare neighbourhoods as units. Do not mix palettes or candidate silhouettes.
// Gradients crossing a patch boundary are measured against the current canvas.
function choosePatch(w,ids,set,out,options,ref){
  const loss=px=>{
    let cost=0;
    for(const i of ids){
      const a=rgb(px,i),r=rgb(ref,i);
      cost+=dist(a,r);
      for(const j of [i-w,i+w,i-1,i+1]){
        if(!visible(out,j)||!visible(ref,j)||Math.abs(j%w-i%w)>1)continue;
        const d=L(a)-L(rgb(set.has(j)?px:out,j)),target=L(r)-L(rgb(ref,j));
        cost+=Math.abs(d-target)*(set.has(j)?.12:.32);
      }
    }
    return cost;
  };
  let min=loss(out),selected;
  for(const item of options){
    const value=loss(item.pixels);
    if(value+.35*ids.length<min){min=value;selected=item;}
  }
  if(selected)for(const i of ids)put(out,i,rgb(selected.pixels,i));
  return selected?.id;
}

export function mendInk(w,h,pixels,mask,sample,variants){
  const original=pixels.slice(),changes=[];
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x;
    if(mask[i]||!visible(original,i))continue;
    const center=rgb(original,i),light=L(center);
    for(const step of [1,w,w-1,w+1]){
      const a=i-step,b=i+step;
      if(!visible(original,a)||!visible(original,b))continue;
      const left=rgb(original,a),right=rgb(original,b),ink=L(left);
      if(dist(left,right)>22||ink>103||light-ink<53)continue;
      const across=step===1?w:step===w?1:step===w-1?w+1:w-1;
      if([i-across,i+across].every(j=>visible(original,j)&&L(rgb(original,j))<ink+38))continue;
      const taps=sample(i);
      const dark=taps.filter(c=>dist(c,left)<46).length;
      const votes=variants.filter(v=>visible(v.pixels,i)&&dist(rgb(v.pixels,i),left)<30).length;
      // At least a third of the source, or weaker evidence plus corroboration.
      if(taps.length<10||dark/taps.length<(votes>=2?.24:.36))continue;
      if(taps.filter(c=>L(c)>228).length>=3)continue;
      put(pixels,i,left);changes.push(i);break;
    }
  }
  return changes;
}

function restoreFeature(box,w,out,sample,palette){
  const eye=box.name!=='mouth';
  each(box,w,i=>{
    if(!visible(out,i))return;
    const taps=sample(i);
    if(taps.length<10)return;
    const current=rgb(out,i),light=L(current);
    const dark=taps.filter(c=>L(c)<88);
    const bright=taps.filter(c=>L(c)>220&&Math.min(...c)>196);
    // A small specular highlight may have been lost to majority voting.
    if(eye&&box.width>=5&&i===box.cy*w+box.cx&&bright.length&&light<199){
      const best=nearest(bright[0],palette.colors);
      if(L(best)>195)put(out,i,best);
      return;
    }
    if(bright.length>=3&&light>185)return;
    if(dark.length>=taps.length*(eye?.42:.31)&&light>115){
      put(out,i,palette.map(dark.sort((a,b)=>L(a)-L(b))[Math.floor(dark.length/2)]));
    }else if(!eye){
      const warm=taps.filter(([r,g,b])=>r-g>55&&b>=g-15);
      if(warm.length>=taps.length*.36&&light>=85)put(out,i,palette.map(warm[0]));
    }
  });
}


// Rare iris and mouth colours are often displaced by several almost identical
// background shades. Reuse only near-duplicate slots, never exceed the budget.
function featurePalette(out,limit){
  const counts=new Map(),colors=new Map();
  for(let i=0;i<out.length/4;i++)if(visible(out,i)){
    const c=rgb(out,i),key=c.join();
    counts.set(key,(counts.get(key)??0)+1);colors.set(key,c);
  }
  const reserved=new Set();
  return c=>{
    const existing=nearest(c,colors.values());
    // A sticker may already share a colour with the body. Keep that overlap.
    if(colors.size>limit||dist(c,existing)<17)return existing;
    if(colors.size>=limit){
      let best=Infinity,drop,replacement;
      for(const [key,a] of colors)if(!reserved.has(key))for(const b of colors.values()){
        if(a===b)continue;
        const d=dist(a,b),cost=d*d*counts.get(key);
        if(d<12&&cost<best){best=cost;drop=key;replacement=b;}
      }
      if(!drop)return existing;
      const old=colors.get(drop);
      for(let i=0;i<out.length/4;i++)if(visible(out,i)&&!dist(rgb(out,i),old))put(out,i,replacement);
      counts.set(replacement.join(),counts.get(replacement.join())+counts.get(drop));
      colors.delete(drop);
    }
    colors.set(c.join(),c);reserved.add(c.join());
    return c;
  };
}

function protectAccents(p,out,boxes,sample,limit){
  if(!boxes.length)return;
  const reserve=featurePalette(out,limit),w=p.width;
  const median=items=>items.sort((a,b)=>L(a)-L(b))[Math.floor(items.length/2)];
  const irises=[],lips=[],lights=[];
  for(const box of boxes){
    const eye=box.name!=='mouth';
    const mid=box.cy*w+box.cx;
    if(eye&&box.width>=5&&visible(out,mid)){
      const white=sample(mid).filter(c=>Math.min(...c)>205);
      if(white.length)lights.push([mid,median(white)]);
    }
    each(box,w,i=>{
      if(!visible(out,i)||eye&&i===mid)return;
      const x=i%w,y=Math.floor(i/w);
      if(eye&&(y<box.cy||y-box.cy>box.height*.4||Math.abs(x-box.cx)>Math.max(1,box.width*.2)))return;
      const taps=sample(i);
      const accent=taps.filter(([r,g,b])=>eye?
        (Math.max(r,g,b)-Math.min(r,g,b)>62&&Math.max(r,g,b)<242&&
        (Math.max(g,b)>r+20||r>g+36&&g>b+14&&r<211)):
        (r>g+45&&b>g-29&&r>124&&r<252));
      if(accent.length>=Math.max(4,taps.length*(eye?.18:.2))){
        (eye?irises:lips).push([i,median(accent),accent.length]);
      }
    });
  }
  for(const group of [irises,lips,lights]){
    if(!group.length)continue;
    const c=reserve(median(group.map(v=>v[1])));
    for(const [i,src,count] of group){
      if(dist(c,src)>55)continue;
      if(group===lights&&L(c)<200)continue;
      if(group!==lights&&count<(group===lips?14:8)&&L(rgb(out,i))<66)continue;
      put(out,i,c);
    }
  }
}


// Trace the inner edge only. A thin drawn contour can occupy less than half
// of a target cell and disappear entirely under majority sampling.
function traceRim(p,out,mask,sample,ink){
  const w=p.width,h=p.height,src=out.slice(),palette=paletteMap(src);
  const corners=[0,w-1,w*(h-1),w*h-1];
  const bg=rgb(src,0);
  const flat=corners.every(i=>visible(src,i)&&dist(bg,rgb(src,i))<12);
  const exterior=i=>!visible(src,i)||(flat&&dist(bg,rgb(src,i))<17);
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x;
    if(mask[i]||exterior(i)||L(rgb(src,i))<86)continue;
    const near=[i-1,i+1,i-w,i+w];
    if(!near.some(exterior)||near.filter(exterior).length>2)continue;
    const taps=sample(i);
    if(taps.length<10)continue;
    const dark=taps.filter(c=>L(c)<72&&L(c)<L(rgb(src,i))-42);
    if(dark.length<Math.max(5,taps.length*.24))continue;
    const line=palette.map(dark[Math.floor(dark.length/2)]);
    if(L(line)>85)continue;
    const joined=[...near,i-w-1,i+w-1,i-w+1,i+w+1].some(j=>
      !exterior(j)&&dist(rgb(src,j),line)<30);
    if(!joined&&dark.length<taps.length*.34)continue;
    put(out,i,line);ink.push(i);
  }
}

function restoreEyes(p,out,boxes,sample){
  const colors=paletteMap(out).colors,w=p.width;
  for(const box of boxes.slice(0,2)){
    const i=box.cy*w+box.cx;
    if(!visible(out,i)||box.width<5)continue;
    const taps=sample(i),high=taps.find(c=>Math.min(...c)>205);
    if(!high)continue;
    const white=nearest(high,colors);
    if(L(white)<200)continue;
    // Keep a neighbouring iris/pupil if the highlight takes its only cell.
    const near=[i+w,i-w,i-1,i+1].filter(j=>visible(out,j));
    const support=near.map(j=>({j,dark:sample(j).filter(c=>L(c)<85)}))
      .sort((a,b)=>b.dark.length-a.dark.length);
    if(!support[0]?.dark.length)continue;
    if(!near.some(j=>L(rgb(out,j))<85))put(out,support[0].j,nearest(support[0].dark[0],colors));
    put(out,i,white);
    const lower=i+w;
    if(!visible(out,lower))continue;
    const lowTaps=sample(lower);
    const dark=lowTaps.filter(c=>L(c)<73);
    if(dark.length>=7&&box.width>=7)put(out,lower,nearest(dark[0],colors));
  }
}

export function refineLocal(p,c,variants,reference,baseline){
  const {width:w,height:h}=p,out=p.frames[0].cels[p.activeLayerId],base=out.slice();
  const palette=paletteMap(base),mask=new Uint8Array(w*h),sample=probe(p);
  const boxes=c.features===false?[]:featureRegions(p);
  for(const box of boxes)each(box,w,i=>mask[i]=1);
  for(const item of variants){
    const px=item.pixels;
    for(let i=0;i<w*h;i++)if(visible(base,i)){
      put(px,i,visible(px,i)?palette.map(rgb(px,i)):rgb(base,i));
      px[i*4+3]=255;
    }
  }
  const used={},size=Math.max(5,Math.ceil(Math.max(w,h)/12));
  const patch=(box,face)=>{
    const ids=[];
    each(box,w,i=>{if(visible(out,i)&&visible(reference,i)&&(face||!mask[i]))ids.push(i);});
    if(ids.length<2)return;
    const id=choosePatch(w,ids,new Set(ids),out,variants,reference);
    if(id)used[id]=(used[id]??0)+1;
  };
  for(let y=0;y<h;y+=size)for(let x=0;x<w;x+=size)
    patch({x,y,width:Math.min(w-x,size),height:Math.min(h-y,size)},false);
  for(const box of boxes){
    patch(box,true);
    restoreFeature(box,w,out,sample,palette);
  }
  protectAccents(p,out,boxes,sample,c.maxColors-(c.sticker?2:0));
  restoreEyes(p,out,boxes,sample);
  const ink=c.ink===false?[]:mendInk(w,h,out,mask,sample,variants);
  let fallback;
  if(c.ink!==false){
    const gaps=ink.length,previous=out.slice();
    traceRim(p,out,mask,sample,ink);
    if(ink.length>gaps&&quality(p,out,reference).score<baseline){
      for(let i=gaps;i<ink.length;i++)put(out,ink[i],rgb(previous,ink[i]));
      ink.length=gaps;fallback='rim';
    }
  }
  if(quality(p,out,reference).score<baseline){
    for(let i=0;i<base.length;i++)out[i]=base[i];
    ink.length=0;fallback='global';
  }
  let changed=0,facePixels=0;
  for(let i=0;i<w*h;i++)if(dist(rgb(out,i),rgb(base,i))){
    changed++;facePixels+=mask[i];
  }
  return {base,boxes,ink,summary:{...(fallback?{fallback}:{}),used:fallback==='global'?{}:used,features:boxes.length,facePixels,ink:ink.length,changed}};
}

export {rgb,put,L,dist,visible,nearest,paletteMap,each,probe};
