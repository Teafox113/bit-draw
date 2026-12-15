import {rgb,put,L,dist,visible,nearest,paletteMap,each,probe} from './local-repair.js';
import {quality} from './quality.js';

const key=c=>c[0]*65536+c[1]*256+c[2];
const hex=c=>'#'+key(c).toString(16).padStart(6,'0');
const parse=s=>[1,3,5].map(j=>parseInt(s.slice(j,j+2),16));
const median=a=>a.sort((a,b)=>L(a)-L(b))[Math.floor(a.length/2)];
const count=(base,out)=>{let n=0;for(let i=0;i<base.length;i+=4)
  if(base[i]!==out[i]||base[i+1]!==out[i+1]||base[i+2]!==out[i+2])n++;return n;};

// A local colour reversal is expendable only if it has little source support.
// Test all 8 neighbours before removing corners. Adjacent changes cannot
// invalidate each other's support in the same pass.
export function tidy(w,h,out,ref,allowed){
  const before=out.slice(),touched=new Uint8Array(w*h),changes=[];
  const offsets=[-w,-w+1,1,w+1,w,w-1,-1,-w-1];
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x;
    if(!allowed[i]||!visible(before,i)||!visible(ref,i)||offsets.some(k=>touched[i+k]))continue;
    const here=rgb(before,i),ideal=rgb(ref,i);
    if(dist(here,ideal)<24)continue;
    const ring=offsets.map(k=>visible(before,i+k)?rgb(before,i+k):null);
    const close=ring.map(c=>c&&dist(c,here)<36);
    const sides=[0,2,4,6];
    const matching=sides.filter(k=>close[k]);
    if(matching.length>2||matching.length===2&&(matching[1]-matching[0])===4)continue;
    // Different connected runs indicate a narrow bridge, e.g. a diagonal.
    const runs=close.reduce((n,v,k)=>n+(v&&!close[(k+7)%8]?1:0),0);
    if(runs>1&&!(matching.length===2&&close.filter(Boolean).length===2))continue;
    let best,gain=0;
    for(const k of sides){
      const c=ring[k];
      if(!c||close[k]||sides.filter(j=>ring[j]&&dist(c,ring[j])<23).length<2)continue;
      const improvement=dist(here,ideal)-dist(c,ideal);
      if(improvement<7||improvement<=gain)continue;
      // A thin, high-contrast source mark deserves its own cell.
      if(visible(ref,i+offsets[k])&&dist(ideal,rgb(ref,i+offsets[k]))>dist(c,here)*.65)continue;
      gain=improvement;best=c;
    }
    if(best){put(out,i,best);changes.push(i);touched[i]=1;}
  }
  return changes;
}

