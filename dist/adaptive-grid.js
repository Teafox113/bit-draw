// Compare alpha and visible colour only. Hidden RGB cannot create spurious steps.
function contrast(p,i,j){
  const a=p[i+3],b=p[j+3];
  return Math.max(Math.abs(a-b),Math.min(a,b)/255*Math.max(
    Math.abs(p[i]-p[j]),Math.abs(p[i+1]-p[j+1]),Math.abs(p[i+2]-p[j+2])));
}

// Estimate pitch from repeated distances between independent runs, not a single
// global phase. Consecutive high gradients of a blurred edge count as one.
function pitch({pixels:p},length,lines,step,stride){
  const bins=new Uint32Array(129);
  let total=0;
  for(let row=0;row<lines;row+=Math.max(1,Math.floor(lines/512))){
    let prev=-1,peak=0,at=0;
    for(let x=1;x<=length;x++){
      const i=row*stride+x*step;
      const v=x===length?0:contrast(p,i,i-step);
      if(v>=30){
        if(v>peak){peak=v;at=x;}
      }else if(peak){
        if(prev>=0){
          const gap=at-prev;
          if(gap<=128)bins[gap]++;
          total++;
        }
        prev=at;peak=0;
      }
    }
  }
  let best=0,mass=0;
  for(let i=4;i<128;i++){
    const sum=bins[i]+.65*(bins[i-1]+bins[i+1]);
    if(sum>mass){mass=sum;best=i;}
  }
  if(!best||total<80||mass/total<.095||bins[2]+bins[3]>mass*1.3)return null;
  let sum=0,count=0;
  for(let i=best-1;i<=best+1;i++){sum+=bins[i]*i;count+=bins[i];}
  return {pitch:sum/count,support:mass/total};
}
export function estimateGrid(s,paired=false){
  const {width:w,height:h}=s;
  const x=pitch(s,w,h,4,w*4),y=pitch(s,h,w,w*4,4);
  if(!x||!y||Math.abs(x.pitch-y.pitch)>.23*Math.max(x.pitch,y.pitch))return null;
  if(Math.min(x.support,y.support)<.115&&(!paired||Math.max(x.support,y.support)<.13||
    Math.abs(x.pitch-y.pitch)>.07*Math.max(x.pitch,y.pitch)))return null;
  const unit=(x.pitch+y.pitch)/2,size=[Math.round(w/unit),Math.round(h/unit)];
  if(unit<4.5||Math.min(...size)<6||Math.max(...size)>1024)return null;
  return {size,pitch:+unit.toFixed(2),support:+Math.min(x.support,y.support).toFixed(3)};
}

// Adjust each nominal boundary locally in the perpendicular strip. A shift is
// bounded to 40% of a cell, so adjacent cuts stay ordered and outer edges fixed.
function cuts(p,origin,step,stride,length,count,span,evidence){
  const pitch=length/count,points=new Float64Array(count+1);
  points[count]=length;
  for(let i=1;i<count;i++){
    const nominal=i*pitch,limit=pitch*.4;
    let best=0;
    points[i]=nominal;
    if(limit<1)continue;
    for(let x=Math.ceil(nominal-limit);x<=nominal+limit;x++){
      let energy=0;
      for(let y=0;y<span;y++){
        const k=origin+y*stride+x*step;
        energy+=Math.max(0,contrast(p,k,k-step)-18);
      }
      const weight=energy/span*(1-.55*((x-nominal)/limit)**2);
      if(weight>Math.max(4,best)){best=weight;points[i]=x;}
    }
    if(evidence&&best>=48)evidence.strong++;
  }
  return points;
}

