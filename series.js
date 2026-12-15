import {encodeMask,labelState,validateLabels} from './semantic-regions.js';
import {rgb,put,L,dist,visible,nearest,probe,each} from './local-repair.js';

export const parts={
  hair:['頭髮','#8979ed'],skin:['皮膚','#ffab82'],eyes:['眼睛','#65edf7'],
  mouth:['嘴部','#ec4899'],clothes:['服裝','#32ad86'],accessory:['配件','#fbc447'],
  shadow:['陰影','#546984'],outline:['輪廓','#1c142c'],background:['背景','#adb3b5']
};
const hex=c=>'#'+c.map(n=>n.toString(16).padStart(2,'0')).join('');
const parse=s=>[1,3,5].map(i=>parseInt(s.slice(i,i+2),16));
const unique=a=>[...new Set(a)];
const skin=([r,g,b])=>r>144&&g>85&&r-g>=16&&r-g<107&&g-b>=6&&g-b<77&&b>58;
const chroma=c=>Math.max(...c)-Math.min(...c);
const median=a=>a.sort((a,b)=>L(a)-L(b))[a.length>>1];
const adjacent=(i,w)=>[i-w,i+w,i%w?i-1:-1,i%w<w-1?i+1:-1];

function components(mask,w){
  const groups=[],seen=new Uint8Array(mask.length);
  for(let i=0;i<mask.length;i++)if(mask[i]&&!seen[i]){
    const group=[i];seen[i]=1;
    for(const j of group)for(const k of adjacent(j,w))if(mask[k]&&!seen[k]){
      group.push(k);seen[k]=1;
    }
    groups.push(group);
  }
  return groups.sort((a,b)=>b.length-a.length);
}
function bounds(ids,w){
  let x=w,y=Infinity,r=0,b=0;
  for(const i of ids){
    const u=i%w,v=Math.floor(i/w);
    x=Math.min(x,u);y=Math.min(y,v);r=Math.max(u,r);b=Math.max(v,b);
  }
  return {x,y,width:r-x+1,height:b-y+1};
}

// Colour evidence near the largest upper skin component is also usable in
// profile, when the paired-eye detector cannot produce two landmarks.
function landmarks(p,body,face,boxes,enabled){
  const w=p.width,h=p.height,marks=new Map(),sample=probe(p),found=[];
  if(!enabled)return {marks,boxes:[]};
  if(face){
    const candidates=new Uint8Array(w*h),spots=new Map();
    const side=Math.max(2,Math.round(face.width*.22));
    const x=Math.max(0,face.x-side),y=Math.max(0,face.y-side);
    const right=Math.min(w,face.x+face.width+side),bottom=Math.min(h,face.y+Math.ceil(face.height*.72));
    for(let v=y;v<bottom;v++)for(let u=x;u<right;u++){
      const i=v*w+u;
      if(!visible(body,i))continue;
      const taps=sample(i);
      const white=taps.filter(c=>Math.min(...c)>211);
      const iris=taps.filter(([r,g,b])=>g>r+39&&b>r+42&&g>=b-64&&g>80);
      if(white.length>=3||iris.length>=5){
        candidates[i]=1;spots.set(i,{white,iris});
      }
    }
    for(const ids of components(candidates,w)){
      const b=bounds(ids,w);
      if(b.width>face.width*.67+1||b.height>face.height*.65+1||
        !ids.some(i=>spots.get(i).white.length>=3)||!ids.some(i=>spots.get(i).iris.length>=4))continue;
      const cx=b.x+(b.width>>1),cy=b.y+(b.height>>1);
      for(const i of ids){
        const {white,iris}=spots.get(i);
        if(white.length>=8&&white.length>=iris.length)marks.set(i,median(white));
        else if(iris.length>=7)marks.set(i,median(iris));
      }
      // Where supported, restore a dark lid above the iris.
      for(const i of ids){
        const up=i-w;
        if(!visible(body,up)||candidates[up]||spots.get(i).iris.length<5)continue;
        const dark=sample(up).filter(c=>L(c)<64);
        if(dark.length>=9&&L(rgb(body,up))>94)marks.set(up,median(dark));
      }
      found.push({...b,cx,cy});
      if(found.length===2)break;
    }
  }
  // Bound the number of new shades independently of the size of the face.
  const pools=[[],[],[],[],[]];
  const slot=c=>L(c)<60?4:Math.min(...c)>210?0:c[0]>c[1]+60?1:L(c)>123?2:3;
  for(const c of marks.values())pools[slot(c)].push(c);
  const picks=pools.map(a=>a.length?median(a):null);
  for(const [i,c] of marks)marks.set(i,picks[slot(c)]);
  if(boxes.length)return {marks,boxes};
  found.sort((a,b)=>a.cx-b.cx);
  found.forEach((b,j)=>b.name=found.length===1?'eye':j?'right':'left');
  if(found.length&&face){
    const lips=[],red=[];
    for(let y=face.y+Math.floor(face.height*.56);y<face.y+face.height;y++)
      for(let x=face.x;x<face.x+face.width;x++){
        const i=y*w+x;
        if(!visible(body,i))continue;
        const pink=sample(i).filter(([r,g,b])=>r>130&&r-g>60&&b>g-17&&b>52);
        if(pink.length>=8){lips.push(i);red.push(median(pink));}
      }
    if(lips.length){
      const b=bounds(lips,w),tone=median(red);
      for(const i of lips)marks.set(i,tone);
      if(b.width<=face.width*.65&&b.height<=face.height*.48)
        found.push({...b,name:'mouth',cx:b.x+(b.width>>1),cy:b.y+(b.height>>1)});
      else for(const i of lips)marks.delete(i);
    }
  }
  return {marks,boxes:found};
}