// Reconstruct relationships within each eye instead of drawing a template.
// Only source-supported cells may become eyelids, pupils, catchlights or lips.
export function structure(p,out,boxes,allowed){
  const sample=probe(p),palette=paletteMap(out),w=p.width;
  let changed=0;
  for(const box of boxes){
    const eye=box.name!=='mouth',rows=[];
    each(box,w,i=>{
      if(!allowed[i]||!visible(out,i))return;
      const taps=sample(i);
      if(taps.length<12)return;
      const dark=taps.filter(c=>L(c)<69);
      const white=taps.filter(c=>Math.min(...c)>207);
      const lip=taps.filter(([r,g,b])=>r>112&&r-g>50&&b>g-15&&r<254);
      rows.push({i,dx:i%w-box.cx,dy:Math.floor(i/w)-box.cy,dark,white,lip,n:taps.length});
    });
    const apply=(q,c)=>{
      if(!c||!dist(rgb(out,q.i),c))return;
      put(out,q.i,c);changed++;
    };
    if(eye){
      const r=Math.max(1,Math.floor(box.width*.26));
      const middle=rows.filter(q=>Math.abs(q.dx)<=r);
      const top=middle.filter(q=>q.dy<=0&&q.dy>=-Math.max(1,box.height*.34));
      // Take the darkest supported upper cell in each eye column.
      for(let dx=-r;dx<=r;dx++){
        const q=top.filter(q=>q.dx===dx&&q.dark.length>=q.n*.32&&q.white.length<4)
          .sort((a,b)=>b.dark.length-a.dark.length)[0];
        if(q&&L(rgb(out,q.i))>80)apply(q,palette.map(median(q.dark)));
      }
      const glint=middle.find(q=>q.dx===0&&q.dy===0&&q.white.length>=1);
      const lower=middle.filter(q=>q.dy>0&&q.dy<=Math.ceil(box.height*.3)&&
        Math.abs(q.dx)<=1&&q.dark.length>=q.n*.23&&q.white.length<4);
      // Reserve one dark cell next to the reflection, not a solid black iris.
      const pupil=lower.sort((a,b)=>(b.dark.length-5*Math.abs(b.dx)-2*b.dy)-
        (a.dark.length-5*Math.abs(a.dx)-2*a.dy))[0];
      if(pupil&&box.width>=5&&pupil.dark.length>=pupil.n*.36&&L(rgb(out,pupil.i))>75)apply(pupil,palette.map(median(pupil.dark)));
      // Lower iris boundary and sclera. Tiny eyes need a light corner to
      // separate the iris from neighbouring hair, without widening the pupil.
      for(const q of rows)if(q.dy>0&&q.dy<=box.height*.41&&Math.abs(q.dx)<=r+1){
        if(Math.abs(q.dx)>0&&q.white.length>=q.n*.43&&q.dark.length>=2&&L(rgb(out,q.i))<180)
          apply(q,palette.map(median(q.white)));
        else if(box.width>=7&&q.dy>=box.height*.3&&q.dark.length>=q.n*.47&&q.white.length<3)
          apply(q,palette.map(median(q.dark)));
      }
      if(glint&&box.width>=4&&middle.some(q=>q!==glint&&L(rgb(out,q.i))<70)){
        const bright=palette.map(median(glint.white));
        if(L(bright)>200)apply(glint,bright);
      }
    }else{
      // A thin upper lip can straddle two rows. Bridge only when the
      // same row has dark corners, and colour is visible beneath the gap.
      const rim=new Set();
      for(const q of rows)if(q.dy<0&&q.dark.length>=4&&q.white.length<3){
        const peers=rows.filter(b=>b.dy===q.dy&&b.dark.length>=b.n*.5);
        if(peers.some(b=>b.dx<q.dx)&&peers.some(b=>b.dx>q.dx)&&
           rows.some(b=>b.i===q.i+w&&b.lip.length>b.n*.35))rim.add(q.i);
      }
      for(const q of rows){
        if(rim.has(q.i)){apply(q,palette.map(median(q.dark)));continue;}
        const edge=q.dark.length>=q.n*.26;
        if(edge&&q.lip.length<q.n*.32&&q.white.length<4)apply(q,palette.map(median(q.dark)));
        else if(q.lip.length>=q.n*.31&&q.white.length<6)apply(q,palette.map(median(q.lip)));
        else if(q.white.length>=q.n*.32&&q.dy<=0)apply(q,palette.map(median(q.white)));
      }
    }
  }
  return changed;
}

