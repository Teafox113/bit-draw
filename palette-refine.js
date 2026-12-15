export function paletteMethod(value='median'){if(!['median','refined'].includes(value))throw Error('縮色方式需 median/refined');return value;}
// Deterministic weighted Lloyd updates from the existing median-cut palette.
// Rounded weighted RGB means minimize the same squared distance used for assignment.
export function refinePalette(entries,initial){
 let palette=initial.map(c=>c.slice());
 for(let pass=0;pass<3;pass++){
  const sums=palette.map(()=>[0,0,0,0]);
  for(const {rgb,n}of entries){let best=0,score=Infinity;for(let k=0;k<palette.length;k++){const c=palette[k],d=2*(c[0]-rgb[0])**2+4*(c[1]-rgb[1])**2+(c[2]-rgb[2])**2;if(d<score){score=d;best=k;}}const s=sums[best];s[3]+=n;for(let k=0;k<3;k++)s[k]+=rgb[k]*n;}
  const next=sums.map((s,i)=>s[3]?s.slice(0,3).map(v=>Math.round(v/s[3])):palette[i]);if(next.every((c,i)=>c.every((v,k)=>v===palette[i][k])))break;palette=next;
 }
 return palette;
}
