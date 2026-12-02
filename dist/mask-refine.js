import {maskEvidence,labDistance} from './mask-evidence.js';
import {commandSchema,validateContract} from './command-contracts.js';
import {segmentPlan} from './auto-regions.js';
import {indices} from './semantic-regions.js';
import {protectionMask} from './sampling.js';
import {validateProtection} from './pixel-finish.js';

export function refineMask(p,c){
 validateContract(commandSchema(c.op,c.version),c);
 if(c.layerId!==p.activeLayerId)throw Error('作用中圖層不符，請重新 inspect');
 const r=c.region,w=p.width,h=p.height;
 if(r.x+r.width>w||r.y+r.height>h||r.width*r.height>65536)throw Error('修正範圍需在畫布內，最多 65536 px');
 const prior=p.metadata?.extensions?.lastSticker;
 if(prior?.sourceLayerId===c.layerId&&p.layers.some(l=>l.id===prior.layerId))throw Error('請先刪除既有貼紙輪廓，再修正遮罩');
 validateProtection(p);const protect=protectionMask(p.metadata?.extensions?.detailProtection?.regions??[],w,h);
 const source=p.frames[0].cels[c.layerId],px=source.slice(),within=(x,y)=>x>=r.x&&y>=r.y&&x<r.x+r.width&&y<r.y+r.height;
 let visible=0;for(let i=0;i<w*h;i++){if(!within(i%w,Math.floor(i/w)))px.fill(0,i*4,i*4+4);else if(px[i*4+3])visible++;}
 const evidence=c.version===2?maskEvidence(p,r,c.hints,c.autoHints!==false):null;
 const hints=evidence?.hints??c.hints;
 if(evidence?.abstained)return {version:2,algorithm:'seeded-geodesic-v2',space:'output',layerId:c.layerId,region:{...r},removedPixels:0,visiblePixels:visible,removedFraction:0,reviewPixels:visible,protectedPixels:0,edgeRetainedPixels:0,changedBounds:null,abstained:true,reason:evidence.reason,manualHints:evidence.manual,generatedHints:evidence.generated,keepHints:hints.keep.length,removeHints:hints.remove.length};
 const seedIds=new Map();for(const kind of ['keep','remove'])for(const v of hints[kind]){
  const i=v.y*w+v.x;if(!within(v.x,v.y)||!px[i*4+3])throw Error(`${kind} 提示 (${v.x},${v.y}) 需位於修正範圍內的非透明像素`);
  if(seedIds.has(i))throw Error('提示座標重複或保留／刪除提示衝突');seedIds.set(i,kind);
  if(kind==='remove'&&protect[i])throw Error('刪除提示碰到五官保護區，請先核對 detail.protect');
 }
 const frame={...p.frames[0],cels:{...p.frames[0].cels,[c.layerId]:px}},temp={...p,frames:[frame]};
 const plan=segmentPlan(temp,{layerId:c.layerId,uncertainty:c.uncertainty??.08,edgeWeight:c.edgeWeight??3,
  groups:[{name:'保留',category:'keep',points:hints.keep},{name:'移除',category:'remove',points:hints.remove}]});
 const candidate=plan.proposals.find(g=>g.category==='remove'),drop=candidate?indices(candidate):[];
 let edgeRetainedPixels=0;const bg=evidence?hints.remove.map(v=>evidence.lab(v.y*w+v.x)):[],fg=evidence?hints.keep.map(v=>evidence.lab(v.y*w+v.x)):[];
 const removed=drop.filter(i=>{if(protect[i])return false;if(!evidence||(c.hints?.remove??[]).some(v=>v.y*w+v.x===i))return true;
 const l=evidence.lab(i),db=Math.min(...bg.map(b=>labDistance(l,b))),df=Math.min(...fg.map(f=>labDistance(l,f)));
 // A path proposal alone cannot erase colors also explained by retained foreground seeds.
 if(db+(c.edgeGuard??.015)>=df){edgeRetainedPixels++;return false;}return true;});
 const fraction=removed.length/visible,max=c.maxRemoveFraction??.35;
 if(fraction>max)throw Error(`預計刪除 ${removed.length}/${visible} px，超過 maxRemoveFraction=${max}；請縮小範圍或明確調整上限`);
 let x0=w,y0=h,x1=-1,y1=-1;for(const i of removed){source.fill(0,i*4,i*4+4);x0=Math.min(x0,i%w);x1=Math.max(x1,i%w);y0=Math.min(y0,Math.floor(i/w));y1=Math.max(y1,Math.floor(i/w));}
 return {version:c.version,algorithm:c.version===2?'seeded-geodesic-v2':'seeded-geodesic-v1',space:'output',layerId:c.layerId,region:{...r},removedPixels:removed.length,
  visiblePixels:visible,removedFraction:Number(fraction.toFixed(4)),reviewPixels:plan.reviewPixels,protectedPixels:drop.filter(i=>protect[i]).length,...(evidence?{edgeRetainedPixels,abstained:false,manualHints:evidence.manual,generatedHints:evidence.generated}:{}),
  changedBounds:removed.length?{x:x0,y:y0,width:x1-x0+1,height:y1-y0+1}:null,keepHints:hints.keep.length,removeHints:hints.remove.length,
  uncertainty:c.uncertainty??.08,edgeWeight:c.edgeWeight??3,maxRemoveFraction:max};
}