// Conservative, face-relative colour groups. Exclude flat backgrounds,
// darkest outline, and the three facial landmarks. Never classify without a face.
function groups(p,px,boxes,mask){
  if(!boxes.length)return null;
  const [a,b,m]=boxes,w=p.width,h=p.height;
  const d=Math.hypot(a.cx-b.cx,a.cy-b.cy),cx=(a.cx+b.cx)/2,cy=(a.cy+b.cy)/2;
  const corners=[0,w-1,w*(h-1),w*h-1],bg=rgb(px,0);
  const flat=corners.every(i=>visible(px,i)&&dist(bg,rgb(px,i))<14);
  const ids={skin:[],hair:[],clothes:[]};
  for(let i=0;i<w*h;i++){
    if(mask[i]||!visible(px,i))continue;
    const x=Math.abs(i%w-cx)/d,y=(Math.floor(i/w)-cy)/d;
    const c=rgb(px,i),[r,g,blue]=c;
    if(flat&&dist(c,bg)<18||L(c)<36)continue;
    const skin=r>120&&r-g>21&&r-g<119&&g-blue>9&&g-blue<98;
    if(skin&&x<1.16&&y>-.72&&y<(m.cy-cy)/d+.46)ids.skin.push(i);
    else if(y<.68&&y>-2.1&&x<1.65&&!skin&&
      (y<-.32||x>.72))ids.hair.push(i);
    else if(y>(m.cy-cy)/d+.53&&y<4.1&&x<2&&!skin)ids.clothes.push(i);
  }
  // Keep the dominant hue family for hair and clothing. A gold buckle and
  // a red scarf should not acquire the same ramp just because both lie below the face.
  for(const name of ['hair','clothes']){
    const list=ids[name],main=tones(px,list);
    if(!main.length)continue;
    const chroma=c=>Math.max(...c)-Math.min(...c);
    const anchor=main.map(c=>({c,n:0}));
    for(const i of list){
      const c=rgb(px,i),b=nearest(c,main);
      const weight=name==='hair'?1:Math.max(.1,Math.min(1,chroma(c)/36));
      anchor[main.indexOf(b)].n+=weight;
    }
    const base=anchor.sort((a,b)=>b.n-a.n)[0].c;
    const unit=c=>c.map(v=>(v-Math.min(...c))/Math.max(1,chroma(c)));
    const u=unit(base);
    const matches=i=>{
      const c=rgb(px,i);
      if(c[0]>120&&c[0]-c[1]>21&&c[0]-c[1]<119&&c[1]-c[2]>9&&c[1]-c[2]<98)return false;
      if(chroma(base)<30)return chroma(c)<46&&Math.abs(L(base)-L(c))<102;
      if(chroma(c)<18)return false;
      return unit(c).reduce((n,v,j)=>n+(u[j]-v)**2,0)<.34;
    };
    ids[name]=list.filter(matches);
    // Follow a connected scarf, hair strand or cape past the initial box.
    // Do not jump over unrelated colours or cross the face boundary.
    const seen=new Uint8Array(w*h);
    for(const i of ids[name])seen[i]=1;
    for(const i of ids.skin)seen[i]=1;
    if(name==='clothes')for(const i of ids.hair)seen[i]=1;
    for(const i of ids[name]){
      const x=i%w;
      for(const j of [i-w,i+w,x?i-1:-1,x<w-1?i+1:-1]){
        if(seen[j]||mask[j]||!visible(px,j))continue;
        const y=Math.floor(j/w);
        if(name==='hair'?y>=m.cy:y<=m.cy)continue;
        const c=rgb(px,j);
        if(L(c)<36||flat&&dist(c,bg)<18||!matches(j)||dist(c,base)>65)continue;
        seen[j]=1;ids[name].push(j);
      }
    }
  }
  return ids;
}

function tones(px,ids){
  const counts=new Map();
  for(const i of ids){
    const c=rgb(px,i),k=key(c);
    if(!counts.has(k))counts.set(k,{c,n:0});
    counts.get(k).n++;
  }
  const picked=[];
  for(const {c} of [...counts.values()].sort((a,b)=>b.n-a.n)){
    if(picked.length===4)break;
    if(!picked.some(v=>dist(v,c)<16))picked.push(c);
  }
  return picked.sort((a,b)=>L(a)-L(b));
}