export function adaptiveSample(s,layout,method,threshold){
  const {width,height,content:d}=layout;
  const pixels=new Array(width*height*4).fill(0),p=s.pixels;
  const dx=s.width/d.width,dy=s.height/d.height;
  const strip=(n,pitch,size)=>Math.min(size-1,Math.floor(n*pitch));
  const xCuts=[],yCuts=[],xEvidence={strong:0},yEvidence={strong:0};
  for(let y=0;y<d.height;y++){
    const start=strip(y,dy,s.height);
    xCuts.push(cuts(p,start*s.width*4,4,s.width*4,s.width,d.width,Math.max(1,Math.floor((y+1)*dy)-start),xEvidence));
  }
  for(let x=0;x<d.width;x++){
    const start=strip(x,dx,s.width);
    yCuts.push(cuts(p,start*4,s.width*4,4,s.height,d.height,Math.max(1,Math.floor((x+1)*dx)-start),yEvidence));
  }
  // For a dense lattice, a fixed box mean mixes neighbouring cells and
  // rewards a broken reconstruction. Require independent evidence on both
  // axes, then use the entire locally bounded cell, without clustering.
  if(method==='reference'){
    if(Math.min(d.width,d.height)<6||xEvidence.strong<.6*(d.width-1)*d.height||
      yEvidence.strong<.6*(d.height-1)*d.width)return null;
    for(let y=0;y<d.height;y++)for(let x=0;x<d.width;x++){
      const l=Math.round(xCuts[y][x]),r=Math.round(xCuts[y][x+1]);
      const t=Math.round(yCuts[x][y]),b=Math.round(yCuts[x][y+1]);
      let red=0,green=0,blue=0,count=0;
      for(let v=t;v<b;v++)for(let u=l;u<r;u++){
        const i=(v*s.width+u)*4;
        if(p[i+3]<threshold)continue;
        red+=p[i];green+=p[i+1];blue+=p[i+2];count++;
      }
      if(!count||2*count<(r-l)*(b-t))continue;
      const k=((d.y+y)*width+d.x+x)*4;
      pixels[k]=Math.round(red/count);pixels[k+1]=Math.round(green/count);
      pixels[k+2]=Math.round(blue/count);pixels[k+3]=255;
    }
    return pixels;
  }
  // Stratified interior taps avoid noisy antialiasing. Group by distance to
  // cluster mean, not rigid RGB bucket boundaries across a textured flat.
  for(let y=0;y<d.height;y++)for(let x=0;x<d.width;x++){
    const l=xCuts[y][x],r=xCuts[y][x+1],t=yCuts[x][y],b=yCuts[x][y+1];
    const groups=[];
    let alpha=0;
    for(let v=0;v<5;v++)for(let u=0;u<5;u++){
      const xx=Math.floor(l+(r-l)*(u+.5)/5),yy=Math.floor(t+(b-t)*(v+.5)/5);
      const i=(yy*s.width+xx)*4;
      if(p[i+3]<threshold)continue;
      alpha++;
      const red=p[i],green=p[i+1],blue=p[i+2],weight=1.5-((u-2)**2+(v-2)**2)/10;
      let g=groups.find(q=>Math.abs(q.r-red)+Math.abs(q.g-green)+Math.abs(q.b-blue)<49);
      if(!g){g={r:red,g:green,b:blue,w:0};groups.push(g);}
      g.w+=weight;
      g.r+=(red-g.r)*weight/g.w;g.g+=(green-g.g)*weight/g.w;g.b+=(blue-g.b)*weight/g.w;
    }
    if(alpha<(method==='detail'?11:13))continue;
    let chosen=groups.reduce((a,b)=>a.w>=b.w?a:b);
    if(method==='detail'){
      // A narrow ink stroke or a bright glint can occupy less than half the cell.
      const lum=g=>.21*g.r+.72*g.g+.07*g.b;
      const base=lum(chosen);
      let best=chosen.w;
      for(const g of groups){
        const score=g.w*(1+Math.min(1,Math.abs(lum(g)-base)/145));
        if(score>best){best=score;chosen=g;}
      }
    }
    const pos=((d.y+y)*width+d.x+x)*4;
    pixels[pos]=Math.round(chosen.r);pixels[pos+1]=Math.round(chosen.g);
    pixels[pos+2]=Math.round(chosen.b);pixels[pos+3]=255;
  }
  if(method==='clean')removeUnsupportedSteps(pixels,width,height);
  return {width,height,pixels};
}

// Repair one-cell cuts and protrusions along an otherwise continuous run.
// Protect isolated highlights, corners, silhouettes, and transparent holes.
function removeUnsupportedSteps(out,w,h){
  const src=out.slice(),row=w*4;
  const similar=(i,j)=>contrast(src,i,j)<36;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=(y*w+x)*4;
    if(!src[i+3])continue;
    for(const [a,b] of [[4,row],[row,4]]){
      const left=i-a,right=i+a;
      if(!src[left+3]||!similar(left,right)||contrast(src,i,left)<54)continue;
      // The same colour on one side and a contrasting run on the opposite
      // side indicate a single tooth, rather than a dot inside a flat.
      const tooth=sign=>{
        const next=i+sign*b,opp=i-sign*b;
        return similar(i,next)&&similar(opp,left)&&
          similar(left,opp-a)&&similar(right,opp+a)&&
          (similar(next,next-a)||similar(next,next+a));
      };
      if(tooth(1)||tooth(-1)){
        for(let c=0;c<3;c++)out[i+c]=src[left+c];
        break;
      }
    }
  }
}
