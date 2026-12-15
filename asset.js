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

// Explicit strategy opts into visual ranking. A native or regular source without
// a requested size keeps its exact 0.12 reconstruction and never gets rescaled.
export function repair(engine,c,composite,reconstruct){
  const p=engine.project,local=c.strategy==='local',variants=[];
  if(!local&&(c.features!==undefined||c.ink!==undefined))throw Error('features、ink 僅適用 local');
  engine.feedback=undefined;
  if(p.layers.length!==1||p.frames.length!==1||p.layers[0].opacity!==1)
    throw Error('請在單一、不透明度 100% 的來源圖層執行');
  if((c.width===undefined)!==(c.height===undefined))throw Error('請同時指定寬和高');
  const grid=c.width?null:detectGrid(p.source);
  const inferred=grid?.reason==='no-grid'&&c.strategy&&c.strategy!=='fixed'?estimateGrid(p.source,local):null;
  if(grid?.mode==='review'&&!inferred)throw Error('格線待確認，請指定寬高或手動校準 · '+grid.reason);
  const exact=!!(c.width||inferred);
  const [width,height]=inferred?.size??(exact?[c.width,c.height]:grid.size);
  if(!exact&&(c.margin||c.preset))throw Error('指定留白或取樣模式請同時指定輸出寬高');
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
    const checked=audit(project,composite(project),{width,height,margin:c.margin,maxColors:options.maxColors});
    if(!checked.pass)throw Error('局部修復未通過驗收 · '+checked.issues.join(','));
    const regions=attention(project,refined,reference);
    const quality=scoreProject(project,reconstruct,project.activeLayerId,reference);
    winner={...winner,...checked,quality,local:{...refined.summary,regions}};
    if(engine.wantFeedback)engine.feedback=feedbackSheet(project,refined.base,regions);
  }
  const sorted=Object.values(ranks).filter(Number.isFinite).sort((a,b)=>b-a);
  const review=!!winner.local||!!inferred||winner.quality.score<75||(sorted.length>1&&sorted[0]-sorted[1]<1);
  return {...winner,ranks,review,...(inferred?{mode:'estimated',pitch:inferred.pitch}:{})};
}