function recolor(out,ids,ramps,limit,mask){
  const result={},reserved=new Set();
  for(const [name,list] of Object.entries(ids)){
    const colors=tones(out,list);
    if(!colors.length){
      if(ramps?.[name])throw Error('此區域沒有足夠色彩證據 · '+name);
      continue;
    }
    const custom=ramps?.[name]?.map(parse).sort((a,b)=>L(a)-L(b));
    result[name]=(custom??colors).map(hex);
    if(!custom)continue;
    const levels=list.map(i=>L(rgb(out,i))).sort((a,b)=>a-b);
    const low=levels[Math.floor(levels.length*.05)],high=levels[Math.floor(levels.length*.95)];
    for(const i of list){
      const v=L(rgb(out,i)),t=high===low?.5:Math.max(0,Math.min(1,(v-low)/(high-low)));
      const c=custom[Math.round(t*(custom.length-1))];
      put(out,i,c);reserved.add(key(c));
    }
  }
  if(!reserved.size)return result;
  // Keep user colours exact, merging only similar unprotected tones to fit.
  const counts=new Map();
  for(let i=0;i<out.length/4;i++)if(visible(out,i)){
    if(mask[i])reserved.add(key(rgb(out,i)));
    const c=rgb(out,i),k=key(c);
    if(!counts.has(k))counts.set(k,{c,n:0});
    counts.get(k).n++;
  }
  const map=new Map();
  while(counts.size>limit){
    let from,to,cost=Infinity;
    for(const [k,a] of counts)if(!reserved.has(k))for(const [j,b] of counts){
      if(k===j)continue;
      const delta=dist(a.c,b.c),value=delta*delta*a.n;
      if(delta<=30&&value<cost){cost=value;from=k;to=j;}
    }
    if(from===undefined)throw Error('色盤空間不足，請提高色數上限或減少自訂色');
    counts.get(to).n+=counts.get(from).n;
    counts.delete(from);map.set(from,to);
  }
  for(let i=0;i<out.length/4;i++)if(visible(out,i)){
    let k=key(rgb(out,i));
    if(!map.has(k))continue;
    while(map.has(k))k=map.get(k);
    put(out,i,counts.get(k).c);
  }
  for(const [name,list] of Object.entries(ids))if(!ramps[name]&&list.length)result[name]=tones(out,list).map(hex);
  return result;
}

export function stylize(p,c,refined,ref){
  const out=p.frames[0].cels[p.activeLayerId],before=out.slice();
  const {boxes}=refined,w=p.width,h=p.height;
  const mask=new Uint8Array(w*h);
  for(const box of boxes)each(box,w,i=>mask[i]=1);
  const prior=quality(p,out,ref);
  let details=structure(p,out,boxes,mask);
  let afterFace=quality(p,out,ref);
  const reverted=afterFace.score<prior.score;
  if(reverted){
    for(let i=0;i<before.length;i++)out[i]=before[i];
    details=0;afterFace=prior;
  }
  const clean=c.smooth===false?[]:tidy(w,h,out,ref,mask.map(v=>1-v));
  const afterClean=quality(p,out,ref);
  if(afterClean.score<afterFace.score||afterClean.teeth>afterFace.teeth){
    for(const i of clean)put(out,i,rgb(before,i));
    clean.length=0;
  }
  const zones=groups(p,out,boxes,mask);
  if(c.ramps&&!zones)throw Error('找不到眼口定位，無法套用角色色盤');
  const ramps=zones?recolor(out,zones,c.ramps,c.maxColors-(c.sticker?2:0),mask):{};
  const changed=count(refined.base,out);
  let facePixels=0;
  for(let i=0;i<mask.length;i++)if(mask[i]&&dist(rgb(out,i),rgb(refined.base,i)))facePixels++;
  Object.assign(refined.summary,{changed,facePixels});
  return {details,smoothed:clean.length,edits:count(before,out),prior:prior.score,ramps,
    ...(reverted?{reverted:true}:{})};
}

export function patchPixels(p,c,regions,boxes,ref){
  const w=p.width,h=p.height,out=p.frames[0].cels[p.activeLayerId],before=out.slice();
  const allowed=new Uint8Array(w*h);
  for(const b of regions)each(b,w,i=>allowed[i]=1);
  const method=c.method??(c.region?'resample':'structure');
  if(method==='structure'){
    if(!boxes.length)throw Error('找不到眼口定位，請框選區域重新取樣');
    structure(p,out,boxes,allowed);
  }else if(method==='smooth'){
    tidy(w,h,out,ref,allowed);
  }else{
    const sample=probe(p),palette=paletteMap(out);
    for(let i=0;i<w*h;i++)if(allowed[i]&&visible(out,i)){
      const taps=sample(i);
      if(taps.length<8)continue;
      const center=median(taps);
      if(method==='resample')put(out,i,palette.map(center));
      else{
        const l=L(center),extreme=taps[Math.floor(taps.length*(l<126?.16:.84))];
        put(out,i,palette.map(extreme));
      }
    }
  }
  return {before,method,changed:count(before,out)};
}
