import {patchPixels} from './character.js';
import {rgb,put,L,dist,visible,each,nearest} from './local-repair.js';
import {quality} from './quality.js';
import {labelState} from './semantic-regions.js';

// Use a detached cel for each candidate. Target colour error and boundary
// gradients are local; whole-canvas score and existing highlights are vetoes.
export function choosePatch(p,c,regions,boxes,ref,prior){
  const {width:w,height:h,activeLayerId:id}=p,body=p.frames[0].cels[id];
  const labels=labelState(p).labels.filter(l=>l.series&&!l.stale&&l.layerId===id);
  const locked=new Uint8Array(w*h),tones=new Array(w*h);
  for(const l of labels){
    const colors=l.palette?.map(k=>[1,3,5].map(j=>parseInt(k.slice(j,j+2),16)));
    for(const [s,n] of l.runs){
      if(l.category==='outline')locked.fill(1,s,s+n);
      else if(colors)tones.fill(colors,s,s+n);
    }
  }
  const mask=new Uint8Array(w*h),ids=[];
  for(const b of regions)each(b,w,i=>{
    if(!mask[i]&&!locked[i]&&visible(body,i)){mask[i]=1;ids.push(i);}
  });
  const loss=px=>{
    let total=0;
    for(const i of ids){
      const a=rgb(px,i),r=rgb(ref,i);
      total+=dist(a,r)+.04*dist(a,rgb(body,i));
      for(const j of [i-w,i+w,i-1,i+1]){
        if(!visible(px,j)||!visible(ref,j)||Math.abs(i%w-j%w)>1)continue;
        const grad=L(a)-L(rgb(px,j)),source=L(r)-L(rgb(ref,j));
        total+=(mask[j]?.12:.34)*Math.abs(grad-source);
      }
    }
    return total/Math.max(1,ids.length);
  };
  const auto=c.method==='auto',ranks={},methods=auto?
    ['smooth','resample','contrast',...(boxes.length?['structure']:[])]:[c.method??(c.region?'resample':'structure')];
  let cost=loss(body),best=body,method='keep',changed=0;
  ranks.keep=+cost.toFixed(2);
  const checkGlint=!!c.target||boxes.some(b=>b.name!=='mouth'&&ids.some(i=>
    i%w>=b.x&&i%w<b.x+b.width&&Math.floor(i/w)>=b.y&&Math.floor(i/w)<b.y+b.height));
  for(const name of methods){
    const trial=body.slice();
    const candidate={...p,frames:[{...p.frames[0],cels:{[id]:trial}}]};
    patchPixels(candidate,{...c,method:name},regions,boxes,ref);
    let n=0,glintLost=false;
    for(let i=0;i<w*h;i++)if(locked[i])put(trial,i,rgb(body,i));
    for(const i of ids){
      if(!dist(rgb(body,i),rgb(trial,i)))continue;
      if(tones[i]?.length)put(trial,i,nearest(rgb(trial,i),tones[i]));
      if(!dist(rgb(body,i),rgb(trial,i)))continue;
      n++;
      if(checkGlint){
        const a=rgb(body,i),b=rgb(trial,i);
        // A pale skin tone can be as bright as sclera after palette mapping.
        if(Math.min(...a)>=196&&(L(b)<171||Math.min(...a)>=225&&Math.min(...b)<205))glintLost=true;
      }
    }
    if(auto&&(glintLost||quality(p,trial,ref).score<prior)){
      ranks[name]=null;continue;
    }
    const value=loss(trial);
    ranks[name]=+value.toFixed(2);
    if(!auto||value<cost-.05){cost=value;best=trial;method=name;changed=n;}
  }
  const before=body.slice();
  for(const i of ids)if(best!==body)put(body,i,rgb(best,i));
  return {before,method,changed,...(auto?{ranks}:{}),series:!!labels.length};
}
