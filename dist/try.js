import {seriesControls,patchName} from './series-controls.js';
import {poseCell} from './pose-sheet.js';
import {controls,patches} from './character-controls.js';
import {estimateGrid} from './adaptive-grid.js';
import {detectGrid} from './grid-detect.js';
import {botanical} from './botanical.js';
import {verifyPng} from './verify-png.js';

const $=id=>document.getElementById(id);
let source,serial=0,loading=false,blob,command,estimate,cancel;
const labels={fixed:'固定',adaptive:'校準',detail:'細節',clean:'清理'};
const tools=controls(true);
const shared=seriesControls(job=>{if(job)loadJob(job);render();});
function loadJob(job){
  $('mode').value='target';$('strategy').value='series';
  $('w').value=job.width;$('h').value=job.height;
  const colors=String(job.maxColors??24);
  if(!Array.from($('colors').options).some(o=>o.value===colors))$('colors').add(new Option(colors,colors));
  $('colors').value=colors;$('sticker').checked=!!job.sticker;
  $('features').checked=job.features!==false;$('ink').checked=job.ink!==false;
  $('preset').value=job.preset??'illustration';
}
function processImage(cmd,patch){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./try-worker.js',import.meta.url),{type:'module'});
    cancel=()=>{worker.terminate();reject(Error('已取消'));};
    worker.onmessage=({data})=>{
      worker.terminate();cancel=null;
      if(data.error)reject(Error(data.error));else resolve(data);
    };
    worker.onerror=()=>{worker.terminate();cancel=null;reject(Error('無法載入重建模組'));};
    worker.postMessage({cmd,source,patch});
  });
}
function showScores(r){
  if(!r.quality)return;
  for(const [key,value] of Object.entries(r.ranks)){
    const line=document.createElement('span'),number=document.createElement('b');
    if(key===r.selected)line.className='selected';
    number.textContent=value??'未通過';
    line.append(labels[key]+(key===r.selected?' ✓':''),number);$('scores').append(line);
  }
  const q=r.quality,note=document.createElement('small');
  note.textContent='邊緣 '+q.edges+' · 顏色 '+q.color+' · 形狀 '+q.shape+' · 潔淨度 '+q.clean;
  $('scores').append(note);
}
function paint(canvas,{width,height},pixels){
  canvas.width=width;canvas.height=height;
  canvas.getContext('2d').putImageData(new ImageData(Uint8ClampedArray.from(pixels),width,height),0,0);
}
function status(text,error=false){
  $('status').textContent=text;$('status').className=error?'error':'';
}
function clear(){
  $('feedback').hidden=true;shared.clear();
  cancel?.();cancel=null;$('scores').replaceChildren();
  $('save').disabled=$('copy').disabled=$('json').hidden=true;
  $('outSize').textContent='—';$('palette').replaceChildren();$('after').width=1;
  blob=command=null;
  return ++serial;
}
async function render(){
  if(loading||!source)return;
  const job=clear(),target=$('mode').value==='target';
  $('target').hidden=!target;
  const limited=!!(target||estimate);
  $('colors').options[0].disabled=limited;
  if(limited&&!+$('colors').value)$('colors').value='24';
  const maxColors=+$('colors').value||undefined;
  const cmd={op:'asset.repair',version:1,maxColors,strategy:$('strategy').value};
  const series=cmd.strategy==='series',character=cmd.strategy==='character',local=series||character||cmd.strategy==='local';
  $('seriesTools').hidden=!series;
  $('characterTools').hidden=!character||!limited;
  $('litePatch').hidden=!(series||character)||!limited;
  $('localOptions').hidden=!local;
  tools.show();
  if(local)Object.assign(cmd,{features:$('features').checked,ink:$('ink').checked});
  if(!target&&estimate&&!local)Object.assign(cmd,{width:estimate.size[0],height:estimate.size[1]});
  if(target)Object.assign(cmd,{width:+$('w').value,height:+$('h').value,preset:$('preset').value,sticker:$('sticker').checked,margin:$('sticker').checked?1:0});
  status('重建與 PNG 驗收中…');
  try{
    if(character&&limited)Object.assign(cmd,tools.options());
    if(series){
      Object.assign(cmd,shared.options());
      if(target&&shared.active()&&!!shared.active().sticker===cmd.sticker)cmd.margin=shared.active().margin??0;
      if(shared.active()?.smooth!==undefined)cmd.smooth=shared.active().smooth;
    }
    const patch=(series||character)&&limited?tools.patch():undefined;
    const p=await processImage(cmd,patch);
    if(job!==serial)return;
    const {pixels,result}=p;
    const verified=await verifyPng(p,pixels,{width:p.width,height:p.height,maxColors,margin:cmd.margin});
    if(job!==serial)return;
    if(!verified.report.pass)throw Error('PNG 驗收未通過 · '+verified.report.issues.join(', '));
    paint($('after'),p,pixels);
    $('outSize').textContent=p.width+' × '+p.height+' px';
    const final=p.corrected??result;
    tools.show(result.character?.ramps);
    if(result.series)shared.show(result.series,cmd,result.size);
    showScores({...result,quality:final.quality});
    if(p.feedback){
      paint($('sheet'),p.feedback,p.feedback.pixels);
      $('feedback').hidden=false;
      $('feedbackLegend').textContent=(p.corrected?'原圖 ／ 修正前 ／ 修正後':result.series?'原圖 ／ 分區色塊 ／ 共用結果':result.character?'原圖 ／ 0.14 局部選優 ／ 0.15 角色精修':'原圖 ／ 整圖選優 ／ 局部修復')+'。只顯示主體圖層。';
      const rows=(final.patch??result.local).regions.map(r=>final.patch?(patches[r.name]??'單眼'):({parts:'系列分區',face:'五官候選',ink:'描邊修補',check:'高色差區',center:'中心'})[r.name]);
      $('reviewNotes').textContent=(rows.length>1?'由上到下 · ':'')+rows.join(' ／ ');
    }
    const detail=result.mode==='estimated'?'估計格距 '+result.pitch+' px':target||cmd.width?'指定尺寸':result.mode==='native'?'原生尺寸':'每格 '+result.cell.join(' × ')+' px';
    const note=p.corrected?patchName(final.patch.method)+' '+final.patch.changed+' 格 · ':result.series?Object.keys(result.series.counts).length+' 個分區 · ':result.character?'眼口 '+result.character.details+' 格 · 整線 '+result.character.smoothed+' 格 · ':result.local?.fallback==='rim'?'已撤回外緣補線 · ':result.local?.fallback==='global'?'保留整圖方案 · ':local&&!result.local?'保留原格線，略過局部修復 · ':'';
    status(note+(result.local?'局部 '+final.quality.score+' 分 · '+(result.series?'':'五官 '+result.local.features+' 區 · ')+'補線 '+result.local.ink+' 格 · ':'')+detail+' · '+final.colors+' 色 · PNG 回讀一致'+(result.review?' · 建議看圖':'')+(result.fixes.some(f=>f.bodyBudget)?' · 已為輪廓重新縮色':''));
    for(const {hex} of p.palette.slice(0,64)){
      const chip=document.createElement('b');chip.style.backgroundColor=hex;chip.title=hex;$('palette').append(chip);
    }
    command=JSON.stringify(p.corrected?patch:cmd);blob=verified.blob;
    $('copy').textContent=p.corrected?'複製局部修正指令':'複製代理指令';
    $('save').disabled=$('copy').disabled=false;
  }catch(e){if(job===serial)status(e.message,true);}
}
function load(data,name,demo=false,pose=-1){
  loading=false;source=data;
  const g=detectGrid(data);
  estimate=g.reason==='no-grid'?estimateGrid(data,true):null;
  const target=!estimate&&g.mode==='review'&&g.reason!=='empty';
  tools.reset();
  $('strategy').value=estimate||target?'character':'local';
  $('name').textContent=name+(estimate?' · 估算 '+estimate.size.join(' × '):target?' · 格線不明，請確認指定尺寸':'');
  $('mode').value=target?'target':'grid';
  $('colors').value=demo?'16':estimate||target?'24':'0';
  poseNames.forEach((id,k)=>$(id).setAttribute('aria-pressed',k===pose?'true':'false'));
  if(shared.active())loadJob(shared.active());
  else if(pose>=0)loadJob({width:80,height:80});
  $('srcSize').textContent=data.width+' × '+data.height+' px';
  paint($('before'),data,data.pixels);render();
}
async function open(file,example=false,pose=-1){
  if(!file)return;
  const job=clear();loading=true;source=null;
  $('before').width=1;$('srcSize').textContent='—';$('name').textContent=file.name;
  let bitmap;
  try{
    if(example){
      status('載入 AI 範例…');
      bitmap=new Image();
      bitmap.src='./examples/'+file.id+'.png';
      await bitmap.decode();
    }else{
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('請使用 20 MB 以內的 PNG、JPG 或 WebP。');
    bitmap=await createImageBitmap(file);
    }
    if(job!==serial)return;
    const {width,height}=bitmap;
    if(Math.max(width,height)>8192||width*height>8388608)throw Error('超過 838 萬像素或單邊大於 8192 px，請先縮小。');
    const canvas=$('before');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);
    const data={width,height,pixels:ctx.getImageData(0,0,width,height).data};
    load(pose>=0?poseCell(data,pose):data,file.name,false,pose);
  }catch(e){if(job===serial){loading=false;status(e.message,true);}}
  finally{bitmap?.close?.();}
}
const poseNames=['stand','runPose','wave'];
poseNames.forEach((id,i)=>$(id).onclick=()=>open({id:'poses',name:$(id).textContent},true,i));
for(const id of ['courier','herbalist','panda','kettle'])$(id).onclick=()=>open({id,name:$(id).textContent},true);
$('file').onchange=e=>{open(e.target.files[0]);e.target.value='';};
$('open').onclick=()=>$('file').click();
$('sample').onclick=()=>load(botanical(),'BOTANICAL-01 · 程式繪製的紋理測試圖',true);
document.ondragover=e=>e.preventDefault();
document.ondrop=e=>{e.preventDefault();open(e.dataTransfer.files[0]);};
document.querySelector('aside').onchange=e=>{
  if(e.target===$('strategy')&&$('strategy').value==='series'&&$('mode').value==='grid'&&!estimate){
    $('mode').value='target';$('sticker').checked=false;
  }
  render();
};
for(const id of ['w','h'])$(id).oninput=()=>{clear();status('按 Enter 或離開欄位更新');};
$('save').onclick=()=>{
  const a=document.createElement('a');a.download='bit-draw-'+$('after').width+'x'+$('after').height+'.png';
  a.href=URL.createObjectURL(blob);a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
};
$('copy').onclick=async()=>{
  const job=serial;
  try{await navigator.clipboard.writeText(command);if(job===serial)status('已複製 asset.repair 指令，可在本機使用。');}
  catch{if(job===serial){$('json').value=command;$('json').hidden=false;$('json').select();}}
};
$('sample').click();
