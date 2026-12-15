import {protectionMask} from './sampling.js';
import {oklab} from './region-guide.js';
import {labelState,indices} from './semantic-regions.js';
const hex=(px,i)=>'#'+px.slice(i*4,i*4+3).map(v=>v.toString(16).padStart(2,'0')).join('');
export const labDistance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
export function maskEvidence(p,region,hints={},auto=true){
 const w=p.width,h=p.height,px=p.frames[0].cels[p.activeLayerId],inside=i=>i%w>=region.x&&i%w<region.x+region.width&&Math.floor(i/w)>=region.y&&Math.floor(i/w)<region.y+region.height;
 const labs=new Map(),lab=i=>{const c=hex(px,i);if(!labs.has(c))labs.set(c,oklab(c));return labs.get(c);};
 const out={keep:(hints.keep??[]).map(v=>({...v})),remove:(hints.remove??[]).map(v=>({...v}))},manual={keep:out.keep.length,remove:out.remove.length};
 const valid=v=>Number.isInteger(v.x)&&Number.isInteger(v.y)&&v.x>=0&&v.y>=0&&v.x<w&&v.y<h&&inside(v.y*w+v.x)&&px[(v.y*w+v.x)*4+3];
 if([...out.keep,...out.remove].some(v=>!valid(v)))throw Error('提示需位於修正範圍內的非透明像素');
 const protectedMask=protectionMask(p.metadata?.extensions?.detailProtection?.regions??[],w,h);
 if(out.remove.some(v=>protectedMask[v.y*w+v.x]))throw Error('刪除提示碰到五官保護區');
 const used=new Set([...out.keep,...out.remove].map(v=>v.y*w+v.x));if(used.size!==out.keep.length+out.remove.length)throw Error('提示座標重複或保留／刪除提示衝突');
 const point=i=>({x:i%w,y:Math.floor(i/w)}),add=(kind,i)=>{if(out[kind].length<24&&!used.has(i)&&!(kind==='remove'&&protectedMask[i])){used.add(i);out[kind].push(point(i));}};
 if(auto){
  // Existing user-confirmed classifications may supply seeds, but never call a color skin/hair by itself.
  for(const l of labelState(p).labels)if(!l.stale&&l.layerId===p.activeLayerId&&l.category!=='unclassified'&&!/^area-\d+$/.test(l.category)){
   const candidates=indices(l).filter(i=>inside(i)&&px[i*4+3]);if(candidates.length)add(l.category==='background'?'remove':'keep',candidates[Math.floor(candidates.length/2)]);
  }
 }
 if(!out.remove.length)return {hints:out,manual,generated:{keep:out.keep.length-manual.keep,remove:out.remove.length-manual.remove},abstained:true,reason:'缺少可靠背景提示：點一個背景格，或先建立 background 分類',lab};
 if(auto){
  const initial=out.remove.map(v=>lab(v.y*w+v.x)),seen=new Set(out.remove.map(v=>v.y*w+v.x)),q=[...seen],background=new Map();
  for(let k=0;k<q.length;k++){const i=q[k];for(const j of [i%w?i-1:-1,i%w<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<w*h&&inside(j)&&px[j*4+3]&&!protectedMask[j]&&!out.keep.some(v=>v.y*w+v.x===j)&&!seen.has(j)&&initial.some(b=>labDistance(lab(j),b)<.10&&Math.hypot(lab(j)[1]-b[1],lab(j)[2]-b[2])<.01)){seen.add(j);q.push(j);const key=hex(px,j);if(!background.has(key))background.set(key,j);}}
  for(const i of [...background.values()].slice(0,8))if(!out.keep.some(v=>v.y*w+v.x===i))add('remove',i);
  const bg=out.remove.map(v=>lab(v.y*w+v.x)),dist=new Uint16Array(w*h).fill(65535),queue=[];
  for(let i=0;i<w*h;i++)if(!px[i*4+3]||i%w===0||i%w===w-1||i<w||i>=w*(h-1)){dist[i]=0;queue.push(i);}
  for(let k=0;k<queue.length;k++){const i=queue[k];for(const j of [i%w?i-1:-1,i%w<w-1?i+1:-1,i-w,i+w])if(j>=0&&j<w*h&&dist[j]>dist[i]+1){dist[j]=dist[i]+1;queue.push(j);}}
  const centroid=out.remove.reduce((a,v)=>({x:a.x+v.x/out.remove.length,y:a.y+v.y/out.remove.length}),{x:0,y:0});
  const cx=region.x+(region.width-1)/2,cy=region.y+(region.height-1)/2,dx=centroid.x-cx,dy=centroid.y-cy;
  // Local correction: foreground candidates come from the side opposite the background hints.
  // If hints surround the ROI center, abstain from guessing a direction; manual/label keep seeds remain usable.
  const directional=Math.hypot(dx/region.width,dy/region.height)>.08;
  const clusters=new Map();for(let i=0;i<w*h;i++)if(inside(i)&&px[i*4+3]&&!used.has(i)&&directional&&((i%w-cx)*dx+(Math.floor(i/w)-cy)*dy)<0){
   const l=lab(i),sep=Math.min(...bg.map(b=>labDistance(l,b)));if(sep<.075&&Math.min(...bg.map(b=>Math.hypot(l[1]-b[1],l[2]-b[2])))<.018)continue;
   const key=hex(px,i),c=clusters.get(key)??{count:0,index:i,depth:-1,sep};c.count++;
   if(dist[i]>c.depth){c.depth=dist[i];c.index=i;}clusters.set(key,c);
  }
  // One interior representative per sufficiently different color. Includes thin skin/trim colors;
  // area and erosion depth rank candidates, not semantic labels or a central-person assumption.
  const ranked=[...clusters.values()].filter(c=>c.count>=2).sort((a,b)=>(b.count*Math.min(b.depth+1,5)*b.sep)-(a.count*Math.min(a.depth+1,5)*a.sep)||a.index-b.index);
  for(const c of ranked.slice(0,12))add('keep',c.index);
 }
 const abstained=!out.keep.length;return {hints:out,manual,generated:{keep:out.keep.length-manual.keep,remove:out.remove.length-manual.remove},abstained,reason:abstained?'缺少可靠保留候選（顏色太接近或背景點位於中央），請補一個保留點':null,lab};
}
