import {Engine,makeProject,composite,MAX_SOURCE_PIXELS} from './core.js';
import {detectGrid} from './grid-detect.js';
import {botanical} from './botanical.js';
import {verifyPng} from './verify-png.js';

const $=id=>document.getElementById(id);
let source,serial=0,loading=false,blob,command;
function paint(canvas,{width,height},pixels){
  canvas.width=width;canvas.height=height;
  canvas.getContext('2d').putImageData(new ImageData(Uint8ClampedArray.from(pixels),width,height),0,0);
}
function status(text,error=false){
  $('status').textContent=text;$('status').className=error?'error':'';
}
function clear(){
  $('save').disabled=$('copy').disabled=$('json').hidden=true;
  $('outSize').textContent='—';$('palette').replaceChildren();$('after').width=1;
  blob=command=null;
  return ++serial;
}
async function render(){
  if(loading||!source)return;
  const job=clear(),target=$('mode').value==='target';
  $('target').hidden=!target;
  $('colors').options[0].disabled=target;
  if(target&&!+$('colors').value)$('colors').value='24';
  const maxColors=+$('colors').value||undefined;
  const cmd={op:'asset.repair',version:1,maxColors};
  if(target)Object.assign(cmd,{width:+$('w').value,height:+$('h').value,preset:$('preset').value,sticker:$('sticker').checked,margin:$('sticker').checked?1:0});
  status('重建與 PNG 驗收中…');
  try{
    const engine=new Engine(makeProject(source,'Trial',{compactSource:true}));
    engine.dispatch(cmd);
    const p=engine.project,pixels=composite(p),result=engine.assetResult;
    const verified=await verifyPng(p,pixels,{width:p.width,height:p.height,maxColors,margin:cmd.margin});
    if(job!==serial)return;
    if(!verified.report.pass)throw Error('PNG 驗收未通過 · '+verified.report.issues.join(', '));
    paint($('after'),p,pixels);
    $('outSize').textContent=p.width+' × '+p.height+' px';
    const detail=target?'指定尺寸':result.mode==='native'?'原生尺寸':'每格 '+result.cell.join(' × ')+' px';
    status(detail+' · '+result.colors+' 色 · PNG 回讀一致'+(result.fixes.some(f=>f.bodyBudget)?' · 已為輪廓重新縮色':''));
    for(const {hex} of p.palette.slice(0,64)){
      const chip=document.createElement('b');chip.style.backgroundColor=hex;chip.title=hex;$('palette').append(chip);
    }
    command=JSON.stringify(cmd);blob=verified.blob;
    $('save').disabled=$('copy').disabled=false;
  }catch(e){if(job===serial)status(e.message,true);}
}
function load(data,name,demo=false){
  loading=false;source=data;
  const g=detectGrid(data),target=g.mode==='review'&&g.reason!=='empty';
  $('name').textContent=name+(target?' · 格線不明，請確認指定尺寸':'');
  $('mode').value=target?'target':'grid';
  $('colors').value=demo?'16':target?'24':'0';
  $('srcSize').textContent=data.width+' × '+data.height+' px';
  paint($('before'),data,data.pixels);render();
}
async function open(file){
  if(!file)return;
  const job=clear();loading=true;source=null;
  $('before').width=1;$('srcSize').textContent='—';$('name').textContent=file.name;
  let bitmap;
  try{
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>20*1024*1024)throw Error('請使用 20 MB 以內的 PNG、JPG 或 WebP。');
    bitmap=await createImageBitmap(file);
    if(job!==serial)return;
    const {width,height}=bitmap;
    if(Math.max(width,height)>8192||width*height>MAX_SOURCE_PIXELS)throw Error('超過 838 萬像素或單邊大於 8192 px，請先縮小。');
    const canvas=$('before');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');ctx.drawImage(bitmap,0,0);
    load({width,height,pixels:ctx.getImageData(0,0,width,height).data},file.name);
  }catch(e){if(job===serial){loading=false;status(e.message,true);}}
  finally{bitmap?.close();}
}
$('file').onchange=e=>{open(e.target.files[0]);e.target.value='';};
$('open').onclick=()=>$('file').click();
$('sample').onclick=()=>load(botanical(),'BOTANICAL-01 · 程式繪製的紋理測試圖',true);
document.ondragover=e=>e.preventDefault();
document.ondrop=e=>{e.preventDefault();open(e.dataTransfer.files[0]);};
document.querySelector('aside').onchange=render;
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
