import {detectGrid,gridSettings} from './grid-detect.js';

// A check always describes the supplied pixels, never a previous job's metadata.
export function audit({width,height},pixels,goal={}) {
  const {maxColors,width:w,height:h,binary=true,margin=0}=goal;
  const valid=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
  if(!goal || typeof goal!=='object' || Array.isArray(goal) ||
    Object.keys(goal).some(k=>!['maxColors','width','height','binary','margin'].includes(k)) ||
    (maxColors!==undefined&&!valid(maxColors,1,1048576)) ||
    ((w!==undefined||h!==undefined)&&(!valid(w,1,1024)||!valid(h,1,1024))) ||
    typeof binary!=='boolean'||!valid(margin,0,511)) throw Error('驗收條件無效');
  const palette=new Set(),issues=[];
  let visible=0,partial=0,gap=Infinity;
  for(let i=0;i<pixels.length;i+=4){
    if(!pixels[i+3]) continue;
    visible++;
    if(pixels[i+3]!==255) partial++;
    palette.add((pixels[i]<<16)|(pixels[i+1]<<8)|pixels[i+2]);
    const x=i/4%width,y=Math.floor(i/4/width);
    gap=Math.min(gap,x,y,width-x-1,height-y-1);
  }
  if(!visible) issues.push('empty');
  if(w!==undefined&&(w!==width||h!==height)) issues.push('size');
  if(palette.size>maxColors) issues.push('colors');
  if(binary&&partial) issues.push('alpha');
  if(gap<margin) issues.push('margin');
  return {pass:!issues.length,issues,size:[width,height],colors:palette.size,visible,partial,margin:visible?gap:null};
}

// Both attempts start at the immutable original. The outer dispatch owns rollback/undo.
export function repair(engine,c,composite) {
  const p=engine.project;
  if(p.layers.length!==1 || p.frames.length!==1 || p.layers[0].opacity!==1)
    throw Error('請在單一、不透明度 100% 的來源圖層執行');
  const {width,height,sticker=false,margin=0,preset='illustration'}=c;
  if((width===undefined)!==(height===undefined)) throw Error('請同時指定寬和高');
  const grid=detectGrid(p.source);
  if(!width && grid.mode==='review') throw Error('格線待確認，請指定寬高或手動校準 · '+grid.reason);
  const exact=!!width, pad=margin+(sticker?3:0);
  if(!exact && (margin || c.preset)) throw Error('指定留白或取樣模式請同時指定輸出寬高');
  const maxColors=c.maxColors??(exact?24:undefined);
  if(sticker && maxColors<4) throw Error('雙圈貼紙至少需 4 色');
  const goal={width:width??grid.size[0],height:height??grid.size[1],margin,maxColors};
  const fixes=[];
  const render=count=>{
    if(exact) {
      engine.apply({op:'image.pixelize',width,height,fit:'contain',padding:pad,preset,colors:count});
    } else {
      engine.apply({op:'rebuild',grid:gridSettings(grid)});
      if(count) engine.apply({op:'palette.reduce',count});
    }
    if(sticker) engine.apply({op:'outline.sticker'});
    return audit(p,composite(p),goal);
  };
  if(exact && pad) fixes.push({padding:pad});
  let result=render(maxColors);
  if(sticker && result.issues.includes('colors')){
    fixes.push({fromColors:result.colors,bodyBudget:maxColors-2});
    p.activeLayerId=p.metadata.extensions.lastSticker.layerId;
    engine.apply({op:'layer.delete'});
    result=render(maxColors-2);
  }
  if(!result.pass) throw Error('未通過成品驗收 · '+result.issues.join(','));
  return {mode:exact?'target':grid.mode,...(!exact?{cell:grid.cell,offset:grid.offset}:{}),fixes,...result};
}
