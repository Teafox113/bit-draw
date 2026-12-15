// Per-axis transition histograms. Ignore RGB hidden behind transparency.
function edge(px, i, j) {
  const a=px[i+3], b=px[j+3];
  const contrast=Math.max(Math.abs(a-b), Math.min(a,b)/255*Math.max(
    Math.abs(px[i]-px[j]),Math.abs(px[i+1]-px[j+1]),Math.abs(px[i+2]-px[j+2])));
  return contrast < 24 ? 0 : Math.min(contrast,96);
}

function period(profile) {
  const total=profile.reduce((a,b)=>a+b,0);
  if (!total) return null;
  let best=null;
  for(let step=2;step<=Math.min(256,Math.floor(profile.length/4));step++){
    const votes=new Float64Array(step);
    for(let i=1;i<profile.length;i++) votes[i%step]+=profile[i];
    const mass=Math.max(...votes), phase=votes.indexOf(mass);
    // Subtract uniform background. Prefer the fundamental over its divisors.
    const score=(mass/total-1/step)/(1-1/step);
    if(score<.76 || (best && score<best.score-.045)) continue;
    let lines=0;
    for(let i=phase;i<profile.length;i+=step) if(profile[i]>total*.002) lines++;
    if(lines>=4) best={step,phase,score};
  }
  return best;
}

export function detectGrid({width:w,height:h,pixels:px}) {
  const xEdges=new Float64Array(w),yEdges=new Float64Array(h),colors=new Set();
  let left=w,top=h,solid=true,visible=0;
  for(let y=0,i=0;y<h;y++) for(let x=0;x<w;x++,i+=4){
    if(px[i+3]){
      visible++;
      if(px[i+3]!==255) solid=false;
      if(colors.size<=256) colors.add(px[i]*65536+px[i+1]*256+px[i+2]);
      left=Math.min(left,x);top=Math.min(top,y);
    }
    if(x) xEdges[x]+=edge(px,i,i-4);
    if(y) yEdges[y]+=edge(px,i,i-w*4);
  }
  const x=period(xEdges),y=period(yEdges);
  const review=reason=>({mode:'review',reason});
  if(!visible) return review('empty');
  if(x && y){
    const cell=[x.step,y.step],offset=[x.phase,y.phase];
    const size=[(w-x.phase)/x.step,(h-y.phase)/y.step];
    const proposal={cell,offset,size:size.map(Math.ceil)};
    if(left<x.phase || top<y.phase || !size.every(Number.isInteger))
      return {...review('partial-cell'),...proposal};
    if(Math.max(...size)>1024) return review('too-large');
    return {mode:'grid',...proposal,score:+Math.min(x.score,y.score).toFixed(3)};
  }
  // An uncertain 1x decision may cost extra pixels, but must never discard detail.
  if(solid && colors.size<=256 && Math.max(w,h)<=1024)
    return {mode:'native',cell:[1,1],offset:[0,0],size:[w,h]};
  return review('no-grid');
}

export function gridSettings(detection) {
  if(detection.mode==='review') throw Error('格線待確認，請指定寬高或手動校準');
  const {cell:[cellWidth,cellHeight],offset:[offsetX,offsetY]}=detection;
  return {cellWidth,cellHeight,offsetX,offsetY,method:'dominant',alphaThreshold:128,output:null};
}