function family(a,b,threshold){
  if(!b)return false;
  if(chroma(b)<28)return chroma(a)<43&&Math.abs(L(a)-L(b))<90;
  if(chroma(a)<18)return false;
  const n=c=>c.map(v=>(v-Math.min(...c))/chroma(c));
  const ua=n(a),ub=n(b);
  return ua.reduce((d,v,k)=>d+(v-ub[k])**2,0)<threshold;
}
function dominant(list){
  const hist=new Map();
  for(const c of list){
    const k=hex(c);
    hist.set(k,(hist.get(k)??0)+Math.min(1,chroma(c)/32+.2));
  }
  const best=[...hist].sort((a,b)=>b[1]-a[1])[0];
  return best&&parse(best[0]);
}

function segment(p,boxes,enabled,width,style){
  const w=p.width,h=p.height,body=p.frames[0].cels[p.activeLayerId];
  const foreground=new Uint8Array(w*h),rim=new Uint8Array(w*h),warm=new Uint8Array(w*h);
  const bg=rgb(body,0),flat=[0,w-1,w*h-w,w*h-1].every(i=>visible(body,i)&&dist(bg,rgb(body,i))<12);
  const ids=[],roles=Array(w*h);
  for(let i=0;i<w*h;i++)if(visible(body,i)){
    if(flat&&dist(bg,rgb(body,i))<14)roles[i]='background';
    else{foreground[i]=1;ids.push(i);}
  }
  if(ids.length===0)throw Error('找不到角色，請先確認背景');
  const frame=bounds(ids,w),v=i=>(Math.floor(i/w)-frame.y)/frame.height;
  for(const i of ids){
    if(v(i)<.58&&skin(rgb(body,i)))warm[i]=1;
    if(width&&adjacent(i,w).some(j=>!foreground[j]))rim[i]=1;
  }
  if(width===2)for(const i of ids)if(!rim[i]&&adjacent(i,w).some(j=>rim[j]===1))rim[i]=2;
  const group=components(warm,w)[0];
  const face=group?.length>=Math.max(4,ids.length*.007)?bounds(group,w):null;
  const marks=landmarks(p,body,face,boxes,enabled);
  for(const b of marks.boxes)each(b,w,i=>{
    if(foreground[i]&&!skin(rgb(body,i)))roles[i]=b.name==='mouth'?'mouth':'eyes';
  });
  for(const [i,c] of marks.marks)if(foreground[i]){
    put(body,i,c);roles[i]=c[0]>c[1]+60?'mouth':'eyes';
  }
  const neck=face?Math.min(.8,(face.y+face.height-frame.y)/frame.height):.35;
  const hair=[],clothes=[];
  for(const i of ids){
    const c=rgb(body,i);
    if(rim[i]||roles[i]||skin(c)||L(c)<32)continue;
    if(v(i)<neck*.78)hair.push(c);
    else if(v(i)>neck+.04&&v(i)<Math.min(.93,neck+.35))clothes.push(c);
  }
  const top=dominant(hair),mid=dominant(clothes);
  const swatches=['hair','clothes','accessory','skin','shadow'].flatMap(role=>
    (style?.ramps[role]??[]).map(s=>({role,color:parse(s)})));
  for(const i of ids){
    const c=rgb(body,i),y=v(i);
    if(rim[i])roles[i]='outline';
    else if(!roles[i]){
      if(skin(c))roles[i]='skin';
      else if(L(c)<31||L(c)<54&&chroma(c)<51)roles[i]='shadow';
      else if(y<neck+.1&&family(c,top,.23))roles[i]='hair';
      else if(y<.81&&family(c,mid,.031))roles[i]='clothes';
      else roles[i]='accessory';
      // A lifted boot can be at waist height. Stronger reference evidence
      // can override clothing vs. accessory, never the face or silhouette.
      if(roles[i]==='clothes'||roles[i]==='accessory'){
        let match=roles[i],best=Infinity,own=Infinity;
        for(const entry of swatches){
          const d=dist(c,entry.color);
          if(entry.role===roles[i])own=Math.min(own,d);
          if(d<best){best=d;match=entry.role;}
        }
        if(best<22&&best+9<own&&['clothes','accessory'].includes(match))roles[i]=match;
      }
    }
  }
  return {roles,boxes:marks.boxes,face,flat};
}

