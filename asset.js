import {series} from './series.js';
import {choosePatch} from './auto-patch.js';
import {labelState} from './semantic-regions.js';
import {featureRegions} from './anime-features.js';
import {stylize,patchPixels} from './character.js';
import {refineLocal} from './local-repair.js';
import {attention,feedbackSheet} from './local-feedback.js';
import {estimateGrid} from './adaptive-grid.js';
import {scoreProject,referencePixels} from './quality.js';
import {samplingLayout} from './sampling.js';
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

function renderCandidate(engine,c,grid,method,composite){
  const p=engine.project,exact=!grid;
  const {width,height,sticker=false,margin=0,preset='illustration',maxColors}=c;
  const pad=margin+(sticker?3:0);
  if(sticker && maxColors<4) throw Error('雙圈貼紙至少需 4 色');
  const goal={width:width??grid.size[0],height:height??grid.size[1],margin,maxColors};
  const fixes=[];
  const render=count=>{
    if(exact) {
      if(method==='fixed'){
        if(c.strategy)p.grid.alphaThreshold=128;
        engine.apply({op:'image.pixelize',width,height,fit:'contain',padding:pad,preset,colors:count});
      }else{
        const output={width,height,fit:'contain',padding:pad,adaptive:method};
        const d=samplingLayout(p.source,output).content;
        const g={cellWidth:Math.ceil(p.source.width/d.width),cellHeight:Math.ceil(p.source.height/d.height),
          offsetX:0,offsetY:0,method:'dominant',alphaThreshold:128,output};
        engine.apply({op:'rebuild',grid:g});
        engine.apply({op:'palette.reduce',count,method:method==='clean'?'refined':'median'});
      }
    } else {
      engine.apply({op:'rebuild',grid:gridSettings(grid)});
      if(count) engine.apply({op:'palette.reduce',count});
    }
    if(sticker){
      const body=audit(p,composite(p),{margin:3});
      if(!body.visible||body.margin<3)throw Object.assign(Error('主體為空或雙圈留白不足'),{candidateRejected:true});
      engine.apply({op:'outline.sticker'});
    }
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
  if(!result.pass) throw Object.assign(Error('未通過成品驗收 · '+result.issues.join(',')),{candidateRejected:true});
  return {mode:exact?'target':grid.mode,...(!exact?{cell:grid.cell,offset:grid.offset}:{}),fixes,...result};
}

function patch(engine,c,composite,reconstruct){
  const p=engine.project,{width,height,activeLayerId}=p,o=p.grid.output;
  if(['width','height','margin','preset','sticker','features','ink','smooth','ramps'].some(k=>c[k]!==undefined))
    throw Error('局部修正不接受重建參數');
  if(!!c.target===!!c.region)throw Error('請指定一個 target 或 region');
  if(!o||o.width!==width||o.height!==height||o.crop||o.matte||o.fit!=='contain'||
      width*height>262144||p.frames.length!==1||p.layers.find(l=>l.id===activeLayerId).opacity!==1)
    throw Error('請先用指定或估算尺寸完整重建角色');
  const sticker=p.metadata.extensions?.lastSticker;
  if(p.layers.length>1&&!(p.layers.length===2&&sticker?.sourceLayerId===activeLayerId&&
    p.layers.some(l=>l.id===sticker.layerId)))throw Error('請選取單層或貼紙的主體圖層');
  const body=p.frames[0].cels[activeLayerId];
  const initial=audit(p,body,{maxColors:64});
  if(!initial.pass)throw Error('局部修正需要可見、二值透明、最多 64 色主體');
  const stored=p.metadata.extensions?.series;
  const linked=stored?.layerId===activeLayerId&&labelState(p).labels.some(l=>l.series&&!l.stale&&l.layerId===activeLayerId);
  const boxes=linked?stored.boxes:featureRegions(p);
  if(!Array.isArray(boxes)||boxes.length>3||boxes.some(b=>!b||![b.x,b.y,b.width,b.height,b.cx,b.cy].every(Number.isInteger)||
      b.x<0||b.y<0||b.width<1||b.height<1||b.x+b.width>width||b.y+b.height>height||
      b.cx<b.x||b.cx>=b.x+b.width||b.cy<b.y||b.cy>=b.y+b.height))throw Error('眼口定位資料無效');
  const regions=c.region?[{...c.region,name:'region'}]:
    boxes.filter(b=>c.target==='face'||c.target==='eyes'&&b.name!=='mouth'||b.name===c.target);
  if(!regions.length)throw Error('找不到指定五官，請用 region 指定範圍');
  if(regions.some(b=>b.x+b.width>width||b.y+b.height>height))throw Error('局部修正超出範圍');
  const ref=referencePixels(p,reconstruct),prior=scoreProject(p,reconstruct,activeLayerId,ref);
  const {before,method,changed,ranks}=c.method==='auto'||linked?
    choosePatch(p,c,regions,boxes,ref,prior.score):patchPixels(p,c,regions,boxes,ref);
  const checked=audit(p,composite(p),{maxColors:c.maxColors??64});
  if(!checked.pass)throw Error('局部修正未通過驗收 · '+checked.issues.join(','));
  if(engine.wantFeedback)engine.feedback=feedbackSheet(p,before,regions);
  return {...checked,mode:'patch',patch:{method,changed,prior:prior.score,regions,...(ranks?{ranks}:{}),...(linked?{series:true}:{})},
    quality:scoreProject(p,reconstruct,activeLayerId,ref),review:true};
}

// Explicit strategy opts into visual ranking. A native or regular source without
// a requested size keeps its exact 0.12 reconstruction and never gets rescaled.
export function repair(engine,c,composite,reconstruct){
  const p=engine.project,shared=c.strategy==='series',character=shared||c.strategy==='character',local=character||c.strategy==='local',variants=[];
  engine.feedback=undefined;
  if(!shared&&(c.line||c.style))throw Error('line 和 style 僅適用 series');
  if(shared&&(c.ramps||c.line&&c.style))throw Error('系列模式請選擇建立新輪廓或使用既有設定');
  if(c.strategy==='patch')return patch(engine,c,composite,reconstruct);
  if(c.target||c.region||c.method)throw Error('target、region 和 method 僅適用 patch');
  if(!character&&(c.smooth!==undefined||c.ramps))throw Error('smooth 和 ramps 僅適用 character');
  if(c.ramps&&(!Object.keys(c.ramps).length||c.features===false))throw Error('角色色盤需要啟用五官定位並提供色階');
  if(!local&&(c.features!==undefined||c.ink!==undefined))throw Error('features、ink 僅適用 local 或 character');
  if(p.layers.length!==1||p.frames.length!==1||p.layers[0].opacity!==1)
    throw Error('請在單一、不透明度 100% 的來源圖層執行');
  if((c.width===undefined)!==(c.height===undefined))throw Error('請同時指定寬和高');
  const grid=c.width?null:detectGrid(p.source);
  const inferred=grid?.reason==='no-grid'&&c.strategy&&c.strategy!=='fixed'?estimateGrid(p.source,local):null;
  if(grid?.mode==='review'&&!inferred)throw Error('格線待確認，請指定寬高或手動校準 · '+grid.reason);
  const exact=!!(c.width||inferred);
  const [width,height]=inferred?.size??(exact?[c.width,c.height]:grid.size);
  if(!exact&&shared)throw Error('系列模式請指定輸出寬高');
  if(!exact&&(c.margin||c.preset||c.ramps))throw Error('指定留白或取樣模式請同時指定輸出寬高');
  if(exact&&c.strategy&&c.strategy!=='fixed'&&width*height>262144)throw Error('局部校準與多方案最多 262144 格，請縮小尺寸或選固定格線');
  const options={...c,width,height,maxColors:c.maxColors??(exact?24:undefined)};
  const methods=!exact?['fixed']:local||c.strategy==='best'?['fixed','adaptive','detail','clean']:[c.strategy??'fixed'];
  const before=methods.length>1?engine.snapshot():null;
  const ranks={};
  let winner,chosen,reference;
  for(const method of methods){
    if(before)engine.restore(before);
    let report;
    try{
      report=renderCandidate(engine,options,exact?null:grid,method,composite);
    }catch(error){
      if(!before)throw error;
      // Only geometry failures can disqualify a sample. Never hide a validation error.
      if(!error.candidateRejected)throw error;
      ranks[method]=null;
      continue;
    }
    if(!c.strategy)return report;
    const project=engine.project;
    reference??=referencePixels(project,reconstruct);
    const q=scoreProject(project,reconstruct,project.activeLayerId,reference);
    if(local&&exact)variants.push({id:method,pixels:Uint8Array.from(project.frames[0].cels[project.activeLayerId])});
    ranks[method]=q.score;
    if(!winner||q.score>winner.quality.score){
      winner={...report,selected:method,quality:q};
      if(before)chosen=engine.snapshot();
    }
  }
  if(!winner)throw Error('所有方案均未通過成品驗收，請確認尺寸與主體');
  if(before)engine.restore(chosen);
  if(local&&exact){
    const project=engine.project;
    const refined=refineLocal(project,options,variants,reference,winner.quality.score);
    const prior=character&&engine.wantFeedback?project.frames[0].cels[project.activeLayerId].slice():null;
    const extra=character?{character:stylize(project,options,refined,reference)}:{};
    let map;
    if(shared){
      const data=series(project,options,refined.boxes);
      extra.series=data.summary;map=data.map;
    }
    const checked=audit(project,composite(project),{width,height,margin:c.margin,maxColors:options.maxColors});
    if(!checked.pass)throw Error('局部修復未通過驗收 · '+checked.issues.join(','));
    const regions=shared?[{name:'parts',x:0,y:0,width,height}]:attention(project,refined,reference);
    const quality=scoreProject(project,reconstruct,project.activeLayerId,reference);
    winner={...winner,...checked,...extra,quality,local:{...refined.summary,regions}};
    if(engine.wantFeedback)engine.feedback=feedbackSheet(project,map??prior??refined.base,regions);
  }
  const sorted=Object.values(ranks).filter(Number.isFinite).sort((a,b)=>b-a);
  const review=!!winner.local||!!inferred||winner.quality.score<75||(sorted.length>1&&sorted[0]-sorted[1]<1);
  return {...winner,ranks,review,...(inferred?{mode:'estimated',pitch:inferred.pitch}:{})};
}