// Fit one shared palette. Merge redundant shades by population-weighted
// distance, reserving the contour and scarce eye/mouth colour evidence.
function learn(body,roles,line,limit){
  const bins=new Map(),protectedKeys=new Set([line.color]);
  const samples={};
  for(let i=0;i<roles.length;i++)if(roles[i]){
    const role=roles[i],k=role==='outline'?line.color:hex(rgb(body,i));
    bins.set(k,(bins.get(k)??0)+1);
    (samples[role]??=new Set()).add(k);
    if((role==='eyes'||role==='mouth')&&L(parse(k))>75)protectedKeys.add(k);
  }
  // Consolidate rare subpixel samples before reducing the global palette.
  const representatives=[];
  for(const [k,n] of [...bins].sort((a,b)=>b[1]-a[1])){
    const c=parse(k);
    const hit=representatives.find(b=>dist(b.c,c)<10&&k!==line.color);
    if(hit)hit.n+=n;
    else representatives.push({k,c,n});
  }
  while(representatives.length>limit){
    let pos=-1,cost=Infinity,near;
    for(const [i,a] of representatives.entries())if(a.k!==line.color){
      for(const b of representatives)if(a!==b){
        const loss=dist(a.c,b.c)**2*a.n*(protectedKeys.has(a.k)?24:1);
        if(loss<cost){pos=i;cost=loss;near=b;}
      }
    }
    near.n+=representatives[pos].n;representatives.splice(pos,1);
  }
  const colors=representatives.map(a=>a.c);
  const ramps={};
  for(const [role,set] of Object.entries(samples)){
    ramps[role]=unique([...set].map(k=>hex(nearest(parse(k),colors)))).sort((a,b)=>L(parse(a))-L(parse(b)));
  }
  return {version:1,line,ramps};
}

export function series(p,c,boxes){
  const body=p.frames[0].cels[p.activeLayerId],before=body.slice();
  const line=c.style?.line??c.line??{width:1,color:'#27162f'};
  const limit=c.maxColors-(c.sticker?2:0);
  const {roles,boxes:located,face,flat}=segment(p,boxes,c.features!==false,line.width,c.style);
  const style=c.style??learn(body,roles,line,limit);
  const keys=unique(Object.values(style.ramps).flat().map(s=>s.toLowerCase()));
  if(!keys.length||keys.length>limit)throw Error('共用色盤超過可用色數，請調高上限');
  if(line.width&&!keys.includes(line.color.toLowerCase()))throw Error('色盤缺少輪廓色');
  const all=keys.map(parse),ramps=Object.fromEntries(Object.entries(style.ramps).map(([k,v])=>[k,v.map(parse)]));
  const ids={},miss=new Set(),cache=new Map(),map=new Uint8ClampedArray(body.length);
  let changed=0;
  for(let i=0;i<roles.length;i++)if(roles[i]){
    const role=roles[i],original=rgb(body,i),key=role+hex(original);
    (ids[role]??=[]).push(i);
    if(!cache.has(key)){
      const group=ramps[role];
      const best=nearest(original,all),choice=group&&nearest(original,group);
      // An unseen trim or highlight can fall back to a closer shared shade.
      if(!choice)miss.add(role);
      cache.set(key,role==='outline'?parse(line.color):
        choice&&dist(original,choice)<=dist(original,best)+17?choice:best);
    }
    put(body,i,cache.get(key));
    if(dist(rgb(before,i),rgb(body,i)))changed++;
    put(map,i,parse(parts[role][1]));map[4*i+3]=255;
  }
  const old=labelState(p),state={version:1,serial:old.serial,labels:old.labels.filter(l=>!l.series)};
  const counts={};
  for(const [category,list] of Object.entries(ids)){
    counts[category]=list.length;
    state.labels.push({id:'label-'+(++state.serial),name:parts[category][0],category,
      layerId:p.activeLayerId,width:p.width,height:p.height,series:true,stale:false,
      palette:unique(list.map(i=>hex(rgb(body,i)))),paletteName:'系列',runs:encodeMask(list)});
  }
  p.metadata.extensions.regionLabels=state;
  p.metadata.extensions.series={style,boxes:located,layerId:p.activeLayerId};
  validateLabels(p);
  const eyes=located.filter(b=>b.name!=='mouth').length;
  return {map,summary:{style,counts,changed,eyes,missing:[...miss],flat,face:!!face}};
}
